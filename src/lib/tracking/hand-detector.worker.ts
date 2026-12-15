import { HandDetector } from './hand-detector';
import type { DetectorReply, DetectorRequest } from './detector-client';

// Runs the hand detector off the main thread, so a slow phone keeps a smooth picture.

let detector: HandDetector | null = null;

const reply = (message: DetectorReply) => postMessage(message);

addEventListener('message', async ({ data }: MessageEvent<DetectorRequest>) => {
  if (data.type === 'frame') {
    const result = detector!.detect(data.image, data.color, data.time, data.searching, data.wrist);
    data.image.close();
    // only what is used: the library's own result object also carries fields that are costly to copy
    const { landmarks, worldLandmarks, handedness } = result;
    reply({ type: 'result', result: { landmarks, worldLandmarks, handedness } });
    return;
  }
  if (data.type === 'confidence') {
    await detector?.setConfidence(data.confidence);
    return;
  }
  try {
    detector = await HandDetector.create(data.confidence, data.assets);
    reply({ type: 'ready' });
  } catch (err) {
    reply({ type: 'failed', reason: String(err) });
  }
});
