# wrist-net

Makes `src/lib/tracking/wrist-net.weights.json`: three small networks that turn MediaPipe's hand
landmarks into the pose of the wrist, and check its left/right label. They learn MediaPipe's
systematic errors from rendered hands whose true pose is known.

On rendered views kept out of the training: turn error 5° in the median and 19° at the 95th
percentile (13° and 74° with formulas alone); 92% of wrong left/right labels caught. All views come
from one 3D hand with varied proportions, so real hands do worse. `real-poses.json` holds landmarks of 24 real poses (two phone videos
and MediaPipe's sample photos) with the turn judged by eye, and they take part in the training. On poses
left out of it, the error is about 7° on average (23° at worst). More hands from more people would help most. Check any change on poses left out of the training:
the error on the trained ones says nothing.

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
