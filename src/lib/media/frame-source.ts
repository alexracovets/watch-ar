import * as THREE from 'three';
import type { HandLandmarker } from '@mediapipe/tasks-vision';
import { DemoHand } from '@/lib/demo/demo-hand';
import { confidenceOptions, createHandLandmarker } from '@/lib/tracking/hand-landmarker';
import type { HandResult } from '@/lib/tracking/types';

export type SourceMode = 'camera' | 'demo';

export interface CameraInfo {
  id: string;
  label: string;
}

/**
 * Owns the frame source: the webcam stream (+ MediaPipe landmarker) or the synthetic demo hand.
 * Lives outside React: the render loop reads it every frame, React only drives start/stop.
 */
export class FrameSource {
  readonly video: HTMLVideoElement;
  readonly demo: DemoHand;
  readonly videoTexture: THREE.VideoTexture;
  readonly demoTexture: THREE.CanvasTexture;

  mode: SourceMode | null = null;
  width = 1280;
  height = 720;

  private stream: MediaStream | null = null;
  private landmarker: HandLandmarker | null = null;
  private landmarkerPending: Promise<HandLandmarker> | null = null;
  private lastVideoTime = -1;
  private lastResult: HandResult | null = null;

  constructor() {
    this.video = document.createElement('video');
    this.video.playsInline = true;
    this.video.muted = true;
    this.demo = new DemoHand(1280, 720);
    this.videoTexture = new THREE.VideoTexture(this.video);
    this.videoTexture.colorSpace = THREE.SRGBColorSpace;
    this.demoTexture = new THREE.CanvasTexture(this.demo.canvas);
    this.demoTexture.colorSpace = THREE.SRGBColorSpace;
  }

  /** the image the tracker sees, for pixel sampling */
  get image(): CanvasImageSource {
    return this.mode === 'camera' ? this.video : this.demo.canvas;
  }

  get texture(): THREE.Texture {
    return this.mode === 'camera' ? this.videoTexture : this.demoTexture;
  }

  private ensureLandmarker(confidence: number) {
    this.landmarkerPending ??= createHandLandmarker(confidence).then((l) => (this.landmarker = l));
    return this.landmarkerPending;
  }

  /** @param onModelLoad called when the hand-tracking model starts downloading (first start only) */
  async startCamera(deviceId: string | undefined, confidence: number, onModelLoad?: () => void) {
    this.stopStream();
    this.stream = await navigator.mediaDevices.getUserMedia({
      video: {
        deviceId: deviceId ? { exact: deviceId } : undefined,
        width: { ideal: 1280 },
        height: { ideal: 720 },
        frameRate: { ideal: 30 },
      },
      audio: false,
    });
    this.video.srcObject = this.stream;
    await this.video.play();
    if (!this.landmarker) onModelLoad?.();
    await this.ensureLandmarker(confidence);
    this.mode = 'camera';
    this.width = this.video.videoWidth;
    this.height = this.video.videoHeight;
    this.lastResult = null;
    return this.stream.getVideoTracks()[0]?.getSettings().deviceId;
  }

  startDemo() {
    this.stopStream();
    this.mode = 'demo';
    this.width = this.demo.W;
    this.height = this.demo.H;
  }

  async listCameras(): Promise<CameraInfo[]> {
    const devices = await navigator.mediaDevices.enumerateDevices();
    return devices
      .filter((d) => d.kind === 'videoinput')
      .map((d, i) => ({ id: d.deviceId, label: d.label || `Camera ${i + 1}` }));
  }

  async setConfidence(c: number) {
    await this.landmarker?.setOptions(confidenceOptions(c));
  }

  /** Run detection for this frame (or step the demo hand). Returns the latest result. */
  detect(now: number): HandResult | null {
    if (this.mode === 'demo') {
      const r = this.demo.step(now);
      this.demoTexture.needsUpdate = true;
      return r;
    }
    if (this.mode === 'camera' && this.landmarker && this.video.readyState >= 2 && this.video.currentTime !== this.lastVideoTime) {
      this.lastVideoTime = this.video.currentTime;
      this.lastResult = this.landmarker.detectForVideo(this.video, now);
    }
    return this.lastResult;
  }

  private stopStream() {
    this.stream?.getTracks().forEach((t) => t.stop());
    this.stream = null;
  }
}

let instance: FrameSource | null = null;

/** Client-only singleton (needs the DOM). */
export function getFrameSource() {
  instance ??= new FrameSource();
  return instance;
}
