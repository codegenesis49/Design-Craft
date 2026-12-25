// An editable slide: what is on it, and the pure rules for changing it.
// Positions are slide pixels: a 16:9 slide is 1280 by 720. Text is in points,
// as in PowerPoint. Colours are #hex, or a theme colour such as @accent.

export type Run = { t: string; s?: number; b?: 1; i?: 1; u?: 1; c?: string; f?: string; h?: string; a?: string };
/** al: c, r or j. bu: a bullet, or #1. #a) for numbering. sb, sa: space before and after. st: revealed on this click. */
export type Para = { r: Run[]; al?: 'c' | 'r' | 'j'; bu?: string; in?: number; hg?: number; sb?: number; sa?: number; lh?: number; st?: number };
export type Edge = { c: string; w: number; d?: 1 };
type Base = {
  id: string; x: number; y: number; w: number; h: number; rot?: number;
  o?: number; g?: string; lock?: 1; a?: string; alt?: string; name?: string;
  /** The click that reveals it. */
  st?: number;
};
export type ShapeObj = Base & {
  k: 'shape'; geom?: string; rad?: number; path?: { w: number; h: number; d: string }; fill?: string; grad?: { a: number; c: [string, number][] }; line?: Edge; fx?: 1; fy?: 1;
  p?: Para[]; an?: 'm' | 'b'; pad?: [number, number, number, number]; nowrap?: 1; role?: 'title' | 'footer'; hint?: string;
};
export type ImageObj = Base & { k: 'image'; src: string; crop?: [number, number, number, number]; geom?: string; rad?: number; line?: Edge; fx?: 1; fy?: 1 };
export type LineObj = Base & { k: 'line'; c: string; t: number; d?: 1; head?: 1; tail?: 1; fx?: 1; fy?: 1; bend?: 1 };
export type Cell = { p: Para[]; fill?: string; an?: 't' | 'm' | 'b'; cs?: number; rs?: number; off?: 1; pad?: [number, number, number, number]; line?: Edge | 0; st?: number };
export type TableObj = Base & { k: 'table'; cols: number[]; rows: number[]; cells: Cell[][] };
export type CodeObj = Base & { k: 'code'; code: string; s: number; dark?: 1 };
export type MathObj = Base & { k: 'math'; m: string; s: number; c?: string };
export type ArtObj = Base & { k: 'art'; art: string };
export type MissingObj = Base & { k: 'missing'; what: string };
export type Obj = ShapeObj | ImageObj | LineObj | TableObj | CodeObj | MathObj | ArtObj | MissingObj;
export type Canvas = {
  v: 1; w: number; h: number;
  bg: { c?: string; img?: string; grad?: { a: number; c: [string, number][] } };
  o: Obj[];
  /** Which slide template it began as. */
  tpl?: string;
  /** Leaves out the lesson's own header, footer and logo. */
  bare?: 1;
};
export type Design = { theme?: string; c?: Partial<Record<Token, string>>; head?: string; body?: string; logo?: string; header?: string; footer?: string; num?: boolean };

export const W = 1280, H = 720;
export const uid = () => Math.random().toString(36).slice(2, 9) + Math.random().toString(36).slice(2, 5);
export const PX = 4 / 3; // one point
export const blank = (o: Obj[] = [], bg: Canvas['bg'] = { c: '@bg' }): Canvas => ({ v: 1, w: W, h: H, bg, o });

// ------------------------------------------------------------------ themes
export type Token = 'bg' | 'text' | 'soft' | 'accent' | 'on' | 'accent2' | 'panel' | 'line' | 'good';
export type Theme = { id: string; name: string; head: string; body: string; c: Record<Token, string> };
export const THEMES: Theme[] = [
  { id: 'white', name: 'Clean white', head: 'Inter', body: 'Inter', c: { bg: '#ffffff', text: '#1b2430', soft: '#51607a', accent: '#1d4ed8', on: '#ffffff', accent2: '#c2410c', panel: '#eef2f8', line: '#c9d2e0', good: '#15803d' } },
  { id: 'purple', name: 'ITCraft Lab purple', head: 'Inter', body: 'Inter', c: { bg: '#ffffff', text: '#241b3a', soft: '#5f5478', accent: '#5b3fd6', on: '#ffffff', accent2: '#c2410c', panel: '#f1eefc', line: '#d6cef4', good: '#15803d' } },
  { id: 'navy', name: 'Navy and white', head: 'Inter', body: 'Inter', c: { bg: '#ffffff', text: '#0f1b2d', soft: '#4a5b73', accent: '#12305c', on: '#ffffff', accent2: '#b45309', panel: '#e8eef6', line: '#bccadd', good: '#15803d' } },
  { id: 'cream', name: 'Dyslexia-friendly cream', head: 'Lexend', body: 'Lexend', c: { bg: '#fdf6e3', text: '#2b2a26', soft: '#5d594d', accent: '#1f5f8b', on: '#ffffff', accent2: '#a3470f', panel: '#f5e9c9', line: '#dccda3', good: '#2f6b2f' } },
  { id: 'contrast', name: 'High contrast', head: 'Arial', body: 'Arial', c: { bg: '#ffffff', text: '#000000', soft: '#000000', accent: '#000000', on: '#ffff00', accent2: '#0000b3', panel: '#ffffff', line: '#000000', good: '#005200' } },
  { id: 'dark', name: 'Dark mode', head: 'Inter', body: 'Inter', c: { bg: '#111827', text: '#f3f4f6', soft: '#b6c0d0', accent: '#8ab4ff', on: '#0b1220', accent2: '#fbbf6b', panel: '#1f2a3c', line: '#3b4a61', good: '#7bdc9b' } },
];
export const themeOf = (d?: Design) => THEMES.find((t) => t.id === d?.theme) ?? THEMES[1];
export function paint(c: string | undefined, d?: Design): string | undefined {
  if (!c || c[0] !== '@') return c;
  const k = c.slice(1) as Token;
  return d?.c?.[k] ?? themeOf(d).c[k] ?? '#000000';
}
export const TOKENS: [Token, string][] = [['bg', 'Background'], ['text', 'Text'], ['soft', 'Quiet text'], ['accent', 'Main colour'], ['accent2', 'Second colour'], ['panel', 'Panel'], ['on', 'Text on main colour'], ['line', 'Lines'], ['good', 'Answers']];
export const FONTS = ['Inter', 'Lexend', 'Arial', 'Calibri', 'Cambria', 'Georgia', 'Times New Roman', 'Verdana', 'Trebuchet MS', 'Comic Sans MS', 'Century Gothic', 'Courier New', 'Consolas'];
const LIKE: Record<string, string> = { calibri: 'Carlito, "Segoe UI"', cambria: 'Caladea, Georgia', arial: '"Liberation Sans", Helvetica', 'times new roman': '"Liberation Serif"', consolas: 'Menlo, monospace', 'courier new': 'monospace', georgia: 'serif' };
/** The font asked for, then the nearest one a school laptop is likely to have. */
export function fontOf(name: string | undefined, d?: Design): string {
  const t = themeOf(d);
  const f = !name || name === '@body' ? d?.body || t.body : name === '@head' ? d?.head || t.head : name;
  const clean = f.replace(/["\\;{}]/g, '');
  return `"${clean}", ${LIKE[clean.toLowerCase()] ? LIKE[clean.toLowerCase()] + ', ' : ''}Inter, "Segoe UI", sans-serif`;
}

// -------------------------------------------------------------------- text
export const para = (t: string, r: Omit<Run, 't'> = {}, p: Omit<Para, 'r'> = {}): Para => ({ r: [{ t, ...r }], ...p });
export const paraText = (p: Para) => p.r.map((r) => r.t).join('');
export const textOf = (list?: Para[]) => (list ?? []).map(paraText).join('\n');
export function objText(o: Obj): string {
  switch (o.k) {
    case 'shape': return textOf(o.p);
    case 'table': return o.cells.map((r) => r.filter((c) => !c.off).map((c) => textOf(c.p)).join('\t')).join('\n');
    case 'code': return o.code;
    case 'math': return o.m;
    default: return '';
  }
}
const letters = (n: number) => String.fromCharCode(97 + ((n - 1) % 26));
/** What stands in front of each paragraph: its bullet, or its own number. */
export function labels(list: Para[]): string[] {
  const n = new Map<number, number>();
  return list.map((p) => {
    const level = p.in ?? 0;
    for (const k of [...n.keys()]) if (k > level) n.delete(k);
    if (!p.bu?.startsWith('#')) { if (paraText(p)) n.delete(level); return paraText(p) ? p.bu ?? '' : ''; }
    if (!paraText(p)) return '';
    const i = (n.get(level) ?? 0) + 1;
    n.set(level, i);
    const kind = p.bu.slice(1);
    return kind.replace(/^[1aA]/, (k) => (k === '1' ? String(i) : k === 'a' ? letters(i) : letters(i).toUpperCase()));
  });
}
type Look = Omit<Run, 't'>;
const LOOK = ['s', 'b', 'i', 'u', 'c', 'f', 'h', 'a'] as const;
const alike = (a: Run, b: Run) => LOOK.every((k) => a[k] === b[k]);
export function tidy(list: Para[]): Para[] {
  return list.map((p) => {
    const r: Run[] = [];
    for (const x of p.r) {
      const last = r[r.length - 1];
      if (last && alike(last, x)) r[r.length - 1] = { ...last, t: last.t + x.t };
      else if (x.t || p.r.length === 1) r.push(x);
    }
    return { ...p, r: r.length ? r : [{ ...p.r[0], t: '' }] };
  });
}
export const clean = <T extends object>(o: T): T => {
  const x = { ...o } as Record<string, unknown>;
  for (const k of Object.keys(x)) if (x[k] === undefined || x[k] === '' && k !== 't' && k !== 'code' && k !== 'm') delete x[k];
  return x as T;
};
export const lengthOf = (list: Para[]) => textOf(list).length;
/** Changes how the characters from `from` to `to` look. */
export function restyle(list: Para[], from: number, to: number, look: Partial<Record<keyof Look, unknown>>): Para[] {
  let at = 0;
  return tidy(list.map((p) => {
    const r = p.r.flatMap((x): Run[] => {
      const a = at, b = at + x.t.length;
      at = b;
      const lo = Math.max(a, from), hi = Math.min(b, to);
      const next = clean({ ...x, ...look } as Run);
      if (lo > hi || (lo === hi && x.t)) return [x];
      return [{ ...x, t: x.t.slice(0, lo - a) }, { ...next, t: x.t.slice(lo - a, hi - a) }, { ...x, t: x.t.slice(hi - a) }].filter((y, n) => y.t || (!x.t && n === 1));
    });
    at += 1;
    return { ...p, r: r.length ? r : p.r };
  }));
}
/** Changes every paragraph the characters from `from` to `to` touch. */
export function repara(list: Para[], from: number, to: number, look: Partial<Record<Exclude<keyof Para, 'r'>, unknown>>): Para[] {
  let at = 0;
  return list.map((p) => {
    const a = at, b = at + paraText(p).length;
    at = b + 1;
    return b < from || a > to ? p : clean({ ...p, ...look } as Para);
  });
}
export function lookAt(list: Para[], from: number): Run {
  let at = 0;
  for (const p of list) {
    for (const x of p.r) {
      if (from < at + x.t.length || (from === at && !x.t)) return x;
      at += x.t.length;
    }
    if (from <= at) return p.r[p.r.length - 1];
    at += 1;
  }
  return list[list.length - 1]?.r.slice(-1)[0] ?? { t: '' };
}
/** Every piece of text on an object, changed the same way. */
export function eachText(o: Obj, go: (p: Para[]) => Para[]): Obj {
  if (o.k === 'shape') return o.p ? { ...o, p: go(o.p) } : o;
  if (o.k === 'table') return { ...o, cells: o.cells.map((r) => r.map((c) => ({ ...c, p: go(c.p) }))) };
  return o;
}
export const recolourAll = (o: Obj, look: Look | Partial<Record<keyof Look, unknown>>) => eachText(o, (p) => restyle(p, 0, lengthOf(p), look));

// ----------------------------------------------------------------- objects
export const newText = (x: number, y: number, text = '', look: Look = {}, more: Partial<ShapeObj> = {}): ShapeObj =>
  ({ id: uid(), k: 'shape', x, y, w: 420, h: 60, p: [para(text, { s: 20, c: '@text', ...look })], ...more });
export const newTable = (rows: number, cols: number, x = 160, y = 200, w = 960): TableObj => ({
  id: uid(), k: 'table', x, y, w, h: rows * 48, cols: Array(cols).fill(w / cols), rows: Array(rows).fill(48),
  cells: Array.from({ length: rows }, (_, r) => Array.from({ length: cols }, (): Cell => ({ p: [para('', r ? { s: 16, c: '@text' } : { s: 16, c: '@on', b: 1 }, { al: 'c' })], fill: r ? '@bg' : '@accent', an: 'm', line: { c: '@line', w: 1 } }))),
});
export const copyObj = (o: Obj, dx = 0, dy = 0): Obj => ({ ...structuredClone(o), id: uid(), x: o.x + dx, y: o.y + dy });
/** Copies keep their grouping with each other, and none with the originals. */
export function copyObjs(list: Obj[], dx = 24, dy = 24): Obj[] {
  const g = new Map<string, string>();
  return list.map((o) => {
    const c = copyObj(o, dx, dy);
    if (c.g) { if (!g.has(c.g)) g.set(c.g, uid()); c.g = g.get(c.g); }
    return c;
  });
}
export const copyCanvas = (c: Canvas): Canvas => ({ ...structuredClone(c), o: c.o.map((o) => ({ ...structuredClone(o), id: uid() })) });

export type Box = { x: number; y: number; w: number; h: number };
/** The upright box around an object, turned or not. */
export function bounds(o: Pick<Base, 'x' | 'y' | 'w' | 'h' | 'rot'>): Box {
  if (!o.rot) return { x: o.x, y: o.y, w: o.w, h: o.h };
  const a = (o.rot * Math.PI) / 180, c = Math.abs(Math.cos(a)), s = Math.abs(Math.sin(a));
  const w = o.w * c + o.h * s, h = o.w * s + o.h * c;
  return { x: o.x + (o.w - w) / 2, y: o.y + (o.h - h) / 2, w, h };
}
export function boxOf(list: Obj[]): Box {
  const b = list.map(bounds);
  const x = Math.min(...b.map((r) => r.x)), y = Math.min(...b.map((r) => r.y));
  return { x, y, w: Math.max(...b.map((r) => r.x + r.w)) - x, h: Math.max(...b.map((r) => r.y + r.h)) - y };
}
export type AlignTo = 'left' | 'centre' | 'right' | 'top' | 'middle' | 'bottom' | 'across' | 'down';
/** Lines objects up with each other, or a single one with the slide. */
export function align(c: Canvas, ids: string[], how: AlignTo): Canvas {
  const picked = c.o.filter((o) => ids.includes(o.id) && !o.lock);
  if (!picked.length) return c;
  // Objects in a group move as one.
  const units = [...new Map(picked.map((o) => [o.g ?? o.id, picked.filter((x) => (o.g ? x.g === o.g : x === o))])).values()];
  const box = units.length > 1 ? boxOf(picked) : { x: 0, y: 0, w: c.w, h: c.h };
  const shift = new Map<string, [number, number]>();
  if (how === 'across' || how === 'down') {
    const k = how === 'across' ? 'x' : 'y', s = how === 'across' ? 'w' : 'h';
    const list = units.map((u) => ({ u, b: boxOf(u) })).sort((a, b) => a.b[k] - b.b[k]);
    const gap = (box[s] - list.reduce((n, x) => n + x.b[s], 0)) / Math.max(1, list.length - 1);
    let at = box[k];
    for (const { u, b } of list) { for (const o of u) shift.set(o.id, k === 'x' ? [at - b.x, 0] : [0, at - b.y]); at += b[s] + gap; }
  } else
    for (const u of units) {
      const b = boxOf(u);
      const dx = how === 'left' ? box.x - b.x : how === 'centre' ? box.x + (box.w - b.w) / 2 - b.x : how === 'right' ? box.x + box.w - b.w - b.x : 0;
      const dy = how === 'top' ? box.y - b.y : how === 'middle' ? box.y + (box.h - b.h) / 2 - b.y : how === 'bottom' ? box.y + box.h - b.h - b.y : 0;
      for (const o of u) shift.set(o.id, [dx, dy]);
    }
  return { ...c, o: c.o.map((o) => { const s = shift.get(o.id); return s ? { ...o, x: round(o.x + s[0]), y: round(o.y + s[1]) } : o; }) };
}
export const round = (n: number) => Math.round(n * 10) / 10;
export function restack(c: Canvas, ids: string[], to: 'front' | 'back' | 'up' | 'down'): Canvas {
  const on = (o: Obj) => ids.includes(o.id);
  if (to === 'front') return { ...c, o: [...c.o.filter((o) => !on(o)), ...c.o.filter(on)] };
  if (to === 'back') return { ...c, o: [...c.o.filter(on), ...c.o.filter((o) => !on(o))] };
  const o = [...c.o];
  if (to === 'up') { for (let i = o.length - 2; i >= 0; i--) if (on(o[i]) && !on(o[i + 1])) [o[i], o[i + 1]] = [o[i + 1], o[i]]; }
  else for (let i = 1; i < o.length; i++) if (on(o[i]) && !on(o[i - 1])) [o[i], o[i - 1]] = [o[i - 1], o[i]];
  return { ...c, o };
}
/** Lines that a moving box could sit on, and how far away the nearest is. */
export function snap(box: Box, others: Box[], page: { w: number; h: number }, reach: number) {
  const best = (edges: number[], lines: number[]) => {
    let d = reach + 0.01, line: number | undefined;
    for (const e of edges) for (const l of lines) if (Math.abs(l - e) < Math.abs(d)) { d = l - e; line = l; }
    return line === undefined ? { d: 0 } : { d, line };
  };
  const x = best([box.x, box.x + box.w / 2, box.x + box.w], [0, page.w / 2, page.w, ...others.flatMap((b) => [b.x, b.x + b.w / 2, b.x + b.w])]);
  const y = best([box.y, box.y + box.h / 2, box.y + box.h], [0, page.h / 2, page.h, ...others.flatMap((b) => [b.y, b.y + b.h / 2, b.y + b.h])]);
  return { dx: x.d, dy: y.d, vx: x.line, hy: y.line };
}

// ----------------------------------------------------------------- reveals
const stepsOf = (o: Obj): number[] => [o.st ?? 0, ...(o.k === 'shape' ? (o.p ?? []).map((p) => p.st ?? 0) : o.k === 'table' ? o.cells.flat().map((c) => c.st ?? 0) : [])];
/** How many clicks it takes to show everything on a slide. */
export const clicks = (c?: Canvas) => Math.max(0, ...(c?.o ?? []).flatMap(stepsOf));
/** Closes gaps left when a revealed object is deleted. */
export function renumber(c: Canvas): Canvas {
  const used = [...new Set(c.o.flatMap(stepsOf))].filter(Boolean).sort((a, b) => a - b);
  if (used.every((n, i) => n === i + 1)) return c;
  const to = (n?: number) => (n ? used.indexOf(n) + 1 : undefined);
  return { ...c, o: c.o.map((o) => clean({ ...o, st: to(o.st), ...(o.k === 'shape' && o.p ? { p: o.p.map((p) => clean({ ...p, st: to(p.st) })) } : o.k === 'table' ? { cells: o.cells.map((r) => r.map((x) => clean({ ...x, st: to(x.st) }))) } : {}) } as Obj)) };
}
/** The slide after `n` clicks. The server does the same before sending it. */
export function canvasAt(c: Canvas, n: number): Canvas {
  if (n >= clicks(c)) return c;
  return { ...c, o: c.o.filter((o) => (o.st ?? 0) <= n).map((o) =>
    o.k === 'shape' && o.p?.some((p) => (p.st ?? 0) > n) ? { ...o, p: o.p.map((p) => ((p.st ?? 0) > n ? { ...p, bu: undefined, r: [] } : p)) }
      : o.k === 'table' && o.cells.some((r) => r.some((x) => (x.st ?? 0) > n)) ? { ...o, cells: o.cells.map((r) => r.map((x) => ((x.st ?? 0) > n ? { ...x, p: [] } : x))) } : o) };
}
export const titleOf = (c?: Canvas) => {
  const t = c?.o.find((o) => o.k === 'shape' && o.role === 'title');
  return t ? objText(t).replace(/\s+/g, ' ').trim() : '';
};
export const imagesOf = (c: Canvas) => [c.bg.img, ...c.o.map((o) => (o.k === 'image' ? o.src : undefined))].filter((x): x is string => !!x);

// ---------------------------------------------------------- change of theme
function rgb(hex: string) { return [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255); }
export function light(hex: string) {
  const [r, g, b] = rgb(hex).map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
export const contrast = (a: string, b: string) => { const [x, y] = [light(a), light(b)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05); };
const vivid = (hex: string) => { const v = rgb(hex); return Math.max(...v) - Math.min(...v); };
/**
 * Gives a slide that has its own colours the lesson's theme instead. Paper and
 * neutral colours become the theme's. Colours that carry meaning, such as
 * coloured labels and highlighted cells, are kept if they can still be read.
 */
export function retheme(c: Canvas, d: Design): Canvas {
  const hex = (x?: string) => (x && /^#[0-9a-f]{6}/i.test(x) ? x.slice(0, 7) : undefined);
  const page = hex(paint('@bg', d))!;
  const under = (o: Obj): string => {
    const i = c.o.indexOf(o), x = o.x + o.w / 2, y = o.y + o.h / 2;
    for (let n = i - 1; n >= 0; n--) { const u = c.o[n]; if (u.k === 'shape' && u.fill && u.fill.length < 9 && x >= u.x && x <= u.x + u.w && y >= u.y && y <= u.y + u.h) return fill(u.fill) ?? page; }
    return page;
  };
  const fill = (x?: string): string | undefined => {
    const h = hex(x);
    if (!h || x!.length > 7) return x;
    const l = light(h);
    return l > 0.9 && vivid(h) < 0.08 ? '@bg' : l > 0.68 ? '@panel' : l < 0.03 ? '@accent' : x;
  };
  const ink = (x: string | undefined, on: string): string | undefined => {
    const h = hex(x), back = hex(paint(on, d)) ?? page;
    if (!h) return x;
    if (on === '@accent') return '@on';
    if (vivid(h) > 0.35 && light(h) > 0.03 && contrast(h, back) >= 4.5) return x;
    if (on === '@bg' || on === page || on === '@panel') return vivid(h) > 0.35 && light(h) > 0.03 ? '@accent' : '@text';
    return contrast(h, back) >= 3 ? x : contrast('#ffffff', back) > contrast('#111111', back) ? '#ffffff' : '#111111';
  };
  const text = (p: Para[], on: string) => p.map((q) => ({ ...q, r: q.r.map((r) => clean({ ...r, c: ink(r.c, on), f: undefined, h: undefined })) }));
  return { ...c, bg: { c: '@bg' }, o: c.o.map((o): Obj => {
    if (o.k === 'shape') {
      const f = fill(o.fill);
      const see = !f || (hex(o.fill) && o.fill!.length > 7) ? under(o) : f;
      const p = o.p && text(o.p, see);
      return clean({ ...o, fill: f, grad: undefined, line: o.line && { ...o.line, c: light(hex(o.line.c) ?? '#888888') > 0.5 ? '@line' : o.line.c }, p: o.role === 'title' && p ? p.map((q) => ({ ...q, r: q.r.map((r) => ({ ...r, f: '@head' })) })) : p });
    }
    if (o.k === 'table') return { ...o, cells: o.cells.map((r) => r.map((x) => { const f = fill(x.fill) ?? '@bg'; return clean({ ...x, fill: f, line: x.line ? { ...x.line, c: '@line' } : x.line, p: text(x.p, f) }); })) };
    if (o.k === 'line') return contrast(hex(paint(o.c, d)) ?? '#000000', page) < 2 ? { ...o, c: '@text' } : o;
    return o;
  }) };
}
