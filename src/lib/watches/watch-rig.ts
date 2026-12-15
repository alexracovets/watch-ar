import * as THREE from 'three';
import type { WatchDef } from './catalog';
import { orientMatrix } from './model-loader';

type LitMaterial = THREE.Material & {
  color?: THREE.Color;
  envMap?: THREE.Texture | null;
  envMapIntensity?: number;
};

export interface WatchPlacement {
  thick: number;
  snug: number;
  size: number;
  /** turn 180° about the wrist normal (crown side follows the hand) */
  flip: boolean;
}

/**
 * A watch model wrapped in the groups that fit it onto the wrist rig:
 * group (position along arm, tilt, rotation) → flip → fit (band loop → wrist ellipse)
 * → orient (model axes → rig axes) → model.
 */
export class WatchRig {
  readonly group = new THREE.Group();
  private readonly flipGroup = new THREE.Group();
  private readonly fitGroup = new THREE.Group();
  private readonly orient = new THREE.Group();
  private readonly mats: LitMaterial[] = [];
  private readonly strapMats: { mat: LitMaterial; base: THREE.Color }[] = [];

  private shine = 0.75;
  private env = 1;
  private placement: Omit<WatchPlacement, 'flip'> = { thick: 0.68, snug: 1.04, size: 1 };
  private sArm = 1;

  constructor(
    readonly def: WatchDef,
    source: THREE.Object3D,
    envMap: THREE.Texture,
  ) {
    const model = source.clone(true);
    this.orient.matrixAutoUpdate = false;
    this.orient.matrix.copy(orientMatrix(def));
    this.group.add(this.flipGroup);
    this.flipGroup.add(this.fitGroup);
    this.fitGroup.add(this.orient);
    this.orient.add(model);

    // own material copies, so tinting one watch never affects another
    model.traverse((o) => {
      if (!(o instanceof THREE.Mesh)) return;
      const m = (o.material as LitMaterial).clone() as LitMaterial;
      o.material = m;
      o.frustumCulled = false;
      m.envMap = envMap;
      this.mats.push(m);
      if (def.strapMats.includes(m.name) && m.color) this.strapMats.push({ mat: m, base: m.color.clone() });
    });
    this.applyFit();
    this.updateEnv();
  }

  /** band width along the arm, in rig units (used by the contact shadow) */
  get strapWidth() {
    return this.def.bandArm * this.sArm;
  }

  private applyFit() {
    const { thick, snug, size } = this.placement;
    const sLat = (snug / this.def.innerLat) * size;
    const sDor = ((snug * thick) / this.def.innerDor) * size;
    this.sArm = sLat;
    this.fitGroup.scale.set(sLat, sLat, sDor);
  }

  place({ thick, snug, size, flip }: WatchPlacement) {
    const p = this.placement;
    if (thick !== p.thick || snug !== p.snug || size !== p.size) {
      this.placement = { thick, snug, size };
      this.applyFit();
    }
    this.flipGroup.rotation.z = flip ? Math.PI : 0;
  }

  setStrapColor(color: string) {
    const c = new THREE.Color(color);
    for (const { mat, base } of this.strapMats) mat.color!.copy(base).multiply(c);
  }

  setShine(v: number) {
    this.shine = v;
    this.updateEnv();
  }

  /** reflection strength from the scene lighting estimate */
  setEnvIntensity(k: number) {
    if (Math.abs(k - this.env) > 0.01) {
      this.env = k;
      this.updateEnv();
    }
  }

  private updateEnv() {
    const e = (0.35 + this.shine * 0.9) * this.env;
    for (const m of this.mats) if ('envMapIntensity' in m) m.envMapIntensity = e;
  }

  dispose() {
    for (const m of this.mats) m.dispose();
  }
}
