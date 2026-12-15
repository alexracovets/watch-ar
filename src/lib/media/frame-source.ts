import * as THREE from 'three';
import { DemoHand } from '@/lib/demo/demo-hand';
import { DetectorClient } from '@/lib/tracking/detector-client';
import type { Detection } from '@/lib/tracking/wrist-tracker';
import { FrameSampler } from '@/lib/vision/frame-sampler';

export type SourceMode = 'camera' | 'clip' | 'demo';

export interface CameraInfo {
  id: string;
  label: string;
}

/** Which camera to open: one by its id, or the one that faces this way; by default the rear one. */
export interface CameraChoice {
  id?: string;
  facing?: 'user' | 'environment';
}

/**
 * Owns the frame source: the webcam, a recorded clip (both with the hand detector), or the synthetic
 * demo hand.
 * Every camera frame is copied once, and that copy is tracked, measured and shown: reading the
 * live video separately for each would let it advance in between, and the watch would trail it.
 * Lives outside React: the render loop reads it every frame, React only drives start/stop.
 */
export class FrameSource {
  readonly video: HTMLVideoElement;
  readonly demo: DemoHand;

  mode: SourceMode | null = null;
  width = 1280;
  height = 720;
  /** low-res pixels of the frame `next` returned last */
  readonly pixels = new FrameSampler();

  private readonly cameraCanvas: HTMLCanvasElement;
  private readonly cameraCtx: CanvasRenderingContext2D;
  private cameraTexture: THREE.CanvasTexture;
  private readonly demoTexture: THREE.CanvasTexture;
  private stream: MediaStream | null = null;
  private detector: DetectorClient | null = null;
  private detectorPending: Promise<DetectorClient> | null = null;
  private lastVideoTime = -1;
  private clipUrl: string | null = null;

  constructor() {
    this.video = document.createElement('video');
    this.video.playsInline = true;
    this.video.muted = true;
    this.demo = new DemoHand(1280, 720);
    this.cameraCanvas = document.createElement('canvas');
    this.cameraCtx = this.cameraCanvas.getContext('2d', { alpha: false })!;
    this.cameraTexture = frameTexture(this.cameraCanvas);
    this.demoTexture = frameTexture(this.demo.canvas);
  }

  get texture(): THREE.Texture {
    return this.mode === 'demo' ? this.demoTexture : this.cameraTexture;
  }

  /** Load the hand detector; once is enough. The picture runs without it until it is there. */
  async prepare(confidence: number) {
    this.detectorPending ??= DetectorClient.create(confidence);
    try {
      this.detector = await this.detectorPending;
    } catch (err) {
      this.detectorPending = null; // so it can be tried again
      throw err;
    }
  }

  /** @returns the settings of the camera that was opened */
  async startCamera({ id, facing = 'environment' }: CameraChoice = {}) {
    this.stop();
    this.stream = await navigator.mediaDevices.getUserMedia({
      video: {
        ...(id ? { deviceId: { exact: id } } : { facingMode: { ideal: facing } }),
        width: { ideal: 1280 },
        height: { ideal: 720 },
        frameRate: { ideal: 30 },
      },
      audio: false,
    });
    this.video.srcObject = this.stream;
    await this.playVideo('camera');
    return this.stream.getVideoTracks()[0]?.getSettings() ?? {};
  }

  /** Track a recorded video instead of the camera, over and over. */
  async startClip(file: Blob) {
    this.stop();
    this.clipUrl = URL.createObjectURL(file);
    this.video.src = this.clipUrl;
    this.video.loop = true;
    await this.playVideo('clip');
  }

  private async playVideo(mode: SourceMode) {
    await this.video.play();
    this.mode = mode;
    this.lastVideoTime = -1;
    this.grabFrame();
  }

  /** The plain camera picture, without the watch, for replaying later. Null when there is no camera. */
  async record(durationMs: number): Promise<Blob | null> {
    if (!this.stream) return null;
    const recorder = new MediaRecorder(this.stream, { videoBitsPerSecond: 8_000_000 });
    const chunks: Blob[] = [];
    recorder.ondataavailable = ({ data }) => chunks.push(data);
    const stopped = new Promise((resolve) => (recorder.onstop = resolve)); // also when the camera goes away
    recorder.start();
    setTimeout(() => recorder.state !== 'inactive' && recorder.stop(), durationMs);
    await stopped;
    return new Blob(chunks, { type: recorder.mimeType });
  }

  startDemo() {
    this.stop();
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
    await this.detector?.setConfidence(c);
  }

  /** Copy the current video frame; its size changes when a phone is rotated. */
  private grabFrame() {
    const { videoWidth: w, videoHeight: h } = this.video;
    if (w !== this.cameraCanvas.width || h !== this.cameraCanvas.height) {
      this.cameraCanvas.width = w;
      this.cameraCanvas.height = h;
      // a texture cannot change size once uploaded
      this.cameraTexture.dispose();
      this.cameraTexture = frameTexture(this.cameraCanvas);
    }
    this.width = w;
    this.height = h;
    this.cameraCtx.drawImage(this.video, 0, 0);
    this.cameraTexture.needsUpdate = true;
  }

  /**
   * Move on to the next frame (or step the demo hand); null when there is no new one yet. Hands are
   * looked for in the background, so what is returned may have been found in an earlier frame.
   * @param searching no wrist is followed yet
   */
  next(now: number, searching: boolean): Detection | null {
    if (this.mode === 'demo') {
      const r = this.demo.step(now);
      this.demoTexture.needsUpdate = true;
      this.pixels.sample(this.demo.canvas, this.width, this.height);
      return { result: r, submitted: true, delayed: false };
    }
    const { video, detector } = this;
    if (!this.mode || video.readyState < 2 || video.currentTime === this.lastVideoTime) return null;
    this.lastVideoTime = video.currentTime;
    this.grabFrame();
    this.pixels.sample(this.cameraCanvas, this.width, this.height);
    if (!detector) return { result: null, submitted: false, delayed: false };
    const earlier = detector.take();
    const submitted = detector.submit(this.cameraCanvas, this.pixels.meanColor(), now, searching);
    return { result: earlier ?? detector.take(), submitted, delayed: earlier !== null };
  }

  /** Calls back whenever there may be a new frame to show. @returns a function that stops it */
  onFrame(callback: () => void) {
    const { video } = this;
    let handle = 0;
    // the demo hand is drawn for every screen refresh, and so are browsers without video callbacks
    if (this.mode === 'demo' || !('requestVideoFrameCallback' in video)) {
      const tick = () => {
        handle = requestAnimationFrame(tick);
        callback();
      };
      tick();
      return () => cancelAnimationFrame(handle);
    }
    const tick = () => {
      handle = video.requestVideoFrameCallback(tick);
      callback();
    };
    tick();
    return () => video.cancelVideoFrameCallback(handle);
  }

  private stop() {
    this.stream?.getTracks().forEach((t) => t.stop());
    this.stream = null;
    this.video.srcObject = null;
    if (this.clipUrl) {
      this.video.removeAttribute('src');
      URL.revokeObjectURL(this.clipUrl);
      this.clipUrl = null;
    }
  }
}

function frameTexture(canvas: HTMLCanvasElement) {
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  // mipmaps would be rebuilt for every frame
  texture.generateMipmaps = false;
  texture.minFilter = THREE.LinearFilter;
  return texture;
}

let instance: FrameSource | null = null;

/** Client-only singleton (needs the DOM). */
export function getFrameSource() {
  instance ??= new FrameSource();
  return instance;
}
