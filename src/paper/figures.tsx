// Diagrams for printing. A drawing from the diagram library, or one of the
// drawings built into ExamPrep, becomes a sharp picture (about 300 dots per
// inch) that both Word and PDF can hold.
import { createRoot } from 'react-dom/client';
import { flushSync } from 'react-dom';
import type { SupabaseClient } from '@supabase/supabase-js';
import { BUILT_IN, BuiltIn } from '../examprep/ui/Art';
import { CardArt } from '../examprep/ui/CardArt';
import type { CardVisual } from '../examprep/bank/flashcards';
import type { Diagram } from '../examprep/content/learning';
import { cleanSvg } from './svg';

export type Picture = { png: Uint8Array; w: number; h: number; alt: string; caption?: string };
/** A figure can hold several pictures, such as Figure A beside Figure B. */
export type Pictures = Map<string, Picture[]>;

type Drawn = { svg: string; alt: string; caption?: string };
const KEEP = ['fill', 'stroke', 'stroke-width', 'stroke-dasharray', 'stroke-linejoin', 'stroke-linecap', 'paint-order', 'font-size', 'font-weight', 'font-style', 'font-family', 'text-anchor', 'dominant-baseline', 'opacity', 'fill-opacity', 'letter-spacing', 'marker-end', 'marker-start'];
/** An svg written out with every colour fixed, so it looks the same outside the page. */
function fixed(svg: SVGSVGElement): string {
  const from = [svg, ...svg.querySelectorAll('*')], copy = svg.cloneNode(true) as SVGElement, to = [copy, ...copy.querySelectorAll('*')];
  from.forEach((el, i) => {
    const cs = getComputedStyle(el);
    to[i].removeAttribute('class');
    // Addresses inside the drawing are written without the page's own address.
    to[i].setAttribute('style', KEEP.map((k) => [k, cs.getPropertyValue(k).replace(/url\("[^"#]*#([^"]+)"\)/g, 'url(#$1)')]).filter(([, v]) => v && v !== 'normal' && v !== 'none' || false).concat(cs.fill === 'none' ? [['fill', 'none']] : [], cs.stroke === 'none' ? [['stroke', 'none']] : []).map(([k, v]) => `${k}:${v}`).join(';'));
  });
  copy.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
  return new XMLSerializer().serializeToString(copy);
}
/** Every drawing one built-in figure holds: some show Figure A beside Figure B. */
function fromPage(name: string): Drawn[] {
  const host = document.createElement('div');
  // Paper is white whatever colour the site is set to.
  host.className = 'ep';
  host.style.cssText = 'position:fixed;left:-9999px;top:0;width:760px;color:#111;background:#fff;--ep-card:#fff;--ep-ink:#111;--ep-soft:#eee;--ep-line:#777;--ep-muted:#444;--ep-accent:#333;--ep-primary:#3b5bdb;--ep-point:#c2183a;font-family:Arial,"Liberation Sans",sans-serif';
  document.body.append(host);
  const root = createRoot(host);
  try {
    flushSync(() => root.render(name.startsWith('card:') ? <CardArt visual={name.slice(5) as CardVisual} /> : <BuiltIn name={name} />));
    const figures = [...host.querySelectorAll('figure')].filter((f) => !f.querySelector('figure'));
    return (figures.length ? figures : [host]).flatMap((f): Drawn[] => {
      const words = f.querySelector('figcaption')?.cloneNode(true) as HTMLElement | undefined;
      words?.querySelectorAll('button').forEach((b) => b.remove());
      const caption = words?.textContent?.trim() || undefined, img = f.querySelector('img');
      if (img?.src.startsWith('data:image/svg')) return [{ svg: decodeURIComponent(img.src.slice(img.src.indexOf(',') + 1)), alt: img.alt, caption }];
      return [...f.querySelectorAll('svg')].filter((s) => !s.closest('button')).map((s) => ({ svg: fixed(s), alt: s.getAttribute('aria-label') ?? caption ?? 'Diagram', caption }));
    });
  } finally { root.unmount(); host.remove(); }
}

export function sizeOf(svg: string): { w: number; h: number } {
  const box = /viewBox\s*=\s*["']\s*[-\d.]+[\s,]+[-\d.]+[\s,]+([\d.]+)[\s,]+([\d.]+)/.exec(svg);
  if (box) return { w: +box[1], h: +box[2] };
  const n = (k: string) => +(new RegExp(`<svg[^>]*\\s${k}\\s*=\\s*["']([\\d.]+)`).exec(svg)?.[1] ?? 0);
  return { w: n('width') || 600, h: n('height') || 400 };
}

const load = (src: string) => new Promise<HTMLImageElement>((ok, no) => {
  const img = new Image();
  img.onload = () => ok(img);
  img.onerror = () => no(new Error('A diagram could not be drawn.'));
  img.src = src;
});
async function draw(img: HTMLImageElement, w: number, h: number, mono: boolean): Promise<Uint8Array> {
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(w); canvas.height = Math.round(h);
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
  if (mono) {
    const d = ctx.getImageData(0, 0, canvas.width, canvas.height), p = d.data;
    for (let i = 0; i < p.length; i += 4) p[i] = p[i + 1] = p[i + 2] = Math.round(p[i] * 0.299 + p[i + 1] * 0.587 + p[i + 2] * 0.114);
    ctx.putImageData(d, 0, 0);
  }
  const blob = await new Promise<Blob | null>((ok) => canvas.toBlob(ok, 'image/png'));
  if (!blob) throw new Error('A diagram could not be drawn.');
  return new Uint8Array(await blob.arrayBuffer());
}
export async function svgPicture(svg: string, alt: string, mono = false, caption?: string): Promise<Picture> {
  const { w, h } = sizeOf(svg);
  // 180 mm at 300 dpi is about 2100 dots.
  const scale = Math.min(2100 / w, 2800 / h), sized = cleanSvg(svg, Math.round(w * scale), Math.round(h * scale));
  const img = await load('data:image/svg+xml;charset=utf-8,' + encodeURIComponent(sized));
  return { png: await draw(img, w * scale, h * scale, mono), w, h, alt, caption };
}
/** A picture a question links to, such as a photo in the site's own files. */
async function photo(src: string, alt: string, mono: boolean): Promise<Picture> {
  const img = await load(src);
  const s = Math.min(1, 2100 / img.naturalWidth);
  return { png: await draw(img, img.naturalWidth * s, img.naturalHeight * s, mono), w: img.naturalWidth, h: img.naturalHeight, alt };
}

/** Every picture a document asks for. `named` figures come from the library. */
export async function loadPictures(client: SupabaseClient | null, wanted: { key: string; svg?: string; src?: string; alt?: string; caption?: string }[], mono: boolean): Promise<Pictures> {
  const out: Pictures = new Map();
  const list = [...new Map(wanted.map((x) => [x.key, x])).values()];
  const names = list.filter((x) => !x.svg && !x.src && !BUILT_IN.has(x.key) && !x.key.startsWith('card:')).map((x) => x.key);
  const library = new Map<string, Diagram>();
  for (let i = 0; i < names.length && client; i += 12) {
    const { data, error } = await client.rpc('examprep_diagrams', { names: names.slice(i, i + 12) });
    if (error) throw new Error('The diagrams could not be loaded. Check your connection and try again.');
    for (const d of (data ?? []) as Diagram[]) library.set(d.name, d);
  }
  for (const x of list) {
    if (x.svg) out.set(x.key, [await svgPicture(x.svg, x.alt ?? 'Diagram', mono, x.caption)]);
    else if (x.src) out.set(x.key, [await photo(x.src, x.alt ?? 'Picture', mono)]);
    else if (library.has(x.key)) { const d = library.get(x.key)!; out.set(x.key, [await svgPicture(d.svg, d.alt, mono)]); }
    else { const list = fromPage(x.key); if (list.length) out.set(x.key, await Promise.all(list.map((b) => svgPicture(b.svg, b.alt, mono, b.caption)))); }
  }
  return out;
}
