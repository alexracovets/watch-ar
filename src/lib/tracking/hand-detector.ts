import type { HandLandmarker } from '@mediapipe/tasks-vision';
import { createContext2D, resize, type Frame } from '@/lib/canvas';
import { ShadowLift } from '@/lib/vision/shadow-lift';
import { confidenceOptions, createHandLandmarker } from './hand-landmarker';
import type { HandResult, Point3, WristSpot } from './types';
import { WristEraser } from './wrist-eraser';

/** size of the frame inside its zoomed-out copy */
const ZOOM_OUT = 0.4;
/** a palm shorter than this (wrist → knuckle, in frame heights) is better seen at full size */
const SMALL_PALM = 0.45;

/** ways to look at the frame: as it is, without what is worn on the wrist, and from farther away */
type View = 'plain' | 'bare' | 'far';

/**
 * Finds hands in a video frame, helping the landmarker where it is weak: a dark frame is brightened,
 * a watch that is worn already, which cuts the hand off from the arm, is painted over, and a hand too
 * close to fit the frame is looked for in a zoomed-out copy with empty margins. While searching, the
 * views take turns, so it costs no more than one detection a frame.
 */
export class HandDetector {
  private view: View = 'plain';
  private readonly eraser = new WristEraser();
  private readonly shadowLift = new ShadowLift();
  private readonly margins = createContext2D({ alpha: false });

  private constructor(private readonly landmarker: HandLandmarker) {}

  static async create(confidence: number, assets: string) {
    const landmarker = await createHandLandmarker(confidence, assets);
    // the first detection builds the GPU programs, which takes a while: better now than on camera
    const blank = createContext2D({ alpha: false });
    resize(blank, 640, 360);
    blank.fillRect(0, 0, 640, 360);
    landmarker.detectForVideo(blank.canvas, performance.now());
    return new HandDetector(landmarker);
  }

  setConfidence(confidence: number) {
    return this.landmarker.setOptions(confidenceOptions(confidence));
  }

  /**
   * @param color mean colour of the frame, 0..255 per channel
   * @param searching no wrist is followed yet. Once one is, image motion carries it more steadily
   * than a zoomed-out detection would.
   * @param wrist where the wrist is, or was a moment ago
   */
  detect(frame: Frame, color: [number, number, number], now: number, searching: boolean, wrist: WristSpot | null): HandResult {
    const image = this.shadowLift.apply(frame, color);
    if (this.view === 'bare' && !wrist) this.view = 'plain';
    if (this.view !== 'far') {
      // once it helps to paint the wrist over, keep doing so
      const seen = this.view === 'bare' ? this.eraser.erase(image, wrist!) : image;
      const result = this.landmarker.detectForVideo(seen, now);
      if (!result.landmarks.length && searching) this.view = this.view === 'plain' && wrist ? 'bare' : 'far';
      return result;
    }
    const found = this.landmarker.detectForVideo(this.zoomOut(image), now);
    const result = { ...found, landmarks: found.landmarks.map((hand) => hand.map(toFrame)) };
    const aspect = frame.width / frame.height;
    if (!result.landmarks.some((lm) => Math.hypot((lm[9].x - lm[0].x) * aspect, lm[9].y - lm[0].y) > SMALL_PALM)) {
      this.view = 'plain';
    }
    return result;
  }

  private zoomOut(image: Frame) {
    const { width: w, height: h } = image;
    resize(this.margins, w, h);
    const margin = (1 - ZOOM_OUT) / 2;
    this.margins.drawImage(image, w * margin, h * margin, w * ZOOM_OUT, h * ZOOM_OUT);
    return this.margins.canvas;
  }
}

/** a landmark of the zoomed-out copy in coordinates of the frame itself */
const toFrame = ({ x, y, z }: Point3): Point3 => ({
  x: (x - 0.5) / ZOOM_OUT + 0.5,
  y: (y - 0.5) / ZOOM_OUT + 0.5,
  z: z / ZOOM_OUT,
});
