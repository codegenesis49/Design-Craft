// Ready-made pictures for visualisation diagrams. They are drawn here as small
// SVGs, so a saved design only stores the picture's id, nothing is downloaded
// and exports work without a connection. All brands and people are made up.
export type AssetGroup = 'Logos' | 'Pictures' | 'Icons' | 'Backgrounds';
export type DesignAsset = {
  id: string;
  name: string;
  group: AssetGroup;
  /** Words in a brief that make this picture useful for it. */
  words: string;
  w: number;
  h: number;
  body: string;
};

const I = '#1d2440';
const line = (d: string, w = 3, c = I, more = '') => `<path d="${d}" fill="none" stroke="${c}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"${more}/>`;
const word = (x: number, y: number, s: string, size: number, fill: string, fit?: number) =>
  `<text x="${x}" y="${y}" font-size="${size}" font-weight="700" font-family="Verdana, Arial, sans-serif" text-anchor="middle" fill="${fill}"${fit ? ` textLength="${fit}" lengthAdjust="spacingAndGlyphs"` : ''}>${s}</text>`;
const ball = (x: number, y: number, r: number) =>
  `<g transform="translate(${x} ${y}) scale(${r / 20})"><circle r="20" fill="#fff" stroke="${I}" stroke-width="2.5"/><path d="M0 -8L7.600 -2.500L4.700 6.500H-4.700L-7.600 -2.500Z" fill="${I}"/>${line('M0 -8V-19M7.600 -2.500L18 -6M4.700 6.500L11 16M-4.700 6.500L-11 16M-7.600 -2.500L-18 -6', 2.2)}</g>`;
/** A person mid-stride: (x, y) is the hip. */
const person = (x: number, y: number, top: string, skin: string, hair: string, s = 1, legs = 'M0 0L16 18L10 40M0 0L-14 16L-34 18', arms = 'M4 -32L22 -20L34 -32M4 -32L-14 -22L-20 -6') =>
  `<g transform="translate(${x} ${y}) scale(${s})">${line(legs, 9, skin)}${line(arms, 7, skin)}${line('M4 -32L0 -4', 19, top)}${line('M-3 0L4 0', 15, I)}<circle cx="8" cy="-54" r="11" fill="${skin}"/><path d="M-3 -54a11 11 0 0 1 21 -5q-9 1 -11 4q-4 3 -10 1z" fill="${hair}"/></g>`;
const field = (w: number, h: number) =>
  `<rect width="${w}" height="${h}" fill="#bfe6f7"/><path d="M0 ${h * 0.46}q${w * 0.25} -26 ${w * 0.5} -8t${w * 0.5} -4V${h}H0z" fill="#6dbb66"/><path d="M0 ${h * 0.62}H${w}V${h}H0z" fill="#4c9f50"/>`;

const list: DesignAsset[] = [
  // ------------------------------------------------------------------ logos
  { id: 'logo-sports', name: 'Sports club logo', group: 'Logos', words: 'sport club team football match gym leisure fitness race', w: 120, h: 130,
    body: `<path d="M60 5L112 20V66Q112 104 60 125Q8 104 8 66V20Z" fill="#17468f" stroke="${I}" stroke-width="4"/><path d="M60 14L103 27V65Q103 97 60 115Q17 97 17 65V27Z" fill="none" stroke="#ffd34d" stroke-width="3"/>${ball(60, 78, 23)}${word(60, 45, 'CLUB', 19, '#fff', 58)}` },
  { id: 'logo-school', name: 'School crest', group: 'Logos', words: 'school academy pupil student open evening college library', w: 120, h: 130,
    body: `<path d="M10 10H110V66Q110 104 60 125Q10 104 10 66Z" fill="#7a1f3d" stroke="${I}" stroke-width="4"/><path d="M60 58Q42 44 22 50V88Q42 82 60 96Q78 82 98 88V50Q78 44 60 58Z" fill="#fff" stroke="${I}" stroke-width="3"/>${line('M60 58V95M31 59Q42 57 51 63M31 69Q42 67 51 73M89 59Q78 57 69 63M89 69Q78 67 69 73', 2.4)}<path d="M60 18l5 10l11 1l-8 8l2 11l-10 -5l-10 5l2 -11l-8 -8l11 -1z" fill="#ffd34d"/>` },
  { id: 'logo-shop', name: 'Shop logo', group: 'Logos', words: 'shop store supermarket online buy product sale checkout market', w: 120, h: 120,
    body: `<circle cx="60" cy="60" r="55" fill="#0e8a7b"/><path d="M32 46H88L94 96H26Z" fill="#fff"/>${line('M45 54V40a15 15 0 0 1 30 0V54', 5, '#ffd34d')}${line('M46 72Q60 86 74 72', 5, '#0e8a7b')}` },
  { id: 'logo-leaf', name: 'Nature logo', group: 'Logos', words: 'garden plant nature environment park green eco farm animal charity', w: 120, h: 120,
    body: `<circle cx="60" cy="60" r="55" fill="#e3f4d7" stroke="#2f7d3b" stroke-width="5"/><path d="M30 86Q22 34 92 28Q94 92 42 88Z" fill="#4caf50"/>${line('M26 98Q46 66 78 44M50 72L48 54M50 72L70 70', 4, '#1f5c2a')}` },
  { id: 'logo-heart', name: 'Charity logo', group: 'Logos', words: 'charity donate volunteer help health hospital surgery care fundraising', w: 120, h: 120,
    body: `<path d="M60 108C6 72 6 20 38 18Q54 18 60 34Q66 18 82 18C114 20 114 72 60 108Z" fill="#d6336c" stroke="${I}" stroke-width="4"/>${line('M24 62H44L52 46L64 80L72 62H96', 5, '#fff')}` },
  { id: 'logo-star', name: 'Event logo', group: 'Logos', words: 'event festival cinema theatre show museum concert party gallery', w: 120, h: 120,
    body: `<circle cx="60" cy="60" r="55" fill="#4b2a99"/><path d="M60 16L73 45L104 48L81 69L88 100L60 84L32 100L39 69L16 48L47 45Z" fill="#ffd34d" stroke="#fff" stroke-width="3" stroke-linejoin="round"/>` },

  // --------------------------------------------------------------- pictures
  { id: 'pic-football', name: 'Football player', group: 'Pictures', words: 'sport club team football match pitch', w: 240, h: 160,
    body: `${field(240, 160)}${line('M170 104V48H232V104', 4, '#fff')}${line('M186 48V104M201 48V104M216 48V104M170 62H232M170 76H232M170 90H232', 1, '#fff')}<ellipse cx="96" cy="144" rx="46" ry="5" fill="#2f7a37"/>${person(88, 100, '#e23b3b', '#8d5a3b', '#1d1410', 1)}${ball(134, 132, 11)}` },
  { id: 'pic-runners', name: 'Runners on a track', group: 'Pictures', words: 'sport club race run athletics fitness day track', w: 240, h: 160,
    body: `${field(240, 104)}<path d="M0 96H240V160H0Z" fill="#cf5a3a"/>${line('M0 116L240 108M0 140L240 130', 2.5, '#fff')}${person(62, 98, '#2563c9', '#e8b48c', '#6b3e1d', 0.92)}${person(128, 102, '#f2b01e', '#7a4a2f', '#191210', 0.96)}${person(194, 98, '#2f9e5b', '#c98a5f', '#2a1a12', 0.92)}` },
  { id: 'pic-team', name: 'Team photo', group: 'Pictures', words: 'sport club team members volunteer people group staff pupil community', w: 240, h: 160,
    body: `${field(240, 160)}${([[40, '#e8b48c', '#6b3e1d'], [93, '#7a4a2f', '#191210'], [147, '#c98a5f', '#2a1a12'], [200, '#f0c6a0', '#c98a2b']] as const).map(([x, s, h], i) => `<path d="M${x - 24} 160V110Q${x - 24} 90 ${x} 90T${x + 24} 110V160Z" fill="#17468f" stroke="#fff" stroke-width="2"/><rect x="${x - 6}" y="78" width="12" height="16" fill="${s}"/><circle cx="${x}" cy="64" r="19" fill="${s}"/><path d="M${x - 20} 64Q${x - 22} 40 ${x} 41T${x + 20} 64Q${x + 12} 52 ${x} 53T${x - 20} 64Z" fill="${h}"/><circle cx="${x - 7}" cy="66" r="2" fill="${I}"/><circle cx="${x + 7}" cy="66" r="2" fill="${I}"/>${line(`M${x - 6} 73Q${x} 79 ${x + 6} 73`, 2)}${word(x, 132, String(i + 7), 22, '#ffd34d')}`).join('')}` },
  { id: 'pic-trophy', name: 'Trophy', group: 'Pictures', words: 'sport club win award prize competition race results', w: 160, h: 160,
    body: `<rect width="160" height="160" fill="#fff3cf"/><path d="M80 80L-10 20V60ZM80 80L170 20V60ZM80 80L60 -10H100Z" fill="#ffe08a"/><path d="M50 26H110Q112 86 80 92Q48 86 50 26Z" fill="#f5b81c" stroke="${I}" stroke-width="4"/>${line('M50 38H30Q30 68 56 70M110 38H130Q130 68 104 70', 5, '#c98a0c')}<path d="M73 92H87V112H73Z" fill="#c98a0c"/><path d="M54 112H106V132H54Z" fill="#6b3e1d" stroke="${I}" stroke-width="3"/><path d="M80 38l5 10l11 2l-8 8l2 11l-10 -5l-10 5l2 -11l-8 -8l11 -2z" fill="#fff"/>` },
  { id: 'pic-school', name: 'School building', group: 'Pictures', words: 'school academy open evening pupil student college event', w: 240, h: 160,
    body: `<rect width="240" height="160" fill="#cdeaf8"/><path d="M0 126H240V160H0Z" fill="#76b765"/><rect x="20" y="66" width="200" height="66" fill="#d98b62" stroke="${I}" stroke-width="3"/><path d="M84 66L120 34L156 66Z" fill="#8a3b2a" stroke="${I}" stroke-width="3"/><rect x="90" y="66" width="60" height="66" fill="#e8a27c"/><rect x="106" y="96" width="28" height="36" fill="#17468f" stroke="${I}" stroke-width="2.500"/><circle cx="120" cy="56" r="8" fill="#fff" stroke="${I}" stroke-width="2"/>${line('M120 52V56H124', 1.8)}${[30, 58, 160, 188].map((x) => `<rect x="${x}" y="78" width="20" height="18" fill="#eaf7ff" stroke="${I}" stroke-width="2"/><rect x="${x}" y="104" width="20" height="18" fill="#eaf7ff" stroke="${I}" stroke-width="2"/>`).join('')}<path d="M108 160L112 132H128L132 160Z" fill="#e6dcc4"/>` },
  { id: 'pic-science', name: 'Science experiment', group: 'Pictures', words: 'school science open evening pupil lab experiment', w: 200, h: 160,
    body: `<rect width="200" height="160" fill="#e8f1ff"/><rect y="132" width="200" height="28" fill="#b98556"/><path d="M58 34H82V72L108 124Q111 132 102 132H38Q29 132 32 124L58 72Z" fill="#fff" stroke="${I}" stroke-width="3.500"/><path d="M47 98H93L105 124Q107 129 101 129H39Q33 129 35 124Z" fill="#35b27a"/><circle cx="60" cy="112" r="5" fill="#c9f5de"/><circle cx="78" cy="118" r="4" fill="#c9f5de"/><circle cx="70" cy="22" r="6" fill="#8fe0b8"/><circle cx="82" cy="10" r="4" fill="#8fe0b8"/><path d="M134 50H164V120Q164 132 149 132T134 120Z" fill="#fff" stroke="${I}" stroke-width="3.500"/><path d="M136 84H162V120Q162 130 149 130T136 120Z" fill="#e0529c"/>` },
  { id: 'pic-dinosaur', name: 'Dinosaur', group: 'Pictures', words: 'museum dinosaur gallery family children history exhibition', w: 240, h: 160,
    body: `<rect width="240" height="160" fill="#ffe7bd"/><circle cx="200" cy="34" r="18" fill="#ff9d4d"/><path d="M0 126Q60 112 120 126T240 122V160H0Z" fill="#a3b565"/><path d="M18 116Q50 112 66 88Q82 66 116 68Q138 68 146 54Q150 30 170 26Q196 22 202 36Q204 48 180 50Q170 52 168 66Q164 96 142 106L146 138H128L122 112H98L94 138H76L74 110Q50 124 18 116Z" fill="#4b9a57" stroke="${I}" stroke-width="3.500" stroke-linejoin="round"/><circle cx="178" cy="34" r="3.500" fill="${I}"/>${line('M186 44H198', 2.5)}<path d="M80 76l6 -14l8 12l8 -14l8 12l8 -13l6 12" fill="#e2733d" stroke="${I}" stroke-width="2.500" stroke-linejoin="round"/>` },
  { id: 'pic-products', name: 'Shop products', group: 'Pictures', words: 'shop store online product buy clothes sale basket', w: 240, h: 160,
    body: `<rect width="240" height="160" fill="#f3ecff"/><rect y="126" width="240" height="34" fill="#dccdf7"/><path d="M34 46L54 36Q64 48 74 36L94 46L86 66L78 62V112H50V62L42 66Z" fill="#e23b6d" stroke="${I}" stroke-width="3" stroke-linejoin="round"/><path d="M110 104V80Q124 90 134 78L162 98Q172 102 170 114H110Z" fill="#2f86eb" stroke="${I}" stroke-width="3" stroke-linejoin="round"/>${line('M110 114H170', 6, '#fff')}${line('M138 86L132 93M146 92L140 99', 2.5, '#fff')}${line('M186 84V70a17 17 0 0 1 34 0V84', 5)}<rect x="180" y="80" width="12" height="26" rx="5" fill="#f5b81c" stroke="${I}" stroke-width="2.500"/><rect x="214" y="80" width="12" height="26" rx="5" fill="#f5b81c" stroke="${I}" stroke-width="2.500"/>` },
  { id: 'pic-groceries', name: 'Fruit and vegetables', group: 'Pictures', words: 'supermarket food shop market grocery healthy cafe canteen farm', w: 220, h: 160,
    body: `<rect width="220" height="160" fill="#eaf7e0"/><circle cx="72" cy="70" r="24" fill="#e23b3b" stroke="${I}" stroke-width="3"/>${line('M72 48Q72 38 80 34', 3)}<circle cx="116" cy="66" r="22" fill="#f58a1f" stroke="${I}" stroke-width="3"/><path d="M140 90Q134 50 150 34Q158 62 172 90Z" fill="#f7a23b" stroke="${I}" stroke-width="3"/>${line('M150 34Q146 22 140 20M150 34Q154 20 162 18', 4, '#3b8f45')}<path d="M34 84H186L172 138H48Z" fill="#c98d56" stroke="${I}" stroke-width="3.500"/>${line('M40 102H180M46 120H175M80 86L84 136M110 86V136M140 86L136 136', 2.5, '#8a5a30')}` },
  { id: 'pic-plant', name: 'Plant in a pot', group: 'Pictures', words: 'garden plant flower nature centre green', w: 160, h: 160,
    body: `<rect width="160" height="160" fill="#e6f5ea"/>${line('M80 108V52M80 90Q56 88 46 68M80 84Q104 80 114 62', 5, '#2f7d3b')}<path d="M46 70Q28 66 28 44Q52 44 52 68ZM114 64Q132 60 134 38Q108 40 108 62Z" fill="#4caf50"/>${[0, 72, 144, 216, 288].map((a) => `<ellipse cx="80" cy="26" rx="9" ry="14" fill="#f06aa8" transform="rotate(${a} 80 42)"/>`).join('')}<circle cx="80" cy="42" r="9" fill="#ffd34d"/><path d="M50 106H110L102 146H58Z" fill="#c8643a" stroke="${I}" stroke-width="3"/><rect x="45" y="100" width="70" height="13" rx="3" fill="#dd7a4d" stroke="${I}" stroke-width="3"/>` },
  { id: 'pic-dog', name: 'Dog', group: 'Pictures', words: 'animal pet charity dog rescue vet home', w: 160, h: 160,
    body: `<rect width="160" height="160" fill="#dff0ff"/><path d="M34 160Q34 118 80 118T126 160Z" fill="#c78a4d"/><ellipse cx="80" cy="74" rx="42" ry="44" fill="#d99b5b" stroke="${I}" stroke-width="3"/><path d="M44 44Q18 40 22 92Q36 100 46 74ZM116 44Q142 40 138 92Q124 100 114 74Z" fill="#8a5428" stroke="${I}" stroke-width="3"/><ellipse cx="80" cy="92" rx="22" ry="18" fill="#fff2df"/><circle cx="64" cy="66" r="5" fill="${I}"/><circle cx="96" cy="66" r="5" fill="${I}"/><ellipse cx="80" cy="83" rx="8" ry="6" fill="${I}"/>${line('M80 89V95M68 96Q74 103 80 96Q86 103 92 96', 3)}<path d="M50 120Q80 134 110 120V130Q80 144 50 130Z" fill="#d6336c"/>` },
  { id: 'pic-cinema', name: 'Film and popcorn', group: 'Pictures', words: 'cinema film movie ticket theatre show', w: 200, h: 160,
    body: `<rect width="200" height="160" fill="#2a1f4d"/><path d="M0 0L90 160H30ZM200 0L130 160H190Z" fill="#42317a"/><g transform="rotate(-6 70 84)"><rect x="24" y="66" width="86" height="56" rx="4" fill="#fff" stroke="${I}" stroke-width="3"/><path d="M24 48H110V66H24Z" fill="${I}"/><path d="M34 48L26 66H40L48 48ZM62 48L54 66H68L76 48ZM90 48L82 66H96L104 48Z" fill="#fff"/><path d="M58 80L82 94L58 108Z" fill="#e23b3b"/></g><circle cx="136" cy="72" r="11" fill="#fff3c4"/><circle cx="153" cy="64" r="12" fill="#ffe9a3"/><circle cx="169" cy="73" r="11" fill="#fff3c4"/><path d="M122 78H182L172 140H132Z" fill="#fff" stroke="${I}" stroke-width="3"/><path d="M134 79H146L148 139H140ZM158 79H170L165 139H156Z" fill="#e23b3b"/>` },
  { id: 'pic-concert', name: 'Music concert', group: 'Pictures', words: 'music festival concert band party event', w: 240, h: 160,
    body: `<rect width="240" height="160" fill="#2b1455"/><path d="M40 0L100 124H10ZM200 0L230 124H140Z" fill="#ff5fa2" opacity=".5"/><path d="M120 0L160 124H80Z" fill="#ffd34d" opacity=".5"/><rect y="118" width="240" height="42" fill="#160a30"/>${person(116, 92, '#22c1dc', '#7a4a2f', '#0d0816', 0.84, 'M0 0L12 14L12 36M0 0L-10 16L-14 36', 'M4 -32L24 -22L10 -10M4 -32L-16 -16L-4 -8')}<path d="M100 80q-12 6 -8 14t16 2l34 -28l-5 -6z" fill="#ff8a3d" stroke="#fff" stroke-width="1.500"/>${[14, 44, 74, 104, 134, 164, 194, 226].map((x, i) => `<circle cx="${x}" cy="${138 + (i % 2) * 6}" r="11" fill="#0b0518"/>${line(`M${x - 11} 152L${x - 14} 124M${x + 11} 152L${x + 14} ${120 + (i % 3) * 4}`, 5, '#0b0518')}`).join('')}` },
  { id: 'pic-cake', name: 'Cakes', group: 'Pictures', words: 'bake cake charity cafe food party birthday canteen', w: 200, h: 160,
    body: `<rect width="200" height="160" fill="#fff0f5"/><ellipse cx="100" cy="136" rx="84" ry="12" fill="#cfe0ef"/>${[[52, '#f48fb1'], [100, '#8fd3c8'], [148, '#c9a2ec']].map(([x, c]) => `<path d="M${+x - 22} 92H${+x + 22}L${+x + 15} 132H${+x - 15}Z" fill="#e0a65a" stroke="${I}" stroke-width="3"/><path d="M${+x - 26} 94Q${+x - 28} 74 ${+x - 12} 72Q${+x - 8} 54 ${x} 52Q${+x + 8} 54 ${+x + 12} 72Q${+x + 28} 74 ${+x + 26} 94Z" fill="${c}" stroke="${I}" stroke-width="3"/><circle cx="${x}" cy="48" r="7" fill="#d6203f" stroke="${I}" stroke-width="2"/>`).join('')}` },
  { id: 'pic-map', name: 'Map', group: 'Pictures', words: 'map location place find where travel route venue centre park', w: 200, h: 160,
    body: `<rect width="200" height="160" fill="#e9f1df"/><path d="M0 112Q60 92 96 126T200 122V160H0Z" fill="#a9d7f0"/><rect x="18" y="16" width="46" height="34" fill="#c5dfae"/><rect x="130" y="66" width="52" height="34" fill="#e4d9c6"/><rect x="84" y="14" width="34" height="38" fill="#e4d9c6"/>${line('M0 62L74 62L74 0M74 62L200 50M118 56L124 160', 9, '#fff')}<path d="M118 78Q96 52 96 38a22 22 0 0 1 44 0Q140 52 118 78Z" fill="#e23b3b" stroke="${I}" stroke-width="3"/><circle cx="118" cy="38" r="8" fill="#fff"/>` },
  { id: 'pic-phone', name: 'Person using a phone', group: 'Pictures', words: 'app mobile phone online website customer booking', w: 160, h: 160,
    body: `<rect width="160" height="160" fill="#fdeccf"/><path d="M22 160Q24 108 74 108T126 160Z" fill="#0e8a7b"/><rect x="64" y="90" width="20" height="24" fill="#c98a5f"/><circle cx="74" cy="66" r="31" fill="#d99c70"/><path d="M42 70Q34 28 76 30Q114 32 106 70Q100 48 80 50Q56 52 42 70Z" fill="#2a1a12"/><circle cx="66" cy="70" r="3" fill="${I}"/><circle cx="88" cy="70" r="3" fill="${I}"/>${line('M68 82Q77 90 86 82', 3)}<rect x="102" y="84" width="34" height="56" rx="6" fill="${I}"/><rect x="106" y="91" width="26" height="40" fill="#8fd0ff"/>${line('M98 134Q92 122 104 118', 9, '#d99c70')}` },

  // ------------------------------------------------------------------ icons
  { id: 'icon-calendar', name: 'Calendar', group: 'Icons', words: 'date day calendar appointment booking event birth', w: 100, h: 100,
    body: `<rect x="12" y="18" width="76" height="70" rx="8" fill="#fff" stroke="${I}" stroke-width="5"/><path d="M12 40V26Q12 18 20 18H80Q88 18 88 26V40Z" fill="#e23b3b" stroke="${I}" stroke-width="5"/>${line('M32 10V26M68 10V26', 6)}${[28, 44, 60].map((x) => `<rect x="${x}" y="50" width="11" height="10" fill="${I}"/><rect x="${x}" y="67" width="11" height="10" fill="${I}"/>`).join('')}` },
  { id: 'icon-clock', name: 'Clock', group: 'Icons', words: 'time opening hours open evening start appointment', w: 100, h: 100,
    body: `<circle cx="50" cy="50" r="40" fill="#fff" stroke="${I}" stroke-width="6"/>${line('M50 24V50L68 60', 6)}` },
  { id: 'icon-pin', name: 'Location pin', group: 'Icons', words: 'place location where map venue address', w: 100, h: 100,
    body: `<path d="M50 94Q18 58 18 38a32 32 0 0 1 64 0Q82 58 50 94Z" fill="#e23b3b" stroke="${I}" stroke-width="5"/><circle cx="50" cy="38" r="12" fill="#fff"/>` },
  { id: 'icon-user', name: 'Person', group: 'Icons', words: 'name register account member profile sign user', w: 100, h: 100,
    body: `<circle cx="50" cy="32" r="20" fill="#3d5ae0" stroke="${I}" stroke-width="5"/><path d="M12 92Q12 60 50 60T88 92Z" fill="#3d5ae0" stroke="${I}" stroke-width="5" stroke-linejoin="round"/>` },
  { id: 'icon-mail', name: 'Email', group: 'Icons', words: 'email contact register message', w: 100, h: 100,
    body: `<rect x="8" y="22" width="84" height="58" rx="7" fill="#fff" stroke="${I}" stroke-width="5"/>${line('M12 28L50 56L88 28', 5)}` },
  { id: 'icon-lock', name: 'Padlock', group: 'Icons', words: 'password secure sign register account log', w: 100, h: 100,
    body: `${line('M30 46V32a20 20 0 0 1 40 0V46', 8)}<rect x="18" y="44" width="64" height="48" rx="8" fill="#f5b81c" stroke="${I}" stroke-width="5"/><circle cx="50" cy="64" r="6" fill="${I}"/>${line('M50 66V78', 5)}` },
  { id: 'icon-basket', name: 'Shopping basket', group: 'Icons', words: 'shop basket checkout buy store product supermarket', w: 100, h: 100,
    body: `${line('M6 16H20L34 64H78L90 28H24', 6)}<circle cx="40" cy="82" r="8" fill="${I}"/><circle cx="72" cy="82" r="8" fill="${I}"/>` },
  { id: 'icon-qr', name: 'QR code', group: 'Icons', words: 'scan ticket poster website link leaflet code', w: 100, h: 100,
    body: `<rect width="100" height="100" rx="6" fill="#fff"/>${[[10, 10], [62, 10], [10, 62]].map(([x, y]) => `<rect x="${x}" y="${y}" width="28" height="28" fill="${I}"/><rect x="${x + 5}" y="${y + 5}" width="18" height="18" fill="#fff"/><rect x="${x + 9}" y="${y + 9}" width="10" height="10" fill="${I}"/>`).join('')}<path d="M46 10h8v10h-8zM46 26h8v14h-8zM10 46h12v8h-12zM28 46h10v8h-10zM46 48h10v10h-10zM62 46h8v8h-8zM78 46h12v10h-12zM46 66h8v8h-8zM60 62h10v8h-10zM76 64h8v12h-8zM54 78h12v12h-12zM74 82h16v8h-16z" fill="${I}"/>` },

  // ------------------------------------------------------------ backgrounds
  { id: 'bg-pitch', name: 'Sports pitch', group: 'Backgrounds', words: 'sport club football team match', w: 300, h: 400,
    body: `${[0, 1, 2, 3, 4, 5, 6, 7].map((i) => `<rect y="${i * 50}" width="300" height="50" fill="${i % 2 ? '#bfe3b4' : '#cfecc5'}"/>`).join('')}<g fill="none" stroke="#fff" stroke-width="5"><rect x="14" y="14" width="272" height="372"/><path d="M14 200H286M84 14V74H216V14M84 386V326H216V386"/><circle cx="150" cy="200" r="46"/></g>` },
  { id: 'bg-sky', name: 'Sky and hills', group: 'Backgrounds', words: 'nature garden park animal charity day family farm', w: 300, h: 400,
    body: `<rect width="300" height="400" fill="#cfeafa"/><circle cx="238" cy="64" r="32" fill="#ffe27a"/><path d="M40 92q4 -22 26 -18q12 -20 32 -4q22 -2 20 22zM150 140q4 -16 20 -14q10 -14 26 -2q16 0 16 16z" fill="#fff"/><path d="M0 316Q80 268 160 310T300 296V400H0Z" fill="#a8d69a"/><path d="M0 352Q100 318 190 350T300 344V400H0Z" fill="#86c27a"/>` },
  { id: 'bg-confetti', name: 'Confetti', group: 'Backgrounds', words: 'party event festival music open evening celebration school bake', w: 300, h: 400,
    body: `<rect width="300" height="400" fill="#fff8e8"/>${Array.from({ length: 54 }, (_, i) => `<rect x="${(i * 97) % 283}" y="${(i * 151) % 389}" width="10" height="6" rx="1.500" fill="${['#f48fb1', '#8fc7f5', '#ffd34d', '#9bdcb4', '#c9a2ec'][i % 5]}" transform="rotate(${(i * 47) % 180} ${(i * 97) % 283} ${(i * 151) % 389})"/>`).join('')}` },
  { id: 'bg-waves', name: 'Blue waves', group: 'Backgrounds', words: 'app website register sign online swimming leisure screen', w: 300, h: 400,
    body: `<rect width="300" height="400" fill="#eaf2ff"/><path d="M0 0H300V70Q220 118 140 78T0 96Z" fill="#b9d2fb"/><path d="M0 0H300V40Q210 88 130 50T0 62Z" fill="#8db5f5"/><path d="M0 344Q90 308 170 344T300 330V400H0Z" fill="#cfe0fd"/>` },
];
export const ASSETS: readonly DesignAsset[] = list;
const byId = new Map(list.map((a) => [a.id, a]));
export const getAsset = (id: unknown) => byId.get(String(id));

/** The picture as an address an <img> can show. */
export const assetUrl = (a: DesignAsset) =>
  'data:image/svg+xml,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${a.w} ${a.h}" width="${a.w * 2}" height="${a.h * 2}">${a.body}</svg>`);

/** Splits the pictures into the ones that suit a brief, best first, and the rest. */
export function assetsFor(brief: string): { suited: DesignAsset[]; others: DesignAsset[] } {
  const said = new Set((brief.toLowerCase().match(/[a-z]+/g) ?? []).flatMap((w) => [w, w.replace(/s$/, '')]));
  const score = new Map(list.map((a) => [a, a.words.split(' ').filter((w) => said.has(w)).length]));
  const suited = list.filter((a) => score.get(a)! > 0).sort((a, b) => score.get(b)! - score.get(a)!).slice(0, 12);
  return { suited, others: list.filter((a) => !suited.includes(a)) };
}
