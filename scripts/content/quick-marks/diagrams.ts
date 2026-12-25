// The diagram library. Every drawing is original and kept in the database, so
// an administrator can replace one without a new release of the site.
import type { Drawing } from '../../../src/examprep/art/kit';
import { visualisation } from '../../../src/examprep/art/posters';
import { categoryMap, flowchart, goalMap, ideaMap, phoneWireframe, shopWireframe, symbols, talkMap, type Branch, type Link, type Step } from '../../../src/examprep/art/tools';

const trip: Branch[] = [
  { name: 'Packing list', subs: ['Sun cream', 'Waterproof coat'] },
  { name: 'Travel', subs: ['Coach times', 'Map'] },
  { name: 'Money', subs: ['Spending money', 'Total cost'] },
  { name: 'Safety', subs: ['Emergency number', 'Medical form'] },
];
const club: Branch[] = [
  { name: 'Training', subs: ['Times', 'Coaches'] },
  { name: 'Matches', subs: ['Fixtures', 'Results'] },
  { name: 'Shop', subs: ['Team shirts', 'Water bottles'] },
  { name: 'Contact', subs: ['Email', 'Find us'] },
];
const cafe: Branch[] = [
  { name: 'Menu', subs: ['Hot drinks', 'Cakes'] },
  { name: 'Orders', subs: ['Collect', 'Delivery'] },
  { name: 'Rewards', subs: ['Free drink', 'Points'] },
  { name: 'Help', subs: ['Allergies', 'Opening hours'] },
];

const loan = (over: Partial<Record<string, Partial<Step>>> = {}, links?: Link[]) => ({
  w: 580, h: 480,
  steps: ([
    { id: 's', shape: 'end', x: 200, y: 34, words: 'Start' },
    { id: 'i', shape: 'io', x: 200, y: 112, words: 'Enter ID number' },
    { id: 'd', shape: 'decision', x: 200, y: 222, words: 'Is the ID valid?' },
    { id: 'e', shape: 'io', x: 450, y: 222, words: 'Show “ID not found”' },
    { id: 'p', shape: 'process', x: 200, y: 334, words: 'Lend the laptop' },
    { id: 'z', shape: 'end', x: 200, y: 430, words: 'End' },
  ] as Step[]).map((s) => ({ ...s, ...over[s.id] })),
  links: links ?? [
    { from: 's', to: 'i' }, { from: 'i', to: 'd' }, { from: 'd', to: 'e', label: 'No' },
    { from: 'e', to: 'i', via: 'M450 197V112H289' }, { from: 'd', to: 'p', label: 'Yes' }, { from: 'p', to: 'z' },
  ],
});
const washing: { w: number; h: number; steps: Step[]; links: Link[] } = {
  w: 580, h: 480,
  steps: [
    { id: 's', shape: 'end', x: 200, y: 34, words: 'Start' },
    { id: 'i', shape: 'io', x: 200, y: 112, words: 'Choose a wash' },
    { id: 'd', shape: 'decision', x: 200, y: 222, words: 'Is the door closed?' },
    { id: 'e', shape: 'io', x: 450, y: 222, words: 'Beep and show “Close door”' },
    { id: 'p', shape: 'process', x: 200, y: 334, words: 'Fill with water and wash' },
    { id: 'z', shape: 'end', x: 200, y: 430, words: 'End' },
  ],
  links: [
    { from: 's', to: 'i' }, { from: 'i', to: 'd' }, { from: 'd', to: 'e', label: 'No' },
    { from: 'e', to: 'd', via: 'M450 247V285H300Q240 285 226 262' }, { from: 'd', to: 'p', label: 'Yes' }, { from: 'p', to: 'z' },
  ],
};

const list: Record<string, Drawing> = {
  // ------------------------------------------------------------ mind maps
  'mm-library': categoryMap({ title: 'Mind map: healthy eating website', centre: 'Healthy eating website', groups: [
    ['Food groups', ['Fruit and veg', 'Carbohydrates', 'Protein', 'Dairy']],
    ['Recipes', ['Breakfast', 'Packed lunch', 'Family dinner']],
    ['Vitamins', ['Vitamin A', 'Vitamin C', 'Vitamin D']],
    ['Allergies', ['Nuts', 'Gluten', 'Lactose']],
    ['Shopping', ['Weekly list', 'Budget tips', 'Local markets', 'Reading labels']],
    ['Sources', ['NHS pages', 'School nurse', 'Recipe books']],
  ] }),
  'mm-presentation': talkMap({ title: 'Mind map: recycling talk', centre: 'Recycling at our school', points: [
    ['Welcome', 'Who we are', 'hello'], ['The problem', '40 bags a week', 'bin'], ['Our results', 'Waste cut by half', 'chart'],
    ['Join in', 'Three easy steps', 'hands'], ['Questions', 'Ask us anything', 'question'],
  ] }),
  'mm-tunnel': goalMap({ title: 'Mind map: school app plan', goal: 'School app launched by 1 July', paths: [
    ['Content', [['Jan', 'Ask pupils what they need'], ['Mar', 'Write the pages'], ['May', 'Check with staff']]],
    ['Design', [['Feb', 'Sketch each screen'], ['Mar', 'Choose colours'], ['Apr', 'Agree final designs']]],
    ['Build', [['Mar', 'Set up the database'], ['Apr', 'Code the screens'], ['May', 'Fix the errors']]],
    ['Test', [['Apr', 'Plan the tests'], ['May', 'Try it with Year 7'], ['June', 'Final checks']]],
  ] }),
  'mm-trip': ideaMap({ title: 'Mind map: school trip app', centre: 'School trip app', branches: trip }),
  'mm-parts': ideaMap({ title: 'Mind map with lettered parts', centre: 'School trip app', branches: trip, letters: { 'School trip app': 'A', 'Packing list': 'B', 'Medical form': 'C', line: 'D' } }),
  'mm-which': ideaMap({ title: 'Mind map: football club website', centre: 'Football club website', branches: club, letters: { 'Football club website': 'A', Matches: 'B', 'Team shirts': 'C', Contact: 'D' } }),
  'mm-gaps': ideaMap({ title: 'Mind map with gaps', centre: 'Football club website', branches: club, blank: { Matches: '1', Coaches: '2', 'Water bottles': '3', Contact: '4' } }),
  'mm-wrong-node': ideaMap({ title: 'Mind map with a node in the wrong place', centre: 'Café app', letters: { Collect: 'A', Allergies: 'B', Cakes: 'C', 'Free drink': 'D' }, branches: [
    { name: 'Menu', subs: ['Hot drinks', 'Cakes'] }, { name: 'Orders', subs: ['Collect', 'Delivery'] }, { name: 'Rewards', subs: ['Free drink', 'Allergies'] }, { name: 'Help', subs: ['Contact us', 'Opening hours'] },
  ] }),
  // ----------------------------------------------------------- flowcharts
  'flow-loan': flowchart({ title: 'Flowchart: borrowing a laptop', ...loan() }),
  'flow-parts': flowchart({ title: 'Flowchart with lettered symbols', ...loan({ s: { letter: 'A' }, i: { letter: 'B' }, d: { letter: 'C' }, p: { letter: 'D' } }) }),
  'flow-washing': flowchart({ title: 'Flowchart: washing machine', ...washing }),
  'flow-symbols': symbols({ end: 'A', process: 'B', decision: 'C', io: 'D', arrow: 'E' }),
  'flow-errors': flowchart({
    title: 'Flowchart with mistakes', ...loan(
      { i: { letter: 'A' }, d: { shape: 'process', letter: 'B' }, p: { letter: 'C' }, z: { letter: 'D' } },
      [{ from: 's', to: 'i' }, { from: 'i', to: 'd' }, { from: 'd', to: 'e', label: 'No' }, { from: 'e', to: 'i', via: 'M450 197V112H289' }, { from: 'd', to: 'p', label: 'Yes' }, { from: 'p', to: 'z' }]),
  }),
  'flow-no-labels': flowchart({
    title: 'Flowchart with something missing', ...loan({}, [
      { from: 's', to: 'i' }, { from: 'i', to: 'd' }, { from: 'd', to: 'e' }, { from: 'e', to: 'i', via: 'M450 197V112H289' }, { from: 'd', to: 'p' }, { from: 'p', to: 'z' }]),
    note: 'The two routes out of the diamond have no words on them.',
  }),
  'flow-gap': flowchart({ title: 'Flowchart with a gap', w: 580, h: 480, steps: [
    { id: 's', shape: 'end', x: 200, y: 34, words: 'Start' }, { id: 'i', shape: 'io', x: 200, y: 112, words: 'Enter your PIN' },
    { id: 'd', shape: 'gap', x: 200, y: 222, words: '?' }, { id: 'e', shape: 'io', x: 450, y: 222, words: 'Show “Wrong PIN”' },
    { id: 'p', shape: 'process', x: 200, y: 334, words: 'Unlock the locker' }, { id: 'z', shape: 'end', x: 200, y: 430, words: 'End' },
  ], links: [
    { from: 's', to: 'i' }, { from: 'i', to: 'd' }, { from: 'd', to: 'e', label: 'No' }, { from: 'e', to: 'i', via: 'M450 197V112H289' }, { from: 'd', to: 'p', label: 'Yes' }, { from: 'p', to: 'z' }] }),
  // ----------------------------------------------- visualisation diagrams
  'vis-sports-day': visualisation('sports-day'),
  'vis-festival': visualisation('music-festival'),
  'vis-charity': visualisation('charity-bake'),
  'vis-cinema': visualisation('cinema-film'),
  'vis-open-evening': visualisation('open-evening'),
  'vis-parts': visualisation('sports-day', { only: ['heading', 'subheading', 'picture', 'logo', 'background'], letters: { heading: 'A', subheading: 'B', picture: 'C', logo: 'D', background: 'E' } }),
  'vis-no-notes': visualisation('open-evening', { plain: true }),
  'vis-notes-gap': visualisation('cinema-film', { only: ['heading', 'offer', 'background', 'logo'], notes: { heading: '1  ?', offer: '2  ?', background: '3  ?', logo: '4  ?' } }),
  'vis-missing': visualisation('music-festival', { without: ['details', 'price'], only: ['heading', 'picture', 'subheading', 'background', 'qr'] }),
  'vis-vague': visualisation('charity-bake', { only: ['heading', 'cakes', 'background', 'logo'], letters: {}, tags: { heading: 'A', cakes: 'B', background: 'C', logo: 'D' }, notes: { heading: 'Heading: nice big font', cakes: 'Row of cakes along a table to show what is for sale', background: 'Cream background with a pale paw print pattern', logo: 'Charity logo in teal, bottom right, 3 cm wide' } }),
  // ----------------------------------------------------------- wireframes
  'wire-shop': shopWireframe({ title: 'Wireframe: online shop' }),
  'wire-parts': shopWireframe({ title: 'Wireframe with lettered parts', letters: { logo: 'A', nav: 'B', search: 'C', image: 'D', text: 'E', button: 'F' } }),
  'wire-missing': shopWireframe({ title: 'Wireframe with parts missing', without: ['nav', 'search'] }),
  'wire-booking': phoneWireframe({ title: 'Wireframe: booking screen' }),
  'wire-flawed': phoneWireframe({ title: 'Wireframe with mistakes', flawed: true }),
  // --------------------------------------------------- the four side by side
  'tool-mind': ideaMap({ title: 'Café app 1', centre: 'Café app', branches: cafe }),
  'tool-flow': flowchart({ title: 'Café app 2', w: 580, h: 480, steps: [
    { id: 's', shape: 'end', x: 200, y: 34, words: 'Start' }, { id: 'i', shape: 'io', x: 200, y: 112, words: 'Choose a drink' },
    { id: 'd', shape: 'decision', x: 200, y: 222, words: 'Is it in stock?' }, { id: 'e', shape: 'io', x: 450, y: 222, words: 'Show “Sold out”' },
    { id: 'p', shape: 'process', x: 200, y: 334, words: 'Take payment' }, { id: 'z', shape: 'end', x: 200, y: 430, words: 'End' },
  ], links: [
    { from: 's', to: 'i' }, { from: 'i', to: 'd' }, { from: 'd', to: 'e', label: 'No' }, { from: 'e', to: 'i', via: 'M450 197V112H289' }, { from: 'd', to: 'p', label: 'Yes' }, { from: 'p', to: 'z' }] }),
  'tool-vis': visualisation('charity-bake', { only: ['heading', 'cakes', 'background', 'logo'] }),
  'tool-wire': shopWireframe({ title: 'Café app 4' }),
};
export const diagrams = Object.entries(list).map(([name, d]) => ({ name, ...d }));
