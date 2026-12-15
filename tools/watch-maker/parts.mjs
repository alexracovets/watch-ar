import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries, mergeVertices, toCreasedNormals } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/**
 * Building blocks of a watch, in millimetres. Two sets of axes are in use:
 * - the face: x toward 3 o'clock, y toward 12 o'clock, z out of the dial;
 * - the wrist: x across it, y along the arm toward the fingers, z out of its back, with the arm's
 *   centre at the origin. 3 o'clock points at the fingers, 12 o'clock at −x.
 */
const FACE_TO_WRIST = new THREE.Matrix4().makeRotationZ(Math.PI / 2);

/** the average wrist the band loop is made for; the app bends it onto the real one */
export const WRIST = { a: 31, b: 21.5 };

/** Collects geometry by material, so that a watch ends up as one mesh per material. */
export class Parts {
  byMaterial = new Map();

  /** in wrist axes */
  add(material, geometry) {
    const plain = new THREE.BufferGeometry();
    const g = geometry.index ? geometry.toNonIndexed() : geometry;
    for (const name of ['position', 'normal']) plain.setAttribute(name, g.getAttribute(name));
    if (!this.byMaterial.has(material)) this.byMaterial.set(material, []);
    this.byMaterial.get(material).push(plain);
  }

  /** in face axes */
  face(material, geometry) {
    this.add(material, geometry.clone().applyMatrix4(FACE_TO_WRIST));
  }

  build(materials) {
    const group = new THREE.Group();
    for (const [name, list] of this.byMaterial) {
      if (!materials[name]) throw new Error(`no material ${name}`);
      const mesh = new THREE.Mesh(mergeVertices(mergeGeometries(list), 1e-3), materials[name]);
      mesh.material.name = name;
      mesh.name = name;
      group.add(mesh);
    }
    return group;
  }
}

const creased = (g, angle = 0.5) => toCreasedNormals(g, angle);
const at = (g, x, y, z, rz = 0) => g.applyMatrix4(new THREE.Matrix4().makeRotationZ(rz).setPosition(x, y, z));
export const clock = (hours) => (hours / 12) * 2 * Math.PI;

/** A body of revolution about the dial's axis. @param profile [radius, z] pairs, counter-clockwise from the middle of the bottom */
export const turned = (profile, segments = 96) =>
  creased(new THREE.LatheGeometry(profile.map(([r, z]) => new THREE.Vector2(Math.max(r, 1e-3), z)), segments).rotateX(Math.PI / 2));

/** A flat plate with rounded edges, standing on z. */
export function plate(shape, height, z, bevel = 0.2) {
  const g = new THREE.ExtrudeGeometry(shape, {
    depth: Math.max(height - 2 * bevel, 0.01),
    bevelEnabled: bevel > 0,
    bevelSize: bevel,
    bevelThickness: bevel,
    bevelOffset: -bevel,
    bevelSegments: 2,
    curveSegments: 10,
  });
  return creased(g.translate(0, 0, z + bevel));
}

export function roundedRect(w, h, r) {
  const s = new THREE.Shape();
  const [x, y] = [w / 2, h / 2];
  s.moveTo(-x + r, -y);
  s.lineTo(x - r, -y).absarc(x - r, -y + r, r, -Math.PI / 2, 0, false);
  s.lineTo(x, y - r).absarc(x - r, y - r, r, 0, Math.PI / 2, false);
  s.lineTo(-x + r, y).absarc(-x + r, y - r, r, Math.PI / 2, Math.PI, false);
  s.lineTo(-x, -y + r).absarc(-x + r, -y + r, r, Math.PI, 1.5 * Math.PI, false);
  return s;
}

export const bar = (w, h, depth, r = Math.min(w, h, depth) * 0.25) => new RoundedBoxGeometry(w, h, depth, 1, r);

/**
 * A dial that catches the light in rays, as a brushed one does: its grooves run outward, so the surface
 * leans a little to the side, now this way, now that.
 */
export function dial(radius, z, brushed = 0.06) {
  const g = new THREE.CircleGeometry(radius, 240).toNonIndexed().translate(0, 0, z);
  const p = g.getAttribute('position');
  const n = g.getAttribute('normal');
  for (let i = 0; i < p.count; i++) {
    const first = Math.floor(i / 3) * 3;
    // one vertex of each ray is the middle, which has no direction of its own: take the ray's
    const own = Math.hypot(p.getX(i), p.getY(i)) > 0.01 ? i : Math.hypot(p.getX(first), p.getY(first)) > 0.01 ? first : first + 1;
    const a = Math.atan2(p.getY(own), p.getX(own));
    const lean = brushed * (Math.sin(a * 37) * 0.5 + Math.sin(a * 91 + 1) * 0.3 + Math.sin(a * 17 + 2) * 0.2);
    const v = new THREE.Vector3(-Math.sin(a) * lean, Math.cos(a) * lean, 1).normalize();
    n.setXYZ(i, v.x, v.y, v.z);
  }
  return g;
}

/** Crystal, slightly domed. */
export const crystal = (radius, z, rise = 0.5) =>
  turned(
    Array.from({ length: 11 }, (_, i) => {
      const t = 1 - i / 10;
      return [radius * t, z + rise * (1 - t * t)];
    }),
    64,
  );

/** Straight marks around the dial. @param of which hours get one; fractions are minutes */
export function marks(of, { radius, length, width, height, z, round = false }) {
  return of.map((hour) => {
    const a = clock(hour);
    const r = radius - length / 2;
    const g = round
      ? creased(new THREE.CylinderGeometry(width / 2, width / 2, height, 24).rotateX(Math.PI / 2))
      : bar(width, length, height);
    return at(g, r * Math.sin(a), r * Math.cos(a), z + height / 2, -a);
  });
}
/** `n` hours spread evenly over the dial, except some */
export const circle = (n, skip = []) => Array.from({ length: n }, (_, i) => (i * 12) / n).filter((h) => !skip.includes(h));

/** A hand pointing at `turns` of a full circle. @param shape drawn pointing up, from the axis */
export function hand(shape, turns, z, height = 0.22) {
  const place = new THREE.Matrix4().makeRotationZ(-turns * 2 * Math.PI).setPosition(0, 0, z);
  return plate(shape, height, 0, 0.05).applyMatrix4(place);
}
export function baton(length, width, tail) {
  const s = new THREE.Shape();
  s.moveTo(-width / 2, -tail);
  s.lineTo(width / 2, -tail).lineTo(width / 2, length - width).lineTo(0, length).lineTo(-width / 2, length - width);
  return s;
}
export function leaf(length, width, tail) {
  const s = new THREE.Shape();
  s.moveTo(0, -tail);
  s.quadraticCurveTo(width * 1.1, length * 0.45, 0, length).quadraticCurveTo(-width * 1.1, length * 0.45, 0, -tail);
  return s;
}

/** points of an ellipse's arc, the angles in quarter turns */
const arc = (x, y, rx, ry, from, to, n = 8) =>
  Array.from({ length: n + 1 }, (_, i) => {
    const a = ((from + ((to - from) * i) / n) * Math.PI) / 2;
    return [x + rx * Math.cos(a), y + ry * Math.sin(a)];
  });
/** digits as pen strokes, about 1.6 wide and 3 high around the middle */
const DIGITS = {
  0: [arc(0, 0, 0.8, 1.5, 0, 4, 20)],
  1: [[[-0.45, 1.0], [0.1, 1.5], [0.1, -1.5]]],
  2: [[...arc(0, 0.75, 0.75, 0.75, 2, -0.4), [-0.8, -1.5], [0.8, -1.5]]],
  3: [arc(-0.05, 0.75, 0.7, 0.75, 1.8, -1), arc(-0.05, -0.72, 0.8, 0.78, 1, -1.8)],
  4: [[[0.35, -1.5], [0.35, 1.5], [-0.85, -0.6], [0.85, -0.6]]],
  5: [[[0.7, 1.5], [-0.6, 1.5], [-0.7, 0.2], ...arc(-0.05, -0.6, 0.8, 0.9, 1.4, -1.7)]],
  6: [[...arc(0.4, 0, 1.2, 1.5, 1, 2, 8), ...arc(0, -0.65, 0.8, 0.85, 2, 6, 16)]],
  7: [[[-0.8, 1.5], [0.8, 1.5], [-0.25, -1.5]]],
  8: [arc(0, 0.78, 0.65, 0.72, 0, 4, 16), arc(0, -0.72, 0.8, 0.78, 0, 4, 16)],
  9: [[...arc(-0.4, 0, 1.2, 1.5, -1, 0, 8), ...arc(0, 0.65, 0.8, 0.85, 0, 4, 16)]],
};

/** A number as raised strokes. @param size digit height; @param weight of the pen, as a share of it */
export function number(value, { x, y, z, size, weight = 0.14, turn = 0, height = 0.08 }) {
  const scale = size / 3;
  const text = String(value);
  const out = [];
  [...text].forEach((digit, i) => {
    const dx = (i - (text.length - 1) / 2) * 2.25 * scale;
    for (const line of DIGITS[digit]) {
      const points = line.map(([px, py]) => [px * scale + dx, py * scale]);
      points.forEach(([px, py], k) => {
        const joint = new THREE.CylinderGeometry((size * weight) / 2, (size * weight) / 2, height, 10);
        out.push(joint.rotateX(Math.PI / 2).translate(px, py, 0));
        if (!k) return;
        const [qx, qy] = points[k - 1];
        const stroke = new THREE.BoxGeometry(Math.hypot(px - qx, py - qy), size * weight, height);
        out.push(at(stroke, (px + qx) / 2, (py + qy) / 2, 0, Math.atan2(py - qy, px - qx)));
      });
    }
  });
  return at(mergeGeometries(out.map((g) => g.toNonIndexed())), x, y, z, turn);
}

/**
 * The line the band follows, in the x–z plane: from the spring bar on one side of the case down, around
 * the wrist and up to the other side. @param bar where the spring bar sits, [x, z]
 */
export function bandPath([x, z]) {
  const points = [[x, z]];
  const from = 1.12;
  for (let i = 0; i <= 40; i++) {
    const a = from + ((2 * Math.PI - 2 * from) * i) / 40;
    points.push([WRIST.a * Math.sin(a), WRIST.b * Math.cos(a)]);
  }
  points.push([-x, z]);
  const curve = new THREE.CatmullRomCurve3(points.map(([px, pz]) => new THREE.Vector3(px, 0, pz)), false, 'centripetal');
  curve.arcLengthDivisions = 600;
  return curve;
}

const outwardAt = (path, u) => {
  const t = path.getTangentAt(u);
  return new THREE.Vector3(-t.z, 0, t.x);
};

/** Place something made at the origin (x along the band, y along the arm, z outward) on the band. */
function onBand(geometry, path, u, height) {
  const out = outwardAt(path, u);
  const y = new THREE.Vector3(0, 1, 0);
  const p = path.getPointAt(u).addScaledVector(out, height);
  return geometry.applyMatrix4(new THREE.Matrix4().makeBasis(y.clone().cross(out), y, out).setPosition(p));
}

/** width of a band that narrows from the case to the clasp */
const narrowing = (u, atCase, atClasp) => atCase + (atClasp - atCase) * Math.min(1, (0.5 - Math.abs(u - 0.5)) / 0.4);

/**
 * A smooth piece of band between two points of the path, closed at both ends.
 * @param width, thick as functions of the place on the path; @param lift height over the skin
 * @param round 1 = oval .. 0 = rectangular section
 */
function sweep(path, { from = 0, to = 1, steps, width, thick, lift = 0, round }) {
  const around = 24;
  const positions = [];
  const index = [];
  for (let i = 0; i <= steps; i++) {
    const u = from + ((to - from) * i) / steps;
    const out = outwardAt(path, u);
    const p = path.getPointAt(u);
    // the ends are rounded off
    const end = Math.min(1, 0.55 + Math.min(i, steps - i) * 0.3);
    const h = thick(u) / 2;
    for (let k = 0; k < around; k++) {
      const a = ((k + 0.5) / around) * 2 * Math.PI;
      const side = Math.sign(Math.cos(a)) * Math.abs(Math.cos(a)) ** round;
      const up = Math.sign(Math.sin(a)) * Math.abs(Math.sin(a)) ** round;
      const q = p.clone().addScaledVector(out, lift + h + up * h * end);
      positions.push(q.x, (side * width(u)) / 2, q.z);
    }
  }
  for (let i = 0; i < steps; i++) {
    for (let k = 0; k < around; k++) {
      const a = i * around + k;
      const b = i * around + ((k + 1) % around);
      index.push(a, b, a + around, b, b + around, a + around);
    }
  }
  const last = steps * around;
  for (let k = 1; k < around - 1; k++) index.push(0, k + 1, k, last, last + k, last + k + 1);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  g.setIndex(index);
  return creased(g, 0.9);
}

/** Shade the top of a flat link as if it were cushioned, so that light runs over it instead of switching on and off. */
function cushioned(g, pitch, width) {
  const p = g.getAttribute('position');
  const n = g.getAttribute('normal');
  const v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(n, i);
    if (v.z < 0.6) continue;
    v.x += (0.22 * p.getX(i)) / (pitch / 2);
    v.y += (0.3 * p.getY(i)) / (width / 2);
    v.normalize();
    n.setXYZ(i, v.x, v.y, v.z);
  }
  return g;
}

/**
 * A metal bracelet. @param rows shares of the width per piece across the band; @param offset whether every
 * second piece is shifted by half a link; @param materials of the pieces, repeating
 */
export function bracelet(parts, path, { pitch, thick, atCase, atClasp, rows, materials, offset = true, domed = 0.16 }) {
  const count = Math.round(path.getLength() / pitch);
  const total = rows.reduce((a, b) => a + b, 0);
  for (let i = 0; i < count; i++) {
    const u = (i + 0.5) / count;
    const width = narrowing(u, atCase, atClasp);
    let y = -width / 2;
    rows.forEach((share, r) => {
      const w = (width * share) / total;
      const shifted = u + (offset && r % 2 ? 0.5 / count : 0);
      if (shifted < 1) {
        const round = Math.min(domed * thick, w * 0.3, pitch * 0.3);
        const link = cushioned(new RoundedBoxGeometry(pitch * 1.01, w * 0.985, thick * (r % 2 ? 1.08 : 1), 2, round), pitch, w);
        parts.add(materials[r % materials.length], onBand(link.translate(0, y + w / 2, 0), path, shifted, thick / 2));
      }
      y += w;
    });
  }
  // the clasp covers a few links on the inner side of the wrist
  const clasp = { steps: 24, round: 0.12, width: () => atClasp * 1.05, thick: () => thick * 1.15, lift: 0.1 };
  parts.add(materials[0], sweep(path, { ...clasp, from: 0.43, to: 0.57 }));
  parts.add(materials[1], sweep(path, { ...clasp, steps: 6, width: () => atClasp * 0.4, lift: thick * 0.3, from: 0.455, to: 0.475 }));
}

/**
 * A strap of one piece, with buckle and keepers.
 * @param profile thickness at some share of the way to the clasp; @param round 1 = oval .. 0 = rectangular section
 */
export function strap(parts, path, { atCase, atClasp, profile, stitches = false, buckle = 'Case', round = 0.35 }) {
  const way = (u) => (0.5 - Math.abs(u - 0.5)) * 2;
  parts.add('Strap', sweep(path, { steps: 180, round, width: (u) => narrowing(u, atCase, atClasp), thick: (u) => profile(way(u)) }));

  const length = path.getLength();
  if (stitches) {
    for (let d = 5; d < length * 0.46; d += 2.6) {
      for (const u of [d / length, 1 - d / length]) {
        const w = narrowing(u, atCase, atClasp) / 2 - 1.7;
        for (const side of [-1, 1]) {
          parts.add('Stitch', onBand(bar(1.7, 0.45, 0.3).translate(0, side * w, 0), path, u, profile(way(u)) + 0.02));
        }
      }
    }
  }
  const thick = profile(1);
  const frame = roundedRect(9, atClasp + 5, 2);
  frame.holes.push(roundedRect(5.6, atClasp + 1.2, 1));
  parts.add(buckle, onBand(plate(frame, 1.8, 0, 0.4), path, 0.53, thick + 0.2));
  parts.add(buckle, onBand(bar(8, 1.8, 1.2).translate(0.6, 0, 0), path, 0.53, thick + 1.4));
  for (const u of [0.44, 0.39]) {
    parts.add('Strap', onBand(new RoundedBoxGeometry(5, atClasp + 2.4, thick + 2.4, 2, 0.8), path, u, thick / 2 + 0.5));
  }
  for (let i = 0; i < 5; i++) {
    const hole = new THREE.CylinderGeometry(0.9, 0.9, 0.1, 16).rotateX(Math.PI / 2);
    parts.add('Hole', onBand(hole, path, 0.49 - i * 0.018, thick + 0.03));
  }
}

/** Two lugs on either side, curving down to the spring bars. @param tip [x, z] of the spring bar */
export function lugs(parts, material, { radius, gap, width, top, bottom, tip: [x, z] }) {
  const s = new THREE.Shape();
  const inner = radius * 0.72;
  s.moveTo(inner, bottom);
  s.quadraticCurveTo(x - 3, bottom - 0.4, x + 0.2, z - 1.7)
    .quadraticCurveTo(x + 1.9, z - 1.4, x + 1.6, z + 0.6)
    .quadraticCurveTo(x - 1, top - 0.4, inner, top);
  for (const side of [1, -1]) {
    for (const end of [1, -1]) {
      // drawn in the x–z plane, thick along the arm
      const g = plate(s, width, 0, 0.35).rotateX(Math.PI / 2).translate(0, side * (gap / 2 + width / 2) + width / 2, 0);
      parts.add(material, end > 0 ? g : g.rotateZ(Math.PI));
    }
  }
}

/** Winding crown, or a pusher with no ribs, sticking out of the case at some hour. */
export function crown(parts, material, { radius, size, length, z, hour = 3, ribs = 28 }) {
  const a = clock(hour);
  const pieces = [turned([[0, 0], [size * 0.8, 0], [size, 0.35], [size, length - 0.35], [size * 0.85, length], [0, length]], 40)];
  for (let i = 0; i < ribs; i++) {
    const t = (i / ribs) * 2 * Math.PI;
    pieces.push(bar(size * 0.14, size * 0.14, length - 0.9, 0.04).translate(size * Math.cos(t), size * Math.sin(t), length / 2));
  }
  const outward = new THREE.Matrix4().makeRotationZ(Math.PI / 2 - a).multiply(new THREE.Matrix4().makeRotationY(Math.PI / 2));
  for (const g of pieces) {
    parts.face(material, g.applyMatrix4(outward).translate(Math.sin(a) * radius, Math.cos(a) * radius, z));
  }
}
