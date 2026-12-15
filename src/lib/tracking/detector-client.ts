import { assetUrl } from '@/lib/asset-url';
import { HandDetector } from './hand-detector';
import type { HandResult, WristSpot } from './types';

type Color = [number, number, number];

export type DetectorRequest =
  | { type: 'start'; confidence: number; assets: string }
  | { type: 'confidence'; confidence: number }
  | { type: 'frame'; image: ImageBitmap; color: Color; time: number; searching: boolean; wrist: WristSpot | null };

export type DetectorReply = { type: 'ready' } | { type: 'failed'; reason: string } | { type: 'result'; result: HandResult };

/**
 * Hand detection that never holds up the picture. Frames are handed over with `submit` whenever the
 * detector is idle; the answer is picked up with `take` some frames later. Runs in a worker, or on
 * the main thread where that is not possible, in which case the answer is there at once.
 */
export class DetectorClient {
  private answer: HandResult | null = null;
  private busy = false;

  private constructor(private readonly backend: Worker | HandDetector) {
    if (backend instanceof HandDetector) return;
    backend.onmessage = ({ data }: MessageEvent<DetectorReply>) => {
      if (data.type !== 'result') return;
      this.answer = data.result;
      this.busy = false;
    };
    backend.onerror = () => (this.busy = false);
  }

  static async create(confidence: number) {
    // absolute, because a worker resolves relative URLs against its own script
    const assets = new URL(assetUrl('/'), location.href).href;
    try {
      return new DetectorClient(await startWorker({ type: 'start', confidence, assets }));
    } catch (err) {
      console.warn('Hand detection falls back to the main thread', err);
      return new DetectorClient(await HandDetector.create(confidence, assets));
    }
  }

  async setConfidence(confidence: number) {
    if (this.backend instanceof HandDetector) await this.backend.setConfidence(confidence);
    else this.backend.postMessage({ type: 'confidence', confidence } satisfies DetectorRequest);
  }

  /** Start on this frame, unless an earlier one is still being worked on. @returns whether it was taken */
  submit(frame: HTMLCanvasElement, color: Color, time: number, searching: boolean, wrist: WristSpot | null) {
    const { backend } = this;
    if (backend instanceof HandDetector) {
      this.answer = backend.detect(frame, color, time, searching, wrist);
      return true;
    }
    if (this.busy) return false;
    this.busy = true;
    createImageBitmap(frame).then(
      (image) => backend.postMessage({ type: 'frame', image, color, time, searching, wrist } satisfies DetectorRequest, [image]),
      () => (this.busy = false), // the frame went away, e.g. the camera was switched
    );
    return true;
  }

  /** The answer to the last submitted frame, once; null while there is none. */
  take() {
    const { answer } = this;
    this.answer = null;
    return answer;
  }
}

function startWorker(request: DetectorRequest) {
  return new Promise<Worker>((resolve, reject) => {
    const worker = new Worker(new URL('./hand-detector.worker.ts', import.meta.url), { type: 'module' });
    const fail = (reason: unknown) => {
      worker.terminate();
      reject(reason);
    };
    worker.onerror = (event) => fail(event.message);
    worker.onmessage = ({ data }: MessageEvent<DetectorReply>) => (data.type === 'ready' ? resolve(worker) : fail(data));
    worker.postMessage(request);
  });
}
