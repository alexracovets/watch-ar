export const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

export const mean = (v: number[]) => v.reduce((a, b) => a + b, 0) / v.length;

export const median = (v: number[]) => [...v].sort((a, b) => a - b)[v.length >> 1];

/** a − b wrapped to −π..π */
export const angleDiff = (a: number, b: number) => Math.atan2(Math.sin(a - b), Math.cos(a - b));
