// Downloading a lesson as PowerPoint: gathers the pictures, adds a page of
// instructions after each activity, and says what PowerPoint cannot do.
import qrcode from 'qrcode-generator';
import { createRoot } from 'react-dom/client';
import { flushSync } from 'react-dom';
import type { SupabaseClient } from '@supabase/supabase-js';
import { fileUrl } from '../api';
import { ART } from '../art';
import type { Block, Notes } from '../model';
import { activityOf, asksOn, toSlide } from '../studio/activities';
import { blank, imagesOf, para, type Canvas, type Design, type Obj } from './doc';
import { buildPptx, type Page, type Pictures } from './ooxml';

async function draw(src: string, w: number, h: number, type: 'image/png' | 'image/jpeg' = 'image/png') {
  const img = new Image();
  img.src = src;
  await img.decode();
  const c = document.createElement('canvas');
  c.width = w || img.naturalWidth; c.height = h || img.naturalHeight;
  const ctx = c.getContext('2d')!;
  if (type === 'image/jpeg') { ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height); }
  ctx.drawImage(img, 0, 0, c.width, c.height);
  const b = await new Promise<Blob | null>((done) => c.toBlob(done, type, 0.92));
  return { data: new Uint8Array(await b!.arrayBuffer()), ext: type === 'image/png' ? 'png' as const : 'jpeg' as const, w: c.width, h: c.height };
}
/** A site diagram as a picture, with the colours it has on the page. */
async function diagram(name: string) {
  const Art = ART[name];
  if (!Art) return undefined;
  const box = document.createElement('div');
  box.className = 'platform ls-art';
  box.style.cssText = 'position:fixed;left:-9999px;top:0;width:900px;background:#fff';
  document.body.append(box);
  const root = createRoot(box);
  try {
    flushSync(() => root.render(<Art />));
    const svg = box.querySelector('svg');
    if (!svg) return undefined;
    const keep = ['fill', 'stroke', 'stroke-width', 'stroke-dasharray', 'stroke-linecap', 'font-family', 'font-size', 'font-weight', 'text-anchor', 'dominant-baseline', 'opacity'];
    for (const el of [svg, ...svg.querySelectorAll('*')]) { const s = getComputedStyle(el); const css = keep.map((k) => `${k}:${s.getPropertyValue(k)}`).join(';'); (el as SVGElement).setAttribute('style', css); }
    const v = svg.viewBox.baseVal, w = 1400, h = Math.round((w * (v?.height || 9)) / (v?.width || 16));
    svg.setAttribute('width', String(w)); svg.setAttribute('height', String(h)); svg.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
    return await draw('data:image/svg+xml;charset=utf-8,' + encodeURIComponent(new XMLSerializer().serializeToString(svg)), w, h);
  } finally { root.unmount(); box.remove(); }
}
async function qr(text: string) {
  const q = qrcode(0, 'M');
  q.addData(text); q.make();
  const n = q.getModuleCount(), c = document.createElement('canvas'), z = 12;
  c.width = c.height = (n + 4) * z;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.width); ctx.fillStyle = '#000';
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (q.isDark(y, x)) ctx.fillRect((x + 2) * z, (y + 2) * z, z, z);
  const b = await new Promise<Blob | null>((done) => c.toBlob(done, 'image/png'));
  return { data: new Uint8Array(await b!.arrayBuffer()), ext: 'png' as const, w: c.width, h: c.height };
}

const NAMES: [keyof Notes, string][] = [['teacher', ''], ['ask', 'Questions to ask'], ['expect', 'Expected answers'], ['misconceptions', 'Common misconceptions'], ['vocab', 'Key vocabulary'], ['next', 'What next'], ['adapt', 'Support'], ['extend', 'Extension'], ['marking', 'Marking'], ['model', 'Model answer']];
export const notesText = (b: Block) => [...NAMES.flatMap(([k, name]) => (b.notes[k] ? [(name ? name + ':\n' : '') + b.notes[k]] : [])), ...(b.notes.asks ? asksOn(b).filter((a) => a.q).map((a) => `Whiteboard: ${a.q}${a.a ? `\nAnswer: ${a.a}` : ''}`) : [])].join('\n\n');

/** The page after an activity: what pupils do, and how to get there. */
export function instructions(b: Block, titles: string[], link: string): Canvas {
  const text = (x: number, y: number, w: number, h: number, t: string, s: number, more: object = {}): Obj => ({ id: 'i', k: 'shape', x, y, w, h, p: [para(t, { s, c: '@text', ...more })] });
  const n = Math.min(titles.length, 9), size = n > 6 ? 16 : 20, step = Math.min(84, 480 / Math.max(1, n));
  return blank([
    text(48, 40, 1184, 70, `${activityOf(b.type)?.name ?? 'Activity'}: ${b.title}`.slice(0, 90), 30, { b: 1, f: '@head' }),
    ...titles.slice(0, n).map((t, i) => text(48, 130 + i * step, 860, step - 6, `${i + 1}.  ${(t.trim().split(/\n+/).pop() ?? '').slice(0, 220)}`, size)),
    ...(titles.length > n ? [text(48, 640, 860, 40, `and ${titles.length - n} more on ITCraft Lab`, 16)] : []),
    { id: 'q', k: 'image', src: 'qr:' + link, x: 962, y: 150, w: 260, h: 260, a: link, alt: 'QR code to open the activity' },
    { id: 'l', k: 'shape', x: 942, y: 420, w: 300, h: 70, p: [{ al: 'c', r: [{ t: 'Open it on ITCraft Lab', s: 18, u: 1, c: '@accent', a: link }] }] },
  ]);
}

export async function savePptx({ client, title, design, list, titles }: { client: SupabaseClient | null; title: string; design: Design; list: Block[]; titles: (b: Block) => string[] }): Promise<string[]> {
  const notes = new Set<string>();
  const base = window.location.origin + window.location.pathname;
  const pages: Page[] = [];
  let number = 0;
  for (const b of list) {
    if (!b.settings.hidden) number += 1;
    pages.push({ canvas: toSlide(b), notes: notesText(b), hidden: b.settings.hidden, number });
    if (b.tasks.length) {
      const craft = b.tasks.length === 1 && b.tasks[0].kind === 'craft' ? b.tasks[0].route : '';
      pages.push({ canvas: instructions(b, titles(b), base + (craft ? '#' + craft.replace(/^#/, '') : '#/lesson')), notes: 'Pupils answer this on ITCraft Lab during the live lesson.', hidden: b.settings.hidden, number });
      notes.add('Interactive activities became instruction slides with a link and a QR code.');
    }
  }
  const pictures: Pictures = new Map();
  const missing = new Set<string>();
  const add = async (key: string, go: () => Promise<Parameters<Pictures['set']>[1] | undefined>) => { if (pictures.has(key)) return; const p = await go().catch(() => undefined); if (p) pictures.set(key, p); else missing.add(key); };
  for (const { canvas } of pages) {
    for (const src of imagesOf(canvas)) await add(src, async () => {
      if (src.startsWith('qr:')) return qr(src.slice(3));
      const res = await fetch(await fileUrl(client, src));
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      try {
        if (/png|jpeg/.test(blob.type)) { const i = new Image(); i.src = url; await i.decode(); return { data: new Uint8Array(await blob.arrayBuffer()), ext: blob.type === 'image/png' ? 'png' : 'jpeg', w: i.naturalWidth, h: i.naturalHeight }; }
        // PowerPoint before 2021 cannot open WebP. Whole-slide pictures have nothing see-through.
        return await draw(url, 0, 0, src === canvas.bg.img ? 'image/jpeg' : 'image/png');
      } finally { URL.revokeObjectURL(url); }
    });
    for (const o of canvas.o) {
      if (o.k === 'art') { await add('art:' + o.art, () => diagram(o.art)); notes.add('Diagrams became pictures.'); }
      if (o.k === 'math') notes.add('Maths is plain text in the file.');
    }
  }
  if (design.logo) await add(design.logo, async () => draw(await fileUrl(client, design.logo!), 0, 0)); 
  if (missing.size) notes.add(`${missing.size} ${missing.size === 1 ? 'picture' : 'pictures'} could not be added.`);
  const data = buildPptx({ title, design, pages, pictures });
  const url = URL.createObjectURL(new Blob([data as BlobPart], { type: 'application/vnd.openxmlformats-officedocument.presentationml.presentation' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = (title.replace(/[\\/:*?"<>|]+/g, ' ').trim() || 'Lesson') + '.pptx';
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
  return [...notes];
}
