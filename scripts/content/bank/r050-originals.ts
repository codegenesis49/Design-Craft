// Original OCR-style questions written for the sub-topics that were thin in
// the coverage table (fewer than 6 questions or fewer than 3 formats). They
// follow the formats and command words of the OCR sample and past papers but
// are not copies of OCR questions.
import type { CommandWord, Item, MarkPoint } from '../../../src/examprep/types';
import type { OcrFormatId, Section } from '../../../src/examprep/bank/structure';

const SRC = 'ITCraft Lab original (OCR style)';

type Where = { sub: string; spec: string; element?: string; context?: string };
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
});

const one = (
  id: string,
  w: Where,
  prompt: string,
  options: string[],
  answer: number,
  why: string,
): Item => ({
  ...base(id, w, 'F01', 'A', 'identify', 1, 1, prompt + ' Tick (✓) one box.'),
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
): Item => ({
  ...base(id, w, 'F02', 'A', 'identify', 2, 1, prompt + ' Tick (✓) two boxes.'),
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
  opts: { section?: Section; command?: CommandWord; reject?: string[] } = {},
): Item => ({
  ...base(
    id,
    w,
    'F04',
    opts.section ?? (w.context ? 'B' : 'A'),
    opts.command ?? 'identify',
    answers,
    1,
    prompt,
  ),
  kind: 'short',
  answers,
  accept,
  reject: opts.reject,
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
): Item => ({
  ...base(id, w, 'F03', 'A', 'identify', left.length, 1, prompt),
  kind: 'match',
  left,
  right,
  pairs,
  why,
});

const sort = (
  id: string,
  w: Where,
  prompt: string,
  categories: string[],
  cards: [string, number, string][],
  tags?: string[],
): Item => ({
  ...base(
    id,
    w,
    'F07',
    w.context ? 'B' : 'A',
    'identify',
    cards.length,
    1,
    prompt,
  ),
  kind: 'categorise',
  categories,
  cards: cards.map(([text, category, why]) => ({ text, category, why })),
  tags,
});

const pd = (point: string, dev: string, n = 1): MarkPoint[] => [
  { id: `p${n}`, text: point, tag: 'point' },
  { id: `d${n}`, text: dev, tag: 'development' },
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
    section?: Section;
    tags?: string[];
  } = {},
): Item => ({
  ...(format === 'F19'
    ? {
        levels: [
          {
            marks: [5, 6] as [number, number],
            label: 'Level 3',
            text: 'Both sides considered with developed points applied to the scenario, and a supported conclusion.',
          },
          {
            marks: [3, 4] as [number, number],
            label: 'Level 2',
            text: 'Some developed points linked to the scenario; conclusion may be missing or unsupported.',
          },
          {
            marks: [1, 2] as [number, number],
            label: 'Level 1',
            text: 'Simple points listed with little explanation or use of the scenario.',
          },
        ],
      }
    : {}),
  ...base(
    id,
    w,
    format,
    opts.section ?? (w.context ? 'B' : 'A'),
    command,
    marks,
    opts.difficulty ?? 2,
    prompt,
  ),
  kind: 'written',
  lines: marks * 2,
  parts: opts.parts,
  points: format === 'F19' ? undefined : points,
  model,
  tags:
    opts.tags ?? (command === 'explain' ? ['explain-development'] : undefined),
});

// ----------------------------------------------------------------- TA2
const purpose: Where = { sub: 'ta2-purpose', spec: '2.1' };
const software: Where = { sub: 'ta2-software', spec: '2.3' };
const interaction: Where = { sub: 'ta2-interaction', spec: '2.4' };
const ta2: Item[] = [
  link(
    'og-2.1-link',
    purpose,
    'Draw a line to link each application area to the device whose HCI is used there. One device is not used.',
    ['Banking', 'Fitness', 'Retail', 'Home appliances'],
    [
      'Self-service checkout',
      'Washing machine control panel',
      'Cash machine (ATM)',
      'Smartwatch',
      'Satellite',
    ],
    [2, 3, 0, 1],
    'A satellite has no human–computer interface that members of the public use.',
  ),
  one(
    'og-2.1-tick',
    purpose,
    'Which application area does a games console controller belong to?',
    ['Banking', 'Entertainment', 'Retail', 'Embedded systems'],
    1,
    'Games consoles are used for entertainment.',
  ),
  write(
    'og-2.1-explain',
    { ...purpose, element: 'Banking' },
    'F11',
    'explain',
    2,
    'A bank’s cash machine (ATM) has a touchscreen and a keypad. Explain one reason why the HCI of a cash machine must be simple to use.',
    pd(
      'Used by a wide range of people / with no training / quickly',
      'So customers can withdraw money without errors / without asking for help',
    ),
    '[[It is used by all kinds of people with no training|Point]], [[so the screens must be clear enough for anyone to withdraw money without making mistakes|Developed]].',
    { section: 'B' },
  ),
  write(
    'og-2.1-embedded',
    { ...purpose, element: 'Embedded systems' },
    'F10',
    'describe',
    2,
    'A microwave oven is an embedded system. Describe the HCI that a user would use to set the cooking time.',
    [
      {
        id: 'p1',
        text: 'Buttons / a keypad or dial to enter the time',
        tag: 'point',
      },
      {
        id: 'p2',
        text: 'A small display shows the time chosen / counts down',
        tag: 'point',
      },
    ],
    'The user [[presses buttons on a keypad or turns a dial to enter the time|Point]], and [[a small display shows the time chosen and counts down|Point]].',
  ),
  write(
    'og-2.3-os',
    { ...software, element: 'Operating system' },
    'F11',
    'explain',
    2,
    'Explain why an app designer must know which operating system the app will run on.',
    pd(
      'Different operating systems have different interface conventions / controls',
      'So the app must be designed to match them / work correctly on that OS',
    ),
    '[[Each operating system has its own buttons, menus and gestures|Point]], [[so the app must follow them or users will find it confusing|Developed]].',
  ),
  two(
    'og-2.3-platforms',
    { ...software, element: 'Digital platform' },
    'Which two of the following are digital platforms listed in the specification?',
    ['Website', 'Keyboard', 'Mobile app', 'Monitor', 'Router'],
    [0, 2],
    'Digital platforms are database, mobile app, spreadsheet and website. The others are hardware.',
  ),
  one(
    'og-2.4-tick',
    interaction,
    'A chef has flour on their hands and wants the kitchen tablet to show the next step of a recipe. Which interaction method is most suitable?',
    ['Mouse', 'Keyboard', 'Voice', 'Touch'],
    2,
    'Voice control is hands-free, so the chef does not need to touch the screen.',
  ),
  write(
    'og-2.4-adv',
    interaction,
    'F12',
    'explain',
    4,
    'A museum is adding gesture control to an interactive display. Explain one advantage and one disadvantage of gesture control for visitors.',
    [
      ...pd(
        'Advantage: no need to touch the screen',
        'So it is more hygienic / the screen does not get dirty or damaged',
      ),
      ...pd(
        'Disadvantage: gestures may not be recognised / must be learnt',
        'So some visitors get frustrated and give up',
        2,
      ),
    ],
    'Advantage: [[visitors do not need to touch the display|Point]], [[so it stays clean and is more hygienic|Developed]]. Disadvantage: [[the system may not recognise every gesture|Point]], [[so some visitors may get frustrated and give up|Developed]].',
    { parts: ['Advantage', 'Disadvantage'], section: 'B' },
  ),
];

// ----------------------------------------------------------------- TA3
const info: Where = { sub: 'ta3-info', spec: '3.1' };
const valver: Where = { sub: 'ta3-use', spec: '3.2.2' };
const valid: Where = { sub: 'ta3-use', spec: '3.2.3' };
const verif: Where = { sub: 'ta3-use', spec: '3.2.4' };
const why: Where = { sub: 'ta3-testing', spec: '3.5.1' };
const types: Where = { sub: 'ta3-testing', spec: '3.5.3' };
const ta3: Item[] = [
  write(
    'og-3.1-diff',
    info,
    'F11',
    'explain',
    2,
    'Explain the difference between data and information.',
    [
      {
        id: 'p1',
        text: 'Data is raw facts and figures with no context / meaning',
        tag: 'point',
      },
      {
        id: 'p2',
        text: 'Information is data that has been processed / given context so it has meaning',
        tag: 'point',
      },
    ],
    '[[Data is raw facts and figures with no context|Point]], for example 23. [[Information is data that has been processed and given context, so it has meaning|Point]], for example “23 °C in the classroom”.',
    { tags: [] },
  ),
  sort(
    'og-3.1-sort',
    info,
    'Identify whether each is data or information.',
    ['Data', 'Information'],
    [
      ['14, 17, 21', 0, 'Numbers with no context.'],
      [
        'The highest temperature this week was 21 °C',
        1,
        'The numbers have been processed and given meaning.',
      ],
      ['TL-007', 0, 'A code with no context.'],
      [
        'Three drills are overdue for return',
        1,
        'Processed data that tells someone something.',
      ],
    ],
  ),
  one(
    'og-3.1-tick',
    info,
    'Which of these is information?',
    ['12/03', '£9.50', 'The film starts at 7 pm on 12 March', 'Adult'],
    2,
    'Only this option has context, so it has meaning.',
  ),
  write(
    'og-3.2.2-diff',
    valver,
    'F11',
    'explain',
    2,
    'Explain the difference between validation and verification.',
    [
      {
        id: 'p1',
        text: 'Validation checks data is sensible / follows rules (e.g. range)',
        tag: 'point',
      },
      {
        id: 'p2',
        text: 'Verification checks data has been entered accurately / matches the source (e.g. double entry)',
        tag: 'point',
      },
    ],
    '[[Validation checks that data is sensible and follows rules, such as a range check|Point]]. [[Verification checks that data has been entered accurately and matches the original, such as double entry|Point]].',
    { tags: ['validation-verification'] },
  ),
  one(
    'og-3.2.2-tick',
    valver,
    'An age of 41 is entered instead of 14. It is accepted by a range check of 0–120. Why?',
    [
      'Validation cannot check that data is correct, only that it is sensible',
      'Range checks only work with text',
      'The data was verified twice',
      'The field should have been Boolean',
    ],
    0,
    '41 is a sensible age, so it passes validation. Verification (e.g. double entry) would catch the typing error.',
  ),
  sort(
    'og-3.2.2-sort',
    valver,
    'Tick (✓) whether each check is validation or verification.',
    ['Validation', 'Verification'],
    [
      ['Range check', 0, 'Checks the data is within limits.'],
      ['Double entry', 1, 'Checks two entries match.'],
      ['Presence check', 0, 'Checks something has been entered.'],
      ['Proofreading', 1, 'Compares the data with the original.'],
    ],
    ['validation-verification'],
  ),
  link(
    'og-3.2.3-link',
    valid,
    'Draw a line to link each validation check to what it does. One description is not used.',
    ['Presence check', 'Length check', 'Format check', 'Lookup check'],
    [
      'Checks the field is not left blank',
      'Checks the number of characters',
      'Checks data matches a pattern, such as AB12 3CD',
      'Checks data matches a value in a list',
      'Checks the data was typed twice the same',
    ],
    [0, 1, 2, 3],
    'Typing data twice is double entry, which is verification.',
  ),
  short(
    'og-3.2.3-pass',
    { ...valid, context: 'cinema' },
    'A cinema’s booking form asks for a password that must be at least 8 characters long. Identify the validation check that should be used.',
    [['length check', 'length']],
    1,
    'A length check counts the characters.',
  ),
  write(
    'og-3.2.3-explain',
    { ...valid, context: 'gym' },
    'F11',
    'explain',
    2,
    'The gym’s app asks members for their postcode. Explain how a format check would help.',
    pd(
      'Checks the postcode matches the pattern of letters and numbers (e.g. LL9 9LL)',
      'So badly typed / impossible postcodes are rejected before they are stored',
    ),
    '[[A format check makes sure the postcode follows the pattern of letters and numbers|Point]], [[so impossible postcodes are rejected and the gym can contact members|Developed]].',
  ),
  short(
    'og-3.2.4-two',
    verif,
    'Identify two methods of verification.',
    [
      ['double entry', 'enter twice', 'typed twice'],
      [
        'visual check',
        'proofreading',
        'proof reading',
        'proofread',
        'screen check',
      ],
    ],
    2,
    'Double entry and a visual check (proofreading).',
  ),
  write(
    'og-3.2.4-describe',
    { ...verif, element: 'Proofreading' },
    'F10',
    'describe',
    2,
    'Describe how a visual check (proofreading) is used to verify data.',
    pd(
      'The data entered is compared with the original source document',
      'By a person reading it / on screen, and errors are corrected',
    ),
    '[[A person compares the data on screen with the original document|Point]] [[and corrects any differences|Developed]].',
  ),
  write(
    'og-3.5.1-why',
    why,
    'F11',
    'explain',
    2,
    'Explain why a new online booking system should be tested before it is launched.',
    pd(
      'To find and fix errors / bugs / check it works as intended',
      'So customers can book without problems / the business does not lose money or reputation',
    ),
    '[[Testing finds errors before customers use it|Point]], [[so bookings are not lost and the business does not lose money or its reputation|Developed]].',
  ),
  two(
    'og-3.5.1-tick',
    why,
    'Which two are reasons for testing a new system?',
    [
      'To check it meets the user requirements',
      'To make the files smaller',
      'To check the validation rules work',
      'To choose the colour scheme',
    ],
    [0, 2],
    'Testing checks the system works as intended, meets requirements and that validation rejects bad data.',
  ),
  short(
    'og-3.5.1-state',
    why,
    'State one consequence of not testing a system before it is released.',
    [
      ['errors', 'bugs', 'crashes', 'does not work', 'faults'],
      ['loss of money', 'lose money', 'costs more to fix'],
      ['bad reputation', 'reputation', 'lose customers', 'complaints'],
      ['data lost', 'data loss', 'wrong data stored', 'invalid data'],
    ],
    1,
    'For example errors are found by customers, which damages the reputation of the business.',
    { command: 'state' },
  ),
  write(
    'og-3.5.1-discuss',
    { ...why, context: 'tool-library' },
    'F19',
    'discuss',
    6,
    'The tool library wants to launch its new reservation app next week without testing, to save time. Discuss whether this is a good idea.',
    [],
    '[[Launching quickly would let residents start booking sooner|Point]], but [[untested validation could let residents book tools that are already out|Point]], [[so volunteers would face angry residents and wasted trips|Developed]]. [[Overall testing is worth the delay because fixing errors after launch costs more and damages trust|Judgement]].',
    { difficulty: 3, tags: ['extended-response'] },
  ),
  sort(
    'og-3.5.3-sort',
    types,
    'Identify whether each activity is technical testing or user testing.',
    ['Technical testing', 'User testing'],
    [
      [
        'A developer checks that every link on the site works',
        0,
        'Done by developers to check functionality.',
      ],
      [
        'Members try to book a class and say what confused them',
        1,
        'Real users give feedback on usability.',
      ],
      [
        'A test plan checks valid, invalid and extreme data',
        0,
        'Technical testing of validation.',
      ],
      [
        'A group of older residents rate how easy the text is to read',
        1,
        'Users judge accessibility and ease of use.',
      ],
    ],
  ),
  write(
    'og-3.5.3-explain',
    { ...types, element: 'User testing' },
    'F11',
    'explain',
    2,
    'Explain one benefit of user testing a new app before it is launched.',
    pd(
      'Real users find problems with usability / navigation the developers missed',
      'So the app can be changed to be easier to use before launch',
    ),
    '[[Real users find parts of the app that are confusing|Point]], [[so the designers can make it easier to use before it is launched|Developed]].',
  ),
  one(
    'og-3.5.3-tick',
    types,
    'Who normally carries out technical testing?',
    [
      'The developers or testers',
      'Members of the public',
      'The client’s customers',
      'The marketing team',
    ],
    0,
    'Technical testing is carried out by the developers or a test team using a test plan.',
  ),
];

// ----------------------------------------------------------------- TA4
const impacts: Where = { sub: 'ta4-impacts', spec: '4.2' };
const law: Where = { sub: 'ta4-law', spec: '4.4' };
const ta4: Item[] = [
  link(
    'og-4.2-link',
    impacts,
    'Draw a line to link each attack to its main impact. One impact is not used.',
    [
      'Ransomware encrypts files',
      'Spyware records passwords',
      'Someone changes exam marks in a database',
      'Malware deletes a database',
    ],
    [
      'Data destruction',
      'Denial of service to authorised users',
      'Data theft',
      'Data manipulation',
    ],
    [1, 2, 3, 0],
  ),
  two(
    'og-4.2-tick',
    impacts,
    'Which two are impacts on an organisation after customer data is stolen?',
    ['Fines', 'Faster network', 'Damaged reputation', 'More storage space'],
    [0, 2],
    'The organisation could be fined under the Data Protection Act and customers lose trust.',
  ),
  write(
    'og-4.2-explain',
    { ...impacts, context: 'brightsmile' },
    'F11',
    'explain',
    4,
    'Explain two impacts on Brightsmile if criminals stole its patients’ personal details.',
    [
      ...pd(
        'Identity theft for patients',
        'So patients could lose money / be refused credit',
      ),
      ...pd(
        'Fines / legal action under the Data Protection Act',
        'So Brightsmile loses money and patients’ trust',
        2,
      ),
    ],
    '[[Patients could suffer identity theft|Point]], [[so criminals could open accounts in their names|Developed]]. [[Brightsmile could be fined under the Data Protection Act|Point]], [[and patients may move to another practice because they no longer trust it|Developed]].',
  ),
  write(
    'og-4.2-describe',
    impacts,
    'F10',
    'describe',
    2,
    'Describe what is meant by data manipulation.',
    pd(
      'Data is changed / altered without permission',
      'So it is no longer accurate / is used to deceive',
    ),
    '[[Data is changed without permission|Point]] [[so it is no longer accurate, for example exam marks are altered|Developed]].',
  ),
  one(
    'og-4.4-tick',
    { ...law, element: 'Freedom of Information Act' },
    'A journalist asks a council how much it spent on taxis last year. Which law gives the right to ask?',
    [
      'Computer Misuse Act',
      'Data Protection Act',
      'Freedom of Information Act',
      'Copyright, Designs and Patents Act',
    ],
    2,
    'The Freedom of Information Act gives the right to request recorded information from public authorities.',
  ),
  write(
    'og-4.4-cdpa',
    {
      ...law,
      element: 'Copyright, Designs and Patents Act',
      context: 'festival',
    },
    'F11',
    'explain',
    2,
    'The festival wants to use a photographer’s pictures on its website. Explain how the Copyright, Designs and Patents Act affects this.',
    pd(
      'The photographer owns the copyright / permission is needed',
      'So the festival must ask / pay for a licence or could be taken to court',
    ),
    '[[The photographer owns the copyright to the pictures|Point]], [[so the festival must get permission or pay for a licence, or it could face legal action|Developed]].',
  ),
  short(
    'og-4.4-hsw',
    { ...law, element: 'Health and Safety at Work Act' },
    'Identify one thing an employer must do under the Health and Safety at Work Act for staff who use computers.',
    [
      ['adjustable chairs', 'chairs', 'suitable chair'],
      ['breaks', 'regular breaks'],
      ['eye tests', 'eye test'],
      ['anti glare screens', 'adjustable screens', 'screen'],
      ['safe cables', 'cables', 'tidy wires', 'trailing wires'],
      ['risk assessment', 'workstation assessment'],
      ['training'],
    ],
    1,
    'For example provide adjustable chairs, regular breaks or eye tests.',
  ),
];

// ----------------------------------------------------------------- TA5
const ctypes: Where = { sub: 'ta5-types', spec: '5.1' };
const sw: Where = { sub: 'ta5-software', spec: '5.2' };
const devices: Where = { sub: 'ta5-devices', spec: '5.3' };
const channels: Where = { sub: 'ta5-channels', spec: '5.4.1' };
const audience: Where = { sub: 'ta5-audience', spec: '5.5' };
const ta5: Item[] = [
  two(
    'og-5.1-tick',
    ctypes,
    'Which two are types of digital communication?',
    ['Infographic', 'Email', 'Podcast (audio)', 'Messaging'],
    [0, 2],
    'Email and messaging are distribution channels, not types of communication.',
  ),
  link(
    'og-5.1-link',
    ctypes,
    'Draw a line to link each purpose to the most suitable type of digital communication. One type is not used.',
    [
      'Show survey results at a glance',
      'Give a talk at a meeting',
      'Explain how to use a product step by step',
    ],
    ['Infographic', 'Presentation', 'Video', 'Newsletter'],
    [0, 1, 2],
  ),
  write(
    'og-5.1-explain',
    { ...ctypes, context: 'gym' },
    'F11',
    'explain',
    2,
    'The gym wants to show members how to use a new rowing machine safely. Explain why a video is suitable.',
    pd(
      'A video shows the movements / technique',
      'So members can copy them and use the machine safely / can replay it',
    ),
    '[[A video shows the correct rowing technique in action|Point]], [[so members can copy it and replay it until they are confident|Developed]].',
  ),
  short(
    'og-5.2-software',
    sw,
    'Identify the type of software used to edit a podcast.',
    [['audio editing', 'audio editor', 'sound editing', 'audacity']],
    1,
    'Audio editing software.',
  ),
  link(
    'og-5.2-link',
    sw,
    'Draw a line to link each digital communication to the software used to create it.',
    ['Newsletter', 'Promotional video', 'Website'],
    [
      'Desktop publishing (DTP)',
      'Video editing software',
      'Web authoring software',
    ],
    [0, 1, 2],
  ),
  write(
    'og-5.2-dtp',
    { ...sw, element: 'DTP' },
    'F11',
    'explain',
    2,
    'Explain why desktop publishing software is suitable for creating a leaflet.',
    pd(
      'Frames / templates let text and images be positioned precisely',
      'So the leaflet looks professional / follows the house style',
    ),
    '[[DTP uses frames to place text and images exactly where they are wanted|Point]], [[so the leaflet looks professional and follows the house style|Developed]].',
  ),
  one(
    'og-5.3-tick',
    devices,
    'Which device is most suitable for recording a short video at an event and posting it straight to social media?',
    ['Desktop computer', 'Smartphone', 'Games console', 'Smart speaker'],
    1,
    'A smartphone has a camera, is portable and connects to the internet.',
  ),
  write(
    'og-5.3-explain',
    devices,
    'F12',
    'explain',
    4,
    'A youth club is choosing between a laptop and a tablet to create and view its newsletter. Explain one advantage and one disadvantage of using a tablet.',
    [
      ...pd(
        'Advantage: portable / touchscreen / long battery',
        'So staff can work on it anywhere / show it to members easily',
      ),
      ...pd(
        'Disadvantage: small screen / no physical keyboard / less processing power',
        'So typing and laying out the newsletter is slower',
        2,
      ),
    ],
    'Advantage: [[a tablet is light and portable|Point]], [[so staff can show the newsletter to members anywhere|Developed]]. Disadvantage: [[it has a small screen and no physical keyboard|Point]], [[so laying out the newsletter takes longer|Developed]].',
    { parts: ['Advantage', 'Disadvantage'], section: 'B' },
  ),
  short(
    'og-5.3-two',
    devices,
    'Identify two devices that could be used to view a website.',
    [
      ['smartphone', 'phone', 'mobile'],
      ['tablet', 'ipad'],
      ['laptop'],
      ['desktop', 'pc', 'computer'],
      ['smart tv', 'tv'],
    ],
    2,
    'For example a smartphone and a laptop.',
  ),
  link(
    'og-5.4.1-link',
    channels,
    'Draw a line to link each task to the most suitable distribution channel. One channel is not used.',
    [
      'Hold a live voice call with a supplier abroad',
      'Share a large video file with the team',
      'Send a reminder to members’ phones',
    ],
    ['VoIP', 'Cloud', 'Messaging', 'Printed letter'],
    [0, 1, 2],
  ),
  write(
    'og-5.4.1-explain',
    { ...channels, element: 'Cloud', context: 'festival' },
    'F11',
    'explain',
    2,
    'Explain why the festival might use cloud storage to share its posters with volunteers.',
    pd(
      'Volunteers can access the files anywhere with an internet connection',
      'So everyone always has the latest version / files are too large for email',
    ),
    '[[Volunteers can open the posters from anywhere with an internet connection|Point]], [[so everyone has the latest version without large email attachments|Developed]].',
  ),
  one(
    'og-5.5-tick',
    audience,
    'Which of these is an audience demographic?',
    ['Age', 'Font size', 'File type', 'Bandwidth'],
    0,
    'Demographics describe the audience, such as age, location, gender or income.',
  ),
  short(
    'og-5.5-three',
    audience,
    'Identify three audience demographics a designer should consider.',
    [
      ['age'],
      ['gender'],
      ['location', 'where they live'],
      ['ethnicity', 'culture', 'language'],
      ['income', 'socio economic', 'socio-economic', 'social class'],
      ['disability', 'accessibility needs', 'accessibility'],
      ['interests'],
    ],
    3,
    'For example age, location and accessibility needs.',
  ),
  write(
    'og-5.5-explain',
    { ...audience, element: 'Accessibility', context: 'starlight-cinema' },
    'F11',
    'explain',
    4,
    'Explain two ways the Starlight Cinema kiosk could meet the needs of its audience.',
    [
      ...pd(
        'Large text / high-contrast colours / audio option',
        'For customers with a visual impairment',
      ),
      ...pd('Screen at a reachable height / tilt', 'For wheelchair users', 2),
    ],
    '[[The kiosk could offer large, high-contrast text and spoken instructions|Point]], [[so customers with a visual impairment can buy tickets|Developed]]. [[The screen could be mounted lower|Point]], [[so wheelchair users can reach every button|Developed]].',
  ),
  write(
    'og-5.5-discuss',
    { ...audience, context: 'festival' },
    'F19',
    'discuss',
    6,
    'The festival’s audience is aged 16–70. Discuss how the festival should choose the digital communications and channels it uses to reach this audience.',
    [],
    '[[Younger visitors are likely to see social media posts and short videos|Point]], [[so the festival could post line-up videos on social media|Developed]]. [[Older visitors may prefer email newsletters or the website|Point]], [[so these should carry the full timetable|Developed]]. [[Using several channels reaches the whole age range, although it costs more staff time|Judgement]].',
    { difficulty: 3, tags: ['extended-response'] },
  ),
];

// ----------------------------------------------------------------- TA6
const areas: Where = { sub: 'ta6-areas', spec: '6.2' };
const ta6: Item[] = [
  link(
    'og-6.2-link',
    areas,
    'Draw a line to link each IoE example to its application area. One area is not used.',
    [
      'Sensors water crops only when the soil is dry',
      'Traffic lights change based on the number of cars',
      'A fridge orders milk when it runs low',
    ],
    ['Agriculture', 'Transport', 'Smart home', 'Banking'],
    [0, 1, 2],
  ),
  two(
    'og-6.2-tick',
    { ...areas, element: 'Healthcare' },
    'Which two are uses of the IoE in healthcare?',
    [
      'A wearable sensor alerts a nurse when a patient falls',
      'A smart speaker plays music',
      'A pill dispenser reminds a patient to take medicine',
      'A barcode scanner at a supermarket',
    ],
    [0, 2],
    'Both connect patients, devices, data and processes to improve care.',
  ),
  write(
    'og-6.2-explain',
    { ...areas, element: 'Transport' },
    'F12',
    'explain',
    4,
    'A city connects its buses to the IoE so passengers can see live arrival times. Explain one advantage and one disadvantage of this for the city.',
    [
      ...pd(
        'Advantage: passengers see accurate arrival times',
        'So more people use buses / less waiting',
      ),
      ...pd(
        'Disadvantage: cost / reliance on connectivity / security risk',
        'So the system fails or data is exposed if attacked or offline',
        2,
      ),
    ],
    'Advantage: [[passengers can see exactly when the next bus arrives|Point]], [[so they wait less and more people choose the bus|Developed]]. Disadvantage: [[it is expensive to install sensors on every bus|Point]], [[and if the network goes down the times are wrong|Developed]].',
    { parts: ['Advantage', 'Disadvantage'], section: 'B' },
  ),
];

// ----------------------------------------------------------------- top-ups
const topUps: Item[] = [
  short(
    'og-2.1-retail',
    { ...purpose, element: 'Retail' },
    'Identify one device in a supermarket that customers interact with through an HCI.',
    [
      ['self service checkout', 'self-checkout', 'self checkout', 'till'],
      ['card reader', 'chip and pin', 'contactless reader', 'card machine'],
      ['price checker', 'barcode scanner', 'scanner'],
      ['kiosk', 'touchscreen kiosk', 'information point'],
    ],
    1,
    'For example a self-service checkout.',
  ),
  short(
    'og-3.1-example',
    info,
    'The number 38.5 is stored in a hospital system. Give an example of how it could become information.',
    [
      [
        'temperature',
        'body temperature',
        '38 5 c',
        'celsius',
        'degrees',
        'patients temperature',
        'fever',
      ],
    ],
    1,
    'Adding context makes it information, for example “Patient’s temperature is 38.5 °C”.',
    { command: 'state' },
  ),
  two(
    'og-3.1-tick2',
    info,
    'Which two statements about information are true?',
    [
      'Information is data that has been given context',
      'Information has no meaning',
      'Information is produced by processing data',
      'Information is always a number',
    ],
    [0, 2],
    'Information is processed data with context and meaning.',
  ),
  write(
    'og-3.2.2-both',
    { ...valver, context: 'studentwell' },
    'F11',
    'explain',
    4,
    'StudentWell asks students for their email address. Explain why StudentWell should use both validation and verification on this field.',
    [
      ...pd(
        'Validation (format check) makes sure the address has an @ and a full stop',
        'So impossible addresses are rejected',
      ),
      ...pd(
        'Verification (double entry) makes sure the address was typed correctly',
        'So messages reach the right student',
        2,
      ),
    ],
    '[[A format check makes sure the address contains an @ and a full stop|Point]], [[so impossible addresses are rejected|Developed]]. [[Double entry checks the address was typed correctly|Point]], [[so emails reach the right student and are not sent to a stranger|Developed]].',
    { tags: ['validation-verification'] },
  ),
  short(
    'og-3.2.2-state',
    valver,
    'State the purpose of verification.',
    [
      [
        'entered accurately',
        'entered correctly',
        'typed correctly',
        'matches the original',
        'matches the source',
        'no typing errors',
        'accurate copy',
      ],
    ],
    1,
    'To check that data has been entered accurately and matches the original source.',
    { command: 'state' },
  ),
  one(
    'og-3.2.4-tick',
    verif,
    'A new user must type their password twice when creating an account. Which verification method is this?',
    ['Double entry', 'Range check', 'Visual check', 'Lookup check'],
    0,
    'Typing the same data twice and comparing the two entries is double entry.',
  ),
  write(
    'og-3.5.1-cost',
    why,
    'F11',
    'explain',
    2,
    'Explain why it is cheaper to find errors during testing than after a system is launched.',
    pd(
      'Fewer parts / users are affected and the system is not yet live',
      'So fixing it does not need updates sent to users / no lost sales or compensation',
    ),
    '[[Before launch no customers are affected|Point]], [[so the error can be fixed without lost sales, refunds or updates to every user|Developed]].',
  ),
  sort(
    'og-3.5.1-sort',
    why,
    'Tick (✓) whether each is a reason to test a system or not.',
    ['Reason to test', 'Not a reason'],
    [
      [
        'Check the system meets the client’s requirements',
        0,
        'Testing checks requirements are met.',
      ],
      ['Find errors before users do', 0, 'A key purpose of testing.'],
      ['Make the system load more adverts', 1, 'Not a purpose of testing.'],
      ['Check invalid data is rejected', 0, 'Testing checks validation works.'],
    ],
  ),
  two(
    'og-3.5.3-tick2',
    types,
    'Which two statements describe user testing?',
    [
      'It is carried out by the people who will use the product',
      'It checks the program code line by line',
      'It gathers feedback on how easy the product is to use',
      'It is only carried out after the product has been sold',
    ],
    [0, 2],
    'User testing uses real users and gathers feedback on usability.',
  ),
  short(
    'og-5.1-two',
    ctypes,
    'Identify two types of digital communication a school could use to tell parents about a sports day.',
    [
      ['newsletter'],
      ['leaflet', 'flyer'],
      ['website', 'web page'],
      ['social media', 'social media post'],
      ['video'],
      ['infographic'],
      ['presentation'],
      ['podcast', 'audio'],
    ],
    2,
    'For example a newsletter and a social media post. Email is a distribution channel.',
    { reject: ['email', 'text', 'messaging'] },
  ),
  write(
    'og-5.1-compare',
    ctypes,
    'F12',
    'explain',
    4,
    'A charity wants to explain its yearly results. Explain one advantage and one disadvantage of using an infographic instead of a written report.',
    [
      ...pd(
        'Advantage: shows key figures visually / quick to understand',
        'So readers grasp the results at a glance',
      ),
      ...pd(
        'Disadvantage: limited detail',
        'So readers who want the full picture need another document',
        2,
      ),
    ],
    'Advantage: [[an infographic shows the key results as charts and icons|Point]], [[so readers understand them at a glance|Developed]]. Disadvantage: [[it has little room for detail|Point]], [[so supporters who want the full figures need the report as well|Developed]].',
    { parts: ['Advantage', 'Disadvantage'], section: 'B' },
  ),
  one(
    'og-5.2-tick',
    sw,
    'Which software is most suitable for creating slides for a talk?',
    [
      'Spreadsheet',
      'Presentation software',
      'Database',
      'Audio editing software',
    ],
    1,
    'Presentation software creates slides.',
  ),
  link(
    'og-5.3-link',
    devices,
    'Draw a line to link each task to the most suitable device. One device is not used.',
    [
      'Edit a long video with several tracks',
      'Watch a film with the family in the lounge',
      'Read the news on the bus',
    ],
    ['Desktop computer', 'Smart TV', 'Smartphone', 'Smart speaker'],
    [0, 1, 2],
  ),
  sort(
    'og-5.3-sort',
    devices,
    'Tick (✓) whether each device is mainly used to create or to view digital communications.',
    ['Create', 'View'],
    [
      ['Digital camera', 0, 'Captures photos and video.'],
      ['Smart TV', 1, 'Displays content.'],
      ['Graphics tablet', 0, 'Used to draw designs.'],
      ['E-reader', 1, 'Displays text to read.'],
    ],
  ),
  link(
    'og-5.5-link',
    audience,
    'Draw a line to link each audience to the most suitable design choice.',
    [
      'Young children',
      'People with a visual impairment',
      'Visitors who speak different languages',
    ],
    [
      'Bright images and simple words',
      'Large text and a read-aloud option',
      'A choice of languages',
    ],
    [0, 1, 2],
  ),
];

export const originalItems: Item[] = [
  ...ta2,
  ...ta3,
  ...ta4,
  ...ta5,
  ...ta6,
  ...topUps,
];
