import type { Vec3 } from '@/lib/math/vec3';
import type { WristPose } from '@/lib/tracking/wrist-pose';

const SEG_W = 320;
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

export interface ArmFitInput {
  source: CanvasImageSource;
  pose: WristPose;
  /** model wrist half-width in pixels */
  halfW: number;
  thick: number;
  mirror: boolean;
  frameW: number;
  frameH: number;
  /** watch position along the arm, in hand lengths: the scanlines are cast around it */
  along: number;
}

/**
 * Arm silhouette fit. The landmarks say where the wrist is, but not how wide the real arm is
 * or where its centre line lies (landmark 0 sits near the palm edge). So scanlines are cast
 * across the forearm in a low-res copy of the frame, the skin edges found on both sides, and
 * the cylinder's width and centre fitted to them.
 */
export class ArmFitter {
  scale = 1;
  offX = 0;
  offY = 0;
  ok = false;
  /** measured scanlines in raw pixels [x0, y0, x1, y1], for the debug overlay */
  lines: [number, number, number, number][] = [];

  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;

  constructor() {
    this.canvas = document.createElement('canvas');
    this.ctx = this.canvas.getContext('2d', { willReadFrequently: true })!;
  }

  reset() {
    this.scale = 1;
    this.offX = 0;
    this.offY = 0;
    this.ok = false;
    this.lines = [];
  }

  /** projected half-extent of the elliptical cross-section along raw image direction n2 */
  private modelHalfWidthPx(pose: WristPose, halfW: number, thick: number, n2: [number, number], mirror: boolean) {
    const m = mirror ? -1 : 1;
    const nd = [m * n2[0], -n2[1]];
    const X = pose.axisLat;
    const Z = pose.axisDorsal;
    const a = X[0] * nd[0] + X[1] * nd[1];
    const b = Z[0] * nd[0] + Z[1] * nd[1];
    return halfW * Math.hypot(a, thick * b);
  }

  measure({ source, pose, halfW, thick, mirror, frameW, frameH, along }: ArmFitInput) {
    const sx = SEG_W / frameW;
    const SH = Math.round(frameH * sx);
    if (this.canvas.width !== SEG_W || this.canvas.height !== SH) {
      this.canvas.width = SEG_W;
      this.canvas.height = SH;
    }
    let img: Uint8ClampedArray;
    try {
      this.ctx.drawImage(source, 0, 0, SEG_W, SH);
      img = this.ctx.getImageData(0, 0, SEG_W, SH).data;
    } catch {
      return; // source not ready
    }

    const wr = pose.P(0);
    const mc = pose.forearmPx(-1); // knuckle centre
    let ux = mc[0] - wr[0];
    let uy = mc[1] - wr[1];
    const ul = Math.hypot(ux, uy) || 1;
    ux /= ul;
    uy /= ul;
    const n2: [number, number] = [-uy, ux];
    const hwModel = this.modelHalfWidthPx(pose, halfW, thick, n2, mirror);

    const px = (x: number, y: number): Vec3 | null => {
      const X = Math.round(x * sx);
      const Y = Math.round(y * sx);
      if (X < 0 || Y < 0 || X >= SEG_W || Y >= SH) return null;
      const i = (Y * SEG_W + X) * 4;
      return [img[i], img[i + 1], img[i + 2]];
    };
    const chroma = (c: Vec3): Vec3 => {
      const s = c[0] + c[1] + c[2] + 1;
      return [c[0] / s, c[1] / s, s];
    };

    const res: { hw: number; c: number }[] = [];
    this.lines = [];
    for (const a of [along - 0.1, along, along + 0.1, along + 0.2]) {
      const o = pose.forearmPx(a);
      // reference colour from the middle of the scanline
      let rr = 0, gg = 0, ss = 0, k = 0;
      for (let t = -0.3; t <= 0.3; t += 0.1) {
        const c = px(o[0] + n2[0] * t * hwModel, o[1] + n2[1] * t * hwModel);
        if (c) {
          const q = chroma(c);
          rr += q[0]; gg += q[1]; ss += q[2]; k++;
        }
      }
      if (k < 4) continue;
      rr /= k; gg /= k; ss /= k;

      const step = Math.max(1 / sx, 1);
      const maxD = 2.4 * hwModel;
      const edge = (dir: 1 | -1) => {
        let miss = 0;
        for (let d = 0.3 * hwModel; d < maxD; d += step) {
          const c = px(o[0] + n2[0] * d * dir, o[1] + n2[1] * d * dir);
          if (!c) return null;
          const q = chroma(c);
          const lr = q[2] / ss;
          const skin = Math.hypot(q[0] - rr, q[1] - gg) < 0.04 && lr > 0.3 && lr < 2.3;
          if (skin) miss = 0;
          else if (++miss >= 3) return d - (miss - 1) * step;
        }
        return null;
      };
      const dp = edge(1);
      const dn = edge(-1);
      if (dp == null || dn == null) continue;
      const hw = (dp + dn) / 2;
      if (hw < 0.5 * hwModel || hw > 2 * hwModel) continue;
      res.push({ hw, c: (dp - dn) / 2 });
      this.lines.push([o[0] - n2[0] * dn, o[1] - n2[1] * dn, o[0] + n2[0] * dp, o[1] + n2[1] * dp]);
    }

    if (res.length < 2) {
      // relax back toward the model when the arm cannot be measured
      this.ok = false;
      this.scale += (1 - this.scale) * 0.02;
      this.offX *= 0.98;
      this.offY *= 0.98;
      return;
    }
    res.sort((a, b) => a.hw - b.hw);
    const mid = res[Math.floor(res.length / 2)];
    const ratio = clamp(mid.hw / hwModel, 0.65, 1.6);
    const m = mirror ? -1 : 1;
    const ox = m * n2[0] * mid.c; // display-space centre correction
    const oy = -n2[1] * mid.c;
    const k = this.ok ? 0.25 : 0.6;
    this.scale += (ratio - this.scale) * k;
    this.offX += (ox - this.offX) * k;
    this.offY += (oy - this.offY) * k;
    this.ok = true;
  }
}
