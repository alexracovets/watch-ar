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
    tracking/             MediaPipe setup, One-Euro smoothing, wrist-pose solver
    vision/               arm-silhouette fit, light estimate, debug overlay
    watches/              catalogue, GLB loading, band fit, thumbnails
    media/                frame source (webcam stream or demo hand)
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

1. `TrackingDriver` (`useFrame`, priority −1) reads settings with `useTryOnStore.getState()`,
   runs detection → One-Euro smoothing → wrist pose → arm-silhouette fit, and writes the rig
   transform into a shared `TrackingFrame` object.
2. `WristRig`, `WatchModel`, `ArmOccluder`, `ContactShadow` and `SceneLights` read that object in
   their own `useFrame` and update three.js objects directly.
3. HUD stats (fps, tracked hand) are pushed to the store at most twice a second or on change.

The camera is orthographic in video pixels (`FrameCamera`, `manual`), so the 3D overlay lines up
with the video regardless of the canvas' CSS size.

### Adding a watch

Add an entry to `WATCHES` in `src/lib/watches/catalog.ts` and put the GLB in
`public/models/watches/`. The fit spec says which model axis runs across the wrist, along the
arm and out of the face, where the band loop's centre is, and its inner half-width/half-height;
the band loop is then scaled onto the measured wrist.
