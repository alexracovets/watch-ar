import type { Vec3 } from '@/lib/math/vec3';

/**
 * A watch model plus its fit spec, measured once from the model itself.
 *
 * Rig frame: X = across the wrist (lateral), Y = along the arm toward the fingers,
 * Z = out of the back of the wrist. Units = wrist half-width, so the skin is the ellipse
 * x² + (z/thick)² = 1. The band loop is bent onto that ellipse (× snug); the case keeps its real
 * size, so it looks smaller on a big wrist, as it would in a mirror.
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
  /** real size: millimetres per model unit, e.g. case diameter in mm / its diameter in the model */
  mmPerUnit: number;
  /** band width and case length along the arm, in model units (they shape the contact shadow) */
  bandArm: number;
  caseArm: number;
  /** meshes of the crystal over the dial */
  glass: string[];
  /** names of the materials that take the strap colour: tinted if they have a texture, else replaced */
  strapMats: string[];
  strapColor: string;
  /** who made the model, where its licence asks to say so */
  credit?: { author: string; url: string };
}

/** models made by tools/watch-maker: in millimetres, already in rig axes, around one and the same wrist */
const OWN = {
  lat: [1, 0, 0], arm: [0, 1, 0], dor: [0, 0, 1],
  centre: [0, 0, 0], innerLat: 31, innerDor: 21.5,
  mmPerUnit: 1,
  glass: ['Glass'],
  strapColor: '#ffffff',
} satisfies Partial<WatchDef>;

export const WATCHES: WatchDef[] = [
  { ...OWN, id: 'diver', name: 'Steel Diver', url: '/models/watches/diver.glb', bandArm: 20, caseArm: 42, strapMats: [] },
  { ...OWN, id: 'chronograph', name: 'Panda Chronograph', url: '/models/watches/chronograph.glb', bandArm: 20, caseArm: 41, strapMats: ['Strap'], strapColor: '#1d1a19' },
  { ...OWN, id: 'dress', name: 'Golden Dress', url: '/models/watches/dress.glb', bandArm: 17, caseArm: 36, strapMats: [] },
  {
    id: 'classic',
    name: 'Rose Gold Classic',
    url: '/models/watches/watches.glb',
    lat: [0, 0, 1], arm: [1, 0, 0], dor: [0, 1, 0],
    centre: [0, -3.22, 0], innerLat: 3.09, innerDor: 2.53,
    mmPerUnit: 9.66, // 40 mm case
    bandArm: 2.18, caseArm: 4.14,
    glass: ['Glass_0'],
    strapMats: ['Strap', 'StichBig', 'StichSmall'],
    strapColor: '#ffffff',
    credit: { author: 'kropaman', url: 'https://sketchfab.com/3d-models/watches-de33e9b3f0624d01834229f51e05c996' },
  },
  { ...OWN, id: 'field', name: 'Field', url: '/models/watches/field.glb', bandArm: 20, caseArm: 40, strapMats: ['Strap'], strapColor: '#5a5c41' },
  { ...OWN, id: 'smart', name: 'Smart', url: '/models/watches/smart.glb', bandArm: 26, caseArm: 38, strapMats: ['Strap'], strapColor: '#22252b' },
  {
    id: 'omni',
    name: 'Hero Gauntlet',
    url: '/models/watches/ben_ten_watch.glb',
    lat: [1, 0, 0], arm: [0, 0, -1], dor: [0, 1, 0],
    centre: [0, 0.0735, 0], innerLat: 0.091, innerDor: 0.0715,
    mmPerUnit: 330, // 84 mm long, for a 17 cm wrist
    bandArm: 0.256, caseArm: 0.256,
    glass: [],
    strapMats: [],
    strapColor: '#ffffff',
    credit: { author: 'RoughnessPub', url: 'https://sketchfab.com/3d-models/ben-ten-watch-150400a5be84470d89da56723aae04c3' },
  },
];
