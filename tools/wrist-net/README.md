# wrist-net

Makes `src/lib/tracking/wrist-net.weights.json`: two small networks that turn MediaPipe's hand
landmarks into the pose of the wrist, and check its left/right label. They learn MediaPipe's
systematic errors from rendered hands whose true pose is known.

On rendered views kept out of the training: turn error 5° in the median and 19° at the 95th
percentile (13° and 74° with formulas alone); 92% of wrong left/right labels caught. All views come
from one 3D hand with varied proportions, so real hands will do somewhat worse.

```bash
# not dependencies of the app, so nothing is added to package.json
npm install --no-save esbuild playwright-core tsx

# the rigged hands (MIT, WebXR input profiles)
mkdir -p tools/wrist-net/assets && cd tools/wrist-net/assets
curl -LO https://cdn.jsdelivr.net/npm/@webxr-input-profiles/assets@1.0/dist/profiles/generic-hand/left.glb
curl -LO https://cdn.jsdelivr.net/npm/@webxr-input-profiles/assets@1.0/dist/profiles/generic-hand/right.glb
cd ../../..

node tools/wrist-net/generate.mjs 90 700   # needs Chrome; about 20 s per batch
npx tsx tools/wrist-net/train.ts 64 45     # a few minutes
```

Photos put into `backgrounds/` are used behind the hand. `data/`, `assets/` and `backgrounds/` are
not committed.
