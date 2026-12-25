// The agreed ExamPrep question bank structure (approved Dec 2026). Every
// item is tagged with its official J836 spec code, the OCR question format
// it uses and its exam section. Review copy: the structure spreadsheet in
// the project files (examprep/question-bank).

export type SpecCode = {
  code: string; // official numbering, e.g. 3.2.3
  topic: string; // TA1..TA6
  title: string;
  elements: string[];
};

export const R050_SPEC: SpecCode[] = [
  {
    code: '1.1',
    topic: 'TA1',
    title: 'Design tools',
    elements: ['Flow charts', 'Mind maps: library', 'Mind maps: tunnel timeline', 'Mind maps: presentation', 'Visualisation diagrams', 'Wireframes'],
  },
  {
    code: '2.1',
    topic: 'TA2',
    title: 'Purpose and use of HCI in application areas',
    elements: ['Banking', 'Embedded systems', 'Entertainment', 'Fitness', 'Home appliances', 'Retail'],
  },
  {
    code: '2.2',
    topic: 'TA2',
    title: 'Hardware considerations for HCI',
    elements: ['Display type', 'Display size', 'Memory', 'Processing power'],
  },
  {
    code: '2.3',
    topic: 'TA2',
    title: 'Software considerations for HCI',
    elements: ['Operating system', 'Database', 'Mobile app', 'Spreadsheet', 'Website'],
  },
  {
    code: '2.4',
    topic: 'TA2',
    title: 'Interaction methods',
    elements: ['Gesture', 'Keyboard', 'Mouse', 'Touch', 'Voice'],
  },
  {
    code: '3.1',
    topic: 'TA3',
    title: 'Information and data',
    elements: ['What data is', 'What information is', 'The relationship between data and information'],
  },
  {
    code: '3.2.1',
    topic: 'TA3',
    title: 'Data types',
    elements: ['Alphanumeric', 'Boolean', 'Date', 'Currency', 'Decimal', 'Integer', 'Percentages', 'Real', 'Text'],
  },
  {
    code: '3.2.2',
    topic: 'TA3',
    title: 'Validation vs verification',
    elements: ['Purpose of validation', 'Purpose of verification'],
  },
  {
    code: '3.2.3',
    topic: 'TA3',
    title: 'Validation tools',
    elements: ['Data type check', 'Format check', 'Input mask', 'Length check', 'Drop-down list', 'Radio buttons', 'Tick list', 'Lookup', 'Presence check', 'Range check'],
  },
  {
    code: '3.2.4',
    topic: 'TA3',
    title: 'Verification tools',
    elements: ['Double entry', 'Manual checking'],
  },
  {
    code: '3.3',
    topic: 'TA3',
    title: 'Data collection methods',
    elements: ['Email', 'Interview', 'Online questionnaire and survey', 'Book', 'Government statistics', 'Magazine', 'Website'],
  },
  {
    code: '3.4',
    topic: 'TA3',
    title: 'Data storage',
    elements: ['Cloud', 'Primary hard drive', 'Network drive', 'Portable external hard disk drive (HDD)', 'Portable solid-state drive (SSD)', 'Network-attached storage (NAS)', 'Portable USB flash drive', 'Portable wireless drive'],
  },
  {
    code: '3.5.1',
    topic: 'TA3',
    title: 'Importance of testing',
    elements: ['Why testing is needed', 'Effects of not testing'],
  },
  {
    code: '3.5.2',
    topic: 'TA3',
    title: 'Test data',
    elements: ['Extreme', 'Invalid (erroneous)', 'Valid'],
  },
  {
    code: '3.5.3',
    topic: 'TA3',
    title: 'Types of testing',
    elements: ['Technical testing', 'User testing'],
  },
  {
    code: '4.1',
    topic: 'TA4',
    title: 'Threats',
    elements: ['Denial of service (DoS)', 'Black hat', 'Grey hat', 'White hat', 'Adware', 'Botnet', 'Ransomware', 'Spyware', 'Trojan horse', 'Virus', 'Worm', 'Baiting', 'Phishing', 'Pretexting', 'Quid pro quo', 'Scareware', 'Shoulder surfing'],
  },
  {
    code: '4.2',
    topic: 'TA4',
    title: 'Impacts',
    elements: ['Data destruction', 'Data manipulation', 'Data modification', 'Data theft in transit', 'Data theft at rest', 'Denial of service to authorised users', 'Identity theft'],
  },
  {
    code: '4.3',
    topic: 'TA4',
    title: 'Prevention measures',
    elements: ['Biometric devices', 'Firewalls', 'Keypads', 'RFID', 'Secure backups', 'Access rights and permissions', 'Anti-virus and anti-malware software', 'Two-factor authentication (2FA)', 'Encryption', 'Usernames and passwords', 'Data erasure', 'Data sanitation', 'Magnetic wipe', 'Physical destruction'],
  },
  {
    code: '4.4',
    topic: 'TA4',
    title: 'Legislation',
    elements: ['Computer Misuse Act', 'Copyright, Designs and Patents Act', 'Data Protection Act', 'Freedom of Information Act', 'Health and Safety at Work Act'],
  },
  {
    code: '5.1',
    topic: 'TA5',
    title: 'Types of digital communication',
    elements: ['Audio', 'Collaboration tools', 'Leaflet', 'Infographics', 'Newsletters', 'Presentations', 'Reports', 'Social media', 'Video', 'Voice over Internet Protocol (VoIP)', 'Websites'],
  },
  {
    code: '5.2',
    topic: 'TA5',
    title: 'Software used to create digital communications',
    elements: ['Desktop publishing (DTP)', 'Standard office applications'],
  },
  {
    code: '5.3',
    topic: 'TA5',
    title: 'Devices used to create and view',
    elements: ['Smartphone', 'Smart TV', 'PC/Laptop', 'Tablet', 'Smartboard'],
  },
  {
    code: '5.4.1',
    topic: 'TA5',
    title: 'Distribution channel types',
    elements: ['Cloud', 'Email', 'Messaging', 'Mobile apps', 'Multimedia', 'VoIP', 'Websites'],
  },
  {
    code: '5.4.2',
    topic: 'TA5',
    title: 'Connectivity',
    elements: ['4G / 5G', 'Bluetooth', 'Mobile Wi-Fi hotspots', 'Wi-Fi', 'Wired'],
  },
  {
    code: '5.5',
    topic: 'TA5',
    title: 'Audience demographics',
    elements: ['Accessibility', 'Age', 'Gender', 'Location'],
  },
  {
    code: '6.1',
    topic: 'TA6',
    title: 'Use of IoE',
    elements: ['What is the Internet of Everything?', 'The four pillars of IoE', 'Interactivity between the four pillars', 'Device-to-device interaction', 'Human-to-device interaction', 'Tailoring digital devices to meet users’ needs', 'How the internet and World Wide Web support IoE'],
  },
  {
    code: '6.2',
    topic: 'TA6',
    title: 'Application areas in everyday life',
    elements: ['Energy management', 'Health', 'Manufacturing', 'Military / Emergency Services', 'Smart devices: business, home and personal', 'Transport'],
  },
];

export type OcrFormatId =
  | 'F01'
  | 'F02'
  | 'F03'
  | 'F04'
  | 'F05'
  | 'F06'
  | 'F07'
  | 'F08'
  | 'F09'
  | 'F10'
  | 'F11'
  | 'F12'
  | 'F13'
  | 'F14'
  | 'F15'
  | 'F16'
  | 'F17'
  | 'F18'
  | 'F19';

export type OcrFormat = {
  id: OcrFormatId;
  name: string;
  looks: string;
  marks: string;
  section: 'A' | 'B' | 'A or B';
  marking: string;
};

export const OCR_FORMATS: OcrFormat[] = [
  {
    id: 'F01',
    name: 'Tick one box',
    looks:
      'Question then 3–4 options with a tick box each. "Tick (✓) one box."',
    marks: '1',
    section: 'A',
    marking: 'Auto (key)',
  },
  {
    id: 'F02',
    name: 'Tick two boxes',
    looks: 'As F01 but "Tick (✓) two boxes."',
    marks: '2',
    section: 'A',
    marking: 'Auto (key)',
  },
  {
    id: 'F03',
    name: 'Draw a line to link',
    looks:
      'Two columns; pupil links each term to its description. Extra options may be unused.',
    marks: '3–4',
    section: 'A',
    marking: 'Auto (pairs)',
  },
  {
    id: 'F04',
    name: 'Identify / State / Name',
    looks: 'Short answer on numbered lines 1, 2, 3.',
    marks: '1–4',
    section: 'A or B',
    marking: 'Auto (accept list) + teacher check',
  },
  {
    id: 'F05',
    name: 'Complete the sentence',
    looks: 'Sentence with a gap to fill.',
    marks: '1',
    section: 'A',
    marking: 'Auto (accept list)',
  },
  {
    id: 'F06',
    name: 'Complete the table: choose from a list',
    looks:
      'Rows of scenarios; pick the term for each from a word list. Some words unused.',
    marks: '3–8',
    section: 'A or B',
    marking: 'Auto (key)',
  },
  {
    id: 'F07',
    name: 'Tick table',
    looks:
      'Grid with a tick per row, e.g. Physical / Logical, Virus / Worm / Both.',
    marks: '2–8',
    section: 'A or B',
    marking: 'Auto (key)',
  },
  {
    id: 'F08',
    name: 'Complete the table with justification',
    looks:
      'Each row needs an answer AND a reason, e.g. data type + justification, test value + expected result.',
    marks: '6–24',
    section: 'B',
    marking: 'Part auto, reasons teacher/self marked',
  },
  {
    id: 'F09',
    name: 'Label a figure',
    looks: 'Figure with letters A–F; labels from a word list, two not used.',
    marks: '4–8',
    section: 'A or B',
    marking: 'Auto (key)',
  },
  {
    id: 'F10',
    name: 'Describe',
    looks: '"Describe…" on 2–4 lines. Point + development.',
    marks: '2',
    section: 'B',
    marking: 'Mark points',
  },
  {
    id: 'F11',
    name: 'Explain',
    looks:
      '"Explain one/two…" applied to the scenario. Point + development for each.',
    marks: '2–4',
    section: 'B',
    marking: 'Mark points',
  },
  {
    id: 'F12',
    name: 'Explain one advantage and one disadvantage',
    looks: 'Separate labelled answer areas: Advantage / Disadvantage.',
    marks: '4',
    section: 'B',
    marking: 'Mark points per part',
  },
  {
    id: 'F13',
    name: 'Justify / which tool and why',
    looks: 'Choose an option and justify it for the scenario.',
    marks: '2–4',
    section: 'B',
    marking: 'Mark points',
  },
  {
    id: 'F14',
    name: 'Read or follow a figure',
    looks:
      'Use a given flowchart/diagram: trace a route, fill an empty box, say what is displayed.',
    marks: '1–2',
    section: 'B',
    marking: 'Auto (key)',
  },
  {
    id: 'F15',
    name: 'Complete a diagram',
    looks:
      'Fill empty boxes of a given diagram (IoE pillars, mind map branches, draw a symbol).',
    marks: '1–4',
    section: 'A or B',
    marking: 'Auto (key)',
  },
  {
    id: 'F16',
    name: 'Create a mind map',
    looks: '"Create a mind map… Marks for content and layout." [8]',
    marks: '8',
    section: 'B',
    marking: 'Criteria (content + layout)',
  },
  {
    id: 'F17',
    name: 'Create a flowchart',
    looks: '"Create/Develop a flowchart for the process." [6–8]',
    marks: '6–8',
    section: 'B',
    marking: 'Criteria (content + layout)',
  },
  {
    id: 'F18',
    name: 'Create a visualisation diagram or wireframe',
    looks: 'Plan a screen/page with given components. [8]',
    marks: '8',
    section: 'B',
    marking: 'Criteria (content + layout)',
  },
  {
    id: 'F19',
    name: 'Discuss / Evaluate (extended response)',
    looks: '"Discuss…" [9] in the scenario. Marked by levels.',
    marks: '9',
    section: 'B',
    marking: 'Levels of response (L1–L3)',
  },
];

export type Section = 'A' | 'B';
export type ItemStatus = 'draft' | 'reviewed' | 'published';

export type ItemMeta = { spec: string; format: OcrFormatId; section: Section };

/** Structure tags for the items written before the structure was agreed. */
export const LEGACY_META: Record<string, ItemMeta> = {
  'tl-a01': { spec: '1.1', format: 'F01', section: 'A' },
  'tl-a02': { spec: '1.1', format: 'F01', section: 'A' },
  'tl-a03': { spec: '1.1', format: 'F01', section: 'A' },
  'tl-a04': { spec: '1.1', format: 'F01', section: 'A' },
  'hw-1a': { spec: '1.1', format: 'F06', section: 'B' },
  'gep1-1a': { spec: '1.1', format: 'F06', section: 'B' },
  'gep1-1b': { spec: '1.1', format: 'F09', section: 'B' },
  'gep1-1c': { spec: '1.1', format: 'F09', section: 'B' },
  'gep1-1d': { spec: '1.1', format: 'F04', section: 'B' },
  'hw-1b': { spec: '1.1', format: 'F06', section: 'B' },
  'hw-1d': { spec: '1.1', format: 'F04', section: 'B' },
  'hw-1e': { spec: '1.1', format: 'F11', section: 'B' },
  'hw-1f': { spec: '1.1', format: 'F12', section: 'B' },
  'mm-classify': { spec: '1.1', format: 'F07', section: 'B' },
  'mm-attach': { spec: '1.1', format: 'F15', section: 'B' },
  'mm-build': { spec: '1.1', format: 'F15', section: 'B' },
  'mm-repair': { spec: '1.1', format: 'F15', section: 'B' },
  'tl-b09': { spec: '1.1', format: 'F16', section: 'B' },
  'pr-flow': { spec: '1.1', format: 'F17', section: 'B' },
  'pr-wire': { spec: '1.1', format: 'F18', section: 'B' },
  'tl-a05': { spec: '2.4', format: 'F01', section: 'A' },
  'tl-a06': { spec: '2.4', format: 'F01', section: 'A' },
  'tl-a08': { spec: '2.2', format: 'F01', section: 'A' },
  'hw-2a': { spec: '2.4', format: 'F06', section: 'B' },
  'hw-2b': { spec: '2.2', format: 'F11', section: 'B' },
  'hw-2c': { spec: '2.2', format: 'F04', section: 'A' },
  'hw-2d': { spec: '2.3', format: 'F06', section: 'B' },
  'hw-2e': { spec: '2.3', format: 'F11', section: 'B' },
  'gep1-13a': { spec: '2.4', format: 'F04', section: 'B' },
  'gep1-13b': { spec: '2.2', format: 'F04', section: 'B' },
  'gep1-13c': { spec: '2.1', format: 'F11', section: 'B' },
  'gep1-13d': { spec: '2.2', format: 'F11', section: 'B' },
  'gep1-13e': { spec: '2.3', format: 'F04', section: 'B' },
  'tl-b02': { spec: '2.2', format: 'F11', section: 'B' },
  'tl-a09': { spec: '3.2.1', format: 'F01', section: 'A' },
  'tl-a10': { spec: '3.2.1', format: 'F01', section: 'A' },
  'tl-a11': { spec: '3.2.3', format: 'F01', section: 'A' },
  'tl-a12': { spec: '3.3', format: 'F01', section: 'A' },
  'tl-a07': { spec: '3.5.3', format: 'F01', section: 'A' },
  'og-info1': { spec: '3.1', format: 'F01', section: 'A' },
  'og-store1': { spec: '3.4', format: 'F01', section: 'A' },
  'gep1-7': { spec: '3.4', format: 'F04', section: 'A' },
  'gep1-10a': { spec: '3.3', format: 'F06', section: 'B' },
  'gep1-10b': { spec: '3.3', format: 'F04', section: 'B' },
  'gep1-10c': { spec: '3.3', format: 'F11', section: 'B' },
  'gep1-11': { spec: '3.2.1', format: 'F08', section: 'B' },
  'gep1-12a': { spec: '3.2.4', format: 'F04', section: 'B' },
  'gep1-12b': { spec: '3.2.4', format: 'F10', section: 'B' },
  'gep1-12c': { spec: '3.5.2', format: 'F08', section: 'B' },
  'hw-3c': { spec: '3.2.3', format: 'F06', section: 'B' },
  'hw-3b': { spec: '3.5.2', format: 'F08', section: 'B' },
  'hw-3d': { spec: '3.2.1', format: 'F13', section: 'B' },
  'hw-3e': { spec: '3.2.4', format: 'F04', section: 'A' },
  'hw-3f': { spec: '3.5.3', format: 'F04', section: 'A' },
  'og-valver': { spec: '3.2.2', format: 'F07', section: 'B' },
  'tl-b01': { spec: '3.3', format: 'F12', section: 'B' },
  'tl-b03': { spec: '3.5.2', format: 'F10', section: 'B' },
  'tl-b04': { spec: '3.2.1', format: 'F13', section: 'B' },
  'tl-b05': { spec: '3.2.3', format: 'F11', section: 'B' },
  'gep1-16': { spec: '3.3', format: 'F19', section: 'B' },
  'tl-a13': { spec: '4.1', format: 'F01', section: 'A' },
  'tl-a14': { spec: '4.3', format: 'F01', section: 'A' },
  'tl-a15': { spec: '4.3', format: 'F01', section: 'A' },
  'tl-a16': { spec: '4.3', format: 'F01', section: 'A' },
  'gep1-2': { spec: '4.1', format: 'F01', section: 'A' },
  'gep1-3': { spec: '4.3', format: 'F05', section: 'A' },
  'gep1-4': { spec: '4.3', format: 'F04', section: 'B' },
  'gep1-5': { spec: '4.4', format: 'F01', section: 'A' },
  'gep1-6': { spec: '4.1', format: 'F04', section: 'A' },
  'gep1-9': { spec: '4.1', format: 'F04', section: 'A' },
  'hw-4': { spec: '4.1', format: 'F06', section: 'B' },
  'hw-5a': { spec: '4.1', format: 'F07', section: 'B' },
  'hw-5b': { spec: '4.1', format: 'F11', section: 'B' },
  'hw-6a': { spec: '4.1', format: 'F04', section: 'B' },
  'hw-6b': { spec: '4.1', format: 'F10', section: 'B' },
  'hw-7a': { spec: '4.1', format: 'F04', section: 'A' },
  'hw-7b': { spec: '4.3', format: 'F11', section: 'B' },
  'hw-8': { spec: '4.3', format: 'F11', section: 'B' },
  'hw-9': { spec: '4.4', format: 'F06', section: 'B' },
  'hw-10': { spec: '4.3', format: 'F07', section: 'B' },
  'hw-11': { spec: '4.3', format: 'F11', section: 'B' },
  'gep1-15a': { spec: '4.3', format: 'F06', section: 'B' },
  'gep1-15b': { spec: '4.3', format: 'F06', section: 'B' },
  'tl-b06': { spec: '4.3', format: 'F11', section: 'B' },
  'og-impacts': { spec: '4.2', format: 'F11', section: 'B' },
  'hw-15': { spec: '4.3', format: 'F19', section: 'B' },
  'tl-a17': { spec: '5.4.2', format: 'F01', section: 'A' },
  'tl-a18': { spec: '5.4.2', format: 'F01', section: 'A' },
  'wifi-tablets': { spec: '5.4.2', format: 'F12', section: 'B' },
  'hw-12a': { spec: '5.4.2', format: 'F06', section: 'B' },
  'hw-12b': { spec: '5.4.2', format: 'F06', section: 'B' },
  'hw-12c': { spec: '5.4.2', format: 'F12', section: 'B' },
  'hw-13a': { spec: '5.1', format: 'F04', section: 'B' },
  'hw-13b': { spec: '5.2', format: 'F06', section: 'B' },
  'hw-13c': { spec: '5.4.1', format: 'F06', section: 'B' },
  'gep1-14a': { spec: '5.4.1', format: 'F06', section: 'B' },
  'gep1-14b': { spec: '5.4.1', format: 'F11', section: 'B' },
  'gep1-14c': { spec: '5.4.1', format: 'F04', section: 'B' },
  'og-devices': { spec: '5.3', format: 'F01', section: 'A' },
  'og-audience': { spec: '5.5', format: 'F11', section: 'B' },
  'tl-a19': { spec: '6.1', format: 'F01', section: 'A' },
  'tl-a20': { spec: '6.1', format: 'F01', section: 'A' },
  'gep1-8': { spec: '6.1', format: 'F01', section: 'A' },
  'hw-14a': { spec: '6.1', format: 'F06', section: 'B' },
  'hw-14b': { spec: '6.1', format: 'F07', section: 'B' },
  'tl-b08': { spec: '6.2', format: 'F11', section: 'B' },
  'og-ioe-health': { spec: '6.2', format: 'F11', section: 'B' },
  'tl-b10': { spec: '6.2', format: 'F19', section: 'B' },
};
