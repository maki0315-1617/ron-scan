import workerAsset from 'tesseract.js/dist/worker.min.js?url';
import coreAsset from 'tesseract.js-core/tesseract-core-lstm.wasm.js?url';
import japaneseAsset from '@tesseract.js-data/jpn/4.0.0_best_int/jpn.traineddata.gz?url';
import englishAsset from '@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz?url';
import verticalAsset from '@tesseract.js-data/jpn_vert/4.0.0_best_int/jpn_vert.traineddata.gz?url';
import { prepareOcrImage, type OcrMode, type Page } from './scan';
import type { OcrAdjustment } from './ocr-image';

type Action = 'load' | 'loadLanguage' | 'initialize' | 'recognize';
type Progress = { percent: number; label: string };
type WorkerReply = {
  jobId: string;
  status: 'resolve' | 'reject' | 'progress';
  data: unknown;
};

// Use the pinned Tesseract 7 browser worker directly so Cancel also terminates startup.
export async function recognizePage(page: Page, mode: OcrMode, adjustment: OcrAdjustment, signal: AbortSignal, onProgress: (value: Progress) => void) {
  const models = mode === 'horizontal'
    ? [{ code: 'jpn', asset: japaneseAsset }, { code: 'eng', asset: englishAsset }]
    : [{ code: 'jpn_vert', asset: verticalAsset }];
  const languageLabel = mode === 'horizontal' ? '日本語・英語' : '縦書き日本語';
  let percent = 0;
  const report = (position: number, label: string) => {
    if (signal.aborted) return;
    percent = Math.max(percent, Math.round(position));
    onProgress({ percent, label });
  };
  const check = () => { if (signal.aborted) throw new DOMException('OCRを中止しました。', 'AbortError'); };
  check();
  report(2, '補正した画像を準備中…');
  const input = await prepareOcrImage(page, adjustment);
  check();

  const lifecycle = new AbortController();
  const abort = () => lifecycle.abort();
  signal.addEventListener('abort', abort, { once: true });
  let worker: Worker | undefined;
  let loaderUrl: string | undefined;
  let job = 0;
  try {
    // Download only the static models; no document bytes are sent over the network.
    let modelsLoaded = 0;
    report(8, `${languageLabel}の言語データを取得中…`);
    const fetchModel = async (code: string, url: string) => {
      const response = await fetch(url, { signal: lifecycle.signal });
      if (!response.ok) throw new Error('OCRの言語データを取得できませんでした。');
      const data = new Uint8Array(await response.arrayBuffer());
      report(8 + 26 * ++modelsLoaded / models.length, `${languageLabel}の言語データを取得中…`);
      return { code, data };
    };
    const modelTimeout = window.setTimeout(abort, 90_000);
    const languages = await Promise.all(models.map(({ code, asset }) => fetchModel(code, asset)))
      .finally(() => window.clearTimeout(modelTimeout));
    check();
    const workerUrl = new URL(workerAsset, location.href);
    // Production assets may be on the Make CDN. A classic worker bootstrap
    // keeps the worker on the app origin while loading the emitted static script.
    if (workerUrl.origin !== location.origin) {
      loaderUrl = URL.createObjectURL(new Blob([`importScripts(${JSON.stringify(workerUrl.href)});`], { type: 'text/javascript' }));
    }
    worker = new Worker(loaderUrl ?? workerUrl.href, { name: 'ron-scan-ocr' });
    const instance = worker;
    const run = <T>(action: Action, payload: object, stage: [number, number, string], transfers: Transferable[] = []) => new Promise<T>((resolve, reject) => {
      const jobId = `ron-ocr-${++job}`;
      const [start, end, label] = stage;
      const cancelled = () => finish(new DOMException('OCRを中止しました。', 'AbortError'));
      const failed = () => finish(new Error('文字認識を開始または続行できませんでした。'));
      const timer = window.setTimeout(() => finish(new Error('読み取りに時間がかかりすぎました。')), 90_000);
      const receive = (event: MessageEvent<WorkerReply>) => {
        const reply = event.data;
        if (reply.jobId !== jobId) return;
        if (reply.status === 'progress') {
          const progress = (reply.data as { progress?: number })?.progress;
          if (typeof progress === 'number' && Number.isFinite(progress)) report(start + Math.min(1, Math.max(0, progress)) * (end - start), label);
        } else if (reply.status === 'resolve') {
          finish(undefined, reply.data as T);
        } else if (reply.status === 'reject') {
          failed();
        }
      };
      function finish(error?: Error, data?: T) {
        window.clearTimeout(timer);
        lifecycle.signal.removeEventListener('abort', cancelled);
        instance.removeEventListener('error', failed);
        instance.removeEventListener('messageerror', failed);
        instance.removeEventListener('message', receive);
        if (error) reject(error);
        else resolve(data as T);
      }
      if (lifecycle.signal.aborted) { cancelled(); return; }
      lifecycle.signal.addEventListener('abort', cancelled, { once: true });
      instance.addEventListener('error', failed);
      instance.addEventListener('messageerror', failed);
      instance.addEventListener('message', receive);
      report(start, label);
      try { instance.postMessage({ workerId: 'ron-scan-ocr', jobId, action, payload }, transfers); }
      catch { failed(); }
    });

    await run('load', { options: { lstmOnly: true, corePath: new URL(coreAsset, location.href).href } }, [35, 48, '文字認識エンジンを準備中…']);
    await run('loadLanguage', { langs: languages, options: { lstmOnly: true, cacheMethod: 'none' } },
      [48, 65, `${languageLabel}の言語データを読み込み中…`], languages.map(({ data }) => data.buffer));
    await run('initialize', { langs: models.map(({ code }) => code), oem: 1 }, [65, 75, '読み取りを準備中…']);
    const options = {
      tessedit_pageseg_mode: mode === 'vertical-book' ? '5' : '3',
      user_defined_dpi: '300',
      ...(mode === 'vertical-news' ? { textord_tabfind_force_vertical_text: '1' } : {}),
    };
    const result = await run<{ text: string }>('recognize', {
      image: new Uint8Array(input), options, output: { text: true },
    }, [75, 99, '画像から文字を読み取り中…'], [input]);
    check();
    report(100, '読み取り完了');
    return result.text.trim();
  } finally {
    signal.removeEventListener('abort', abort);
    lifecycle.abort();
    worker?.terminate();
    if (loaderUrl) URL.revokeObjectURL(loaderUrl);
  }
}
