export type OcrPreset = 'standard' | 'contrast' | 'shadow';
export type OcrAdjustment = { preset: OcrPreset; strength: number };
export const defaultOcrAdjustment: OcrAdjustment = { preset: 'standard', strength: 65 };

export function sameOcrAdjustment(a: OcrAdjustment, b: OcrAdjustment) {
  return a.preset === b.preset && (a.preset === 'standard' || a.strength === b.strength);
}

const luminance = (data: Uint8ClampedArray, i: number) =>
  Math.round(data[i] * .299 + data[i + 1] * .587 + data[i + 2] * .114);

function percentile(bins: ArrayLike<number>, count: number, frac: number) {
  const threshold = Math.max(1, Math.ceil(count * frac));
  let total = 0;
  for (let i = 0; i < bins.length; i++) {
    total += bins[i];
    if (total >= threshold) return i;
  }
  return bins.length - 1;
}

/** Adjust a working image only. The captured source and the PDF are not modified. */
export function enhanceOcrPixels({ data, width, height }: Pick<ImageData, 'data' | 'width' | 'height'>, { preset, strength }: OcrAdjustment) {
  const amount = Math.max(0, Math.min(100, strength)) / 100;
  if (preset === 'standard' || !amount) {
    for (let j = 0; j < data.length; j += 4) data[j] = data[j + 1] = data[j + 2] = luminance(data, j);
    return;
  }

  const gray = new Uint8Array(width * height);
  for (let i = 0; i < gray.length; i++) gray[i] = luminance(data, i * 4);
  const write = (i: number, enhanced: number) => {
    const value = Math.max(0, Math.min(255, enhanced));
    data[i * 4] = data[i * 4 + 1] = data[i * 4 + 2] = gray[i] + (value - gray[i]) * amount;
  };

  if (preset === 'contrast') {
    const bins = new Uint32Array(256);
    for (const value of gray) bins[value]++;
    const low = Math.min(134, percentile(bins, gray.length, .025));
    const high = Math.max(low + 42, percentile(bins, gray.length, .96));
    const gain = 255 / (high - low);
    for (let y = 0, i = 0; y < height; y++) for (let x = 0; x < width; x++, i++) {
      const value = gray[i];
      const local = (gray[x ? i - 1 : i] + gray[x < width - 1 ? i + 1 : i] +
        gray[y ? i - width : i] + gray[y < height - 1 ? i + width : i]) * .25;
      // Boost small local differences without thresholding fine strokes away.
      write(i, (value - low) * gain + Math.max(-28, Math.min(28, (value - local) * .7)));
    }
    return;
  }

  // Estimate local paper brightness from the brighter pixels in each tile, so
  // dark lettering does not drag the estimate down. Interpolate across tiles.
  const tile = Math.max(8, Math.round(Math.min(width, height) / 28));
  const cols = Math.ceil(width / tile), rows = Math.ceil(height / tile);
  const backgrounds = new Float32Array(cols * rows);
  const bins = new Uint32Array(256);
  for (let ty = 0; ty < rows; ty++) for (let tx = 0; tx < cols; tx++) {
    bins.fill(0);
    const x0 = tx * tile, y0 = ty * tile, x1 = Math.min(width, x0 + tile), y1 = Math.min(height, y0 + tile);
    let count = 0;
    for (let y = y0; y < y1; y += 2) for (let x = x0; x < x1; x += 2) {
      bins[gray[y * width + x]]++; count++;
    }
    backgrounds[ty * cols + tx] = Math.max(74, percentile(bins, count, .83));
  }
  for (let y = 0, i = 0; y < height; y++) {
    const gy = Math.max(0, Math.min(rows - 1, (y + .5) / tile - .5));
    const y0 = Math.floor(gy), y1 = Math.min(rows - 1, y0 + 1), fy = gy - y0;
    for (let x = 0; x < width; x++, i++) {
      const gx = Math.max(0, Math.min(cols - 1, (x + .5) / tile - .5));
      const x0 = Math.floor(gx), x1 = Math.min(cols - 1, x0 + 1), fx = gx - x0;
      const a = backgrounds[y0 * cols + x0] * (1 - fx) + backgrounds[y0 * cols + x1] * fx;
      const b = backgrounds[y1 * cols + x0] * (1 - fx) + backgrounds[y1 * cols + x1] * fx;
      const paper = a * (1 - fy) + b * fy;
      const darker = paper - gray[i];
      write(i, 249 - darker * Math.min(2.6, 300 / paper));
    }
  }
}
