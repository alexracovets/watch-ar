import type { Vec3 } from '@/lib/math/vec3';

/**
 * A watch model plus its fit spec, measured once from the model itself.
 *
 * Rig frame: X = across the wrist (lateral), Y = along the arm toward the fingers,
 * Z = out of the back of the wrist. Units = wrist half-width, so the skin is the ellipse
 * x² + (z/thick)² = 1. The model is scaled so its band loop sits on that ellipse (× snug).
 */
export interface WatchDef {
  id: string;
  name: string;
  url: string;
  /** model axes that run across the wrist, along the arm and out of the face */
  lat: Vec3;
  arm: Vec3;
  dor: Vec3;
  /** middle of the band loop (where the wrist goes), in model units */
  centre: Vec3;
  /** inner half-width / half-height of the band loop, in model units */
  innerLat: number;
  innerDor: number;
  /** band width along the arm, in model units (sizes the contact shadow) */
  bandArm: number;
  /** material names tinted by the strap colour */
  strapMats: string[];
  strapColor: string;
}

export const WATCHES: WatchDef[] = [
  {
    id: 'classic',
    name: 'Rose Gold Classic',
    url: '/models/watches/watches.glb',
    lat: [0, 0, 1], arm: [1, 0, 0], dor: [0, 1, 0],
    centre: [0, -3.22, 0], innerLat: 3.09, innerDor: 2.53, bandArm: 2.18,
    strapMats: ['Strap', 'StichBig', 'StichSmall'],
    strapColor: '#ffffff',
  },
  {
    id: 'omni',
    name: 'Hero Gauntlet',
    url: '/models/watches/ben_ten_watch.glb',
    lat: [1, 0, 0], arm: [0, 0, -1], dor: [0, 1, 0],
    centre: [0, 0.0735, 0], innerLat: 0.091, innerDor: 0.0715, bandArm: 0.256,
    strapMats: [],
    strapColor: '#ffffff',
  },
];
