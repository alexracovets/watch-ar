import * as THREE from 'three';

/** side of the square texture the watch is drawn into, pixels */
const SIZE = 1024;
/** half the side of the square around the wrist that is drawn, in wrist half-widths */
const REACH = 2.6;

/** The square of the camera picture that the layer covers: frame pixels, origin at the centre, y up. */
interface Region {
  x: number;
  y: number;
  half: number;
}

/**
 * The watch is drawn into a picture of its own, only around the wrist, and laid over the video
 * afterwards. That lets it be as soft, grainy and smeared as the video is, and fade as a whole.
 */
export class WatchLayer {
  readonly target = new THREE.WebGLRenderTarget(SIZE, SIZE, { type: THREE.HalfFloatType, samples: 4 });
  readonly region: Region = { x: 0, y: 0, half: 1 };
  /** share of the texture that is in use, per side */
  share = 1;

  private readonly camera = new THREE.PerspectiveCamera();

  /**
   * @param middle the watch's place in the scene; @param halfWidth of the wrist, frame pixels
   * @param sharpness screen pixels per frame pixel
   */
  render(
    gl: THREE.WebGLRenderer,
    scene: THREE.Scene,
    camera: THREE.PerspectiveCamera,
    frame: { width: number; height: number },
    { middle, halfWidth, sharpness }: { middle: THREE.Vector3; halfWidth: number; sharpness: number },
  ) {
    const half = REACH * halfWidth;
    Object.assign(this.region, { x: middle.x, y: middle.y, half });
    const pixels = Math.min(SIZE, Math.ceil(2 * half * sharpness));
    this.share = pixels / SIZE;

    this.camera.copy(camera, false);
    this.camera.setViewOffset(frame.width, frame.height, frame.width / 2 + middle.x - half, frame.height / 2 - middle.y - half, 2 * half, 2 * half);
    this.target.viewport.set(0, 0, pixels, pixels);
    this.into(gl, () => {
      gl.clear();
      gl.render(scene, this.camera);
    });
  }

  /** Build the programs for what is in the scene ahead of time. */
  compile(gl: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera) {
    // they differ from those that draw to the screen
    return this.into(gl, () => gl.compileAsync(scene, camera));
  }

  private into<T>(gl: THREE.WebGLRenderer, draw: () => T) {
    const before = gl.getRenderTarget();
    gl.setRenderTarget(this.target);
    const result = draw();
    gl.setRenderTarget(before);
    return result;
  }

  dispose() {
    this.target.dispose();
  }
}

/** how soft a camera's picture is at best: lens, sensor and compression together, frame pixels */
const SOFTNESS = 0.8;
const GRAIN = 0.01;

/** Lays the layer over the video, as if the same camera had filmed it. */
export function createLayerMaterial(layer: WatchLayer) {
  return new THREE.ShaderMaterial({
    uniforms: {
      uLayer: { value: layer.target.texture },
      uShare: { value: 1 },
      /** one frame pixel in the region's own units, where it is 1 wide */
      uPixel: { value: 1 },
      /** how far the watch moved while the shutter was open, region units */
      uSmear: { value: new THREE.Vector2() },
      uOpacity: { value: 1 },
      uSeed: { value: 0 },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform sampler2D uLayer;
      uniform float uShare, uPixel, uOpacity, uSeed;
      uniform vec2 uSmear;
      varying vec2 vUv;
      const float SOFTNESS = ${SOFTNESS.toFixed(2)};
      float hash(vec2 p) {
        vec3 q = fract(vec3(p.xyx) * 0.1031);
        q += dot(q, q.yzx + 33.33);
        return fract((q.x + q.y) * q.z);
      }
      vec4 look(vec2 at) {
        // half a texel of margin, or the unused part of the texture would bleed in
        return texture2D(uLayer, clamp(at * uShare, 0.0, uShare - 0.001));
      }
      void main() {
        float smear = length(uSmear);
        vec2 along = smear > 1e-5 ? uSmear / smear : vec2(1.0, 0.0);
        vec2 across = vec2(-along.y, along.x) * uPixel * SOFTNESS;
        // the smear is a box, the softness a bell: along the movement the wider of the two
        float reach = max(uPixel * SOFTNESS * 1.5, smear * 0.5);
        float jitter = smear > uPixel * 3.0 ? hash(gl_FragCoord.xy) - 0.5 : 0.0;
        vec4 sum = vec4(0.0);
        float total = 0.0;
        for (int i = -3; i <= 3; i++) {
          float s = (float(i) + jitter) / 3.0;
          float weight = smear > uPixel * 3.0 ? 1.0 : exp(-2.0 * s * s);
          vec2 at = vUv + along * reach * s;
          sum += weight * (0.5 * look(at) + 0.25 * look(at + across) + 0.25 * look(at - across));
          total += weight;
        }
        vec4 c = sum / total;
        float alpha = clamp(c.a, 0.0, 1.0);
        if (alpha < 0.002) discard;
        gl_FragColor = vec4(c.rgb / alpha, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        gl_FragColor.rgb += (hash(floor(vUv / uPixel) + uSeed) - 0.5) * 2.0 * ${GRAIN.toFixed(3)};
        alpha *= uOpacity;
        gl_FragColor = vec4(clamp(gl_FragColor.rgb, 0.0, 1.0) * alpha, alpha);
      }`,
    depthTest: false,
    depthWrite: false,
    transparent: true,
    premultipliedAlpha: true,
    blending: THREE.CustomBlending,
    blendSrc: THREE.OneFactor,
    blendDst: THREE.OneMinusSrcAlphaFactor,
  });
}
