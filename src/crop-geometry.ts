import type { Point } from './scan';

export type CropControl = { corner: number } | { edge: number };

export function validCrop(points: Point[]) {
  return points.length === 4 && points.every((a, i) => {
    const b = points[(i + 1) % 4], c = points[(i + 2) % 4];
    return a.x >= 0 && a.x <= 1 && a.y >= 0 && a.y <= 1
      && (b.x - a.x) * (c.y - b.y) - (b.y - a.y) * (c.x - b.x) > .008;
  });
}

export function moveCrop(points: Point[], control: CropControl, dx: number, dy: number) {
  const indices = 'corner' in control ? [control.corner] : [control.edge, (control.edge + 1) % 4];
  if ('edge' in control) {
    if (control.edge % 2) dy = 0;
    else dx = 0;
  }
  const clamp = (amount: number, axis: keyof Point) => Math.max(
    -Math.min(...indices.map((i) => points[i][axis])),
    Math.min(amount, 1 - Math.max(...indices.map((i) => points[i][axis]))),
  );
  dx = clamp(dx, 'x'); dy = clamp(dy, 'y');
  if (!dx && !dy) return points;
  const at = (ratio: number) => points.map((p, i) => indices.includes(i) ? { x: p.x + dx * ratio, y: p.y + dy * ratio } : p);
  const next = at(1);
  if (validCrop(next)) return next;
  // Stop at the last usable shape before corners cross or the document collapses.
  let lo = 0, hi = 1;
  for (let i = 0; i < 12; i++) {
    const mid = (lo + hi) / 2;
    if (validCrop(at(mid))) lo = mid;
    else hi = mid;
  }
  return lo ? at(lo) : points;
}
