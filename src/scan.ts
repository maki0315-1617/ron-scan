import PDFDocument from 'pdfkit';
import { findDocumentCorners } from './document-detection';
import { validCrop } from './crop-geometry';
import { alignCorners, cornerDistance } from './scan-tracking';
import { enhanceOcrPixels, type OcrAdjustment } from './ocr-image';

export type Finish = 'color' | 'gray' | 'ink';
export type Point = { x: number; y: number };
export type OcrMode = 'horizontal' | 'vertical-book' | 'vertical-news';
export type OcrResult = { text: string; source: string; edited: boolean; mode: OcrMode; adjustment: OcrAdjustment };
export type Page = { id: string; url: string; thumb: string; name: string; finish: Finish; crop?: Point[]; suggestedCrop?: Point[]; ocr?: OcrResult };
export const fullCrop: Point[] = [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 1, y: 1 }, { x: 0, y: 1 }];

function loadImage(url: string) {
  return new Promise<HTMLImageElement>((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('画像を読み込めませんでした。'));
    img.src = url;
  });
}

function surface(width: number, height: number) {
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(width));
  canvas.height = Math.max(1, Math.round(height));
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('画像を処理できませんでした。');
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  return { canvas, ctx };
}

function jpeg(canvas: HTMLCanvasElement, quality: number) {
  return new Promise<Blob>((resolve, reject) =>
    canvas.toBlob((blob) => blob ? resolve(blob) : reject(new Error('画像を保存できませんでした。')), 'image/jpeg', quality));
}

async function draw(url: string, maximum: number, finish: Finish = 'color', rotate = false) {
  const image = await loadImage(url);
  const scale = Math.min(1, maximum / Math.max(image.naturalWidth, image.naturalHeight));
  const width = image.naturalWidth * scale, height = image.naturalHeight * scale;
  const { canvas, ctx } = surface(rotate ? height : width, rotate ? width : height);
  if (rotate) { ctx.translate(canvas.width, 0); ctx.rotate(Math.PI / 2); }
  ctx.drawImage(image, 0, 0, width, height);
  if (finish !== 'color') {
    const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
    for (let i = 0; i < imageData.data.length; i += 4) {
      const d = imageData.data;
      const gray = d[i] * .299 + d[i + 1] * .587 + d[i + 2] * .114;
      d[i] = d[i + 1] = d[i + 2] = finish === 'gray' ? gray : (gray - 147) * 1.85 + 157;
    }
    ctx.putImageData(imageData, 0, 0);
  }
  return canvas;
}

export function detectDocument(source: HTMLVideoElement | HTMLCanvasElement, canvas: HTMLCanvasElement, maximum = 320) {
  const width = source instanceof HTMLVideoElement ? source.videoWidth : source.width;
  const height = source instanceof HTMLVideoElement ? source.videoHeight : source.height;
  if (!width || !height) return null;
  const scale = Math.min(1, maximum / Math.max(width, height));
  const w = Math.round(width * scale), h = Math.round(height * scale);
  if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return null;
  ctx.drawImage(source, 0, 0, w, h);
  return findDocumentCorners(ctx.getImageData(0, 0, w, h));
}

export function snapshotFrame(video: HTMLVideoElement, buffer?: HTMLCanvasElement) {
  if (video.readyState < 2 || !video.videoWidth) throw new Error('カメラの準備ができていません。');
  const factor = Math.min(1, 2600 / Math.max(video.videoWidth, video.videoHeight));
  const canvas = buffer ?? document.createElement('canvas');
  const width = Math.round(video.videoWidth * factor), height = Math.round(video.videoHeight * factor);
  if (canvas.width !== width || canvas.height !== height) { canvas.width = width; canvas.height = height; }
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('画像を処理できませんでした。');
  ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
  return canvas;
}

// Evaluate high-frequency detail inside the detected page, avoiding the background.
export function frameDetail(canvas: HTMLCanvasElement, corners: Point[]) {
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return 0;
  const { width: w, height: h } = canvas;
  const { data } = ctx.getImageData(0, 0, w, h);
  const gray = (i: number) => .299 * data[i] + .587 * data[i + 1] + .114 * data[i + 2];
  let detail = 0, contrast = 0;
  for (let j = 2; j < 30; j++) for (let i = 2; i < 30; i++) {
    const u = i / 31, v = j / 31;
    const weights = [(1 - u) * (1 - v), u * (1 - v), u * v, (1 - u) * v];
    const x = Math.round(corners.reduce((sum, p, k) => sum + p.x * weights[k], 0) * (w - 1));
    const y = Math.round(corners.reduce((sum, p, k) => sum + p.y * weights[k], 0) * (h - 1));
    if (x < 1 || x >= w - 1 || y < 1 || y >= h - 1) continue;
    const k = (y * w + x) * 4, c = gray(k), l = gray(k - 4), r = gray(k + 4), t = gray(k - 4 * w), b = gray(k + 4 * w);
    const intensity = Math.abs(c - l) + Math.abs(c - r) + Math.abs(c - t) + Math.abs(c - b);
    if (intensity > 19) { detail += Math.abs(4 * c - l - r - t - b); contrast += intensity; }
  }
  return detail / (contrast + 100);
}

export async function captureFrame(source: HTMLVideoElement | HTMLCanvasElement) {
  const canvas = source instanceof HTMLCanvasElement ? source : snapshotFrame(source);
  const stamp = new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-');
  return new File([await jpeg(canvas, .94)], `scan-${stamp}.jpg`, { type: 'image/jpeg' });
}

export async function thumbnail(url: string, finish: Finish = 'color', crop?: Point[]) {
  const source = await draw(url, 420, finish);
  return (crop ? correctPerspective(source, crop) : source).toDataURL('image/jpeg', .82);
}

export async function importPage(file: File, region?: Point[] | 'detect'): Promise<Page> {
  const source = URL.createObjectURL(file);
  let url: string | undefined;
  try {
    const original = await draw(source, 2600);
    const detected = region ? detectDocument(original, document.createElement('canvas'), 520) : null;
    const guide = Array.isArray(region) && validCrop(region) ? region : null;
    const aligned = guide && detected ? alignCorners(detected, guide) : detected;
    const suggestedCrop = aligned && (!guide || cornerDistance(aligned, guide) < .032) ? aligned : guide ?? undefined;
    url = URL.createObjectURL(await jpeg(original, .94));
    return { id: crypto.randomUUID(), url, thumb: await thumbnail(url), name: file.name, finish: 'color', suggestedCrop };
  } catch (error) {
    if (url) URL.revokeObjectURL(url);
    throw error;
  } finally {
    URL.revokeObjectURL(source);
  }
}

export async function rotateImage(url: string) {
  return URL.createObjectURL(await jpeg(await draw(url, 2600, 'color', true), .94));
}

function correctPerspective(input: HTMLCanvasElement, points: Point[]) {
  if (!validCrop(points)) throw new Error('四隅が交差しないように指定してください。');
  const data = input.getContext('2d')!.getImageData(0, 0, input.width, input.height).data;
  const [a, b, c, d] = points.map(({ x, y }) => ({ x: x * (input.width - 1), y: y * (input.height - 1) }));
  const dist = (p: Point, q: Point) => Math.hypot(p.x - q.x, p.y - q.y);
  const { canvas, ctx } = surface(Math.max(dist(a, b), dist(d, c)), Math.max(dist(a, d), dist(b, c)));
  const out = ctx.createImageData(canvas.width, canvas.height);
  const sx = a.x - b.x + c.x - d.x, sy = a.y - b.y + c.y - d.y;
  const dx = b.x - c.x, dy = b.y - c.y, ex = d.x - c.x, ey = d.y - c.y;
  const det = dx * ey - ex * dy;
  const g = Math.abs(det) < 1e-8 ? 0 : (sx * ey - ex * sy) / det;
  const h = Math.abs(det) < 1e-8 ? 0 : (dx * sy - sx * dy) / det;
  for (let y = 0; y < canvas.height; y++) {
    const v = y / Math.max(1, canvas.height - 1);
    for (let x = 0; x < canvas.width; x++) {
      const u = x / Math.max(1, canvas.width - 1), w = 1 + g * u + h * v;
      const ix = Math.min(input.width - 1, Math.max(0, Math.round((a.x + (b.x - a.x + g * b.x) * u + (d.x - a.x + h * d.x) * v) / w)));
      const iy = Math.min(input.height - 1, Math.max(0, Math.round((a.y + (b.y - a.y + g * b.y) * u + (d.y - a.y + h * d.y) * v) / w)));
      const from = (iy * input.width + ix) * 4, to = (y * canvas.width + x) * 4;
      out.data[to] = data[from]; out.data[to + 1] = data[from + 1]; out.data[to + 2] = data[from + 2]; out.data[to + 3] = 255;
    }
  }
  ctx.putImageData(out, 0, 0);
  return canvas;
}

export function ocrSource(page: Page) {
  return JSON.stringify([page.url, page.crop ?? null]);
}

async function renderOcrImage(page: Pick<Page, 'url' | 'crop'>, maximum: number, adjustment?: OcrAdjustment) {
  const source = await draw(page.url, maximum);
  let corrected = source;
  try {
    if (page.crop) corrected = correctPerspective(source, page.crop);
    if (adjustment) {
      const ctx = corrected.getContext('2d')!;
      const pixels = ctx.getImageData(0, 0, corrected.width, corrected.height);
      enhanceOcrPixels(pixels, adjustment);
      ctx.putImageData(pixels, 0, 0);
    }
    return await jpeg(corrected, .95);
  } finally {
    if (source !== corrected) source.width = 0;
    corrected.width = 0;
  }
}

export async function prepareOcrImage(page: Page, adjustment: OcrAdjustment) {
  return (await renderOcrImage(page, 2400, adjustment)).arrayBuffer();
}

export function previewOcrImage(page: Pick<Page, 'url' | 'crop'>, adjustment?: OcrAdjustment) {
  return renderOcrImage(page, 680, adjustment);
}

export async function makePdf(pages: Page[], name: string, high: boolean, password?: string) {
  const ownerPassword = password ? Array.from(crypto.getRandomValues(new Uint8Array(32)), (n) => n.toString(16).padStart(2, '0')).join('') : undefined;
  const pdf = new PDFDocument({
    autoFirstPage: false, margin: 0, pdfVersion: '1.7ext3', font: '',
    ...(password ? { userPassword: password, ownerPassword } : {}),
    info: { Creator: 'Ron Scan', Title: name.replace(/\.pdf$/i, '') },
  });
  const chunks: Uint8Array<ArrayBuffer>[] = [];
  const done = new Promise<File>((resolve, reject) => {
    pdf.on('data', (bytes: Uint8Array) => chunks.push(Uint8Array.from(bytes)));
    pdf.on('error', reject);
    pdf.on('end', () => resolve(new File(chunks, name, { type: 'application/pdf' })));
  });
  try {
    for (const page of pages) {
      const source = await draw(page.url, high ? 2600 : 1550, page.finish);
      const canvas = page.crop ? correctPerspective(source, page.crop) : source;
      const landscape = canvas.width > canvas.height;
      const width = landscape ? 841.89 : 595.28, height = landscape ? 595.28 : 841.89;
      pdf.addPage({ size: [width, height], margin: 0 });
      pdf.image(canvas.toDataURL('image/jpeg', high ? .92 : .77), 0, 0, {
        fit: [width, height], align: 'center', valign: 'center',
      });
    }
    pdf.end();
    return await done;
  } catch (error) {
    void done.catch(() => {});
    pdf.destroy();
    throw error;
  }
}
