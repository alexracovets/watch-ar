import { assetUrl } from '@/lib/asset-url';

/**
 * MediaPipe Hand Landmarker, fully local; GPU delegate with a CPU fallback.
 * The library is imported on demand: it is large and only needed once the camera starts.
 */
export async function createHandLandmarker(minConfidence = 0.5) {
  const { FilesetResolver, HandLandmarker } = await import('@mediapipe/tasks-vision');
  const fileset = await FilesetResolver.forVisionTasks(assetUrl('/mediapipe/wasm'));
  const options = (delegate: 'GPU' | 'CPU') => ({
    baseOptions: { modelAssetPath: assetUrl('/models/hand_landmarker.task'), delegate },
    runningMode: 'VIDEO' as const,
    numHands: 2,
    ...confidenceOptions(minConfidence),
  });
  try {
    return await HandLandmarker.createFromOptions(fileset, options('GPU'));
  } catch (err) {
    console.warn('GPU delegate failed, falling back to CPU', err);
    return HandLandmarker.createFromOptions(fileset, options('CPU'));
  }
}

export const confidenceOptions = (c: number) => ({
  minHandDetectionConfidence: c,
  minHandPresenceConfidence: c,
  minTrackingConfidence: c,
});
