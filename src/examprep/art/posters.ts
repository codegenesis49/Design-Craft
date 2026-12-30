// Five finished-looking poster designs for made-up events, and the frame that
// turns one into a visualisation diagram: the design in the middle, notes
// about colours, fonts, sizes and positions outside it, and an arrow from
// each note to the part it is about.
import { INK, badge, esc, lines, sheet, text, wrap, type Drawing } from './kit';

/** Where a note points: the edge of the part, on the side the note is on. */
export type Note = { key: string; side: 'l' | 'r'; at: [x: number, y: number]; text: string };
export type Poster = {
  name: string;
  what: string; // for the description
  parts: Record<string, string>; // layers, drawn in order
  notes: Note[];
};
const H = "'Arial Black', Impact, 'DejaVu Sans', sans-serif";
const qr = (x: number, y: number, s: number, c: string) => {
  const u = s / 9;
  const cells = '111010111101000101101110101000011000110101011001100010101110110101101001011101110';
  return `<rect x="${x - 4}" y="${y - 4}" width="${s + 8}" height="${s + 8}" rx="3" fill="#fff"/>` +
    [...cells].map((b, i) => (b === '1' ? `<rect x="${(x + (i % 9) * u).toFixed(1)}" y="${(y + Math.floor(i / 9) * u).toFixed(1)}" width="${(u + 0.3).toFixed(1)}" height="${(u + 0.3).toFixed(1)}" fill="${c}"/>` : '')).join('');
};
const runner = (x: number, y: number, top: string, skin: string, hair: string, s = 1) =>
  `<g transform="translate(${x} ${y}) scale(${s})" stroke-linecap="round" fill="none">
<path d="M0 26L-13 38L-26 34" stroke="${skin}" stroke-width="7"/><path d="M2 26L14 38L10 54" stroke="${skin}" stroke-width="7"/>
<path d="M-26 34l-6 5" stroke="#fff" stroke-width="7"/><path d="M10 54h9" stroke="#fff" stroke-width="7"/>
<path d="M4 4L-12 12L-20 2" stroke="${skin}" stroke-width="6"/><path d="M6 4L18 14L28 6" stroke="${skin}" stroke-width="6"/>
<path d="M4 2L0 24" stroke="${top}" stroke-width="16"/><path d="M-1 25l4 2" stroke="${INK}" stroke-width="15"/>
<circle cx="9" cy="-14" r="9.5" fill="${skin}"/><path d="M0 -15a9.5 9.5 0 0 1 17 -5q-8 0 -9 4q-4 2 -8 1z" fill="${hair}"/></g>`;

const sportsDay: Poster = {
  name: 'School sports day poster',
  what: 'runners on a curved track under a blue sky, with the headline SPORTS DAY, the date and time, and a gold cup logo',
  parts: {
    background: `<defs><linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3aa5e0"/><stop offset="1" stop-color="#d5f1fb"/></linearGradient></defs>
<rect width="300" height="440" fill="url(#sky)"/><circle cx="246" cy="150" r="24" fill="#ffd94a"/><path d="M246 116v-10M246 184v10M212 150h-10M280 150h10M222 126l-7 -7M270 126l7 -7M222 174l-7 7M270 174l7 7" stroke="#ffd94a" stroke-width="5" stroke-linecap="round"/>
<path d="M0 226q60 -34 130 -10t170 -14v60H0z" fill="#5fb563"/><path d="M0 246q90 -24 180 -4t120 -8v30H0z" fill="#3f9a4b"/>`,
    track: `<path d="M-10 262Q150 226 310 262V356H-10z" fill="#d9573b"/><g fill="none" stroke="#fff" stroke-width="2.5"><path d="M-10 280Q150 244 310 280"/><path d="M-10 304Q150 268 310 304"/><path d="M-10 330Q150 296 310 330"/></g>`,
    picture: runner(72, 222, '#ffd23f', '#8d5a34', '#2b1a10', 1.25) + runner(152, 210, '#7a3ff2', '#f2c49b', '#7a3a12', 1.3) + runner(232, 224, '#12b3a6', '#5b3620', '#120b06', 1.25),
    bunting: `<path d="M0 6Q150 34 300 6" fill="none" stroke="#fff" stroke-width="2"/>${[12, 50, 90, 131, 172, 212, 252].map((x, i) => `<path d="M${x} ${11 + Math.round(9 * Math.sin((x / 300) * 3.14))}h26l-13 19z" fill="${['#ffd23f', '#e8462f', '#7a3ff2', '#12b3a6'][i % 4]}"/>`).join('')}`,
    heading: text(150, 86, 'SPORTS DAY', { size: 38, fit: 262, fill: '#12305e', font: H, bold: true }),
    subheading: text(150, 114, 'Run it. Throw it. Cheer it.', { size: 15, bold: true, fill: '#12305e' }),
    footer: '<rect y="352" width="300" height="88" fill="#12305e"/>',
    details: text(18, 382, 'Friday 19 June', { size: 19, bold: true, fill: '#ffd23f', anchor: 'start' }) + text(18, 404, '9.30 am, School Field', { size: 13, fill: '#fff', anchor: 'start' }) + text(18, 424, 'Families welcome', { size: 13, fill: '#fff', anchor: 'start' }),
    logo: '<circle cx="252" cy="396" r="31" fill="#ffd23f"/><path d="M240 380h24v9a12 12 0 0 1 -24 0zM252 401v8M243 412h18" fill="#12305e" stroke="#12305e" stroke-width="3.5"/><path d="M240 383h-6q0 11 8 11M264 383h6q0 11 -8 11" fill="none" stroke="#12305e" stroke-width="3"/>',
  },
  notes: [
    { key: 'heading', side: 'l', at: [15, 72], text: 'Heading: Arial Black, 60 pt, navy, centred' },
    { key: 'picture', side: 'l', at: [30, 236], text: 'Illustration of three runners, full width of the page' },
    { key: 'details', side: 'l', at: [14, 384], text: 'Date in bold yellow, 28 pt, so it stands out' },
    { key: 'bunting', side: 'r', at: [284, 18], text: 'Bunting across the top in the four house colours' },
    { key: 'subheading', side: 'r', at: [264, 109], text: 'Slogan: Verdana bold, 22 pt, under the heading' },
    { key: 'background', side: 'r', at: [292, 200], text: 'Background: sky blue fading to white, green hills' },
    { key: 'logo', side: 'r', at: [284, 396], text: 'School logo in the bottom right corner, 4 cm wide' },
  ],
};

const crowd = Array.from({ length: 15 }, (_, i) => {
  const x = 6 + i * 21, y = 312 + ((i * 7) % 5) * 3;
  return `<circle cx="${x}" cy="${y}" r="9"/><path d="M${x - 14} 344q0 -22 14 -22t14 22z"/>` + (i % 3 === 1 ? `<path d="M${x - 9} ${y + 14}L${x - 15} ${y - 20}M${x + 9} ${y + 14}L${x + 14} ${y - 22}" stroke="#160a35" stroke-width="5" stroke-linecap="round"/>` : '');
}).join('');
const festival: Poster = {
  name: 'Music festival poster',
  what: 'a lit stage with a guitarist and a crowd, the headline LAKESIDE SOUNDS, a list of three acts, a ticket price and a QR code',
  parts: {
    background: `<defs><linearGradient id="dusk" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2a0f5c"/><stop offset=".55" stop-color="#b0308a"/><stop offset="1" stop-color="#ff8a4c"/></linearGradient></defs><rect width="300" height="440" fill="url(#dusk)"/>${[[24, 18], [70, 120], [272, 24], [286, 118], [14, 100], [148, 12], [226, 14]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="2" fill="#fff"/>`).join('')}`,
    lights: '<g opacity=".38" fill="#fff3a8"><path d="M62 176L20 312H112z"/><path d="M150 170L104 312H196z"/><path d="M238 176L188 312H280z"/></g><path d="M34 172H266" stroke="#160a35" stroke-width="9"/><g fill="#ffe45c"><circle cx="62" cy="178" r="8"/><circle cx="150" cy="178" r="8"/><circle cx="238" cy="178" r="8"/></g><path d="M34 168V312M266 168V312" stroke="#160a35" stroke-width="7"/>',
    picture: `<g fill="#160a35"><rect x="50" y="232" width="34" height="74" rx="3"/><rect x="216" y="232" width="34" height="74" rx="3"/></g><g fill="#ff5fa8"><circle cx="67" cy="252" r="10"/><circle cx="67" cy="284" r="12"/><circle cx="233" cy="252" r="10"/><circle cx="233" cy="284" r="12"/></g>
<g stroke-linecap="round" fill="none"><path d="M146 268L136 304M154 268L166 304" stroke="#1b1140" stroke-width="10"/><path d="M150 226V266" stroke="#20c4c8" stroke-width="22"/><circle cx="150" cy="202" r="12" fill="#f2c49b"/><path d="M138 200a12 12 0 0 1 24 -2q-8 -6 -24 2z" fill="#401b0c" stroke="#401b0c"/><path d="M140 224L124 246L142 256M160 224L182 232L192 226" stroke="#f2c49b" stroke-width="7"/></g>
<path d="M150 250L206 218" stroke="#7a3a12" stroke-width="6"/><path d="M160 262q-16 14 -28 3q-10 -11 4 -20q8 -5 10 -10q8 0 9 6q10 1 8 9q0 7 -3 12z" fill="#ffb02e" stroke="#7a3a12" stroke-width="2"/><circle cx="146" cy="253" r="4.5" fill="#7a3a12"/>`,
    crowd: `<g fill="#160a35">${crowd}</g>`,
    heading: text(150, 62, 'LAKESIDE', { size: 45, fit: 244, fill: '#ffe45c', font: H, bold: true }) + text(150, 98, 'SOUNDS', { size: 38, fit: 196, fill: '#fff', font: H, bold: true }),
    subheading: text(150, 124, 'Three bands. One summer night.', { size: 13, fill: '#fff', bold: true }),
    footer: '<rect y="338" width="300" height="102" fill="#160a35"/>',
    details: text(16, 364, 'Nova Lights', { size: 17, bold: true, fill: '#ffe45c', anchor: 'start' }) + text(16, 385, 'The Paper Boats', { size: 14, bold: true, fill: '#fff', anchor: 'start' }) + text(16, 404, 'Echo Street', { size: 14, bold: true, fill: '#fff', anchor: 'start' }) + text(16, 427, 'Sat 11 July, 6 pm', { size: 12.5, fill: '#ffb8d9', anchor: 'start' }),
    price: '<rect x="160" y="354" width="62" height="40" rx="6" fill="#ff5fa8" transform="rotate(-6 191 374)"/>' + text(191, 381, '£12', { size: 21, bold: true, fill: '#160a35', extra: ' transform="rotate(-6 191 374)"' }),
    qr: qr(238, 366, 44, '#160a35') + text(260, 428, 'Scan to book', { size: 9.5, fill: '#fff' }),
  },
  notes: [
    { key: 'heading', side: 'l', at: [24, 48], text: 'Heading: Impact, 72 pt, yellow and white for contrast' },
    { key: 'picture', side: 'l', at: [46, 262], text: 'Illustration of a guitarist on stage, centred, 45% of the page' },
    { key: 'details', side: 'l', at: [12, 380], text: 'Band names in bold; main act largest, 26 pt' },
    { key: 'subheading', side: 'r', at: [276, 119], text: 'Slogan: Verdana bold, 18 pt, white' },
    { key: 'background', side: 'r', at: [294, 200], text: 'Background: purple to orange, like a sunset' },
    { key: 'price', side: 'r', at: [224, 349], text: 'Ticket price on a pink label, tilted to draw the eye' },
    { key: 'qr', side: 'r', at: [289, 396], text: 'QR code, 3 cm square, links to the booking page' },
  ],
};

const cake = (x: number, y: number, c: string, top: string) => `<g transform="translate(${x} ${y})"><path d="M-17 0h34l-6 24h-22z" fill="${c}"/><path d="M-9 2l3 20M0 2v20M9 2l-3 20" stroke="#fff" stroke-width="2" opacity=".6"/><path d="M-20 1q-2 -12 9 -13q2 -12 12 -11q11 0 11 11q11 2 8 13z" fill="${top}"/><circle cx="1" cy="-25" r="5" fill="#e23b4e"/></g>`;
const charity: Poster = {
  name: 'Charity fundraising advertisement',
  what: 'a smiling dog behind a table of cakes, the headline BAKE FOR PAWS, a fundraising target and a paw logo',
  parts: {
    background: `<rect width="300" height="440" fill="#fff1dc"/>${[[30, 150], [268, 158], [24, 246], [280, 240]].map(([x, y]) => `<g fill="#ffdcae" transform="translate(${x} ${y})"><ellipse rx="8" ry="7"/><circle cx="-9" cy="-9" r="3.6"/><circle cx="-3" cy="-13" r="3.6"/><circle cx="4" cy="-13" r="3.6"/><circle cx="10" cy="-8" r="3.6"/></g>`).join('')}`,
    banner: '<path d="M0 0H300V100Q150 126 0 100z" fill="#0f7c78"/>',
    heading: text(150, 50, 'BAKE FOR', { size: 36, fit: 202, fill: '#fff', font: H, bold: true }) + text(150, 90, 'PAWS', { size: 42, fill: '#ffd36b', font: H, bold: true, fit: 150 }),
    picture: `<g><path d="M96 306q-6 -76 54 -76t54 76z" fill="#c98548"/><path d="M128 306q-2 -44 22 -44t22 44z" fill="#fbe3c4"/><path d="M104 178q-26 4 -24 48q14 8 26 -12zM196 178q26 4 24 48q-14 8 -26 -12z" fill="#8a5226"/><path d="M104 196q0 -44 46 -44t46 44q2 50 -46 50t-46 -50z" fill="#c98548"/><path d="M150 152q-16 26 -12 48q-14 12 -10 28q8 18 22 18t22 -18q4 -16 -10 -28q4 -22 -12 -48z" fill="#fbe3c4"/><circle cx="126" cy="196" r="7" fill="#2a1a10"/><circle cx="174" cy="196" r="7" fill="#2a1a10"/><circle cx="128" cy="194" r="2.4" fill="#fff"/><circle cx="176" cy="194" r="2.4" fill="#fff"/><path d="M139 211q11 -7 22 0q-3 11 -11 11t-11 -11z" fill="#2a1a10"/><path d="M150 222v6M136 226q8 9 14 2q6 7 14 -2" fill="none" stroke="#2a1a10" stroke-width="3" stroke-linecap="round"/><path d="M144 232q6 14 12 0z" fill="#e8687c"/><path d="M118 250q32 16 64 0" fill="none" stroke="#0f7c78" stroke-width="9"/><circle cx="150" cy="264" r="7" fill="#ffd36b" stroke="#a86d12" stroke-width="1.5"/></g>`,
    cakes: cake(44, 290, '#e8687c', '#fff') + cake(92, 296, '#0f7c78', '#ffd36b') + cake(212, 296, '#8a5226', '#f7b6c2') + cake(258, 290, '#ffb02e', '#6b3a1a') + '<rect y="314" width="300" height="12" fill="#a86d12"/><path d="M0 326H300V344q-12.5 12 -25 0t-25 0t-25 0t-25 0t-25 0t-25 0t-25 0t-25 0t-25 0t-25 0t-25 0t-25 0z" fill="#fff" stroke="#e7cfa8"/>',
    details: text(16, 380, 'Friday 6 March, lunchtime', { size: 14.5, bold: true, anchor: 'start', fill: '#0b4f4c' }) + text(16, 400, 'Main Hall. Cakes from 50p', { size: 13, anchor: 'start', fill: '#3b2a18' }),
    target: '<rect x="16" y="412" width="184" height="16" rx="8" fill="#ffdcae"/><rect x="16" y="412" width="78" height="16" rx="8" fill="#e23b4e"/>' + text(108, 424.5, 'Target: £500', { size: 11, bold: true, fill: '#3b1208', anchor: 'start' }),
    logo: `<circle cx="256" cy="396" r="30" fill="#0f7c78"/><g fill="#ffd36b" transform="translate(256 402)"><ellipse rx="11" ry="9"/><circle cx="-13" cy="-11" r="4.6"/><circle cx="-5" cy="-17" r="4.6"/><circle cx="5" cy="-17" r="4.6"/><circle cx="13" cy="-11" r="4.6"/></g>`,
  },
  notes: [
    { key: 'heading', side: 'l', at: [38, 36], text: 'Heading: Arial Black, 54 pt, white and yellow on teal' },
    { key: 'cakes', side: 'l', at: [22, 284], text: 'Row of cakes along a table to show what is for sale' },
    { key: 'details', side: 'l', at: [12, 380], text: 'Event details: Verdana, 20 pt, left aligned' },
    { key: 'target', side: 'l', at: [14, 421], text: 'Bar showing the fundraising target in red' },
    { key: 'background', side: 'r', at: [296, 132], text: 'Cream background with a pale paw print pattern' },
    { key: 'picture', side: 'r', at: [222, 206], text: 'Photo-style picture of a rescue dog, centred' },
    { key: 'logo', side: 'r', at: [287, 396], text: 'Charity logo in teal, bottom right, 3 cm wide' },
  ],
};

const cinema: Poster = {
  name: 'Cinema promotional graphic',
  what: 'a lighthouse and a small boat under a huge moon for the film MOON HARBOUR, a popcorn offer and a cinema logo',
  parts: {
    background: `<defs><linearGradient id="night" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#071a33"/><stop offset="1" stop-color="#1c5a7d"/></linearGradient></defs><rect width="300" height="440" fill="url(#night)"/>${[[20, 140], [50, 176], [24, 214], [280, 150], [262, 128], [36, 24], [268, 22]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="1.9" fill="#fff"/>`).join('')}`,
    moon: '<circle cx="150" cy="206" r="78" fill="#f7eec4"/><g fill="#e2d59c"><circle cx="122" cy="178" r="13"/><circle cx="168" cy="164" r="8"/><circle cx="134" cy="226" r="9"/></g>',
    picture: `<path d="M204 176L60 150V196z" fill="#fff6bf" opacity=".55"/><path d="M196 196h28l8 104h-44z" fill="#fff"/><path d="M194.400 218h31.200l1.800 22h-34.800zM191.200 260h37.600l1.800 22h-41.200z" fill="#d43c3c"/><rect x="194" y="168" width="32" height="20" fill="#ffe45c" stroke="#071a33" stroke-width="3"/><path d="M190 168q20 -26 40 0z" fill="#d43c3c"/><rect x="190" y="188" width="40" height="8" fill="#071a33"/><path d="M160 306q24 -22 60 -16q36 -4 60 16z" fill="#0b2a3f"/>
<path d="M62 292h68l-12 18h-44z" fill="#8a4b22"/><path d="M96 290V240l28 44z" fill="#fff"/><path d="M92 290V250l-22 34z" fill="#ffb02e"/>`,
    sea: '<path d="M0 304q12.500 -9 25 0t25 0t25 0t25 0t25 0t25 0t25 0t25 0t25 0t25 0t25 0t25 0V346H0z" fill="#0e3f5e"/><path d="M0 322q12.500 -8 25 0t25 0t25 0t25 0t25 0t25 0t25 0t25 0t25 0t25 0t25 0t25 0" fill="none" stroke="#4fa3c4" stroke-width="2.5"/>',
    heading: text(150, 56, 'MOON', { size: 48, fit: 190, fill: '#f7eec4', font: H, bold: true }) + text(150, 96, 'HARBOUR', { size: 38, fit: 224, fill: '#fff', font: H, bold: true }),
    subheading: text(150, 118, 'Every light hides a secret', { size: 14, fill: '#9fd6ea', bold: true }),
    footer: '<rect y="340" width="300" height="100" fill="#d43c3c"/>',
    details: text(16, 368, 'From Friday 23 October', { size: 14, bold: true, fill: '#fff', anchor: 'start' }) + text(16, 388, 'Certificate PG, 104 minutes', { size: 11.5, fill: '#fff', anchor: 'start' }),
    offer: '<g transform="translate(34 404)"><path d="M-13 0h26l-5 28h-16z" fill="#fff"/><path d="M-6 0l2 28M6 0l-2 28" stroke="#d43c3c" stroke-width="3"/><g fill="#ffe7a0"><circle cx="-9" cy="-2" r="6"/><circle cx="0" cy="-5" r="7"/><circle cx="9" cy="-2" r="6"/></g></g>' + text(58, 422, 'Free popcorn before 5 pm', { size: 12, bold: true, fill: '#ffe45c', anchor: 'start' }),
    logo: '<g transform="translate(258 380)"><circle r="27" fill="#071a33"/><path d="M0 -20l5.500 13.500l14.500 1l-11 9l3.500 14l-12.500 -7.700l-12.500 7.700l3.500 -14l-11 -9l14.500 -1z" fill="#ffe45c"/></g>',
  },
  notes: [
    { key: 'heading', side: 'l', at: [52, 42], text: 'Film title: Arial Black, 66 pt, cream and white' },
    { key: 'moon', side: 'l', at: [70, 206], text: 'Large cream moon behind the picture as a focal point' },
    { key: 'offer', side: 'l', at: [12, 416], text: 'Popcorn picture with the offer in yellow, 18 pt' },
    { key: 'subheading', side: 'r', at: [262, 113], text: 'Tagline: Verdana bold, 20 pt, pale blue' },
    { key: 'background', side: 'r', at: [294, 178], text: 'Dark blue background to suggest night at sea' },
    { key: 'picture', side: 'r', at: [234, 252], text: 'Lighthouse and boat illustration in the centre' },
    { key: 'logo', side: 'r', at: [287, 380], text: 'Cinema logo (gold star), bottom right, 3.5 cm' },
  ],
};

const win = (x: number, y: number, lit = true) => `<rect x="${x}" y="${y}" width="20" height="24" fill="${lit ? '#ffe28a' : '#6d86b8'}" stroke="#20305c" stroke-width="2"/><path d="M${x + 10} ${y}v24M${x} ${y + 12}h20" stroke="#20305c" stroke-width="1.500"/>`;
const openEvening: Poster = {
  name: 'School open evening poster',
  what: 'a school building at dusk with lit windows, the headline OPEN EVENING, a school crest and three icons of what to see',
  parts: {
    background: '<defs><linearGradient id="eve" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#23356e"/><stop offset="1" stop-color="#f4a27c"/></linearGradient></defs><rect width="300" height="300" fill="url(#eve)"/><rect y="290" width="300" height="150" fill="#fdf6e9"/>',
    logo: '<path d="M126 14h48v24q0 22 -24 32q-24 -10 -24 -32z" fill="#c1272d" stroke="#ffe28a" stroke-width="3"/><path d="M137 26q7 -4 13 1q6 -5 13 -1v17q-7 -4 -13 1q-6 -5 -13 -1z" fill="#fff"/><path d="M150 27v17" stroke="#c1272d" stroke-width="1.500"/>',
    heading: text(150, 104, 'OPEN EVENING', { size: 32, fit: 264, fill: '#fff', font: H, bold: true }),
    subheading: text(150, 128, 'See what you could become', { size: 14.5, bold: true, fill: '#ffe28a' }),
    picture: `<path d="M16 292V212h88V292zM196 292V212h88V292z" fill="#a5513a"/><path d="M10 212l50 -24l50 24zM190 212l50 -24l50 24z" fill="#4a2a2a"/><rect x="100" y="182" width="100" height="110" fill="#c0634a"/><path d="M92 184L150 144L208 184z" fill="#4a2a2a"/><circle cx="150" cy="170" r="10" fill="#fff" stroke="#20305c" stroke-width="2"/><path d="M150 164v6l4 3" stroke="#20305c" stroke-width="2" fill="none"/>
${win(26, 224)}${win(74, 224)}${win(26, 256, false)}${win(74, 256)}${win(206, 224)}${win(254, 224, false)}${win(206, 256)}${win(254, 256)}${win(108, 202)}${win(172, 202)}<path d="M134 292V250a16 16 0 0 1 32 0V292z" fill="#ffe28a" stroke="#20305c" stroke-width="2.500"/><path d="M150 236v56" stroke="#20305c" stroke-width="2"/><path d="M120 292L92 306H208L180 292z" fill="#ead9b6"/>`,
    details: text(150, 332, 'Thursday 24 September', { size: 18.5, bold: true, fill: '#23356e' }) + text(150, 354, '5.30 pm to 8 pm', { size: 15, fill: '#23356e' }),
    icons: ['Science', 'Computing', 'Sport'].map((t, i) => {
      const x = 55 + i * 95;
      const art = ['<path d="M-5 -14v10l-10 18h30l-10 -18v-10M-8 -14h16" fill="none" stroke="#fff" stroke-width="3"/><path d="M-9 6h18l4 7h-26z" fill="#ffe28a"/>', '<rect x="-15" y="-13" width="30" height="20" rx="2" fill="none" stroke="#fff" stroke-width="3"/><path d="M-8 14h16M0 7v6M-6 -6l4 3l-4 3" stroke="#fff" stroke-width="3" fill="none"/>', '<circle r="14" fill="none" stroke="#fff" stroke-width="3"/><path d="M-14 0h28M0 -14v28M-10 -10q8 10 0 20M10 -10q-8 10 0 20" fill="none" stroke="#fff" stroke-width="2"/>'][i];
      return `<g transform="translate(${x} 390)"><circle r="24" fill="${['#0f7c78', '#23356e', '#c1272d'][i]}"/>${art}</g>` + text(x, 430, t, { size: 12, bold: true, fill: '#23356e' });
    }).join(''),
  },
  notes: [
    { key: 'heading', side: 'l', at: [16, 94], text: 'Heading: Arial Black, 48 pt, white, centred' },
    { key: 'picture', side: 'l', at: [14, 250], text: 'Drawing of the school at dusk with lights on, full width' },
    { key: 'icons', side: 'l', at: [30, 392], text: 'Three round icons, equal size and spacing' },
    { key: 'logo', side: 'r', at: [178, 34], text: 'School crest at the top, centred, 3 cm wide' },
    { key: 'subheading', side: 'r', at: [262, 123], text: 'Slogan: Verdana bold, 20 pt, pale yellow' },
    { key: 'background', side: 'r', at: [296, 176], text: 'Dark blue to peach sky to suggest evening' },
    { key: 'details', side: 'r', at: [270, 326], text: 'Date and time: Verdana, 28 pt, navy on cream' },
  ],
};

const bike = `<g fill="none" stroke-linecap="round"><path d="M96 262h108" stroke="#fff" stroke-width="7"/><path d="M110 262v-12M190 262v-12" stroke="#fff" stroke-width="7"/><circle cx="122" cy="226" r="25" stroke="#ffb02e" stroke-width="8"/><circle cx="122" cy="226" r="8" fill="#ffb02e"/><path d="M130 220L176 208L188 250M176 208L172 178M160 178h26M150 214L142 182M130 180h24" stroke="#dfe9f7" stroke-width="7"/><path d="M152 176q20 -34 42 -42" stroke="#ff6b57" stroke-width="19"/><path d="M152 178L168 208L156 236" stroke="#22335a" stroke-width="11"/><path d="M190 138L176 164L160 176" stroke="#f2c49b" stroke-width="7"/><circle cx="206" cy="116" r="13" fill="#f2c49b" stroke="none"/><path d="M193 114a13 13 0 0 1 24 -6l-10 2z" fill="#4a2413" stroke="none"/></g>`;
const spin: Poster = {
  name: 'Spin class poster',
  what: 'a rider on an exercise bike under a leisure centre banner, with the headline NEW SPIN CLASSES, the days, the price in bold and a QR code',
  parts: {
    background: '<rect width="300" height="440" fill="#2d6fa8"/><path d="M0 130L300 60V200L0 290z" fill="#3b86c4"/><path d="M0 300L300 210V330H0z" fill="#25609a"/>',
    logo: '<rect width="300" height="50" fill="#1F3A5F"/><circle cx="34" cy="25" r="16" fill="#fff"/><path d="M22 28q6 -8 12 0t12 0" fill="none" stroke="#1F3A5F" stroke-width="3.500"/>' + text(60, 31, 'Riverside Leisure', { size: 17, bold: true, fill: '#fff', anchor: 'start' }),
    heading: text(150, 84, 'NEW SPIN CLASSES', { size: 27, fit: 266, fill: '#fff', font: H, bold: true }),
    picture: bike,
    footer: '<rect y="296" width="300" height="144" fill="#fff"/>',
    details: text(18, 326, 'Mondays and Thursdays, 6 pm', { size: 14, bold: true, fill: '#1F3A5F', anchor: 'start' }),
    price: text(18, 366, 'Only £4', { size: 29, bold: true, fill: '#1F3A5F', anchor: 'start' }) + text(18, 388, 'for every class', { size: 13, fill: '#1F3A5F', anchor: 'start' }) + text(18, 420, 'Tel: 01632 960123', { size: 12, fill: '#1F3A5F', anchor: 'start' }),
    qr: qr(212, 348, 58, '#1F3A5F') + text(241, 424, 'Scan to book', { size: 11, fill: '#1F3A5F' }),
  },
  notes: [
    { key: 'heading', side: 'l', at: [14, 75], text: 'Heading: Arial Black, 36 pt, white' },
    { key: 'picture', side: 'l', at: [94, 226], text: 'Picture of a rider, centred, half the page width' },
    { key: 'price', side: 'l', at: [14, 358], text: 'Price in bold so it stands out' },
    { key: 'logo', side: 'r', at: [292, 25], text: 'Navy banner #1F3A5F with the centre logo' },
    { key: 'background', side: 'r', at: [294, 180], text: 'Blue background to match the logo' },
    { key: 'qr', side: 'r', at: [276, 380], text: 'QR code opens the booking app' },
  ],
};
const book = (y: number, w: number, c: string, d: string) => `<rect x="${150 - w / 2}" y="${y}" width="${w}" height="26" rx="4" fill="${c}"/><path d="M${150 + w / 2 - 12} ${y + 5}h12v16h-12z" fill="#fff"/><path d="M${150 - w / 2 + 14} ${y}v26" stroke="${d}" stroke-width="5"/>`;
const reading: Poster = {
  name: 'Library web page',
  what: 'a web page with a navy banner, a drawing of a stack of books, two lines of text and a yellow Sign up button',
  parts: {
    background: '<rect width="300" height="440" fill="#eef4ff"/><circle cx="150" cy="190" r="84" fill="#ffd34d" opacity=".45"/>',
    banner: '<rect width="300" height="96" fill="#1e2f6b"/>',
    heading: text(150, 42, 'Summer Reading', { size: 27, fit: 236, bold: true, fill: '#ffd34d' }) + text(150, 74, 'Challenge', { size: 27, fit: 156, bold: true, fill: '#ffd34d' }),
    picture: book(244, 168, '#d43c3c', '#ffd34d') + book(218, 140, '#1e2f6b', '#ffd34d') + book(192, 156, '#17916f', '#ffd34d') + book(166, 126, '#f28c28', '#1e2f6b') + '<path d="M150 164q-28 -18 -52 -6V122q24 -12 52 6q28 -18 52 -6v36q-24 -12 -52 6z" fill="#fff" stroke="#1e2f6b" stroke-width="3"/><path d="M150 128v36M108 134q16 -5 30 4M108 146q16 -5 30 4M192 134q-16 -5 -30 4M192 146q-16 -5 -30 4" fill="none" stroke="#8d9cc9" stroke-width="2.500"/>',
    details: text(150, 308, 'Read six books this summer', { size: 15, bold: true, fill: '#1e2f6b' }) + text(150, 332, 'and win a gold badge.', { size: 15, fill: '#1e2f6b' }),
    button: '<rect x="80" y="362" width="140" height="44" rx="22" fill="#ffd34d" stroke="#1e2f6b" stroke-width="2.500"/>' + text(150, 390, 'Sign up', { size: 18, bold: true, fill: '#1e2f6b' }),
  },
  notes: [
    { key: 'heading', side: 'l', at: [26, 40], text: 'Heading' },
    { key: 'colours', side: 'l', at: [8, 150], text: 'Navy and yellow' },
    { key: 'size', side: 'l', at: [62, 256], text: '40% of the page width' },
    { key: 'font', side: 'r', at: [234, 66], text: 'Bold and rounded, 32 pt' },
    { key: 'picture', side: 'r', at: [232, 205], text: 'Picture' },
    { key: 'button', side: 'r', at: [222, 384], text: 'Centred at the bottom' },
  ],
};
const filmClub: Poster = {
  name: 'Film club flyer',
  what: 'a film reel and a strip of film with the headline FAMILY FILM CLUB, the day, the price and a QR code',
  parts: {
    background: '<rect width="300" height="440" fill="#fff4cf"/><path d="M0 250L300 130V300L0 420z" fill="#ffd34d" opacity=".55"/>',
    banner: '<rect width="300" height="112" fill="#3b1f5f"/>',
    heading: text(150, 50, 'FAMILY', { size: 38, fit: 190, fill: '#ffd34d', font: H, bold: true }) + text(150, 92, 'FILM CLUB', { size: 38, fit: 250, fill: '#ffd34d', font: H, bold: true }),
    picture: `<circle cx="150" cy="204" r="66" fill="#3b1f5f"/><circle cx="150" cy="204" r="9" fill="#ffd34d"/>${[0, 72, 144, 216, 288].map((a) => `<circle cx="${(150 + 38 * Math.sin((a * Math.PI) / 180)).toFixed(1)}" cy="${(204 - 38 * Math.cos((a * Math.PI) / 180)).toFixed(1)}" r="16" fill="#ffd34d"/>`).join('')}<path d="M150 270q60 0 150 -14v32q-90 12 -160 6z" fill="#3b1f5f"/><path d="M160 278q60 0 136 -14" stroke="#ffd34d" stroke-width="5" stroke-dasharray="7 7" fill="none"/>`,
    details: text(20, 330, 'Every Saturday, 10 am', { size: 16, bold: true, fill: '#3b1f5f', anchor: 'start' }),
    price: text(20, 372, 'Tickets £3', { size: 27, bold: true, fill: '#3b1f5f', anchor: 'start' }) + text(20, 402, 'Starlight Cinema', { size: 13, fill: '#3b1f5f', anchor: 'start' }),
    qr: qr(222, 338, 54, '#3b1f5f') + text(249, 412, 'Scan to book', { size: 10.5, fill: '#3b1f5f' }),
  },
  notes: [
    { key: 'heading', side: 'l', at: [22, 60], text: 'Heading: bold, 32 pt' },
    { key: 'picture', side: 'l', at: [82, 204], text: 'Film reel, centred' },
    { key: 'price', side: 'l', at: [16, 363], text: 'Price stands out' },
    { key: 'background', side: 'r', at: [294, 160], text: 'Purple and yellow' },
    { key: 'qr', side: 'r', at: [282, 366], text: 'QR code links to the website' },
  ],
};

export const POSTERS = { 'spin-class': spin, 'library-page': reading, 'film-club': filmClub, 'sports-day': sportsDay, 'music-festival': festival, 'charity-bake': charity, 'cinema-film': cinema, 'open-evening': openEvening };
export type PosterName = keyof typeof POSTERS;

export type Options = {
  /** Only these notes; the default is all of them. */
  only?: string[];
  /** Show a letter in place of a note's words. */
  letters?: Record<string, string>;
  /** Show a letter as well as the note's words. */
  tags?: Record<string, string>;
  /** Parts left out of the design. */
  without?: string[];
  /** Different words for a note, or a different drawing for a part. */
  notes?: Record<string, string>;
  parts?: Record<string, string>;
  /** Larger words in narrower notes, for a place beside another figure. */
  big?: boolean;
  /** No notes at all: the finished design on its own. */
  plain?: boolean;
};
const drawn = (p: Poster, o: Options) =>
  Object.entries({ ...p.parts, ...o.parts }).filter(([k]) => !o.without?.includes(k)).map(([, v]) => v).join('');

/** The design with its notes. 760 wide, so notes are easy to read. */
export function visualisation(name: PosterName, o: Options = {}): Drawing {
  const p = POSTERS[name];
  if (o.plain) return { title: p.name, alt: `${p.name}: ${p.what}.`, svg: sheet(320, 460, `<svg x="10" y="10" width="300" height="440" viewBox="0 0 300 440">${drawn(p, o)}</svg><rect x="10" y="10" width="300" height="440" fill="none" stroke="${INK}" stroke-width="2"/>`) };
  const [W, F, G] = o.big ? [172, 17, 21] : [196, 13, 17];
  const X = W + 34, Y = 24, R = X + 300, wide = R + X;
  const notes = p.notes.filter((n) => (!o.only || o.only.includes(n.key)) && !(o.without?.includes(n.key) && !o.letters?.[n.key]));
  const side = (s: 'l' | 'r') => {
    const list = notes.filter((n) => n.side === s).map((n) => {
      const letter = o.letters?.[n.key];
      const rows = letter ? [] : wrap(o.notes?.[n.key] ?? n.text, W - 16, F);
      return { n, letter, rows, h: letter ? 34 : rows.length * G + 14 };
    });
    // Level with the part it describes where there is room, never overlapping.
    let y = 14;
    const top = list.map((b) => { const t = Math.max(y, Y + b.n.at[1] - b.h / 2); y = t + b.h + 12; return t; });
    let end = 474;
    for (let i = list.length - 1; i >= 0; i--) { top[i] = Math.min(top[i], end - list[i].h); end = top[i] - 12; }
    return list.map((b, i) => {
      const x = s === 'l' ? 12 : R + 22;
      const mid = top[i] + b.h / 2;
      const from = b.letter ? (s === 'l' ? X - 34 : R + 34) : s === 'l' ? x + W : x;
      const [tx, ty] = [X + b.n.at[0], Y + b.n.at[1]];
      const elbow = s === 'l' ? X - 11 : X + 311;
      const line = `<path d="M${elbow} ${ty}H${tx}" stroke="#fff" stroke-width="5"/><path d="M${from} ${mid.toFixed(1)}L${elbow} ${ty}L${tx} ${ty}" fill="none" stroke="#b3203a" stroke-width="2" marker-end="url(#tip)"/>`;
      return line + (b.letter ? badge(s === 'l' ? X - 48 : R + 48, mid, b.letter, 16)
        : `<rect x="${x}" y="${top[i].toFixed(1)}" width="${W}" height="${b.h}" rx="7" fill="#fff6d6" stroke="#d9bf73"/>${lines(x + 9, top[i] + F + 7, b.rows, { size: F, anchor: 'start', gap: G })}${o.tags?.[b.n.key] ? badge(s === 'l' ? X - 34 : wide - 22, top[i], o.tags[b.n.key], 13) : ''}`);
    }).join('');
  };
  const said = notes.map((n) => (o.letters?.[n.key] ? `${o.letters[n.key]} points to the ${NAMES[n.key] ?? n.key}` : (o.tags?.[n.key] ? `${o.tags[n.key]} marks the note ` : '') + (o.notes?.[n.key] ?? n.text))).join('; ');
  return {
    title: p.name,
    alt: `Visualisation diagram: ${p.name}. The design shows ${p.what}.${said ? ` Notes around it: ${said}.` : ''}`,
    svg: sheet(wide, 488, `<svg x="${X}" y="${Y}" width="300" height="440" viewBox="0 0 300 440">${drawn(p, o)}</svg><rect x="${X}" y="${Y}" width="300" height="440" fill="none" stroke="${INK}" stroke-width="2"/>${side('l')}${side('r')}`),
  };
}
/** Used in descriptions, so a letter never names its part's design role. */
const NAMES: Record<string, string> = {
  heading: 'large words at the top', subheading: 'line of smaller words under them', picture: 'main picture', background: 'area behind everything', details: 'lines of text near the bottom',
  logo: 'round or shield-shaped badge', qr: 'square pattern to scan', price: 'tilted label with £12', bunting: 'row of flags', moon: 'large moon', offer: 'popcorn picture and words', cakes: 'row of cakes', target: 'red bar', icons: 'row of three round pictures',
};
export const inline = (svg: string, label: string) => svg.replace('<svg ', `<svg role="img" aria-label="${esc(label)}" `);
