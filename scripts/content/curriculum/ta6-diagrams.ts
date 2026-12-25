// Diagrams for TA6. Kept in the diagram library, so they can be replaced in
// Content management.
import { arrow, INK, lines, sheet, text, wrap } from '../../../src/examprep/art/kit';

const box = (x: number, y: number, w: number, hgt: number, fill: string, stroke: string, title: string, body: string) =>
  `<rect x="${x}" y="${y}" width="${w}" height="${hgt}" rx="12" fill="${fill}" stroke="${stroke}" stroke-width="2"/>` +
  text(x + w / 2, y + 28, title, { size: 17, bold: true }) + lines(x + w / 2, y + 52, wrap(body, w - 20, 13.5), { size: 13.5, gap: 18 });
const COLOUR = { things: ['#e3f0ff', '#2563a8'], data: ['#e7f7ee', '#18794e'], processes: ['#fff1da', '#a85b00'], people: ['#f3e8ff', '#6d3fb0'] };
const pillar = (x: number, y: number, k: keyof typeof COLOUR, title: string, body: string) => box(x, y, 230, 104, COLOUR[k][0], COLOUR[k][1], title, body);
const person = (x: number, y: number) => `<circle cx="${x}" cy="${y}" r="14" fill="#f3e8ff" stroke="${INK}" stroke-width="2.5"/><path d="M${x - 24} ${y + 58}Q${x - 24} ${y + 22} ${x} ${y + 22}T${x + 24} ${y + 58}Z" fill="#f3e8ff" stroke="${INK}" stroke-width="2.5"/>`;
const sensor = (x: number, y: number) => `<rect x="${x}" y="${y}" width="58" height="58" rx="10" fill="#fff" stroke="${INK}" stroke-width="2.5"/><path d="M${x + 29} ${y + 14}v20" stroke="#c2410c" stroke-width="6" stroke-linecap="round"/><circle cx="${x + 29}" cy="${y + 40}" r="8" fill="#c2410c"/>`;
const heater = (x: number, y: number) => `<rect x="${x}" y="${y}" width="84" height="58" rx="8" fill="#fff" stroke="${INK}" stroke-width="2.5"/>${[14, 28, 42, 56, 70].map((d) => `<path d="M${x + d} ${y + 10}v38" stroke="#a85b00" stroke-width="5" stroke-linecap="round"/>`).join('')}`;
const lamp = (x: number, y: number) => `<path d="M${x} ${y + 30}L${x + 12} ${y}H${x + 44}L${x + 56} ${y + 30}Z" fill="#ffe08a" stroke="${INK}" stroke-width="2.5"/><path d="M${x + 28} ${y + 30}V${y + 62}M${x + 12} ${y + 64}H${x + 44}" stroke="${INK}" stroke-width="3.5" stroke-linecap="round"/>`;
const label = (x: number, y: number, s: string) => text(x, y, s, { size: 13.5 });

export const diagrams = [
  {
    name: 'ioe-pillars-cycle', title: 'How the four pillars work together',
    alt: 'Four boxes joined in a circle by arrows. Things: the wrist monitor measures the heart. An arrow labelled sends leads to Data: 135 beats per minute. An arrow labelled is checked by leads to Processes: is it in the patient’s range? An arrow labelled alerts leads to People: the nurse helps the patient. An arrow labelled look after leads back to Things.',
    svg: sheet(640, 340, [
      pillar(20, 24, 'things', 'Things', 'The wrist monitor measures the patient’s heart'),
      pillar(390, 24, 'data', 'Data', 'The reading is 135 beats per minute'),
      pillar(390, 212, 'processes', 'Processes', 'The system checks: is it in the patient’s range?'),
      pillar(20, 212, 'people', 'People', 'The nurse reads the alert and helps the patient'),
      arrow('M254 76H384', { width: 2.6 }), text(320, 66, 'sends', { size: 14, bold: true }),
      arrow('M505 132V206', { width: 2.6 }), text(515, 174, 'is checked by', { size: 14, bold: true, anchor: 'start' }),
      arrow('M386 264H256', { width: 2.6 }), text(320, 254, 'alerts', { size: 14, bold: true }),
      arrow('M135 208V134', { width: 2.6 }), text(145, 174, 'look after', { size: 14, bold: true, anchor: 'start' }),
    ].join('')),
  },
  {
    name: 'ioe-d2d-h2d', title: 'Device to device and human to device',
    alt: 'Two rows. In the first row, device to device, a temperature sensor sends the message “16 °C, too cold” to a heater, which switches on. No person is involved. In the second row, human to device, a person says “Turn on the lamp” to a phone, and the lamp responds.',
    svg: sheet(640, 356, [
      `<rect x="14" y="14" width="612" height="158" rx="12" fill="#eef6ff"/>`, text(32, 42, 'Device to device (D2D)', { size: 17, bold: true, anchor: 'start' }),
      sensor(70, 66), label(99, 148, 'Temperature sensor'), arrow('M150 94H470', { width: 2.6 }), text(310, 84, '“16 °C: too cold”', { size: 14, bold: true }), label(310, 116, 'No person gives an instruction'), heater(484, 66), label(526, 148, 'Heater switches on'),
      `<rect x="14" y="184" width="612" height="158" rx="12" fill="#f6effd"/>`, text(32, 212, 'Human to device (H2D)', { size: 17, bold: true, anchor: 'start' }),
      person(96, 238), label(96, 322, 'A person starts it'), arrow('M140 268H470', { width: 2.6 }), text(306, 258, '“Turn on the lamp”', { size: 14, bold: true }), label(306, 290, 'The device follows the instruction'), lamp(496, 234), label(526, 322, 'Lamp switches on'),
    ].join('')),
  },
  {
    name: 'ioe-internet-web', title: 'The internet and the World Wide Web',
    alt: 'A wrist monitor sends a reading of 85 beats per minute along a line labelled internet to the hospital’s system. From the system, another line labelled internet leads to a doctor’s laptop. On the laptop, a browser shows a web page with a chart of the readings. The page is labelled World Wide Web.',
    svg: sheet(640, 270, [
      `<rect x="24" y="86" width="104" height="88" rx="14" fill="#e3f0ff" stroke="#2563a8" stroke-width="2"/><rect x="52" y="104" width="48" height="36" rx="8" fill="#fff" stroke="${INK}" stroke-width="2.5"/>`, text(76, 128, '85', { size: 16, bold: true }), label(76, 162, 'BPM'), label(76, 200, 'Wrist monitor'),
      `<rect x="258" y="74" width="112" height="112" rx="12" fill="#fff1da" stroke="#a85b00" stroke-width="2"/>${[92, 118, 144].map((y) => `<rect x="276" y="${y}" width="76" height="18" rx="4" fill="#fff" stroke="${INK}" stroke-width="2"/><circle cx="342" cy="${y + 9}" r="3.5" fill="#18794e"/>`).join('')}`, label(314, 212, 'Hospital’s system'),
      `<rect x="476" y="62" width="146" height="106" rx="8" fill="#fff" stroke="${INK}" stroke-width="2.5"/><rect x="476" y="62" width="146" height="20" rx="8" fill="#6d3fb0"/><circle cx="488" cy="72" r="3" fill="#fff"/><circle cx="499" cy="72" r="3" fill="#fff"/><path d="M490 148L512 128L532 138L556 108L580 120L606 98" fill="none" stroke="#18794e" stroke-width="3.5"/><path d="M462 176H636L624 168H474Z" fill="#cbd3e6" stroke="${INK}" stroke-width="2"/>`, label(549, 204, 'Doctor’s laptop'),
      arrow('M132 130H252', { width: 2.6 }), text(192, 120, 'internet', { size: 15, bold: true, fill: '#2563a8' }),
      arrow('M374 130H470', { width: 2.6 }), text(422, 120, 'internet', { size: 15, bold: true, fill: '#2563a8' }),
      text(549, 44, 'World Wide Web', { size: 15, bold: true, fill: '#6d3fb0' }),
      label(320, 250, 'The internet carries the data. The Web is the page that shows it.'),
    ].join('')),
  },
];
