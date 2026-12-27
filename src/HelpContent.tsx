import { ArrowDownToLine, ArrowUpRight, BookOpen, Camera, FileText, Globe, Image, Printer, ScanText, ShieldCheck, SlidersHorizontal } from 'lucide-react';
import type { ReactNode } from 'react';

export type HelpPage = 'guide' | 'contact' | 'flyer' | 'banner';
const home = 'https://ron-home-app.vercel.app/';
const helpPages = [
  { id: 'guide', label: '利用方法', icon: BookOpen },
  { id: 'contact', label: 'お問い合わせ', icon: Globe },
  { id: 'flyer', label: 'PRチラシ', icon: FileText },
  { id: 'banner', label: 'バナー', icon: Image },
] as const;
const guideSteps = [
  { title: '撮影・取り込み', description: '「カメラで撮る」で書類の四隅を画面に入れると、枠が安定したときに自動撮影します。「写真から選ぶ」から既存の画像も取り込めます。', icon: Camera },
  { title: 'ページを整える', description: 'ページ一覧の画像を選び、回転や切り抜きを調整します。切り抜き画面では四隅や枠線を直接ドラッグできます。順番を変えるときは「並べ替え」を選びます。', icon: SlidersHorizontal },
  { title: '文字を読み取る（任意）', description: 'ページ編集の「文字認識を開く」で、横書き、縦書きの文庫本、縦書きの新聞を選びます。必要に応じてOCR用の画像補正を試し、結果を修正してコピーまたはTXT保存できます。', icon: ScanText },
  { title: 'PDFを作成・共有', description: 'PDF設定でパスワード保護の有無を選び、PDFを作成します。LINEが端末の共有メニューに出ない場合は、「PDFを保存」してからLINEのトークでファイルとして添付します。', icon: FileText },
];

function Banner({ className = '' }: { className?: string }) {
  return <div className={`rounded-xl border border-line bg-white ${className}`}>
    <img src="/ron-ai-systems-banner.png" width="2400" height="743" alt="RON AI SYSTEMS — ロンAIシステムズ"
      className="h-auto w-full" onError={(event) => {
        event.currentTarget.hidden = true;
        event.currentTarget.nextElementSibling?.removeAttribute('hidden');
      }} />
    <span hidden className="px-4 py-3 text-center text-sm font-bold">ロンAIシステムズ（Ron AI Systems）</span>
  </div>;
}

function PromoFlyer({ artwork }: { artwork: ReactNode }) {
  const features = [
    { name: '撮る・整える', copy: '自動撮影、回転、切り抜き・台形補正。書類や写真を複数ページのPDFに。', icon: Camera },
    { name: '文字を取り出す', copy: '日本語の横書きと縦書きに対応。読み取り結果を編集し、コピー・TXT保存。', icon: ScanText },
    { name: '保存・共有する', copy: 'パスワード付きPDFにも対応。端末に保存して、LINEやメールで共有。', icon: ShieldCheck },
  ];
  return <article id="ron-scan-flyer" className="overflow-hidden rounded-2xl border border-line bg-white">
    <div className="relative isolate overflow-hidden bg-blush px-5 py-7 sm:px-8 sm:py-9 print:px-9 print:py-10">
      <div className="pointer-events-none absolute right-0 bottom-0 hidden w-[42%] sm:block print:block">{artwork}</div>
      <p className="flex items-center gap-2 font-display text-sm font-extrabold tracking-[.14em] text-brand">
        <span className="h-px w-4 bg-brand" /> SMART SCAN &amp; OCR
      </p>
      <h3 className="mt-2 font-display text-5xl leading-none font-extrabold tracking-tight sm:text-6xl">Ron Scan<span className="text-brand">.</span></h3>
      <p className="mt-4 text-xl leading-relaxed font-extrabold sm:text-2xl">スキャンからPDFまで、<br />スマホひとつで。</p>
      <p className="mt-3 max-w-[22rem] text-sm leading-relaxed text-muted">書類、写真、新聞や本のページを取り込んで、手元で読みやすく整えます。</p>
    </div>
    <div className="px-5 py-6 sm:px-8 print:px-9 print:py-8">
      <p className="font-display text-sm font-extrabold tracking-[.14em] text-brand">できること</p>
      <ul className="mt-4 grid gap-3 sm:grid-cols-3 print:grid-cols-3">
        {features.map(({ name, copy, icon: Icon }) => <li key={name} className="rounded-xl border border-line p-3 print:break-inside-avoid">
          <Icon size={21} className="text-brand" aria-hidden="true" />
          <h4 className="mt-2 text-sm font-extrabold">{name}</h4>
          <p className="mt-1 text-sm leading-relaxed text-muted">{copy}</p>
        </li>)}
      </ul>
      <div className="mt-5 flex items-start gap-2 rounded-xl bg-paper p-3 text-sm leading-relaxed text-muted">
        <ShieldCheck size={18} className="mt-0.5 shrink-0 text-brand" aria-hidden="true" />
        <span>画像やPDFの処理は端末内で行い、サーバーにはアップロードしません。</span>
      </div>
      <div className="mt-5 border-t border-line pt-4 print:break-inside-avoid">
        <Banner className="max-w-sm border-0" />
        <a href={home} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 max-w-full items-center gap-2 rounded-lg text-sm font-bold text-brand underline underline-offset-4 print:min-h-0">
          <span className="break-all">{home}</span><ArrowUpRight size={15} className="shrink-0" aria-hidden="true" />
        </a>
      </div>
    </div>
  </article>;
}

export function HelpContent({ page, onSelect, artwork }: { page: HelpPage; onSelect: (value: HelpPage) => void; artwork: ReactNode }) {
  const navButton = 'flex min-h-11 min-w-0 items-center justify-center gap-1.5 rounded-lg px-1.5 py-2 text-center text-sm font-bold sm:px-2.5';
  return <>
    <p className="mb-3 text-right font-display text-sm font-semibold text-muted print:hidden">Ron Scen Var1.00</p>
    <nav aria-label="ヘルプメニュー" className="mb-5 grid grid-cols-2 gap-1 rounded-xl border border-line bg-paper p-1 sm:grid-cols-4 print:hidden">
      {helpPages.map(({ id, label, icon: Icon }) => <button key={id} type="button" aria-pressed={page === id}
        className={`${navButton} ${page === id ? 'border border-line bg-white text-brand shadow-sm' : 'border border-transparent text-muted hover:bg-white'}`}
        onClick={() => onSelect(id)}><Icon size={17} className="hidden shrink-0 sm:block" aria-hidden="true" />{label}</button>)}
    </nav>
    {page === 'guide' && <section aria-labelledby="scan-guide-heading">
      <h3 id="scan-guide-heading" className="text-lg font-extrabold">Ron Scanの使い方</h3>
      <ol className="mt-4 grid gap-3">
        {guideSteps.map(({ title, description, icon: Icon }, index) => <li key={title} className="flex gap-3 rounded-xl border border-line p-3 sm:p-4">
          <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-blush text-brand"><Icon size={19} aria-hidden="true" /></span>
          <div className="min-w-0">
            <h4 className="text-sm font-extrabold"><span className="mr-1.5 font-display text-brand">{String(index + 1).padStart(2, '0')}</span>{title}</h4>
            <p className="mt-1 text-sm leading-relaxed text-muted">{description}</p>
          </div>
        </li>)}
      </ol>
      <p className="mt-4 text-sm leading-relaxed text-muted">作業内容は自動保存されません。必要なPDFやテキストは端末に保存してください。</p>
    </section>}
    {page === 'contact' && <section aria-labelledby="scan-contact-heading" className="rounded-xl border border-line bg-paper p-4 sm:p-5">
      <Banner />
      <h3 id="scan-contact-heading" className="mt-4 text-lg font-extrabold">ロンAIシステムズ</h3>
      <p className="mt-2 text-sm leading-relaxed text-muted">Ron Scanについてのお問い合わせは、ロンAIシステムズのサイトをご覧ください。</p>
      <a href={home} target="_blank" rel="noopener noreferrer"
        className="mt-4 inline-flex min-h-11 items-center gap-2 rounded-xl bg-brand px-4 py-2.5 text-sm font-bold text-white hover:bg-[#962118]">
        ロンAIシステムズのサイトへ <ArrowUpRight size={17} className="shrink-0" aria-hidden="true" /><span className="sr-only">（新しいタブ）</span>
      </a>
    </section>}
    {page === 'flyer' && <section aria-label="Ron ScanのPRチラシ">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2 print:hidden">
        <p className="text-sm leading-relaxed text-muted">印刷やPDF保存ができます。操作は端末によって異なります。</p>
        <button type="button" className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-line bg-white px-4 py-2.5 text-sm font-bold hover:bg-paper" onClick={() => window.print()}><Printer size={17} aria-hidden="true" /> 印刷・PDF保存</button>
      </div>
      <PromoFlyer artwork={artwork} />
    </section>}
    {page === 'banner' && <section aria-labelledby="scan-banner-heading">
      <h3 id="scan-banner-heading" className="text-lg font-extrabold">ロンAIシステムズのバナー</h3>
      <Banner className="mt-3" />
      <a href="/ron-ai-systems-banner.png" download="ron-ai-systems-banner.png"
        className="mt-4 inline-flex min-h-11 items-center gap-2 rounded-xl border border-line bg-white px-4 py-2.5 text-sm font-bold hover:bg-paper">
        <ArrowDownToLine size={17} aria-hidden="true" /> バナーを保存
      </a>
    </section>}
  </>;
}
