// Central curriculum hierarchy shared by every lab, the activity registry,
// assignments and progress. Qualification and topic ids match the rows
// already seeded in itcraft_live.qualifications / itcraft_live.topics so the
// question bank, ITCraft Live and the labs all point at the same records.
// Learning objectives are new: they sit under a topic and are what marking
// criteria and progress reports are tied to.

export type QualificationId = 'ocr-j277' | 'ocr-j836' | 'ks3';

export type Topic = {
  id: string;
  qualification: QualificationId;
  parent?: string;
  code: string;
  title: string;
};

export type Objective = {
  id: string;
  topic: string;
  text: string;
  /** core = required by the specification; enrichment = beyond it. */
  level: 'core' | 'enrichment';
};

export const qualifications: Record<QualificationId, { title: string; spec: string }> = {
  'ocr-j277': { title: 'OCR GCSE Computer Science', spec: 'J277 (first teaching 2020)' },
  'ocr-j836': { title: 'OCR Cambridge National in IT', spec: 'J836 (first teaching 2022)' },
  ks3: { title: 'KS3 Computing', spec: 'National curriculum (2013)' },
};

export const topics: Topic[] = [
  { id: 'j277-c1', qualification: 'ocr-j277', code: '01', title: 'Computer systems' },
  { id: 'j277-1.1', qualification: 'ocr-j277', parent: 'j277-c1', code: '1.1', title: 'Systems architecture' },
  { id: 'j277-1.2', qualification: 'ocr-j277', parent: 'j277-c1', code: '1.2', title: 'Memory and storage' },
  { id: 'j277-1.3', qualification: 'ocr-j277', parent: 'j277-c1', code: '1.3', title: 'Computer networks, connections and protocols' },
  { id: 'j277-1.4', qualification: 'ocr-j277', parent: 'j277-c1', code: '1.4', title: 'Network security' },
  { id: 'j277-1.5', qualification: 'ocr-j277', parent: 'j277-c1', code: '1.5', title: 'Systems software' },
  { id: 'j277-c2', qualification: 'ocr-j277', code: '02', title: 'Computational thinking, algorithms and programming' },
  { id: 'j277-2.1', qualification: 'ocr-j277', parent: 'j277-c2', code: '2.1', title: 'Algorithms' },
  { id: 'j277-2.2', qualification: 'ocr-j277', parent: 'j277-c2', code: '2.2', title: 'Programming fundamentals' },
  { id: 'j277-2.3', qualification: 'ocr-j277', parent: 'j277-c2', code: '2.3', title: 'Producing robust programs' },
  { id: 'j277-2.4', qualification: 'ocr-j277', parent: 'j277-c2', code: '2.4', title: 'Boolean logic' },
  // New topic rows (proposed in the labs migration, not yet in itcraft_live).
  { id: 'j836-r050', qualification: 'ocr-j836', code: 'R050', title: 'IT in the digital world' },
  { id: 'j836-r050-ta5', qualification: 'ocr-j836', parent: 'j836-r050', code: 'TA5', title: 'Cyber-security and legislation' },
  { id: 'j836-r050-ta6', qualification: 'ocr-j836', parent: 'j836-r050', code: 'TA6', title: 'The internet of everything' },
  { id: 'ks3-comp', qualification: 'ks3', code: 'KS3', title: 'Computing' },
  { id: 'ks3-logic', qualification: 'ks3', parent: 'ks3-comp', code: 'KS3.L', title: 'Simple Boolean logic' },
  { id: 'ks3-prog', qualification: 'ks3', parent: 'ks3-comp', code: 'KS3.P', title: 'Programming with a textual language' },
  { id: 'ks3-sys', qualification: 'ks3', parent: 'ks3-comp', code: 'KS3.S', title: 'Hardware and software components of computer systems' },
];

export const objectives: Objective[] = [
  // J277 1.1 Systems architecture: embedded systems.
  { id: 'j277-1.1.emb-purpose', topic: 'j277-1.1', level: 'core', text: 'Describe the purpose and characteristics of embedded systems.' },
  { id: 'j277-1.1.emb-ipo', topic: 'j277-1.1', level: 'core', text: 'Identify the inputs, processes and outputs of an embedded system.' },
  // J277 2.4 Boolean logic.
  { id: 'j277-2.4.gates', topic: 'j277-2.4', level: 'core', text: 'Use AND, OR and NOT gates and their truth tables.' },
  { id: 'j277-2.4.combine', topic: 'j277-2.4', level: 'core', text: 'Combine gates into circuits with two levels of logic to solve problems.' },
  { id: 'j277-2.4.truth', topic: 'j277-2.4', level: 'core', text: 'Complete truth tables for logic circuits with up to three inputs.' },
  // J277 2.2 Programming fundamentals / 2.1 algorithms / 2.3 testing.
  { id: 'j277-2.2.sequence', topic: 'j277-2.2', level: 'core', text: 'Use sequence, selection and iteration in a program.' },
  { id: 'j277-2.2.io', topic: 'j277-2.2', level: 'core', text: 'Use inputs and outputs to control a system.' },
  { id: 'j277-2.1.search', topic: 'j277-2.1', level: 'core', text: 'Write a linear search.' },
  { id: 'j277-2.2.data', topic: 'j277-2.2', level: 'core', text: 'Use variables, data types and casting.' },
  { id: 'j277-2.2.strings', topic: 'j277-2.2', level: 'core', text: 'Manipulate strings, including length, characters and case.' },
  { id: 'j277-2.2.arrays', topic: 'j277-2.2', level: 'core', text: 'Use one-dimensional arrays (lists) to store and process data.' },
  { id: 'j277-2.2.subprograms', topic: 'j277-2.2', level: 'core', text: 'Write and call functions that take parameters and return values.' },
  { id: 'j277-2.3.test', topic: 'j277-2.3', level: 'core', text: 'Test a program against requirements using suitable test data.' },
  { id: 'j277-2.3.validation', topic: 'j277-2.3', level: 'core', text: 'Use input validation to make a program robust.' },
  // J836 R050 TA6 Internet of Everything.
  { id: 'j836-ta6.ioe-pillars', topic: 'j836-r050-ta6', level: 'core', text: 'Explain the four pillars of the IoE: people, processes, data and things.' },
  { id: 'j836-ta6.automation', topic: 'j836-r050-ta6', level: 'core', text: 'Explain how sensors, rules and actuators automate an IoT system.' },
  { id: 'j836-ta6.uses', topic: 'j836-r050-ta6', level: 'core', text: 'Describe uses of IoT in agriculture and the environment.' },
  { id: 'j836-ta5.risk', topic: 'j836-r050-ta5', level: 'core', text: 'Explain security risks of connected devices and how to reduce them.' },
  // J277 1.1, 1.2 and 1.5: SystemsCraft.
  { id: 'j277-1.1.fde', topic: 'j277-1.1', level: 'core', text: 'Describe the purpose of the CPU: the fetch-execute cycle.' },
  { id: 'j277-1.1.components', topic: 'j277-1.1', level: 'core', text: 'Describe the function of the ALU, control unit, cache and registers.' },
  { id: 'j277-1.1.von-neumann', topic: 'j277-1.1', level: 'core', text: 'Describe the Von Neumann registers: MAR, MDR, program counter and accumulator.' },
  { id: 'j277-1.1.performance', topic: 'j277-1.1', level: 'core', text: 'Explain how clock speed, cache size and number of cores affect CPU performance.' },
  { id: 'j277-1.1.buses', topic: 'j277-1.1', level: 'enrichment', text: 'Describe how the address, data and control buses carry signals between the CPU and memory.' },
  { id: 'j277-1.2.ram-rom', topic: 'j277-1.2', level: 'core', text: 'Explain the difference between RAM and ROM and the purpose of each.' },
  { id: 'j277-1.2.virtual', topic: 'j277-1.2', level: 'core', text: 'Explain the need for virtual memory and how it works.' },
  { id: 'j277-1.2.secondary', topic: 'j277-1.2', level: 'core', text: 'Choose suitable optical, magnetic or solid state storage using capacity, speed, portability, durability, reliability and cost.' },
  { id: 'j277-1.5.os', topic: 'j277-1.5', level: 'core', text: 'Describe the functions of an operating system.' },
  { id: 'j277-1.5.utility', topic: 'j277-1.5', level: 'core', text: 'Describe the purpose of encryption, defragmentation and data compression software.' },
  { id: 'ks3.sys.hardware', topic: 'ks3-sys', level: 'core', text: 'Understand the hardware components of a computer and how they work together.' },
  { id: 'ks3.sys.boot', topic: 'ks3-sys', level: 'enrichment', text: 'Describe what happens when a computer starts up, from power to desktop.' },
  // KS3.
  { id: 'ks3.logic.basic', topic: 'ks3-logic', level: 'core', text: 'Understand simple Boolean logic (AND, OR and NOT).' },
  { id: 'ks3.prog.text', topic: 'ks3-prog', level: 'core', text: 'Write programs in a textual language that use selection and repetition.' },
];

const byId = new Map(objectives.map((o) => [o.id, o]));
const topicById = new Map(topics.map((t) => [t.id, t]));

export const objective = (id: string) => byId.get(id);
export const topic = (id: string) => topicById.get(id);

/** "J277 2.4" style label for an objective, for chips and reports. */
export function objectiveLabel(id: string) {
  const o = byId.get(id);
  const t = o && topicById.get(o.topic);
  if (!o || !t) return id;
  const q = t.qualification === 'ocr-j277' ? 'J277' : t.qualification === 'ocr-j836' ? 'J836' : 'KS3';
  return `${q} ${t.code}`;
}
