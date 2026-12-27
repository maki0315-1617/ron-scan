import type { Point } from './scan';

export const cornerDistance = (a: Point[], b: Point[]) =>
  Math.max(...a.map((p, i) => Math.hypot(p.x - b[i].x, p.y - b[i].y)));

/** Follow the same physical corners even when two rotated corners swap sort order. */
export function alignCorners(points: Point[], reference: Point[]) {
  let best = points, error = cornerDistance(points, reference);
  for (let offset = 1; offset < 4; offset++) {
    const shift = points.map((_, i) => points[(i + offset) % 4]);
    const distance = cornerDistance(shift, reference);
    if (distance < error) { best = shift; error = distance; }
  }
  return best;
}

export function createScanTracker() {
  let measured: Point[] | null = null, overlay: Point[] | null = null, anchor: Point[] | null = null;
  let lastSeen = -Infinity, firstStable = 0, hits = 0;
  return (input: Point[] | null, now: number) => {
    if (!input) {
      // Hold the overlay across a brief detection drop, but never shoot on a missing frame.
      if (now - lastSeen > 190) { measured = null; overlay = null; anchor = null; hits = 0; }
      return { overlay, corners: null, steady: false, capture: false, reset: !overlay };
    }
    const corners = measured ? alignCorners(input, measured) : input;
    const motion = measured ? cornerDistance(corners, measured) : Infinity;
    const elapsed = now - lastSeen;
    const reset = !anchor || elapsed > 320 || motion > .034 || cornerDistance(corners, anchor) > .044;
    if (reset) { anchor = corners; firstStable = now; hits = 0; }
    hits++;
    const alpha = !overlay || elapsed > 320 || motion > .074 ? 1 : motion > .027 ? .68 : .38;
    overlay = overlay && alpha < 1 ? corners.map((p, i) => ({
      x: overlay![i].x + (p.x - overlay![i].x) * alpha,
      y: overlay![i].y + (p.y - overlay![i].y) * alpha,
    })) : corners;
    measured = corners; lastSeen = now;
    return { overlay, corners, steady: hits >= 2, capture: hits >= 4 && now - firstStable >= 340, reset };
  };
}
