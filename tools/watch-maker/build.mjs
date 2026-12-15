import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js';
import { MODELS } from './watches.mjs';

// the exporter was written for browsers
globalThis.FileReader ??= class {
  readAsArrayBuffer(blob) {
    blob.arrayBuffer().then((buffer) => {
      this.result = buffer;
      this.onloadend();
    });
  }
};

const only = process.argv.slice(2);
for (const [name, make] of Object.entries(MODELS)) {
  if (only.length && !only.includes(name)) continue;
  const { scene, ...size } = make();
  let triangles = 0;
  scene.traverse((o) => (triangles += o.geometry ? o.geometry.index.count / 3 : 0));
  const glb = await new GLTFExporter().parseAsync(scene, { binary: true });
  writeFileSync(fileURLToPath(new URL(`../../public/models/watches/${name}.glb`, import.meta.url)), Buffer.from(glb));
  console.log(name, `${Math.round(glb.byteLength / 1024)} KB`, `${triangles} triangles`, JSON.stringify(size));
}
