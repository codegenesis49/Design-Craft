// ExamPrep flashcards for R050. Original wording, linked to the same
// hierarchy as the question bank (qualification > topic area > sub-topic >
// spec point), so no curriculum table is duplicated. Each card has a version
// number: when a card's wording changes, bump `v` and saved progress for the
// old version is treated as a new card.
//
// Flashcards never contain marking keys for exam questions. Typed answers
// are checked only on short recall cards (terms, names, symbols) with the
// same accepted-answer rules as short questions; explanation cards are
// flip-and-rate only.
import { hciCards } from './hci';
import type { FigureName } from '../types';

export type CardKind =
  | 'definition'
  | 'reverse'
  | 'scenario'
  | 'compare'
  | 'visual'
  | 'advdis'
  | 'vocab'
  | 'misconception'
  | 'command';

export const CARD_KIND_LABEL: Record<CardKind, string> = {
  definition: 'Definition',
  reverse: 'Name the term',
  scenario: 'Scenario',
  compare: 'Compare',
  visual: 'Recognise it',
  advdis: 'Advantages and disadvantages',
  vocab: 'Technical vocabulary',
  misconception: 'Misconception',
  command: 'Command words',
};

export type CardVisual =
  | 'flow-terminator'
  | 'flow-process'
  | 'flow-decision'
  | 'flow-io'
  | 'flow-arrow'
  | 'wire-image'
  | 'wire-button'
  | 'wire-nav'
  | 'wire-text'
  | 'mind-central'
  | 'mind-sub'
  | FigureName;

export type Flashcard = {
  id: string;
  v: number;
  qualification: 'j836-r050' | 'j277';
  topic: string; // TopicArea id
  subtopic: string;
  spec: string;
  kind: CardKind;
  front: string;
  back: string;
  /** Accepted typed answers (short recall cards only). */
  answers?: string[];
  visual?: CardVisual;
  /** Shown after the answer: why, or a memory hook. */
  note?: string;
};

type Where = [sub: string, spec: string];
const topicOf = (sub: string) => 'r050-' + sub.split('-')[0];
const card = (
  id: string,
  [sub, spec]: Where,
  kind: CardKind,
  front: string,
  back: string,
  extra: Partial<Flashcard> = {},
): Flashcard => ({
  id,
  v: 1,
  qualification: 'j836-r050',
  topic: topicOf(sub),
  subtopic: sub,
  spec,
  kind,
  front,
  back,
  ...extra,
});

/** A term gives two cards: term → definition, and definition → term (typed). */
const term = (
  id: string,
  w: Where,
  name: string,
  definition: string,
  synonyms: string[] = [],
  note?: string,
): Flashcard[] => [
  card(id, w, 'definition', `What is meant by “${name}”?`, definition, {
    note,
  }),
  card(id + '-r', w, 'reverse', definition, name, {
    answers: [name, ...synonyms],
    note,
  }),
];

// Where each card lives in the hierarchy.
const MIND: Where = ['ta1-mind', '1.1'];
const FLOW: Where = ['ta1-flow', '1.1'];
const VIS: Where = ['ta1-vis', '1.1'];
const WIRE: Where = ['ta1-wire', '1.1'];
const PURPOSE: Where = ['ta2-purpose', '2.1'];
const HARD: Where = ['ta2-hardware', '2.2'];
const SOFT: Where = ['ta2-software', '2.3'];
const INTER: Where = ['ta2-interaction', '2.4'];
const INFO: Where = ['ta3-info', '3.1'];
const TYPES: Where = ['ta3-use', '3.2.1'];
const VV: Where = ['ta3-use', '3.2.2'];
const VALID: Where = ['ta3-use', '3.2.3'];
const VERIFY: Where = ['ta3-use', '3.2.4'];
const COLLECT: Where = ['ta3-collect', '3.3'];
const STORE: Where = ['ta3-storage', '3.4'];
const TEST1: Where = ['ta3-testing', '3.5.1'];
const TEST2: Where = ['ta3-testing', '3.5.2'];
const TEST3: Where = ['ta3-testing', '3.5.3'];
const THREAT: Where = ['ta4-threats', '4.1'];
const IMPACT: Where = ['ta4-impacts', '4.2'];
const PREVENT: Where = ['ta4-prevent', '4.3'];
const LAW: Where = ['ta4-law', '4.4'];
const COMMS: Where = ['ta5-types', '5.1'];
const CSOFT: Where = ['ta5-software', '5.2'];
const DEVICES: Where = ['ta5-devices', '5.3'];
const CHANNEL: Where = ['ta5-channels', '5.4.1'];
const CONNECT: Where = ['ta5-channels', '5.4.2'];
const AUDIENCE: Where = ['ta5-audience', '5.5'];
const IOE: Where = ['ta6-use', '6.1'];
const IOEAREA: Where = ['ta6-areas', '6.2'];

export const flashcards: Flashcard[] = [
  // ------------------------------------------------------------- TA1
  ...term(
    'fc-mindmap',
    MIND,
    'mind map',
    'A diagram that organises ideas into branches around one central idea.',
    ['mindmap', 'spider diagram'],
  ),
  ...term(
    'fc-central',
    MIND,
    'central idea',
    'The node in the middle of a mind map that every main node links back to.',
    ['central node', 'central topic'],
  ),
  ...term(
    'fc-main-node',
    MIND,
    'main node',
    'A node that links directly to the central idea and represents a main category of ideas.',
    ['main branch', 'main idea'],
  ),
  ...term(
    'fc-subnode',
    MIND,
    'sub-node',
    'A node that adds detail to a main node in a mind map.',
    ['sub node', 'subnode', 'sub-branch'],
  ),
  card(
    'fc-mm-types',
    MIND,
    'vocab',
    'Name the three types of mind map.',
    'Library, tunnel timeline and presentation.',
    {
      note: 'Library: organises information. Tunnel timeline: steps in order. Presentation: to share ideas with others.',
    },
  ),
  card(
    'fc-mm-tunnel',
    MIND,
    'scenario',
    'A teacher wants to show the stages of a project in order as a mind map. Which type of mind map?',
    'A tunnel timeline mind map.',
    { answers: ['tunnel timeline', 'tunnel timeline mind map'] },
  ),
  ...term(
    'fc-flowchart',
    FLOW,
    'flowchart',
    'A diagram that shows the steps and decisions of a process in order, using standard symbols.',
    ['flow chart'],
  ),
  ...term(
    'fc-vis',
    VIS,
    'visualisation diagram',
    'A rough sketch of what a final product will look like, with images, colours and annotations.',
    ['visualisation', 'visualization diagram'],
  ),
  ...term(
    'fc-wireframe',
    WIRE,
    'wireframe',
    'A simple layout plan of a screen or page showing where elements go, without final colours or images.',
    ['wire frame'],
  ),
  card(
    'fc-tool-choose-1',
    FLOW,
    'scenario',
    'A designer must show the decisions a customer makes when booking a ticket. Which design tool?',
    'A flowchart.',
    { answers: ['flowchart'] },
  ),
  card(
    'fc-tool-choose-2',
    WIRE,
    'scenario',
    'A designer must plan where the buttons and text go on an app screen. Which design tool?',
    'A wireframe.',
    { answers: ['wireframe'] },
  ),
  card(
    'fc-tool-choose-3',
    VIS,
    'scenario',
    'A designer must show a client the look of a poster, with colours and fonts. Which design tool?',
    'A visualisation diagram.',
    { answers: ['visualisation diagram', 'visualisation'] },
  ),
  card(
    'fc-tool-choose-4',
    MIND,
    'scenario',
    'A team must collect all their ideas for a new website’s content. Which design tool?',
    'A mind map.',
    { answers: ['mind map'] },
  ),
  card(
    'fc-sym-term',
    FLOW,
    'visual',
    'Name this flowchart symbol.',
    'Terminator: shows the start or end of a process.',
    {
      visual: 'flow-terminator',
      answers: ['terminator', 'start/end', 'start', 'end', 'terminal'],
    },
  ),
  card(
    'fc-sym-process',
    FLOW,
    'visual',
    'Name this flowchart symbol.',
    'Process: an action or step.',
    { visual: 'flow-process', answers: ['process'] },
  ),
  card(
    'fc-sym-decision',
    FLOW,
    'visual',
    'Name this flowchart symbol.',
    'Decision: a question with Yes / No branches.',
    { visual: 'flow-decision', answers: ['decision'] },
  ),
  card(
    'fc-sym-io',
    FLOW,
    'visual',
    'Name this flowchart symbol.',
    'Input / output: data going in or out, e.g. “enter code”.',
    {
      visual: 'flow-io',
      answers: ['input/output', 'input output', 'input', 'output', 'data'],
    },
  ),
  card(
    'fc-sym-arrow',
    FLOW,
    'visual',
    'What does this show on a flowchart?',
    'A flow line (arrow): the direction and order of the steps.',
    {
      visual: 'flow-arrow',
      answers: ['flow line', 'arrow', 'connector', 'flowline'],
    },
  ),
  card(
    'fc-wire-image',
    WIRE,
    'visual',
    'On a wireframe, what does this box with a cross mean?',
    'An image placeholder.',
    {
      visual: 'wire-image',
      answers: ['image placeholder', 'image', 'picture', 'image box'],
    },
  ),
  card(
    'fc-wire-nav',
    WIRE,
    'visual',
    'Name this wireframe element across the top of a screen.',
    'A navigation bar.',
    {
      visual: 'wire-nav',
      answers: ['navigation bar', 'nav bar', 'menu bar', 'navigation'],
    },
  ),
  card(
    'fc-wire-text',
    WIRE,
    'visual',
    'What do these lines show on a wireframe?',
    'Where text will go (a text placeholder).',
    { visual: 'wire-text', answers: ['text', 'text placeholder', 'text area'] },
  ),
  card(
    'fc-mind-vis',
    MIND,
    'visual',
    'Which part of a mind map is highlighted?',
    'The central idea.',
    { visual: 'mind-central', answers: ['central idea', 'central node'] },
  ),
  card(
    'fc-mind-sub',
    MIND,
    'visual',
    'Which level of a mind map is highlighted?',
    'A sub-node.',
    { visual: 'mind-sub', answers: ['sub node', 'subnode', 'sub-node'] },
  ),
  card(
    'fc-ad-flow',
    FLOW,
    'advdis',
    'Give one advantage and one disadvantage of a flowchart.',
    'Advantage: shows every step and decision in order, so errors in logic are easy to spot. Disadvantage: becomes large and hard to follow for complex processes.',
  ),
  card(
    'fc-ad-wire',
    WIRE,
    'advdis',
    'Give one advantage and one disadvantage of a wireframe.',
    'Advantage: quick to change the layout before anything is built. Disadvantage: shows no colours or final images, so the client cannot see the final look.',
  ),
  card(
    'fc-ad-mind',
    MIND,
    'advdis',
    'Give one advantage and one disadvantage of a mind map.',
    'Advantage: shows how ideas relate to the central idea. Disadvantage: a large mind map can become cluttered and difficult to follow.',
  ),
  card(
    'fc-cmp-vis-wire',
    WIRE,
    'compare',
    'Wireframe or visualisation diagram: what is the difference?',
    'A wireframe plans the layout of a screen with placeholders. A visualisation diagram shows the look, with colours, images and annotations.',
  ),
  card(
    'fc-mis-mind', MIND, 'scenario',
    "A sports day website mind map has Events and Timetable linked directly to the central idea. Where should Relay and Long jump go, and why?",
    "Draw two separate sub-nodes branching from Events. Relay and Long jump are examples of events, so both belong one level below that main node.",
    {"v": 3},
  ),

  // ------------------------------------------------------------- TA2
  ...term(
    'fc-hci',
    PURPOSE,
    'human–computer interface (HCI)',
    'The way a person and a computer system communicate, such as screens, buttons and voice.',
    ['hci', 'human computer interface', 'user interface'],
  ),
  card(
    'fc-areas',
    PURPOSE,
    'vocab',
    'Name the six HCI application areas in the specification.',
    'Banking, embedded systems, entertainment, fitness, home appliances and retail.',
  ),
  card(
    'fc-embedded',
    PURPOSE,
    'scenario',
    'A microwave oven has a small keypad and display that only control cooking. Which application area?',
    'Embedded systems (also home appliances).',
    { answers: ['embedded system', 'embedded systems', 'home appliances'] },
  ),
  card(
    'fc-hard',
    HARD,
    'vocab',
    'Name two hardware considerations for an HCI.',
    'Display type and size, and the device’s resources (memory and processing power).',
  ),
  card(
    'fc-hard-small',
    HARD,
    'scenario',
    'A smartwatch has a tiny screen. What does this mean for its interface design?',
    'Fewer, larger buttons and short text; use voice or gestures for more complex input.',
  ),
  card(
    'fc-os',
    SOFT,
    'vocab',
    'Why must an app designer know the target operating system?',
    'Apps are built differently for each OS, and must follow its design rules and features.',
  ),
  card(
    'fc-platforms',
    SOFT,
    'vocab',
    'Name the four digital platforms in the specification.',
    'Database, mobile app, spreadsheet and website.',
  ),
  ...term(
    'fc-gesture',
    INTER,
    'gesture interaction',
    'Controlling a device with hand or body movements, such as a wave or swipe in the air.',
    ['gesture', 'gestures'],
  ),
  ...term(
    'fc-voice',
    INTER,
    'voice interaction',
    'Controlling a device by speaking commands.',
    ['voice', 'speech', 'voice control'],
  ),
  card(
    'fc-inter-chef',
    INTER,
    'scenario',
    'A chef with messy hands wants to scroll a recipe on a tablet without touching it. Which interaction method?',
    'Gesture (or voice).',
    { answers: ['gesture', 'voice'] },
  ),
  card(
    'fc-ad-touch',
    INTER,
    'advdis',
    'Give one advantage and one disadvantage of a touchscreen.',
    'Advantage: direct and easy to learn. Disadvantage: small targets are hard to press, and screens get dirty or are hard to use with gloves.',
  ),
  card(
    'fc-ad-voice',
    INTER,
    'advdis',
    'Give one advantage and one disadvantage of voice interaction.',
    'Advantage: hands-free and helps people with limited sight or movement. Disadvantage: background noise and accents cause errors, and others can hear you.',
  ),

  // ------------------------------------------------------------- TA3
  ...term(
    'fc-data',
    INFO,
    'data',
    'Raw facts and figures with no context or meaning.',
    ['raw data'],
  ),
  ...term(
    'fc-info',
    INFO,
    'information',
    'Data that has been processed and given context, so it has meaning.',
    [],
  ),
  card(
    'fc-cmp-data-info',
    INFO,
    'compare',
    'Data or information: “38.5” and “The patient’s temperature is 38.5 °C, which is a fever”?',
    '“38.5” is data. The sentence is information: it has context and meaning.',
  ),
  card(
    'fc-mis-info',
    INFO,
    'misconception',
    '“Information is just a larger amount of data.” True or false?',
    'False. Information is data that has been processed and given context. Quantity does not matter.',
  ),
  ...term(
    'fc-boolean',
    TYPES,
    'Boolean',
    'A data type with only two possible values, such as True/False or Yes/No.',
    ['boolean data type'],
  ),
  ...term(
    'fc-integer',
    TYPES,
    'integer',
    'A data type for whole numbers, with no decimal part.',
    ['int', 'whole number'],
  ),
  ...term(
    'fc-real',
    TYPES,
    'real',
    'A data type used to represent numbers that may have a fractional part, such as 3.14.',
    ['real number', 'float', 'floating point', 'decimal'],
  ),
  card(
    'fc-phone',
    TYPES,
    'scenario',
    'Which data type should store a phone number such as 07700 900123?',
    'Text / alphanumeric: it starts with 0, has spaces and is never used in calculations.',
    { answers: ['text', 'alphanumeric', 'string', 'text/alphanumeric'] },
  ),
  card(
    'fc-price',
    TYPES,
    'scenario',
    'Which data type should store the price £4.99?',
    'Currency.',
    { answers: ['currency'] },
  ),
  card(
    'fc-mis-phone',
    TYPES,
    'misconception',
    '“A phone number is a number, so it should be stored as an integer.” True or false?',
    'False. Integers lose the leading 0 and cannot hold spaces. Store it as text.',
  ),
  ...term(
    'fc-validation',
    VV,
    'validation',
    'An automatic check to ensure that entered data meets predefined rules. It does not guarantee that the data is correct.',
    [],
  ),
  ...term(
    'fc-verification',
    VV,
    'verification',
    'Checking that entered data matches the original source or intended input.',
    [],
  ),
  card(
    'fc-mis-valid',
    VV,
    'misconception',
    '“Validation makes sure data is correct.” True or false?',
    'False. Validation only checks data is sensible. An age of 41 typed instead of 14 passes a 11–99 range check.',
  ),
  card(
    'fc-cmp-vv',
    VV,
    'compare',
    'Validation or verification: what is the difference?',
    'Validation checks data follows rules (e.g. in range). Verification checks it was entered as intended (e.g. double entry).',
  ),
  ...term(
    'fc-range',
    VALID,
    'range check',
    'A validation check that data is between a lowest and highest value.',
    ['range'],
  ),
  ...term(
    'fc-presence',
    VALID,
    'presence check',
    'A validation check that a field has not been left blank.',
    ['presence'],
  ),
  ...term(
    'fc-length',
    VALID,
    'length check',
    'A validation check that data contains a specified number of characters or falls within an allowed minimum and maximum length.',
    ['length'],
  ),
  ...term(
    'fc-format',
    VALID,
    'format check',
    'A validation check that data follows a pattern, such as two letters then four numbers.',
    ['format', 'picture check'],
  ),
  ...term(
    'fc-type',
    VALID,
    'type check',
    'A validation check that data is the right data type, such as a whole number.',
    ['type', 'data type check'],
  ),
  ...term(
    'fc-lookup',
    VALID,
    'lookup check',
    'A validation check that data matches a value in a list, often a drop-down list.',
    ['lookup', 'list check', 'lookup table'],
  ),
  ...term(
    'fc-double',
    VERIFY,
    'double entry',
    'A verification method where data is typed twice and the two entries are compared.',
    ['double entry verification', 'double-keying'],
  ),
  ...term(
    'fc-proof',
    VERIFY,
    'proofreading',
    'A verification method where a person reads the entered data and compares it with the original.',
    ['visual check', 'proof reading', 'proofread'],
  ),
  card(
    'fc-pass-twice',
    VERIFY,
    'scenario',
    'A website asks you to type your new password twice. What is this?',
    'Double entry verification.',
    { answers: ['double entry', 'double entry verification', 'verification'] },
  ),
  ...term(
    'fc-primary',
    COLLECT,
    'primary data',
    'Data collected first-hand for a specific purpose, e.g. by questionnaire or interview.',
    ['primary', 'primary research'],
  ),
  ...term(
    'fc-secondary',
    COLLECT,
    'secondary data',
    'Data that someone else collected and that is reused, e.g. published statistics.',
    ['secondary', 'secondary research'],
  ),
  card(
    'fc-collect-methods',
    COLLECT,
    'vocab',
    'Name four primary data collection methods.',
    'Questionnaire, interview, observation and focus group.',
  ),
  card(
    'fc-ad-quest',
    COLLECT,
    'advdis',
    'Give one advantage and one disadvantage of an online questionnaire.',
    'Advantage: reaches many people quickly and results are easy to analyse. Disadvantage: people may not answer or cannot explain their answers in detail.',
  ),
  ...term(
    'fc-cloud',
    STORE,
    'cloud storage',
    'A form of logical storage where files are stored on remote servers and accessed over the internet.',
    ['cloud', 'online storage'],
  ),
  ...term(
    'fc-nas',
    STORE,
    'network attached storage (NAS)',
    'A physical storage device connected to a network so several users can share files.',
    ['nas', 'network attached storage'],
  ),
  card(
    'fc-store-cat',
    STORE,
    'vocab',
    'What are the three storage categories in R050?',
    'Physical internal (e.g. built-in SSD), physical external (e.g. USB drive, NAS) and logical (cloud).',
  ),
  card(
    'fc-store-usb',
    STORE,
    'scenario',
    'Is a USB flash drive physical internal, physical external or logical storage?',
    'Physical external.',
    { answers: ['physical external', 'external'] },
  ),
  card(
    'fc-ad-cloud',
    STORE,
    'advdis',
    'Give one advantage and one disadvantage of cloud storage.',
    'Advantage: files can be accessed from different locations with an internet connection. Disadvantage: access can be affected by internet outages, and files are stored on a provider’s systems.',
  ),
  card(
    'fc-test-cost',
    TEST1,
    'scenario',
    'A booking system goes live without testing and double-books rooms. Give one consequence.',
    'Unhappy customers and lost bookings or money; the errors cost more to fix after release than before.',
  ),
  card(
    'fc-mis-test',
    TEST1,
    'misconception',
    '“If the code runs without crashing, it does not need testing.” True or false?',
    'False. Testing also checks the system gives the right results, meets the requirements and is easy to use.',
  ),
  card(
    'fc-test-why',
    TEST1,
    'vocab',
    'Give two reasons for testing a system before it is released.',
    'To find and fix errors, and to check it meets the requirements and works for users.',
  ),
  ...term(
    'fc-valid-data',
    TEST2,
    'valid test data',
    'Test data that meets the rules for an input and should be accepted.',
    ['valid', 'normal data', 'normal'],
  ),
  ...term(
    'fc-invalid-data',
    TEST2,
    'invalid test data',
    'Test data that should be rejected, such as a value outside the range or the wrong type.',
    ['invalid', 'erroneous data', 'erroneous'],
  ),
  ...term(
    'fc-extreme-data',
    TEST2,
    'extreme test data',
    'Test data on the edge of the allowed range, which should be accepted.',
    ['extreme', 'boundary data', 'boundary'],
  ),
  card(
    'fc-test-1-6',
    TEST2,
    'scenario',
    'Tickets: 1 to 6 per family. What type of test data is 6?',
    'Extreme (boundary) data.',
    { answers: ['extreme', 'boundary'] },
  ),
  ...term(
    'fc-user-test',
    TEST3,
    'user testing',
    'Testing where real users try the system to check it is easy to use and meets their needs.',
    ['user acceptance testing', 'beta testing'],
  ),
  ...term(
    'fc-tech-test',
    TEST3,
    'technical testing',
    'Testing by developers to check the code and functions work without errors.',
    ['technical', 'developer testing'],
  ),

  // ------------------------------------------------------------- TA4
  ...term(
    'fc-white',
    THREAT,
    'white hat hacker',
    'A person who has authorisation to test a computer system for security weaknesses and reports them so they can be fixed.',
    ['white hat', 'ethical hacker'],
  ),
  ...term(
    'fc-grey',
    THREAT,
    'grey hat hacker',
    'A person who accesses a computer system without authorisation, usually out of curiosity, for fun or to demonstrate their skills, rather than to cause harm.',
    ['grey hat', 'gray hat'],
  ),
  ...term(
    'fc-black',
    THREAT,
    'black hat hacker',
    'A person who accesses a computer system without authorisation for malicious purposes or personal gain.',
    ['black hat'],
  ),
  card(
    'fc-cmp-hats',
    THREAT,
    'compare',
    'What separates white, grey and black hat hackers?',
    'White hat hackers have authorisation to test security. Grey hat hackers access systems without authorisation, typically out of curiosity or to demonstrate their skills. Black hat hackers access systems without authorisation for malicious purposes or personal gain.',
  ),
  card(
    'fc-mis-grey',
    THREAT,
    'misconception',
    '“A grey hat hacker is allowed in because they mean no harm.” True or false?',
    'False. A grey hat still has no permission, so the access is unauthorised.',
  ),
  ...term(
    'fc-dos',
    THREAT,
    'denial of service (DoS) attack',
    'An attack intended to make a service unavailable to authorised users, for example by overwhelming it with requests.',
    ['dos', 'denial of service', 'dos attack'],
  ),
  ...term(
    'fc-ddos',
    THREAT,
    'distributed denial of service (DDoS) attack',
    'An attack that uses multiple devices to overwhelm a service so authorised users cannot access it.',
    ['ddos', 'distributed denial of service', 'ddos attack'],
  ),
  card(
    'fc-dos-compare',
    THREAT,
    'compare',
    'What is the difference between a DoS attack and a DDoS attack?',
    'Both aim to make a service unavailable. A DDoS attack is distributed across multiple devices or sources; a non-distributed DoS attack originates from one source.',
  ),
  ...term(
    'fc-virus',
    THREAT,
    'virus',
    'Malware that attaches to a file and spreads when the infected file is run or shared.',
    [],
  ),
  ...term(
    'fc-worm',
    THREAT,
    'worm',
    'Malware that copies itself across a network without any user action.',
    [],
  ),
  ...term(
    'fc-trojan',
    THREAT,
    'trojan',
    'Malware disguised as useful software, which secretly does harm.',
    ['trojan horse'],
  ),
  ...term(
    'fc-ransom',
    THREAT,
    'ransomware',
    'Malware that blocks access to a system or data, often by encrypting files, and demands payment to restore access.',
    [],
  ),
  ...term(
    'fc-spyware',
    THREAT,
    'spyware',
    'Malware that secretly monitors a user’s activities or collects their information without their knowledge.',
    [],
  ),
  ...term(
    'fc-adware',
    THREAT,
    'adware',
    'Malware that shows unwanted adverts, often as pop-ups.',
    [],
  ),
  ...term(
    'fc-botnet',
    THREAT,
    'botnet',
    'A network of compromised devices controlled by an attacker, which may be used in a distributed denial of service (DDoS) attack.',
    ['bot net', 'zombie network'],
  ),
  card(
    'fc-cmp-virus-worm',
    THREAT,
    'compare',
    'Virus or worm: what is the difference?',
    'A virus needs a user to run or share an infected file. A worm spreads across a network by itself.',
  ),
  ...term(
    'fc-phishing',
    THREAT,
    'phishing',
    'Fake emails or messages that pretend to be from a trusted organisation to steal details.',
    [],
  ),
  ...term(
    'fc-pretext',
    THREAT,
    'pretexting',
    'Using a made-up story or false identity to trick someone into giving information.',
    ['pretext'],
  ),
  ...term(
    'fc-baiting',
    THREAT,
    'baiting',
    'Leaving something tempting, such as an infected USB stick, for a victim to use.',
    ['bait'],
  ),
  ...term(
    'fc-qpq',
    THREAT,
    'quid pro quo',
    'Offering something, such as free help, in return for information or access.',
    [],
  ),
  ...term(
    'fc-scare',
    THREAT,
    'scareware',
    'False warnings that a computer is infected, to scare the user into paying or installing malware.',
    [],
  ),
  ...term(
    'fc-shoulder',
    THREAT,
    'shoulder surfing',
    'Watching someone enter a password or PIN to steal it.',
    ['shoulder-surfing'],
  ),
  card(
    'fc-se-free-help',
    THREAT,
    'scenario',
    'A caller offers to speed up your laptop for free if you tell them your login. Which social engineering?',
    'Quid pro quo.',
    { answers: ['quid pro quo'] },
  ),
  card(
    'fc-se-usb',
    THREAT,
    'scenario',
    'A USB stick labelled “Pay rises” is left in the staff car park. Which social engineering?',
    'Baiting.',
    { answers: ['baiting'] },
  ),
  card(
    'fc-mis-trojan',
    THREAT,
    'misconception',
    '“A trojan copies itself to other computers.” True or false?',
    'False. A trojan is disguised as useful software and does not copy itself. Viruses and worms spread.',
  ),
  card(
    'fc-impacts',
    IMPACT,
    'vocab',
    'Name the five impacts of a cyber attack in the specification.',
    'Data destruction, data manipulation, data theft, identity theft and denial of service to authorised users.',
  ),
  ...term(
    'fc-manip',
    IMPACT,
    'data manipulation',
    'Changing data without permission so it is no longer accurate.',
    ['data modification', 'modification'],
  ),
  ...term(
    'fc-identity',
    IMPACT,
    'identity theft',
    'Using someone’s stolen personal details to pretend to be them, e.g. to open accounts.',
    [],
  ),
  ...term(
    'fc-firewall',
    PREVENT,
    'firewall',
    'Hardware or software that filters network traffic using rules, blocking unauthorised access.',
    ['firewalls'],
  ),
  ...term(
    'fc-encrypt',
    PREVENT,
    'encryption',
    'Scrambling data so it cannot be read without the key.',
    ['encrypt', 'encrypting'],
  ),
  ...term(
    'fc-2fa',
    PREVENT,
    'two-factor authentication (2FA)',
    'An authentication method requiring two different types of evidence of identity, such as a password and a code generated by an authenticator app.',
    ['2fa', 'two factor authentication'],
  ),
  card(
    'fc-phys-log',
    PREVENT,
    'vocab',
    'Physical or logical: CCTV, biometric lock, firewall, anti-malware.',
    'Physical: CCTV, biometric lock. Logical: firewall, anti-malware.',
  ),
  card(
    'fc-destroy',
    PREVENT,
    'vocab',
    'Name three ways to securely destroy data.',
    'Overwriting with special software, degaussing magnetic drives, and physically destroying (shredding) the drive.',
  ),
  card(
    'fc-mis-delete',
    PREVENT,
    'misconception',
    '“Deleting files and emptying the recycle bin destroys the data.” True or false?',
    'False. Ordinary deletion may leave recoverable data behind. Use a secure erasure method appropriate to the storage device.',
  ),
  card(
    'fc-mis-degauss',
    PREVENT,
    'misconception',
    '“Degaussing wipes any drive, including an SSD.” True or false?',
    'False. Degaussing uses a magnetic field, so it only works on magnetic media such as hard disk drives.',
  ),
  ...term(
    'fc-cma',
    LAW,
    'Computer Misuse Act',
    'The law that makes it illegal to access or change computer material without permission.',
    ['cma', 'computer misuse act 1990'],
  ),
  ...term(
    'fc-dpa',
    LAW,
    'Data Protection Act',
    'The law that controls how organisations collect, store and use personal data.',
    ['dpa', 'gdpr', 'data protection act 2018'],
  ),
  ...term(
    'fc-foi',
    LAW,
    'Freedom of Information Act',
    'The law that lets the public ask public authorities for the information they hold.',
    ['foi', 'foia', 'freedom of information'],
  ),
  ...term(
    'fc-cdpa',
    LAW,
    'Copyright, Designs and Patents Act',
    'The law that protects original work, such as images, music and software, from being used without permission.',
    ['cdpa', 'copyright act', 'copyright designs and patents act 1988'],
  ),
  ...term(
    'fc-hswa',
    LAW,
    'Health and Safety at Work Act',
    'The law that makes employers responsible for the health, safety and welfare of staff.',
    ['hswa', 'hasawa', 'health and safety act'],
  ),
  card(
    'fc-law-sar',
    LAW,
    'scenario',
    'A pupil asks their school for a copy of the information it holds about them. Which law?',
    'The Data Protection Act (a subject access request for their own personal data).',
    { answers: ['data protection act'] },
  ),
  card(
    'fc-law-foi',
    LAW,
    'scenario',
    'A resident asks the council how much it spent on taxis. Which law?',
    'The Freedom of Information Act: the council is a public authority.',
    { answers: ['freedom of information act'] },
  ),
  card(
    'fc-mis-foi',
    LAW,
    'misconception',
    '“Under the Freedom of Information Act you can ask a private shop for its staff salaries.” True or false?',
    'False. The Act only covers public authorities, such as councils, NHS bodies and state schools.',
  ),
  card(
    'fc-cmp-dpa-foi',
    LAW,
    'compare',
    'Data Protection Act or Freedom of Information Act?',
    'DPA: your own personal data, from any organisation. FOI: non-personal information, from public authorities only.',
  ),

  // ------------------------------------------------------------- TA5
  card(
    'fc-comms-types',
    COMMS,
    'vocab',
    'Name five types of digital communication.',
    'For example: email, social media, website, blog, podcast, video, SMS.',
  ),
  ...term(
    'fc-podcast',
    COMMS,
    'podcast',
    'A series of audio recordings that people can download or stream.',
    [],
  ),
  ...term(
    'fc-blog',
    COMMS,
    'blog',
    'A website with regular posts written in an informal style, newest first.',
    ['weblog'],
  ),
  ...term(
    'fc-dtp',
    CSOFT,
    'desktop publishing (DTP) software',
    'Software for designing printed documents such as leaflets and posters.',
    ['dtp', 'desktop publishing'],
  ),
  card(
    'fc-csoft-podcast',
    CSOFT,
    'scenario',
    'Which type of software is used to cut and edit a podcast?',
    'Audio editing software.',
    {
      answers: [
        'audio editing software',
        'audio editing',
        'sound editing software',
      ],
    },
  ),
  card(
    'fc-devices',
    DEVICES,
    'scenario',
    'A delivery driver needs to view orders and take signatures while walking. Which device?',
    'A smartphone or tablet (portable, with a touchscreen).',
    { answers: ['smartphone', 'tablet', 'mobile phone'] },
  ),
  card(
    'fc-channels',
    CHANNEL,
    'vocab',
    'Name four digital distribution channels.',
    'Email, social media, website, SMS and apps.',
  ),
  ...term(
    'fc-bluetooth',
    CONNECT,
    'Bluetooth',
    'Short-range wireless connectivity between two nearby devices.',
    [],
  ),
  ...term(
    'fc-mobile',
    CONNECT,
    'mobile data',
    'Wireless internet through the mobile phone network (4G/5G), which works while moving.',
    ['4g', '5g', 'cellular data'],
  ),
  card(
    'fc-mis-wifi',
    CONNECT,
    'misconception',
    '“Wi-Fi is the best connection for a bus travelling between towns.” True or false?',
    'False. Wi-Fi only covers a short range around a router. Mobile data or satellite works while travelling.',
  ),
  card(
    'fc-demo',
    AUDIENCE,
    'vocab',
    'Name four audience demographics.',
    'Age, location, interests and accessibility needs (also gender, income, occupation).',
  ),
  card(
    'fc-demo-older',
    AUDIENCE,
    'scenario',
    'A leaflet is for residents over 75. Name two design choices for this audience.',
    'Large clear text and high contrast; plain language; a phone number as well as a website.',
  ),

  card(
    'fc-hard-res',
    HARD,
    'scenario',
    'A cheap fitness band has little memory and a slow processor. What does this mean for its interface?',
    'A simple interface with few features, basic graphics and short menus, so it stays fast.',
  ),
  card(
    'fc-soft-plat',
    SOFT,
    'scenario',
    'A club wants members to book from their phones, even offline. Which digital platform suits best?',
    'A mobile app.',
    { answers: ['mobile app', 'app'] },
  ),
  card(
    'fc-dev-create',
    DEVICES,
    'compare',
    'Laptop or tablet for creating a 20-page newsletter?',
    'A laptop: a keyboard, mouse and larger screen make long layout work easier. A tablet is better for viewing on the move.',
  ),
  card(
    'fc-dev-tv',
    DEVICES,
    'scenario',
    'Which device would a family use to watch a charity’s video together in the living room?',
    'A smart TV.',
    { answers: ['smart tv', 'smart television', 'tv'] },
  ),
  card(
    'fc-chan-sms',
    CHANNEL,
    'scenario',
    'A dentist wants to remind patients of tomorrow’s appointment on any phone. Which distribution channel?',
    'SMS (text message).',
    { answers: ['sms', 'text message', 'text'] },
  ),
  card(
    'fc-ad-social',
    CHANNEL,
    'advdis',
    'Give one advantage and one disadvantage of social media as a distribution channel.',
    'Advantage: reaches many people quickly for free and can be shared. Disadvantage: not everyone uses it, and negative comments are public.',
  ),
  card(
    'fc-demo-access',
    AUDIENCE,
    'scenario',
    'A website adds captions to its videos and a screen-reader-friendly layout. Which demographic is it designing for?',
    'Accessibility needs.',
    { answers: ['accessibility', 'accessibility needs', 'disability'] },
  ),
  card(
    'fc-ioe-transport',
    IOEAREA,
    'scenario',
    'Buses send their location so a stop’s display shows live arrival times. Which IoE application area?',
    'Transport (smart cities).',
    { answers: ['transport', 'smart cities', 'smart city'] },
  ),

  // ------------------------------------------------------------- TA6
  ...term(
    'fc-ioe',
    IOE,
    'Internet of Everything (IoE)',
    'The connection of people, things, data and processes to make networked connections more useful.',
    ['ioe', 'internet of everything'],
  ),
  card(
    'fc-pillars',
    IOE,
    'vocab',
    'Name the four pillars of the IoE.',
    'People, things, data and process.',
  ),
  ...term(
    'fc-d2d',
    IOE,
    'device to device (D2D)',
    'IoE interactivity where devices communicate with each other with no person involved.',
    ['d2d', 'device to device', 'machine to machine', 'm2m'],
  ),
  ...term(
    'fc-h2d',
    IOE,
    'human to device (H2D)',
    'IoE interactivity where a person interacts with a device, such as speaking to a smart speaker.',
    ['h2d', 'human to device'],
  ),
  card(
    'fc-d2d-sc',
    IOE,
    'scenario',
    'A sensor tells the heating to switch off when a window opens. D2D or H2D?',
    'Device to device (D2D).',
    { answers: ['d2d', 'device to device'] },
  ),
  card(
    'fc-cmp-iot',
    IOE,
    'compare',
    'IoT or IoE: what is the difference?',
    'The IoT connects things (devices). The IoE also connects people, data and processes.',
  ),
  card(
    'fc-ioe-areas',
    IOEAREA,
    'vocab',
    'Name four IoE application areas.',
    'For example: smart homes, health, transport, retail, cities and agriculture.',
  ),
  card(
    'fc-ioe-health',
    IOEAREA,
    'scenario',
    'A wearable monitor sends a patient’s heart rate to the hospital. Which IoE application area?',
    'Health (healthcare).',
    { answers: ['health', 'healthcare'] },
  ),

  // ------------------------------------------------------- command words
  card(
    'fc-cw-identify', MIND, 'scenario',
    "Plan a mind map for the sports day sign-in screen. Give a central idea, one main node and two sub-nodes linked to it.",
    "One valid branch starts with Sports day sign-in screen as the central idea. Connect Login details to it, then branch Username and Password from Login details.",
    {"v": 2},
  ),
  card(
    'fc-cw-state',
    ['ta3-info', '3.1'],
    'command',
    'What does “State” ask you to do?',
    'Give a short, clear answer: a fact or a name.',
  ),
  card(
    'fc-cw-describe',
    ['ta4-threats', '4.1'],
    'command',
    'What does “Describe” ask you to do?',
    'Say what something is like or how it works, with relevant detail.',
  ),
  card(
    'fc-cw-explain',
    ['ta4-prevent', '4.3'],
    'command',
    'What does “Explain” ask you to do?',
    'Give a point and develop it with a reason or consequence (“because…”, “so…”).',
    { note: 'For many two-mark explain questions, give a valid point and develop it. Follow the question and mark scheme.' },
  ),
  card(
    'fc-cw-justify', FLOW, 'scenario',
    "A runner qualifies if their time is 15 seconds or less. What goes inside the flowchart diamond, and where should the two arrows lead?",
    "Write “Time ≤ 15?” in the diamond. Yes leads to Display Qualified. No leads to Display Try again. A time of exactly 15 seconds follows Yes.",
    {"v": 2},
  ),
  card(
    'fc-cw-discuss',
    ['ta3-storage', '3.4'],
    'command',
    'What does “Discuss” ask you to do?',
    'Give both sides with developed points applied to the scenario, then reach a conclusion.',
  ),
  card(
    'fc-cw-evaluate',
    ['ta4-prevent', '4.3'],
    'command',
    'What does “Evaluate” ask you to do?',
    'Weigh up strengths and weaknesses and make a supported judgement.',
  ),
  card(
    'fc-cw-compare', WIRE, 'visual',
    "This symbol appears above the results table on a sports day wireframe. Identify the component it represents.",
    "An image placeholder. It reserves space for an image such as the team photograph before the final image is chosen.",
    {"v": 2, "visual": "wire-image", "answers": ["image placeholder", "image", "picture", "picture placeholder", "graphic placeholder"]},
  ),
];

// Material content changes start a new spaced-repetition version; old records are retained.
const revisedCards = new Set(["fc-grey","fc-white","fc-black","fc-cmp-hats","fc-dos","fc-botnet","fc-spyware","fc-validation","fc-verification","fc-length","fc-valid-data","fc-real","fc-cloud","fc-ad-cloud","fc-2fa","fc-ransom","fc-ad-mind","fc-mis-delete","fc-cw-explain"]);
for (const entry of flashcards) {
  if (revisedCards.has(entry.id) || revisedCards.has(entry.id.replace(/-r$/, ''))) entry.v = 2;
}

flashcards.push(...hciCards);
export const bundledFlashcards: readonly Flashcard[] = flashcards.slice();
/** Replace the active catalogue before mounting the ExamPrep screens. */
export function setFlashcardCatalogue(cards: readonly Flashcard[]) {
  flashcards.splice(0, flashcards.length, ...cards);
}

export const getCard = (id: string) => flashcards.find((c) => c.id === id);
/** Progress key: a changed card (new version) starts fresh. */
export const cardKey = (c: Flashcard) => `${c.id}@${c.v}`;

