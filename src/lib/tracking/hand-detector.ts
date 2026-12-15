import type { HandLandmarker } from '@mediapipe/tasks-vision';
import { createContext2D, resize, type Frame } from '@/lib/canvas';
import { ShadowLift } from '@/lib/vision/shadow-lift';
import { confidenceOptions, createHandLandmarker } from './hand-landmarker';
import type { HandResult, Point3 } from './types';

/** size of the frame inside its zoomed-out copy */
const ZOOM_OUT = 0.4;
/** a palm shorter than this (wrist → knuckle, in frame heights) is better seen at full size */
const SMALL_PALM = 0.45;

/**
 * Finds hands in a video frame, helping the landmarker where it is weak: a dark frame is brightened,
 * and a hand too close to fit the frame is looked for in a zoomed-out copy with empty margins. While
 * searching, the two views take turns, so it costs no more than one detection a frame.
 */
export class HandDetector {
  private zoomedOut = false;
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
   */
  detect(frame: Frame, color: [number, number, number], now: number, searching: boolean): HandResult {
    const image = this.shadowLift.apply(frame, color);
    if (!this.zoomedOut) {
      const result = this.landmarker.detectForVideo(image, now);
      if (!result.landmarks.length && searching) this.zoomedOut = true;
      return result;
    }
    const found = this.landmarker.detectForVideo(this.zoomOut(image), now);
    const result = { ...found, landmarks: found.landmarks.map((hand) => hand.map(toFrame)) };
    const aspect = frame.width / frame.height;
    if (!result.landmarks.some((lm) => Math.hypot((lm[9].x - lm[0].x) * aspect, lm[9].y - lm[0].y) > SMALL_PALM)) {
      this.zoomedOut = false;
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
