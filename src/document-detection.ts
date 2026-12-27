import type { Point } from './scan';
import { contourCorners } from './document-contour';

type Sample = { across: number; edge: number; contrast: number };
type Line = { slope: number; offset: number; score: number };

function fitEdge(groups: Sample[][], tolerance: number): Line | null {
  let best: Sample[] = [];
  let bestScore = 0;
  const samples = groups.flat();
  for (const [i, a] of samples.entries()) {
    for (let j = i + 1; j < samples.length; j++) {
      const b = samples[j];
      if (b.across - a.across < tolerance * 9) continue;
      const slope = (b.edge - a.edge) / (b.across - a.across);
      if (Math.abs(slope) > .9) continue;
      const offset = a.edge - slope * a.across;
      const inliers: Sample[] = [];
      let score = 0;
      for (const group of groups) {
        const estimate = slope * group[0].across + offset;
        let closest: Sample | undefined;
        let distance = tolerance;
        for (const sample of group) {
          const error = Math.abs(sample.edge - estimate);
          if (error <= distance) { distance = error; closest = sample; }
        }
        if (closest) {
          inliers.push(closest);
          score += 1 + Math.min(closest.contrast, 60) / 150 - .25 * distance / tolerance;
        }
      }
      if (inliers.length < 9 || inliers[inliers.length - 1].across - inliers[0].across < tolerance * 16) continue;
      if (score > bestScore) { best = inliers; bestScore = score; }
    }
  }
  if (!best.length) return null;
  const x = best.reduce((sum, p) => sum + p.across, 0) / best.length;
  const y = best.reduce((sum, p) => sum + p.edge, 0) / best.length;
  const slope = best.reduce((sum, p) => sum + (p.across - x) * (p.edge - y), 0)
    / best.reduce((sum, p) => sum + (p.across - x) ** 2, 0);
  return { slope, offset: y - slope * x, score: bestScore };
}

/** Look for four supported edges around the center of a downsampled camera frame. */
export function findDocumentCorners({ data, width, height }: ImageData): Point[] | null {
  if (Math.min(width, height) < 48) return null;
  const gray = new Float32Array(width * height);
  for (let i = 0; i < gray.length; i++) gray[i] = .299 * data[4 * i] + .587 * data[4 * i + 1] + .114 * data[4 * i + 2];
  const contour = contourCorners(gray, width, height);
  if (contour) return contour;
  const tolerance = Math.max(1.35, Math.min(width, height) * .009);
  const get = (x: number, y: number) => gray[Math.round(y) * width + Math.round(x)];
  const scan = (horizontal: boolean, near: boolean, polarity: number) => {
    const across = horizontal ? width : height;
    const length = horizontal ? height : width;
    const mean = (a: number, p: number) => {
      let sum = 0;
      for (let step = -2; step <= 2; step++) {
        const center = horizontal ? p * width + a + step : (a + step) * width + p;
        const stride = horizontal ? width : 1;
        sum += gray[center - stride] + gray[center] + gray[center + stride];
      }
      return sum / 15;
    };
    const groups: Sample[][] = [];
    for (let i = 0; i < 25; i++) {
      const a = Math.round(across * (.19 + .62 * i / 24));
      const start = near ? 7 : Math.floor(length * .54);
      const stop = near ? Math.ceil(length * .46) : length - 7;
      // Narrow gradients favor the paper edge over broad shadows.
      const gradient = (p: number) => (mean(a, p + 2) - mean(a, p - 2)) * polarity * (near ? 1 : -1);
      const peaks: Sample[] = [];
      let before = gradient(start - 1), current = gradient(start);
      for (let p = start; p < stop; p++) {
        const after = gradient(p + 1);
        if (current >= 14 && current >= before && current > after) {
          const curvature = before - 2 * current + after;
          peaks.push({ across: a, edge: p + (curvature ? .5 * (before - after) / curvature : 0), contrast: current });
        }
        before = current; current = after;
      }
      if (!peaks.length) continue;
      const ranked = [...peaks].sort((a, b) => b.contrast - a.contrast);
      const outside = near ? peaks : [...peaks].reverse();
      const group = [ranked[0]];
      for (const peak of [...outside.filter((p) => p.contrast >= Math.max(17, ranked[0].contrast * .36)), ...ranked]) {
        if (group.length === 3) break;
        if (group.every((p) => Math.abs(peak.edge - p.edge) > 5)) group.push(peak);
      }
      groups.push(group);
    }
    return fitEdge(groups, tolerance);
  };
  const intersect = (horizontal: Line, vertical: Line) => {
    const x = (vertical.offset + vertical.slope * horizontal.offset) / (1 - vertical.slope * horizontal.slope);
    return { x: x / (width - 1), y: (horizontal.offset + horizontal.slope * x) / (height - 1) };
  };
  let winner: Point[] | null = null;
  let score = 0;
  for (const polarity of [1, -1]) {
    const top = scan(true, true, polarity), bottom = scan(true, false, polarity);
    const left = scan(false, true, polarity), right = scan(false, false, polarity);
    if (!top || !bottom || !left || !right) continue;
    const corners = [intersect(top, left), intersect(top, right), intersect(bottom, right), intersect(bottom, left)];
    if (corners.some(({ x, y }) => !Number.isFinite(x + y) || x < .01 || x > .99 || y < .01 || y > .99)) continue;
    const crosses = corners.map((a, i) => {
      const b = corners[(i + 1) % 4], c = corners[(i + 2) % 4];
      return (b.x - a.x) * (c.y - b.y) - (b.y - a.y) * (c.x - b.x);
    });
    if (crosses.some((n) => n < .065)) continue;
    const area = corners.reduce((sum, a, i) => {
      const b = corners[(i + 1) % 4];
      return sum + a.x * b.y - a.y * b.x;
    }, 0) / 2;
    if (area < .19 || area > .89) continue;
    // Check each proposed side along its actual length, not just the middle scan band.
    const supported = corners.map((a, i) => {
      const b = corners[(i + 1) % 4];
      const dx = (b.x - a.x) * (width - 1), dy = (b.y - a.y) * (height - 1);
      const length = Math.hypot(dx, dy);
      const nx = -dy / length, ny = dx / length;
      let hits = 0;
      for (let j = 1; j <= 17; j++) {
        const x = a.x * (width - 1) + dx * j / 18;
        const y = a.y * (height - 1) + dy * j / 18;
        let strength = 0;
        for (const shift of [-2, 0, 2]) {
          const d = Math.min(4, Math.min(x, y, width - 1 - x, height - 1 - y) - Math.abs(shift));
          if (d < 1) continue;
          const difference = (get(x + nx * (shift + d), y + ny * (shift + d)) - get(x + nx * (shift - d), y + ny * (shift - d))) * polarity;
          const narrow = (get(x + nx * (shift + 1), y + ny * (shift + 1)) - get(x + nx * (shift - 1), y + ny * (shift - 1))) * polarity;
          strength = Math.max(strength, Math.min(difference, narrow * 2));
        }
        if (strength >= 15) hits++;
      }
      return hits / 17;
    });
    if (supported.some((value) => value < .65)) continue;
    const candidateScore = (top.score + right.score + bottom.score + left.score) * Math.sqrt(area)
      * supported.reduce((total, value) => total + value, 0);
    if (candidateScore > score) { score = candidateScore; winner = corners; }
  }
  return winner;
}
