import type { Point3 } from '@/lib/tracking/types';
import type { WristPose } from '@/lib/tracking/wrist-pose';

const BONES = [
  [0, 1], [1, 2], [2, 3], [3, 4], [0, 5], [5, 6], [6, 7], [7, 8], [5, 9], [9, 10], [10, 11],
  [11, 12], [9, 13], [13, 14], [14, 15], [15, 16], [13, 17], [17, 18], [18, 19], [19, 20], [0, 17],
];

interface DebugInput {
  lm: Point3[];
  pose: WristPose;
  /** arm-fit scanlines in raw pixels */
  scanlines: [number, number, number, number][];
  width: number;
  height: number;
  mirror: boolean;
}

/** Landmarks, arm-fit scanlines (yellow) and the wrist axes, drawn over the video. */
export function drawDebugOverlay(ctx: CanvasRenderingContext2D, { lm, pose, scanlines, width: W, height: H, mirror }: DebugInput) {
  ctx.clearRect(0, 0, W, H);
  const px = (p: Point3) => [mirror ? (1 - p.x) * W : p.x * W, p.y * H];
  const flipX = (x: number) => (mirror ? W - x : x);
  const dot = (x: number, y: number, r: number) => {
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  };

  ctx.lineWidth = 2;
  ctx.strokeStyle = 'rgba(120,220,255,0.8)';
  for (const [a, b] of BONES) {
    const [ax, ay] = px(lm[a]);
    const [bx, by] = px(lm[b]);
    ctx.beginPath();
    ctx.moveTo(ax, ay);
    ctx.lineTo(bx, by);
    ctx.stroke();
  }
  ctx.fillStyle = '#fff';
  lm.forEach((p) => {
    const [x, y] = px(p);
    dot(x, y, 3.5);
  });

  ctx.strokeStyle = ctx.fillStyle = '#ffd24a';
  for (const [x0, y0, x1, y1] of scanlines) {
    ctx.beginPath();
    ctx.moveTo(flipX(x0), y0);
    ctx.lineTo(flipX(x1), y1);
    ctx.stroke();
    dot(flipX(x0), y0, 4);
    dot(flipX(x1), y1, 4);
  }

  const o = pose.pos(0);
  const ox = o[0] + W / 2;
  const oy = H / 2 - o[1];
  const L = 70;
  ctx.font = '12px sans-serif';
  ctx.lineWidth = 3;
  for (const [v, c, n] of [
    [pose.axisLat, '#ff5a5a', 'lat'],
    [pose.axisArm, '#5aff8c', 'arm'],
    [pose.axisDorsal, '#5aa0ff', 'back'],
  ] as const) {
    ctx.strokeStyle = ctx.fillStyle = c;
    ctx.beginPath();
    ctx.moveTo(ox, oy);
    ctx.lineTo(ox + v[0] * L, oy - v[1] * L);
    ctx.stroke();
    ctx.fillText(n, ox + v[0] * L + 4, oy - v[1] * L);
  }
}
