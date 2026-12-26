// Diagrams for TA2 to TA5. Large text and few words, so they can be read on a
// phone and by people who find reading hard.
import { arrow, INK, lines, sheet, text, wrap } from '../../../src/examprep/art/kit';

const BLUE = ['#e3f0ff', '#2563a8'], GREEN = ['#e7f7ee', '#18794e'], AMBER = ['#fff1da', '#a85b00'], PURPLE = ['#f3e8ff', '#6d3fb0'], RED = ['#ffe9e4', '#b3341a'], PLAIN = ['#ffffff', INK];
type Colour = string[];
const rect = (x: number, y: number, w: number, hgt: number, [fill, stroke]: Colour = PLAIN, r = 12, width = 2.4) => `<rect x="${x}" y="${y}" width="${w}" height="${hgt}" rx="${r}" fill="${fill}" stroke="${stroke}" stroke-width="${width}"/>`;
const say = (x: number, y: number, s: string, o: Parameters<typeof text>[3] = {}) => text(x, y, s, { size: 16, ...o });
const bold = (x: number, y: number, s: string, o: Parameters<typeof text>[3] = {}) => text(x, y, s, { size: 18, bold: true, ...o });
const para = (x: number, y: number, s: string, w: number, size = 16) => lines(x, y, wrap(s, w, size), { size, gap: size * 1.35 });
const box = (x: number, y: number, w: number, hgt: number, c: Colour, title: string, body = '') => rect(x, y, w, hgt, c) + bold(x + w / 2, y + 30, title) + (body ? para(x + w / 2, y + 56, body, w - 20) : '');
const line = (d: string, colour = INK, width = 2.4) => `<path d="${d}" fill="none" stroke="${colour}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round"/>`;
const dot = (x: number, y: number, r: number, fill: string, stroke = INK) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}" stroke="${stroke}" stroke-width="2.4"/>`;
const person = (x: number, y: number, fill = '#f3e8ff') => dot(x, y, 15, fill) + `<path d="M${x - 26} ${y + 62}Q${x - 26} ${y + 23} ${x} ${y + 23}T${x + 26} ${y + 62}Z" fill="${fill}" stroke="${INK}" stroke-width="2.4"/>`;
const screen = (x: number, y: number, w = 84, hgt = 58, fill = '#fff') => rect(x, y, w, hgt, [fill, INK], 6) + line(`M${x + w / 2} ${y + hgt}v12M${x + w / 2 - 20} ${y + hgt + 13}h40`);
const tick = (x: number, y: number) => line(`M${x} ${y}l7 8l14 -17`, '#18794e', 5);
const cross = (x: number, y: number) => line(`M${x} ${y - 9}l17 17m0 -17l-17 17`, '#b3341a', 5);
const page = (x: number, y: number, fill = '#fff') => `<path d="M${x} ${y}h26l12 12v38h-38z" fill="${fill}" stroke="${INK}" stroke-width="2.4"/>` + line(`M${x + 8} ${y + 22}h20M${x + 8} ${y + 31}h20M${x + 8} ${y + 40}h13`, INK, 2);

export const ta2Diagrams = [
  {
    name: 'hci-two-way', title: 'Input and output',
    alt: 'A person on the left and a cash machine on the right. An arrow from the person to the machine is labelled Input: Maya presses £20. An arrow back from the machine to the person is labelled Output: Please take your cash.',
    svg: sheet(640, 250, [
      person(80, 88), bold(80, 184, 'Person'),
      rect(510, 40, 100, 120, BLUE), rect(526, 54, 68, 40, PLAIN, 5), ...[0, 1, 2, 3, 4, 5].map((i) => rect(530 + (i % 3) * 22, 104 + Math.floor(i / 3) * 20, 15, 13, PLAIN, 3, 1.8)), bold(560, 190, 'Device'),
      arrow('M126 84H498', { width: 3.4, colour: '#2563a8' }), bold(312, 42, 'Input'), say(312, 68, 'Maya presses £20'),
      arrow('M498 142H126', { width: 3.4, colour: '#18794e' }), bold(312, 174, 'Output'), say(312, 200, '“Please take your cash”'),
    ].join('')),
  },
  {
    name: 'hci-displays', title: 'The same information on three displays',
    alt: 'The same run shown on three displays. A small watch shows only 5.2 km. A phone shows distance, time and heart rate. A large monitor shows all of these with a map and a chart.',
    svg: sheet(640, 300, [
      rect(62, 40, 34, 170, ['#d9dee8', INK], 8), rect(34, 80, 90, 90, ['#fff', INK], 20), bold(79, 124, '5.2'), say(79, 146, 'km'), bold(79, 246, 'Watch'), say(79, 272, 'one number'),
      rect(178, 40, 100, 172, ['#fff', INK], 14), bold(228, 80, '5.2 km'), bold(228, 122, '28 min'), bold(228, 164, '142 bpm'), bold(228, 246, 'Phone'), say(228, 272, 'a few numbers'),
      rect(330, 34, 286, 164, ['#fff', INK], 8), line('M473 198v14M433 213h80'), bold(395, 66, '5.2 km', { size: 16 }), bold(395, 92, '28 min', { size: 16 }), bold(395, 118, '142 bpm', { size: 16 }),
      rect(458, 46, 144, 84, GREEN, 6), line('M470 118q20 -50 48 -30t70 -30', '#b3341a', 3.4), say(530, 66, 'Map', { size: 14 }),
      ...[18, 30, 24, 38, 28, 34].map((v, i) => `<rect x="${352 + i * 42}" y="${186 - v}" width="26" height="${v}" fill="#2563a8"/>`), bold(473, 246, 'Monitor'), say(473, 272, 'numbers, a map and a chart'),
    ].join('')),
  },
  {
    name: 'hci-five-methods', title: 'Five ways to interact',
    alt: 'Five pictures. Gesture: a hand waves in front of a sensor without touching it. Keyboard: keys. Mouse: a mouse and a pointer. Touch: a finger on a screen. Voice: a microphone with sound waves.',
    svg: sheet(640, 220, [
      ...['Gesture', 'Keyboard', 'Mouse', 'Touch', 'Voice'].map((t, i) => rect(12 + i * 125, 16, 116, 188, [BLUE, GREEN, AMBER, PURPLE, RED][i]) + bold(70 + i * 125, 158, t) + say(70 + i * 125, 184, ['in the air', 'press keys', 'point, click', 'on screen', 'speak'][i], { size: 14 })),
      `<path d="M46 116V74a5 5 0 0 1 10 0V60a5 5 0 0 1 10 0V54a5 5 0 0 1 10 0V62a5 5 0 0 1 10 0V94q0 22 -20 22z" fill="#fff" stroke="${INK}" stroke-width="2.4"/>`, line('M34 64q-6 12 0 26M100 64q6 12 0 26', '#2563a8', 3.4),
      rect(150, 62, 90, 54, PLAIN, 7), ...[0, 1, 2, 3, 4, 5, 6, 7].map((i) => rect(157 + (i % 4) * 20, 69 + Math.floor(i / 4) * 15, 15, 10, PLAIN, 2, 1.6)), rect(172, 100, 46, 9, PLAIN, 2, 1.6),
      rect(284, 54, 42, 66, PLAIN, 21), line('M305 54v24M284 80h42'), line('M340 66l0 26l7 -6l6 12', INK, 3),
      rect(410, 40, 58, 84, PLAIN, 8), dot(438, 72, 12, '#ffe08a'), `<path d="M432 126V80a6 6 0 0 1 12 0v22l16 6v18z" fill="#fff" stroke="${INK}" stroke-width="2.4"/>`,
      rect(556, 42, 26, 48, PLAIN, 13), line('M546 74q0 28 23 28t23 -28M569 102v16M555 119h28'), line('M604 54q8 12 0 26M614 46q12 20 0 42', '#b3341a', 3),
    ].join('')),
  },
];

export const ta3Diagrams = [
  {
    name: 'data-to-information', title: 'From data to information',
    alt: 'Data, 28, plus context, number of pupils on the trip, becomes information: 28 pupils are going on the trip.',
    svg: sheet(640, 200, [
      box(16, 34, 130, 130, BLUE, 'Data'), text(81, 124, '28', { size: 34, bold: true }), text(170, 112, '+', { size: 34, bold: true }),
      box(194, 34, 160, 130, AMBER, 'Context', 'Number of pupils on the trip'), arrow('M366 100H416', { width: 3.4 }),
      box(428, 34, 196, 130, GREEN, 'Information', '28 pupils are going on the trip'),
    ].join('')),
  },
  {
    name: 'validation-verification', title: 'Validation and verification',
    alt: 'Two rows. Validation: the age 140 is compared with the rule 11 to 16 and is rejected. Verification: the number on the screen, 900132, is compared with the number on the paper form, 900123, and a copying mistake is found.',
    svg: sheet(640, 340, [
      rect(12, 12, 616, 150, ['#eef6ff', '#2563a8']), bold(30, 42, 'Validation: does it follow the rule?', { anchor: 'start' }),
      rect(40, 66, 150, 72, PLAIN), say(115, 92, 'Age typed'), bold(115, 122, '140'), say(228, 110, 'against', { size: 15 }), rect(268, 66, 160, 72, AMBER), say(348, 92, 'Rule'), bold(348, 122, '11 to 16'), cross(462, 102), bold(500, 108, 'Rejected', { anchor: 'start' }),
      rect(12, 178, 616, 150, ['#f6f0ff', '#6d3fb0']), bold(30, 208, 'Verification: does it match the original?', { anchor: 'start' }),
      rect(40, 232, 150, 72, PLAIN), say(115, 258, 'On the screen'), bold(115, 288, '900132'), say(228, 276, 'against', { size: 15 }), rect(268, 232, 160, 72, AMBER), say(348, 258, 'On the paper'), bold(348, 288, '900123'), cross(462, 268), bold(500, 264, 'Copying', { anchor: 'start' }), bold(500, 288, 'mistake', { anchor: 'start' }),
    ].join('')),
  },
  {
    name: 'validation-form', title: 'A form that checks data',
    alt: 'A trip form with three boxes. Surname is empty, with the message Please enter a surname, from a presence check. Age is 140, with the message Enter an age from 11 to 16, from a range check. Date of birth shows the pattern underscore underscore slash underscore underscore slash four underscores, from an input mask.',
    svg: sheet(640, 316, [
      rect(12, 12, 616, 292, ['#ffffff', INK]), bold(32, 44, 'Trip form', { anchor: 'start', size: 20 }),
      ...([['Surname', '', 'Please enter a surname', 'Presence check'], ['Age', '140', 'Enter an age from 11 to 16', 'Range check'], ['Date of birth', '__ / __ / ____', 'Day, month, year', 'Input mask']] as const).map(([label, value, note, tool], i) => {
        const y = 66 + i * 78, bad = i < 2;
        return bold(32, y + 28, label, { anchor: 'start', size: 16 }) + rect(168, y, 190, 40, [bad ? '#fff3f0' : '#fff', bad ? '#b3341a' : INK], 6) + say(180, y + 26, value, { anchor: 'start' }) + say(168, y + 60, note, { anchor: 'start', size: 14, fill: bad ? '#9b2c14' : INK }) + arrow(`M446 ${y + 20}H368`, { width: 2.4 }) + rect(452, y, 160, 40, AMBER, 8) + bold(532, y + 26, tool, { size: 15 });
      }),
    ].join('')),
  },
  {
    name: 'limited-choice', title: 'Three kinds of limited choice',
    alt: 'Drop-down list: a box that opens to show tutor groups, and one is chosen. Radio buttons: two round buttons, school lunch is chosen. Tick list: four square boxes, nuts and milk are both ticked.',
    svg: sheet(640, 260, [
      ...['Drop-down list', 'Radio buttons', 'Tick list'].map((t, i) => rect(12 + i * 209, 12, 198, 236, [BLUE, GREEN, PURPLE][i]) + bold(111 + i * 209, 42, t) + say(111 + i * 209, 234, ['choose one', 'choose one', 'choose several'][i])),
      rect(36, 62, 150, 36, PLAIN, 6), say(48, 86, '10B', { anchor: 'start' }), line('M160 76l8 8l8 -8', INK, 3), rect(36, 98, 150, 108, PLAIN, 0), ...['10A', '10B', '10C', '10D'].map((g, i) => (i === 1 ? '<rect x="38" y="125" width="146" height="26" fill="#cfe2fb"/>' : '') + say(48, 118 + i * 26, g, { anchor: 'start' })),
      ...['School lunch', 'Packed lunch'].map((g, i) => dot(252, 100 + i * 46, 11, '#fff') + (i ? '' : dot(252, 100, 4, INK)) + say(272, 106 + i * 46, g, { anchor: 'start' })),
      ...['Nuts', 'Eggs', 'Milk', 'Fish'].map((g, i) => rect(458, 68 + i * 36, 22, 22, PLAIN, 4) + (i % 2 ? '' : line(`M462 ${79 + i * 36}l5 6l9 -12`, '#18794e', 4)) + say(492, 85 + i * 36, g, { anchor: 'start' })),
    ].join('')),
  },
  {
    name: 'storage-locations', title: 'Where data can be stored',
    alt: 'Three groups. Logical: cloud. Physical, internal: primary hard drive and network drive. Physical, external: portable HDD, portable SSD, NAS device, USB flash drive and wireless drive.',
    svg: sheet(640, 300, [
      rect(12, 12, 170, 276, BLUE), bold(97, 42, 'Logical'), `<path d="M56 142q-24 0 -24 -22t24 -22q4 -28 34 -28t36 26q26 0 26 23t-24 23z" fill="#fff" stroke="${INK}" stroke-width="2.4"/>`, bold(97, 184, 'Cloud', { size: 17 }), para(97, 212, 'over the internet', 150),
      rect(196, 12, 432, 276, ['#fffaf0', '#a85b00']), bold(412, 42, 'Physical'),
      rect(210, 58, 190, 216, AMBER), bold(305, 86, 'Internal', { size: 17 }), ...['Primary hard drive', 'Network drive'].map((s, i) => say(305, 124 + i * 34, s)),
      rect(414, 58, 200, 216, GREEN), bold(514, 86, 'External', { size: 17 }), ...['Portable HDD', 'Portable SSD', 'NAS device', 'USB flash drive', 'Wireless drive'].map((s, i) => say(514, 124 + i * 34, s)),
    ].join('')),
  },
  {
    name: 'test-data-line', title: 'Test data for ages 11 to 16',
    alt: 'A number line from 9 to 18. 11 and 16 are extreme. 12 to 15 are valid. 9, 10, 17 and 18 are invalid. The range from 11 to 16 is marked accepted, and the numbers outside it are marked rejected.',
    svg: sheet(640, 250, [
      rect(148, 24, 344, 104, ['#e7f7ee', '#18794e']), bold(320, 52, 'Accepted'), bold(76, 52, 'Rejected'), bold(564, 52, 'Rejected'),
      line('M20 94H620', INK, 3),
      ...[9, 10, 11, 12, 13, 14, 15, 16, 17, 18].map((n, i) => { const x = 50 + i * 60, c = n < 11 || n > 16 ? RED : n === 11 || n === 16 ? AMBER : PLAIN; return dot(x, 94, 22, c[0], c[1]) + bold(x, 100, String(n)); }),
      ...([[60, RED, 'Invalid', 'breaks the rule'], [246, AMBER, 'Extreme', 'on the edge'], [432, GREEN, 'Valid', 'normal data']] as const).map(([x, c, t, s]) => rect(x, 158, 160, 70, c as unknown as Colour) + bold(x + 80, 186, t) + say(x + 80, 212, s)),
    ].join('')),
  },
];

export const ta4Diagrams = [
  {
    name: 'dos-attack', title: 'A denial of service attack',
    alt: 'An attacker sends a very large number of requests to a website. The website is full. A real customer cannot get in.',
    svg: sheet(640, 280, [
      person(76, 50, '#ffe9e4'), bold(76, 136, 'Attacker'), person(76, 172, '#e7f7ee'), bold(76, 258, 'Customer'),
      ...[36, 54, 72, 90, 108].map((y) => arrow(`M130 ${y}H410`, { width: 3, colour: '#b3341a' })), bold(270, 26, 'Too many requests'),
      rect(422, 24, 200, 176, BLUE), screen(480, 56), bold(522, 158, 'Website'), say(522, 184, 'Too busy to answer'),
      arrow('M130 204H350', { width: 3, colour: '#18794e' }), cross(366, 204), say(250, 236, 'Cannot get in'),
    ].join('')),
  },
  {
    name: 'virus-worm', title: 'How a virus and a worm spread',
    alt: 'Virus: an infected file is opened by a person, and then the computer is infected. Worm: one infected computer sends copies to three other computers by itself, with no person.',
    svg: sheet(640, 330, [
      rect(12, 12, 616, 140, ['#fff8ec', '#a85b00']), bold(30, 42, 'Virus: a person opens a file', { anchor: 'start' }),
      page(70, 66, '#ffe9e4'), say(90, 140, 'Infected file', { size: 15 }), arrow('M140 92H258', { width: 3 }), person(300, 64), arrow('M342 92H460', { width: 3 }), screen(478, 58, 78, 52, '#ffe9e4'), say(517, 144, 'Infected', { size: 15 }),
      rect(12, 166, 616, 152, ['#ffefeb', '#b3341a']), bold(30, 196, 'Worm: it copies itself', { anchor: 'start' }),
      screen(70, 220, 78, 52, '#ffe9e4'), ...[196, 236, 276].map((y) => arrow(`M166 246L446 ${y}`, { width: 3, colour: '#b3341a' }) + rect(460, y - 14, 46, 28, ['#ffe9e4', INK], 4) + say(520, y + 6, 'Infected', { anchor: 'start', size: 15 })), say(250, 300, 'No person is needed'),
    ].join('')),
  },
  {
    name: 'transit-rest', title: 'Data in transit and at rest',
    alt: 'At rest: a file is saved on a laptop and is not moving. In transit: a file moves across a network from one laptop to another.',
    svg: sheet(640, 230, [
      rect(12, 12, 220, 206, BLUE), bold(122, 44, 'At rest'), screen(76, 66, 92, 62), page(103, 72), para(122, 176, 'Saved on a device', 200),
      rect(246, 12, 382, 206, GREEN), bold(437, 44, 'In transit'), screen(266, 70, 84, 58), screen(524, 70, 84, 58), page(418, 72), arrow('M356 98H410', { width: 3 }), arrow('M464 98H518', { width: 3 }), say(437, 176, 'Moving across a network'),
    ].join('')),
  },
  {
    name: 'protection-groups', title: 'Three groups of prevention measures',
    alt: 'Physical measures guard the place or device, for example a keypad. Logical measures use software and settings, for example passwords. Secure destruction removes old data so nobody can bring it back, for example a shredded drive.',
    svg: sheet(640, 270, [
      ...([[BLUE, 'Physical', 'Guards the place or the device', 'Keypad'], [PURPLE, 'Logical', 'Uses software and settings', 'Password'], [AMBER, 'Destruction', 'Removes old data for ever', 'Crushed drive']] as const).map(([c, t, s, e], i) => rect(12 + i * 209, 12, 198, 246, c as unknown as Colour) + bold(111 + i * 209, 44, t) + para(111 + i * 209, 74, s, 180) + say(111 + i * 209, 242, e, { bold: true })),
      rect(82, 122, 58, 92, PLAIN, 8), ...[...Array(9)].map((_, i) => rect(90 + (i % 3) * 15, 134 + Math.floor(i / 3) * 24, 11, 15, PLAIN, 3, 1.8)),
      rect(262, 146, 116, 44, PLAIN, 8), ...[0, 1, 2, 3, 4].map((i) => dot(280 + i * 20, 168, 4.5, INK)),
      rect(488, 126, 84, 82, PLAIN, 8), dot(530, 166, 26, '#fff'), line('M484 134l30 22l-10 18l32 10l-6 22', '#b3341a', 4),
    ].join('')),
  },
];

export const ta5Diagrams = [
  {
    name: 'communication-chain', title: 'From message to audience',
    alt: 'Four steps joined by arrows. Type: a video. Software and device: made on a laptop. Channel: put on a website. Audience: seen by families.',
    svg: sheet(640, 200, [
      ...([[BLUE, 'Type', 'a video'], [GREEN, 'Create', 'on a laptop'], [AMBER, 'Channel', 'a website'], [PURPLE, 'Audience', 'families']] as const).map(([c, t, s], i) => rect(12 + i * 160, 22, 128, 156, c as unknown as Colour) + bold(76 + i * 160, 52, t) + say(76 + i * 160, 160, s) + (i < 3 ? arrow(`M${143 + i * 160} 100h24`, { width: 3.4 }) : '')),
      rect(46, 74, 60, 44, PLAIN, 6), `<path d="M68 84v24l20 -12z" fill="${INK}"/>`, screen(204, 70, 64, 42), rect(364, 68, 64, 54, PLAIN, 5), line('M364 82h64'), line('M374 94h44M374 106h30', INK, 2), person(538, 80), person(574, 80),
    ].join('')),
  },
  {
    name: 'dtp-layout', title: 'A leaflet made with DTP software',
    alt: 'A leaflet with a heading across the top, a picture box on the left, two columns of text on the right and a logo in the bottom corner. Labels say: heading, picture box, columns and logo.',
    svg: sheet(640, 330, [
      rect(160, 16, 320, 298, PLAIN, 4), rect(174, 30, 292, 46, BLUE, 4), bold(320, 60, 'Summer Fair'),
      rect(174, 90, 130, 150, GREEN, 4), dot(210, 124, 12, '#ffe08a'), `<path d="M180 234l40 -60l26 36l18 -22l34 46z" fill="#fff" stroke="${INK}" stroke-width="2.4"/>`,
      ...[318, 396].map((x) => [0, 1, 2, 3, 4, 5, 6, 7, 8].map((i) => line(`M${x} ${98 + i * 17}h${i === 8 ? 36 : 66}`, '#7a8399', 4)).join('')), rect(412, 256, 54, 44, PURPLE, 6), say(439, 284, 'Logo', { size: 14 }), say(174, 276, 'Saturday 3 July', { anchor: 'start', bold: true }), say(174, 300, 'Green Street Park', { anchor: 'start' }),
      bold(70, 58, 'Heading', { size: 16 }), arrow('M112 53H166'), bold(70, 162, 'Picture box', { size: 16 }), arrow('M126 156H166'), bold(560, 142, 'Columns', { size: 16 }), arrow('M516 137H470'), bold(560, 284, 'Logo', { size: 16 }), arrow('M532 279H474'),
    ].join('')),
  },
  {
    name: 'devices-create-view', title: 'Which device, and where?',
    alt: 'Easy to carry: smartphone and tablet. A laptop can be carried and is good for creating work. For a group in one room: smart TV for watching, and smartboard for writing and showing.',
    svg: sheet(640, 260, [
      ...([[BLUE, 'Easy to carry', 12], [GREEN, 'Good for creating', 221], [AMBER, 'For a group', 430]] as const).map(([c, t, x]) => rect(x, 12, 198, 236, c as unknown as Colour) + bold(x + 99, 44, t)),
      rect(48, 98, 38, 70, PLAIN, 7), say(67, 222, 'Smartphone', { size: 15 }), rect(122, 82, 66, 88, PLAIN, 7), say(155, 200, 'Tablet', { size: 15 }),
      rect(268, 84, 104, 68, PLAIN, 6), `<path d="M250 170h140l-12 -16H262z" fill="#fff" stroke="${INK}" stroke-width="2.4"/>`, say(320, 208, 'PC or laptop'),
      rect(446, 70, 104, 60, ['#d9dee8', INK], 5), say(498, 152, 'Smart TV', { size: 15 }), rect(500, 164, 112, 50, PLAIN, 3), line('M514 200q14 -26 28 -8t30 -14', '#2563a8', 3.4), say(556, 236, 'Smartboard', { size: 15 }),
    ].join('')),
  },
  {
    name: 'connection-range', title: 'How far does each connection reach?',
    alt: 'Four bars that show distance. Bluetooth reaches across a room. Wi-Fi reaches around a building. A wired connection reaches as far as the cable. 4G and 5G reach across a town or further.',
    svg: sheet(640, 260, [
      ...([['Bluetooth', 90, PURPLE, 'one room'], ['Wired', 170, AMBER, 'as far as the cable'], ['Wi-Fi', 240, BLUE, 'one building'], ['4G / 5G', 440, GREEN, 'towns and roads']] as const).map(([t, w, c, s], i) => { const y = 24 + i * 56; return bold(132, y + 29, t, { anchor: 'end' }) + rect(148, y, w, 44, c as unknown as Colour, 8) + (w > 300 ? say(164, y + 28, s, { anchor: 'start' }) : say(160 + w, y + 28, s, { anchor: 'start' })); }),
    ].join('')),
  },
];
