import * as THREE from 'three';

const MAX_GIRTH = 1.6;

/** Arm radius at `y` along the arm (rig units, toward the fingers): it widens toward the elbow. */
export const armGirth = (taper: number, y: number) => Math.min(1 + taper * Math.max(-y, 0), MAX_GIRTH);

const ARM_GIRTH_GLSL = /* glsl */ `
  uniform float uTaper;
  float armGirth(float y) { return min(1.0 + uTaper * max(-y, 0.0), ${MAX_GIRTH.toFixed(1)}); }`;

/** Grid in [0,1]² used as the parametric (angle, length) domain of the wrist surfaces. */
function gridGeometry(segs: number, rows: number) {
  const pos: number[] = [];
  const idx: number[] = [];
  for (let j = 0; j <= rows; j++) {
    for (let i = 0; i <= segs; i++) {
      pos.push(i / segs, j / rows, 0);
    }
  }
  for (let j = 0; j < rows; j++) {
    for (let i = 0; i < segs; i++) {
      const a = j * (segs + 1) + i, b = a + 1, c = a + segs + 1, d = c + 1;
      idx.push(a, c, b, b, c, d);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  return g;
}

/** Depth-only elliptical cylinder standing in for the arm: hides the far side of the strap. */
export function createOccluder() {
  const material = new THREE.ShaderMaterial({
    uniforms: { uB: { value: 1 }, uTaper: { value: 0 }, uInset: { value: 0.985 }, uY0: { value: -6 }, uY1: { value: 1.2 } },
    vertexShader: /* glsl */ `
      ${ARM_GIRTH_GLSL}
      uniform float uB, uInset, uY0, uY1;
      void main() {
        float th = position.x * 6.2831853;
        float y = mix(uY0, uY1, position.y);
        float k = armGirth(y) * uInset;
        vec3 p = vec3(k * sin(th), y, uB * k * cos(th));
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
      }`,
    fragmentShader: /* glsl */ `void main() { gl_FragColor = vec4(0.0); }`,
    colorWrite: false,
    side: THREE.DoubleSide,
  });
  return { geometry: gridGeometry(96, 24), material };
}

/** how high the light-blocking edges stand over the skin, in rig units: strap and case */
const STRAP_HEIGHT = 0.07;
const CASE_HEIGHT = 0.22;

/**
 * The watch's shadow on the skin, in two parts: a dark line where it touches, the same all around, and
 * a soft shadow cast away from the light, longer under the case, which stands higher than the strap.
 */
export function createShadowBand() {
  const material = new THREE.ShaderMaterial({
    uniforms: {
      uB: { value: 1 },
      uTaper: { value: 0 },
      uCentre: { value: 0 },
      uW: { value: 1 },
      uStrap: { value: 0.6 },
      uCase: { value: 1.2 },
      uStrength: { value: 0.45 },
      /** direction to the light, in rig axes */
      uLight: { value: new THREE.Vector3(0, 0, 1) },
    },
    vertexShader: /* glsl */ `
      ${ARM_GIRTH_GLSL}
      uniform float uB, uCentre, uW;
      varying vec3 vSkin;
      varying vec3 vNormal;
      varying float vFacing;
      void main() {
        float th = position.x * 6.2831853;
        float y = (position.y - 0.5) * uW;
        float k = armGirth(uCentre + y) * 1.002;
        vec3 p = vec3(k * sin(th), y, uB * k * cos(th));
        vSkin = p;
        vNormal = normalize(vec3(uB * sin(th), 0.0, cos(th)));
        vFacing = normalize(normalMatrix * vNormal).z; // the rig is scaled to pixels
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform float uStrap, uCase, uStrength;
      uniform vec3 uLight;
      varying vec3 vSkin;
      varying vec3 vNormal;
      varying float vFacing;
      float strap(vec2 p) { return abs(p.y) - uStrap * 0.5; }
      float face(vec2 p) { return vSkin.z > 0.0 ? length(p) - uCase * 0.5 : 1e3; }
      void main() {
        float touch = min(strap(vSkin.xy), face(vSkin.xy) + 0.03);
        float contact = 1.0 - smoothstep(0.0, 0.09, touch);

        // where the light that should fall here comes past the watch
        vec3 n = normalize(vNormal);
        float height = max(dot(uLight, n), 0.35);
        vec2 slant = (uLight - n * dot(uLight, n)).xy / height;
        float soft = max(
          1.0 - smoothstep(-0.06, 0.12, strap(vSkin.xy + slant * ${STRAP_HEIGHT.toFixed(2)})),
          1.0 - smoothstep(-0.10, 0.24, face(vSkin.xy + slant * ${CASE_HEIGHT.toFixed(2)}))
        );
        float lit = smoothstep(-0.2, 0.3, dot(uLight, n)); // no light, no shadow
        float alpha = 1.0 - (1.0 - 0.9 * contact) * (1.0 - 0.75 * soft * lit);
        alpha *= mix(0.45, 1.0, smoothstep(-0.35, -0.05, touch)); // openings in a wide band let light in
        // light that went through the skin makes its shadows reddish
        gl_FragColor = vec4(0.05, 0.015, 0.01, alpha * uStrength * smoothstep(0.0, 0.3, vFacing));
      }`,
    transparent: true,
    side: THREE.DoubleSide, // the grid winds inward; vFacing hides the far half
    depthWrite: false,
  });
  return { geometry: gridGeometry(128, 1), material };
}
