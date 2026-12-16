/**
 * MediaPipe Hand Landmarker, fully local; GPU delegate with a CPU fallback.
 * The library is imported on demand: it is large and only needed once the camera starts.
 * @param assets URL of the public folder
 */
export async function createHandLandmarker(minConfidence: number, assets: string) {
  const { FilesetResolver, HandLandmarker } = await import('@mediapipe/tasks-vision');
  // the classic (non-module) runtime, also in the worker: Next bundles workers as classic scripts
  const fileset = await FilesetResolver.forVisionTasks(`${assets}mediapipe/wasm`);
  const options = (delegate: 'GPU' | 'CPU') => ({
    baseOptions: { modelAssetPath: `${assets}models/hand_landmarker.task`, delegate },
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

/**
 * Finding a hand anew is what the model is bad at, in the dark or with a fist, so it should rather hold on
 * to the one it has: following takes much less confidence than finding. The tracker sorts out what is
 * wrong (see HandSelector and TurnFilter).
 */
export const confidenceOptions = (c: number) => ({
  minHandDetectionConfidence: 0.6 * c,
  minHandPresenceConfidence: 0.4 * c,
  minTrackingConfidence: 0.4 * c,
});
