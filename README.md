# WatchAR

Real-time webcam watch try-on, built with Next.js, React Three Fiber and shadcn/ui. A port of
`wrist-tryon` that keeps only the watches. Everything runs in the browser: hand tracking
(MediaPipe), rendering (three.js) and the camera. No video leaves the machine.

## Run

```bash
npm install      # also copies the MediaPipe WASM runtime into public/mediapipe
npm run dev      # http://localhost:3000
npm run build    # static export to out/
```

Camera access needs `localhost` or HTTPS. **Demo without camera** runs an animated synthetic
hand through the same pipeline.

To host under a sub-path (e.g. GitHub Pages), build with `NEXT_PUBLIC_BASE_PATH=/watchAR`.

URL shortcuts for a scripted demo: `?demo&watch=1&turn=180&debug` (`watch=off` hides the watch).

## In a shop

```html
<script src="https://YOUR-WATCHAR/embed.js" async></script>
<button data-watchar="diver" data-watchar-buy="Add to bag">Try it on</button>
```

The button opens the app over the page, with the product chosen by its `id` in the catalogue.
`data-watchar-camera` starts the camera at once. From a script: `WatchAR.open({ product, buy, camera, onEvent })`,
`WatchAR.select(product)`, `WatchAR.close()`. What the visitor does reaches the page as `watchar` events on
`window` (`event.detail.type`: `ready`, `product`, `try-on`, `on-wrist`, `photo`, `buy`, `close`), for the bag and
for analytics; pictures are never sent. A plain link works too: `?product=diver&mode=ar`. The shop's
page has to be served over HTTPS for the camera.

## Architecture

```
src/
  app/                    Next.js entry: layout (theme, fonts, TooltipProvider) + page
  components/
    ui/                   shared shadcn components (generated; don't put app logic here)
    atoms/                one shadcn primitive each, given an app meaning
    molecules/            atoms + shadcn composed into a field or a card
    organisms/            sections wired to the store
    templates/            page layout, no data
    pages/                template + organisms + page-level hooks
  scene/                  React Three Fiber scene (imperative, per-frame)
  store/                  zustand store: settings + session state
  hooks/                  React hooks (thumbnails, keyboard, URL params, sizing)
  config/                 control definitions the UI is generated from
  lib/                    framework-free logic
    tracking/             the wrist: hand selection, pose, size, and the tracker that fuses it all
    vision/               pixels only: frame sampling, patch motion, skin rotation, arm edges, light estimate
    watches/              catalogue, GLB loading, strap/case fit, thumbnails
    media/                frame source (webcam stream or demo hand) and the queue of its frames
    demo/                 synthetic hand
```

### UI layers (atomic design on top of shadcn)

| Layer | Built from | Examples |
|---|---|---|
| `ui/` | shadcn CLI | `Button`, `Slider`, `Card`, `Tabs`, `Select`, `Badge`, `Kbd` |
| atoms | one `ui/` component | `RangeSlider` (Slider), `ToggleSwitch` (Switch), `FieldLabel` (Label), `ValueBadge` / `StatusBadge` (Badge), `ShortcutKey` (Kbd), `ColorSwatch` (Button), `ModelThumbnail` (AspectRatio + Skeleton) |
| molecules | atoms + `ui/` | `SliderField`, `SwitchField`, `SelectField`, `ColorField`, `HintButton` (Button + Tooltip + Kbd), `OptionCard`, `SettingsCard`, `HudStats`, `ShortcutLegend` |
| organisms | molecules, store | `WatchCatalog`, `WatchFitSettings`, `WatchAppearanceSettings`, `TrackingSettings`, `ControlPanel`, `StageToolbar`, `StartOverlay`, `TryOnViewport` |
| templates | slots only | `TryOnTemplate` |
| pages | template + organisms | `TryOnPage` |

Rules: a layer imports only from layers below it. Only organisms (and pages) read the store.
Add new shadcn components with `npx shadcn@latest add <name>`, then wrap them in an atom or
molecule rather than using them raw in organisms where a reusable piece makes sense.

### Frame loop

The per-frame path never goes through React state:

The canvas renders on demand: `FrameClock` asks for one render per video frame (and after a settings
change), not per screen refresh.

1. `TrackingDriver` (`useFrame`, priority −2) reads settings with `useTryOnStore.getState()`,
   takes the next video frame, updates the `WristTracker` and writes the rig transform into a
   shared `TrackingFrame` object.
2. `WristRig`, `WatchModel`, `ArmOccluder`, `ContactShadow` and `SceneLights` read that object in
   their own `useFrame` (−1) and update three.js objects directly.
3. `WatchOverlay` (0) draws all of that into a picture of its own, around the wrist only (`WatchLayer`), and
   lays it over the video: as soft and grainy as the video, smeared when the arm moves fast, and faded as a
   whole.
4. HUD stats (fps, tracked hand) are pushed to the store at most twice a second or on change.

The picture plane of the camera (z = 0) is the video frame in pixels (`FrameCamera`, `manual`), so the
3D overlay lines up with the video regardless of the canvas' CSS size; the camera stands one focal
length away, which gives a wrist held close the perspective it has in life.

### Wrist tracking

`WristTracker` fuses two kinds of evidence on every new video frame:

- **Image motion** (`arm-motion`): how the forearm's pixels moved since the last frame. Precise
  and lag-free, and it keeps working when the fingers are out of frame, but it drifts.
- **Absolute measurements**: MediaPipe hand landmarks, and the two edges of the forearm
  (`arm-edges`), which give its centre line, direction (also with a bent wrist) and width.

Motion carries the pose, measurements correct it. Rotation about the arm is also seen in the skin
(`SkinRoll`): hairs and veins travel across the arm while its outline stays. When the hand is lost, the
watch stays as long as the skin looks as it did when the hand was last seen (`ArmMotion.reanchor`), or
as its rotation can be followed that way. In a fast turn the skin is blurred and nothing tells how far
the arm went, so the watch disappears at once rather than show the wrong side. The next look at the hand
then starts afresh.

`HandDetector` helps MediaPipe where it is weak: a dark frame is brightened (`shadow-lift`). When the
hand is lost, the frame is also searched with the wrist painted over (`WristEraser`): a watch that is worn
already cuts the hand off, and a fist behind one is often not seen at all. Then comes a zoomed-out copy,
which finds hands too close to fit the picture. The image on screen is untouched. It runs in a worker (`DetectorClient`) and
answers one to three frames late. `FrameQueue` holds the picture back by as much, 90 ms at most, so the
watch is drawn on the very frame its pose was measured in: shown at once, it would trail a fast turn by
some 20°. On a device that needs longer, the image motion carries the late answer to where the arm is
now. With **Landmarks** on, the label at the wrist shows the current basis: `hand`, `image` or
`hold`.

### Test clips

With **Landmarks** on, *Record clip* saves 10 seconds of the plain camera picture and *Open clip*
tracks such a video instead of the camera, on a loop. The line at the bottom of the picture sums up
the session: how often the watch was shown, what the pose rested on, and how much it twitched. Compare
it on the same clips before and after changing the tracker.

### Sizing

Scale comes from the palm (`palm-fit`): it is rigid, so fitting a fixed template to its five
landmarks gives pixels per metre at any viewing angle, unlike MediaPipe's own metric landmarks,
which change size as the hand turns. `wrist-net`, a 40 KB network trained on rendered hands
(`tools/wrist-net`), corrects what remains and reads the turn, slope and centre of the wrist.
`TurnFilter` then joins the turn with the width of the arm's outline: an arm that suddenly gets
narrower is turning, not moving away. Once the wrist's width is known, the visible arm edges refine
it.

`WristGauge` accumulates the measured width into a stable wrist cross-section. The strap is bent
onto it in the vertex shader, while the case keeps its real size in millimetres. One camera cannot
measure absolute size, so the circumference in the HUD is an estimate; "I know my wrist size"
replaces it with the real one.

### Light

`LightEstimator` sets brightness, tint and the side the light comes from. `RoomPanorama` turns the camera
picture into what the watch reflects: the colours and lamps of the room, plus the soft boxes of a watch
photographer, which is what makes metal and crystal look real. `ContactShadow` has a dark line where the
watch touches the skin, and a soft shadow cast away from the light.

### Adding a watch

`tools/watch-maker` builds five of the models from code, in millimetres (`node tools/watch-maker/build.mjs`);
`parts.mjs` has cases, bezels, dials, hands, bracelets and straps to make more. For any other model:

Add an entry to `WATCHES` in `src/lib/watches/catalog.ts` and put the GLB in
`public/models/watches/`. The fit spec says which model axis runs across the wrist, along the
arm and out of the face, where the band loop's centre is, and its inner half-width/half-height;
the band loop is then bent onto the measured wrist. `mmPerUnit` sets the real size: the case
diameter in millimetres divided by its diameter in model units. `glass` names the crystal's meshes, and
`credit` the author, if the licence asks for it.
