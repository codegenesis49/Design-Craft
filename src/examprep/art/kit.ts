// Drawing helpers that return SVG text. The same drawings are used by the
// site, by the script that fills the diagram library and by the tests.
export const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
export const FONT = "Verdana, 'Segoe UI', 'DejaVu Sans', sans-serif";
export const INK = '#1d2440';

type TextOptions = { size?: number; bold?: boolean; fill?: string; anchor?: 'start' | 'middle' | 'end'; font?: string; space?: number; extra?: string; /** Exact width, whatever font the device has. */ fit?: number };
export const text = (x: number, y: number, s: string, o: TextOptions = {}) =>
  `<text x="${x}" y="${y}" font-size="${o.size ?? 14}"${o.bold ? ' font-weight="700"' : ''} fill="${o.fill ?? INK}" text-anchor="${o.anchor ?? 'middle'}"${o.font ? ` font-family="${esc(o.font)}"` : ''}${o.space ? ` letter-spacing="${o.space}"` : ''}${o.fit ? ` textLength="${o.fit}" lengthAdjust="spacingAndGlyphs"` : ''}${o.extra ?? ''}>${esc(s)}</text>`;

/** Breaks a sentence into lines that fit, by a careful estimate of the width. */
export function wrap(s: string, width: number, size: number): string[] {
  const max = Math.floor(width / (size * 0.6));
  const out: string[] = [];
  for (const w of s.split(' ')) {
    const last = out[out.length - 1];
    if (last !== undefined && (last + ' ' + w).length <= max) out[out.length - 1] = last + ' ' + w;
    else out.push(w);
  }
  return out;
}
export const lines = (x: number, y: number, list: string[], o: TextOptions & { gap?: number } = {}) =>
  list.map((l, i) => text(x, y + i * (o.gap ?? (o.size ?? 14) * 1.3), l, o)).join('');

export const badge = (x: number, y: number, id: string, r = 14) =>
  `<circle cx="${x}" cy="${y}" r="${r}" fill="${INK}" stroke="#fff" stroke-width="2"/>${text(x, y + r * 0.38, id, { size: r * 1.1, bold: true, fill: '#fff' })}`;

/** A letter in clear space, with a dashed line to a dot on the exact part it
    names. `along` marks a length of line, for when the part is a line. */
export const pointer = (x: number, y: number, id: string, tx: number, ty: number, along = '') =>
  (along ? `<path d="${along}" stroke="#c2183a" stroke-width="13" stroke-linecap="round" opacity="0.28"/>` : '') +
  `<path d="M${x} ${y}L${tx} ${ty}" stroke="#fffefa" stroke-width="6"/><path d="M${x} ${y}L${tx} ${ty}" stroke="#c2183a" stroke-width="2.4" stroke-dasharray="7 5"/>` +
  `<circle cx="${tx}" cy="${ty}" r="5" fill="#c2183a" stroke="#fff" stroke-width="1.5"/>${badge(x, y, id)}`;

const TIP = '<defs><marker id="tip" viewBox="0 0 10 10" refX="8.5" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0L10 5L0 10z" fill="context-stroke"/></marker><marker id="tip-ink" viewBox="0 0 10 10" refX="8.5" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0L10 5L0 10z" fill="#1d2440"/></marker></defs>';
export const arrow = (d: string, o: { width?: number; dash?: string; both?: boolean; colour?: string } = {}) =>
  `<path d="${d}" fill="none" stroke="${o.colour ?? INK}" stroke-width="${o.width ?? 1.8}"${o.dash ? ` stroke-dasharray="${o.dash}"` : ''} marker-end="url(#tip-ink)"/>`;

/** A whole picture on white paper, so it looks the same in dark mode. */
export const sheet = (w: number, h: number, body: string) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" font-family="${esc(FONT)}">${TIP}<rect width="${w}" height="${h}" rx="10" fill="#fffefa"/>${body}</svg>`;

export type Drawing = { title: string; alt: string; svg: string };
