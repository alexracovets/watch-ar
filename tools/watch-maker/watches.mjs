import * as THREE from 'three';
import {
  bandPath, bar, baton, bracelet, circle, clock, crown, crystal, dial, hand, leaf, lugs, marks, number, Parts, plate, roundedRect,
  strap, turned, WRIST,
} from './parts.mjs';

const material = (color, metalness, roughness, more = {}) =>
  new THREE.MeshStandardMaterial({ color: new THREE.Color(color), metalness, roughness, ...more });
const glass = () => material('#ffffff', 0, 0.05, { transparent: true, opacity: 0.1 });
const lume = () => material('#e9f2dd', 0, 0.6);

/** height of the case back above the arm's centre */
const BACK = WRIST.b + 0.2;
/** ten past ten, as in every watch picture; shares of a full circle */
const TIME = { hour: (10 + 9 / 60) / 12, minute: 9.4 / 60, second: 36 / 60 };

const each = (parts, name, list) => list.forEach((g) => parts.face(name, g));
/** the disc that holds the hands */
const hub = (radius, z, height) => turned([[radius, z], [radius, z + height], [0, z + height + 0.1]], 32);
/** middle hours, where the date and the 12 o'clock mark are not */
const HOURS = [1, 2, 4, 5, 7, 8, 10, 11];

/** Steel sports watch with a turning bezel, on a three-link bracelet. 42 mm. */
function diver() {
  const p = new Parts();
  const R = 21;
  const top = BACK + 10;
  p.face('Case', turned([[0, BACK], [R - 3, BACK], [R - 0.6, BACK + 2.2], [R, BACK + 3.2], [R, top - 2.6], [R - 0.8, top - 1.9], [15, top - 1.9]]));
  p.face('Case', turned([[R - 0.4, top - 1.9], [R - 0.2, top - 1.3], [R - 0.2, top - 0.2], [R - 0.9, top + 0.5], [R - 1.5, top + 0.65], [R - 1.5, top + 0.3]]));
  each(p, 'Case', marks(circle(90), { radius: R + 0.1, length: 0.6, width: 0.7, height: 1.5, z: top - 1.5 })); // coin edge
  p.face('Insert', turned([[R - 1.4, top + 0.45], [16, top + 1.15], [15.4, top + 1.15], [15.4, top - 1]]));
  const slope = (r) => top + 0.45 + ((R - 1.4 - r) * 0.7) / (R - 1.4 - 16);
  each(p, 'Lume', marks(circle(60, circle(12)).filter((h) => h < 3), { radius: 19.1, length: 1.2, width: 0.3, height: 0.12, z: slope(18.4) }));
  each(p, 'Lume', marks([1, 3, 5, 7, 9, 11], { radius: 19.2, length: 2.6, width: 0.75, height: 0.2, z: slope(17.9) }));
  for (const minutes of [10, 20, 30, 40, 50]) {
    const a = clock(minutes / 5);
    const spot = { x: 17.75 * Math.sin(a), y: 17.75 * Math.cos(a), z: slope(17.75) + 0.1 };
    p.face('Lume', number(minutes, { ...spot, size: 2.5, turn: -a, weight: 0.17, height: 0.14 }));
  }
  p.face('Lume', new THREE.CylinderGeometry(1.3, 1.3, 0.3, 3).rotateX(Math.PI / 2).translate(0, 17.8, slope(17.8) + 0.05));

  const z = top - 0.9;
  p.face('Dial', dial(15.4, z, 0.05));
  each(p, 'Frame', marks(HOURS, { radius: 13.2, length: 2.5, width: 2.5, height: 0.28, z, round: true }));
  each(p, 'Lume', marks(HOURS, { radius: 12.95, length: 2, width: 2, height: 0.36, z, round: true }));
  each(p, 'Frame', marks([6, 9], { radius: 13.4, length: 4, width: 1.8, height: 0.28, z }));
  each(p, 'Lume', marks([6, 9], { radius: 13.1, length: 3.4, width: 1.25, height: 0.36, z }));
  each(p, 'Frame', marks([11.8, 12.2], { radius: 13.4, length: 4, width: 1.2, height: 0.28, z }));
  each(p, 'Lume', marks(circle(60), { radius: 14.9, length: 0.9, width: 0.2, height: 0.04, z }));
  p.face('Frame', plate(roundedRect(3.5, 2.8, 0.3), 0.25, z, 0.05).translate(11.2, 0, 0));
  p.face('Lume', plate(roundedRect(3, 2.3, 0.2), 0.3, z, 0.02).translate(11.2, 0, 0));
  p.face('Ink', number(12, { x: 11.2, y: 0, z: z + 0.32, size: 1.6, weight: 0.17, height: 0.05 }));
  p.face('Frame', hand(baton(8.6, 1.7, 2), TIME.hour, z + 0.5));
  p.face('Lume', hand(baton(7.9, 1, -2.4), TIME.hour, z + 0.56));
  p.face('Frame', hand(baton(13, 1.5, 2.2), TIME.minute, z + 0.85));
  p.face('Lume', hand(baton(12.4, 0.85, -2.6), TIME.minute, z + 0.91));
  p.face('Frame', hand(baton(13.8, 0.3, 4), TIME.second, z + 1.2, 0.15));
  p.face('Frame', hub(0.9, z, 1.5));
  p.face('Glass', crystal(15.4, top + 0.75, 0.35));
  crown(p, 'Case', { radius: R - 0.3, size: 3, length: 3.6, z: BACK + 5 });

  lugs(p, 'Case', { radius: R, gap: 20.4, width: 3, top: top - 2.4, bottom: BACK + 1, tip: [R + 2.6, BACK - 1.2] });
  bracelet(p, bandPath([R - 1.5, BACK + 1.4]), {
    pitch: 4.6, thick: 3.1, atCase: 20, atClasp: 16.5, rows: [1, 1, 1], materials: ['Case', 'Polished', 'Case'], offset: false,
  });
  return {
    scene: p.build({
      Case: material('#c9ccd0', 1, 0.27),
      Polished: material('#d6d9dc', 1, 0.12),
      Frame: material('#dfe2e5', 1, 0.14),
      Insert: material('#0b0e13', 0.2, 0.16),
      Dial: material('#10151d', 0.75, 0.38),
      Lume: lume(),
      Ink: material('#111111', 0, 0.6),
      Glass: glass(),
    }),
    caseArm: 2 * R,
    bandArm: 20,
  };
}

/** Chronograph with three small dials, on a leather strap. 41 mm. */
function chronograph() {
  const p = new Parts();
  const R = 20.5;
  const top = BACK + 10.4;
  p.face('Case', turned([[0, BACK], [R - 2.6, BACK], [R - 0.4, BACK + 2], [R, BACK + 3], [R, top - 3], [R - 1, top - 2], [16, top - 2]]));
  p.face('Polished', turned([[R - 0.9, top - 2], [R - 0.9, top - 0.7], [R - 1.8, top + 0.3], [17.4, top + 0.8], [16.6, top + 0.5], [16.6, top - 1.4]]));
  const z = top - 1.3;
  p.face('Dial', dial(16.7, z, 0.012));
  each(p, 'Ink', marks(circle(60), { radius: 16.2, length: 1.1, width: 0.16, height: 0.04, z }));
  each(p, 'Ink', marks(circle(12), { radius: 16.2, length: 1.6, width: 0.34, height: 0.05, z }));
  each(p, 'Frame', marks(HOURS, { radius: 14.1, length: 3, width: 0.85, height: 0.42, z }));
  each(p, 'Frame', marks([11.8, 12.2], { radius: 14.1, length: 3.4, width: 0.8, height: 0.42, z }));
  for (const [x, y, value] of [[-7.2, 0, 0.6], [7.2, 0, 0.17], [0, -7.2, 0.82]]) {
    const place = (g) => g.translate(x, y, 0);
    p.face('Subdial', place(dial(4.3, z + 0.06, 0.03)));
    p.face('Frame', place(turned([[4.45, z], [4.45, z + 0.22], [4.15, z + 0.22], [4.15, z]], 64)));
    each(p, 'Light', marks(circle(12), { radius: 3.95, length: 0.8, width: 0.18, height: 0.05, z: z + 0.07 }).map(place));
    p.face('Light', place(hand(baton(3.3, 0.34, 0.8), value, z + 0.2, 0.15)));
    p.face('Light', place(hub(0.45, z, 0.4)));
  }
  p.face('Frame', hand(baton(8.8, 1.1, 1.8), TIME.hour, z + 0.6));
  p.face('Frame', hand(baton(13.4, 0.95, 2), TIME.minute, z + 0.95));
  p.face('Accent', hand(baton(15.2, 0.24, 4.4), 0, z + 1.3, 0.15));
  p.face('Accent', hub(0.8, z, 1.55));
  p.face('Glass', crystal(16.7, top + 0.4, 0.8));
  crown(p, 'Polished', { radius: R - 0.2, size: 2.8, length: 3.2, z: BACK + 5 });
  for (const hour of [2, 4]) {
    crown(p, 'Polished', { radius: R - 0.6, size: 1.1, length: 1.8, z: BACK + 5, hour, ribs: 0 });
    crown(p, 'Polished', { radius: R + 1.1, size: 1.9, length: 1.6, z: BACK + 5, hour, ribs: 0 });
  }
  lugs(p, 'Case', { radius: R, gap: 20.4, width: 2.8, top: top - 2.6, bottom: BACK + 1, tip: [R + 2.8, BACK - 1.4] });
  strap(p, bandPath([R + 0.4, BACK - 0.6]), {
    atCase: 20, atClasp: 16, profile: (way) => 2.4 + 2 * Math.exp(-((way / 0.3) ** 2)), stitches: true,
  });
  return {
    scene: p.build({
      Case: material('#c4c7cb', 1, 0.3),
      Polished: material('#dadcdf', 1, 0.09),
      Frame: material('#dadde0', 1, 0.12),
      Dial: material('#eceae4', 0.05, 0.5),
      Subdial: material('#15171b', 0.5, 0.42),
      Light: material('#f1f1ee', 0.1, 0.5),
      Ink: material('#17181b', 0, 0.6),
      Accent: material('#b3261e', 0.1, 0.4),
      Strap: material('#1d1a19', 0, 0.55),
      Stitch: material('#8f8a83', 0, 0.8),
      Hole: material('#080707', 0, 0.9),
      Glass: glass(),
    }),
    caseArm: 2 * R,
    bandArm: 20,
  };
}

/** Thin gold dress watch with a champagne dial, on a five-link bracelet. 36 mm. */
function dress() {
  const p = new Parts();
  const R = 18;
  const top = BACK + 7.6;
  p.face('Gold', turned([[0, BACK], [R - 2.4, BACK], [R - 0.3, BACK + 1.8], [R, BACK + 2.6], [R, top - 2], [R - 0.6, top - 1.5], [14.4, top - 1.5]]));
  p.face('Gold', turned([[R - 0.5, top - 1.5], [15.4, top + 0.5], [14.6, top + 0.5], [14.6, top - 1]]));
  // fluted bezel: the light breaks on every second face
  for (let i = 0; i < 96; i++) {
    const flute = new THREE.CylinderGeometry(0.55, 0.55, 3, 4).rotateZ(Math.PI / 2).rotateY(0.6);
    p.face('Gold', flute.translate(16.3, 0, top - 0.5).rotateZ((i / 96) * 2 * Math.PI));
  }
  const z = top - 0.9;
  p.face('Dial', dial(14.7, z, 0.11));
  each(p, 'Gold', marks(circle(12, [0, 3]), { radius: 12.9, length: 2.6, width: 0.7, height: 0.4, z }));
  each(p, 'Gold', marks([11.8, 12.2], { radius: 12.9, length: 2.6, width: 0.7, height: 0.4, z }));
  each(p, 'Ink', marks(circle(60), { radius: 14.1, length: 0.7, width: 0.13, height: 0.03, z }));
  p.face('Gold', plate(roundedRect(3.3, 2.6, 0.3), 0.22, z, 0.05).translate(11, 0, 0));
  p.face('Paper', plate(roundedRect(2.8, 2.1, 0.2), 0.27, z, 0.02).translate(11, 0, 0));
  p.face('Ink', number(12, { x: 11, y: 0, z: z + 0.3, size: 1.5, weight: 0.15, height: 0.04 }));
  p.face('Hands', hand(leaf(8, 1.5, 1.6), TIME.hour, z + 0.5));
  p.face('Hands', hand(leaf(12.2, 1.3, 1.8), TIME.minute, z + 0.8));
  p.face('Hands', hand(baton(13, 0.2, 3.4), TIME.second, z + 1.1, 0.12));
  p.face('Hands', hub(0.65, z, 1.3));
  p.face('Glass', crystal(14.7, top + 0.45, 0.4));
  crown(p, 'Gold', { radius: R - 0.2, size: 2.4, length: 2.6, z: BACK + 3.6 });
  lugs(p, 'Gold', { radius: R, gap: 17.4, width: 2.4, top: top - 1.8, bottom: BACK + 0.8, tip: [R + 2.2, BACK - 1.3] });
  bracelet(p, bandPath([R - 1.3, BACK + 0.9]), {
    pitch: 3.6, thick: 2.5, atCase: 17, atClasp: 13.5, rows: [1.5, 1, 1, 1, 1.5], materials: ['Satin', 'Gold'], domed: 0.3,
  });
  return {
    scene: p.build({
      Gold: material('#e2b869', 1, 0.13),
      Satin: material('#d8ad60', 1, 0.3),
      Hands: material('#8a6220', 1, 0.25),
      Dial: material('#e3cd9c', 0.6, 0.36),
      Paper: material('#f4efe2', 0, 0.6),
      Ink: material('#2a2113', 0, 0.6),
      Glass: glass(),
    }),
    caseArm: 2 * R,
    bandArm: 17,
  };
}

/** Matt field watch with large numerals, on a canvas strap. 40 mm. */
function field() {
  const p = new Parts();
  const R = 20;
  const top = BACK + 9;
  p.face('Case', turned([[0, BACK], [R - 2.4, BACK], [R - 0.2, BACK + 2.2], [R, BACK + 3], [R, top - 2.6], [R - 1.6, top - 0.6], [17.2, top], [16.6, top - 0.2], [16.6, top - 1.6]]));
  const z = top - 1.5;
  p.face('Dial', dial(16.7, z, 0));
  for (let h = 1; h <= 12; h++) {
    const a = clock(h);
    const spot = { x: 12.1 * Math.sin(a), y: 12.1 * Math.cos(a), z: z + 0.05 };
    p.face('Lume', number(h, { ...spot, size: h % 3 ? 3.2 : 4, weight: 0.15 }));
  }
  each(p, 'Lume', marks(circle(60), { radius: 16.1, length: 1, width: 0.2, height: 0.04, z }));
  each(p, 'Lume', marks(circle(12), { radius: 16.1, length: 1.4, width: 0.6, height: 0.06, z }));
  p.face('Dark', hand(baton(9, 1.9, 2), TIME.hour, z + 0.5));
  p.face('Lume', hand(baton(8.4, 1.2, -2), TIME.hour, z + 0.56));
  p.face('Dark', hand(baton(13.8, 1.6, 2.2), TIME.minute, z + 0.85));
  p.face('Lume', hand(baton(13.2, 0.95, -2.2), TIME.minute, z + 0.91));
  p.face('Accent', hand(baton(14.8, 0.3, 4), TIME.second, z + 1.2, 0.15));
  p.face('Accent', hub(0.8, z, 1.45));
  p.face('Glass', crystal(16.7, top - 0.05, 0.5));
  crown(p, 'Case', { radius: R - 0.2, size: 2.9, length: 3.4, z: BACK + 4.4, ribs: 20 });
  lugs(p, 'Case', { radius: R, gap: 20.4, width: 3, top: top - 2.4, bottom: BACK + 1, tip: [R + 2.8, BACK - 1.4] });
  strap(p, bandPath([R + 0.4, BACK - 0.6]), { atCase: 20, atClasp: 18, profile: () => 1.9, stitches: true, round: 0.25 });
  return {
    scene: p.build({
      Case: material('#5b5f62', 0.9, 0.5),
      Dial: material('#1f2a22', 0.1, 0.75),
      Dark: material('#1a1c1d', 0.6, 0.5),
      Lume: material('#e6e3c8', 0, 0.65),
      Accent: material('#d9772b', 0, 0.5),
      Strap: material('#5a5c41', 0, 0.92),
      Stitch: material('#3a3c27', 0, 0.95),
      Hole: material('#14140e', 0, 0.9),
      Glass: glass(),
    }),
    caseArm: 2 * R,
    bandArm: 20,
  };
}

/** Smartwatch with a lit screen, on a rubber strap. 45 × 38 mm. */
function smart() {
  const p = new Parts();
  const [w, h] = [38, 45];
  const top = BACK + 9.6;
  p.face('Case', plate(roundedRect(w, h, 11), 8.2, BACK, 2.6));
  p.face('Screen', plate(roundedRect(w - 1.6, h - 1.6, 10.2), 2.6, top - 2.6, 1.1));
  const z = top + 0.02;
  p.face('Digits', number(10, { x: -8, y: 8, z, size: 10, weight: 0.12, height: 0.03 }));
  p.face('Digits', number('09', { x: 8.4, y: 8, z, size: 10, weight: 0.12, height: 0.03 }));
  for (const dy of [-2, 2]) p.face('Digits', new THREE.CylinderGeometry(0.65, 0.65, 0.03, 20).rotateX(Math.PI / 2).translate(0.2, 8 + dy, z));
  // three activity rings, and a few lines of text next to them
  const ring = (r, share, lift) => {
    const length = share * 2 * Math.PI;
    return new THREE.RingGeometry(r - 0.6, r + 0.6, 64, 1, Math.PI / 2 - length, length).translate(-7, -9.5, z + lift);
  };
  for (const [name, r, share] of [['Red', 6.2, 0.82], ['Green', 4.6, 0.66], ['Blue', 3, 0.45]]) {
    p.face(`${name}Dim`, ring(r, 1, 0));
    p.face(name, ring(r, share, 0.02));
  }
  [9, 6.3, 10.8, 4.5].forEach((length, i) => p.face('Digits', bar(length, 0.9, 0.04, 0.015).translate(2.6 + length / 2, -5.6 - i * 2.6, z)));
  p.face('Glass', plate(roundedRect(w - 1.8, h - 1.8, 10.1), 0.12, top + 0.1, 0.03));
  crown(p, 'Case', { radius: w / 2 - 0.4, size: 3.3, length: 1.7, z: BACK + 5, ribs: 40 });
  strap(p, bandPath([h / 2 - 2.4, BACK + 1.6]), { atCase: 26, atClasp: 22, profile: () => 2.3, round: 0.3 });
  const light = (color) => material('#000000', 0, 0.4, { emissive: new THREE.Color(color) });
  return {
    scene: p.build({
      Case: material('#44474c', 1, 0.36),
      Screen: material('#040506', 0.1, 0.12),
      Digits: light('#e8e8e8'),
      Red: light('#fa2350'),
      Green: light('#9be52a'),
      Blue: light('#1fd3e0'),
      RedDim: light('#3a0a14'),
      GreenDim: light('#22330a'),
      BlueDim: light('#072e31'),
      Strap: material('#22252b', 0, 0.62),
      Hole: material('#0b0c0e', 0, 0.9),
      Glass: glass(),
    }),
    caseArm: w,
    bandArm: 26,
  };
}

export const MODELS = { diver, chronograph, dress, field, smart };
