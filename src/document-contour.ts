import type { Point } from './scan';

const turn = (a: Point, b: Point, c: Point) => (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);

function hull(points: Point[]) {
  const sorted = points.sort((a, b) => a.x - b.x || a.y - b.y);
  const half = (iter: Point[]) => {
    const result: Point[] = [];
    for (const p of iter) {
      while (result.length > 1 && turn(result[result.length - 2], result[result.length - 1], p) <= 0) result.pop();
      result.push(p);
    }
    return result.slice(0, -1);
  };
  return [...half(sorted), ...half(sorted.reverse())];
}

function area(points: Point[]) {
  return points.reduce((a, p, i) => a + p.x * points[(i + 1) % points.length].y - p.y * points[(i + 1) % points.length].x, 0) / 2;
}

/** Trace connected edges instead of assigning corners to fixed horizontal/vertical bands. */
export function contourCorners(gray: Float32Array, width: number, height: number): Point[] | null {
  const count = width * height;
  const strength = new Float32Array(count), orientation = new Uint8Array(count);
  for (let y = 1; y < height - 1; y++) {
    for (let x = 1; x < width - 1; x++) {
      const i = y * width + x;
      const gx = (gray[i - width + 1] - gray[i - width - 1] + 2 * (gray[i + 1] - gray[i - 1]) + gray[i + width + 1] - gray[i + width - 1]) / 4;
      const gy = (gray[i + width - 1] - gray[i - width - 1] + 2 * (gray[i + width] - gray[i - width]) + gray[i + width + 1] - gray[i - width + 1]) / 4;
      const ax = Math.abs(gx), ay = Math.abs(gy);
      strength[i] = Math.hypot(gx, gy);
      orientation[i] = ay < ax * .414 ? 0 : ax < ay * .414 ? 1 : gx * gy > 0 ? 2 : 3;
    }
  }
  const ridge = new Float32Array(count);
  const directions = [1, width, width + 1, width - 1];
  for (let i = width * 2; i < count - width * 2; i++) {
    const d = directions[orientation[i]], value = strength[i];
    if (value >= 9 && value > strength[i - d] && value >= strength[i + d]) ridge[i] = value;
  }

  let winner: Point[] | null = null, best = 0;
  const totalArea = width * height;
  const pixel = (p: Point) => gray[Math.round(p.y) * width + Math.round(p.x)];
  const inside = (p: Point) => p.x >= 2 && p.x <= width - 3 && p.y >= 2 && p.y <= height - 3;
  // Two thresholds: use the cleaner contour first; reconnect short gaps at low contrast.
  for (const [threshold, gap] of [[22, 1], [10, 2]]) {
    const visited = new Uint8Array(count), queue = new Int32Array(count);
    for (let i = width * 2; i < count - width * 2; i++) {
      if (visited[i] || ridge[i] < threshold) continue;
      let size = 1, head = 0;
      queue[0] = i; visited[i] = 1;
      while (head < size) {
        const at = queue[head++], x = at % width, y = Math.floor(at / width);
        for (let dy = -gap; dy <= gap; dy++) for (let dx = -gap; dx <= gap; dx++) {
          if (x + dx < 2 || x + dx >= width - 2 || y + dy < 2 || y + dy >= height - 2) continue;
          const j = at + dy * width + dx;
          if (visited[j] || ridge[j] < threshold) continue;
          visited[j] = 1; queue[size++] = j;
        }
      }
      if (size < Math.min(width, height) * .95) continue;
      const outline = hull(Array.from(queue.subarray(0, size), (j) => ({ x: j % width, y: Math.floor(j / width) })));
      const hullArea = area(outline);
      if (outline.length < 4 || hullArea < totalArea * .115) continue;
      const quad = [...outline];
      // Keep the vertices whose removal would lose the most document area.
      while (quad.length > 4) {
        let smallest = Infinity, index = -1;
        quad.forEach((p, j) => {
          const lost = turn(quad[(j + quad.length - 1) % quad.length], p, quad[(j + 1) % quad.length]);
          if (lost < smallest) { smallest = lost; index = j; }
        });
        quad.splice(index, 1);
      }
      const quadArea = area(quad);
      if (quadArea / hullArea < .82 || quadArea > totalArea * .92 || quadArea < totalArea * .11 || quad.some((p) => !inside(p))) continue;
      if (quad.some((p, j) => distance(p, quad[(j + 1) % 4]) < Math.min(width, height) * .13 || turn(p, quad[(j + 1) % 4], quad[(j + 2) % 4]) < totalArea * .025)) continue;

      // Verify an actual light/dark transition across each side; fit its exact position.
      const fit = (a: Point, b: Point) => {
        const length = distance(a, b), tx = (b.x - a.x) / length, ty = (b.y - a.y) / length;
        const nx = -ty, ny = tx;
        const samples: { t: number; shift: number; sign: number }[] = [];
        for (let j = 0; j < 25; j++) {
          const t = length * (.10 + .80 * j / 24), x = a.x + tx * t, y = a.y + ty * t;
          let score = 0, offset = 0, sign = 0;
          for (let shift = -4; shift <= 4; shift++) {
            const outer = { x: x + nx * (shift - 2), y: y + ny * (shift - 2) };
            const inner = { x: x + nx * (shift + 2), y: y + ny * (shift + 2) };
            if (!inside(outer) || !inside(inner)) continue;
            const difference = pixel(inner) - pixel(outer);
            const weight = Math.abs(difference) - Math.abs(shift) * 1.5;
            if (weight > score) { score = weight; offset = shift; sign = Math.sign(difference); }
          }
          if (score >= 12) samples.push({ t, shift: offset, sign });
        }
        const sign = samples.reduce((sum, p) => sum + p.sign, 0) >= 0 ? 1 : -1;
        const hits = samples.filter((p) => p.sign === sign);
        if (hits.length < 14) return null;
        const meanT = hits.reduce((sum, p) => sum + p.t, 0) / hits.length;
        const meanShift = hits.reduce((sum, p) => sum + p.shift, 0) / hits.length;
        const slope = hits.reduce((sum, p) => sum + (p.t - meanT) * (p.shift - meanShift), 0) / hits.reduce((sum, p) => sum + (p.t - meanT) ** 2, 0);
        const offset = meanShift - slope * meanT;
        return { p: { x: a.x + nx * offset, y: a.y + ny * offset }, d: { x: tx + nx * slope, y: ty + ny * slope }, sign, support: hits.length / 25 };
      };
      const sides = quad.map((a, j) => fit(a, quad[(j + 1) % 4]));
      if (sides.some((side) => !side) || Math.abs(sides.reduce((sum, side) => sum + side!.sign, 0)) < 2) continue;
      const refined = sides.map((b, j) => {
        const a = sides[(j + 3) % 4]!;
        const det = a.d.x * b!.d.y - a.d.y * b!.d.x;
        const t = ((b!.p.x - a.p.x) * b!.d.y - (b!.p.y - a.p.y) * b!.d.x) / det;
        return { x: a.p.x + t * a.d.x, y: a.p.y + t * a.d.y };
      });
      if (refined.some((p, j) => !inside(p) || distance(p, quad[j]) > Math.min(width, height) * .048)) continue;
      const score = Math.sqrt(quadArea / totalArea) * sides.reduce((sum, side) => sum * side!.support, 1);
      if (score <= best) continue;
      best = score;
      const first = refined.reduce((min, p, j) => p.x + p.y < refined[min].x + refined[min].y ? j : min, 0);
      winner = refined.map((_, j) => {
        const p = refined[(first + j) % 4];
        return { x: p.x / (width - 1), y: p.y / (height - 1) };
      });
    }
    if (best > .54) break;
  }
  return winner;
}
