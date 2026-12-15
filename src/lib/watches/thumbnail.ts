import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import type { WatchDef } from './catalog';
import { loadWatchModel, orientMatrix } from './model-loader';

let renderer: THREE.WebGLRenderer | null = null;
let envMap: THREE.Texture | null = null;
const cache = new Map<string, Promise<string>>();

function getRenderer() {
  if (!renderer) {
    renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
    renderer.setSize(256, 256, false);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.setClearColor(0x000000, 0);
    envMap = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture;
  }
  return { renderer, envMap: envMap! };
}

async function render(def: WatchDef) {
  const model = (await loadWatchModel(def)).clone(true);
  const { renderer, envMap } = getRenderer();
  const scene = new THREE.Scene();
  scene.environment = envMap;
  scene.add(new THREE.HemisphereLight(0xffffff, 0x404050, 1.2));
  const holder = new THREE.Group();
  holder.matrixAutoUpdate = false;
  holder.matrix.copy(orientMatrix(def));
  holder.add(model);
  scene.add(holder);
  holder.updateMatrixWorld(true);

  const box = new THREE.Box3().setFromObject(holder);
  const c = box.getCenter(new THREE.Vector3());
  const size = box.getSize(new THREE.Vector3());
  const R = Math.max(size.x, size.y) * 0.58;
  const cam = new THREE.OrthographicCamera(-R, R, R, -R, -100 * R, 100 * R);
  // look at the face (rig +Z) with 12 o'clock (rig −X) up
  cam.up.set(-1, 0, 0);
  cam.position.set(c.x, c.y, c.z + R * 4);
  cam.lookAt(c);
  renderer.render(scene, cam);
  return renderer.domElement.toDataURL('image/png');
}

/** Face-on PNG of the watch, rendered offscreen once and cached. */
export function watchThumbnail(def: WatchDef) {
  let p = cache.get(def.id);
  if (!p) {
    p = render(def);
    cache.set(def.id, p);
  }
  return p;
}
