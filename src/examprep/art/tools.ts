// Mind maps, flowcharts and wireframes for the diagram library.
import { INK, arrow, badge, lines, pointer, sheet, text, wrap, type Drawing } from './kit';

// ------------------------------------------------------------- mind maps

const node = (x: number, y: number, w: number, h: number, words: string, o: { fill: string; line: string; size?: number; bold?: boolean; round?: number; ink?: string; width?: number }) => {
  const size = o.size ?? 13;
  const rows = wrap(words, w - 10, size);
  return `<rect x="${x - w / 2}" y="${y - h / 2}" width="${w}" height="${h}" rx="${o.round ?? 8}" fill="${o.fill}" stroke="${o.line}" stroke-width="${o.width ?? 2}"/>${lines(x, y - ((rows.length - 1) * size * 1.2) / 2 + size * 0.36, rows, { size, bold: o.bold, fill: o.ink ?? INK, gap: size * 1.2 })}`;
};
const TONES = [['#e3ecff', '#3452b5'], ['#dff5ea', '#14764f'], ['#fff0d2', '#a86d12'], ['#fbe2ea', '#a82850'], ['#ece4fb', '#6a3ab8'], ['#dcf3f7', '#0b6f8c']] as const;

/** Many categories, each holding its own list: for sorting information. */
export function categoryMap(o: { centre: string; groups: [string, string[]][]; title: string }): Drawing {
  const W = 760, n = o.groups.length;
  const left = o.groups.slice(0, Math.ceil(n / 2)), right = o.groups.slice(Math.ceil(n / 2));
  const rowH = 32, gap = 20;
  const height = (g: typeof left) => g.reduce((s, [, l]) => s + l.length * rowH + gap, -gap);
  const H = Math.max(height(left), height(right)) + 44;
  let links = '', nodes = '';
  const side = (list: typeof left, dir: -1 | 1, base: number) => {
    let y = (H - height(list)) / 2;
    list.forEach(([name, items], i) => {
      const [soft, dark] = TONES[(base + i) % TONES.length];
      const mid = y + (items.length * rowH) / 2;
      const mx = 380 + dir * 168, sx = 380 + dir * 298;
      links += `<path d="M380 ${H / 2}C${380 + dir * 90} ${H / 2} ${380 + dir * 60} ${mid} ${mx - dir * 54} ${mid}" fill="none" stroke="${dark}" stroke-width="4"/>`;
      items.forEach((t, k) => {
        const yy = y + rowH / 2 + k * rowH;
        links += `<path d="M${mx + dir * 54} ${mid}C${mx + dir * 72} ${mid} ${mx + dir * 60} ${yy} ${sx - dir * 66} ${yy}" fill="none" stroke="${dark}" stroke-width="1.800"/>`;
        nodes += node(sx, yy, 132, 25, t, { fill: '#fff', line: dark, size: 11.5, round: 5, width: 1.2 });
      });
      nodes += node(mx, mid, 108, 38, name, { fill: soft, line: dark, size: 13, bold: true });
      y += items.length * rowH + gap;
    });
  };
  side(left, -1, 0);
  side(right, 1, left.length);
  return {
    title: o.title,
    alt: `Mind map. The centre says ${o.centre}. ${n} branches group the details: ${o.groups.map(([g, l]) => `${g} (${l.join(', ')})`).join('; ')}.`,
    svg: sheet(W, H, links + node(380, H / 2, 142, 74, o.centre, { fill: INK, line: INK, ink: '#fff', size: 16, bold: true, round: 34 }) + nodes),
  };
}

const ICONS: Record<string, string> = {
  hello: '<circle r="13" fill="#ffd94a" stroke="#1d2440" stroke-width="2"/><circle cx="-5" cy="-3" r="1.800"/><circle cx="5" cy="-3" r="1.800"/><path d="M-6 3q6 7 12 0" fill="none" stroke="#1d2440" stroke-width="2"/>',
  bin: '<path d="M-10 -8h20l-3 22h-14z" fill="#7bc47f" stroke="#1d2440" stroke-width="2"/><path d="M-13 -9h26M-4 -13h8" stroke="#1d2440" stroke-width="3"/>',
  chart: '<path d="M-13 13V-13M-13 13H14" stroke="#1d2440" stroke-width="2.500" fill="none"/><path d="M-8 12v-8h5v8zM0 12v-15h5v15zM8 12v-21h5v21z" fill="#3452b5"/>',
  hands: '<path d="M0 -12l4 8l9 1l-6 6l2 9l-9 -4l-9 4l2 -9l-6 -6l9 -1z" fill="#ff9a5c" stroke="#1d2440" stroke-width="2"/>',
  question: '<circle r="13" fill="#e3ecff" stroke="#1d2440" stroke-width="2"/><path d="M-4 -4a4.500 4.500 0 1 1 5 5v2" fill="none" stroke="#1d2440" stroke-width="2.500"/><circle cx="1" cy="8" r="1.700"/>',
};
/** A few big points in the order they will be spoken, with pictures. */
export function talkMap(o: { centre: string; points: [string, string, string][]; title: string }): Drawing {
  const W = 760, H = 450, cx = 380, cy = 225;
  const places: [number, number][] = [[380, 62], [628, 146], [574, 366], [186, 366], [132, 146]];
  const body = o.points.map(([name, detail, icon], i) => {
    const [x, y] = places[i];
    const [soft, dark] = TONES[(i * 2) % 5];
    const next = i < o.points.length - 1 ? [
      'M486 62Q590 62 622 98', 'M640 192Q646 280 606 322', 'M466 384Q380 410 296 384', 'M150 322Q112 270 124 194',
    ][i] : '';
    return `<path d="M${cx} ${cy}L${x} ${y}" stroke="${dark}" stroke-width="7" stroke-linecap="round"/>` +
      `<g><rect x="${x - 104}" y="${y - 42}" width="208" height="84" rx="22" fill="${soft}" stroke="${dark}" stroke-width="3"/>` +
      `<circle cx="${x - 100}" cy="${y - 36}" r="15" fill="${dark}"/>${text(x - 100, y - 30.5, String(i + 1), { size: 16, bold: true, fill: '#fff' })}` +
      `<g transform="translate(${x - 72} ${y + 4}) scale(1.350)">${ICONS[icon]}</g>${text(x + 24, y - 6, name, { size: 16, bold: true })}${text(x + 24, y + 17, detail, { size: 12 })}</g>` +
      (next ? arrow(next, { width: 2.4, dash: '3 5' }) : '');
  }).join('');
  return {
    title: o.title,
    alt: `Mind map. The centre says ${o.centre}. Five large numbered branches with pictures go clockwise, joined by dotted arrows: ${o.points.map(([a, b], i) => `${i + 1} ${a}, ${b}`).join('; ')}.`,
    svg: sheet(W, H, body + node(cx, cy, 176, 92, o.centre, { fill: '#ffd94a', line: INK, size: 18, bold: true, round: 46, width: 3 })),
  };
}

/** The goal in the middle and paths of dated steps leading in to it. */
export function goalMap(o: { goal: string; paths: [string, [string, string][]][]; title: string }): Drawing {
  const W = 760, H = 430, cx = 380, cy = 215;
  const body = o.paths.map(([name, steps], i) => {
    const dir = i % 2 ? 1 : -1;
    const y = i < 2 ? 92 : 338;
    const [soft, dark] = TONES[[0, 1, 2, 3][i]];
    const xs = [cx + dir * 306, cx + dir * 190, cx + dir * 74];
    const cards = steps.map(([when, what], k) =>
      `<rect x="${xs[k] - 50}" y="${y - 32}" width="100" height="64" rx="7" fill="${soft}" stroke="${dark}" stroke-width="2"/><path d="M${xs[k] - 50} ${y - 14}h100" stroke="${dark}"/>${text(xs[k], y - 18.5, when, { size: 11, bold: true, fill: dark })}${(() => { const r = wrap(what, 94, 11); return lines(xs[k], y + (r.length > 2 ? 0 : r.length > 1 ? 5 : 12), r, { size: 11, gap: 13 }); })()}` +
      (k < 2 ? arrow(`M${xs[k] - dir * 51} ${y}H${xs[k + 1] + dir * 53}`, { width: 2.6 }) : '')).join('');
    const into = arrow(`M${xs[2]} ${y + (i < 2 ? 34 : -34)}V${cy + (i < 2 ? -49 : 49)}`, { width: 4 });
    return cards + into + text(cx + dir * 356, y + (i < 2 ? -46 : 54), name, { size: 14, bold: true, fill: dark, anchor: dir < 0 ? 'start' : 'end' });
  }).join('');
  return {
    title: o.title,
    alt: `Mind map. The centre is an outcome: ${o.goal}. Four paths of dated steps lead in to it with arrows: ${o.paths.map(([n, s]) => `${n}: ${s.map(([a, b]) => `${a} ${b}`).join(', then ')}`).join('; ')}.`,
    svg: sheet(W, H, body + node(cx, cy, 250, 90, o.goal, { fill: '#e23b4e', line: '#8d1626', ink: '#fff', size: 17, bold: true, round: 45, width: 4 })),
  };
}

export type Branch = { name: string; subs: string[] };
/** A small radial map with room for letters, gaps and mistakes. */
export function ideaMap(o: { centre: string; branches: Branch[]; title: string; letters?: Record<string, string>; blank?: Record<string, string>; alt?: string }): Drawing {
  const W = 760, H = 420, cx = 380, cy = 210;
  const spots: [number, number, -1 | 1, -1 | 1][] = [[226, 100, -1, -1], [534, 100, 1, -1], [534, 320, 1, 1], [226, 320, -1, 1]];
  let links = '', nodes = '', marks = '';
  const name = (t: string) => (o.blank?.[t] ? `gap ${o.blank[t]}` : t);
  const put = (t: string, x: number, y: number, w: number, h: number, style: Parameters<typeof node>[5]) => {
    const gap = o.blank?.[t];
    nodes += gap ? `<rect x="${x - w / 2}" y="${y - h / 2}" width="${w}" height="${h}" rx="${style.round ?? 8}" fill="#fff" stroke="${style.line}" stroke-width="2" stroke-dasharray="6 5"/>${badge(x, y, gap, 13)}` : node(x, y, w, h, t, style);
    const letter = o.letters?.[t];
    if (!letter) return;
    const dx = x < cx ? -1 : 1, dy = y < cy ? -1 : 1;
    if (t === o.centre) marks += pointer(x - w / 2 - 66, y, letter, x - w / 2, y);
    else if (o.branches.some((b) => b.name === t)) marks += pointer(x + dx * 40, y - dy * 62, letter, x + dx * 40, y - (dy * h) / 2);
    // The outer detail has room above or below it, the inner one beside it.
    else if (Math.abs(x - cx) > 200) marks += pointer(x + dx * 36, y + dy * 54, letter, x + dx * 36, y + (dy * h) / 2);
    else marks += pointer(x + dx * (w / 2 + 52), y, letter, x + (dx * w) / 2, y);
  };
  o.branches.forEach((b, i) => {
    const [x, y, dx, dy] = spots[i];
    const [soft, dark] = TONES[i];
    links += `<path d="M${cx} ${cy}L${x} ${y}" stroke="${dark}" stroke-width="4"/>`;
    b.subs.forEach((s, k) => {
      const sx = x + dx * (b.subs.length > 2 && k === 1 ? 144 : k === 0 ? 144 : -14), sy = y + dy * (k === 0 ? 12 : 66) - (b.subs.length === 1 ? dy * 24 : 0);
      links += `<path d="M${x} ${y}L${sx} ${sy}" stroke="${dark}" stroke-width="1.800"/>`;
      put(s, sx, sy, 128, wrap(s, 118, 12).length > 1 ? 38 : 28, { fill: '#fff', line: dark, size: 12, round: 14, width: 1.4 });
    });
    put(b.name, x, y, 124, 40, { fill: soft, line: dark, size: 14, bold: true });
  });
  if (o.letters?.line) marks += pointer(592, 196, o.letters.line, 466, 148.5, 'M431 173.5L501 123.5');
  put(o.centre, cx, cy, 176, 66, { fill: INK, line: INK, ink: '#fff', size: 16, bold: true, round: 33 });
  const lettered = Object.entries(o.letters ?? {}).map(([t, l]) => (t === 'line' ? `${l} marks a line from the centre` : `${l} marks ${t}`));
  return {
    title: o.title,
    alt: o.alt ?? `Mind map. Centre: ${name(o.centre)}. Branches: ${o.branches.map((b) => `${name(b.name)} (${b.subs.map(name).join(', ')})`).join('; ')}.${lettered.length ? ` ${lettered.join('; ')}.` : ''}`,
    svg: sheet(W, H, links + nodes + marks),
  };
}

// ------------------------------------------------------------ flowcharts

type Shape = 'end' | 'process' | 'decision' | 'io' | 'gap';
export type Step = { id: string; shape: Shape; x: number; y: number; words: string; letter?: string };
export type Link = { from: string; to: string; label?: string; via?: string; at?: [number, number]; plain?: boolean };
const SHAPE: Record<Shape, string> = { end: 'rounded box', process: 'rectangle', decision: 'diamond', io: 'parallelogram', gap: 'empty dashed box' };
const box = (s: Step) => (s.shape === 'decision' ? [160, 92] : s.shape === 'end' ? [110, 40] : [164, 48]);
export function flowchart(o: { title: string; w: number; h: number; steps: Step[]; links: Link[]; note?: string }): Drawing {
  const by = new Map(o.steps.map((s) => [s.id, s]));
  const shapes = o.steps.map((s) => {
    const [w, h] = box(s);
    const { x, y } = s;
    const st = `fill="${{ end: '#dff5ea', process: '#e3ecff', decision: '#fff0d2', io: '#ece4fb', gap: '#fff' }[s.shape]}" stroke="${INK}" stroke-width="2"${s.shape === 'gap' ? ' stroke-dasharray="6 5"' : ''}`;
    const form = s.shape === 'end' ? `<rect x="${x - w / 2}" y="${y - h / 2}" width="${w}" height="${h}" rx="${h / 2}" ${st}/>`
      : s.shape === 'decision' ? `<path d="M${x} ${y - h / 2}L${x + w / 2} ${y}L${x} ${y + h / 2}L${x - w / 2} ${y}z" ${st}/>`
      : s.shape === 'io' ? `<path d="M${x - w / 2 + 14} ${y - h / 2}H${x + w / 2 + 6}L${x + w / 2 - 14} ${y + h / 2}H${x - w / 2 - 6}z" ${st}/>`
      : `<rect x="${x - w / 2}" y="${y - h / 2}" width="${w}" height="${h}" ${st}/>`;
    const rows = wrap(s.words, s.shape === 'decision' ? 104 : w - 20, 12.5);
    return form + lines(x, y + 4.5 - ((rows.length - 1) * 15) / 2, rows, { size: 12.5, gap: 15 }) + (s.letter ? pointer(x - w / 2 - 52, y, s.letter, x - w / 2 + (s.shape === 'io' ? 4 : 0), y) : '');
  }).join('');
  const paths = o.links.map((l) => {
    const a = by.get(l.from)!, b = by.get(l.to)!;
    const [aw, ah] = box(a), [bw, bh] = box(b);
    let d = l.via, mark = l.at;
    if (!d) {
      if (Math.abs(a.x - b.x) < 2) {
        const down = b.y > a.y ? 1 : -1;
        d = `M${a.x} ${a.y + (down * ah) / 2}V${b.y - (down * bh) / 2 - down}`;
        mark ??= [a.x + 18, a.y + down * (ah / 2 + 16)];
      } else {
        const right = b.x > a.x ? 1 : -1;
        if (Math.abs(a.y - b.y) < 2) d = `M${a.x + (right * aw) / 2} ${a.y}H${b.x - right * (bw / 2 + (b.shape === 'io' ? -3 : 1))}`;
        else d = `M${a.x + (right * aw) / 2} ${a.y}H${b.x}V${b.y + (b.y > a.y ? -1 : 1) * (bh / 2 + 1)}`;
        mark ??= [a.x + right * (aw / 2 + 18), a.y - 9];
      }
    }
    return (l.plain ? `<path d="${d}" fill="none" stroke="${INK}" stroke-width="2"/>` : arrow(d, { width: 2 })) + (l.label ? text(mark![0], mark![1], l.label, { size: 13, bold: true }) : '');
  }).join('');
  return {
    title: o.title,
    alt: `Flowchart. ${o.steps.map((s) => `${s.letter ? s.letter + ', ' : ''}${SHAPE[s.shape]}${s.words ? ': ' + s.words : ''}`).join('; ')}. Routes: ${o.links.map((l) => `${by.get(l.from)!.words || 'gap'} ${l.plain ? 'joined with no arrow to' : 'to'} ${by.get(l.to)!.words || 'gap'}${l.label ? ` (${l.label})` : ''}`).join('; ')}.${o.note ? ' ' + o.note : ''}`,
    svg: sheet(o.w, o.h, paths + shapes),
  };
}
/** The six symbols, lettered. */
export function symbols(letters: Partial<Record<Shape | 'arrow', string>>): Drawing {
  const all: [Shape | 'arrow', string][] = [['end', 'rounded box'], ['process', 'rectangle'], ['decision', 'diamond'], ['io', 'parallelogram'], ['arrow', 'arrow']];
  const st = `fill="#fff" stroke="${INK}" stroke-width="2.500"`;
  const art = { end: `<rect x="-52" y="-21" width="104" height="42" rx="21" ${st}/>`, process: `<rect x="-52" y="-24" width="104" height="48" ${st}/>`, decision: `<path d="M0 -36L56 0L0 36L-56 0z" ${st}/>`, io: `<path d="M-38 -24H60L38 24H-60z" ${st}/>`, arrow: arrow('M-50 0H50', { width: 3 }), gap: '' };
  const list = all.filter(([k]) => letters[k]);
  const w = list.length * 148 + 12;
  return {
    title: 'Flowchart symbols', alt: 'Flowchart symbols. ' + list.map(([k, d]) => `${letters[k]}: ${d}`).join('; ') + '.',
    svg: sheet(w, 150, list.map(([k], i) => `<g transform="translate(${80 + i * 148} 92)">${art[k]}</g>${badge(80 + i * 148, 28, letters[k]!, 14)}`).join('')),
  };
}

// ------------------------------------------------------------ wireframes
// Grey, no pictures, no colour: easy to tell from a visualisation diagram.

const G = '#5b6272', L = '#c6cad3';
const cross = (x: number, y: number, w: number, h: number) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="#f1f2f4" stroke="${G}" stroke-width="1.600"/><path d="M${x} ${y}L${x + w} ${y + h}M${x + w} ${y}L${x} ${y + h}" stroke="${G}" stroke-width="1.200"/>`;
const bars = (x: number, y: number, w: number, n: number) => Array.from({ length: n }, (_, i) => `<rect x="${x}" y="${y + i * 13}" width="${i === n - 1 && n > 1 ? w * 0.6 : w}" height="6" rx="3" fill="${L}"/>`).join('');
const button = (x: number, y: number, w: number, words: string, h = 26) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="7" fill="#fff" stroke="${G}" stroke-width="2"/>${text(x + w / 2, y + h / 2 + 4.5, words, { size: 12, fill: G, bold: true })}`;
const field = (x: number, y: number, w: number, words: string) => `${text(x, y - 5, words, { size: 11.5, fill: G, anchor: 'start' })}<rect x="${x}" y="${y}" width="${w}" height="24" fill="#fff" stroke="${G}" stroke-width="1.500"/>`;
export type WirePart = 'logo' | 'nav' | 'search' | 'image' | 'title' | 'text' | 'products' | 'basket' | 'button' | 'footer';
/** A shop home page. Leave parts out, or letter them. */
export function shopWireframe(o: { title: string; without?: WirePart[]; letters?: Partial<Record<WirePart, string>>; notes?: boolean }): Drawing {
  const on = (p: WirePart) => !o.without?.includes(p);
  const X = 130;
  const parts: Record<WirePart, [string, number, number, string]> = {
    logo: [cross(X + 14, 48, 70, 44) , X, 56, 'crossed box at the top left'],
    search: [`<rect x="${X + 110}" y="58" width="230" height="26" rx="13" fill="#fff" stroke="${G}" stroke-width="1.800"/>${text(X + 124, 76, 'Search', { size: 12, fill: G, anchor: 'start' })}<circle cx="${X + 318}" cy="69" r="6" fill="none" stroke="${G}" stroke-width="2"/><path d="M${X + 322} 74l6 6" stroke="${G}" stroke-width="2"/>`, X + 225, 46, 'long rounded box with a magnifying glass'],
    basket: [`<path d="M${X + 442} 60h7l7 20h24l5 -15h-33" fill="none" stroke="${G}" stroke-width="2"/><circle cx="${X + 459}" cy="86" r="2.600" fill="${G}"/><circle cx="${X + 476}" cy="86" r="2.600" fill="${G}"/>`, X + 500, 56, 'small trolley picture at the top right'],
    nav: [`<rect x="${X}" y="106" width="500" height="30" fill="#e6e8ec" stroke="${G}" stroke-width="1.500"/>${['Home', 'New', 'Sale', 'Help'].map((t, i) => text(X + 70 + i * 120, 126, t, { size: 13, fill: G, bold: true })).join('')}`, X, 121, 'strip across the page with four words'],
    image: [cross(X + 14, 150, 296, 118), X, 209, 'large crossed box'],
    title: [`<rect x="${X + 326}" y="154" width="150" height="13" rx="3" fill="${G}"/>`, X + 500, 160, 'thick dark bar'],
    text: [bars(X + 326, 180, 158, 4), X + 500, 196, 'four thin grey bars'],
    button: [button(X + 326, 238, 120, 'Shop now'), X + 500, 251, 'rounded box saying Shop now'],
    products: [[0, 1, 2, 3].map((i) => cross(X + 14 + i * 120, 286, 104, 70) + bars(X + 14 + i * 120, 364, 90, 2)).join(''), X, 320, 'row of four smaller crossed boxes'],
    footer: [`<rect x="${X}" y="396" width="500" height="28" fill="#e6e8ec" stroke="${G}" stroke-width="1.500"/>${text(X + 250, 415, 'Contact   Delivery   Returns', { size: 11.5, fill: G })}`, X, 410, 'strip at the bottom of the page'],
  };
  const keys = (Object.keys(parts) as WirePart[]).filter(on);
  return {
    title: o.title,
    alt: `Wireframe of an online shop page in grey with no pictures. ${keys.map((k) => `${o.letters?.[k] ? o.letters[k] + ': ' : ''}${parts[k][3]}`).join('; ')}.`,
    svg: sheet(760, 440, `<rect x="${X}" y="14" width="500" height="412" rx="8" fill="#fff" stroke="${G}" stroke-width="2.500"/><path d="M${X} 38h500" stroke="${G}" stroke-width="1.500"/><g fill="${L}"><circle cx="${X + 14}" cy="26" r="4"/><circle cx="${X + 28}" cy="26" r="4"/><circle cx="${X + 42}" cy="26" r="4"/></g>` +
      keys.map((k) => parts[k][0]).join('') +
      keys.filter((k) => o.letters?.[k]).map((k) => {
        const [, x, y] = parts[k];
        if (k === 'search') return `<path d="M${x} 24V56" stroke="${INK}" stroke-width="1.500"/>${badge(x, 24, o.letters![k]!, 13)}`;
        const l = x <= X;
        return `<path d="M${l ? 84 : 676} ${y}H${l ? (k === 'nav' || k === 'footer' ? X : X + 13) : x - (k === 'basket' ? 14 : k === 'button' ? 53 : k === 'text' ? 15 : 23)}" stroke="${INK}" stroke-width="1.500"/>${badge(l ? 70 : 690, y, o.letters![k]!, 14)}`;
      }).join('')),
  };
}
/** A booking form on a phone, right or with things wrong. */
export function phoneWireframe(o: { title: string; flawed?: boolean }): Drawing {
  const f = o.flawed;
  const X = 230;
  return {
    title: o.title,
    alt: `Wireframe of a phone screen for booking a swimming lesson, in grey. ${f ? 'There is no way to go back, the boxes to fill in have no labels, the text is squeezed against the edge and two buttons overlap.' : 'It has a back arrow and title, a crossed box for a picture, labelled boxes for name, date and time, and one wide Book lesson button.'}`,
    svg: sheet(480, 470, `<rect x="${X - 110}" y="12" width="240" height="446" rx="26" fill="#fff" stroke="${G}" stroke-width="3"/><g transform="translate(${X - 110} 0)">` + (f
      ? `<rect x="16" y="52" width="150" height="14" rx="3" fill="${G}"/>${cross(16, 80, 208, 90)}${bars(2, 184, 236, 4)}<g fill="#fff" stroke="${G}" stroke-width="1.500"><rect x="16" y="250" width="208" height="24"/><rect x="16" y="284" width="90" height="24"/><rect x="16" y="318" width="208" height="24"/></g>${button(16, 372, 130, 'Book')}${button(104, 384, 120, 'Cancel')}`
      : `<path d="M34 44l-11 11l11 11" fill="none" stroke="${G}" stroke-width="3"/><rect x="60" y="49" width="130" height="13" rx="3" fill="${G}"/><path d="M8 78h224" stroke="${G}"/>${cross(20, 92, 200, 86)}${bars(20, 190, 200, 2)}${field(20, 244, 200, 'Name')}${field(20, 294, 200, 'Date')}${field(20, 344, 200, 'Time')}${button(20, 396, 200, 'Book lesson', 34)}`) + '</g>'),
  };
}
