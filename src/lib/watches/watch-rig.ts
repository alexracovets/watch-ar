import * as THREE from 'three';
import type { WatchDef } from './catalog';
import { orientMatrix } from './model-loader';

type LitMaterial = THREE.Material & {
  color?: THREE.Color;
  map?: THREE.Texture | null;
  envMap?: THREE.Texture | null;
  envMapIntensity?: number;
};

export interface WatchPlacement {
  /** wrist thickness ratio (ellipse minor / major) */
  thick: number;
  /** real half-width of the wrist: what one rig unit is in millimetres */
  halfWidthMm: number;
  /** arm radius under the watch, in rig units (the arm widens toward the elbow) */
  girth: number;
  snug: number;
  size: number;
  /** turn 180° about the wrist normal (crown side follows the hand) */
  flip: boolean;
}

/**
 * A real watch does not scale with the wrist: the case keeps its size and the strap bends to fit.
 * The vertex shader does the same. Below the case the band loop is stretched onto the wrist's
 * ellipse; the case keeps its true proportions and sits on top; the lugs blend between the two.
 */
const FIT_PARS = /* glsl */ `
uniform vec3 uBand;      // band loop → wrist ellipse, per axis
uniform float uCase;     // true size, uniform
uniform float uInnerDor; // inner half-height of the band loop, model units
float caseWeight(float dor) { return smoothstep(0.7, 1.0, dor / uInnerDor); }
vec3 fitScale(vec3 p) { return mix(uBand, vec3(uCase), caseWeight(p.z)); }
vec3 fitWatch(vec3 p) {
  vec3 onWrist = p * uBand;
  vec3 asMade = vec3(p.xy * uCase, uInnerDor * uBand.z + (p.z - uInnerDor) * uCase);
  return mix(onWrist, asMade, caseWeight(p.z));
}
`;

/** A watch model fitted onto the wrist rig. */
export class WatchRig {
  readonly group = new THREE.Group();
  private readonly mats: LitMaterial[] = [];
  private readonly strapMats: { mat: LitMaterial; base: THREE.Color }[] = [];
  private readonly geometries: THREE.BufferGeometry[] = [];
  private readonly uniforms = {
    uBand: { value: new THREE.Vector3(1, 1, 1) },
    uCase: { value: 1 },
    uInnerDor: { value: 1 },
    uTint: { value: new THREE.Color(1, 1, 1) },
  };

  private shine = 0.75;
  private env = 1;

  constructor(
    readonly def: WatchDef,
    source: THREE.Object3D,
    envMap: THREE.Texture,
  ) {
    this.uniforms.uInnerDor.value = def.innerDor;
    const orient = orientMatrix(def);
    source.updateMatrixWorld(true);
    source.traverse((o) => {
      if (!(o instanceof THREE.Mesh)) return;
      // the fit works in rig axes, so the model's own transforms are baked into the vertices
      const geometry = bakeTransform(o.geometry, orient.clone().multiply(o.matrixWorld));
      if (def.glass.includes(o.name)) domeNormals(geometry);
      // own material copies, so tinting one watch never affects another
      const glass = def.glass.includes(o.name);
      const material = glass ? createGlass() : ((o.material as LitMaterial).clone() as LitMaterial);
      material.envMap = envMap;
      this.bendToWrist(material);
      const mesh = new THREE.Mesh(geometry, material);
      mesh.frustumCulled = false;
      if (glass) mesh.renderOrder = 2; // over the dial, and over the shadow on the skin
      this.group.add(mesh);
      this.geometries.push(geometry);
      this.mats.push(material);
      if (def.strapMats.includes(material.name) && material.color) {
        this.strapMats.push({ mat: material, base: material.color.clone() });
      }
    });
    this.updateEnv();
  }

  private bendToWrist(material: THREE.Material) {
    material.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, this.uniforms);
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', `#include <common>\n${FIT_PARS}`)
        .replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\nobjectNormal = normalize(objectNormal / fitScale(position));')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed = fitWatch(transformed);');
      // light of the room's colour, on everything: lamps and reflections alike
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\nuniform vec3 uTint;')
        .replace('#include <opaque_fragment>', 'outgoingLight *= uTint;\n#include <opaque_fragment>');
    };
    material.customProgramCacheKey = () => 'watch-fit';
  }

  get textures() {
    return new Set(this.mats.flatMap((m) => Object.values(m).filter((v): v is THREE.Texture => v instanceof THREE.Texture && v !== m.envMap)));
  }

  /** strap width and case length along the arm, in rig units (used by the contact shadow) */
  get footprint() {
    const k = this.uniforms.uCase.value;
    return { strap: this.def.bandArm * k, case: this.def.caseArm * k };
  }

  place({ thick, halfWidthMm, girth, snug, size, flip }: WatchPlacement) {
    const { innerLat, innerDor, mmPerUnit } = this.def;
    const real = (mmPerUnit / halfWidthMm) * size;
    this.uniforms.uCase.value = real;
    this.uniforms.uBand.value.set((snug * girth) / innerLat, real, (snug * girth * thick) / innerDor);
    this.group.rotation.z = flip ? Math.PI : 0;
  }

  setStrapColor(color: string) {
    const c = new THREE.Color(color);
    // a textured strap has a colour of its own, which is tinted; a plain one takes the new one as it is
    for (const { mat, base } of this.strapMats) {
      if (mat.map) mat.color!.copy(base).multiply(c);
      else mat.color!.copy(c);
    }
  }

  setShine(v: number) {
    this.shine = v;
    this.updateEnv();
  }

  /** @param tint colour of the scene's light, strongest channel = 1; taken over in part, as a camera's white balance would */
  setTint([r, g, b]: [number, number, number]) {
    this.uniforms.uTint.value.setRGB(0.6 + 0.4 * r, 0.6 + 0.4 * g, 0.6 + 0.4 * b);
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
    for (const g of this.geometries) g.dispose();
  }
}

/** how far a crystal's surface leans outward at its rim, radians */
const DOME = 0.14;

/** Shade a flat crystal as if it were slightly domed, so that a reflection never covers all of it at once. */
function domeNormals(geometry: THREE.BufferGeometry) {
  geometry.computeBoundingSphere();
  const { center, radius } = geometry.boundingSphere!;
  const position = geometry.getAttribute('position');
  const normal = geometry.getAttribute('normal');
  const n = new THREE.Vector3();
  for (let i = 0; i < normal.count; i++) {
    n.fromBufferAttribute(normal, i);
    n.x += (DOME * (position.getX(i) - center.x)) / radius;
    n.y += (DOME * (position.getY(i) - center.y)) / radius;
    n.normalize();
    normal.setXYZ(i, n.x, n.y, n.z);
  }
}

/** Clear crystal: nothing but its reflections, added to what lies beneath. */
function createGlass(): LitMaterial {
  return new THREE.MeshStandardMaterial({
    color: 0x000000,
    roughness: 0.04,
    metalness: 0,
    transparent: true,
    depthWrite: false,
    blending: THREE.CustomBlending,
    blendSrc: THREE.OneFactor,
    blendDst: THREE.OneFactor,
    blendSrcAlpha: THREE.ZeroFactor,
    blendDstAlpha: THREE.OneFactor,
  });
}

/** Copy of a geometry with `matrix` applied; quantised attributes become floats first. */
function bakeTransform(source: THREE.BufferGeometry, matrix: THREE.Matrix4) {
  const g = source.clone();
  for (const name of ['position', 'normal', 'tangent']) {
    const a = g.getAttribute(name);
    if (!a) continue;
    const out = new THREE.Float32BufferAttribute(a.count * a.itemSize, a.itemSize);
    for (let i = 0; i < a.count; i++) {
      for (let c = 0; c < a.itemSize; c++) out.setComponent(i, c, a.getComponent(i, c));
    }
    g.setAttribute(name, out);
  }
  g.applyMatrix4(matrix);
  return g;
}
