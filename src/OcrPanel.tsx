import { useEffect, useRef, useState } from 'react';
import { ArrowDownToLine, ArrowLeft, Copy, ScanText, SlidersHorizontal } from 'lucide-react';
import { defaultOcrAdjustment, sameOcrAdjustment, type OcrAdjustment, type OcrPreset } from './ocr-image';
import { ocrSource, previewOcrImage, type OcrMode, type OcrResult, type Page } from './scan';

const modes: { id: OcrMode; title: string; description: string }[] = [
  { id: 'horizontal', title: '横書き', description: '日本語・英数字' },
  { id: 'vertical-book', title: '縦書き：文庫本', description: '列がそろった本文' },
  { id: 'vertical-news', title: '縦書き：新聞', description: '段組みのある記事' },
];
const presets: { id: OcrPreset; title: string; description: string }[] = [
  { id: 'standard', title: '標準', description: '濃淡を保ったグレー' },
  { id: 'contrast', title: '文字くっきり', description: '薄い文字・淡い印刷' },
  { id: 'shadow', title: '影を抑える', description: '影・紙色のムラ' },
];

export function OcrPanel({ page, save, onBack, solid, outline }: {
  page: Page;
  save: (result: OcrResult) => void;
  onBack: () => void;
  solid: string;
  outline: string;
}) {
  const [progress, setProgress] = useState<{ percent: number; label: string } | null>(null);
  const [status, setStatus] = useState('');
  const [error, setError] = useState('');
  const [candidate, setCandidate] = useState<OcrResult | null>(null);
  const [mode, setMode] = useState<OcrMode>(page.ocr?.mode ?? 'horizontal');
  const [adjustment, setAdjustment] = useState<OcrAdjustment>(page.ocr?.adjustment ?? defaultOcrAdjustment);
  const [showOriginal, setShowOriginal] = useState(false);
  const [preview, setPreview] = useState<{ key: string; url: string | null } | null>(null);
  const job = useRef<AbortController | null>(null);
  const start = useRef<HTMLButtonElement>(null);
  const modeInput = useRef<HTMLInputElement>(null);
  const textField = useRef<HTMLTextAreaElement>(null);
  const result = page.ocr;
  const source = ocrSource(page);
  const stale = result && result.source !== source;
  const settingsChanged = result && (result.mode !== mode || !sameOcrAdjustment(result.adjustment ?? defaultOcrAdjustment, adjustment));
  const text = result?.text ?? '';
  const { url, crop } = page;
  const { preset, strength } = adjustment;
  const previewKey = JSON.stringify([source, showOriginal ? 'original' : preset, showOriginal || preset === 'standard' ? 0 : strength]);
  const activePreview = preview?.key === previewKey ? preview : null;
  useEffect(() => {
    modeInput.current?.focus({ preventScroll: true });
    return () => { job.current?.abort(); job.current = null; };
  }, []);
  useEffect(() => {
    let active = true;
    let objectUrl: string | undefined;
    const timeout = window.setTimeout(async () => {
      try {
        const image = await previewOcrImage({ url, crop }, showOriginal ? undefined : { preset, strength });
        if (!active) return;
        objectUrl = URL.createObjectURL(image);
        setPreview({ key: previewKey, url: objectUrl });
      } catch {
        if (active) setPreview({ key: previewKey, url: null });
      }
    }, 120);
    return () => {
      active = false;
      window.clearTimeout(timeout);
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [url, crop, preset, strength, showOriginal, previewKey]);

  async function run() {
    if (job.current) return;
    const controller = new AbortController();
    job.current = controller;
    setProgress({ percent: 0, label: '文字認識を準備中…' });
    setError(''); setStatus(''); setCandidate(null);
    try {
      const { recognizePage } = await import('./ocr');
      const detected = await recognizePage(page, mode, adjustment, controller.signal, setProgress);
      if (controller.signal.aborted) return;
      if (!detected) {
        setStatus('文字を検出できませんでした。画像の向きや切り抜き、ピントを確認してから再度お試しください。');
        return;
      }
      const next = { text: detected, source, mode, edited: false, adjustment };
      if (result?.edited) {
        setCandidate(next);
        setStatus('新しい読み取り結果を確認できます。修正済みのテキストは変更していません。');
      } else {
        save(next);
        setStatus('読み取りが完了しました。原稿と見比べて必要な箇所を修正してください。');
        textField.current?.focus();
      }
    } catch {
      if (!controller.signal.aborted) setError('文字を読み取れませんでした。初回はネット接続を確認し、再読み取りをお試しください。');
    } finally {
      if (job.current === controller) { job.current = null; setProgress(null); }
    }
  }

  function cancel() {
    job.current?.abort(); job.current = null;
    setProgress(null); setStatus('読み取りを中止しました。');
    requestAnimationFrame(() => start.current?.focus());
  }

  async function copy() {
    if (!text.trim()) return;
    setError(''); setStatus('');
    try {
      await navigator.clipboard.writeText(text);
      setStatus('テキストをコピーしました。');
    } catch {
      textField.current?.focus(); textField.current?.select();
      setStatus('自動でコピーできませんでした。選択したテキストを端末のコピー機能でコピーしてください。');
    }
  }

  function download() {
    if (!text.trim()) return;
    const url = URL.createObjectURL(new Blob(['\uFEFF', text], { type: 'text/plain;charset=utf-8' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = `${page.name.replace(/\.[^.]+$/, '') || 'scan'}-ocr.txt`;
    document.body.append(link); link.click(); link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 30_000);
    setError(''); setStatus('テキストファイルの保存を開始しました。');
  }

  return <>
    <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
      <button type="button" className={outline} onClick={onBack}><ArrowLeft size={16} /> ページ編集へ</button>
    </div>
    <fieldset className="mb-4" disabled={!!progress || !!candidate} aria-describedby={mode === 'horizontal' ? undefined : 'vertical-ocr-tip'}>
      <legend className="mb-2 text-sm font-bold">読み取りモード</legend>
      <div className="grid gap-2 sm:grid-cols-3">
        {modes.map((option) => <label key={option.id}
          className={`flex min-h-12 items-center gap-2 rounded-lg border px-3 py-2 text-sm has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-brand ${mode === option.id ? 'border-brand bg-blush' : 'border-line bg-white'} ${progress || candidate ? 'cursor-not-allowed' : 'cursor-pointer'}`}>
          <input ref={mode === option.id ? modeInput : undefined} type="radio" name="ocr-mode" value={option.id} checked={mode === option.id} onChange={() => { setMode(option.id); setError(''); setStatus(''); }} className="h-4 w-4 shrink-0 accent-brand" />
          <span><span className="block font-bold text-ink">{option.title}</span><span className="text-muted">{option.description}</span></span>
        </label>)}
      </div>
      {mode !== 'horizontal' && <p id="vertical-ocr-tip" className="mt-2 text-sm leading-relaxed text-muted">{mode === 'vertical-news'
        ? '複数の記事や写真がある場合は、ページ編集で記事ごとに切り抜くと、文章が混ざりにくくなります。'
        : '見開きは片ページずつ撮り、本文がまっすぐになるように補正すると読み取りやすくなります。'}</p>}
    </fieldset>
    <fieldset className="mb-4 rounded-xl border border-line bg-paper p-3" disabled={!!progress || !!candidate} aria-describedby="ocr-adjustment-note">
      <legend className="flex items-center gap-2 px-1 text-sm font-bold"><SlidersHorizontal size={16} /> OCR用の画像補正</legend>
      <div className="grid gap-2 sm:grid-cols-3">
        {presets.map((option) => <label key={option.id}
          className={`flex min-h-12 items-center gap-2 rounded-lg border px-3 py-2 text-sm has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-brand ${preset === option.id ? 'border-brand bg-blush' : 'border-line bg-white'} ${progress || candidate ? 'cursor-not-allowed' : 'cursor-pointer'}`}>
          <input type="radio" name="ocr-adjustment" value={option.id} checked={preset === option.id} onChange={() => { setAdjustment({ ...adjustment, preset: option.id }); setShowOriginal(false); setStatus(''); setError(''); }} className="size-4 shrink-0 accent-brand" />
          <span><span className="block font-bold text-ink">{option.title}</span><span className="text-muted">{option.description}</span></span>
        </label>)}
      </div>
      {preset !== 'standard' && <div className="mt-3">
        <label htmlFor="ocr-adjustment-strength" className="block text-sm font-bold">補正の強さ <span className="ml-1 font-normal text-muted">{strength}%</span></label>
        <input id="ocr-adjustment-strength" type="range" className="block h-11 w-full accent-brand" min={0} max={100} value={strength} onChange={(e) => {
          setAdjustment({ ...adjustment, strength: Number(e.currentTarget.value) }); setShowOriginal(false); setStatus(''); setError('');
        }} />
      </div>}
      <p id="ocr-adjustment-note" className="mt-2 text-sm leading-relaxed text-muted">この補正はOCRにだけ適用され、元の画像やPDFは変わりません。</p>
    </fieldset>
    <div className="grid min-w-0 gap-4 sm:grid-cols-2">
      <figure className="min-w-0 rounded-xl border border-line bg-paper p-3">
        <figcaption className="mb-2 flex flex-wrap items-center justify-between gap-2 text-sm font-bold">
          <span>{showOriginal ? 'OCR補正前の画像' : 'OCRに使う画像'}</span>
          <button type="button" className={`${outline} px-2.5!`} aria-pressed={showOriginal} onClick={() => setShowOriginal((current) => !current)}>補正前と比較</button>
        </figcaption>
        <div className="grid min-h-36 place-items-center rounded-lg bg-white p-1" aria-busy={!activePreview}>
          {activePreview?.url ? <img src={activePreview.url} alt={showOriginal ? 'OCR補正を適用する前のページ' : 'OCR補正プレビュー'} className="max-h-[42dvh] max-w-full object-contain" onError={() => setPreview({ key: previewKey, url: null })} />
            : <p className="px-2 py-4 text-center text-sm text-muted">{activePreview ? 'プレビューを表示できませんでした。' : '画像をプレビュー中…'}</p>}
        </div>
      </figure>
      <div className="min-w-0">
        <label htmlFor="ocr-result" className="mb-2 block text-sm font-bold">読み取り結果{result && <span className="ml-2 font-normal text-muted">（{modes.find((option) => option.id === result.mode)?.title ?? '横書き'}）</span>}</label>
        <textarea ref={textField} id="ocr-result" rows={8} value={text}
          className="min-h-40 w-full resize-y rounded-lg border border-line px-3 py-2 text-base leading-relaxed placeholder:text-muted"
          readOnly={!!progress || !!candidate || !result} placeholder="読み取った文字がここに表示されます。"
          onChange={(e) => { if (result) save({ ...result, text: e.target.value, edited: true }); }} />
        {stale && <p className="mt-1 rounded-lg bg-blush p-2 text-sm leading-relaxed text-brand">画像が変更されています。この結果は変更前の画像のものです。再読み取りして確認してください。</p>}
        {!stale && settingsChanged && <p className="mt-1 rounded-lg bg-paper p-2 text-sm leading-relaxed text-muted">表示中の結果には新しい設定が反映されていません。「再読み取り」を押してください。</p>}
        <div className="mt-2 flex flex-wrap gap-2">
          <button type="button" className={outline} onClick={() => void copy()} disabled={!text.trim() || !!progress}><Copy size={16} /> コピー</button>
          <button type="button" className={outline} onClick={download} disabled={!text.trim() || !!progress}><ArrowDownToLine size={16} /> TXTを保存</button>
        </div>
        <p className="mt-2 text-sm leading-relaxed text-muted">コピーした文字とTXTファイルには、PDFのパスワード保護はかかりません。</p>
      </div>
    </div>
    {candidate && <div className="mt-4 rounded-xl border border-line bg-paper p-3">
      <label htmlFor="ocr-new-result" className="mb-2 block text-sm font-bold">新しい読み取り結果</label>
      <textarea id="ocr-new-result" readOnly value={candidate.text} rows={4} className="w-full resize-y rounded-lg border border-line bg-white px-3 py-2 text-base" />
      <div className="mt-2 flex flex-wrap gap-2">
        <button type="button" className={outline} onClick={() => { setCandidate(null); setStatus('修正済みのテキストを残しました。'); textField.current?.focus(); }}>修正済みの結果を残す</button>
        <button type="button" className={solid} onClick={() => { save(candidate); setCandidate(null); setStatus('新しい結果に置き換えました。'); textField.current?.focus(); }}>新しい結果に置き換える</button>
      </div>
    </div>}
    <div className="mt-4 border-t border-line pt-4">
      {progress ? <div className="flex flex-wrap items-end gap-3">
        <div className="min-w-40 flex-1">
          <label htmlFor="ocr-progress" className="block text-sm font-bold">{progress.label} {progress.percent}%</label>
          <progress id="ocr-progress" value={progress.percent} max={100} className="mt-2 block h-2 w-full accent-brand" />
        </div>
        <button type="button" className={outline} onClick={cancel}>中止</button>
      </div> : <button ref={start} type="button" className={solid} disabled={!!candidate} onClick={() => void run()}><ScanText size={18} /> {result ? '再読み取り' : '文字を読み取る'}</button>}
      <p className="mt-2 text-sm leading-relaxed text-muted">画像と読み取り結果は端末内で処理します。初回は言語データの取得に時間がかかる場合があります。</p>
      {error && <p role="alert" className="mt-2 text-sm leading-relaxed text-brand">{error}</p>}
      <div role="status" className={status ? 'mt-2 text-sm leading-relaxed font-semibold text-ink' : 'sr-only'}>{status || (progress ? '読み取り中' : '')}</div>
    </div>
  </>;
}
