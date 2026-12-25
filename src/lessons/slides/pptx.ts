// Reads a PowerPoint file and draws each slide as a picture, in the teacher's
// own browser, so nothing is sent to a conversion service. Text, pictures,
// shapes, tables and SmartArt are drawn where PowerPoint put them. Anything
// that cannot be drawn is named in `missing` and marked on the slide, never
// left out silently.
import { strFromU8, unzipSync } from 'fflate';
import { cornerOf, exact, isRound, pointsOf } from '../canvas/geom';
import { SLIDE_WIDTH, toBlob, type Rendered, type Report } from './types';

const EMU_PT = 12700;
const MAX_SLIDES = 120;
type Files = Record<string, Uint8Array>;
type Run = { text: string; size: number; bold: boolean; italic: boolean; underline: boolean; color: string; font: string; mark?: string; link?: string };
type Para = { runs: Run[]; align: string; level: number; indent: number; hang: number; bullet: string; auto?: string; before: number; after: number; line: number };
export type Shape = {
  x: number; y: number; w: number; h: number; rot: number; flipH: boolean; flipV: boolean;
  geom: string; fill?: string; line?: { color: string; width: number; dash: boolean; head: boolean; tail: boolean };
  text?: { paras: Para[]; inset: [number, number, number, number]; anchor: string; wrap: boolean };
  image?: { path: string; crop: [number, number, number, number] };
  missing?: string;
  /** Its own id and those of the groups around it, for reveals and grouping. */
  ids: string[]; group?: string; name?: string; alt?: string; link?: string; rad?: number; role?: 'title' | 'footer'; fixed?: boolean; shrink?: number;
  grad?: Gradient; path?: { w: number; h: number; d: string };
  table?: { cols: number[]; rows: number[]; cells: (Shape & { row: number; col: number; cs: number; rs: number })[] };
};
export type Gradient = { angle: number; stops: [string, number][] };
/** What a click shows: a whole object, or some of its paragraphs. */
export type Reveal = { id: string; step: number; from?: number; to?: number };
export type SlideModel = { title: string; notes: string; background: { color: string; image?: string; grad?: Gradient }; shapes: Shape[]; reveals: Reveal[]; missing: string[]; hidden: boolean };
export type Deck = { width: number; height: number; slides: SlideModel[]; files: Files };

// ---------------------------------------------------------------- XML help
const kids = (e: Element | null | undefined, name?: string) => (e ? [...e.children].filter((c) => !name || c.localName === name) : []);
const kid = (e: Element | null | undefined, ...path: string[]): Element | undefined => {
  let at = e ?? undefined;
  for (const name of path) at = kids(at, name)[0];
  return at;
};
const all = (e: Element | null | undefined, name: string) => (e ? [...e.getElementsByTagNameNS('*', name)] : []);
const num = (e: Element | undefined, name: string, or = 0) => {
  const v = e?.getAttribute(name);
  return v === null || v === undefined || v === '' ? or : Number(v);
};
const relId = (e: Element | undefined, name = 'embed') => [...(e?.attributes ?? [])].find((a) => a.localName === name && a.prefix)?.value ?? '';

function part(files: Files, path: string): Element | undefined {
  const raw = files[path];
  if (!raw) return undefined;
  const doc = new DOMParser().parseFromString(strFromU8(raw), 'application/xml');
  return doc.getElementsByTagName('parsererror').length ? undefined : doc.documentElement;
}
function join(base: string, target: string) {
  if (target.startsWith('/')) return target.slice(1);
  const out = base.split('/').slice(0, -1);
  for (const p of target.split('/')) {
    if (p === '..') out.pop();
    else if (p !== '.') out.push(p);
  }
  return out.join('/');
}
type Rels = Map<string, { path: string; type: string }>;
function relsOf(files: Files, path: string): Rels {
  const cut = path.lastIndexOf('/');
  const root = part(files, `${path.slice(0, cut)}/_rels/${path.slice(cut + 1)}.rels`);
  return new Map(kids(root, 'Relationship').map((r) => [r.getAttribute('Id') ?? '', {
    path: r.getAttribute('TargetMode') === 'External' ? r.getAttribute('Target') ?? '' : join(path, r.getAttribute('Target') ?? ''),
    type: (r.getAttribute('Type') ?? '').split('/').pop() ?? '',
  }]));
}
const relOf = (rels: Rels, type: string) => [...rels.values()].find((r) => r.type === type)?.path ?? '';

// ----------------------------------------------------------------- colours
type Theme = { colors: Record<string, string>; map: Record<string, string>; major: string; minor: string };
const PRESET: Record<string, string> = { black: '000000', white: 'FFFFFF', red: 'FF0000', green: '008000', blue: '0000FF', yellow: 'FFFF00', gray: '808080', orange: 'FFA500' };
function toHsl(hex: string): [number, number, number] {
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  const max = Math.max(r, g, b), min = Math.min(r, g, b), l = (max + min) / 2, d = max - min;
  if (!d) return [0, 0, l];
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  const h = max === r ? (g - b) / d + (g < b ? 6 : 0) : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [h / 6, s, l];
}
function toHex(h: number, s: number, l: number) {
  const f = (n: number) => {
    const k = (n + h * 12) % 12;
    return Math.round(255 * (l - s * Math.min(l, 1 - l) * Math.max(-1, Math.min(k - 3, 9 - k, 1)))).toString(16).padStart(2, '0');
  };
  return f(0) + f(8) + f(4);
}
// Office mixes towards black or white in linear light, not in screen values.
const linear = (v: number) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
const screen = (v: number) => (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055);
const mix = (hex: string, to: 0 | 1, keep: number) =>
  [0, 2, 4].map((i) => Math.round(255 * screen(linear(parseInt(hex.slice(i, i + 2), 16) / 255) * keep + to * (1 - keep))).toString(16).padStart(2, '0')).join('');

/** The colour inside a fill, line or run. `ph` stands for the theme's own. */
export function colorOf(holder: Element | undefined, theme: Theme, ph = ''): string | undefined {
  const c = kids(holder).find((e) => ['srgbClr', 'schemeClr', 'sysClr', 'prstClr', 'scrgbClr'].includes(e.localName));
  if (!c) return undefined;
  const v = c.getAttribute('val') ?? '';
  let hex = c.localName === 'srgbClr' ? v
    : c.localName === 'sysClr' ? c.getAttribute('lastClr') ?? (v === 'window' ? 'FFFFFF' : '000000')
    : c.localName === 'schemeClr' ? (v === 'phClr' ? ph.replace('#', '').slice(0, 6) : theme.colors[theme.map[v] ?? v]) ?? '000000'
    : PRESET[v] ?? '000000';
  if (!/^[0-9a-f]{6}$/i.test(hex)) hex = '000000';
  let alpha = 1;
  for (const m of kids(c)) {
    const k = num(m, 'val') / 100000;
    const [h, s, l] = toHsl(hex);
    if (m.localName === 'lumMod') hex = toHex(h, s, Math.min(1, l * k));
    else if (m.localName === 'lumOff') hex = toHex(h, s, Math.max(0, Math.min(1, l + k)));
    else if (m.localName === 'satMod') hex = toHex(h, Math.min(1, s * k), l);
    else if (m.localName === 'shade') hex = mix(hex, 0, k);
    else if (m.localName === 'tint') hex = mix(hex, 1, k);
    else if (m.localName === 'alpha') alpha = k;
  }
  return '#' + hex.toLowerCase() + (alpha < 1 ? Math.round(alpha * 255).toString(16).padStart(2, '0') : '');
}
function fillOf(props: Element | undefined, theme: Theme, ph = ''): string | undefined | null {
  for (const f of kids(props)) {
    if (f.localName === 'noFill') return null;
    if (f.localName === 'solidFill') return colorOf(f, theme, ph);
    if (f.localName === 'gradFill') {
      // One flat colour, taken from the middle of the gradient.
      const stops = kids(kid(f, 'gsLst'), 'gs');
      return colorOf(stops[Math.floor(stops.length / 2)], theme, ph);
    }
    if (f.localName === 'pattFill') return colorOf(kid(f, 'fgClr'), theme, ph);
  }
  return undefined;
}

function gradOf(props: Element | undefined, theme: Theme): Gradient | undefined {
  const g = kid(props, 'gradFill');
  if (!g) return undefined;
  const stops = kids(kid(g, 'gsLst'), 'gs').map((x): [string, number] => [colorOf(x, theme) ?? '#000000', num(x, 'pos') / 100000]).sort((a, b) => a[1] - b[1]);
  return stops.length > 1 ? { angle: num(kid(g, 'lin'), 'ang') / 60000, stops } : undefined;
}
/** A drawn outline, if it is made of plain numbers. */
function pathOf(geom: Element | undefined): Shape['path'] {
  const paths = kids(kid(geom, 'pathLst'), 'path');
  const w = num(paths[0], 'w'), h = num(paths[0], 'h');
  if (!w || !h) return undefined;
  let d = '', at: [number, number] = [0, 0], fine = true;
  const n = (v: string | null) => { const x = Number(v); if (v === null || Number.isNaN(x)) fine = false; return x || 0; };
  for (const p of paths) {
    if (num(p, 'w') !== w || num(p, 'h') !== h) return undefined;
    for (const c of kids(p)) {
      const pts = kids(c, 'pt').map((q): [number, number] => [n(q.getAttribute('x')), n(q.getAttribute('y'))]);
      if (c.localName === 'moveTo') d += `M${pts[0]}`;
      else if (c.localName === 'lnTo') d += `L${pts[0]}`;
      else if (c.localName === 'cubicBezTo') d += `C${pts.join(' ')}`;
      else if (c.localName === 'quadBezTo') d += `Q${pts.join(' ')}`;
      else if (c.localName === 'close') d += 'Z';
      else if (c.localName === 'arcTo') {
        const rx = n(c.getAttribute('wR')), ry = n(c.getAttribute('hR')), a = (n(c.getAttribute('stAng')) / 60000) * (Math.PI / 180), sweep = (n(c.getAttribute('swAng')) / 60000) * (Math.PI / 180);
        const cx = at[0] - rx * Math.cos(a), cy = at[1] - ry * Math.sin(a);
        for (let i = 1; i <= 16; i++) { at = [Math.round(cx + rx * Math.cos(a + (sweep * i) / 16)), Math.round(cy + ry * Math.sin(a + (sweep * i) / 16))]; d += `L${at}`; }
      }
      if (pts.length) at = pts[pts.length - 1];
    }
  }
  return fine && d && d.length < 20000 ? { w, h, d } : undefined;
}

// -------------------------------------------------------------------- text
type Style = { size?: number; bold?: boolean; italic?: boolean; color?: string; font?: string; align?: string; bullet?: string; left?: number; indent?: number; before?: number; after?: number; line?: number };
function styleOf(p: Element | undefined, r: Element | undefined, theme: Theme): Style {
  const s: Style = {};
  if (p) {
    if (p.hasAttribute('algn')) s.align = p.getAttribute('algn')!;
    if (p.hasAttribute('marL')) s.left = num(p, 'marL');
    if (p.hasAttribute('indent')) s.indent = num(p, 'indent');
    if (kid(p, 'buNone')) s.bullet = '';
    if (kid(p, 'buChar')) s.bullet = kid(p, 'buChar')!.getAttribute('char') ?? '•';
    if (kid(p, 'buAutoNum')) s.bullet = '#' + (kid(p, 'buAutoNum')!.getAttribute('type') ?? '');
    const pts = kid(p, 'spcBef', 'spcPts'), after = kid(p, 'spcAft', 'spcPts'), line = kid(p, 'lnSpc', 'spcPct');
    if (kid(p, 'spcBef')) s.before = pts ? num(pts, 'val') / 100 : -num(kid(p, 'spcBef', 'spcPct'), 'val') / 100000;
    if (after) s.after = num(after, 'val') / 100;
    if (line) s.line = num(line, 'val', 100000) / 100000;
  }
  if (r) {
    if (r.hasAttribute('sz')) s.size = num(r, 'sz') / 100;
    if (r.hasAttribute('b')) s.bold = /^(1|true)$/.test(r.getAttribute('b')!);
    if (r.hasAttribute('i')) s.italic = /^(1|true)$/.test(r.getAttribute('i')!);
    const c = fillOf(r, theme);
    if (c) s.color = c;
    const f = kid(r, 'latin')?.getAttribute('typeface');
    if (f) s.font = f.startsWith('+mj') ? theme.major : f.startsWith('+mn') ? theme.minor : f;
  }
  return s;
}
const levelStyle = (list: Element | undefined, level: number, theme: Theme): Style => {
  const p = kid(list, `lvl${level + 1}pPr`);
  return styleOf(p, kid(p, 'defRPr'), theme);
};
/** Only web and email addresses are kept. Links that run something are not. */
function webLink(el: Element | undefined, rels?: Rels): string | undefined {
  const to = rels?.get(relId(el, 'id'))?.path;
  return to && /^(https?:|mailto:)/i.test(to) ? to : undefined;
}
const WINGDINGS: Record<string, string> = { '§': '▪', 'ü': '✓', 'Ø': '➢', 'q': '❑', 'v': '❖' };

function parasOf(body: Element, lists: (Element | undefined)[], theme: Theme, base: Style, scale: number, rels?: Rels): Para[] {
  const counts: number[] = [];
  return kids(body, 'p').map((p) => {
    const pPr = kid(p, 'pPr');
    const level = num(pPr, 'lvl');
    const s: Style = Object.assign({ size: 18, align: 'l' }, base, ...lists.map((l) => levelStyle(l, level, theme)), styleOf(pPr, undefined, theme));
    const run = (r: Element | undefined, text: string): Run => {
      const rPr = kid(r, 'rPr');
      const x = { ...s, ...styleOf(undefined, rPr, theme) };
      return { text, size: (x.size ?? 18) * scale, bold: !!x.bold, italic: !!x.italic, underline: /^(?!none)/.test(rPr?.getAttribute('u') ?? 'none'), color: x.color ?? '#000000', font: x.font ?? theme.minor,
        mark: colorOf(kid(rPr, 'highlight'), theme), link: webLink(kid(rPr, 'hlinkClick'), rels) };
    };
    const runs = kids(p).flatMap((r): Run[] => (r.localName === 'r' || r.localName === 'fld' ? [run(r, r.getAttribute('type') === 'slidenum' && rels ? '‹#›' : kid(r, 't')?.textContent ?? '')] : r.localName === 'br' ? [run(r, '\n')] : []));
    if (!runs.length) runs.push({ ...run(undefined, ''), ...(kid(p, 'endParaRPr')?.hasAttribute('sz') ? { size: (num(kid(p, 'endParaRPr'), 'sz') / 100) * scale } : {}) });
    let bullet = runs.some((r) => r.text.trim()) ? s.bullet ?? '' : '';
    counts.length = level + 1;
    const auto = bullet.startsWith('#') ? bullet : undefined;
    if (auto) {
      counts[level] = (counts[level] ?? 0) + 1;
      const n = counts[level];
      const letter = String.fromCharCode(96 + ((n - 1) % 26) + 1);
      bullet = (/alphaLc/.test(bullet) ? letter : /alphaUc/.test(bullet) ? letter.toUpperCase() : n) + (/ParenR/.test(bullet) ? ')' : '.');
    } else counts[level] = 0;
    bullet = WINGDINGS[bullet] ?? (/[\uF000-\uF0FF]/.test(bullet) ? '•' : bullet);
    return { runs, align: s.align ?? 'l', level, indent: s.left ?? 0, hang: s.indent ?? 0, bullet, auto, before: (s.before ?? 0) * scale, after: (s.after ?? 0) * scale, line: s.line ?? 1 };
  });
}

// ------------------------------------------------------------------ shapes
type Frame = { x: number; y: number; w: number; h: number; rot: number; flipH: boolean; flipV: boolean };
function frameOf(x: Element | undefined): Frame | undefined {
  const off = kid(x, 'off'), ext = kid(x, 'ext');
  if (!x || !off || !ext) return undefined;
  return { x: num(off, 'x'), y: num(off, 'y'), w: num(ext, 'cx'), h: num(ext, 'cy'), rot: num(x, 'rot') / 60000, flipH: x.getAttribute('flipH') === '1', flipV: x.getAttribute('flipV') === '1' };
}
type Group = (f: Frame) => Frame;
function groupOf(x: Element | undefined, outer: Group): Group {
  const f = frameOf(x), from = kid(x, 'chOff'), size = kid(x, 'chExt');
  if (!f || !from || !size) return outer;
  const sx = f.w / (num(size, 'cx') || 1), sy = f.h / (num(size, 'cy') || 1);
  return (c) => outer({ ...c, x: f.x + (c.x - num(from, 'x')) * sx, y: f.y + (c.y - num(from, 'y')) * sy, w: c.w * sx, h: c.h * sy });
}
type Holder = { type: string; idx: string; el: Element };
const holders = (root: Element | undefined): Holder[] =>
  all(root, 'sp').flatMap((el) => {
    const ph = all(kid(el, 'nvSpPr'), 'ph')[0];
    return ph ? [{ el, type: ph.getAttribute('type') ?? 'body', idx: ph.getAttribute('idx') ?? '' }] : [];
  });
const TITLES = ['title', 'ctrTitle'];
const same = (a: string, b: string) => a === b || (TITLES.includes(a) && TITLES.includes(b)) || (['body', 'subTitle', 'obj'].includes(a) && b === 'body');

type Place = { files: Files; rels: Rels; theme: Theme; layout: Holder[]; master: Holder[]; styles?: Element; missing: Set<string>; table: number; native: boolean; ids: string[]; fixed?: boolean };
function lineOf(ln: Element | undefined, theme: Theme, ref?: string): Shape['line'] {
  const fill = fillOf(ln, theme);
  if (fill === null) return undefined;
  const color = fill ?? ref;
  if (!color) return undefined;
  const end = (n: string) => !['none', undefined].includes(kid(ln, n)?.getAttribute('type') ?? undefined);
  return { color, width: num(ln, 'w', 9525), dash: !!kid(ln, 'prstDash') && kid(ln, 'prstDash')!.getAttribute('val') !== 'solid', head: end('headEnd'), tail: end('tailEnd') };
}

const cNv = (el: Element) => kid(kids(el).find((c) => /^nv/.test(c.localName)), 'cNvPr');
const idOf = (el: Element) => cNv(el)?.getAttribute('id') ?? '';
const tagsOf = (el: Element, at: Place) => ({
  ids: [...at.ids, idOf(el)], group: at.ids[0], name: cNv(el)?.getAttribute('name') ?? undefined, alt: cNv(el)?.getAttribute('descr') ?? undefined,
  link: webLink(kid(cNv(el), 'hlinkClick'), at.rels), fixed: at.fixed,
});
function shapesOf(tree: Element | undefined, at: Place, group: Group, skipHolders = false): Shape[] {
  return kids(tree).flatMap((el): Shape[] => {
    switch (el.localName) {
      case 'AlternateContent': return shapesOf(kid(el, 'Fallback') ?? kid(el, 'Choice'), at, group, skipHolders);
      case 'grpSp': return shapesOf(el, { ...at, ids: [...at.ids, idOf(el)], get table() { return at.table; }, set table(n) { at.table = n; } }, groupOf(kid(el, 'grpSpPr', 'xfrm'), group), skipHolders);
      case 'sp': case 'cxnSp': return shapeOf(el, at, group, skipHolders);
      case 'pic': return pictureOf(el, at, group);
      case 'graphicFrame': return frameContent(el, at, group);
      default: return [];
    }
  });
}
function shapeOf(el: Element, at: Place, group: Group, skipHolders: boolean): Shape[] {
  const { theme } = at;
  const ph = all(kids(el).find((c) => /^nv/.test(c.localName)), 'ph')[0];
  if (ph && skipHolders) return [];
  const type = ph?.getAttribute('type') ?? 'body';
  if (ph && ['dt', 'ftr', 'sldNum', 'hdr'].includes(type) && !all(el, 't').some((t) => t.textContent?.trim())) return [];
  const idx = ph?.getAttribute('idx') ?? '';
  const from = ph ? [at.layout.find((h) => (idx && h.idx === idx) || (!idx && same(type, h.type)))?.el, at.master.find((h) => same(type, h.type))?.el] : [];
  const chain = [el, ...from].filter((e): e is Element => !!e);
  const pr = kid(el, 'spPr');
  const f = chain.map((e) => frameOf(kid(e, 'spPr', 'xfrm'))).find(Boolean);
  if (!f) return [];
  const style = kid(el, 'style');
  const refFill = num(kid(style, 'fillRef'), 'idx') > 0 ? colorOf(kid(style, 'fillRef'), theme) : undefined;
  const refLine = num(kid(style, 'lnRef'), 'idx') > 0 ? colorOf(kid(style, 'lnRef'), theme) : undefined;
  const fills = chain.map((e) => fillOf(kid(e, 'spPr'), theme));
  const fill = fills.find((x) => x !== undefined);
  const adj = kid(pr, 'prstGeom', 'avLst', 'gd')?.getAttribute('fmla')?.match(/^val (-?\d+)/);
  const shape: Shape = {
    ...group(f), ...tagsOf(el, at), rad: adj ? Math.min(0.5, Math.max(0, Number(adj[1]) / 100000)) : undefined, grad: at.native ? chain.map((e) => gradOf(kid(e, 'spPr'), theme)).find(Boolean) : undefined,
    path: pathOf(kid(pr, 'custGeom')), role: ph && TITLES.includes(type) ? 'title' : ph && ['dt', 'ftr', 'sldNum'].includes(type) ? 'footer' : undefined, geom: kid(pr, 'prstGeom')?.getAttribute('prst') ?? (kid(pr, 'custGeom') ? 'custom' : 'rect'),
    fill: fill === null ? undefined : fill ?? refFill,
    line: lineOf(chain.map((e) => kid(e, 'spPr', 'ln')).find(Boolean), theme, refLine),
  };
  if (shape.geom === 'custom' && !shape.path && (shape.fill || shape.line)) at.missing.add('A freeform shape is drawn as a box');
  if (shape.geom !== 'custom' && !exact(shape.geom) && (shape.fill || shape.line)) at.missing.add('An unusual shape is drawn as the nearest simple one');
  const blip = kid(pr, 'blipFill', 'blip');
  if (blip) shape.image = { path: at.rels.get(relId(blip))?.path ?? '', crop: [0, 0, 0, 0] };
  const body = kid(el, 'txBody');
  if (body && all(body, 't').some((t) => t.textContent)) {
    const props = chain.map((e) => kid(e, 'txBody', 'bodyPr'));
    const attr = (n: string) => props.map((b) => b?.getAttribute(n)).find((v) => v !== null && v !== undefined);
    const inset = (n: string, or: number) => Number(attr(n) ?? or);
    const fit = kid(props[0], 'normAutofit');
    const styles = ph ? kid(at.styles, TITLES.includes(type) ? 'titleStyle' : ['body', 'subTitle', 'obj'].includes(type) ? 'bodyStyle' : 'otherStyle') : undefined;
    const lists = [styles, ...chain.map((e) => kid(e, 'txBody', 'lstStyle')).reverse()];
    const fontColor = colorOf(kid(style, 'fontRef'), theme);
    const base: Style = { color: fontColor ?? '#' + (theme.colors[theme.map.tx1 ?? 'dk1'] ?? '000000'), font: TITLES.includes(type) && ph ? theme.major : theme.minor };
    shape.text = {
      paras: parasOf(body, lists, theme, base, num(fit, 'fontScale', 100000) / 100000, at.native ? at.rels : undefined),
      inset: [inset('lIns', 91440), inset('tIns', 45720), inset('rIns', 91440), inset('bIns', 45720)], anchor: attr('anchor') ?? 't', wrap: attr('wrap') !== 'none',
    };
    if (attr('vert') && attr('vert') !== 'horz') at.missing.add('Sideways text is drawn across');
  }
  if (all(body, 'oMath').length) at.missing.add('An equation');
  return shape.fill || shape.line || shape.text || shape.image ? [shape] : [];
}
const DRAWN = /\.(png|jpe?g|gif|webp|bmp|svg)$/i;
function pictureOf(el: Element, at: Place, group: Group): Shape[] {
  const f = frameOf(kid(el, 'spPr', 'xfrm'));
  if (!f) return [];
  const blip = kid(el, 'blipFill', 'blip');
  const path = at.rels.get(relId(blip))?.path ?? '';
  const nv = kid(el, 'nvPicPr');
  const media = all(nv, 'videoFile').length ? 'A video' : all(nv, 'audioFile').length || all(nv, 'wavAudioFile').length ? 'A sound' : '';
  if (media) at.missing.add(media);
  const src = kid(el, 'blipFill', 'srcRect');
  const base = { ...group(f), ...tagsOf(el, at), geom: kid(el, 'spPr', 'prstGeom')?.getAttribute('prst') ?? 'rect', line: lineOf(kid(el, 'spPr', 'ln'), at.theme) };
  if (!DRAWN.test(path) || !at.files[path]) {
    at.missing.add('A picture in an old Windows format');
    return [{ ...base, missing: 'Picture' }];
  }
  return [{ ...base, image: { path, crop: [num(src, 'l'), num(src, 't'), num(src, 'r'), num(src, 'b')].map((x) => x / 100000) as [number, number, number, number] } }];
}
function frameContent(el: Element, at: Place, group: Group): Shape[] {
  const f = frameOf(kid(el, 'xfrm'));
  if (!f) return [];
  const data = kid(el, 'graphic', 'graphicData');
  const uri = data?.getAttribute('uri') ?? '';
  const table = kid(data, 'tbl');
  if (table) return tableOf(table, group(f), at, tagsOf(el, at));
  if (/diagram/.test(uri)) {
    // SmartArt keeps a drawn copy of itself.
    const drawing = [...at.rels.values()].filter((r) => r.type === 'diagramDrawing')[at.table++];
    const root = drawing && part(at.files, drawing.path);
    if (root) return shapesOf(kid(root, 'spTree'), { ...at, ids: [...at.ids, idOf(el)], rels: relsOf(at.files, drawing.path), layout: [], master: [], styles: undefined }, (c) => group({ ...c, x: c.x + f.x, y: c.y + f.y }));
  }
  const name = /chart/.test(uri) ? 'Chart' : /diagram/.test(uri) ? 'SmartArt' : 'Embedded object';
  at.missing.add(name === 'SmartArt' ? 'SmartArt' : name === 'Chart' ? 'A chart' : 'An embedded object');
  return [{ ...group(f), ...tagsOf(el, at), geom: 'rect', missing: name }];
}
function tableOf(table: Element, f: Frame, at: Place, tags: Pick<Shape, 'ids' | 'group' | 'name' | 'alt'>): Shape[] {
  const cols = kids(kid(table, 'tblGrid'), 'gridCol').map((c) => num(c, 'w'));
  const rows = kids(table, 'tr');
  const accent = '#' + (at.theme.colors.accent1 ?? '4472c4');
  const header = kid(table, 'tblPr')?.getAttribute('firstRow') === '1';
  const banded = kid(table, 'tblPr')?.getAttribute('bandRow') === '1';
  const scale = f.w / (cols.reduce((a, b) => a + b, 0) || 1);
  const out: NonNullable<Shape['table']>['cells'] = [];
  let y = f.y;
  rows.forEach((tr, r) => {
    let x = f.x;
    const h = num(tr, 'h');
    kids(tr, 'tc').forEach((tc, c) => {
      const w = (cols[c] ?? 0) * scale;
      const merged = tc.hasAttribute('hMerge') || tc.hasAttribute('vMerge');
      if (!merged) {
        const span = cols.slice(c, c + num(tc, 'gridSpan', 1)).reduce((a, b) => a + b, 0) * scale;
        const tall = rows.slice(r, r + num(tc, 'rowSpan', 1)).reduce((a, b) => a + num(b, 'h'), 0);
        const pr = kid(tc, 'tcPr');
        const own = fillOf(pr, at.theme);
        const head = header && r === 0;
        const body = kid(tc, 'txBody');
        const m = (n: string, or: number) => num(pr, n, or);
        out.push({
          ...tags, row: r, col: c, cs: num(tc, 'gridSpan', 1), rs: num(tc, 'rowSpan', 1),
          x, y, w: span, h: tall, rot: 0, flipH: false, flipV: false, geom: 'rect', fill: own === null ? undefined : own ?? (head ? accent : banded && r % 2 ? '#' + mix(accent.slice(1), 1, 0.2) : undefined),
          line: lineOf(kid(pr, 'lnB'), at.theme) ?? { color: '#' + mix(accent.slice(1), 1, 0.5), width: 9525, dash: false, head: false, tail: false },
          text: body && { paras: parasOf(body, [], at.theme, { color: head && own === undefined ? '#ffffff' : '#' + (at.theme.colors[at.theme.map.tx1 ?? 'dk1'] ?? '000000'), bold: head, font: at.theme.minor }, 1, at.native ? at.rels : undefined), inset: [m('marL', 91440), m('marT', 45720), m('marR', 91440), m('marB', 45720)], anchor: pr?.getAttribute('anchor') ?? 't', wrap: true },
        });
      }
      x += w;
    });
    y += h;
  });
  return at.native ? [{ ...f, ...tags, geom: 'rect', table: { cols: cols.map((c) => c * scale), rows: rows.map((r) => num(r, 'h')), cells: out } }] : out;
}

// -------------------------------------------------------------------- deck
function themeOf(files: Files, path: string, master: Element | undefined): Theme {
  const root = part(files, path);
  const colors: Record<string, string> = {};
  for (const c of kids(kid(root, 'themeElements', 'clrScheme'))) {
    const v = kids(c)[0];
    colors[c.localName] = (v?.getAttribute('lastClr') ?? v?.getAttribute('val') ?? '000000').toLowerCase();
  }
  const map = Object.fromEntries([...(kid(master, 'clrMap')?.attributes ?? [])].map((a) => [a.name, a.value]));
  const font = (n: string) => kid(root, 'themeElements', 'fontScheme', n, 'latin')?.getAttribute('typeface') || 'Calibri';
  return { colors, map, major: font('majorFont'), minor: font('minorFont') };
}
/** Which click shows what. Only appearing is kept; other movement is named. */
function revealsOf(timing: Element | undefined, missing: Set<string>): Reveal[] {
  const out: Reveal[] = [];
  const main = all(timing, 'cTn').find((c) => c.getAttribute('nodeType') === 'mainSeq');
  let step = 0;
  for (const click of kids(kid(main, 'childTnLst'), 'par')) {
    if (kids(kid(click, 'cTn', 'stCondLst'), 'cond').some((c) => c.getAttribute('delay') === 'indefinite')) step += 1;
    let shows = false;
    for (const fx of all(click, 'cTn').filter((c) => c.hasAttribute('presetClass'))) {
      const kind = fx.getAttribute('presetClass');
      if (kind !== 'entr') {
        missing.add(kind === 'exit' ? 'Something that disappears on a click stays on the slide' : 'A moving or changing effect is not played');
        continue;
      }
      const seen = new Set<string>();
      for (const t of all(fx, 'spTgt')) {
        const id = t.getAttribute('spid') ?? '', part = all(t, 'pRg')[0];
        const key = id + (part ? ':' + part.getAttribute('st') : '');
        if (!step || seen.has(key)) continue;
        seen.add(key);
        shows = true;
        out.push({ id, step, ...(part ? { from: num(part, 'st'), to: num(part, 'end') } : {}) });
      }
    }
    if (step && !shows) step -= 1;
  }
  return out;
}
/** native: tables stay tables, and clicks, links and gradients are kept, for editing. */
export function readPptx(data: Uint8Array, native = false): Deck {
  let files: Files;
  try {
    // Only what is drawn, with a limit, so a harmful file cannot fill memory.
    let total = 0;
    files = unzipSync(data, {
      filter: (f) => {
        const use = /^ppt\/.*\.(xml|rels|png|jpe?g|gif|webp|bmp|svg)$/i.test(f.name);
        if (use) total += f.originalSize;
        if (total > 400 * 1024 * 1024) throw new RangeError();
        return use;
      },
    });
  } catch (e) {
    throw new Error(e instanceof RangeError ? 'This PowerPoint is too large to open here. Save it as a PDF and upload that.' : 'This PowerPoint could not be read. If it has a password, remove it. If it is an old .ppt file, save it as .pptx.');
  }
  const main = part(files, 'ppt/presentation.xml');
  if (!main) throw new Error('This is not a PowerPoint (.pptx) file.');
  const rels = relsOf(files, 'ppt/presentation.xml');
  const size = kid(main, 'sldSz');
  const paths = kids(kid(main, 'sldIdLst'), 'sldId').map((s) => rels.get(relId(s, 'id'))?.path ?? '').filter((p) => files[p]);
  if (!paths.length) throw new Error('This PowerPoint has no slides.');
  if (paths.length > MAX_SLIDES) throw new Error(`This PowerPoint has ${paths.length} slides. Split it into parts of ${MAX_SLIDES} or fewer.`);
  const deck: Deck = { width: num(size, 'cx', 12192000), height: num(size, 'cy', 6858000), files, slides: [] };
  for (const path of paths) {
    const root = part(files, path);
    const own = relsOf(files, path);
    const layoutPath = relOf(own, 'slideLayout'), layout = part(files, layoutPath);
    const layoutRels = relsOf(files, layoutPath || 'ppt/x');
    const masterPath = relOf(layoutRels, 'slideMaster'), master = part(files, masterPath);
    const masterRels = relsOf(files, masterPath || 'ppt/x');
    const theme = themeOf(files, relOf(masterRels, 'theme'), master);
    const missing = new Set<string>();
    const place: Place = { files, rels: own, theme, layout: holders(layout), master: holders(master), styles: kid(master, 'txStyles'), missing, table: 0, native, ids: [] };
    const plain: Group = (f) => f;
    let background: SlideModel['background'] = { color: '#ffffff' };
    for (const [r, rr] of [[root, own], [layout, layoutRels], [master, masterRels]] as const) {
      const bg = kid(r, 'cSld', 'bg');
      if (!bg) continue;
      const blip = all(bg, 'blip')[0];
      background = { color: (fillOf(kid(bg, 'bgPr'), theme) || colorOf(kid(bg, 'bgRef'), theme)) ?? '#ffffff', image: blip ? rr.get(relId(blip))?.path : undefined, grad: native ? gradOf(kid(bg, 'bgPr'), theme) : undefined };
      break;
    }
    const showMaster = root?.getAttribute('showMasterSp') !== '0';
    const shapes = [
      ...(showMaster && layout?.getAttribute('showMasterSp') !== '0' ? shapesOf(kid(master, 'cSld', 'spTree'), { ...place, rels: masterRels, table: 0, fixed: true }, plain, true) : []),
      ...(showMaster ? shapesOf(kid(layout, 'cSld', 'spTree'), { ...place, rels: layoutRels, table: 0, fixed: true }, plain, true) : []),
      ...shapesOf(kid(root, 'cSld', 'spTree'), place, plain),
    ];
    if (kid(root, 'timing') && all(kid(root, 'timing'), 'anim').length + all(kid(root, 'timing'), 'animEffect').length + all(kid(root, 'timing'), 'set').length) { if (!native) missing.add('Animations (everything shows at once)'); }
    const reveals = native ? revealsOf(kid(root, 'timing'), missing) : [];
    if (native && all(root, 'transition').length) missing.add('The slide transition is not played');
    const words = (e: Element | undefined) => kids(kid(e, 'txBody'), 'p').map((p) => all(p, 't').map((t) => t.textContent).join('')).join('\n').trim();
    const title = holders(root).find((h) => TITLES.includes(h.type));
    const notes = part(files, relOf(own, 'notesSlide'));
    deck.slides.push({
      title: words(title?.el).replace(/\s+/g, ' ').slice(0, 120), notes: words(holders(notes).find((h) => h.type === 'body')?.el).slice(0, 4000),
      background, shapes, reveals, missing: [...missing], hidden: root?.getAttribute('show') === '0',
    });
  }
  return deck;
}

// ----------------------------------------------------------------- drawing
const FONTS: Record<string, string> = { calibri: 'Carlito', cambria: 'Caladea', arial: 'Liberation Sans', 'times new roman': 'Liberation Serif' };
const fontOf = (r: Run, k: number) =>
  `${r.italic ? 'italic ' : ''}${r.bold ? '700 ' : ''}${Math.max(1, r.size * EMU_PT * k)}px "${r.font.replace(/["\\]/g, '')}", "${FONTS[r.font.toLowerCase()] ?? 'Segoe UI'}", Lexend, sans-serif`;

type Line = { words: { text: string; run: Run; width: number }[]; width: number; height: number; para: Para; first: boolean };
function layoutText(ctx: CanvasRenderingContext2D, paras: Para[], width: number, k: number, wrap: boolean): Line[] {
  const lines: Line[] = [];
  for (const para of paras) {
    const room = width - para.indent * k;
    let line: Line = { words: [], width: 0, height: 0, para, first: true };
    const push = () => {
      line.height = Math.max(line.height, ...line.words.map((w) => w.run.size * EMU_PT * k * 1.2), line.words.length ? 0 : para.runs[0].size * EMU_PT * k * 1.2) * para.line;
      lines.push(line);
      line = { words: [], width: 0, height: 0, para, first: false };
    };
    for (const run of para.runs) {
      ctx.font = fontOf(run, k);
      for (const piece of run.text.split(/(\n|\v|\s+)/)) {
        if (!piece) continue;
        if (piece === '\n' || piece === '\v') {
          push();
          continue;
        }
        const w = ctx.measureText(piece).width;
        if (wrap && line.width + w > room + 1 && line.words.length && piece.trim()) push();
        if (!piece.trim() && !line.words.length && !line.first) continue;
        line.words.push({ text: piece, run, width: w });
        line.width += w;
      }
    }
    push();
  }
  return lines;
}
function drawText(ctx: CanvasRenderingContext2D, s: Shape, k: number) {
  const { paras, inset, anchor, wrap } = s.text!;
  const [l, t, r, b] = inset.map((x) => x * k);
  const w = s.w * k - l - r, h = s.h * k - t - b;
  const lines = layoutText(ctx, paras, w, k, wrap);
  const gap = (line: Line, i: number) => (line.first && i ? (line.para.before < 0 ? -line.para.before * line.height : line.para.before * EMU_PT * k) : 0);
  const total = lines.reduce((sum, line, i) => sum + line.height + gap(line, i), 0);
  let y = t + (anchor === 'ctr' ? (h - total) / 2 : anchor === 'b' ? h - total : 0);
  lines.forEach((line, i) => {
    y += gap(line, i);
    const left = l + line.para.indent * k, room = w - line.para.indent * k;
    const seen = line.words[line.words.length - 1]?.text.trim() ? line.width : line.width - (line.words[line.words.length - 1]?.width ?? 0);
    let x = left + (line.para.align === 'ctr' ? (room - seen) / 2 : line.para.align === 'r' ? room - seen : 0);
    const base = y + line.height * 0.79;
    if (line.first && line.para.bullet) {
      const first = line.para.runs[0];
      ctx.font = fontOf({ ...first, bold: false, italic: false }, k);
      ctx.fillStyle = first.color;
      ctx.fillText(line.para.bullet, x + Math.min(0, line.para.hang * k), base);
    }
    for (const word of line.words) {
      ctx.font = fontOf(word.run, k);
      ctx.fillStyle = word.run.color;
      ctx.fillText(word.text, x, base);
      if (word.run.underline) ctx.fillRect(x, base + word.run.size * EMU_PT * k * 0.12, word.width, Math.max(1, word.run.size * EMU_PT * k * 0.06));
      x += word.width;
    }
    y += line.height + (lines[i + 1]?.first ? line.para.after * EMU_PT * k : 0);
  });
}
function outline(ctx: CanvasRenderingContext2D, geom: string, w: number, h: number, rad?: number) {
  const points = pointsOf(geom);
  ctx.beginPath();
  if (isRound(geom)) ctx.ellipse(w / 2, h / 2, Math.abs(w / 2), Math.abs(h / 2), 0, 0, 7);
  else if (points) {
    points.forEach(([x, y], i) => (i ? ctx.lineTo(x * w, y * h) : ctx.moveTo(x * w, y * h)));
    ctx.closePath();
  } else ctx.roundRect(0, 0, w, h, Math.min(w, h) * cornerOf(geom, rad));
}
function drawShape(ctx: CanvasRenderingContext2D, s: Shape, k: number, pictures: Map<string, HTMLImageElement>) {
  const w = s.w * k, h = s.h * k;
  ctx.save();
  ctx.translate(s.x * k + w / 2, s.y * k + h / 2);
  if (s.rot) ctx.rotate((s.rot * Math.PI) / 180);
  ctx.save();
  ctx.scale(s.flipH ? -1 : 1, s.flipV ? -1 : 1);
  ctx.translate(-w / 2, -h / 2);
  if (s.missing) {
    ctx.fillStyle = '#f3f4f6';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#6b7280';
    ctx.setLineDash([10, 7]);
    ctx.lineWidth = 2;
    ctx.strokeRect(1, 1, w - 2, h - 2);
    ctx.fillStyle = '#374151';
    ctx.textAlign = 'center';
    ctx.font = `600 ${Math.max(14, Math.min(26, w / 16))}px Lexend, sans-serif`;
    ctx.fillText(s.missing + ': see the original file', w / 2, h / 2, w - 16);
  } else if (/^(line|straightConnector|bentConnector|curvedConnector)/.test(s.geom)) {
    if (s.line) {
      ctx.strokeStyle = ctx.fillStyle = s.line.color;
      ctx.lineWidth = Math.max(1, s.line.width * k);
      if (s.line.dash) ctx.setLineDash([ctx.lineWidth * 4, ctx.lineWidth * 3]);
      const pts: [number, number][] = /^bent/.test(s.geom) ? [[0, 0], [w / 2, 0], [w / 2, h], [w, h]] : [[0, 0], [w, h]];
      ctx.beginPath();
      pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
      ctx.stroke();
      ctx.setLineDash([]);
      const tip = ([x, y]: [number, number], [fx, fy]: [number, number]) => {
        const a = Math.atan2(y - fy, x - fx), z = ctx.lineWidth * 3 + 5;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x - z * Math.cos(a - 0.45), y - z * Math.sin(a - 0.45));
        ctx.lineTo(x - z * Math.cos(a + 0.45), y - z * Math.sin(a + 0.45));
        ctx.fill();
      };
      if (s.line.tail) tip(pts[pts.length - 1], pts[pts.length - 2]);
      if (s.line.head) tip(pts[0], pts[1]);
    }
  } else if (s.path && !s.image) {
    ctx.save();
    ctx.scale(w / s.path.w, h / s.path.h);
    const p = new Path2D(s.path.d);
    if (s.fill) { ctx.fillStyle = s.fill; ctx.fill(p); }
    ctx.restore();
  } else {
    outline(ctx, s.geom, w, h, s.rad);
    if (s.fill) {
      ctx.fillStyle = s.fill;
      ctx.fill();
    }
    const img = s.image && pictures.get(s.image.path);
    if (img) {
      const [l, t, r, b] = s.image!.crop.map((x) => Math.max(0, x));
      ctx.save();
      ctx.clip();
      ctx.drawImage(img, img.naturalWidth * l, img.naturalHeight * t, img.naturalWidth * Math.max(0.01, 1 - l - r), img.naturalHeight * Math.max(0.01, 1 - t - b), 0, 0, w, h);
      ctx.restore();
    }
    if (s.line) {
      ctx.strokeStyle = s.line.color;
      ctx.lineWidth = Math.max(0.75, s.line.width * k);
      if (s.line.dash) ctx.setLineDash([ctx.lineWidth * 4, ctx.lineWidth * 3]);
      ctx.stroke();
    }
  }
  ctx.restore();
  ctx.translate(-w / 2, -h / 2);
  if (s.text) drawText(ctx, s, k);
  ctx.restore();
}

export async function loadPicture(files: Files, path: string): Promise<HTMLImageElement | undefined> {
  const type = path.split('.').pop()!.toLowerCase().replace('jpg', 'jpeg').replace('svg', 'svg+xml');
  const url = URL.createObjectURL(new Blob([files[path] as BlobPart], { type: 'image/' + type }));
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    return img;
  } catch {
    return undefined;
  } finally {
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
}
/** `skip` leaves out what a click reveals, so a picture never gives an answer away. */
export async function renderPptx(data: ArrayBuffer, report: Report, skip?: (slide: number, s: Shape) => boolean): Promise<Rendered[]> {
  const deck = readPptx(new Uint8Array(data));
  await document.fonts?.ready;
  const k = SLIDE_WIDTH / deck.width;
  const pictures = new Map<string, HTMLImageElement>();
  const out: Rendered[] = [];
  for (const [n, slide] of deck.slides.entries()) {
    report(n + 1, deck.slides.length);
    const missing = new Set(slide.missing);
    for (const path of new Set([slide.background.image, ...slide.shapes.map((s) => s.image?.path)])) {
      if (!path || pictures.has(path) || !deck.files[path]) continue;
      const img = await loadPicture(deck.files, path);
      if (img) pictures.set(path, img);
      else missing.add('A picture that could not be read');
    }
    const canvas = document.createElement('canvas');
    canvas.width = SLIDE_WIDTH;
    canvas.height = Math.round(deck.height * k);
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = slide.background.color;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    const back = slide.background.image && pictures.get(slide.background.image);
    if (back) ctx.drawImage(back, 0, 0, canvas.width, canvas.height);
    for (const s of slide.shapes) if (!skip?.(n, s)) drawShape(ctx, s, k, pictures);
    if (slide.hidden) missing.add('This slide was hidden in PowerPoint');
    out.push({ blob: await toBlob(canvas), width: canvas.width, height: canvas.height, title: slide.title, notes: slide.notes, missing: [...missing] });
  }
  return out;
}
