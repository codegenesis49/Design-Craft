// The three types of mind map OCR names, each with a shape of its own:
// a library map is a plain mind map of circles, a presentation map opens out
// under its title like a website menu, and a tunnel timeline has the outcome
// in the middle with a path on each leg, like a spider.
import { INK, arrow, lines, sheet, text, wrap, type Drawing } from './kit';

const TONES = [['#e3ecff', '#3452b5'], ['#dff5ea', '#14764f'], ['#fff0d2', '#8f5b0c'], ['#fbe2ea', '#a82850'], ['#ece4fb', '#6a3ab8'], ['#dcf3f7', '#0b6f8c']] as const;
const inside = (x: number, y: number, words: string, width: number, size: number, o: { bold?: boolean; fill?: string } = {}) => {
  const rows = wrap(words, width, size);
  return lines(x, y - ((rows.length - 1) * size * 1.2) / 2 + size * 0.36, rows, { size, gap: size * 1.2, ...o });
};
const circle = (x: number, y: number, r: number, words: string, o: { fill: string; line: string; size: number; bold?: boolean; ink?: string; width?: number }) =>
  `<circle cx="${x}" cy="${y}" r="${r}" fill="${o.fill}" stroke="${o.line}" stroke-width="${o.width ?? 2.5}"/>${inside(x, y, words, r * 1.8, o.size, { bold: o.bold, fill: o.ink ?? INK })}`;
const box = (x: number, y: number, w: number, h: number, words: string, o: { fill: string; line: string; size: number; bold?: boolean; ink?: string; round?: number }) =>
  `<rect x="${x - w / 2}" y="${y - h / 2}" width="${w}" height="${h}" rx="${o.round ?? 6}" fill="${o.fill}" stroke="${o.line}" stroke-width="2"/>${inside(x, y, words, w - 8, o.size, { bold: o.bold, fill: o.ink ?? INK })}`;

export type Group = [name: string, items: string[]];
const said = (groups: Group[]) => groups.map(([g, l]) => `${g} (${l.join(', ')})`).join('; ');

/** Up to four groups with two details each, all in circles. */
export function libraryMap(o: { title: string; centre: string; groups: Group[] }): Drawing {
  const W = 760, H = 470, cx = 380, cy = 235;
  let under = '', over = '';
  o.groups.slice(0, 4).forEach(([name, items], i) => {
    const [soft, dark] = TONES[i];
    const dx = i % 3 ? 1 : -1, dy = i < 2 ? -1 : 1;
    const x = cx + dx * 158, y = cy + dy * 112;
    under += `<path d="M${cx} ${cy}L${x} ${y}" stroke="${dark}" stroke-width="4"/>`;
    items.slice(0, 2).forEach((t, k) => {
      const sx = x + dx * (k ? 126 : 112), sy = y + dy * (k ? -48 : 66);
      const [ax, ay] = k ? [x + dx * 134, y + dy * -34] : [sx, y + dy * 58];
      under += `<path d="M${x} ${y}L${ax} ${ay}" stroke="${dark}" stroke-width="2.5"/>`;
      over += circle(ax, ay, 42, t, { fill: '#fff', line: dark, size: 12, width: 2 });
    });
    over += circle(x, y, 54, name, { fill: soft, line: dark, size: 14, bold: true });
  });
  return {
    title: o.title,
    alt: `Mind map drawn with circles. The circle in the centre says ${o.centre}. Lines join it to ${o.groups.length} groups, and each group is joined to its details: ${said(o.groups)}.`,
    svg: sheet(W, H, under + circle(cx, cy, 72, o.centre, { fill: INK, line: INK, ink: '#fff', size: 16, bold: true }) + over),
  };
}

/** The title on top and numbered sections in a row, each opening downwards. */
export function presentationMap(o: { title: string; centre: string; groups: Group[] }): Drawing {
  const n = o.groups.length, W = 760, gap = 14, w = (W - 40 - gap * (n - 1)) / n, H = 390;
  const at = (i: number) => 20 + w / 2 + i * (w + gap);
  const line = (d: string, c: string, s = 3) => `<path d="${d}" fill="none" stroke="${c}" stroke-width="${s}"/>`;
  let body = line(`M380 70V112M${at(0)} 112H${at(n - 1)}`, INK);
  o.groups.forEach(([name, items], i) => {
    const [soft, dark] = TONES[i % TONES.length];
    const x = at(i);
    body += line(`M${x} 112V150`, INK) + line(`M${x} 190V${262 + (items.length - 1) * 70}`, dark, 2.5);
    body += box(x, 176, w, 56, name, { fill: dark, line: dark, ink: '#fff', size: 14, bold: true });
    body += `<circle cx="${x}" cy="140" r="15" fill="#fff" stroke="${dark}" stroke-width="2.5"/>${text(x, 145.5, String(i + 1), { size: 15, bold: true, fill: dark })}`;
    items.forEach((t, k) => { body += box(x, 254 + k * 70, w - 10, 50, t, { fill: soft, line: dark, size: 12.5 }); });
  });
  return {
    title: o.title,
    alt: `Mind map set out like the menu of a website. The title at the top says ${o.centre}. ${n} numbered sections are in a row under it, and each one opens downwards: ${o.groups.map(([g, l], i) => `${i + 1} ${g} (${l.join(', ')})`).join('; ')}.`,
    svg: sheet(W, H, body + box(380, 46, 420, 56, o.centre, { fill: INK, line: INK, ink: '#fff', size: 19, bold: true, round: 10 })),
  };
}

/** The outcome in the middle and six legs. Each leg is one path towards it. */
export function tunnelMap(o: { title: string; goal: string; paths: Group[] }): Drawing {
  const W = 920, H = 460, cx = 460, cy = 230;
  let legs = '', nodes = '';
  o.paths.slice(0, 6).forEach(([name, steps], i) => {
    const [soft, dark] = TONES[i];
    const dir = i < 3 ? -1 : 1, row = (i % 3) - 1;
    // Out from the body, up to a knee, then down to the foot.
    const X = (d: number) => cx + dir * d;
    const [p, a, b] = row ? [[136, 108], [262, 172], [396, 108]].map(([x, y]) => [X(x), cy + row * y]) : [[176, 0], [292, 0], [404, 0]].map(([x]) => [X(x), cy]);
    const start = row ? [X(62), cy + row * 44] : [X(110), cy];
    legs += `<path d="M${b[0]} ${b[1]}L${a[0]} ${a[1]}L${p[0]} ${p[1]}" fill="none" stroke="${dark}" stroke-width="5" stroke-linejoin="round"/>` + arrow(`M${p[0]} ${p[1]}L${start[0]} ${start[1]}`, { width: 2.6, colour: dark });
    nodes += box(b[0], b[1], 98, 52, steps[0], { fill: '#fff', line: dark, size: 11.5 }) + box(a[0], a[1], row ? 106 : 92, 52, steps[1], { fill: '#fff', line: dark, size: 11.5 });
    nodes += box(p[0], p[1], 84, 34, name, { fill: soft, line: dark, size: 13, bold: true, round: 17 });
  });
  return {
    title: o.title,
    alt: `Mind map with a body and legs. The outcome is in the centre: ${o.goal}. ${o.paths.length} legs come out of it. Each leg is a path of actions that leads in to the outcome: ${o.paths.map(([g, l]) => `${g}: ${l.join(', then ')}`).join('; ')}.`,
    svg: sheet(W, H, legs + `<ellipse cx="${cx}" cy="${cy}" rx="104" ry="58" fill="#c92a3e" stroke="#8d1626" stroke-width="4"/>${inside(cx, cy, o.goal, 176, 16, { bold: true, fill: '#fff' })}` + nodes),
  };
}

/** The examples used in the lessons, in DesignCraft and in the questions. A
 *  question asks which type each one is, so the title and alt never say. */
export const mapExamples = {
  library: libraryMap({ title: 'Mind map: healthy eating website', centre: 'Healthy eating website', groups: [
    ['Food groups', ['Fruit and veg', 'Protein']], ['Recipes', ['Breakfast', 'Packed lunch']], ['Allergies', ['Nuts', 'Gluten']], ['Vitamins', ['Vitamin C', 'Vitamin D']],
  ] }),
  presentation: presentationMap({ title: 'Mind map: recycling talk', centre: 'Recycling at our school', groups: [
    ['Welcome', ['Who we are', 'Our aim']], ['The problem', ['40 bags a week', 'What it costs']], ['Our results', ['Waste cut by half', 'Money saved']], ['Join in', ['Sort your litter', 'Join the team']], ['Questions', ['Ask us anything', 'How to reach us']],
  ] }),
  tunnel: tunnelMap({ title: 'Mind map: school app plan', goal: 'School app launched by 1 July', paths: [
    ['Content', ['Jan: ask pupils', 'Mar: write the pages']], ['Design', ['Feb: sketch screens', 'Mar: pick colours']], ['Build', ['Apr: code the screens', 'May: fix the errors']],
    ['Test', ['May: plan the tests', 'June: try with Year 7']], ['Train', ['May: write a guide', 'June: show staff']], ['Share', ['May: make posters', 'June: tell parents']],
  ] }),
};
