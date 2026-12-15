import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { assetUrl } from '@/lib/asset-url';
import type { WatchDef } from './catalog';

const loader = new GLTFLoader();
const cache = new Map<string, Promise<THREE.Group>>();

/**
 * Load a watch model once; the scene and the thumbnails share the promise.
 * The returned promise is stable per URL, so it can be passed straight to React's `use()`.
 */
export function loadWatchModel(def: WatchDef) {
  let p = cache.get(def.url);
  if (!p) {
    p = loader.loadAsync(assetUrl(def.url)).then((g) => g.scene);
    cache.set(def.url, p);
  }
  return p;
}

/** model → rig orientation (rows = rig axes in model coordinates), band centre → origin */
export function orientMatrix(def: WatchDef) {
  const [a, b, c] = [def.lat, def.arm, def.dor];
  const R = new THREE.Matrix4().set(
    a[0], a[1], a[2], 0,
    b[0], b[1], b[2], 0,
    c[0], c[1], c[2], 0,
    0, 0, 0, 1,
  );
  R.setPosition(new THREE.Vector3(...def.centre).applyMatrix4(R).negate());
  return R;
}
