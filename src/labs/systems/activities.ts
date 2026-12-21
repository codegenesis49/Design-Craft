// SystemsCraft activities. Registered once in the shared activity registry,
// so each can be practised in its lab, used as a challenge, or set by a
// teacher in the Teaching Studio with any mode and feedback policy.
import { register, sumCriteria, type ActivityDefinition, type Criterion } from '../core/activity';
import { BRIEFS, type Build, markBrief } from './builder';
import { PROGRAMS, Timeline, initialState, prediction, programMemory, run, type Prediction } from './cpu';
import { BASE_CPU, UPGRADES, WORKLOADS, bestUpgrade } from './performance';
import { DEVICES, SCENARIOS as STORAGE_SCENARIOS, type Characteristic } from './storage';
import { OS_EVENTS, type OsFunction } from './os';
import { FAULTS, markFault, type Diagnosis } from './faults';
import { CHARACTERISTICS as EMB_CHARS, GADGETS } from './embedded';

const base = { version: 1, defaultMode: 'guided' as const, defaultFeedback: 'full' as const };

// ---------------------------------------------------------------- Builder
export type BuildArtefact = { build: Build };

function buildActivity(briefId: string, id: string, minutes: number, objectives: string[]): ActivityDefinition<BuildArtefact> {
  const brief = BRIEFS.find((b) => b.id === briefId)!;
  const criteria: Criterion[] = brief.needs.map((n) => ({ id: n.id, label: n.label, marks: 1, objective: n.id === 'fast' || n.id === 'space' || n.id === 'ram' ? 'j277-1.2.secondary' : 'ks3.sys.hardware' }));
  criteria.forEach((c) => {
    if (c.id === 'ram') c.objective = 'j277-1.2.ram-rom';
    if (c.id === 'cores') c.objective = 'j277-1.1.performance';
  });
  return register<BuildArtefact>({
    ...base,
    id,
    lab: 'systemscraft',
    title: `Build it: ${brief.title.toLowerCase()}`,
    summary: brief.story,
    requirements: brief.needs.map((n) => n.label),
    objectives,
    allowed: ['Computer Builder component library'],
    criteria,
    initial: () => ({ build: {} }),
    mark: (a) => {
      const rows = markBrief(brief, a.build ?? {});
      const fail = rows[0].result.failure;
      return sumCriteria(
        criteria,
        Object.fromEntries(
          rows.map((r) => [
            r.id,
            {
              met: r.met,
              feedback: r.met ? 'Done.' : r.id === 'boots' && fail ? `It does not boot: ${rows[0].result.steps[rows[0].result.steps.length - 1].title.toLowerCase()}.` : 'Not yet.',
              hint: r.hint,
              misconception: r.misconception,
            },
          ]),
        ),
      );
    },
    route: `/systemscraft/challenges/${id.replace('systems.', '')}`,
    estimatedMinutes: minutes,
  });
}

export const BUILD_OFFICE = buildActivity('office', 'systems.build-office', 15, ['ks3.sys.hardware', 'j277-1.2.ram-rom', 'j277-1.2.secondary']);
export const BUILD_VIDEO = buildActivity('video', 'systems.build-video', 20, ['ks3.sys.hardware', 'j277-1.1.performance', 'j277-1.2.secondary']);

// ---------------------------------------------------------------- FDE predict
export type PredictArtefact = { answers: Record<number, number> };

/** The prediction questions for the 7 + 5 program, in order. */
export function predictQuestions(limit = 12): (Prediction & { index: number; stage: string })[] {
  const p = PROGRAMS.find((x) => x.id === 'add')!;
  const t = new Timeline(initialState(programMemory(p.cells).memory));
  t.ensure(200);
  const out: (Prediction & { index: number; stage: string })[] = [];
  for (let i = 1; i < t.states.length && out.length < limit; i++) {
    const q = prediction(t.states[i - 1], t.states[i]);
    if (q) out.push({ ...q, index: i, stage: t.states[i].stage });
  }
  return out;
}

export const FDE_PREDICT: ActivityDefinition<PredictArtefact> = register<PredictArtefact>({
  ...base,
  id: 'systems.fde-predict',
  lab: 'systemscraft',
  title: 'Predict the cycle: 7 + 5',
  summary: 'Step through the fetch-decode-execute cycle of a short program and predict each register change before it happens.',
  requirements: [
    'Watch the program LOAD 10, ADD 11, STORE 12 run one step at a time.',
    'Before each important step, predict what will happen.',
    'Use the explanation after each answer to correct your thinking.',
  ],
  objectives: ['j277-1.1.fde', 'j277-1.1.von-neumann', 'j277-1.1.components'],
  allowed: ['CPU simulator'],
  criteria: [
    { id: 'fetch', label: 'Predicts the fetch stage: PC → MAR, MDR, PC + 1', marks: 3, objective: 'j277-1.1.fde' },
    { id: 'decode', label: 'Knows which part decodes instructions', marks: 1, objective: 'j277-1.1.components' },
    { id: 'execute', label: 'Predicts the results of executing instructions', marks: 2, objective: 'j277-1.1.von-neumann' },
  ],
  initial: () => ({ answers: {} }),
  mark: (a) => {
    const qs = predictQuestions();
    const right = (pred: (q: (typeof qs)[number]) => boolean) => {
      const set = qs.filter(pred);
      const ok = set.filter((q) => a.answers?.[q.index] === q.answer).length;
      return { ok, n: set.length };
    };
    const f = right((q) => q.stage === 'fetch');
    const d = right((q) => q.stage === 'decode');
    const e = right((q) => q.stage === 'execute');
    return sumCriteria(FDE_PREDICT.criteria, {
      fetch: { met: f.n > 0 && f.ok >= Math.ceil(f.n * 0.75), feedback: `${f.ok} of ${f.n} fetch predictions correct.`, hint: 'In every fetch: the PC is copied to the MAR, the instruction comes back to the MDR, then the PC goes up by 1.', misconception: 'fetch-order' },
      decode: { met: d.n > 0 && d.ok === d.n, feedback: `${d.ok} of ${d.n} decode predictions correct.`, hint: 'The control unit decodes; the ALU only does arithmetic and logic.', misconception: 'cu-alu-confusion' },
      execute: { met: e.n > 0 && e.ok >= Math.ceil(e.n * 0.75), feedback: `${e.ok} of ${e.n} execute predictions correct.`, hint: 'LOAD copies a value into the accumulator; ADD puts the sum in the accumulator; STORE writes the accumulator to memory.', misconception: 'acc-role' },
    });
  },
  route: '/systemscraft/challenges/fde-predict',
  estimatedMinutes: 15,
});

// ---------------------------------------------------------------- CPU programs
export type CpuProgramArtefact = { cells: Record<number, string> };
type ProgramTest = { id: string; label: string; inputs: number[]; expect: number[] };

function programActivity(o: {
  id: string;
  title: string;
  summary: string;
  requirements: string[];
  tests: ProgramTest[];
  starter: Record<number, string>;
  minutes: number;
}) {
  const criteria: Criterion[] = [
    ...o.tests.map((t) => ({ id: t.id, label: t.label, marks: 1, objective: 'j277-1.1.fde' })),
    { id: 'halts', label: 'The program finishes with HALT', marks: 1, objective: 'j277-1.1.von-neumann' },
  ];
  const def: ActivityDefinition<CpuProgramArtefact> = register<CpuProgramArtefact>({
    ...base,
    id: o.id,
    lab: 'systemscraft',
    title: o.title,
    summary: o.summary,
    requirements: o.requirements,
    objectives: ['j277-1.1.fde', 'j277-1.1.von-neumann'],
    allowed: ['LOAD', 'STORE', 'ADD', 'SUB', 'INPUT', 'OUTPUT', 'JUMP', 'JUMP IF ZERO', 'HALT'],
    criteria,
    initial: () => ({ cells: { ...o.starter } }),
    mark: (a) => {
      const { memory, errors } = programMemory(a.cells ?? {});
      const bad = Object.keys(errors).length;
      const results = o.tests.map((t) => ({ t, r: run(memory, t.inputs, 300) }));
      return sumCriteria(criteria, {
        ...Object.fromEntries(
          results.map(({ t, r }) => {
            const got = r.state.outputs;
            const met = !bad && JSON.stringify(got) === JSON.stringify(t.expect);
            return [
              t.id,
              {
                met,
                feedback: bad
                  ? `Fix the ${bad} memory cell${bad > 1 ? 's' : ''} that are not valid instructions or numbers first.`
                  : `Inputs ${t.inputs.join(' and ') || 'none'}: expected output ${t.expect.join(', ')}, got ${got.length ? got.join(', ') : 'nothing'}.${r.state.error ? ` ${r.state.error}` : ''}${r.timedOut ? ' The program never reached HALT.' : ''}`,
                hint: 'Step through the program with these inputs and watch the accumulator.',
                misconception: got.length === 0 ? 'no-output' : 'wrong-result',
              },
            ];
          }),
        ),
        halts: {
          met: !bad && results.every(({ r }) => r.finished && r.state.outputs.length > 0),
          feedback: results.every(({ r }) => r.finished) ? 'Every test run ended at a HALT instruction.' : 'At least one run did not finish at a HALT.',
          hint: 'Put HALT after your last OUTPUT so the CPU does not run on into your data.',
          misconception: 'runs-into-data',
        },
      });
    },
    route: `/systemscraft/challenges/${o.id.replace('systems.', '')}`,
    estimatedMinutes: o.minutes,
  });
  return { def, tests: o.tests };
}

export const PROGRAM_SUM = programActivity({
  id: 'systems.program-sum',
  title: 'Program the CPU: add two inputs',
  summary: 'Write a machine-level program that inputs two numbers and outputs their total.',
  requirements: ['INPUT two numbers.', 'Add them together.', 'OUTPUT the total.', 'Finish with HALT.'],
  tests: [
    { id: 't1', label: 'Test: inputs 3 and 4 give 7', inputs: [3, 4], expect: [7] },
    { id: 't2', label: 'Test: inputs 20 and 22 give 42', inputs: [20, 22], expect: [42] },
    { id: 't3', label: 'Test: inputs 0 and 0 give 0', inputs: [0, 0], expect: [0] },
  ],
  starter: { 0: 'INPUT', 1: 'STORE 14', 15: '0', 14: '0' },
  minutes: 15,
});

export const PROGRAM_TRIPLE = programActivity({
  id: 'systems.program-triple',
  title: 'Program the CPU: three times table',
  summary: 'There is no multiply instruction. Input a number and output it multiplied by 3.',
  requirements: ['INPUT one number.', 'Work out the number × 3 using ADD.', 'OUTPUT the answer, then HALT.'],
  tests: [
    { id: 't1', label: 'Test: input 4 gives 12', inputs: [4], expect: [12] },
    { id: 't2', label: 'Test: input 25 gives 75', inputs: [25], expect: [75] },
    { id: 't3', label: 'Test: input 0 gives 0', inputs: [0], expect: [0] },
  ],
  starter: {},
  minutes: 15,
});

// ---------------------------------------------------------------- Performance
export type UpgradeArtefact = { choices: Record<string, string> };
const PERF_LOADS = WORKLOADS.filter((w) => w.id !== 'browse');
export const PERFORMANCE: ActivityDefinition<UpgradeArtefact> = register<UpgradeArtefact>({
  ...base,
  id: 'systems.performance',
  lab: 'systemscraft',
  title: 'Choose the right upgrade',
  summary: `Each user has the same processor (${BASE_CPU.clock} GHz, ${BASE_CPU.cores} cores, ${BASE_CPU.cache} MB cache) and can afford one upgrade. Test the options in the Performance Lab, then pick the best upgrade for each task.`,
  requirements: PERF_LOADS.map((w) => `Pick the upgrade that most speeds up: ${w.name.toLowerCase()}.`),
  objectives: ['j277-1.1.performance'],
  allowed: UPGRADES.map((u) => u.label),
  criteria: PERF_LOADS.map((w) => ({ id: w.id, label: `Best upgrade for ${w.name.toLowerCase()}`, marks: 1, objective: 'j277-1.1.performance' })),
  initial: () => ({ choices: {} }),
  mark: (a) =>
    sumCriteria(
      PERFORMANCE.criteria,
      Object.fromEntries(
        PERF_LOADS.map((w) => {
          const best = bestUpgrade(w);
          const chose = a.choices?.[w.id];
          return [
            w.id,
            {
              met: chose === best,
              feedback: chose === best ? w.explain : chose ? `That helps a little, but not the most. ${w.explain}` : 'No upgrade chosen.',
              hint: 'Run the task in the Performance Lab with each upgrade and compare the times.',
              misconception: best === 'cores' ? 'cores-ignored' : best === 'clock' ? 'cores-always' : 'cache-ignored',
            },
          ];
        }),
      ),
    ),
  route: '/systemscraft/challenges/performance',
  estimatedMinutes: 10,
});

// ---------------------------------------------------------------- Quiz-style
export type QuizItem = {
  id: string;
  prompt: string;
  options: string[];
  /** Index of the right option. */
  answer: number;
  objective: string;
  explain: string;
  misconception?: string;
};
export type QuizArtefact = { answers: Record<string, number> };

export function quizActivity(o: { id: string; lab?: 'systemscraft' | 'embedded'; title: string; summary: string; items: QuizItem[]; objectives: string[]; minutes: number; route?: string }) {
  const criteria: Criterion[] = o.items.map((i) => ({ id: i.id, label: i.prompt, marks: 1, objective: i.objective }));
  const def = register<QuizArtefact>({
    ...base,
    id: o.id,
    lab: o.lab ?? 'systemscraft',
    title: o.title,
    summary: o.summary,
    requirements: ['Answer every question.', 'Use the lab to test your ideas before you check.'],
    objectives: o.objectives,
    allowed: [],
    criteria,
    initial: () => ({ answers: {} }),
    mark: (a) =>
      sumCriteria(
        criteria,
        Object.fromEntries(
          o.items.map((i) => {
            const v = a.answers?.[i.id];
            const met = v === i.answer;
            return [i.id, { met, feedback: v === undefined ? 'Not answered.' : met ? i.explain : `Not quite. ${i.explain}`, hint: 'Look back at the lab for this topic.', misconception: i.misconception }];
          }),
        ),
      ),
    route: o.route ?? `/systemscraft/challenges/${o.id.replace(/^\w+\./, '')}`,
    estimatedMinutes: o.minutes,
  });
  return { def, items: o.items };
}

const FN_OPTIONS: { id: OsFunction; label: string }[] = [
  { id: 'ui', label: 'User interface' },
  { id: 'memory', label: 'Memory management and multitasking' },
  { id: 'peripherals', label: 'Peripheral management and drivers' },
  { id: 'users', label: 'User management' },
  { id: 'files', label: 'File management' },
];
export const OS_QUIZ = quizActivity({
  id: 'systems.os-functions',
  title: 'Which OS function?',
  summary: 'Something happens on the computer. Decide which function of the operating system handles it.',
  objectives: ['j277-1.5.os'],
  minutes: 8,
  items: (['login', 'printer', 'switchApp', 'save', 'denied', 'theme', 'close', 'usb'] as const).map((k) => {
    const e = OS_EVENTS[k];
    return {
      id: k,
      prompt: e.action,
      options: FN_OPTIONS.map((f) => f.label),
      answer: FN_OPTIONS.findIndex((f) => f.id === e.handledBy),
      objective: 'j277-1.5.os',
      explain: e.what,
      misconception: e.handledBy === 'peripherals' ? 'driver-role' : e.handledBy === 'users' ? 'user-vs-file' : undefined,
    };
  }),
});

export const UTILITY_QUIZ = quizActivity({
  id: 'systems.utility',
  title: 'Pick the utility',
  summary: 'Choose the utility software that solves each problem, and know when not to use it.',
  objectives: ['j277-1.5.utility'],
  minutes: 6,
  items: [
    { id: 'slow-hdd', prompt: 'Files on an old, nearly full hard disk take ages to open.', options: ['Defragmentation', 'Data compression', 'Encryption'], answer: 0, objective: 'j277-1.5.utility', explain: 'Defragmentation puts the pieces of each file back together so the read/write head moves less.' },
    { id: 'email', prompt: 'A folder of photos is too big to attach to an email.', options: ['Defragmentation', 'Data compression', 'Encryption'], answer: 1, objective: 'j277-1.5.utility', explain: 'Compression makes the files smaller so they take less space and transfer faster.' },
    { id: 'laptop-lost', prompt: 'A teacher\'s laptop with pupil records might be lost on a train.', options: ['Defragmentation', 'Data compression', 'Encryption'], answer: 2, objective: 'j277-1.5.utility', explain: 'Encryption scrambles the data so it cannot be understood without the key.' },
    { id: 'ssd', prompt: 'Should you defragment a solid state drive?', options: ['Yes, it makes it faster', 'No, it has no moving head and extra writes wear it out', 'Only if it is encrypted'], answer: 1, objective: 'j277-1.5.utility', explain: 'SSDs access every block equally quickly, so defragmenting gives no benefit and adds wear.', misconception: 'defrag-ssd' },
    { id: 'lossless', prompt: 'Run length encoding turns AAAABBB into 4A3B. What happens when it is decompressed?', options: ['You get AAAABBB back exactly', 'You get an approximation', 'It cannot be decompressed'], answer: 0, objective: 'j277-1.5.utility', explain: 'Run length encoding is lossless: the original is rebuilt exactly.' },
  ],
});

export const MEMORY_QUIZ = quizActivity({
  id: 'systems.memory',
  title: 'RAM, ROM and virtual memory',
  summary: 'Use what you saw in the Memory Lab to explain how main memory works.',
  objectives: ['j277-1.2.ram-rom', 'j277-1.2.virtual', 'j277-1.1.components'],
  minutes: 8,
  items: [
    { id: 'volatile', prompt: 'The power is cut while you are writing an essay. Which memory loses its contents?', options: ['RAM', 'ROM', 'Both', 'Neither'], answer: 0, objective: 'j277-1.2.ram-rom', explain: 'RAM is volatile: its contents are lost without power. ROM is non-volatile.', misconception: 'ram-rom-volatility' },
    { id: 'rom-holds', prompt: 'What is stored in ROM?', options: ['The programs you have open', 'The start-up instructions (firmware/BIOS)', 'Your saved files', 'Virtual memory'], answer: 1, objective: 'j277-1.2.ram-rom', explain: 'ROM holds the firmware that starts the computer (the boot-up instructions).' },
    { id: 'vm-why', prompt: 'Why does a computer need virtual memory?', options: ['To make the CPU faster', 'So programs can still run when RAM is full', 'To keep data when the power is off', 'To store the BIOS'], answer: 1, objective: 'j277-1.2.virtual', explain: 'When RAM is full, the OS uses part of secondary storage as virtual memory so more programs can stay open.' },
    { id: 'vm-slow', prompt: 'Why does a computer slow down when it uses a lot of virtual memory?', options: ['Secondary storage is much slower than RAM', 'Virtual memory uses the GPU', 'The CPU switches off cores', 'ROM fills up'], answer: 0, objective: 'j277-1.2.virtual', explain: 'Data has to be swapped between RAM and much slower secondary storage.', misconception: 'vm-is-ram' },
    { id: 'vm-fix', prompt: 'What upgrade best reduces the use of virtual memory?', options: ['More RAM', 'A bigger hard disk', 'A faster monitor', 'More ROM'], answer: 0, objective: 'j277-1.2.virtual', explain: 'With more RAM, less data needs to be moved out to virtual memory.' },
    { id: 'cache', prompt: 'Why does the CPU have cache memory?', options: ['To store files permanently', 'To hold frequently used data and instructions close to the CPU for fast access', 'To replace RAM', 'To hold the start-up instructions'], answer: 1, objective: 'j277-1.1.components', explain: 'Cache is very fast memory inside the CPU for data and instructions that are used often.' },
  ],
});

export const EMBEDDED_CLASSIFY = quizActivity({
  id: 'embedded.classify',
  lab: 'embedded',
  title: 'Embedded or general purpose?',
  summary: 'Decide which devices contain an embedded system, then pick the characteristics of embedded systems.',
  objectives: ['j277-1.1.emb-purpose'],
  minutes: 8,
  route: '/systemscraft/embedded/classify',
  items: [
    ...GADGETS.map((g) => ({
      id: g.id,
      prompt: `${g.name}`,
      options: ['Embedded system', 'General purpose computer'],
      answer: g.embedded ? 0 : 1,
      objective: 'j277-1.1.emb-purpose',
      explain: g.why,
      misconception: g.id === 'phone' ? 'small-means-embedded' : undefined,
    })),
    ...EMB_CHARS.map((c) => ({
      id: `char-${c.id}`,
      prompt: `Is this a typical characteristic of an embedded system? "${c.text}"`,
      options: ['Yes', 'No'],
      answer: c.correct ? 0 : 1,
      objective: 'j277-1.1.emb-purpose',
      explain: c.correct ? 'Yes: embedded systems are dedicated to a task.' : 'No: that describes general purpose computers.',
    })),
  ],
});

// ---------------------------------------------------------------- Storage
export type StorageArtefact = { choices: Record<string, { device?: string; because: Characteristic[] }> };
const STORAGE_SET = STORAGE_SCENARIOS.slice(0, 5);
export const STORAGE: ActivityDefinition<StorageArtefact> = register<StorageArtefact>({
  ...base,
  id: 'systems.storage',
  lab: 'systemscraft',
  title: 'Choose the storage',
  summary: 'Recommend a storage device for each customer and justify it with two characteristics.',
  requirements: ['Choose one device for each customer.', 'Tick the two characteristics that matter most for them.'],
  objectives: ['j277-1.2.secondary'],
  allowed: DEVICES.map((d) => d.name),
  criteria: STORAGE_SET.flatMap((s) => [
    { id: `${s.id}-device`, label: `${s.story.split(' ').slice(0, 4).join(' ')}…: suitable device`, marks: 1, objective: 'j277-1.2.secondary' },
    { id: `${s.id}-why`, label: `${s.story.split(' ').slice(0, 4).join(' ')}…: justified with the right characteristics`, marks: 1, objective: 'j277-1.2.secondary' },
  ]),
  initial: () => ({ choices: {} }),
  mark: (a) =>
    sumCriteria(
      STORAGE.criteria,
      Object.fromEntries(
        STORAGE_SET.flatMap((s) => {
          const c = a.choices?.[s.id];
          const okDev = !!c?.device && s.accept.includes(c.device);
          const because = c?.because ?? [];
          const okWhy = because.length > 0 && because.length <= 2 && because.every((b) => s.because.includes(b));
          return [
            [`${s.id}-device`, { met: okDev, feedback: okDev ? s.explain : c?.device ? `${DEVICES.find((d) => d.id === c.device)?.name} is not the best fit here.` : 'No device chosen.', hint: 'Compare the devices on the test bench.', misconception: 'storage-choice' }],
            [`${s.id}-why`, { met: okWhy, feedback: okWhy ? 'Good justification.' : because.length ? `For this customer, ${s.because.join(' and ')} matter most.` : 'No characteristics ticked.', hint: 'Think about what this customer cares about most: is it carried around, how much data, how fast?', misconception: 'storage-justify' }],
          ];
        }),
      ),
    ),
  route: '/systemscraft/challenges/storage',
  estimatedMinutes: 10,
});
export { STORAGE_SET };

// ---------------------------------------------------------------- Troubleshoot
export type TroubleArtefact = { cases: Record<string, Diagnosis> };
const TROUBLE_SET = FAULTS.filter((f) => ['ram-seated', 'thrashing', 'driver'].includes(f.id));
export const TROUBLESHOOT: ActivityDefinition<TroubleArtefact> = register<TroubleArtefact>({
  ...base,
  id: 'systems.troubleshoot',
  lab: 'systemscraft',
  title: 'IT support desk',
  summary: 'Three support tickets have come in. Run tests, find the cause of each problem and choose the fix.',
  requirements: ['For each ticket, run tests to collect evidence.', 'Choose the cause and the fix.', 'Use no more than three tests per ticket.'],
  objectives: ['ks3.sys.hardware', 'j277-1.2.virtual', 'j277-1.5.os'],
  allowed: ['Diagnostic tests'],
  criteria: TROUBLE_SET.flatMap((f) => [
    { id: `${f.id}-cause`, label: `${f.title}: correct cause found using evidence`, marks: 1, objective: f.id === 'thrashing' ? 'j277-1.2.virtual' : f.id === 'driver' ? 'j277-1.5.os' : 'ks3.sys.hardware' },
    { id: `${f.id}-fix`, label: `${f.title}: correct fix`, marks: 1, objective: f.id === 'thrashing' ? 'j277-1.2.virtual' : f.id === 'driver' ? 'j277-1.5.os' : 'ks3.sys.hardware' },
  ]),
  initial: () => ({ cases: {} }),
  mark: (a) =>
    sumCriteria(
      TROUBLESHOOT.criteria,
      Object.fromEntries(
        TROUBLE_SET.flatMap((f) => {
          const d = a.cases?.[f.id] ?? { tests: [], cause: null, fix: null };
          const m = markFault(f, d);
          return [
            [`${f.id}-cause`, { met: m.cause && m.evidence, feedback: m.cause && m.evidence ? f.explain : m.cause ? 'Right cause, but you did not run the test that proves it.' : 'That is not the cause.', hint: `Run the ${f.tests.find((t) => t.id === f.key[0])!.label.toLowerCase()} test.`, misconception: 'guess-without-evidence' }],
            [`${f.id}-fix`, { met: m.fix, feedback: m.fix ? 'Fixed.' : 'That fix would not solve the problem.', hint: 'Choose the fix that removes the cause you found.' }],
          ];
        }),
      ),
    ),
  route: '/systemscraft/challenges/troubleshoot',
  estimatedMinutes: 12,
});
export { TROUBLE_SET };

export const SYSTEMS_ACTIVITIES = [
  BUILD_OFFICE,
  FDE_PREDICT,
  PROGRAM_SUM.def,
  PERFORMANCE,
  MEMORY_QUIZ.def,
  STORAGE,
  OS_QUIZ.def,
  UTILITY_QUIZ.def,
  TROUBLESHOOT,
  BUILD_VIDEO,
  PROGRAM_TRIPLE.def,
];
