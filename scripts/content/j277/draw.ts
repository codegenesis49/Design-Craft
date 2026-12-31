// Small drawing kit for the J277 lesson pictures. Everything is 720 wide, with
// large lettering, so a picture can be read on a phone and on a projector.
export const C = { ink: '#172d50', bg: '#f6f8fc', blue: '#dbe8fb', lilac: '#e6e2ff', mint: '#cdf2e6', sun: '#ffedbd', rose: '#ffdcd6', white: '#ffffff', line: '#5946a6', green: '#0b7a5f', red: '#b42318', grey: '#8a97ab' };
type Tone = keyof typeof C;
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
export type Opt = { size?: number; fill?: Tone; ink?: Tone; bold?: boolean; at?: 'start' | 'middle' | 'end'; mono?: boolean };
export const text = (x: number, y: number, s: string, o: Opt = {}) =>
  `<text x="${x}" y="${y}" font-size="${o.size ?? 20}" fill="${C[o.ink ?? 'ink']}"${o.bold === false ? '' : ' font-weight="700"'} text-anchor="${o.at ?? 'middle'}"${o.mono ? ' font-family="DejaVu Sans Mono, Consolas, monospace"' : ''} xml:space="preserve">${esc(s)}</text>`;
/** A box with one or more lines. A line that starts with "-" is lighter. */
export const box = (x: number, y: number, w: number, h: number, lines: string | string[] = [], o: Opt & { stroke?: Tone; r?: number; dash?: boolean } = {}) => {
  const list = [lines].flat(), size = o.size ?? 20, step = size * 1.3;
  const top = y + h / 2 - ((list.length - 1) * step) / 2 + size * 0.35;
  return `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${o.r ?? 12}" fill="${C[o.fill ?? 'blue']}"${o.stroke ? ` stroke="${C[o.stroke]}" stroke-width="3"` : ''}${o.dash ? ' stroke-dasharray="9 7"' : ''}/>`
    + list.map((l, i) => text(x + w / 2, top + i * step, l.replace(/^-/, ''), { ...o, size: l.startsWith('-') ? size - 3 : size, bold: !l.startsWith('-') })).join('');
};
/** An arrow through the points given. */
export const arrow = (pts: [number, number][], o: { both?: boolean; ink?: Tone; dash?: boolean; plain?: boolean } = {}) => {
  const c = C[o.ink ?? 'line'];
  const tip = (a: [number, number], b: [number, number]) => {
    const t = Math.atan2(b[1] - a[1], b[0] - a[0]);
    const p = (d: number) => `${(b[0] - 14 * Math.cos(t + d)).toFixed(1)} ${(b[1] - 14 * Math.sin(t + d)).toFixed(1)}`;
    return `<path d="M${b[0]} ${b[1]}L${p(0.45)}L${p(-0.45)}Z" fill="${c}"/>`;
  };
  return `<path d="M${pts.map((p) => p.join(' ')).join('L')}" fill="none" stroke="${c}" stroke-width="4" stroke-linejoin="round"${o.dash ? ' stroke-dasharray="9 8"' : ''}/>`
    + (o.plain ? '' : tip(pts[pts.length - 2], pts[pts.length - 1])) + (o.both ? tip(pts[1], pts[0]) : '');
};
export const path = (d: string, stroke: Tone = 'ink', width = 4, fill: Tone | 'none' = 'none') => `<path d="${d}" fill="${fill === 'none' ? 'none' : C[fill]}" stroke="${C[stroke]}" stroke-width="${width}" stroke-linejoin="round" stroke-linecap="round"/>`;
export const dot = (x: number, y: number, r: number, fill: Tone = 'blue', stroke?: Tone) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${C[fill]}"${stroke ? ` stroke="${C[stroke]}" stroke-width="4"` : ''}/>`;
const g = (x: number, y: number, s: number, inner: string) => `<g transform="translate(${x} ${y}) scale(${s})">${inner}</g>`;

/** Icons, about 80 wide, drawn around their centre. */
export const icon: Record<string, (x: number, y: number, s?: number) => string> = {
  laptop: (x, y, s = 1) => g(x, y, s, `<rect x="-34" y="-28" width="68" height="44" rx="5" fill="#fff" stroke="${C.ink}" stroke-width="5"/><path d="M-46 26H46L38 16H-38Z" fill="${C.ink}"/>`),
  desktop: (x, y, s = 1) => g(x, y, s, `<rect x="-36" y="-32" width="72" height="46" rx="5" fill="#fff" stroke="${C.ink}" stroke-width="5"/><path d="M0 14V28M-18 28H18" stroke="${C.ink}" stroke-width="6" stroke-linecap="round"/>`),
  server: (x, y, s = 1) => g(x, y, s, [-30, -8, 14].map((d) => `<rect x="-30" y="${d}" width="60" height="19" rx="4" fill="#fff" stroke="${C.ink}" stroke-width="4"/><circle cx="-18" cy="${d + 9.5}" r="3.5" fill="${C.green}"/><path d="M-4 ${d + 9.5}H20" stroke="${C.ink}" stroke-width="3"/>`).join('')),
  phone: (x, y, s = 1) => g(x, y, s, `<rect x="-19" y="-34" width="38" height="68" rx="7" fill="#fff" stroke="${C.ink}" stroke-width="5"/><path d="M-6 24H6" stroke="${C.ink}" stroke-width="4" stroke-linecap="round"/>`),
  printer: (x, y, s = 1) => g(x, y, s, `<rect x="-20" y="-32" width="40" height="22" fill="#fff" stroke="${C.ink}" stroke-width="5"/><rect x="-36" y="-12" width="72" height="30" rx="5" fill="${C.lilac}" stroke="${C.ink}" stroke-width="5"/><rect x="-22" y="8" width="44" height="24" fill="#fff" stroke="${C.ink}" stroke-width="5"/>`),
  person: (x, y, s = 1) => g(x, y, s, `<circle cx="0" cy="-16" r="15" fill="#fff" stroke="${C.ink}" stroke-width="5"/><path d="M-28 32C-28 -4 28 -4 28 32Z" fill="#fff" stroke="${C.ink}" stroke-width="5" stroke-linejoin="round"/>`),
  thief: (x, y, s = 1) => g(x, y, s, `<circle cx="0" cy="-16" r="15" fill="${C.rose}" stroke="${C.red}" stroke-width="5"/><path d="M-15 -19H15" stroke="${C.red}" stroke-width="9"/><path d="M-28 32C-28 -4 28 -4 28 32Z" fill="${C.rose}" stroke="${C.red}" stroke-width="5" stroke-linejoin="round"/>`),
  file: (x, y, s = 1) => g(x, y, s, `<path d="M-22 -32H8L24 -16V32H-22Z" fill="#fff" stroke="${C.ink}" stroke-width="5" stroke-linejoin="round"/><path d="M-10 -4H12M-10 8H12M-10 20H4" stroke="${C.grey}" stroke-width="4"/>`),
  lock: (x, y, s = 1) => g(x, y, s, `<path d="M-14 -4V-16A14 14 0 0 1 14 -16V-4" fill="none" stroke="${C.ink}" stroke-width="6"/><rect x="-24" y="-6" width="48" height="36" rx="6" fill="${C.sun}" stroke="${C.ink}" stroke-width="5"/><circle cx="0" cy="10" r="5" fill="${C.ink}"/>`),
  router: (x, y, s = 1) => g(x, y, s, `<path d="M-22 0V-28M22 0V-28" stroke="${C.ink}" stroke-width="5" stroke-linecap="round"/><rect x="-38" y="-2" width="76" height="28" rx="7" fill="${C.sun}" stroke="${C.ink}" stroke-width="5"/><circle cx="-20" cy="12" r="4" fill="${C.green}"/><circle cx="-6" cy="12" r="4" fill="${C.green}"/>`),
  wap: (x, y, s = 1) => g(x, y, s, `<rect x="-30" y="8" width="60" height="20" rx="8" fill="${C.mint}" stroke="${C.ink}" stroke-width="5"/><path d="M-9 -4A13 13 0 0 1 9 -4M-19 -14A28 28 0 0 1 19 -14M-29 -25A44 44 0 0 1 29 -25" fill="none" stroke="${C.line}" stroke-width="5" stroke-linecap="round"/>`),
  cloud: (x, y, s = 1) => g(x, y, s, `<path d="M-34 24A20 20 0 0 1 -32 -14A28 28 0 0 1 20 -20A22 22 0 0 1 32 24Z" fill="#fff" stroke="${C.ink}" stroke-width="5" stroke-linejoin="round"/>`),
  washer: (x, y, s = 1) => g(x, y, s, `<rect x="-34" y="-36" width="68" height="74" rx="7" fill="#fff" stroke="${C.ink}" stroke-width="5"/><circle cx="0" cy="8" r="20" fill="${C.blue}" stroke="${C.ink}" stroke-width="5"/><circle cx="22" cy="-24" r="4" fill="${C.red}"/><path d="M-24 -24H4" stroke="${C.ink}" stroke-width="4"/>`),
  lights: (x, y, s = 1) => g(x, y, s, `<rect x="-20" y="-40" width="40" height="80" rx="10" fill="${C.ink}"/><circle cx="0" cy="-24" r="9" fill="#e5484d"/><circle cx="0" cy="0" r="9" fill="#f5b700"/><circle cx="0" cy="24" r="9" fill="#2fb67c"/>`),
  car: (x, y, s = 1) => g(x, y, s, `<path d="M-46 14V-2L-28 -6L-16 -26H16L30 -6L46 0V14Z" fill="${C.lilac}" stroke="${C.ink}" stroke-width="5" stroke-linejoin="round"/><circle cx="-24" cy="16" r="10" fill="#fff" stroke="${C.ink}" stroke-width="6"/><circle cx="24" cy="16" r="10" fill="#fff" stroke="${C.ink}" stroke-width="6"/>`),
  thermostat: (x, y, s = 1) => g(x, y, s, `<circle cx="0" cy="0" r="36" fill="#fff" stroke="${C.ink}" stroke-width="6"/>${text(0, 9, '19°', { size: 24 })}`),
  tick: (x, y, s = 1) => g(x, y, s, `<circle r="17" fill="${C.green}"/><path d="M-8 0L-2 7L9 -7" fill="none" stroke="#fff" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>`),
  cross: (x, y, s = 1) => g(x, y, s, `<circle r="17" fill="${C.red}"/><path d="M-7 -7L7 7M7 -7L-7 7" stroke="#fff" stroke-width="5" stroke-linecap="round"/>`),
};
export const svg = (h: number, ...parts: string[]) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 720 ${h}" width="720" height="${h}" font-family="DejaVu Sans, Verdana, sans-serif"><rect width="720" height="${h}" rx="14" fill="${C.bg}"/>${parts.join('')}</svg>\n`;
/** Boxes in a row with arrows between them. */
export const flow = (y: number, h: number, items: (string | string[])[], fills: Tone[] = ['blue', 'lilac', 'mint'], size = 20) => {
  const gap = 46, w = (690 - gap * (items.length - 1)) / items.length;
  return items.map((t, i) => { const x = 15 + i * (w + gap); return box(x, y, w, h, t, { fill: fills[i % fills.length], size }) + (i ? arrow([[x - gap + 5, y + h / 2], [x - 5, y + h / 2]]) : ''); }).join('');
};
/** A row of cells, such as the bits of a number. */
export const cells = (x: number, y: number, w: number, h: number, list: (string | number)[], fill: Tone | ((i: number) => Tone) = 'white', size = 24) =>
  list.map((t, i) => box(x + i * w, y, w - 4, h, String(t), { fill: typeof fill === 'function' ? fill(i) : fill, stroke: 'grey', size, r: 6 })).join('');
