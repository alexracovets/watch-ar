import { wristAxes } from './wrist-pose';
import type { WristTracker } from './wrist-tracker';

const BONES = [
  [0, 1], [1, 2], [2, 3], [3, 4], [0, 5], [5, 6], [6, 7], [7, 8], [5, 9], [9, 10], [10, 11],
  [11, 12], [9, 13], [13, 14], [14, 15], [15, 16], [13, 17], [17, 18], [18, 19], [19, 20], [0, 17],
];

interface DebugInput {
  width: number;
  height: number;
  mirror: boolean;
  /** one line at the bottom of the picture */
  caption: string;
}

const BASIS_COLOR = { hand: '#5aff8c', image: '#ffd24a', hold: '#ff5a5a' };
const AXIS_PX = 70;

/** Landmarks, the fitted arm edges (yellow), the wrist axes, and what the pose currently rests on. */
export function drawDebugOverlay(ctx: CanvasRenderingContext2D, tracker: WristTracker, { width: W, height: H, mirror, caption }: DebugInput) {
  ctx.clearRect(0, 0, W, H);
  ctx.font = '20px sans-serif';
  ctx.fillStyle = '#fff';
  ctx.fillText(caption, 16, H - 16);
  const { state } = tracker;
  if (!state) return;
  const flipX = (x: number) => (mirror ? W - x : x);
  const line = (x0: number, y0: number, x1: number, y1: number) => {
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.lineTo(x1, y1);
    ctx.stroke();
  };
  const dot = (x: number, y: number, r: number) => {
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  };

  ctx.lineWidth = 2;
  ctx.strokeStyle = 'rgba(120,220,255,0.8)';
  ctx.fillStyle = '#fff';
  const points = tracker.hand?.lm.map((p) => [flipX(p.x * W), p.y * H]);
  if (points) {
    for (const [a, b] of BONES) line(points[a][0], points[a][1], points[b][0], points[b][1]);
    for (const [x, y] of points) dot(x, y, 3.5);
  }

  ctx.strokeStyle = ctx.fillStyle = '#ffd24a';
  for (const [x0, y0, x1, y1] of tracker.edges?.lines ?? []) {
    line(flipX(x0), y0, flipX(x1), y1);
    dot(flipX(x0), y0, 4);
    dot(flipX(x1), y1, 4);
  }

  const { axisLat, axisArm, axisDorsal } = wristAxes(state, mirror);
  const ox = flipX(state.x);
  const oy = state.y;
  ctx.font = '12px sans-serif';
  ctx.lineWidth = 3;
  for (const [axis, color, name] of [
    [axisLat, '#ff5a5a', 'lat'],
    [axisArm, '#5aff8c', 'arm'],
    [axisDorsal, '#5aa0ff', 'back'],
  ] as const) {
    const x = ox + axis[0] * AXIS_PX;
    const y = oy - axis[1] * AXIS_PX;
    ctx.strokeStyle = ctx.fillStyle = color;
    line(ox, oy, x, y);
    ctx.fillText(name, x + 4, y);
  }
  ctx.fillStyle = BASIS_COLOR[tracker.basis];
  ctx.fillText(tracker.basis, ox + 8, oy + 18);
}
