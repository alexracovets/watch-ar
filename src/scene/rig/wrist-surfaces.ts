import * as THREE from 'three';

/** Grid in [0,1]² used as the parametric (angle, length) domain of the wrist surfaces. */
function gridGeometry(segs: number, rows: number, withUv: boolean) {
  const pos: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];
  for (let j = 0; j <= rows; j++) {
    for (let i = 0; i <= segs; i++) {
      pos.push(i / segs, j / rows, 0);
      uv.push(i / segs, j / rows);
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
  if (withUv) g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  return g;
}

/** Depth-only elliptical cylinder standing in for the arm: hides the far side of the strap. */
export function createOccluder() {
  const material = new THREE.ShaderMaterial({
    uniforms: { uB: { value: 0.68 }, uTaper: { value: 0.035 }, uY0: { value: -6 }, uY1: { value: 1.2 } },
    vertexShader: /* glsl */ `
      uniform float uB, uTaper, uY0, uY1;
      void main() {
        float th = position.x * 6.2831853;
        float y = mix(uY0, uY1, position.y);
        float k = (1.0 + uTaper * max(-y, 0.0)) * 0.985;   // widens toward the elbow
        vec3 p = vec3(k * sin(th), y, uB * k * cos(th));
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
      }`,
    fragmentShader: /* glsl */ `void main() { gl_FragColor = vec4(0.0); }`,
    colorWrite: false,
    side: THREE.DoubleSide,
  });
  return { geometry: gridGeometry(96, 24, false), material };
}

/** Soft contact shadow ring on the skin around the strap edges. */
export function createShadowBand() {
  const material = new THREE.ShaderMaterial({
    uniforms: { uB: { value: 0.68 }, uW: { value: 1 }, uStrap: { value: 0.6 }, uStrength: { value: 0.45 } },
    vertexShader: /* glsl */ `
      uniform float uB, uW;
      varying vec2 vUv;
      varying float vFacing;
      void main() {
        vUv = uv;
        float th = position.x * 6.2831853;
        float y = (position.y - 0.5) * uW;
        vec3 p = vec3(1.002 * sin(th), y, uB * 1.002 * cos(th));
        vec3 n = normalize(vec3(uB * sin(th), 0.0, cos(th)));
        vFacing = (normalMatrix * n).z;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform float uW, uStrap, uStrength;
      varying vec2 vUv;
      varying float vFacing;
      void main() {
        float y = abs(vUv.y - 0.5) * uW;
        float e = uStrap * 0.5;
        float sh = 1.0 - smoothstep(e, e + 0.22, y);
        gl_FragColor = vec4(0.0, 0.0, 0.0, sh * uStrength * smoothstep(0.0, 0.3, vFacing));
      }`,
    transparent: true,
    depthWrite: false,
    toneMapped: false,
  });
  return { geometry: gridGeometry(128, 1, true), material };
}
