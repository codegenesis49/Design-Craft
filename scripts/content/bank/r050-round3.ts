// Round 3 content (Dec 2026): eight new fictional scenarios, classification
// and legislation activities, line-matching questions across the topics,
// and the Section B questions for four new 70-mark papers (Guided Practice
// 02, Independent Practice Paper 01, Mock Examination 01 and Mastery
// Challenge 01). Wording is original and follows OCR command words, formats
// and mark allocations. Every organisation and person is fictional.
import type {
  CommandWord,
  Context,
  Item,
  Level,
  MarkPoint,
  PracticalItem,
} from '../../../src/examprep/types';
import type { OcrFormatId, Section } from '../../../src/examprep/bank/structure';

const SRC = 'ITCraft Lab original (OCR style), round 3';

type Where = {
  sub: string;
  spec: string;
  element?: string;
  context?: string;
  group?: string;
  part?: string;
};
const topicOf = (sub: string) => 'r050-' + sub.split('-')[0];
const base = (
  id: string,
  w: Where,
  format: OcrFormatId,
  section: Section,
  command: CommandWord,
  marks: number,
  difficulty: 1 | 2 | 3,
  prompt: string,
) => ({
  id,
  qualification: 'j836-r050',
  topic: topicOf(w.sub),
  subtopic: w.sub,
  spec: w.spec,
  element: w.element,
  context: w.context,
  group: w.group,
  part: w.part,
  format,
  section,
  command,
  marks,
  difficulty,
  prompt,
  style:
    section === 'A'
      ? ('knowledge' as const)
      : marks >= 6
        ? ('exam' as const)
        : ('independent' as const),
  source: SRC,
  status: 'reviewed' as const,
});

const one = (
  id: string,
  w: Where,
  prompt: string,
  options: string[],
  answer: number,
  why: string,
  difficulty: 1 | 2 | 3 = 1,
): Item => ({
  ...base(
    id,
    w,
    'F01',
    w.context ? 'B' : 'A',
    'identify',
    1,
    difficulty,
    prompt + ' Tick (✓) one box.',
  ),
  kind: 'choice',
  options,
  answer,
  why,
});

const two = (
  id: string,
  w: Where,
  prompt: string,
  options: string[],
  answers: number[],
  why: string,
  difficulty: 1 | 2 | 3 = 1,
): Item => ({
  ...base(
    id,
    w,
    'F02',
    w.context ? 'B' : 'A',
    'identify',
    2,
    difficulty,
    prompt + ' Tick (✓) two boxes.',
  ),
  kind: 'multi',
  options,
  answers,
  why,
});

const short = (
  id: string,
  w: Where,
  prompt: string,
  accept: string[][],
  answers: number,
  why: string,
  opts: {
    command?: CommandWord;
    reject?: string[];
    strict?: boolean;
    difficulty?: 1 | 2 | 3;
  } = {},
): Item => ({
  ...base(
    id,
    w,
    'F04',
    w.context ? 'B' : 'A',
    opts.command ?? 'identify',
    answers,
    opts.difficulty ?? 1,
    prompt,
  ),
  kind: 'short',
  answers,
  accept,
  reject: opts.reject,
  strict: opts.strict,
  why,
});

const link = (
  id: string,
  w: Where,
  prompt: string,
  left: string[],
  right: string[],
  pairs: number[],
  why?: string,
  opts: { many?: boolean; difficulty?: 1 | 2 | 3 } = {},
): Item => ({
  ...base(
    id,
    w,
    'F03',
    w.context ? 'B' : 'A',
    'identify',
    left.length,
    opts.difficulty ?? 1,
    prompt,
  ),
  kind: 'match',
  left,
  right,
  pairs,
  many: opts.many,
  why,
});

const sort = (
  id: string,
  w: Where,
  prompt: string,
  categories: string[],
  cards: [string, number, string][],
  opts: {
    marks?: number;
    policy?: 'scaled' | 'per-card' | 'per-category';
    groups?: { label: string; categories: number[] }[];
    difficulty?: 1 | 2 | 3;
  } = {},
): Item => ({
  ...base(
    id,
    w,
    'F07',
    w.context ? 'B' : 'A',
    'identify',
    opts.marks ?? cards.filter((c) => c[1] >= 0).length,
    opts.difficulty ?? 1,
    prompt,
  ),
  kind: 'categorise',
  categories,
  cards: cards.map(([text, category, why]) => ({ text, category, why })),
  policy: opts.policy,
  groups: opts.groups,
});

const pd = (point: string, dev: string, n = 1): MarkPoint[] => [
  { id: `p${n}`, text: point, tag: 'point' },
  { id: `d${n}`, text: dev, tag: 'development' },
];

const LEVELS_9 = (focus: string): Level[] => [
  {
    marks: [7, 9],
    label: 'Level 3',
    text: `Thorough discussion of ${focus}, with developed points on both sides applied to the scenario and a supported conclusion. Correct terms throughout.`,
  },
  {
    marks: [4, 6],
    label: 'Level 2',
    text: 'Sound discussion with some developed points linked to the scenario. Mostly one-sided or the conclusion is not fully supported.',
  },
  {
    marks: [1, 3],
    label: 'Level 1',
    text: 'Simple points, mostly listed, with little use of the scenario. No real conclusion.',
  },
];

const write = (
  id: string,
  w: Where,
  format: OcrFormatId,
  command: CommandWord,
  marks: number,
  prompt: string,
  points: MarkPoint[],
  model: string,
  opts: {
    parts?: string[];
    difficulty?: 1 | 2 | 3;
    levels?: Level[];
    indicative?: string[];
  } = {},
): Item => ({
  ...base(
    id,
    w,
    format,
    w.context ? 'B' : 'A',
    command,
    marks,
    opts.difficulty ?? 2,
    prompt,
  ),
  kind: 'written',
  lines: Math.max(3, marks * 2),
  parts: opts.parts,
  points: opts.levels ? undefined : points,
  levels: opts.levels,
  indicative: opts.indicative,
  model,
  tags: command === 'explain' ? ['explain-development'] : undefined,
});

const design = (
  id: string,
  w: Where,
  tool: PracticalItem['tool'],
  marks: number,
  prompt: string,
  brief: string,
  requirements: string[],
  criteria: [string, 'point' | 'development'][],
  scaffold?: PracticalItem['scaffold'],
): Item => ({
  ...base(
    id,
    w,
    tool === 'mindmap' ? 'F16' : tool === 'flowchart' ? 'F17' : 'F18',
    'B',
    'complete',
    marks,
    3,
    prompt,
  ),
  style: 'practical',
  kind: 'practical',
  tool,
  brief,
  requirements,
  criteria: criteria.map(([text, tag], i) => ({
    id: 'c' + (i + 1),
    text,
    tag,
  })),
  scaffold,
});

// ------------------------------------------------------------- scenarios
export const round3Contexts: Record<string, Context> = {
  freshmart: {
    id: 'freshmart',
    title: 'FreshMart smart supermarket',
    paragraphs: [
      'FreshMart is a supermarket chain opening its first smart store. Customers can scan products with the FreshMart app as they shop, or pay at self-service checkouts with touchscreens.',
      'Electronic shelf labels change prices automatically. Smart fridges send their temperature to the store’s system every five minutes. Loyalty card data is used to send customers personalised offers.',
      'Many customers are over 65 and some have poor eyesight. The store manager, Priya Shah, wants every customer to be able to use the new technology.',
    ],
    facts: [
      ['Organisation', 'FreshMart, a supermarket chain (private company)'],
      [
        'People',
        'Customers of all ages, store manager Priya Shah, IT technician',
      ],
      [
        'Technology',
        'FreshMart app, self-service checkouts, electronic shelf labels, smart fridges',
      ],
      ['Purpose', 'Faster shopping, less food waste, personalised offers'],
    ],
  },
  parcelpoint: {
    id: 'parcelpoint',
    title: 'ParcelPoint collection lockers',
    paragraphs: [
      'ParcelPoint runs automated parcel lockers at train stations. When a courier puts a parcel in a locker, the customer is sent a six-digit collection code by SMS and in the ParcelPoint app.',
      'Each locker has a touchscreen and keypad. Lockers connect to ParcelPoint’s central server. Courier drivers use handheld scanners and print labels on small printers in their vans.',
      'ParcelPoint stores customers’ names, phone numbers and delivery addresses.',
    ],
    facts: [
      ['Organisation', 'ParcelPoint (private company)'],
      ['People', 'Customers, courier drivers, support staff'],
      ['Technology', 'Lockers with touchscreens, SMS, app, handheld scanners'],
      ['Purpose', 'Let customers collect parcels at any time'],
    ],
  },
  clinicnow: {
    id: 'clinicnow',
    title: 'Elm Tree Surgery and ClinicNow',
    paragraphs: [
      'Elm Tree Surgery is an NHS doctors’ surgery. It uses ClinicNow, an online system, so patients can book, change and cancel appointments.',
      'Receptionists enter new patients’ details into ClinicNow. The system stores patients’ names, dates of birth, phone numbers and appointment notes.',
      'Some patients do not use the internet and still phone the surgery to book.',
    ],
    facts: [
      ['Organisation', 'Elm Tree Surgery, an NHS surgery (a public authority)'],
      ['People', 'Patients, receptionists, doctors and nurses'],
      ['Technology', 'ClinicNow booking website and app, reception computers'],
      [
        'Purpose',
        'Make booking appointments quicker and reduce missed appointments',
      ],
    ],
  },
  oakfield: {
    id: 'oakfield',
    title: 'Oakfield Community Sports Centre',
    paragraphs: [
      'Oakfield Community Sports Centre is run by the local council. Members aged 8 to 80 book courts and fitness classes on the centre’s website or on a touchscreen kiosk in the entrance.',
      'Sensors control the lighting and heating in the sports hall. Reception staff use shared computers all day to manage the membership database.',
      'The centre is planning a new website and is thinking about giving members a smart wristband to enter the building.',
    ],
    facts: [
      ['Organisation', 'Oakfield Community Sports Centre, run by the council'],
      ['People', 'Members aged 8–80, reception staff, centre manager'],
      [
        'Technology',
        'Booking website, entrance kiosk, lighting and heating sensors, membership database',
      ],
      ['Purpose', 'Easy booking, lower energy bills, secure entry'],
    ],
  },
  brightgrid: {
    id: 'brightgrid',
    title: 'BrightGrid smart energy',
    paragraphs: [
      'BrightGrid is fitting smart meters and smart thermostats in 200 flats owned by a housing association. Each meter sends energy use to BrightGrid every 30 minutes.',
      'Tenants can see their energy use and change their heating in the BrightGrid app. The thermostat can also turn the heating down by itself when a window sensor detects an open window.',
    ],
    facts: [
      [
        'Organisation',
        'BrightGrid (private energy company) and a housing association',
      ],
      ['People', 'Tenants, some of them elderly; BrightGrid engineers'],
      ['Technology', 'Smart meters, smart thermostats, window sensors, app'],
      ['Purpose', 'Lower energy bills and waste'],
    ],
  },
  axis: {
    id: 'axis',
    title: 'Axis Components factory',
    paragraphs: [
      'Axis Components runs an automated factory. Robots and sensors on the production line are connected to the factory network and controlled from engineers’ computers.',
      'Last month a worm spread from one engineer’s laptop across the network and stopped the production line for a day. Engineers sometimes bring USB sticks from home, and visitors walk through the factory floor.',
      'Axis is replacing 40 old office computers that hold customer orders and staff records.',
    ],
    facts: [
      ['Organisation', 'Axis Components (private manufacturer)'],
      ['People', 'Engineers, office staff, visitors'],
      ['Technology', 'Robots, sensors, factory network, office computers'],
      ['Purpose', 'Make parts automatically and safely'],
    ],
  },
  busline: {
    id: 'busline',
    title: 'BusLine live tracking',
    paragraphs: [
      'BusLine is a bus company with an app that shows where each bus is in real time. A tracker on each bus sends its location to BusLine’s server every 15 seconds while the bus travels between towns.',
      'Passengers can save favourite routes and get an alert when their bus is late.',
    ],
    facts: [
      ['Organisation', 'BusLine (private bus company)'],
      ['People', 'Passengers, drivers, control room staff'],
      ['Technology', 'Bus trackers, server, passenger app'],
      ['Purpose', 'Tell passengers when their bus will arrive'],
    ],
  },
  'school-events': {
    id: 'school-events',
    title: 'Hillside Academy events booking',
    paragraphs: [
      'Hillside Academy is a state school. Families book tickets for school concerts, plays and the summer fair on the school’s events website.',
      'Each family can book up to 6 tickets for an event. Staff sell tickets at a desk in the school hall on event nights.',
    ],
    facts: [
      ['Organisation', 'Hillside Academy, a state school (a public authority)'],
      ['People', 'Families, pupils, office staff'],
      ['Technology', 'Events booking website, ticket desk laptop'],
      ['Purpose', 'Sell tickets and manage seating'],
    ],
  },
};

// ------------------------------------------- classification activities
const storage: Where = { sub: 'ta3-storage', spec: '3.4' };
const STORAGE_CATS = [
  'Physical: internal',
  'Physical: external',
  'Logical (cloud)',
];
const STORAGE_GROUPS = [
  { label: 'Physical storage', categories: [0, 1] },
  { label: 'Logical storage', categories: [2] },
];
const classification: Item[] = [
  sort(
    'r3-cls-storage-all',
    {
      ...storage,
      element: 'Logical/cloud, Physical internal, Physical external',
    },
    'Classify every storage option. Physical storage is divided into internal and external storage. One card is not a storage option: leave it in the bank.',
    STORAGE_CATS,
    [
      [
        'Hard disk drive (HDD) inside a desktop computer',
        0,
        'It is fitted inside the computer case.',
      ],
      [
        'Solid state drive (SSD) inside a laptop',
        0,
        'It is built into the laptop.',
      ],
      [
        'Portable external hard drive',
        1,
        'It plugs in from outside and can be removed.',
      ],
      [
        'USB flash drive (memory stick)',
        1,
        'A removable device you can carry.',
      ],
      [
        'SD memory card',
        1,
        'Removable flash storage used in cameras and phones.',
      ],
      [
        'Optical disc (CD, DVD or Blu-ray)',
        1,
        'Removable media read by a disc drive.',
      ],
      [
        'Network attached storage (NAS)',
        1,
        'A separate physical device on the network, outside the computer.',
      ],
      [
        'Cloud storage (files kept on a provider’s servers)',
        2,
        'Accessed over the internet; the user does not own the hardware.',
      ],
      [
        'Online backup service',
        2,
        'Files are stored remotely by a provider over the internet.',
      ],
      ['Barcode scanner', -1, 'An input device. It does not store files.'],
    ],
    { policy: 'per-category', marks: 3, groups: STORAGE_GROUPS, difficulty: 2 },
  ),
  sort(
    'r3-cls-storage-two',
    storage,
    'Identify whether each is physical or logical storage. You get one mark for having all the physical storage correct and one mark for having all the logical storage correct.',
    ['Physical storage', 'Logical storage'],
    [
      ['External hard drive', 0, 'A device you can hold.'],
      ['USB flash drive', 0, 'A device you can hold.'],
      ['Solid state drive (SSD)', 0, 'A device you can hold.'],
      [
        'Cloud storage',
        1,
        'Stored on a provider’s servers and reached over the internet.',
      ],
      [
        'Online file-sharing service',
        1,
        'Logical: the location is a service, not a device the user owns.',
      ],
    ],
    { policy: 'per-category', marks: 2 },
  ),
  sort(
    'r3-cls-threats',
    { sub: 'ta4-threats', spec: '4.1' },
    'Classify each threat as malware, social engineering or hacking. One mark per group with all of its threats, and only its threats.',
    ['Malware', 'Social engineering', 'Hacking'],
    [
      ['Ransomware', 0, 'Malicious software that encrypts files.'],
      ['Spyware', 0, 'Malicious software that secretly records activity.'],
      ['Trojan', 0, 'Malicious software disguised as a useful program.'],
      ['Pretexting', 1, 'A made-up story used to trick someone.'],
      ['Shoulder surfing', 1, 'Watching someone type their details.'],
      ['Baiting', 1, 'Leaving an infected USB stick to tempt someone.'],
      ['Black hat', 2, 'A hacker without permission and with bad intent.'],
      ['Grey hat', 2, 'A hacker without permission but without bad intent.'],
    ],
    { policy: 'per-category', marks: 3, difficulty: 2 },
  ),
  sort(
    'r3-cls-prevent',
    { sub: 'ta4-prevent', spec: '4.3' },
    'Classify each prevention measure as physical, logical or secure destruction of data.',
    ['Physical', 'Logical', 'Secure destruction'],
    [
      ['Biometric door lock', 0, 'Controls physical access to a room.'],
      [
        'CCTV cameras',
        0,
        'A physical measure that deters and records intruders.',
      ],
      [
        'Firewall',
        1,
        'Software or hardware rules that filter network traffic.',
      ],
      ['Encryption', 1, 'Scrambles data so it cannot be read without the key.'],
      [
        'Two-factor authentication (2FA)',
        1,
        'A second proof of identity when logging in.',
      ],
      [
        'Shredding old hard drives',
        2,
        'Physically destroys the drive so data cannot be recovered.',
      ],
      [
        'Overwriting a drive with special software',
        2,
        'Replaces the data so it cannot be recovered.',
      ],
    ],
    { policy: 'per-category', marks: 3 },
  ),
  sort(
    'r3-cls-collect',
    { sub: 'ta3-collect', spec: '3.3' },
    'Classify each data collection method as primary or secondary.',
    ['Primary', 'Secondary'],
    [
      ['Interviews', 0, 'Collected first-hand by the organisation.'],
      ['Questionnaires', 0, 'Collected first-hand by the organisation.'],
      ['Observation', 0, 'Collected first-hand by watching.'],
      ['Focus group', 0, 'Collected first-hand from a small group discussion.'],
      [
        'Government statistics website',
        1,
        'Collected by someone else and reused.',
      ],
      [
        'Published reports and books',
        1,
        'Collected by someone else and reused.',
      ],
    ],
    { policy: 'per-category', marks: 2 },
  ),
];

// ------------------------------------------------- line matching set
const lines: Item[] = [
  link(
    'r3-lm-malware',
    { sub: 'ta4-threats', spec: '4.1', element: 'Malware' },
    'Draw a line to link each type of malware to its description. One description is not used.',
    ['Adware', 'Botnet', 'Ransomware', 'Spyware', 'Worm'],
    [
      'Shows unwanted adverts, often in pop-ups',
      'A network of infected computers controlled by an attacker',
      'Encrypts files and demands payment to unlock them',
      'Secretly records what a user does, such as key presses',
      'Copies itself across a network without the user doing anything',
      'Pretends to be from a trusted company to get passwords',
    ],
    [0, 1, 2, 3, 4],
    'The unused description is phishing, which is social engineering, not malware.',
  ),
  link(
    'r3-lm-hats',
    {
      sub: 'ta4-threats',
      spec: '4.1',
      element: 'Hacking (black, grey, white hat)',
    },
    'Draw a line to link each type of hacker to the description that fits it.',
    ['White hat', 'Grey hat', 'Black hat'],
    [
      'Has permission to test a system and reports the weaknesses',
      'Has no permission, but does not intend harm and may report the weakness',
      'Has no permission and intends to steal, damage or profit',
    ],
    [0, 1, 2],
    'Permission is what separates white hats from the others; intent separates grey from black.',
  ),
  link(
    'r3-lm-checks',
    { sub: 'ta3-use', spec: '3.2.2' },
    'Draw a line from each check to the type of check it is. A type can be linked to more than one check.',
    [
      'Range check',
      'Double entry',
      'Presence check',
      'Proofreading',
      'Format check',
    ],
    ['Validation', 'Verification'],
    [0, 1, 0, 1, 0],
    'Validation checks data is sensible and follows rules. Verification checks it was entered as intended.',
    { many: true },
  ),
  link(
    'r3-lm-datatypes',
    { sub: 'ta3-use', spec: '3.2.1' },
    'Draw a line from each value to the most suitable data type. A data type can be used more than once.',
    ['TRUE', '£4.99', '07700 900123', '42', '15/03/2027', 'Oakfield'],
    ['Boolean', 'Currency', 'Text/alphanumeric', 'Integer', 'Date/time'],
    [0, 1, 2, 3, 4, 2],
    'A phone number is text: it can start with 0, has spaces and is never used in calculations.',
    { many: true, difficulty: 2 },
  ),
  link(
    'r3-lm-connect',
    { sub: 'ta5-channels', spec: '5.4.2' },
    'Draw a line to link each situation to the most suitable type of connectivity. One type is not used.',
    [
      'A courier’s scanner sends a label to a small printer next to it',
      'A tablet in a café connects to the café’s router',
      'A bus sends its location while it travels between towns',
      'A desktop computer in an office is plugged into the network',
    ],
    ['Bluetooth', 'Wi-Fi', 'Mobile data', 'Wired (Ethernet)', 'Satellite'],
    [0, 1, 2, 3],
    'Bluetooth suits short distances between two devices; mobile data works while moving between towns.',
  ),
  link(
    'r3-lm-measures',
    { sub: 'ta4-prevent', spec: '4.3' },
    'Draw a line to link each threat to the measure that best reduces it. One measure is not used.',
    [
      'Malware arriving in email attachments',
      'Someone watching a password being typed',
      'Unauthorised network traffic from the internet',
      'A stolen laptop being read by a thief',
    ],
    [
      'Anti-malware software',
      'Privacy screen',
      'Firewall',
      'Encryption',
      'Paper shredder',
    ],
    [0, 1, 2, 3],
    'Encryption makes data on a stolen device unreadable without the key.',
  ),
];

// ------------------------------------------------- legislation activities
const law: Where = { sub: 'ta4-law', spec: '4.4' };
const ACTS = [
  'Computer Misuse Act',
  'Copyright, Designs and Patents Act',
  'Data Protection Act',
  'Freedom of Information Act',
  'Health and Safety at Work Act',
];
const legislation: Item[] = [
  link(
    'r3-law-purpose',
    { ...law, element: 'All five Acts' },
    'Draw a line to link each Act to its main purpose. One purpose is not used.',
    ACTS,
    [
      'Makes it illegal to access or change computer material without permission',
      'Protects original work such as images, music and software from being copied without permission',
      'Controls how organisations collect, store and use personal data',
      'Gives the public the right to ask public authorities for the information they hold',
      'Makes employers responsible for the health, safety and welfare of staff at work',
      'Sets the price of software licences',
    ],
    [0, 1, 2, 3, 4],
  ),
  {
    ...base(
      'r3-law-table',
      { ...law, element: 'All five Acts' },
      'F08',
      'A',
      'identify',
      10,
      2,
      'Complete the table. Identify the Act that applies to each scenario and give a reason.',
    ),
    kind: 'table',
    columns: ['Scenario', 'Act', 'Reason'],
    rows: [
      [
        {
          given:
            'An employee guesses a manager’s password and reads their emails.',
        },
        { bank: ['Computer Misuse Act'] },
        {
          text: 'Accessing a computer account without permission is unauthorised access.',
        },
      ],
      [
        {
          given:
            'A shop puts a photographer’s pictures on its website without asking.',
        },
        { bank: ['Copyright, Designs and Patents Act'] },
        {
          text: 'The photos are the photographer’s original work and were used without permission.',
        },
      ],
      [
        {
          given:
            'A gym sells members’ email addresses to another company without consent.',
        },
        { bank: ['Data Protection Act'] },
        {
          text: 'Personal data was shared for a purpose members did not agree to.',
        },
      ],
      [
        {
          given:
            'A resident asks the council how much it spent on new laptops.',
        },
        { bank: ['Freedom of Information Act'] },
        {
          text: 'The council is a public authority, so the public can request information it holds.',
        },
      ],
      [
        {
          given:
            'An office worker has no breaks from the screen and a broken chair.',
        },
        { bank: ['Health and Safety at Work Act'] },
        {
          text: 'The employer must protect the health and welfare of staff using computers.',
        },
      ],
    ],
    bank: ACTS,
  },
  sort(
    'r3-law-sar-foi',
    { ...law, element: 'Data Protection Act; Freedom of Information Act' },
    'Each person makes a request. Decide which law gives them the right to the information, or whether neither law does.',
    [
      'Data Protection Act (their own personal data)',
      'Freedom of Information Act (a public authority)',
      'Neither law gives this right',
    ],
    [
      [
        'A patient asks their NHS surgery for a copy of the notes it holds about them',
        0,
        'It is the patient’s own personal data: a subject access request under the Data Protection Act.',
      ],
      [
        'A journalist asks an NHS surgery how many appointments were missed last year',
        1,
        'The surgery is a public authority and the figure is not anyone’s personal data.',
      ],
      [
        'A customer asks a private delivery company how much it pays its drivers',
        2,
        'A private company is not a public authority, and this is not the customer’s personal data.',
      ],
      [
        'A pupil asks their state school to correct their wrong date of birth',
        0,
        'People have the right to have inaccurate personal data corrected.',
      ],
    ],
    { policy: 'per-card', difficulty: 2 },
  ),
  write(
    'r3-law-dpa-duties',
    { ...law, element: 'Data Protection Act' },
    'F11',
    'explain',
    4,
    'A dentist stores patients’ names, addresses and medical history on a computer system. Explain two responsibilities the dentist has under the Data Protection Act.',
    [
      ...pd(
        'Keep the data secure (e.g. passwords, encryption, access rights)',
        'So medical history is not stolen or seen by people who should not see it',
      ),
      ...pd(
        'Keep the data accurate and up to date',
        'So patients are contacted correctly and treated using the right information',
        2,
      ),
      {
        id: 'p3',
        text: 'Only collect data needed for treatment / only use it for that purpose',
        tag: 'point',
      },
      {
        id: 'd3',
        text: 'So patients’ data is not used for things they did not agree to',
        tag: 'development',
      },
      {
        id: 'p4',
        text: 'Do not keep the data for longer than needed',
        tag: 'point',
      },
      {
        id: 'd4',
        text: 'Reducing what could be stolen or misused',
        tag: 'development',
      },
    ],
    'The dentist must [[keep the data secure, for example with passwords and access rights|Point]], [[so patients’ medical history cannot be stolen or seen by staff who do not need it|Development]]. They must also [[keep the data accurate and up to date|Point]] [[so letters and reminders reach the right person and treatment uses correct information|Development]].',
  ),
  write(
    'r3-law-consequences',
    { ...law, element: 'Consequences of inappropriate use' },
    'F11',
    'explain',
    4,
    'An office worker uses their work computer to download films illegally and look through customers’ accounts out of curiosity. Explain two consequences of this inappropriate use of IT.',
    [
      ...pd(
        'Disciplinary action / dismissal for breaking the acceptable use policy',
        'Because the employer’s rules on using work computers were broken',
      ),
      ...pd(
        'Prosecution / fines for breaking the law (CDPA for films, CMA or DPA for customer accounts)',
        'Because copying films and accessing data without a work reason are illegal',
        2,
      ),
      {
        id: 'p3',
        text: 'The company could be fined / sued if customers’ data is misused',
        tag: 'point',
      },
      {
        id: 'd3',
        text: 'Damaging its reputation so customers lose trust',
        tag: 'development',
      },
    ],
    'The worker could be [[disciplined or dismissed|Point]] [[because they broke the company’s acceptable use policy|Development]]. They could also be [[prosecuted or fined|Point]] [[because downloading films breaks the Copyright, Designs and Patents Act and looking at accounts without a work reason is unauthorised access|Development]].',
  ),
  {
    ...base(
      'r3-law-incidents',
      { ...law, element: 'Multi-incident scenario' },
      'F08',
      'B',
      'identify',
      6,
      3,
      'Three incidents happened at a design company in one week. For each incident, identify the Act that was most likely broken and describe one consequence for the company or the person.',
    ),
    kind: 'table',
    columns: ['Incident', 'Act broken', 'One consequence'],
    rows: [
      [
        {
          given:
            'A designer copied another company’s logo into a client’s advert.',
        },
        { bank: ['Copyright, Designs and Patents Act'] },
        {
          text: 'The logo’s owner could take legal action or demand payment; the advert is withdrawn.',
        },
      ],
      [
        {
          given:
            'A former employee logged in with an old password and deleted project files.',
        },
        { bank: ['Computer Misuse Act'] },
        {
          text: 'The former employee could be prosecuted; the company loses work and time.',
        },
      ],
      [
        {
          given:
            'A laptop with unencrypted client contact details was left on a train.',
        },
        { bank: ['Data Protection Act'] },
        {
          text: 'The company could be fined by the regulator and clients lose trust.',
        },
      ],
    ],
    bank: ACTS,
  },
  two(
    'r3-law-hswa',
    { ...law, element: 'Health and Safety at Work Act' },
    'Which two are responsibilities of an employer, under the Health and Safety at Work Act, for staff who use computers all day?',
    [
      'Assess workstations and provide adjustable chairs',
      'Plan regular breaks or changes of activity away from the screen',
      'Buy each employee a home computer',
      'Encrypt all emails',
      'Publish staff salaries online',
    ],
    [0, 1],
    'The Act covers employees’ health, safety and welfare, including safe workstations and breaks from display screens.',
  ),
  sort(
    'r3-law-cma',
    { ...law, element: 'Computer Misuse Act' },
    'The Computer Misuse Act has different offences. Decide which offence each action is.',
    [
      'Unauthorised access',
      'Unauthorised access with intent to commit a further crime',
      'Unauthorised modification (changing or damaging data)',
    ],
    [
      [
        'Logging in to a friend’s account to read their messages',
        0,
        'Access without permission, with no further aim.',
      ],
      [
        'Logging in to a shop’s system to steal card details to buy goods',
        1,
        'The access is a step towards fraud.',
      ],
      [
        'Logging in to the school system and changing test marks',
        2,
        'The data was altered without permission.',
      ],
      [
        'Spreading a virus that deletes files',
        2,
        'Damaging or deleting data without permission.',
      ],
    ],
    { policy: 'per-card', difficulty: 3 },
  ),
];

// ===================================================== Guided Practice 02
const fm = (
  sub: string,
  spec: string,
  group: string,
  part?: string,
  element?: string,
): Where => ({
  sub,
  spec,
  element,
  context: 'freshmart',
  group,
  part,
});
const guided02: Item[] = [
  short(
    'fm-13a',
    fm('ta1-wire', '1.1', '13', '(a)', 'Wireframes'),
    'FreshMart wants to plan where the buttons, images and text will go on the app’s scan screen before it is built. Identify the most suitable design tool.',
    [['wireframe']],
    1,
    'A wireframe shows the layout of a screen.',
  ),
  design(
    'fm-13b',
    fm('ta1-wire', '1.1', '13', '(b)', 'Wireframes'),
    'wireframe',
    6,
    'Create a wireframe for the FreshMart app’s product scan screen. Marks are awarded for content and layout.',
    'The scan screen shows the camera area for scanning a barcode, the product name and price, the basket total, and buttons to add or remove the product and go to the checkout. Text must be large enough for older customers.',
    [
      'A title or navigation bar.',
      'An image placeholder for the camera or product picture.',
      'Text labels for the product name, price and basket total.',
      'Buttons for Add, Remove and Checkout.',
      'Annotations explaining size or position for older customers.',
    ],
    [
      ['Navigation bar or title shown', 'point'],
      ['Image placeholder for camera or product (box with a cross)', 'point'],
      ['Product name and price labelled', 'point'],
      ['Add / Remove / Checkout buttons shown', 'point'],
      [
        'Layout is logical: related items grouped, checkout easy to find',
        'development',
      ],
      [
        'Annotation explains large text or button size for older users',
        'development',
      ],
    ],
    {
      start: 'partial',
      words: [
        'Navigation bar',
        'Camera area',
        'Product name',
        'Price',
        'Basket total',
        'Add',
        'Remove',
        'Checkout',
      ],
    },
  ),
  one(
    'fm-14a',
    fm('ta2-interaction', '2.4', '14', '(a)', 'Voice'),
    'A customer with poor eyesight wants to find the bakery aisle by speaking to the app. Which interaction method is this?',
    ['Gesture', 'Keyboard', 'Voice', 'Mouse'],
    2,
    'Speaking to a device is voice interaction.',
  ),
  write(
    'fm-14b',
    fm('ta2-hardware', '2.2', '14', '(b)', 'Display type and size'),
    'F12',
    'explain',
    4,
    'The self-service checkouts have large touchscreens. Explain one advantage and one disadvantage of the touchscreens for older customers.',
    [
      ...pd(
        'Advantage: large buttons / text are easy to see and press',
        'So customers with poor eyesight make fewer mistakes / do not need help',
      ),
      ...pd(
        'Disadvantage: customers may not be confident using touchscreens / screens can be hard to read in glare',
        'So they may need staff help or avoid the checkouts, making queues longer',
        2,
      ),
    ],
    'Advantage: [[the large screen means buttons and text can be big|Point]], [[so older customers with poor eyesight can see and press them without help|Development]]. Disadvantage: [[some older customers are not confident with touchscreens|Point]], [[so they may need a member of staff, which slows the queue|Development]].',
    { parts: ['Advantage', 'Disadvantage'] },
  ),
  sort(
    'fm-15a',
    fm('ta3-storage', '3.4', '15', '(a)'),
    'FreshMart is deciding where to keep its data. Classify each storage option. One card is not a storage option: leave it in the bank.',
    STORAGE_CATS,
    [
      ['SSD inside the checkout computer', 0, 'Built into the computer.'],
      ['Hard disk drive inside the store server', 0, 'Built into the server.'],
      [
        'Network attached storage (NAS) in the back office',
        1,
        'A separate physical device on the network.',
      ],
      ['USB flash drive', 1, 'Removable.'],
      [
        'Cloud storage from an online provider',
        2,
        'Data stored on the provider’s servers over the internet.',
      ],
      [
        'Electronic shelf label',
        -1,
        'An output device that shows prices. It is not storage.',
      ],
    ],
    { policy: 'per-category', marks: 3, groups: STORAGE_GROUPS },
  ),
  write(
    'fm-15b',
    fm('ta3-storage', '3.4', '15', '(b)', 'Logical/cloud'),
    'F11',
    'explain',
    2,
    'Explain one reason why FreshMart might store loyalty card data in the cloud rather than on a server in each store.',
    pd(
      'Data can be accessed from any store / the app over the internet',
      'So a customer’s offers are the same in every store and head office sees all data',
    ),
    'Cloud storage [[can be reached from every store and the app over the internet|Point]], [[so a customer’s points and offers are the same wherever they shop|Development]].',
  ),
  short(
    'fm-15c',
    fm('ta3-storage', '3.4', '15', '(c)', 'Physical external'),
    'Identify one physical storage device FreshMart could use to keep a backup of the store’s sales data in the building.',
    [
      [
        'network attached storage',
        'external hard drive',
        'external hard disk drive',
        'external ssd',
        'external solid state drive',
        'usb flash drive',
        'hard disk drive',
        'solid state drive',
        'magnetic tape',
      ],
    ],
    1,
    'Any physical device works; cloud storage is logical, not physical.',
    { reject: ['cloud', 'cloud storage'] },
  ),
  {
    ...base(
      'fm-16a',
      { ...fm('ta3-use', '3.2.1', '16', '(a)', 'Data types') },
      'F06',
      'B',
      'identify',
      4,
      1,
      'FreshMart’s product database has the fields below. Identify the most suitable data type for each field. Choose from the list.',
    ),
    kind: 'table',
    columns: ['Field', 'Example', 'Data type'],
    rows: [
      [
        { given: 'Product name' },
        { given: 'Brown bread' },
        { bank: ['Text/alphanumeric', 'Text', 'Alphanumeric', 'String'] },
      ],
      [{ given: 'Price' }, { given: '£1.15' }, { bank: ['Currency'] }],
      [{ given: 'Quantity in stock' }, { given: '48' }, { bank: ['Integer'] }],
      [{ given: 'On offer?' }, { given: 'Yes' }, { bank: ['Boolean'] }],
    ],
    bank: [
      'Text/alphanumeric',
      'Currency',
      'Integer',
      'Boolean',
      'Date/time',
      'Percentage',
    ],
  },
  short(
    'fm-16b',
    fm('ta3-use', '3.2.3', '16', '(b)', 'Validation'),
    'The quantity in stock must be a whole number from 0 to 500. Identify two validation checks that could be used on this field.',
    [
      ['range check', 'range'],
      ['type check', 'data type check', 'type'],
      ['presence check', 'presence'],
    ],
    2,
    'A range check (0–500), a type check (whole number) and a presence check (not blank) all apply.',
  ),
  write(
    'fm-17',
    fm('ta6-use', '6.1', '17', undefined, 'Four pillars'),
    'F11',
    'explain',
    4,
    'Explain two ways the Internet of Everything (IoE) could help FreshMart reduce food waste.',
    [
      ...pd(
        'Smart fridges send temperatures automatically (things / data)',
        'So staff are alerted before food spoils and can fix the fridge',
      ),
      ...pd(
        'Stock data shows food near its use-by date (data / process)',
        'So shelf labels can reduce its price automatically and it is sold before it is wasted',
        2,
      ),
    ],
    'The [[smart fridges send their temperature to the system every five minutes|Point]], [[so staff get an alert and can move food before it spoils|Development]]. [[Stock data can show which food is close to its use-by date|Point]], [[so electronic shelf labels lower its price automatically and it sells instead of being thrown away|Development]].',
  ),
  {
    ...base(
      'fm-18a',
      fm('ta4-law', '4.4', '18', '(a)', 'Legislation'),
      'F06',
      'B',
      'identify',
      3,
      1,
      'Identify the law that has been broken in each situation. Choose from the list. Not every law is used.',
    ),
    kind: 'table',
    columns: ['Situation', 'Law broken'],
    rows: [
      [
        {
          given:
            'FreshMart sells loyalty card data to another company without customers’ consent.',
        },
        { bank: ['Data Protection Act'] },
      ],
      [
        {
          given:
            'An employee logs in with the manager’s password to change prices.',
        },
        { bank: ['Computer Misuse Act'] },
      ],
      [
        {
          given:
            'The app uses a photographer’s food photos without permission.',
        },
        { bank: ['Copyright, Designs and Patents Act'] },
      ],
    ],
    bank: ACTS,
  },
  write(
    'fm-18b',
    fm('ta4-law', '4.4', '18', '(b)', 'Data Protection Act'),
    'F11',
    'explain',
    2,
    'Explain one responsibility FreshMart has under the Data Protection Act when it stores loyalty card data.',
    pd(
      'Keep the data secure / accurate / only use it for the stated purpose',
      'So customers’ personal data is not stolen or misused',
    ),
    'FreshMart must [[keep the loyalty data secure, for example by encrypting it|Point]] [[so customers’ names and shopping history cannot be stolen|Development]].',
  ),
  write(
    'fm-19',
    fm('ta2-interaction', '2.4', '19', undefined, 'Touch'),
    'F19',
    'discuss',
    9,
    'FreshMart is thinking about removing all staffed tills so customers can only pay with self-service checkouts or the app. Discuss whether FreshMart should do this. In your answer consider: customers of different ages, staff, and the security of payments.',
    [],
    'Self-service and the app [[make shopping quicker for confident users|Point]] [[because they do not queue for a staffed till|Development]]. However [[older customers with poor eyesight may struggle with touchscreens|Point]] [[so they could stop shopping at FreshMart|Development]]. [[Payment data must be protected with encryption|Point]] … [[Overall FreshMart should keep at least one staffed till|Judgement]] because …',
    {
      levels: LEVELS_9(
        'the benefits and drawbacks for customers, staff and payment security',
      ),
      indicative: [
        'Faster for confident customers; fewer queues; shop can open longer hours',
        'Older customers or those with poor eyesight may need help; risk of losing customers',
        'Staff may be redeployed to help customers or lose jobs',
        'App payments need encryption and secure logins (2FA); risk of phishing for app accounts',
        'Conclusion: keep some staffed tills or assistants for accessibility',
      ],
    },
  ),
  write(
    'fm-20a',
    fm('ta4-threats', '4.1', '20', '(a)', 'Social engineering (phishing)'),
    'F11',
    'explain',
    2,
    'Explain how phishing could be used to steal FreshMart app customers’ login details.',
    pd(
      'A fake email / text pretending to be from FreshMart (e.g. a prize or offer)',
      'Links to a fake login page so the customer types their details, which the attacker records',
    ),
    'Customers could get [[an email that looks like it is from FreshMart offering free vouchers|Point]], [[with a link to a fake login page that records their username and password|Development]].',
  ),
  short(
    'fm-20b',
    fm('ta4-prevent', '4.3', '20', '(b)', 'Logical'),
    'Identify two logical measures that would protect customers’ app accounts.',
    [
      ['two factor authentication', 'multi factor authentication'],
      ['strong password', 'password policy', 'complex password'],
      ['biometric login', 'fingerprint login', 'face recognition'],
      ['encryption', 'encrypt'],
      ['account lockout', 'lock account after failed attempts'],
    ],
    2,
    'Logical measures are software-based: 2FA, strong passwords, biometric login on the phone, encryption.',
  ),
  two(
    'fm-21a',
    fm('ta5-channels', '5.4.1', '21', '(a)', 'Distribution channel types'),
    'FreshMart wants to send weekly offers directly to customers’ phones or inboxes. Which two are digital distribution channels?',
    [
      'Email',
      'SMS text message',
      'Printed leaflet',
      'Billboard',
      'Newspaper advert',
    ],
    [0, 1],
    'Email and SMS are digital channels; the others are printed.',
  ),
  write(
    'fm-21b',
    fm('ta5-channels', '5.4.2', '21', '(b)', 'Connectivity'),
    'F11',
    'explain',
    2,
    'Explain why the store must have reliable Wi-Fi for the scan-as-you-shop app.',
    pd(
      'The app needs to look up products and prices on FreshMart’s system',
      'Without a connection inside the store (where mobile signal may be weak) customers cannot scan or pay',
    ),
    'The app [[must look up each product and price on FreshMart’s server|Point]], [[so if Wi-Fi fails in the store, where mobile signal can be weak, customers cannot scan or pay|Development]].',
  ),
];

// ========================================= Independent Practice Paper 01
const pp = (
  sub: string,
  spec: string,
  group: string,
  part?: string,
  element?: string,
  context = 'parcelpoint',
): Where => ({
  sub,
  spec,
  element,
  context,
  group,
  part,
});
const independent01: Item[] = [
  short(
    'pp-14a',
    pp('ta1-flow', '1.1', '15', '(a)', 'Flowcharts'),
    'ParcelPoint wants to show the steps and decisions a customer goes through to collect a parcel. Identify the most suitable design tool.',
    [['flowchart']],
    1,
    'A flowchart shows steps, decisions and their order.',
  ),
  design(
    'pp-14b',
    pp('ta1-flow', '1.1', '15', '(b)', 'Flowcharts'),
    'flowchart',
    6,
    'Create a flowchart for collecting a parcel from a ParcelPoint locker. Use the correct symbols.',
    'The customer enters their six-digit code. If the code is correct, the locker door opens and the customer is asked to close it after taking the parcel. If the code is wrong, they can try again. After three wrong attempts, the screen shows the help line number and the process ends.',
    [
      'Start and end terminators.',
      'An input for entering the code.',
      'A decision for checking the code, with Yes and No branches.',
      'A loop or counter allowing up to three attempts.',
      'Process or output boxes for opening the door and showing the help number.',
    ],
    [
      ['Start and End terminators used', 'point'],
      ['Input / output symbol for entering the code', 'point'],
      [
        'Decision diamond: is the code correct? with labelled Yes / No',
        'point',
      ],
      ['Open door / take parcel process', 'point'],
      [
        'Three-attempt limit shown with a second decision or counter',
        'development',
      ],
      [
        'Arrows show a logical order with a loop back for retries',
        'development',
      ],
    ],
  ),
  one(
    'pp-15a',
    pp('ta6-use', '6.1', '16', '(a)', 'D2D and H2D interactivity'),
    'When a courier closes a locker door, the locker automatically tells the central server that the parcel has arrived. Which type of interactivity is this?',
    [
      'Human to device (H2D)',
      'Device to device (D2D)',
      'Human to human',
      'Device to human',
    ],
    1,
    'No person is involved in the message: one device sends data to another.',
  ),
  write(
    'pp-15b',
    pp('ta6-use', '6.1', '16', '(b)', 'Four pillars'),
    'F11',
    'explain',
    2,
    'Explain how ParcelPoint could use data collected by its lockers to improve its service.',
    pd(
      'Data shows which lockers are full / how busy each station is',
      'So ParcelPoint can add lockers or send couriers where they are needed',
    ),
    'The lockers [[record how often each locker is full at each station|Point]], [[so ParcelPoint can install more lockers where customers are being turned away|Development]].',
  ),
  {
    ...base(
      'pp-16a',
      pp('ta3-testing', '3.5.2', '17', '(a)', 'Valid, Invalid, Extreme'),
      'F08',
      'B',
      'complete',
      3,
      2,
      'A collection code must be a whole number from 100000 to 999999. Complete the table with one example of each type of test data.',
    ),
    kind: 'table',
    columns: ['Type of test data', 'Example'],
    rows: [
      [{ given: 'Valid' }, { check: 'valid', min: 100000, max: 999999 }],
      [{ given: 'Invalid' }, { check: 'invalid', min: 100000, max: 999999 }],
      [{ given: 'Extreme' }, { check: 'boundary', min: 100000, max: 999999 }],
    ],
    tags: ['test-data'],
  },
  short(
    'pp-16b',
    pp('ta3-use', '3.2.3', '17', '(b)', 'Presence'),
    'Identify the validation check that stops a customer pressing Enter without typing a code.',
    [['presence check', 'presence']],
    1,
    'A presence check makes sure something has been entered.',
  ),
  link(
    'pp-17a',
    pp('ta5-channels', '5.4.2', '18', '(a)', 'Connectivity'),
    'Draw a line to link each ParcelPoint device to the most suitable connectivity. One type is not used.',
    [
      'A locker on an open station platform with no network cable',
      'A courier’s scanner printing a label on the printer next to it in the van',
      'A locker inside a shopping centre near the centre’s router',
    ],
    ['Mobile data', 'Bluetooth', 'Wi-Fi', 'Satellite'],
    [0, 1, 2],
  ),
  write(
    'pp-17b',
    pp('ta5-types', '5.1', '18', '(b)', 'SMS'),
    'F12',
    'explain',
    4,
    'ParcelPoint sends each collection code by SMS. Explain one advantage and one disadvantage of using SMS rather than only the app.',
    [
      ...pd(
        'Advantage: works on any mobile phone without installing the app',
        'So customers without a smartphone or the app can still collect parcels',
      ),
      ...pd(
        'Disadvantage: messages can be lost / sent to a wrong or old number / cost money to send',
        'So the customer cannot open the locker and must contact support',
        2,
      ),
    ],
    'Advantage: [[an SMS reaches any mobile phone without needing the app|Point]], [[so customers without a smartphone can still collect|Development]]. Disadvantage: [[if the customer’s number is wrong the code goes to someone else|Point]], [[who could collect the parcel, or the customer cannot open the locker|Development]].',
    { parts: ['Advantage', 'Disadvantage'] },
  ),
  write(
    'pp-18a',
    pp('ta4-threats', '4.1', '19', '(a)', 'Shoulder surfing'),
    'F11',
    'explain',
    2,
    'Explain how shoulder surfing could be used to steal a parcel from a ParcelPoint locker.',
    pd(
      'Someone stands close and watches the customer type their code',
      'Then uses the code to open the locker before the customer collects / if the customer leaves the parcel',
    ),
    'A thief could [[stand behind a customer and watch them type the six-digit code|Point]], [[then return and use it on a locker the customer has not emptied yet|Development]].',
  ),
  write(
    'pp-18b',
    pp('ta4-prevent', '4.3', '19', '(b)', 'Physical'),
    'F11',
    'explain',
    2,
    'Explain how one physical measure could reduce the risk of shoulder surfing at the lockers.',
    pd(
      'A privacy screen / keypad shield / CCTV',
      'Stops others seeing the code being typed / deters thieves and records them',
    ),
    'ParcelPoint could fit [[a hood or shield over the keypad|Point]] [[so people nearby cannot see the code being typed|Development]].',
  ),
  sort(
    'cn-19a',
    pp(
      'ta4-law',
      '4.4',
      '20',
      '(a)',
      'Data Protection Act; Freedom of Information Act',
      'clinicnow',
    ),
    'Each person makes a request. Decide which law gives them the right to the information, or whether neither law does.',
    [
      'Data Protection Act (their own personal data)',
      'Freedom of Information Act (a public authority)',
      'Neither law gives this right',
    ],
    [
      [
        'A patient asks Elm Tree Surgery for a copy of their appointment notes',
        0,
        'Their own personal data: a subject access request.',
      ],
      [
        'A local newspaper asks Elm Tree Surgery how many appointments were missed last year',
        1,
        'The surgery is a public authority and the figure is not personal data.',
      ],
      [
        'A customer asks ParcelPoint how much it pays its drivers',
        2,
        'ParcelPoint is a private company, so the Freedom of Information Act does not apply.',
      ],
      [
        'A patient asks the surgery to correct their wrong phone number',
        0,
        'The right to have inaccurate personal data corrected.',
      ],
    ],
    { policy: 'per-card', difficulty: 2 },
  ),
  write(
    'cn-19b',
    pp(
      'ta4-law',
      '4.4',
      '20',
      '(b)',
      'Freedom of Information Act',
      'clinicnow',
    ),
    'F11',
    'explain',
    2,
    'Explain why Elm Tree Surgery must answer the newspaper’s request, but ParcelPoint does not have to answer the customer’s request.',
    pd(
      'The Freedom of Information Act only applies to public authorities such as NHS surgeries',
      'ParcelPoint is a private company, so it is not covered and can refuse',
    ),
    'The [[Freedom of Information Act covers public authorities, and an NHS surgery is one|Point]]. [[ParcelPoint is a private company, so the Act does not apply and it can choose not to answer|Development]].',
  ),
  {
    ...base(
      'cn-20a',
      pp('ta3-use', '3.2.1', '21', '(a)', 'Data types', 'clinicnow'),
      'F08',
      'B',
      'justify',
      6,
      2,
      'ClinicNow stores the fields below. Identify the most suitable data type for each field and justify your choice.',
    ),
    kind: 'table',
    columns: ['Field', 'Data type', 'Justification'],
    rows: [
      [
        { given: 'Appointment time' },
        { bank: ['Date/time', 'Date', 'Time'] },
        { text: 'It stores a time and date that can be sorted and compared.' },
      ],
      [
        { given: 'Patient’s phone number' },
        { bank: ['Text/alphanumeric', 'Text', 'Alphanumeric', 'String'] },
        {
          text: 'It starts with 0, may contain spaces and is not used in calculations.',
        },
      ],
      [
        { given: 'Arrived for appointment?' },
        { bank: ['Boolean'] },
        { text: 'There are only two possible values: yes or no.' },
      ],
    ],
    bank: [
      'Integer',
      'Real',
      'Boolean',
      'Text/alphanumeric',
      'Date/time',
      'Currency',
    ],
  },
  write(
    'cn-20b',
    pp('ta3-use', '3.2.2', '21', '(b)', 'Purpose of each', 'clinicnow'),
    'F11',
    'explain',
    2,
    'A receptionist types a patient’s phone number as 07700 900132 instead of 07700 900123. Explain why validation would not find this mistake.',
    pd(
      'Validation only checks the data is sensible / follows rules (e.g. 11 digits, starts with 0)',
      'The wrong number still follows the rules, so it is accepted; verification (double entry / proofreading) is needed',
    ),
    'Validation [[only checks that data follows rules, such as being 11 digits starting with 0|Point]]. [[The mistyped number still follows those rules, so it is accepted; only verification such as proofreading would catch it|Development]].',
    { difficulty: 3 },
  ),
  write(
    'cn-21',
    pp('ta2-software', '2.3', '22', undefined, 'Digital platform', 'clinicnow'),
    'F19',
    'discuss',
    9,
    'Elm Tree Surgery is thinking about only allowing appointments to be booked through ClinicNow and stopping phone bookings. Discuss whether the surgery should do this. In your answer consider: different patients, the receptionists, and the security of patient data.',
    [],
    '…',
    {
      levels: LEVELS_9(
        'the effects on patients, receptionists and data security',
      ),
      indicative: [
        'Quicker for patients who use the internet; book any time; fewer missed appointments with reminders',
        'Patients without internet, older patients or those with disabilities could be excluded',
        'Receptionists answer fewer calls and can help patients in the surgery',
        'Patient data must be kept secure: encryption, strong passwords, 2FA; risk of phishing or hacking',
        'Data Protection Act responsibilities for personal and medical data',
        'Conclusion: keep a phone option for some patients',
      ],
    },
  ),
  two(
    'cn-22',
    pp('ta4-law', '4.4', '23', undefined, 'Data Protection Act', 'clinicnow'),
    'Which two are responsibilities of Elm Tree Surgery under the Data Protection Act?',
    [
      'Keep patient data secure',
      'Keep patient data accurate and up to date',
      'Publish a list of patients on its website',
      'Keep patient data for ever, just in case',
      'Share patient data with any company that asks',
    ],
    [0, 1],
    'Personal data must be secure, accurate and kept no longer than needed.',
  ),
];

// =========================================================== Mock 01
const os = (
  sub: string,
  spec: string,
  group: string,
  part?: string,
  element?: string,
): Where => ({
  sub,
  spec,
  element,
  context: 'oakfield',
  group,
  part,
});
const mock01: Item[] = [
  write(
    'os-12a',
    os('ta1-mind', '1.1', '12', '(a)', 'Mind maps'),
    'F13',
    'justify',
    2,
    'Oakfield wants to plan all the content its new website will contain. Identify the most suitable design tool and justify your choice.',
    pd(
      'Mind map',
      'It organises the ideas into branches around one central idea, so nothing is missed',
    ),
    '[[A mind map|Point]], [[because it organises the website’s content into branches around one central idea|Development]].',
  ),
  design(
    'os-12b',
    os('ta1-mind', '1.1', '12', '(b)', 'Mind maps'),
    'mindmap',
    8,
    'Create a mind map to plan the content of Oakfield’s new website. Marks are awarded for content and layout.',
    'The website lets members book courts and classes, see opening times and prices, read news, and manage their membership. It must be easy to use for members aged 8 to 80.',
    [
      'A central idea for the website.',
      'Main nodes for the main areas of content.',
      'Sub-nodes that add detail to each main node.',
      'Every item is about the Oakfield website.',
    ],
    [
      ['Central idea is the Oakfield website', 'point'],
      ['Booking branch developed (courts, classes, times)', 'point'],
      [
        'Information branch developed (opening times, prices, contact)',
        'point',
      ],
      ['Membership branch developed (log in, renew, details)', 'point'],
      ['News or events branch developed', 'point'],
      [
        'Accessibility branch (large text, simple language, ages 8–80)',
        'point',
      ],
      [
        'Clear hierarchy: main nodes linked to the centre, sub-nodes to main nodes',
        'development',
      ],
      ['At least two sub-nodes on each main node', 'development'],
    ],
  ),
  short(
    'os-13a',
    os('ta2-interaction', '2.4', '13', '(a)', 'Interaction methods'),
    'Identify two interaction methods a member could use to book a class on the entrance kiosk.',
    [
      ['touch', 'touchscreen'],
      ['voice', 'speech'],
      ['keyboard', 'keypad'],
      ['gesture'],
      ['mouse', 'trackball'],
    ],
    2,
    'Any two interaction methods from the specification.',
  ),
  write(
    'os-13b',
    os('ta2-hardware', '2.2', '13', '(b)', 'Display type and size'),
    'F11',
    'explain',
    2,
    'Explain one hardware consideration for the kiosk’s display.',
    pd(
      'Display size large enough / positioned at a height for all ages and wheelchair users',
      'So members aged 8 to 80 can read and reach the buttons without help',
    ),
    'The display [[must be large and mounted at a height children and wheelchair users can reach|Point]], [[so all members can read it and book without help|Development]].',
  ),
  sort(
    'os-14a',
    os('ta4-threats', '4.1', '14', '(a)'),
    'Classify each threat to Oakfield. One mark for each group with all of its threats, and only its threats.',
    ['Malware', 'Social engineering', 'Denial of service'],
    [
      ['Ransomware locks the membership database', 0, 'Malicious software.'],
      [
        'Spyware records reception staff’s key presses',
        0,
        'Malicious software.',
      ],
      [
        'A caller pretends to be from the council’s IT team to get a password',
        1,
        'Pretexting: a made-up story.',
      ],
      [
        'An email links to a fake login page for the booking system',
        1,
        'Phishing.',
      ],
      [
        'A USB stick labelled “Staff pay” is left in the car park',
        1,
        'Baiting.',
      ],
      [
        'The website is flooded with requests so members cannot book',
        2,
        'Overloading a service so authorised users cannot use it.',
      ],
    ],
    { policy: 'per-category', marks: 3, difficulty: 2 },
  ),
  write(
    'os-14b',
    os('ta4-impacts', '4.2', '14', '(b)', 'Impacts'),
    'F11',
    'explain',
    4,
    'Explain two impacts on Oakfield if ransomware encrypted its membership database.',
    [
      ...pd(
        'Denial of service to authorised users: staff cannot view bookings or members',
        'So classes cannot run properly and members are turned away',
      ),
      ...pd(
        'Data destruction / loss if no backup and the key is not given',
        'So member records must be re-entered, costing time and money',
        2,
      ),
      {
        id: 'p3',
        text: 'Reputational damage / financial loss (ransom, fines)',
        tag: 'point',
      },
      {
        id: 'd3',
        text: 'So members lose trust and may leave',
        tag: 'development',
      },
    ],
    '[[Staff could not open the database to check bookings|Point]], [[so members would be turned away from classes|Development]]. [[If there is no backup the data may be lost for good|Point]], [[so every member’s details would have to be collected and typed again|Development]].',
  ),
  {
    ...base(
      'os-15a',
      os('ta4-prevent', '4.3', '15', '(a)', 'Physical; Logical'),
      'F08',
      'B',
      'explain',
      6,
      2,
      'For each risk, identify the most suitable prevention measure and explain how it helps.',
    ),
    kind: 'table',
    columns: ['Risk', 'Prevention measure', 'How it helps'],
    rows: [
      [
        { given: 'Malware arriving in email attachments' },
        { bank: ['Anti-malware software', 'Antivirus', 'Anti-malware'] },
        {
          text: 'It scans attachments and removes or quarantines malware before it runs.',
        },
      ],
      [
        { given: 'Members walking into the staff office' },
        {
          bank: [
            'Door lock with key card',
            'Key card',
            'Biometric lock',
            'Door lock',
          ],
        },
        {
          text: 'Only staff with a card or fingerprint can enter, so members cannot reach the computers.',
        },
      ],
      [
        { given: 'Staff tricked into giving passwords over the phone' },
        { bank: ['Staff training', 'Training'] },
        {
          text: 'Staff learn to recognise pretexting and never give passwords over the phone.',
        },
      ],
    ],
    bank: [
      'Anti-malware software',
      'Door lock with key card',
      'Staff training',
      'Encryption',
      'Paper shredder',
    ],
  },
  write(
    'os-15b',
    os('ta4-prevent', '4.3', '15', '(b)', 'Secure destruction of data'),
    'F11',
    'explain',
    2,
    'Explain how Oakfield should securely destroy the data on the hard drives of its old office computers.',
    pd(
      'Physically destroy the drive (shred / crush) or overwrite with special software / degauss',
      'So members’ data cannot be recovered by anyone who gets the old computers',
    ),
    'Oakfield should [[shred the hard drives or overwrite them with special software|Point]] [[so members’ details cannot be recovered with recovery tools|Development]].',
  ),
  link(
    'os-16a',
    os('ta4-law', '4.4', '16', '(a)', 'Legislation'),
    'Draw a line to link each Act to the situation at Oakfield it applies to. One situation is not used.',
    [
      'Computer Misuse Act',
      'Data Protection Act',
      'Freedom of Information Act',
      'Health and Safety at Work Act',
    ],
    [
      'A member logs in with a staff password to give themselves free classes',
      'Members’ addresses must be kept secure and up to date',
      'A resident asks the council-run centre how much it spent on new equipment',
      'Reception staff need breaks from the screen and adjustable chairs',
      'The centre uses a song in a video without permission',
    ],
    [0, 1, 2, 3],
    'The unused situation is about copyright (Copyright, Designs and Patents Act).',
  ),
  write(
    'os-16b',
    os('ta4-law', '4.4', '16', '(b)', 'Health and Safety at Work Act'),
    'F11',
    'explain',
    4,
    'Explain two responsibilities Oakfield has under the Health and Safety at Work Act towards reception staff who use computers all day.',
    [
      ...pd(
        'Assess workstations / provide adjustable chairs and screens',
        'To prevent back, neck and eye strain',
      ),
      ...pd(
        'Allow regular breaks from the screen',
        'To reduce eye strain and repetitive strain injury',
        2,
      ),
      { id: 'p3', text: 'Keep cables tidy / equipment safe', tag: 'point' },
      {
        id: 'd3',
        text: 'So staff do not trip or get electric shocks',
        tag: 'development',
      },
    ],
    'Oakfield must [[assess each workstation and provide adjustable chairs and screens|Point]] [[to prevent back and neck pain|Development]]. It must also [[plan regular breaks away from the screen|Point]] [[to reduce eye strain and repetitive strain injury|Development]].',
  ),
  short(
    'os-17a',
    os('ta3-collect', '3.3', '17', '(a)', 'Primary'),
    'Oakfield wants to find out why members cancel their membership. Identify one primary data collection method it could use.',
    [
      [
        'questionnaire',
        'survey',
        'online questionnaire',
        'online survey',
        'interview',
        'observation',
        'focus group',
      ],
    ],
    1,
    'Primary methods collect new data first-hand.',
  ),
  write(
    'os-17b',
    os('ta3-collect', '3.3', '17', '(b)', 'Primary'),
    'F12',
    'explain',
    4,
    'Explain one advantage and one disadvantage of using a focus group, rather than an online questionnaire, to find out why members cancel.',
    [
      ...pd(
        'Advantage: members can explain their reasons in detail / follow-up questions',
        'So Oakfield understands the real reasons and can fix them',
      ),
      ...pd(
        'Disadvantage: only a few members take part / takes staff time to run',
        'So the views may not represent all members',
        2,
      ),
    ],
    'Advantage: [[members can explain their reasons and staff can ask follow-up questions|Point]], [[so Oakfield finds out the real causes|Development]]. Disadvantage: [[only a small number of members take part|Point]], [[so the results may not represent all members|Development]].',
    { parts: ['Advantage', 'Disadvantage'] },
  ),
  one(
    'os-18a',
    os('ta6-use', '6.1', '18', '(a)', 'D2D and H2D interactivity'),
    'The temperature sensor in the sports hall tells the heating system to switch on when the hall is too cold. Which type of interactivity is this?',
    [
      'Device to device (D2D)',
      'Human to device (H2D)',
      'Human to human',
      'None',
    ],
    0,
    'Two devices communicate with no person involved.',
  ),
  write(
    'os-18b',
    os('ta6-areas', '6.2', '18', '(b)', 'Smart cities / health'),
    'F11',
    'explain',
    2,
    'Explain one benefit to members of using a smart wristband to enter the centre.',
    pd(
      'Members do not need to carry a card or type a code / tap to enter quickly',
      'So entry is faster and lost cards are not a problem',
    ),
    'Members [[just tap the wristband on the gate|Point]], [[so they get in quickly without needing a card they could lose|Development]].',
  ),
  write(
    'os-19',
    os('ta3-storage', '3.4', '19', undefined, 'Logical/cloud; Physical'),
    'F19',
    'discuss',
    9,
    'Oakfield is deciding whether to store its membership database in the cloud or on a physical server in the building. Discuss the two options and recommend one. In your answer consider: access, security, cost and what happens if something goes wrong.',
    [],
    '…',
    {
      levels: LEVELS_9('cloud and physical storage for Oakfield'),
      indicative: [
        'Cloud: access from website, kiosk and staff anywhere; provider handles backups and maintenance',
        'Cloud: needs internet; monthly cost; data held by a third party (Data Protection Act still applies)',
        'Physical server: Oakfield controls the data; no reliance on internet inside the building',
        'Physical server: needs a secure room, backups and an IT person; risk from fire, theft or hardware failure',
        'Security for both: encryption, access rights, firewall',
        'Recommendation supported by the points made',
      ],
    },
  ),
  one(
    'os-20',
    os('ta5-types', '5.1', '20', undefined, 'Podcast'),
    'Oakfield records a weekly audio show about upcoming events that members can download and listen to. Which type of digital communication is this?',
    ['Blog', 'Podcast', 'SMS', 'Website'],
    1,
    'A downloadable audio show is a podcast.',
  ),
];

// ===================================================== Mastery Challenge 01
const mastery: Item[] = [
  one(
    'ms-1',
    {
      sub: 'ta4-threats',
      spec: '4.1',
      element: 'Hacking (black, grey, white hat)',
    },
    'Nadia finds a weakness in a cinema’s website without asking permission. She does not change or take any data and emails the cinema to tell them about it. What type of hacker is Nadia?',
    ['White hat', 'Grey hat', 'Black hat', 'She is not a hacker'],
    1,
    'She had no permission (so not white hat) but did not intend harm (so not black hat).',
    3,
  ),
  one(
    'ms-2',
    { sub: 'ta4-threats', spec: '4.1', element: 'Malware' },
    'A free “PDF converter” download works as advertised, but it also secretly opens a way for an attacker to control the computer. Which type of malware is this?',
    ['Virus', 'Worm', 'Trojan', 'Adware'],
    2,
    'A trojan is disguised as useful software. It does not copy itself like a virus or worm.',
    3,
  ),
  one(
    'ms-3',
    { sub: 'ta4-threats', spec: '4.1', element: 'Social engineering' },
    'A caller offers to fix a member of staff’s slow laptop for free, in return for their login details. Which type of social engineering is this?',
    ['Phishing', 'Pretexting', 'Quid pro quo', 'Baiting'],
    2,
    'Quid pro quo offers something (free help) in exchange for information.',
    3,
  ),
  two(
    'ms-4',
    { sub: 'ta3-use', spec: '3.2.2', element: 'Purpose of each' },
    'Which two statements are true?',
    [
      'Validation makes sure data is correct',
      'Verification checks data has been entered as intended',
      'A range check of 11 to 16 rejects an age of 17',
      'Double entry is a validation check',
      'A presence check stops a wrong value being entered',
    ],
    [1, 2],
    'Validation checks data is sensible, not correct. Double entry is verification. A presence check only stops blanks.',
    3,
  ),
  sort(
    'ms-5',
    { sub: 'ta3-storage', spec: '3.4' },
    'Classify each storage location. One card is not storage: leave it in the bank.',
    STORAGE_CATS,
    [
      ['The SSD built into a school laptop', 0, 'Inside the device.'],
      ['The hard disk inside the office server', 0, 'Inside the server.'],
      ['An SD card in a camera', 1, 'Removable storage outside the computer.'],
      ['A NAS box on the school network', 1, 'A separate physical device.'],
      [
        'Files on a provider’s servers, opened in a web browser',
        2,
        'Logical: the location is a service over the internet.',
      ],
      ['A laser printer', -1, 'An output device.'],
    ],
    { policy: 'per-category', marks: 3, groups: STORAGE_GROUPS, difficulty: 3 },
  ),
  short(
    'ms-6',
    { sub: 'ta3-testing', spec: '3.5.2', element: 'Extreme' },
    'State the type of test data that is at the very edge of the acceptable range.',
    [['extreme', 'extreme data', 'boundary', 'boundary data']],
    1,
    'Extreme (boundary) data is the highest or lowest value that should be accepted.',
    { strict: true, difficulty: 2 },
  ),
  write(
    'ms-7',
    { sub: 'ta4-prevent', spec: '4.3', element: 'Secure destruction of data' },
    'F11',
    'explain',
    2,
    'A student says: “Deleting files and emptying the recycle bin destroys the data, so the old laptops can be given away.” Explain why the student is wrong.',
    pd(
      'Deleting only removes the link to the file / the data stays on the drive',
      'So it can be recovered with recovery software; the drive must be overwritten or physically destroyed',
    ),
    'Deleting [[only removes the reference to the file; the data is still on the drive|Point]], [[so anyone with recovery software could get it back. The drive must be overwritten or destroyed|Development]].',
    { difficulty: 3 },
  ),
  link(
    'ms-8',
    { sub: 'ta4-law', spec: '4.4', element: 'All five Acts' },
    'Draw a line from each action to the Act it breaks. An Act can be used more than once, and one Act is not used.',
    [
      'Guessing a colleague’s password to read their emails',
      'Copying a company’s logo into your own advert',
      'Keeping customers’ data years after they closed their accounts',
      'Using stolen login details to change prices on a website',
    ],
    [
      'Computer Misuse Act',
      'Copyright, Designs and Patents Act',
      'Data Protection Act',
      'Freedom of Information Act',
    ],
    [0, 1, 2, 0],
    'Both password cases are unauthorised access under the Computer Misuse Act; the second is also modification.',
    { many: true, difficulty: 3 },
  ),
  // Section B
  write(
    'bg-9a',
    {
      sub: 'ta6-use',
      spec: '6.1',
      element: 'D2D and H2D interactivity',
      context: 'brightgrid',
      group: '9',
      part: '(a)',
    },
    'F11',
    'explain',
    2,
    'Using BrightGrid as an example, explain the difference between device to device (D2D) and human to device (H2D) interactivity.',
    pd(
      'D2D: devices communicate with no person, e.g. the window sensor tells the thermostat to turn the heating down',
      'H2D: a person gives the instruction, e.g. a tenant changes the heating in the app',
    ),
    '[[In D2D no person is involved, for example the window sensor tells the thermostat to turn the heating down|Point]]. [[In H2D a person starts it, for example a tenant turning the heating up in the app|Development]].',
    { difficulty: 3 },
  ),
  write(
    'bg-9b',
    {
      sub: 'ta6-areas',
      spec: '6.2',
      element: 'Smart homes',
      context: 'brightgrid',
      group: '9',
      part: '(b)',
    },
    'F11',
    'explain',
    4,
    'Explain two risks to tenants of BrightGrid collecting their energy use every 30 minutes.',
    [
      ...pd(
        'The data shows when a flat is empty / tenants’ routines',
        'If stolen, burglars could tell when nobody is home',
      ),
      ...pd(
        'Personal data could be stolen in a hack / shared without consent',
        'Breaking the Data Protection Act and the tenants’ privacy',
        2,
      ),
    ],
    'The readings [[show when energy use drops, which tells someone when a flat is empty|Point]], [[so if the data was stolen a burglar would know when to break in|Development]]. [[BrightGrid could be hacked and the data stolen|Point]], [[exposing tenants’ personal data and routines|Development]].',
    { difficulty: 3 },
  ),
  write(
    'ax-10a',
    {
      sub: 'ta4-threats',
      spec: '4.1',
      element: 'Malware (worm)',
      context: 'axis',
      group: '10',
      part: '(a)',
    },
    'F11',
    'explain',
    2,
    'Explain why a worm caused more damage than a virus would have on Axis’s factory network.',
    pd(
      'A worm copies itself across a network without anyone opening a file',
      'So it reached all the connected robots and computers quickly; a virus needs a user to run an infected file',
    ),
    'A worm [[spreads by itself across a network without a user doing anything|Point]], [[so it reached every connected machine and stopped the whole line; a virus needs someone to open an infected file|Development]].',
    { difficulty: 3 },
  ),
  {
    ...base(
      'ax-10b',
      {
        sub: 'ta4-prevent',
        spec: '4.3',
        element: 'Physical; Logical',
        context: 'axis',
        group: '10',
        part: '(b)',
      },
      'F08',
      'B',
      'justify',
      6,
      3,
      'For each risk at Axis, identify the most suitable prevention measure and justify your choice.',
    ),
    kind: 'table',
    columns: ['Risk', 'Prevention measure', 'Justification'],
    rows: [
      [
        { given: 'Engineers bring USB sticks from home' },
        {
          bank: [
            'Disable USB ports',
            'Anti-malware software',
            'Anti-malware',
            'Block USB devices',
          ],
        },
        { text: 'Stops unknown devices running malware on factory machines.' },
      ],
      [
        { given: 'Visitors walk through the factory floor' },
        {
          bank: [
            'ID badges and door locks',
            'Door locks',
            'ID badges',
            'Escorted visitors',
          ],
        },
        {
          text: 'Only authorised people reach the machines; visitors can be identified and supervised.',
        },
      ],
      [
        { given: 'Engineers share one login on the control computers' },
        {
          bank: [
            'Individual logins with 2FA',
            'Individual logins',
            'Access rights',
            '2FA',
          ],
        },
        {
          text: 'Each action can be traced to a person and stolen passwords alone are not enough.',
        },
      ],
    ],
    bank: [
      'Disable USB ports',
      'ID badges and door locks',
      'Individual logins with 2FA',
      'Paper shredder',
      'Encryption',
    ],
  },
  write(
    'ax-10c',
    {
      sub: 'ta4-prevent',
      spec: '4.3',
      element: 'Secure destruction of data',
      context: 'axis',
      group: '10',
      part: '(c)',
    },
    'F19',
    'evaluate',
    9,
    'Axis is replacing 40 old office computers that hold customer orders and staff records. Evaluate the methods Axis could use to securely destroy the data, and recommend one.',
    [],
    '…',
    {
      levels: LEVELS_9('secure destruction methods and their trade-offs'),
      indicative: [
        'Overwriting software: computers can be reused or donated; takes time; must be checked',
        'Degaussing: works for magnetic hard drives only, not SSDs; drive cannot be reused',
        'Physical destruction (shredding/crushing): certain; drives cannot be reused; cost and waste',
        'Certified disposal company with a destruction certificate: evidence for the Data Protection Act; cost',
        'Deleting files or formatting is not enough: data can be recovered',
        'Recommendation balancing security, cost and reuse',
      ],
      difficulty: 3,
    },
  ),
  write(
    'ax-10d',
    {
      sub: 'ta4-threats',
      spec: '4.1',
      element: 'Hacking (white hat)',
      context: 'axis',
      group: '10',
      part: '(d)',
    },
    'F11',
    'explain',
    2,
    'Axis hires a company to try to hack into its network to find weaknesses. Explain why Axis must give written permission before the test starts.',
    pd(
      'Without permission the testers would be gaining unauthorised access (Computer Misuse Act)',
      'Written permission makes them white hat hackers and sets what they are allowed to test',
    ),
    '[[Without permission the testers would be breaking the Computer Misuse Act by accessing the network|Point]]. [[Written permission makes it a legal white hat test and agrees what they can and cannot touch|Development]].',
    { difficulty: 3 },
  ),
  design(
    'bl-11a',
    {
      sub: 'ta1-flow',
      spec: '1.1',
      element: 'Flowcharts',
      context: 'busline',
      group: '11',
      part: '(a)',
    },
    'flowchart',
    6,
    'Create a flowchart for the BusLine app deciding whether to send a “bus is late” alert.',
    'Every minute the app checks the bus’s delay. If the delay is more than 5 minutes and the passenger has saved the route as a favourite, the app sends an alert. The checks repeat until the bus arrives.',
    [
      'Start and end terminators.',
      'A process for checking the delay.',
      'Two decisions: delay over 5 minutes, and route saved as a favourite.',
      'An output for sending the alert.',
      'A loop that repeats until the bus arrives.',
    ],
    [
      ['Start and End terminators', 'point'],
      ['Check delay process', 'point'],
      ['Decision: delay > 5 minutes? with Yes/No', 'point'],
      ['Decision: route is a favourite? with Yes/No', 'point'],
      ['Send alert output', 'point'],
      [
        'Loop back until bus has arrived (third decision or loop)',
        'development',
      ],
    ],
    { start: 'empty' },
  ),
  write(
    'bl-11b',
    {
      sub: 'ta3-testing',
      spec: '3.5.3',
      element: 'Technical testing; User testing',
      context: 'busline',
      group: '11',
      part: '(b)',
    },
    'F11',
    'explain',
    4,
    'BusLine only tested the app in its office before launch. Explain why it needed both technical testing and user testing.',
    [
      ...pd(
        'Technical testing checks the app works / no errors, e.g. locations update every 15 seconds',
        'So bugs are fixed before passengers rely on the times',
      ),
      ...pd(
        'User testing has real passengers use it, e.g. at bus stops on the move',
        'So problems with ease of use / weak signal outside are found',
        2,
      ),
    ],
    '[[Technical testing checks that the code works, for example that the location updates every 15 seconds|Point]], [[so wrong times are fixed before launch|Development]]. [[User testing lets real passengers try it at bus stops|Point]], [[finding problems such as small buttons or weak signal that office testing misses|Development]].',
    { difficulty: 3 },
  ),
  short(
    'bl-11c',
    {
      sub: 'ta5-channels',
      spec: '5.4.2',
      element: 'Connectivity',
      context: 'busline',
      group: '11',
      part: '(c)',
    },
    'Identify two types of connectivity a bus’s tracker could use to send its location while it travels between towns.',
    [['mobile data', '4g', '5g', 'cellular'], ['satellite']],
    2,
    'Wi-Fi and Bluetooth only work over short distances, so they cannot be used between towns.',
    { reject: ['wifi', 'bluetooth', 'wired'], difficulty: 3 },
  ),
  write(
    'bl-11d',
    {
      sub: 'ta3-info',
      spec: '3.1',
      element: 'Difference between information and data',
      context: 'busline',
      group: '11',
      part: '(d)',
    },
    'F11',
    'explain',
    2,
    'The tracker sends 53.4808, -2.2426. The app shows “Your bus is 4 minutes away”. Explain why the first is data and the second is information.',
    pd(
      'The coordinates are raw facts / numbers with no meaning on their own',
      'The message has been processed and given context, so it has meaning for the passenger',
    ),
    '[[The coordinates are raw values with no context|Point]]; [[the app processes them with the timetable and stop location, so the message has meaning|Development]].',
    { difficulty: 3 },
  ),
  sort(
    'se-12a',
    {
      sub: 'ta4-law',
      spec: '4.4',
      element: 'All five Acts',
      context: 'school-events',
      group: '12',
      part: '(a)',
    },
    'Identify the Act that applies to each situation at Hillside Academy.',
    [
      'Computer Misuse Act',
      'Data Protection Act',
      'Freedom of Information Act',
      'Health and Safety at Work Act',
    ],
    [
      [
        'A Year 10 pupil asks the school for a copy of the information it holds about them',
        1,
        'Their own personal data: a subject access request.',
      ],
      [
        'A local newspaper asks how much the school spent on the summer fair',
        2,
        'A state school is a public authority.',
      ],
      [
        'The ticket desk laptop has a frayed cable that staff trip over',
        3,
        'The employer must keep staff safe at work.',
      ],
      [
        'A pupil uses a teacher’s login to cancel other families’ tickets',
        0,
        'Unauthorised access and modification.',
      ],
    ],
    { policy: 'per-card', difficulty: 3 },
  ),
  write(
    'se-12b',
    {
      sub: 'ta5-types',
      spec: '5.1',
      element: 'Email',
      context: 'school-events',
      group: '12',
      part: '(b)',
    },
    'F12',
    'explain',
    4,
    'Hillside Academy plans to email each family a QR code ticket instead of giving paper tickets. Explain one advantage and one disadvantage of this.',
    [
      ...pd(
        'Advantage: no printing / sent instantly / cannot be lost like paper',
        'So it saves the office time and money',
      ),
      ...pd(
        'Disadvantage: families without a smartphone or email / phone battery may die',
        'So they cannot get in and staff must check names by hand',
        2,
      ),
    ],
    'Advantage: [[tickets arrive instantly with no printing|Point]], [[saving office time and money|Development]]. Disadvantage: [[some families may not have a smartphone or their battery may run out|Point]], [[so staff must check their booking another way, slowing entry|Development]].',
    { parts: ['Advantage', 'Disadvantage'], difficulty: 2 },
  ),
  design(
    'se-12c',
    {
      sub: 'ta1-wire',
      spec: '1.1',
      element: 'Wireframes',
      context: 'school-events',
      group: '12',
      part: '(c)',
    },
    'wireframe',
    6,
    'Create a wireframe for the events website’s booking screen.',
    'The screen shows the event name, date and an image, a list to choose the number of tickets (up to 6), a seat type option, the total price, and a Book button. It must be easy to use on a phone.',
    [
      'A heading with the event name and date.',
      'An image placeholder.',
      'A drop-down list or input for the number of tickets.',
      'A total price label and a Book button.',
      'Annotations about size and layout for phones.',
    ],
    [
      ['Event name and date heading', 'point'],
      ['Image placeholder', 'point'],
      ['Ticket number input or drop-down (maximum 6)', 'point'],
      ['Total price and Book button', 'point'],
      ['Logical order from choosing to booking', 'development'],
      [
        'Annotation explains phone layout (large buttons, single column)',
        'development',
      ],
    ],
    { start: 'empty' },
  ),
  short(
    'se-12d',
    {
      sub: 'ta3-use',
      spec: '3.2.3',
      element: 'Validation tools',
      context: 'school-events',
      group: '12',
      part: '(d)',
    },
    'Each family can book from 1 to 6 tickets. Identify two validation checks for the “number of tickets” field.',
    [
      ['range check', 'range'],
      ['type check', 'data type check', 'type'],
      ['presence check', 'presence'],
      ['lookup check', 'list check', 'lookup'],
    ],
    2,
    'Range (1–6), type (whole number), presence (not blank) or a lookup list of 1–6.',
    { difficulty: 2 },
  ),
];

export const round3Items: Item[] = [
  ...classification,
  ...lines,
  ...legislation,
  ...guided02,
  ...independent01,
  ...mock01,
  ...mastery,
];
