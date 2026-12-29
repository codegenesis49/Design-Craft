// Shows a finished PDF page by page: thumbnails, zoom, and moving between
// pages. What is seen here is the very file that is downloaded or printed.
import { memo, useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { ChevronDown, ChevronUp, Minus, PanelLeft, Plus } from 'lucide-react';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import workerUrl from 'pdfjs-dist/legacy/build/pdf.worker.min.mjs?url';

export async function openPdf(bytes: Uint8Array): Promise<PDFDocumentProxy> {
  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
  pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;
  return pdfjs.getDocument({ data: bytes.slice(), isEvalSupported: false }).promise;
}
export async function paint(pdf: PDFDocumentProxy, n: number, canvas: HTMLCanvasElement, width: number) {
  const page = await pdf.getPage(n), scale = width / page.getViewport({ scale: 1 }).width, viewport = page.getViewport({ scale });
  // Drawn aside first, so a page never flashes white while settings change.
  const next = document.createElement('canvas');
  next.width = Math.round(viewport.width); next.height = Math.round(viewport.height);
  await page.render({ canvasContext: next.getContext('2d')!, viewport }).promise;
  canvas.width = next.width; canvas.height = next.height;
  canvas.getContext('2d')!.drawImage(next, 0, 0);
}
const Sheet = memo(function Sheet({ pdf, n, width, ratio, root }: { pdf: PDFDocumentProxy; n: number; width: number; ratio: number; root: React.RefObject<HTMLElement> }) {
  const canvas = useRef<HTMLCanvasElement>(null), [near, setNear] = useState(false);
  useEffect(() => {
    const seen = new IntersectionObserver((e) => setNear(e[e.length - 1].isIntersecting), { root: root.current, rootMargin: '900px 0px' });
    seen.observe(canvas.current!);
    return () => seen.disconnect();
  }, [root]);
  useEffect(() => {
    if (!near || !canvas.current) return;
    paint(pdf, n, canvas.current, Math.min(2400, width * Math.min(2.5, window.devicePixelRatio || 1))).catch(() => undefined);
  }, [pdf, n, width, near]);
  return <canvas ref={canvas} style={{ width, height: width * ratio }} role="img" aria-label={`Page ${n}`} />;
});

const ZOOMS = [0.5, 0.67, 0.8, 1, 1.25, 1.5, 2];
export function Viewer({ pdf, busy, target, tools, over, empty }: { pdf?: PDFDocumentProxy; busy: boolean; tools?: ReactNode; /** Drawn over each page. `scale` turns points into pixels. */ over?: (page: number, scale: number) => ReactNode; empty?: ReactNode; /** A page to show, such as the page of a question just picked. */ target?: { page: number; at: number } }) {
  const main = useRef<HTMLDivElement>(null), side = useRef<HTMLElement>(null);
  const [zoom, setZoom] = useState(0), [thumbs, setThumbs] = useState(() => window.innerWidth > 1300), [page, setPage] = useState(1), [room, setRoom] = useState(700), [size, setSize] = useState({ w: 595, h: 842 });
  const pages = pdf?.numPages ?? 0;
  useEffect(() => {
    const watch = new ResizeObserver(() => { if (main.current) setRoom(main.current.clientWidth); });
    watch.observe(main.current!);
    return () => watch.disconnect();
  }, []);
  useEffect(() => { pdf?.getPage(1).then((p) => { const v = p.getViewport({ scale: 1 }); setSize({ w: v.width, h: v.height }); }, () => undefined); }, [pdf]);
  // 100% is the size of real paper on a usual screen.
  const natural = size.w * (96 / 72), fit = Math.min(1.25, Math.max(0.2, (room - 40) / natural)), scale = zoom || Math.min(fit, 1);
  const go = useCallback((n: number, smooth = true) => { main.current?.querySelector(`[data-page="${n}"]`)?.scrollIntoView({ block: 'start', behavior: smooth ? 'smooth' : 'auto' }); }, []);
  useEffect(() => { if (target) go(target.page); }, [target, go]);
  const step = (d: number) => { const now = scale, next = d > 0 ? ZOOMS.find((z) => z > now + 0.01) : [...ZOOMS].reverse().find((z) => z < now - 0.01); if (next) setZoom(next); };
  const scrolled = () => {
    const box = main.current!; let best = 1;
    for (const el of box.querySelectorAll<HTMLElement>('[data-page]')) if (el.offsetTop - box.scrollTop < box.clientHeight / 2) best = +el.dataset.page!;
    setPage(best);
  };
  useEffect(() => { side.current?.querySelector('[aria-current]')?.scrollIntoView({ block: 'nearest' }); }, [page]);
  return (
    <section className="pp-view" aria-label="Preview" aria-busy={busy}>
      <div className="pp-tools">{tools}
        <button type="button" className="icon-btn" aria-pressed={thumbs} aria-label="Page thumbnails" title="Page thumbnails" onClick={() => setThumbs(!thumbs)}><PanelLeft size={18} /></button>
        <span className="pp-group">
          <button type="button" className="icon-btn" aria-label="Previous page" disabled={page <= 1} onClick={() => go(page - 1)}><ChevronUp size={18} /></button>
          <span aria-live="polite">Page {Math.min(page, pages || 1)} of {pages || '…'}</span>
          <button type="button" className="icon-btn" aria-label="Next page" disabled={page >= pages} onClick={() => go(page + 1)}><ChevronDown size={18} /></button>
        </span>
        <span className="pp-group">
          <button type="button" className="icon-btn" aria-label="Zoom out" disabled={scale <= ZOOMS[0]} onClick={() => step(-1)}><Minus size={18} /></button>
          <button type="button" className="hw-quiet" title="Fit to the space" onClick={() => setZoom(0)}>{Math.round(scale * 100)}%</button>
          <button type="button" className="icon-btn" aria-label="Zoom in" disabled={scale >= 2} onClick={() => step(1)}><Plus size={18} /></button>
        </span>
        <span className="pp-state" role="status">{busy ? 'Updating…' : ''}</span>
      </div>
      <div className="pp-body">
        {thumbs && <nav ref={side} className="pp-thumbs" aria-label="Pages">
          {pdf && Array.from({ length: pages }, (_, i) => (
            <button key={i} type="button" aria-label={`Go to page ${i + 1}`} aria-current={page === i + 1 || undefined} onClick={() => go(i + 1)}><Sheet pdf={pdf} n={i + 1} width={size.w > size.h ? 128 : 96} ratio={size.h / size.w} root={side} /><span>{i + 1}</span></button>
          ))}
        </nav>}
        <div ref={main} className="pp-pages" onScroll={scrolled} tabIndex={0} aria-label="Pages of the document">
          {pdf ? Array.from({ length: pages }, (_, i) => <div key={i} data-page={i + 1}><Sheet pdf={pdf} n={i + 1} width={Math.round(natural * scale)} ratio={size.h / size.w} root={main} />{over?.(i + 1, (Math.round(natural * scale)) / size.w)}</div>) : empty ?? <p role="status">Preparing the pages…</p>}
        </div>
      </div>
    </section>
  );
}

/** Prints the finished pages themselves, so the browser adds no address or date of its own. */
export async function printPdf(bytes: Uint8Array, say: (t: string) => void) {
  const pdf = await openPdf(bytes), first = (await pdf.getPage(1)).getViewport({ scale: 1 }), wide = first.width > first.height;
  const host = document.createElement('div'), css = document.createElement('style'), urls: string[] = [];
  host.className = 'pp-print';
  css.textContent = `@page { size: A4 ${wide ? 'landscape' : 'portrait'}; margin: 0 }`;
  const tidy = () => { host.remove(); css.remove(); urls.forEach((u) => URL.revokeObjectURL(u)); void pdf.loadingTask.destroy(); };
  try {
    const canvas = document.createElement('canvas');
    for (let n = 1; n <= pdf.numPages; n++) {
      say(`Preparing page ${n} of ${pdf.numPages}`);
      await paint(pdf, n, canvas, (first.width / 72) * 240); // 240 dots an inch
      const blob = await new Promise<Blob | null>((ok) => canvas.toBlob(ok, 'image/png'));
      if (!blob) throw new Error('This page could not be prepared for printing. Download the PDF and print that.');
      const img = new Image();
      urls.push(img.src = URL.createObjectURL(blob)); img.alt = `Page ${n}`;
      host.append(img); await img.decode();
    }
    document.head.append(css); document.body.append(host);
    window.addEventListener('afterprint', () => window.setTimeout(tidy, 500), { once: true });
    window.print();
  } catch (e) { tidy(); throw e; }
}
