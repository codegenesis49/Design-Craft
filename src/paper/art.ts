// Drawings made only for paper: mind maps with empty boxes, and logic gates.
import type { HierarchyItem } from '../examprep/types';
import { esc, wrap } from '../examprep/art/kit';

const page = (w: number, h: number, body: string) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" font-family="Arial, 'Liberation Sans', sans-serif"><rect width="${w}" height="${h}" fill="#fff"/>${body}</svg>`;
const words = (x: number, y: number, s: string, size: number, bold: boolean, width: number) => {
  const l = wrap(s, width, size);
  return l.map((t, i) => `<text x="${x}" y="${y + size * 0.35 + (i - (l.length - 1) / 2) * size * 1.2}" font-size="${size}" text-anchor="middle"${bold ? ' font-weight="700"' : ''} fill="#111">${esc(t)}</text>`).join('');
};

/** `shown` says which boxes carry words. Empty boxes are filled in by hand. */
export function mindMap(root: string, mains: { label: string; subs: string[] }[], shown: { root: boolean; mains: boolean; subs: boolean }): string {
  const W = 760, across = Math.min(3, mains.length), rows = Math.ceil(mains.length / across);
  const H = rows > 1 ? 470 : 330, cx = W / 2, cy = rows > 1 ? H / 2 : 46;
  let lines = '', boxes = '';
  mains.forEach((m, i) => {
    const r = Math.floor(i / across), inRow = r === rows - 1 ? mains.length - r * across : across, col = i - r * across;
    const x = (W / inRow) * (col + 0.5), up = rows > 1 && r === 0;
    const y = rows > 1 ? (up ? 130 : H - 130) : 160, sy = up ? 40 : rows > 1 ? H - 40 : 280;
    lines += `<path d="M${cx} ${cy}L${x} ${y}" stroke="#111" stroke-width="2.4"/>`;
    m.subs.forEach((s, k) => {
      const w = Math.min(116, W / inRow / Math.max(2, m.subs.length) - 8), sx = x + (k - (m.subs.length - 1) / 2) * (w + 8);
      lines += `<path d="M${x} ${y}L${sx} ${sy}" stroke="#111" stroke-width="1.5"/>`;
      boxes += `<rect x="${sx - w / 2}" y="${sy - 20}" width="${w}" height="40" rx="20" fill="#fff" stroke="#111" stroke-width="1.4"/>${shown.subs ? words(sx, sy, s, 14, false, w - 8) : ''}`;
    });
    boxes += `<rect x="${x - 76}" y="${y - 23}" width="152" height="46" rx="8" fill="#fff" stroke="#111" stroke-width="2"/>${shown.mains ? words(x, y, m.label, 16, true, 140) : ''}`;
  });
  boxes += `<rect x="${cx - 120}" y="${cy - 32}" width="240" height="64" rx="32" fill="${shown.root ? '#e9e9e9' : '#fff'}" stroke="#111" stroke-width="2.6"/>${shown.root ? words(cx, cy, root, 17, true, 220) : ''}`;
  return page(W, H, lines + boxes);
}
/** Where a repair question's details sit before they are put right. */
export function startingMap(i: HierarchyItem): { label: string; subs: string[] }[] {
  const out = i.mains.map((m) => ({ label: m.label, subs: m.subs.filter((s) => i.misplaced?.[s] === undefined) }));
  for (const [s, at] of Object.entries(i.misplaced ?? {})) out[at]?.subs.push(s);
  return out;
}

// ---------------------------------------------------------------- logic gates

export type Logic = { v: string } | { op: 'AND' | 'OR' | 'XOR'; a: Logic; b: Logic } | { op: 'NOT'; a: Logic };
/** Reads "Q = (A AND B) OR NOT C". Undefined when it is not a Boolean expression. */
export function readLogic(s: string): { out: string; tree: Logic; vars: string[] } | undefined {
  const m = /^\s*([A-Z])\s*=\s*(.+)$/i.exec(s), text = m && !/^(NOT)$/i.test(m[1]) ? m[2] : s;
  const toks = text.match(/[()]|[A-Za-z]+/g) ?? [];
  if (toks.join('').length !== text.replace(/\s/g, '').length || !toks.length) return;
  let i = 0;
  const vars = new Set<string>();
  const is = (w: string) => toks[i]?.toUpperCase() === w;
  const unary = (): Logic | undefined => {
    if (is('NOT')) { i++; const a = unary(); return a && { op: 'NOT', a }; }
    if (toks[i] === '(') { i++; const a = or(); if (toks[i++] !== ')') return; return a; }
    const v = toks[i++];
    if (!v || !/^[A-Za-z]$/.test(v)) return;
    vars.add(v.toUpperCase());
    return { v: v.toUpperCase() };
  };
  const two = (ops: string[], next: () => Logic | undefined) => (): Logic | undefined => {
    let a = next();
    while (a && ops.some(is)) { const op = toks[i++].toUpperCase() as 'AND'; const b = next(); if (!b) return; a = { op, a, b }; }
    return a;
  };
  const and = two(['AND'], unary), or = two(['OR', 'XOR'], and);
  const tree = or();
  if (!tree || i !== toks.length || vars.size > 4) return;
  return { out: m ? m[1].toUpperCase() : 'Q', tree, vars: [...vars].sort() };
}
export const solve = (t: Logic, at: Record<string, boolean>): boolean =>
  'v' in t ? at[t.v] : t.op === 'NOT' ? !solve(t.a, at) : t.op === 'AND' ? solve(t.a, at) && solve(t.b, at) : t.op === 'OR' ? solve(t.a, at) || solve(t.b, at) : solve(t.a, at) !== solve(t.b, at);
export function truthRows(l: { tree: Logic; vars: string[] }): string[][] {
  return Array.from({ length: 2 ** l.vars.length }, (_, n) => {
    const at = Object.fromEntries(l.vars.map((v, k) => [v, !!(n >> (l.vars.length - 1 - k) & 1)]));
    return [...l.vars.map((v) => (at[v] ? '1' : '0')), solve(l.tree, at) ? '1' : '0'];
  });
}
const SHAPE = {
  AND: '<path d="M0 0H30A25 25 0 0 1 30 50H0Z"/>',
  OR: '<path d="M-6 0H14Q44 4 58 25Q44 46 14 50H-6Q10 25 -6 0Z"/>',
  XOR: '<path d="M-6 0H14Q44 4 58 25Q44 46 14 50H-6Q10 25 -6 0Z"/><path d="M-14 0Q2 25 -14 50" fill="none"/>',
  NOT: '<path d="M0 3L42 25L0 47Z"/><circle cx="48" cy="25" r="5.5"/>',
};
/** Standard gate symbols joined by lines, with one input line for each letter. */
export function gates(l: { out: string; tree: Logic; vars: string[] }): string {
  type Node = { t: Logic; depth: number; y: number; kids: Node[] };
  let row = 0;
  const place = (t: Logic): Node => {
    if ('v' in t) return { t, depth: 0, y: 40 + row++ * 56, kids: [] };
    const kids = t.op === 'NOT' ? [place(t.a)] : [place(t.a), place(t.b)];
    return { t, depth: Math.max(...kids.map((k) => k.depth)) + 1, y: kids.reduce((s, k) => s + k.y, 0) / kids.length, kids };
  };
  const top = place(l.tree), H = 40 + row * 56, x = (d: number) => 80 + (d - 1) * 120 + 60, W = x(top.depth) + 170;
  let body = '';
  const draw = (n: Node): [number, number] => {
    if ('v' in n.t) { body += `<text x="26" y="${n.y + 8}" font-size="22" font-weight="700" fill="#111" stroke="none">${n.t.v}</text>`; return [50, n.y]; }
    const gx = x(n.depth), pins = n.kids.length === 1 ? [0] : [-13, 13];
    n.kids.forEach((k, i) => { const [ax, ay] = draw(k), to = n.y + pins[i], mid = gx - 34 + i * 10 * (ay > n.y ? -1 : 1); body += `<path d="M${ax} ${ay}H${mid}V${to}H${gx + (n.t && 'op' in n.t && n.t.op !== 'AND' && n.t.op !== 'NOT' ? 2 : 0)}" fill="none"/>`; });
    const op = (n.t as { op: keyof typeof SHAPE }).op;
    body += `<g transform="translate(${gx} ${n.y - 25})" fill="#fff">${SHAPE[op]}</g>`;
    return [gx + (op === 'NOT' ? 54 : op === 'AND' ? 55 : 58), n.y];
  };
  const [ex, ey] = draw(top);
  body += `<path d="M${ex} ${ey}H${W - 50}"/><text x="${W - 40}" y="${ey + 8}" font-size="22" font-weight="700" fill="#111" stroke="none">${l.out}</text>`;
  return page(W, H, `<g stroke="#111" stroke-width="2.4">${body}</g>`);
}
