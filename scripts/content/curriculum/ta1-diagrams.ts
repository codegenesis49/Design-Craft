// Diagrams for TA1. Kept in the diagram library, so they can be replaced in
// Content management. Wireframes are grey with placeholders and visualisation
// diagrams are in colour, so the two are easy to tell apart.
import { arrow, badge, INK, lines, sheet, text, wrap, type Drawing } from '../../../src/examprep/art/kit';
import { flowchart, ideaMap, type Branch, type Link, type Step } from '../../../src/examprep/art/tools';

// ----------------------------------------------------------------- mind maps
const sports: Branch[] = [
  { name: 'Events', subs: ['100-metre race', 'Long jump'] },
  { name: 'Location', subs: ['School sports field', 'Map'] },
  { name: 'Competitors', subs: ['Year groups', 'Houses'] },
  { name: 'Results', subs: ['Winners', 'House points'] },
];
const CENTRE = 'Sports day website';

// ---------------------------------------------------------------- flowcharts
const club = (over: Partial<Record<string, Partial<Step>>> = {}, links?: Link[]) => ({
  w: 640, h: 660,
  steps: ([
    { id: 's', shape: 'end', x: 210, y: 34, words: 'Start' },
    { id: 'i', shape: 'io', x: 210, y: 112, words: 'Enter year group' },
    { id: 'd', shape: 'decision', x: 210, y: 220, words: 'Is it Year 9, 10 or 11?' },
    { id: 'n', shape: 'io', x: 480, y: 220, words: 'Show “Not for your year”' },
    { id: 'q', shape: 'decision', x: 210, y: 350, words: 'Is there a space?' },
    { id: 'f', shape: 'io', x: 480, y: 350, words: 'Show “Club is full”' },
    { id: 'p', shape: 'process', x: 210, y: 460, words: 'Add name to the club list' },
    { id: 'o', shape: 'io', x: 210, y: 544, words: 'Show “You have joined”' },
    { id: 'z', shape: 'end', x: 210, y: 624, words: 'End' },
  ] as Step[]).map((s) => ({ ...s, ...over[s.id] })),
  links: links ?? ([
    { from: 's', to: 'i' }, { from: 'i', to: 'd' }, { from: 'd', to: 'q', label: 'Yes' }, { from: 'd', to: 'n', label: 'No' },
    { from: 'q', to: 'p', label: 'Yes' }, { from: 'q', to: 'f', label: 'No' }, { from: 'p', to: 'o' }, { from: 'o', to: 'z' },
    { from: 'n', to: 'z', via: 'M569 220H606V624H267' }, { from: 'f', to: 'z', via: 'M480 375V624H267' },
  ] as Link[]),
});

const key = (): Drawing => {
  const st = (fill: string) => `fill="${fill}" stroke="${INK}" stroke-width="2.500"`;
  const rows: [string, string, string, string][] = [
    [`<rect x="-56" y="-20" width="112" height="40" rx="20" ${st('#dff5ea')}/>`, 'Start/End', 'Shows where the process begins or stops.', 'Start'],
    [`<path d="M-44 -22H64L44 22H-64z" ${st('#ece4fb')}/>`, 'Input/Output', 'Shows data going in or coming out.', 'Enter year group'],
    [`<rect x="-58" y="-22" width="116" height="44" ${st('#e3ecff')}/>`, 'Process', 'Shows an action that is carried out.', 'Add name to the club list'],
    [`<path d="M0 -32L62 0L0 32L-62 0z" ${st('#fff0d2')}/>`, 'Decision', 'Asks a question. Each route out has a label.', 'Is there a space?'],
    [arrow('M-56 0H56', { width: 3 }), 'Flow line', 'An arrow that shows which step is next.', 'From one symbol to the next'],
  ];
  return {
    title: 'The five flowchart symbols',
    alt: 'The five flowchart symbols. A rounded box is Start/End. A parallelogram is Input/Output. A rectangle is a Process. A diamond is a Decision. An arrow is a flow line.',
    svg: sheet(660, 430, rows.map(([art, name, what, eg], i) => {
      const y = 44 + i * 86;
      return `${i ? `<path d="M20 ${y - 43}H640" stroke="#d6dbea"/>` : ''}<g transform="translate(96 ${y})">${art}</g>${text(190, y - 16, name, { size: 17, bold: true, anchor: 'start' })}${text(190, y + 7, what, { size: 14.5, anchor: 'start' })}${text(190, y + 28, 'Example: ' + eg, { size: 13.5, anchor: 'start', fill: '#4a5272' })}`;
    }).join('')),
  };
};

// ------------------------------------------- one web page, planned two ways
const G = '#5b6272', L = '#c6cad3';
const cross = (x: number, y: number, w: number, h: number) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="#f1f2f4" stroke="${G}" stroke-width="1.6"/><path d="M${x} ${y}L${x + w} ${y + h}M${x + w} ${y}L${x} ${y + h}" stroke="${G}" stroke-width="1.2"/>`;
const bars = (x: number, y: number, w: number, n: number) => Array.from({ length: n }, (_, i) => `<rect x="${x}" y="${y + i * 12}" width="${i === n - 1 && n > 1 ? w * 0.6 : w}" height="6" rx="3" fill="${L}"/>`).join('');
const NAV = ['Home', 'Clubs', 'Book', 'Contact'];
const chrome = (line: string) => `<rect width="360" height="352" rx="8" fill="#fff" stroke="${line}" stroke-width="2.5"/><path d="M0 20H360" stroke="${line}" stroke-width="1.5"/><g fill="${L}"><circle cx="12" cy="10" r="3.5"/><circle cx="24" cy="10" r="3.5"/><circle cx="36" cy="10" r="3.5"/></g>`;
type Part = 'logo' | 'search' | 'nav' | 'image' | 'text' | 'video' | 'button';
const wirePage = (without: Part[] = []) => {
  const on = (p: Part, s: string) => (without.includes(p) ? '' : s);
  return chrome(G) +
    on('logo', cross(12, 28, 52, 34) + `<rect x="22" y="39" width="32" height="13" fill="#f1f2f4"/>` + text(38, 49, 'Logo', { size: 10.5, bold: true, fill: INK })) +
    on('search', `<rect x="196" y="33" width="152" height="24" rx="12" fill="#fff" stroke="${G}" stroke-width="1.6"/>${text(208, 49, 'Search clubs', { size: 11, fill: G, anchor: 'start' })}<circle cx="332" cy="43" r="5" fill="none" stroke="${G}" stroke-width="1.8"/><path d="M336 47l5 5" stroke="${G}" stroke-width="1.8"/>`) +
    on('nav', `<rect y="70" width="360" height="26" fill="#e6e8ec" stroke="${G}" stroke-width="1.4"/>${NAV.map((t, i) => text(48 + i * 88, 87, t, { size: 12, fill: G, bold: true })).join('')}`) +
    on('image', cross(12, 108, 200, 112) + `<rect x="68" y="154" width="88" height="20" fill="#f1f2f4"/>${text(112, 169, 'Image', { size: 12.5, fill: G, bold: true })}`) +
    on('text', `<rect x="226" y="110" width="104" height="11" rx="3" fill="${G}"/>${bars(226, 132, 122, 6)}`) +
    on('video', `<rect x="12" y="234" width="136" height="84" fill="#f1f2f4" stroke="${G}" stroke-width="1.6"/><path d="M70 262v28l24 -14z" fill="${G}"/>${text(80, 310, 'Video', { size: 11.5, fill: G, bold: true })}`) +
    on('button', `<rect x="180" y="256" width="150" height="38" rx="8" fill="#fff" stroke="${G}" stroke-width="2.2"/>${text(255, 280, 'Book a club', { size: 13.5, fill: G, bold: true })}`);
};
/** Pupils playing chess: the picture in the finished design. */
const chess = `<g transform="translate(12 108)"><rect width="200" height="112" fill="#bfe6ef"/><rect y="76" width="200" height="36" fill="#e9b872"/><g fill="#1d2440">${[0, 1, 2, 3, 4, 5].flatMap((i) => [0, 1].map((k) => `<rect x="${64 + i * 12}" y="${70 + k * 8}" width="12" height="8" fill="${(i + k) % 2 ? '#fff' : '#1d2440'}"/>`)).join('')}</g><g stroke="#1d2440" stroke-width="1.6"><circle cx="42" cy="36" r="13" fill="#8d5a3b"/><path d="M18 86Q20 52 42 52T66 86z" fill="#e8543f"/><circle cx="158" cy="36" r="13" fill="#f3c9a5"/><path d="M134 86Q136 52 158 52T182 86z" fill="#1c7c7d"/><path d="M29 32Q42 14 55 32" fill="#1d2440"/><path d="M145 34Q148 16 171 30L170 24Q158 12 146 24z" fill="#a4541c"/><rect x="88" y="54" width="8" height="15" rx="3" fill="#fff"/><rect x="108" y="52" width="8" height="17" rx="3" fill="#1d2440"/></g></g>`;
const TEAL = '#0f5e63', CORAL = '#c33d27', CREAM = '#fff8ea';
const visPage = () => `<rect width="360" height="352" rx="8" fill="${CREAM}" stroke="${INK}" stroke-width="2.5"/><path d="M0 20V8Q0 0 8 0H352Q360 0 360 8V20z" fill="#e6e8ec" stroke="${INK}" stroke-width="1.5"/><g fill="#8b93ad"><circle cx="12" cy="10" r="3.5"/><circle cx="24" cy="10" r="3.5"/><circle cx="36" cy="10" r="3.5"/></g>` +
  `<g transform="translate(14 28)"><path d="M0 0H34V18Q34 32 17 36Q0 32 0 18z" fill="${TEAL}"/>${text(17, 22, 'H', { size: 18, bold: true, fill: '#fff' })}</g>${text(58, 52, 'Hillside School', { size: 13, bold: true, fill: TEAL, anchor: 'start' })}` +
  `<rect x="208" y="33" width="140" height="24" rx="12" fill="#fff" stroke="${TEAL}" stroke-width="1.8"/>${text(220, 49, 'Search clubs', { size: 11, fill: '#4a5272', anchor: 'start' })}<circle cx="332" cy="43" r="5" fill="none" stroke="${TEAL}" stroke-width="2"/><path d="M336 47l5 5" stroke="${TEAL}" stroke-width="2"/>` +
  `<rect y="70" width="360" height="26" fill="${TEAL}"/>${NAV.map((t, i) => text(48 + i * 88, 87, t, { size: 12, fill: '#fff', bold: true })).join('')}` + chess +
  text(226, 124, 'Try a new club!', { size: 13.5, bold: true, fill: CORAL, anchor: 'start' }) + lines(226, 144, ['Chess, coding, drama', 'and football run every', 'week after school.', 'All clubs are free.'], { size: 11, gap: 16, anchor: 'start' }) +
  `<rect x="12" y="234" width="136" height="84" rx="4" fill="#24406b"/><path d="M12 292Q50 268 84 292T148 284V318H12z" fill="#3f8f55"/><circle cx="122" cy="254" r="9" fill="#ffd94a"/><circle cx="80" cy="274" r="17" fill="#fff"/><path d="M75 265v18l15 -9z" fill="${CORAL}"/>` +
  `<rect x="180" y="256" width="150" height="38" rx="19" fill="${CORAL}"/>${text(255, 280, 'Book a club', { size: 14, fill: '#fff', bold: true })}` + `<path d="M0 334H360V344Q360 352 352 352H8Q0 352 0 344z" fill="${TEAL}"/>`;
const LETTERS: [string, number, number, number][] = [['A', 38, 28, -1], ['B', 272, 33, -1], ['C', 0, 83, 0], ['D', 12, 164, 0], ['E', 348, 160, 1], ['F', 12, 276, 0], ['G', 330, 275, 1]];
const lettered = (page: string, title: string, alt: string): Drawing => ({
  title, alt, svg: sheet(560, 412, `<g transform="translate(100 44)">${page}</g>` + LETTERS.map(([l, x, y, side]) => {
    const X = 100 + x, Y = 44 + y;
    return side === -1 ? `<path d="M${X} 24V${Y}" stroke="${INK}" stroke-width="1.6"/>${badge(X, 20, l)}` : side === 0 ? `<path d="M52 ${Y}H${X}" stroke="${INK}" stroke-width="1.6"/>${badge(44, Y, l)}` : `<path d="M508 ${Y}H${X}" stroke="${INK}" stroke-width="1.6"/>${badge(516, Y, l)}`;
  }).join('')),
});
const WIRE_ALT = 'Wireframe of a school clubs web page in grey. A crossed box for the logo is at the top left and a search bar is at the top right. A navigation menu says Home, Clubs, Book and Contact. Below it are a large crossed box for an image, grey lines for text, a video placeholder and a button that says Book a club.';
const VIS_ALT = 'Visualisation diagram of the same school clubs web page in colour. The logo is a teal shield, the navigation menu is teal with white words, the background is cream, the picture shows two pupils playing chess, the heading says Try a new club in coral, and the Book a club button is coral.';

/** A phone screen with notes that explain each choice. */
const app = (): Drawing => {
  const notes: [string, number, number, string, 'l' | 'r'][] = [
    ['A', 246, 74, 'Heading: Verdana bold, 24 pt, white. Easy to read quickly.', 'l'],
    ['B', 246, 168, 'Picture: a water bottle, 5 cm tall. Shows what the app is for.', 'l'],
    ['C', 246, 300, 'Background: pale blue, to suggest clean water.', 'l'],
    ['D', 434, 232, 'Progress: 30 pt, dark blue on white. The most important number is largest.', 'r'],
    ['E', 434, 334, 'Button: orange, 6 cm wide. Stands out and is easy to tap.', 'r'],
  ];
  const X = 246;
  return {
    title: 'Visualisation diagram: a water-tracking app',
    alt: 'Visualisation diagram of a phone app called Drink Up, in colour with five notes. A: heading, Verdana bold, 24 point, white. B: a picture of a water bottle, 5 centimetres tall. C: a pale blue background to suggest clean water. D: 5 of 8 glasses in 30 point, dark blue. E: an orange button, 6 centimetres wide, that says Add a glass.',
    svg: sheet(680, 420, `<rect x="${X}" y="16" width="188" height="388" rx="24" fill="#dff1fb" stroke="${INK}" stroke-width="3"/><path d="M${X} 52V40Q${X} 16 ${X + 24} 16H${X + 164}Q${X + 188} 16 ${X + 188} 40V96H${X}z" fill="#15508c"/>${text(X + 94, 80, 'Drink Up', { size: 24, bold: true, fill: '#fff' })}` +
      `<g transform="translate(${X + 94} 158)"><rect x="-11" y="-48" width="22" height="14" rx="3" fill="#ef7d1a" stroke="${INK}" stroke-width="2"/><rect x="-24" y="-34" width="48" height="82" rx="12" fill="#fff" stroke="${INK}" stroke-width="2.5"/><path d="M-22 6Q-10 -2 0 6T22 6V36Q22 46 12 46H-12Q-22 46 -22 36z" fill="#38a3dd"/></g>` +
      `<rect x="${X + 18}" y="218" width="152" height="70" rx="12" fill="#fff"/>${text(X + 94, 253, '5 of 8', { size: 30, bold: true, fill: '#15508c' })}${text(X + 94, 276, 'glasses today', { size: 13 })}` +
      `<rect x="${X + 18}" y="314" width="152" height="42" rx="21" fill="#ef7d1a"/>${text(X + 94, 341, 'Add a glass', { size: 15.5, bold: true, fill: INK })}` +
      notes.map(([l, x, y, t, side]) => {
        const left = side === 'l';
        const bx = left ? 206 : 474;
        return `<path d="M${bx} ${y}H${x + (left ? 8 : -8)}" stroke="${INK}" stroke-width="1.6"/>${badge(bx, y, l, 13)}${lines(left ? 14 : 494, y - 18, wrap(t, left ? 176 : 180, 12.5), { size: 12.5, gap: 16, anchor: 'start' })}`;
      }).join('')),
  };
};

const list: Record<string, Drawing> = {
  'ta1-mm-sports': ideaMap({ title: 'Mind map: sports day website', centre: CENTRE, branches: sports, letters: { [CENTRE]: 'A', Events: 'B', 'Long jump': 'C', line: 'D' } }),
  'ta1-mm-unfinished': ideaMap({ title: 'Unfinished mind map: sports day website', centre: CENTRE, branches: sports, blank: { Location: '1', 'Long jump': '2', Winners: '3' } }),
  'ta1-mm-wrong': ideaMap({
    title: 'Mind map with a sub-node in the wrong place', centre: CENTRE, letters: { '100-metre race': 'A', Map: 'B', Houses: 'C', 'Long jump': 'D' },
    branches: [{ name: 'Events', subs: ['100-metre race', 'Relay'] }, { name: 'Location', subs: ['School sports field', 'Map'] }, { name: 'Competitors', subs: ['Year groups', 'Houses'] }, { name: 'Results', subs: ['Winners', 'Long jump'] }],
  }),
  'ta1-flow-key': key(),
  'ta1-flow-club': flowchart({ title: 'Flowchart: joining an after-school club', ...club() }),
  'ta1-flow-unfinished': flowchart({ title: 'Unfinished flowchart: joining an after-school club', ...club({ i: { shape: 'gap', words: '1 ?' }, q: { shape: 'gap', words: '2 ?' }, p: { shape: 'gap', words: '3 ?' } }) }),
  'ta1-wire-club': lettered(wirePage(), 'Wireframe: school clubs page', WIRE_ALT + ' A: logo. B: search bar. C: navigation menu. D: image placeholder. E: text placeholder. F: video placeholder. G: button.'),
  'ta1-vis-club': lettered(visPage(), 'Visualisation diagram: school clubs page', VIS_ALT + ' Letters A to G mark the logo, search bar, menu, picture, text, video and button.'),
  'ta1-wire-vis': {
    title: 'The same web page as a wireframe and as a visualisation diagram', alt: 'Two plans side by side. Left: ' + WIRE_ALT + ' Right: ' + VIS_ALT,
    svg: sheet(780, 412, `${text(200, 26, 'Wireframe', { size: 17, bold: true })}${text(580, 26, 'Visualisation diagram', { size: 17, bold: true })}<g transform="translate(20 42)">${wirePage()}</g><g transform="translate(400 42)">${visPage()}</g>`),
  },
  'ta1-wire-missing': { title: 'Unfinished wireframe: school clubs page', alt: 'Unfinished wireframe of a school clubs web page, in grey. It has a logo, a navigation menu, an image placeholder, grey lines for text and a video placeholder. The top right corner is empty, and so is the space below the text on the right.', svg: sheet(400, 392, `<g transform="translate(20 20)">${wirePage(['search', 'button'])}</g>`) },
  'ta1-vis-app': app(),
};
export const diagrams = Object.entries(list).map(([name, d]) => ({ name, ...d }));
