/** p′ = [a −b; b a]·p + t: a shift, rotation and zoom in the plane. */
export interface Similarity {
  a: number;
  b: number;
  tx: number;
  ty: number;
}

export const IDENTITY: Similarity = { a: 1, b: 0, tx: 0, ty: 0 };

export const apply = ({ a, b, tx, ty }: Similarity, x: number, y: number): [number, number] => [
  a * x - b * y + tx,
  b * x + a * y + ty,
];

/** first `p`, then `q` */
export function compose(q: Similarity, p: Similarity): Similarity {
  const [tx, ty] = apply(q, p.tx, p.ty);
  return { a: q.a * p.a - q.b * p.b, b: q.a * p.b + q.b * p.a, tx, ty };
}
