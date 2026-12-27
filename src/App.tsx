import { useEffect, useId, useRef, useState, type ChangeEvent, type FormEvent, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react';
import {
  ArrowDown, ArrowDownToLine, ArrowLeft, ArrowRight, ArrowUp, Camera, Check, ChevronRight, CircleHelp, Crop, FileImage,
  FilePlus2, FileText, FolderOpen, ImagePlus, Layers, LockKeyhole, MessageCircle, RotateCw, ScanLine, ScanText, Share2, ShieldCheck, SlidersHorizontal,
  Trash2, UnlockKeyhole, X,
} from 'lucide-react';
import { captureFrame, detectDocument, frameDetail, fullCrop, importPage, makePdf, ocrSource, rotateImage, snapshotFrame, thumbnail, type Finish, type OcrResult, type Page, type Point } from './scan';
import { moveCrop, validCrop, type CropControl } from './crop-geometry';
import { createScanTracker } from './scan-tracking';
import { OcrPanel } from './OcrPanel';
import { HelpContent, type HelpPage } from './HelpContent';

const solid = 'inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-brand px-4 py-2.5 text-sm font-bold text-white transition-colors hover:bg-[#962118] disabled:cursor-not-allowed disabled:bg-[#e9e3df] disabled:text-[#685f59]';
const outline = 'inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-line bg-white px-4 py-2.5 text-sm font-bold hover:bg-paper disabled:cursor-not-allowed disabled:text-muted';
const iconButton = 'inline-flex size-11 shrink-0 items-center justify-center rounded-lg text-muted hover:bg-paper hover:text-ink disabled:cursor-not-allowed disabled:text-[#b3aaa3]';
const field = 'min-h-11 w-full rounded-lg border border-line bg-white px-3 text-sm placeholder:text-muted';
const card = 'rounded-2xl border border-line bg-white shadow-[0_2px_4px_#30221806]';
const finishes: { id: Finish; title: string; description: string }[] = [
  { id: 'color', title: 'カラー', description: '写真・イラスト向け' },
  { id: 'gray', title: 'グレー', description: '新聞・白黒資料向け' },
  { id: 'ink', title: '文字くっきり', description: '文書・印刷文字向け' },
];
const steps = [
  { id: 'import', name: '取り込み' },
  { id: 'pages', name: 'ページ編集' },
  { id: 'settings', name: 'PDF設定・共有' },
];
const maxPages = 20;
const date = new Date();
const initialName = `scan-${date.getFullYear()}${String(date.getMonth() + 1).padStart(2, '0')}${String(date.getDate()).padStart(2, '0')}`;

if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  void navigator.serviceWorker.register('/sw.js').catch(() => {});
}

function Brand() {
  return <a href="#top" className="flex min-h-11 min-w-0 items-center gap-3 rounded-lg">
    <span className="grid size-11 shrink-0 place-items-center rounded-xl border border-line bg-white p-1">
      <img src="/ron-ai-systems-mark.svg" alt="Ron AI Systems ロゴ" className="h-full w-full object-contain" onError={(event) => { event.currentTarget.hidden = true; event.currentTarget.nextElementSibling?.removeAttribute('hidden'); }} />
      <span hidden className="font-display text-xl font-extrabold text-brand">R</span>
    </span>
    <span className="leading-tight"><span className="block font-display text-xl font-extrabold tracking-tight">Ron Scan<span className="text-brand">.</span></span><span className="mt-1 hidden text-sm text-muted sm:block">Ron AI Systems</span></span>
  </a>;
}

function ScanIllustration() {
  const id = useId();
  return <svg className="h-full w-full" viewBox="0 0 420 228" fill="none" aria-hidden="true">
    <defs>
      <pattern id={`${id}-dot-grid`} width="14" height="14" patternUnits="userSpaceOnUse"><circle cx="2" cy="2" r="1" fill="#a84e42" opacity=".25"/></pattern>
      <linearGradient id={`${id}-scan-glow`} x1="0" y1="100" x2="0" y2="146" gradientUnits="userSpaceOnUse"><stop stopColor="#dd5041" stopOpacity="0"/><stop offset="1" stopColor="#dd5041" stopOpacity=".28"/></linearGradient>
      <filter id={`${id}-paper-shadow`} x="-40%" y="-30%" width="180%" height="180%"><feDropShadow dx="0" dy="8" stdDeviation="10" floodColor="#763125" floodOpacity=".16"/></filter>
    </defs>
    <ellipse cx="219" cy="117" rx="163" ry="99" fill="#f5ded6"/>
    <path d="M45 25h116v169H45zm264 10h75v163h-75z" fill={`url(#${id}-dot-grid)`}/>
    <circle cx="340" cy="58" r="13" fill="#f9e9e2" stroke="#d5a295"/>
    <path d="M340 53v10m-5-5h10M87 169v15m-7.5-7.5h15M326 171v10m-5-5h10" stroke="#b96658" strokeWidth="1.5" strokeLinecap="round"/>
    <rect x="166" y="38" width="112" height="147" rx="9" fill="#f7d5ca" stroke="#d49a8d" transform="rotate(15 166 38)"/>
    <g filter={`url(#${id}-paper-shadow)`} transform="rotate(-10 212 109)">
      <path d="M158 30h78l29 29v123a7 7 0 0 1-7 7H158a7 7 0 0 1-7-7V37a7 7 0 0 1 7-7Z" fill="#fffdfb" stroke="#dec3b9"/>
      <path d="M236 30v22a7 7 0 0 0 7 7h22" fill="#f9e5dc" stroke="#dec3b9"/>
      <rect x="170" y="57" width="36" height="6" rx="3" fill="#bf5447"/>
      <rect x="170" y="76" width="74" height="4" rx="2" fill="#b9a49c"/>
      <rect x="170" y="87" width="58" height="4" rx="2" fill="#d9c7bf"/>
      <rect x="170" y="98" width="65" height="4" rx="2" fill="#d9c7bf"/>
      <rect x="170" y="117" width="75" height="48" rx="4" fill="#efdbd3"/>
      <path d="m173 156 20-21 12 12 14-17 23 26" stroke="#ba8073" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
      <circle cx="186" cy="130" r="4" fill="#ba8073"/>
    </g>
    <path d="M112 82V61a9 9 0 0 1 9-9h19m143 0h19a9 9 0 0 1 9 9v21m0 82v21a9 9 0 0 1-9 9h-19m-143 0h-19a9 9 0 0 1-9-9v-21" stroke="#b72b22" strokeWidth="2.5" strokeLinecap="round"/>
    <path d="M112 100h199v46H112z" fill={`url(#${id}-scan-glow)`}/>
    <path d="M104 146h215" stroke="#bd3025" strokeWidth="2" strokeLinecap="round"/>
    <circle cx="104" cy="146" r="3.5" fill="#bd3025"/><circle cx="319" cy="146" r="3.5" fill="#bd3025"/>
  </svg>;
}

function Modal({ title, children, onClose, printFlyer }: { title: string; children: ReactNode; onClose: () => void; printFlyer?: boolean }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, []);
  return <dialog ref={ref} aria-label={title} data-print-flyer={printFlyer ? '' : undefined} onCancel={(e) => { e.preventDefault(); onClose(); }} className="m-auto max-h-[90dvh] w-[calc(100%-2rem)] max-w-2xl overflow-auto rounded-2xl border border-line bg-white p-0 text-ink shadow-2xl backdrop:bg-[#241712]/55">
    <div className={`flex items-center justify-between gap-4 border-b border-line px-5 py-3 ${printFlyer ? 'print:hidden' : ''}`}><h2 className="text-lg font-extrabold">{title}</h2><button className={iconButton} onClick={onClose} aria-label="閉じる" autoFocus><X size={20} /></button></div>
    <div className={`p-5 ${printFlyer ? 'print:p-0' : ''}`}>{children}</div>
  </dialog>;
}

function CameraScanner({ onClose, onFallback, onCapture }: { onClose: () => void; onFallback: () => void; onCapture: (file: File, points: Point[] | 'detect') => void }) {
  const video = useRef<HTMLVideoElement>(null);
  const preview = useRef<HTMLCanvasElement>(null);
  const alive = useRef(false);
  const capturing = useRef(false);
  const restartTracking = useRef(false);
  const [ready, setReady] = useState(false);
  const [failure, setFailure] = useState('');
  const [status, setStatus] = useState('カメラを起動しています…');
  const [corners, setCorners] = useState<Point[] | null>(null);
  const [steady, setSteady] = useState(false);
  const [saving, setSaving] = useState(false);
  const onCaptureRef = useRef(onCapture);
  onCaptureRef.current = onCapture;

  async function take(region: Point[] | 'detect', snapshot?: HTMLCanvasElement) {
    if (capturing.current || !video.current) return;
    capturing.current = true;
    setSaving(true); setFailure('');
    try {
      const file = await captureFrame(snapshot ?? video.current);
      if (alive.current) onCaptureRef.current(file, region);
    } catch {
      if (alive.current) { restartTracking.current = true; setFailure('撮影できませんでした。もう一度お試しください。'); setSaving(false); }
    } finally { capturing.current = false; }
  }

  useEffect(() => {
    let disposed = false, stream: MediaStream | undefined, timer: number | undefined;
    let track = createScanTracker(), lastFrameTime = -1;
    let best: { points: Point[]; detail: number } | null = null;
    const snapshot = document.createElement('canvas');
    const target = video.current;
    alive.current = true;
    async function start() {
      try {
        if (!target || !navigator.mediaDevices?.getUserMedia) throw new Error();
        const feed = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1440 } } });
        if (disposed) { feed.getTracks().forEach((track) => track.stop()); return; }
        stream = feed;
        target.srcObject = stream;
        await target.play();
        if (disposed) return;
        setReady(true);
        setStatus('斜めからでも、書類の四隅が画面に入るようにかざしてください。');
        timer = window.setInterval(() => {
          if (capturing.current || target.readyState < 2 || !preview.current || target.currentTime === lastFrameTime) return;
          lastFrameTime = target.currentTime;
          if (restartTracking.current) { track = createScanTracker(); best = null; restartTracking.current = false; }
          try {
            const detected = detectDocument(target, preview.current);
            const state = track(detected && validCrop(detected) ? detected : null, performance.now());
            setCorners(state.overlay); setSteady(state.steady);
            setStatus(state.steady ? '四隅を確認しました。そのままお待ちください…' :
              state.overlay ? '書類の枠を追跡しています…' : '斜めからでも、書類の四隅が画面に入るようにかざしてください。');
            if (state.reset) best = null;
            if (state.corners && state.steady) {
              const detail = frameDetail(preview.current, state.corners);
              if (!best || detail >= best.detail) {
                snapshotFrame(target, snapshot);
                best = { points: state.corners, detail };
              }
              if (state.capture) void take(best.points, snapshot);
            }
          } catch {
            best = null;
            track = createScanTracker();
          }
        }, 130);
      } catch {
        stream?.getTracks().forEach((track) => track.stop());
        if (!disposed) { setStatus(''); setFailure('カメラを開けませんでした。ブラウザでカメラを許可するか、端末のカメラをお使いください。'); }
      }
    }
    void start();
    return () => {
      disposed = true; alive.current = false;
      window.clearInterval(timer);
      stream?.getTracks().forEach((track) => track.stop());
      if (target) target.srcObject = null;
      snapshot.width = 0;
    };
  }, []);

  return <Modal title="書類を自動撮影" onClose={onClose}>
    <div className="grid min-h-40 place-items-center overflow-hidden rounded-xl bg-ink">
      <div className="relative">
        <video ref={video} playsInline muted autoPlay aria-label="カメラのプレビュー" className="block h-auto max-h-[52dvh] max-w-full bg-ink" />
        {ready && !corners && <div aria-hidden="true" className="pointer-events-none absolute inset-[10%] rounded-xl border-2 border-dashed border-white" />}
        {corners && <svg aria-hidden="true" viewBox="0 0 100 100" preserveAspectRatio="none" className="pointer-events-none absolute inset-0 h-full w-full">
          <polygon points={corners.map((p) => `${p.x * 100},${p.y * 100}`).join(' ')} fill={steady ? '#57ed9829' : '#f4c86920'} stroke={steady ? '#76f6ae' : '#ffd575'} strokeWidth="2" vectorEffect="non-scaling-stroke" />
        </svg>}
      </div>
    </div>
    <canvas hidden ref={preview} />
    <p role="status" className="mt-3 text-sm font-semibold text-ink">{saving ? '撮影した画像を取り込み中…' : status}</p>
    {failure && <p role="alert" className="mt-2 text-sm leading-relaxed text-brand">{failure}</p>}
    <div className="mt-4 flex flex-wrap justify-end gap-2">
      <button className={outline} disabled={saving} onClick={onFallback}>{ready ? '端末のカメラで撮る' : '端末のカメラを開く'}</button>
      <button className={solid} disabled={!ready || saving} onClick={() => void take('detect')}><Camera size={17} /> 手動で撮影</button>
    </div>
  </Modal>;
}

function Editor({ page, reviewing, busy, error, onClose, onRetake, onRotate, onCrop, onFinish, onOcr }: {
  page: Page; reviewing: boolean; busy: boolean; error: string; onClose: () => void; onRetake: () => void; onRotate: () => void;
  onCrop: (points?: Point[]) => Promise<boolean>; onFinish: (value: Finish) => void; onOcr: (result: OcrResult) => void;
}) {
  const [cropping, setCropping] = useState(reviewing);
  const [showOcr, setShowOcr] = useState(false);
  const [points, setPoints] = useState(page.crop ?? page.suggestedCrop ?? fullCrop);
  const ocrButton = useRef<HTMLButtonElement>(null);
  const names = ['左上', '右上', '右下', '左下'];
  const image = useRef<HTMLImageElement>(null);
  const dragRef = useRef<{ id: number; control: CropControl; x: number; y: number; origin: Point[] } | null>(null);
  const directions: Record<string, Point> = { ArrowUp: { x: 0, y: -1 }, ArrowDown: { x: 0, y: 1 }, ArrowLeft: { x: -1, y: 0 }, ArrowRight: { x: 1, y: 0 } };
  const drag = (control: CropControl) => ({
    onPointerDown: (event: PointerEvent<SVGLineElement | HTMLButtonElement>) => {
      if (busy || event.button !== 0 || dragRef.current) return;
      event.currentTarget.setPointerCapture(event.pointerId);
      dragRef.current = { id: event.pointerId, control, x: event.clientX, y: event.clientY, origin: points };
    },
    onPointerMove: (event: PointerEvent<SVGLineElement | HTMLButtonElement>) => {
      const current = dragRef.current, box = image.current?.getBoundingClientRect();
      if (!current || current.id !== event.pointerId || !box?.width || !box.height) return;
      setPoints(moveCrop(current.origin, current.control, (event.clientX - current.x) / box.width, (event.clientY - current.y) / box.height));
    },
    onLostPointerCapture: (event: PointerEvent<SVGLineElement | HTMLButtonElement>) => {
      if (dragRef.current?.id === event.pointerId) dragRef.current = null;
    },
  });
  function nudge(event: KeyboardEvent<HTMLButtonElement>, control: CropControl) {
    const direction = directions[event.key], box = image.current?.getBoundingClientRect();
    if (!direction || !box?.width || !box.height) return;
    event.preventDefault();
    const step = event.shiftKey ? 10 : 1;
    setPoints((current) => moveCrop(current, control, direction.x * step / box.width, direction.y * step / box.height));
  }
  if (showOcr) return <Modal title="文字認識（OCR）" onClose={onClose}>
    <OcrPanel page={page} save={onOcr} solid={solid} outline={outline}
      onBack={() => { setShowOcr(false); requestAnimationFrame(() => ocrButton.current?.focus()); }} />
  </Modal>;
  return <Modal title={cropping ? '四隅を指定して補正' : 'ページを編集'} onClose={onClose}>
    {error && <p role="alert" className="mb-3 rounded-lg bg-blush p-3 text-sm text-brand">{error}</p>}
    <div className={`grid min-h-40 place-items-center rounded-xl bg-paper ${cropping ? 'p-6' : 'p-3'}`}>
      <div className="relative max-w-full">
        <img ref={image} draggable={false} src={cropping ? page.url : page.thumb} alt="編集プレビュー" className="block h-auto max-h-[52dvh] max-w-full rounded-sm" onError={(event) => { event.currentTarget.alt = 'プレビューを表示できませんでした'; }} />
        {cropping && <>
          <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="pointer-events-none absolute inset-0 h-full w-full" aria-hidden="true">
            <polygon points={points.map((p) => `${p.x * 100},${p.y * 100}`).join(' ')} fill="none" stroke="#fff" strokeWidth="3.5" vectorEffect="non-scaling-stroke"/>
            <polygon points={points.map((p) => `${p.x * 100},${p.y * 100}`).join(' ')} fill="none" stroke="#b72b22" strokeWidth="1.5" vectorEffect="non-scaling-stroke"/>
            {!busy && points.map((point, index) => {
              const next = points[(index + 1) % 4];
              return <line key={index} x1={point.x * 100} y1={point.y * 100} x2={next.x * 100} y2={next.y * 100} stroke="transparent" strokeWidth="24" vectorEffect="non-scaling-stroke"
                className={`touch-none [pointer-events:stroke] ${index % 2 ? 'cursor-ew-resize' : 'cursor-ns-resize'}`} {...drag({ edge: index })} />;
            })}
          </svg>
          {points.map((point, index) => {
            const next = points[(index + 1) % 4];
            return <button key={`edge-${index}`} type="button" disabled={busy} aria-label={`${['上', '右', '下', '左'][index]}の辺を移動`} aria-describedby="crop-instructions"
              className={`absolute grid size-11 -translate-x-1/2 -translate-y-1/2 touch-none place-items-center rounded-full ${index % 2 ? 'cursor-ew-resize' : 'cursor-ns-resize'}`}
              style={{ left: `${(point.x + next.x) * 50}%`, top: `${(point.y + next.y) * 50}%` }}
              {...drag({ edge: index })} onKeyDown={(event) => nudge(event, { edge: index })}>
              <span className={`rounded-full border border-white bg-brand shadow-[0_0_0_1px_#7f211a] ${index % 2 ? 'h-3 w-[4px]' : 'h-[4px] w-3'}`} />
            </button>;
          })}
          {points.map((point, index) => <button type="button" key={index} disabled={busy} aria-label={`${names[index]}の角を移動`} aria-describedby="crop-instructions"
            className="absolute z-10 grid size-11 -translate-x-1/2 -translate-y-1/2 touch-none cursor-grab place-items-center rounded-full active:cursor-grabbing"
            style={{ left: `${point.x * 100}%`, top: `${point.y * 100}%` }}
            {...drag({ corner: index })}
            onKeyDown={(event) => nudge(event, { corner: index })}><span className="size-2.5 rounded-full border border-white bg-brand shadow-[0_0_0_1px_#7f211a]" /></button>)}
        </>}
      </div>
    </div>
    {cropping ? <>
      {reviewing && <p className="mt-4 text-sm font-semibold text-ink">{page.suggestedCrop ? '検出した枠を確認してから補正を適用してください。' : '原稿の四隅に枠を合わせてから補正を適用してください。'}</p>}
      <p id="crop-instructions" className="mt-3 text-sm leading-relaxed text-muted">赤い丸で四隅を個別に調整できます。上・下の線は上下へ、左・右の線は左右へドラッグすると、辺全体が動きます。矢印キーで微調整、Shift＋矢印キーで大きく移動できます。</p>
      {!validCrop(points) && <p className="mt-2 text-sm text-brand">四隅が交差しないように調整してください。</p>}
      <div className="mt-4 flex flex-wrap justify-end gap-2">
        <button className={outline} disabled={busy} onClick={() => setCropping(false)}><ArrowLeft size={16} />戻る</button>
        <button className={outline} disabled={busy} onClick={() => setPoints(fullCrop)}>枠をリセット</button>
        <button className={solid} disabled={busy || !validCrop(points)} onClick={async () => { if (await onCrop(points === fullCrop ? undefined : points)) setCropping(false); }}>補正を適用</button>
      </div>
    </> : <>
      <div className="mt-4 flex flex-wrap gap-2">
        <button className={outline} disabled={busy} onClick={onRotate}><RotateCw size={17} /> 90°回転</button>
        <button className={outline} disabled={busy} onClick={() => { setPoints(page.crop ?? page.suggestedCrop ?? fullCrop); setCropping(true); }}><Crop size={17} /> 切り抜き・台形補正</button>
        <button className={outline} disabled={busy} onClick={onRetake}><Camera size={17} /> 撮り直し</button>
      </div>
      <fieldset className="mt-5"><legend className="mb-2 text-sm font-bold">仕上がり</legend><div className="grid gap-2 sm:grid-cols-3">
        {finishes.map((item) => <button key={item.id} aria-pressed={page.finish === item.id} disabled={busy} onClick={() => onFinish(item.id)} className={`min-h-14 rounded-lg border px-3 py-2 text-left text-sm ${page.finish === item.id ? 'border-brand bg-blush text-brand' : 'border-line hover:bg-paper'}`}><span className="block font-bold">{item.title}</span><span className="text-muted">{item.description}</span></button>)}
      </div></fieldset>
      <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line bg-paper p-3">
        <div><p className="text-sm font-bold">文字認識（OCR）</p><p className="mt-1 text-sm text-muted">{page.ocr ? page.ocr.source === ocrSource(page) ? '読み取り結果を確認・修正できます。' : '画像が変更されています。読み取り結果を確認してください。' : '画像の文字をテキストに変換します。'}</p></div>
        <button ref={ocrButton} type="button" className={outline} disabled={busy} onClick={() => setShowOcr(true)}><ScanText size={18} /> {page.ocr ? '読み取り結果を開く' : '文字認識を開く'}</button>
      </div>
      <div className="mt-4 flex justify-end"><button className={solid} onClick={onClose}><Check size={17} /> 完了</button></div>
    </>}
  </Modal>;
}

function formatSize(number: number) {
  return number >= 1024 ** 2 ? `${(number / 1024 ** 2).toFixed(1)} MB` : `${Math.ceil(number / 1024)} KB`;
}

export default function App() {
  const [helpPage, setHelpPage] = useState<HelpPage | null>(null);
  const [pages, setPages] = useState<Page[]>([]);
  const [name, setName] = useState(initialName);
  const [high, setHigh] = useState(false);
  const [protection, setProtection] = useState<'yes' | 'no' | null>(null);
  const [password, setPassword] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [drag, setDrag] = useState(false);
  const [reordering, setReordering] = useState(false);
  const [editing, setEditing] = useState<string | null>(null);
  const [reviewPage, setReviewPage] = useState<string | null>(null);
  const [cameraMode, setCameraMode] = useState<'append' | 'replace' | null>(null);
  const [step, setStep] = useState('import');
  const camera = useRef<HTMLInputElement>(null);
  const retake = useRef<HTMLInputElement>(null);
  const photos = useRef<HTMLInputElement>(null);
  const pending = useRef(false);
  const urls = useRef(new Set<string>());
  const activePage = pages.find(({ id }) => id === editing);
  useEffect(() => {
    const inUse = urls.current;
    return () => { for (const url of inUse) URL.revokeObjectURL(url); inUse.clear(); };
  }, []);

  const invalidate = () => { setFile(null); setNotice(''); setError(''); };
  const release = (url: string) => { URL.revokeObjectURL(url); urls.current.delete(url); };
  const jump = (id: string) => {
    setStep(id);
    window.location.hash = id;
    document.getElementById(id)?.focus({ preventScroll: true });
  };

  async function addFiles(files: File[], region?: Point[] | 'detect') {
    if (!files.length || pending.current) return;
    if (pages.length >= maxPages) { setError(`最大${maxPages}ページまで追加できます。`); return; }
    pending.current = true; invalidate(); setBusy('画像を取り込み中…');
    const newPages: Page[] = [], skipped: string[] = [];
    const allowed = files.slice(0, maxPages - pages.length);
    try {
      for (const image of allowed) {
        if (!/^image\/(jpeg|png|webp)$/i.test(image.type) && !/\.(jpe?g|png|webp)$/i.test(image.name)) { skipped.push(image.name); continue; }
        if (image.size > 30 * 1024 ** 2) { skipped.push(image.name); continue; }
        try {
          const page = await importPage(image, region);
          urls.current.add(page.url); newPages.push(page);
        } catch { skipped.push(image.name); }
      }
      if (newPages.length) {
        setPages((current) => [...current, ...newPages]); setStep('pages'); setNotice(`${newPages.length}ページを追加しました。`);
        if (region) { setReordering(false); setEditing(newPages[0].id); setReviewPage(newPages[0].id); }
      }
      const messages = [...(skipped.length ? [`取り込めない画像が${skipped.length}件ありました。30 MB以下のJPEG・PNG・WebPをご利用ください。`] : []), ...(allowed.length < files.length ? [`最大${maxPages}ページまで追加できます。`] : [])];
      setError(messages.join(' '));
    } finally { pending.current = false; setBusy(''); }
  }

  function fromInput(e: ChangeEvent<HTMLInputElement>, detect = false) {
    const files = Array.from(e.target.files ?? []);
    e.target.value = '';
    void addFiles(files, detect ? 'detect' : undefined);
  }

  async function replacePhoto(photo?: File, region?: Point[] | 'detect') {
    if (!photo || !activePage || pending.current) return;
    pending.current = true; invalidate(); setBusy('撮り直した画像を読み込み中…');
    try {
      if (photo.size > 30 * 1024 ** 2) throw new Error('Large image');
      const replacement = await importPage(photo, region);
      urls.current.add(replacement.url); release(activePage.url);
      setPages((current) => current.map((p) => p.id === activePage.id ? { ...replacement, id: p.id, ocr: p.ocr } : p));
      setReviewPage(activePage.id);
    } catch {
      setError('画像を読み込めませんでした。30 MB以下のJPEG・PNG・WebPでお試しください。');
    } finally { pending.current = false; setBusy(''); }
  }

  async function updatePage(page: Page, finish: Finish, crop: Point[] | undefined, transform?: () => Promise<string>) {
    if (pending.current) return false;
    pending.current = true; invalidate(); setBusy('ページを更新中…');
    let url = page.url;
    try {
      if (transform) url = await transform();
      const thumb = await thumbnail(url, finish, crop);
      if (url !== page.url) { urls.current.add(url); release(page.url); }
      setPages((current) => current.map((p) => p.id === page.id ? { ...p, url, thumb, finish, crop, suggestedCrop: undefined } : p));
      return true;
    } catch {
      if (url !== page.url) URL.revokeObjectURL(url);
      setError('画像を補正できませんでした。別の画像でお試しください。');
      return false;
    } finally { pending.current = false; setBusy(''); }
  }

  function move(index: number, delta: number) {
    if (!reordering || pending.current || index + delta < 0 || index + delta >= pages.length) return;
    invalidate();
    setPages((current) => {
      const next = [...current];
      [next[index], next[index + delta]] = [next[index + delta], next[index]];
      return next;
    });
    setNotice(`ページを${index + delta + 1}番目に移動しました。`);
  }

  async function generate(e: FormEvent) {
    e.preventDefault();
    if (pending.current || !pages.length) return;
    if (!protection) { setError('パスワードの有無を選んでください。'); document.getElementById('password-yes')?.focus(); return; }
    if (protection === 'yes' && (!/^[!-~]{12,64}$/.test(password) || /^\d+$/.test(password))) {
      setError('パスワードは数字だけを避け、半角英数字・記号で12〜64文字にしてください。');
      document.getElementById('pdf-password')?.focus();
      return;
    }
    pending.current = true; invalidate(); setBusy('PDFを作成中…');
    try {
      const clean = name.trim().replace(/[\\/:*?"<>|\u0000-\u001f]/g, '-').replace(/\.pdf$/i, '').trim() || initialName;
      const pdf = await makePdf(pages, `${clean}.pdf`, high, protection === 'yes' ? password : undefined);
      setFile(pdf); setNotice('PDFができました。保存または共有できます。');
      requestAnimationFrame(() => document.getElementById('pdf-result')?.focus());
    } catch {
      setError('PDFを作成できませんでした。ページ数や画質を下げてお試しください。');
    } finally { pending.current = false; setBusy(''); }
  }

  function download() {
    if (!file) return;
    const url = URL.createObjectURL(file), link = document.createElement('a');
    link.href = url; link.download = file.name;
    document.body.append(link); link.click(); link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 30_000);
    setNotice('保存が開かない場合は、ブラウザのダウンロード欄を確認してください。');
  }

  async function share(destination: 'line' | 'other') {
    if (!file) return;
    const useLine = destination === 'line';
    try {
      if (navigator.share && navigator.canShare?.({ files: [file] })) {
        setNotice(useLine ? '端末の共有メニューでLINEを選んでください。' : '端末の共有メニューから共有先を選んでください。');
        await navigator.share({ files: [file] });
        setNotice('送信状況は共有先のアプリでご確認ください。');
        return;
      }
    } catch (e) {
      if (e instanceof Error && e.name === 'AbortError') {
        setNotice(useLine ? '' : '共有をキャンセルしました。');
        return;
      }
    }
    setNotice(useLine ? 'このブラウザでは共有メニューを開けません。' : 'このブラウザからはPDFを直接共有できません。「PDFを保存」してから、LINEやメールに添付してください。');
  }

  return <div id="top" className="min-h-screen lg:grid lg:grid-cols-[232px_minmax(0,1fr)]">
    <aside className="flex flex-wrap items-center justify-between gap-3 border-b border-line bg-white px-5 py-4 sm:px-7 lg:sticky lg:top-0 lg:h-screen lg:flex-col lg:items-stretch lg:justify-start lg:border-r lg:border-b-0 lg:px-5 lg:py-7">
      <Brand />
      <nav aria-label="ワークスペース" className="hidden lg:mt-10 lg:block">
        <p className="mb-3 px-2 text-sm font-bold text-muted">ワークスペース</p>
        <a href="#import" aria-current="page" onClick={() => setStep('import')} className="flex min-h-11 items-center gap-3 rounded-xl bg-blush px-3 text-sm font-bold text-brand"><ScanLine size={19} /> スキャンスタジオ</a>
      </nav>
      <div className="hidden lg:mt-auto lg:block">
        <div className="rounded-xl border border-line bg-paper p-3.5">
          <span className="flex items-center gap-2 text-sm font-bold"><ShieldCheck size={17} className="text-brand" /> 端末内で処理</span>
          <p className="mt-2 text-sm leading-relaxed text-muted">画像やPDFをサーバーにアップロードしません。</p>
        </div>
        <p className="mt-5 text-sm text-muted">© {date.getFullYear()} Ron AI Systems</p>
      </div>
      <span className="inline-flex items-center gap-1.5 rounded-full border border-line px-2.5 py-1.5 text-xs font-semibold text-muted lg:hidden"><ShieldCheck size={15} className="text-brand" /> 端末内処理</span>
    </aside>

    <main className="mx-auto w-full min-w-0 max-w-[1350px] px-4 pt-5 pb-8 sm:px-7 lg:px-9 lg:pt-7 xl:px-11">
      <header className="mb-5 flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <div className="flex items-center gap-2 text-sm text-muted"><span>ワークスペース</span><ChevronRight size={14} /><span className="font-bold text-ink">スキャンスタジオ</span></div>
        <div className="flex flex-wrap items-center gap-2">
          <span className="hidden items-center gap-2 rounded-full border border-line bg-white px-3 py-1.5 text-xs font-bold tracking-wide text-muted sm:inline-flex"><span className="size-1.5 rounded-full bg-brand" /> PRIVATE BY DESIGN</span>
          <button type="button" className={outline} aria-haspopup="dialog" onClick={() => setHelpPage('guide')}><CircleHelp size={17} /> ヘルプ</button>
        </div>
      </header>

      <section id="import" tabIndex={-1} aria-labelledby="scan-title" className="relative isolate overflow-hidden rounded-[22px] border border-[#eed9d1] bg-[#f9eae3] px-5 py-7 sm:px-8 lg:px-9 lg:py-8">
        <div className="relative z-10 max-w-[38rem] sm:max-w-[60%]">
          <p className="flex items-center gap-2 font-display text-sm font-extrabold tracking-[.14em] text-brand"><span className="h-px w-5 bg-brand" /> SCAN STUDIO</p>
          <h1 id="scan-title" className="mt-3 text-[clamp(1.65rem,3.5vw,2.65rem)] leading-[1.3] font-extrabold tracking-[-.04em]">スキャンして、<br />ひとつのPDFに。</h1>
          <p className="mt-3 text-sm leading-7 text-[#5e4e47]">書類や写真を撮影・取り込み。ページを整えて、<br className="hidden md:block" />PDFにまとめ、そのまま保存・共有できます。<br />OCRで画像内の文字も読み取れます。</p>
          <div className="mt-5 flex flex-wrap gap-2.5">
            <button className={solid} disabled={!!busy || pages.length >= maxPages} onClick={() => setCameraMode('append')}><Camera size={18} /> カメラで撮る</button>
            <button className={outline} disabled={!!busy} onClick={() => photos.current?.click()}><ImagePlus size={18} /> 写真から選ぶ</button>
          </div>
        </div>
        <div className="pointer-events-none absolute top-1/2 right-0 hidden w-[43%] -translate-y-1/2 sm:block xl:right-4"><ScanIllustration /></div>
        <input ref={camera} type="file" accept="image/*" capture="environment" onChange={(e) => fromInput(e, true)} hidden />
        <input ref={photos} type="file" accept="image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp" multiple onChange={(e) => fromInput(e)} hidden />
      </section>

      <nav aria-label="作業ステップ" className="my-5 rounded-xl border border-line bg-white px-1 py-1 sm:px-3">
        <ol className="grid grid-cols-3">{steps.map((item, i) => <li key={item.id} className="relative min-w-0">
          <a href={`#${item.id}`} onClick={() => setStep(item.id)} aria-current={step === item.id ? 'step' : undefined} className={`flex min-h-11 items-center justify-center gap-1.5 rounded-lg px-1 py-1 text-center text-sm font-bold sm:gap-2 ${step === item.id ? 'text-brand' : 'text-muted hover:bg-paper'}`}>
            <span className={`grid size-6 shrink-0 place-items-center rounded-full font-display text-xs font-extrabold ${step === item.id ? 'bg-brand text-white' : 'bg-paper'}`}>{i + 1}</span>{item.name}
          </a>{i < 2 && <ChevronRight size={15} className="pointer-events-none absolute top-1/2 -right-2 hidden -translate-y-1/2 text-muted sm:block" />}
        </li>)}</ol>
      </nav>

      <div className="sr-only" role="status">{busy || notice}</div>
      {error && !activePage && <p role="alert" className="mb-4 rounded-xl border border-[#eac2b8] bg-blush p-3 text-sm leading-relaxed text-brand">{error}</p>}
      {busy && <p className="mb-4 rounded-xl border border-line bg-white p-3 text-sm font-bold text-muted">{busy}</p>}

      <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_335px]">
        <section id="pages" tabIndex={-1} aria-labelledby="pages-title" className={`${card} min-w-0 p-4 sm:p-5`}>
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div><div className="flex flex-wrap items-center gap-2"><h2 id="pages-title" className="text-xl font-extrabold tracking-tight">ページ一覧</h2><span className="rounded-full bg-paper px-2.5 py-1 text-xs font-bold text-muted">{pages.length} ページ</span></div>
              <p className="mt-1.5 text-sm leading-relaxed text-muted">{reordering ? '上下の矢印でページを移動できます。' : '画像を選んで編集できます。順番を変えるときは「並べ替え」を選んでください。'}</p></div>
            {pages.length > 0 && <div className="flex flex-wrap gap-2">
              {pages.length > 1 && <button type="button" className={reordering ? solid : outline} onClick={() => setReordering((current) => !current)} disabled={!!busy} aria-pressed={reordering}>{reordering ? <Check size={17} /> : <ArrowDown size={17} />} {reordering ? '並べ替えを終了' : '並べ替え'}</button>}
              <button type="button" className={outline} onClick={() => photos.current?.click()} disabled={!!busy || reordering}><FilePlus2 size={17}/> 追加</button>
            </div>}
          </div>

          <div onDragOver={(e) => { e.preventDefault(); if (!busy && !reordering && e.dataTransfer.types.includes('Files')) setDrag(true); }} onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setDrag(false); }} onDrop={(e) => { e.preventDefault(); setDrag(false); if (!reordering) void addFiles(Array.from(e.dataTransfer.files)); }}
            className={`mt-5 rounded-xl ${pages.length ? '' : 'border border-dashed border-[#d9c7bd] px-4 py-8 text-center sm:py-9'} ${drag ? 'bg-blush ring-2 ring-brand' : pages.length ? '' : 'bg-[#fdfaf8]'}`}>
            {pages.length === 0 ? <>
              <span className="mx-auto grid size-[3.25rem] place-items-center rounded-xl bg-blush text-brand"><FileImage size={25} strokeWidth={1.65} /></span>
              <p className="mt-4 text-base font-extrabold">まだ画像がありません</p>
              <p className="mt-1.5 text-sm leading-relaxed text-muted">ここに画像をドロップ、またはファイルを選択</p>
              <button className={`${outline} mt-4`} disabled={!!busy} onClick={() => photos.current?.click()}><FolderOpen size={17} /> ファイルを選択</button>
              <p className="mt-3 text-sm text-muted">JPEG・PNG・WebP ／ 最大{maxPages}ページ</p>
            </> : <ol className="grid gap-3">
              {pages.map((page, index) => <li key={page.id} className="flex min-w-0 flex-wrap items-center gap-2 rounded-xl border border-line p-2.5 sm:flex-nowrap sm:gap-3">
                <button type="button" className="flex min-h-14 min-w-0 flex-1 items-center gap-3 rounded-lg text-left" disabled={!!busy} onClick={() => { setReordering(false); setError(''); setEditing(page.id); }} aria-label={`ページ${index + 1}を編集：${page.name}`}>
                  <span className="grid h-14 w-12 shrink-0 place-items-center overflow-hidden rounded-md bg-paper"><img src={page.thumb} alt="" draggable={false} className="h-full w-full object-contain" onError={(e) => { e.currentTarget.hidden = true; e.currentTarget.nextElementSibling?.removeAttribute('hidden'); }} /><span hidden className="text-sm text-muted">画像</span></span>
                  <span className="min-w-0"><span className="block truncate text-sm font-bold">{index + 1}. {page.name}</span><span className="text-sm text-muted">{finishes.find((f) => f.id === page.finish)?.title} ・ 編集</span></span>
                </button>
                <div className="ml-auto flex items-center">
                  {reordering ? <>
                    <button type="button" className={iconButton} aria-label={`ページ${index + 1}を上へ`} disabled={!!busy || index === 0} onClick={() => move(index, -1)}><ArrowUp size={17}/></button>
                    <button type="button" className={iconButton} aria-label={`ページ${index + 1}を下へ`} disabled={!!busy || index === pages.length - 1} onClick={() => move(index, 1)}><ArrowDown size={17}/></button>
                  </> : <button type="button" className={iconButton} aria-label={`ページ${index + 1}を削除`} disabled={!!busy} onClick={() => { invalidate(); release(page.url); setPages((current) => current.filter((p) => p.id !== page.id)); setNotice('ページを削除しました。'); }}><Trash2 size={17}/></button>}
                </div>
              </li>)}
            </ol>}
          </div>
          {pages.length > 0 && <button className={`${outline} mt-4`} onClick={() => jump('settings')}>PDF設定へ <ArrowRight size={17}/></button>}
        </section>

        <section id="settings" tabIndex={-1} aria-labelledby="settings-title" className={`${card} min-w-0 p-4 sm:p-5`}>
          <div className="flex items-center gap-3">
            <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-blush text-brand"><SlidersHorizontal size={19} /></span>
            <div><h2 id="settings-title" className="text-lg font-extrabold">PDF設定</h2><p className="mt-0.5 text-sm text-muted">保存・共有前の設定</p></div>
          </div>
          <form className="mt-5 space-y-4" onSubmit={(event) => { void generate(event); }}>
            <label className="block text-sm font-bold">ファイル名
              <span className="mt-1.5 flex items-center rounded-lg border border-line pr-3"><input value={name} onChange={(e) => { invalidate(); setName(e.target.value); }} maxLength={90} disabled={!!busy} className="min-h-11 min-w-0 flex-1 rounded-l-lg bg-transparent px-3 font-display text-sm font-semibold" /><span className="text-sm font-normal text-muted">.pdf</span></span>
            </label>
            <fieldset>
              <legend className="mb-1.5 text-sm font-bold">画質</legend>
              <div className="grid grid-cols-2 gap-2">
                {[false, true].map((value) => <label key={String(value)} className={`flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-lg border px-2 text-sm font-bold ${value === high ? 'border-[#d98c81] bg-blush text-brand' : 'border-line text-muted'}`}><input type="radio" name="quality" checked={value === high} disabled={!!busy} onChange={() => { invalidate(); setHigh(value); }} className="accent-brand" />{value ? '高画質' : '標準'}</label>)}
              </div>
            </fieldset>
            <fieldset>
              <legend className="mb-1.5 text-sm font-bold">パスワード保護 <span className="ml-1 text-xs text-brand">選択必須</span></legend>
              <div className="grid grid-cols-2 gap-2">
                {(['yes', 'no'] as const).map((value) => {
                  const Icon = value === 'yes' ? LockKeyhole : UnlockKeyhole;
                  return <label key={value} className={`relative flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-lg border px-1 text-sm font-bold has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-brand ${protection === value ? 'border-[#d98c81] bg-blush text-brand' : 'border-line text-muted'}`}><input id={`password-${value}`} type="radio" name="protection" checked={protection === value} disabled={!!busy} onChange={() => { invalidate(); setProtection(value); if (value === 'no') setPassword(''); }} className="sr-only" /><Icon size={16} />{value === 'yes' ? '保護あり' : '保護なし'}</label>;
                })}
              </div>
              {protection === 'yes' && <label className="mt-3 block text-sm font-bold" htmlFor="pdf-password">PDFを開くパスワード<input id="pdf-password" type="password" autoComplete="new-password" spellCheck={false} maxLength={64} value={password} disabled={!!busy} onChange={(e) => { invalidate(); setPassword(e.target.value); }} className={`${field} mt-1.5`} aria-describedby="password-note" /><span id="password-note" className="mt-1 block text-sm leading-relaxed font-normal text-muted">数字だけを避け、半角英数字・記号で12〜64文字。PDFとは別の手段で伝えてください。</span></label>}
              {protection === 'no' && <p className="mt-2 text-sm leading-relaxed text-muted">ファイルを受け取った人は誰でも開けます。</p>}
            </fieldset>
            <button className={`${solid} w-full`} disabled={!pages.length || !!busy} type="submit"><FileText size={17} /> PDFを作成</button>
            {!file && <p className="text-sm text-muted">PDFを作成すると、LINEでの共有や端末への保存ができます。</p>}
          </form>
          {file && <div id="pdf-result" tabIndex={-1} className="mt-4 rounded-xl border border-[#eed9d1] bg-blush p-3">
            <p className="flex items-center gap-2 text-sm font-bold text-brand"><Check size={17}/> PDFができました</p>
            <p className="mt-2 break-all text-sm font-bold">{file.name}</p>
            <p className="mt-1 flex items-center gap-1 text-sm text-muted"><Layers size={14} />{pages.length} ページ ・ {formatSize(file.size)}</p>
            <button className="mt-3 inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-[#147848] px-4 py-2.5 text-sm font-bold text-white hover:bg-[#10623b]" onClick={() => void share('line')} aria-describedby="line-share-instructions"><MessageCircle size={18} /> LINEで共有</button>
            <div className="mt-2 grid grid-cols-2 gap-2">
              <button className={`${outline} px-2!`} onClick={download}><ArrowDownToLine size={16} className="shrink-0" /> PDFを保存</button>
              <button className={`${outline} px-2!`} onClick={() => void share('other')}><Share2 size={16} className="shrink-0" /> その他の共有</button>
            </div>
            <p id="line-share-instructions" className="mt-3 text-sm leading-relaxed text-muted">端末の共有メニューでLINEを選びます。LINEが表示されない場合は、「PDFを保存」を押し、LINEのトークから保存したPDFをファイルとして添付してください。</p>
            {notice && <p className="mt-2 text-sm leading-relaxed font-semibold text-ink">{notice}</p>}
          </div>}
        </section>
      </div>
      <footer className="mt-6 flex flex-wrap items-center justify-between gap-2 border-t border-line pt-4 text-sm text-muted">
        <p>作業内容は自動保存されません。完成したPDFは端末に保存してください。</p><p className="lg:hidden">© {date.getFullYear()} Ron AI Systems</p>
        {import.meta.env.DEV && <a download="NotoSansJP-Variable-Regular.woff2" href="/support/fonts/NotoSansJP-Variable-Regular.woff2" className="inline-flex min-h-11 items-center gap-2 rounded-md font-bold text-brand underline underline-offset-4"><ArrowDownToLine size={16} /> 公開設定用フォントをダウンロード</a>}
      </footer>
    </main>

    {helpPage && <Modal title="ヘルプ" printFlyer={helpPage === 'flyer'} onClose={() => setHelpPage(null)}>
      <HelpContent page={helpPage} onSelect={setHelpPage} artwork={<ScanIllustration />} />
    </Modal>}
    <input ref={retake} type="file" accept="image/*" capture="environment" onChange={(e) => { const image = e.target.files?.[0]; e.target.value = ''; void replacePhoto(image, 'detect'); }} hidden />
    {cameraMode && <CameraScanner onClose={() => setCameraMode(null)}
      onFallback={() => { (cameraMode === 'replace' ? retake : camera).current?.click(); setCameraMode(null); }}
      onCapture={(image, region) => { setCameraMode(null); if (cameraMode === 'replace') void replacePhoto(image, region); else void addFiles([image], region); }} />}
    {!cameraMode && activePage && <Editor key={activePage.url} page={activePage} reviewing={reviewPage === activePage.id} busy={!!busy} error={error} onClose={() => { setError(''); setEditing(null); setReviewPage(null); }} onRetake={() => setCameraMode('replace')}
      onRotate={() => {
        const rotated = activePage.crop && [3, 0, 1, 2].map((i) => ({ x: 1 - activePage.crop![i].y, y: activePage.crop![i].x }));
        void updatePage(activePage, activePage.finish, rotated, () => rotateImage(activePage.url));
      }}
      onCrop={async (points) => {
        const saved = await updatePage(activePage, activePage.finish, points);
        if (saved) setReviewPage(null);
        return saved;
      }}
      onFinish={(finish) => { if (activePage.finish !== finish) void updatePage(activePage, finish, activePage.crop); }}
      onOcr={(ocr) => setPages((current) => current.map((page) => page.id === activePage.id ? { ...page, ocr } : page))} />}
  </div>;
}
