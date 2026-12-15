import * as THREE from 'three';
import type { HandResult } from '@/lib/tracking/types';

/** a copy of a camera frame */
interface Picture {
  readonly canvas: HTMLCanvasElement;
  readonly texture: THREE.CanvasTexture;
}

/** One camera frame, and what the hand detector has to say about it. */
export interface Shot extends Picture {
  /** when it was taken, milliseconds */
  time: number;
  /** the detector was given this frame… */
  asked: boolean;
  /** …and this is its answer, once it is there */
  result: HandResult | null;
  /** it has been on screen */
  shown: boolean;
}

/** the picture never falls behind the camera by more than this */
const MAX_WAIT_MS = 90;
/** answers in a row that were there a frame early before the picture catches up by one */
const EARLY_ANSWERS = 15;

/**
 * Holds back the newest frames until the detector has answered about them. The picture then runs two
 * or three frames behind the camera, which hardly shows, and the watch is drawn on the very frame its
 * pose was measured in. Shown at once, it would trail a moving hand by as much.
 */
export class FrameQueue {
  private waiting: Shot[] = [];
  /** pictures of frames that are no longer needed, to be drawn over */
  private spare: Picture[] = [];
  private onScreen: Shot | null = null;
  /** how often in a row the answer about the next frame was there before its turn */
  private early = 0;
  private readyBefore = false;

  /** The frame on screen. */
  get current() {
    return this.onScreen;
  }

  /** Copy a frame to the end of the queue. */
  add(source: HTMLVideoElement, time: number): Shot {
    const { videoWidth: width, videoHeight: height } = source;
    const { canvas, texture } = this.spare.pop() ?? createPicture();
    // a texture cannot change size once uploaded
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
      texture.dispose();
    }
    canvas.getContext('2d', { alpha: false })!.drawImage(source, 0, 0);
    texture.needsUpdate = true;
    const shot: Shot = { canvas, texture, time, asked: false, result: null, shown: false };
    this.waiting.push(shot);
    return shot;
  }

  /** Put the next frame on screen, or null if it is better to wait for the detector. */
  advance(now: number): Shot | null {
    const [next, after] = this.waiting;
    if (!isReady(next) && now - next.time < MAX_WAIT_MS) {
      this.early = 0;
      this.readyBefore = false;
      return null;
    }
    if (next.asked) this.early = this.readyBefore ? this.early + 1 : 0;
    if (this.early >= EARLY_ANSWERS && after && isReady(after)) {
      this.spare.push(this.waiting.shift()!); // the detector has become faster: skip one
      this.early = 0;
    }
    if (this.onScreen) this.spare.push(this.onScreen);
    this.onScreen = this.waiting.shift()!;
    this.onScreen.shown = true;
    this.readyBefore = this.waiting.length > 0 && isReady(this.waiting[0]);
    return this.onScreen;
  }

  /** Forget the frames that wait; the one on screen stays. */
  clear() {
    this.spare.push(...this.waiting);
    this.waiting = [];
    this.early = 0;
    this.readyBefore = false;
  }
}

const isReady = ({ asked, result }: Shot) => !asked || result !== null;

function createPicture(): Picture {
  const canvas = document.createElement('canvas');
  return { canvas, texture: frameTexture(canvas) };
}

export function frameTexture(canvas: HTMLCanvasElement) {
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  // mipmaps would be rebuilt for every frame
  texture.generateMipmaps = false;
  texture.minFilter = THREE.LinearFilter;
  return texture;
}
