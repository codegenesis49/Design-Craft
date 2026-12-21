// CodeCraft traffic-light activities. Pupils write Python that controls a
// simulated junction through the documented `junction` API. Each test runs
// the program with its own inputs; marking reads the recorded trace.
import { register, sumCriteria, type ActivityDefinition } from '../core/activity';
import type { PyEvent, PyResult, RunConfig } from './runtime';

export type CodeTest = { id: string; label: string; cfg: RunConfig };

export type CodeArtefact = {
  code: string;
  /** Results of the last test run, keyed by test id. */
  runs: Record<string, PyResult>;
  /** The code those runs used, so stale results are not marked. */
  ranCode: string | null;
  /** PRIMM: the pupil's prediction before the first run. */
  prediction?: string;
};

export type State = 'R' | 'RA' | 'G' | 'A' | 'off' | 'conflict';
const NAMES: Record<State, string> = { R: 'red', RA: 'red and amber', G: 'green', A: 'amber', off: 'all off', conflict: 'a conflicting mix' };
export const stateName = (s: State) => NAMES[s];

export function stateOf(e: Pick<PyEvent, 'red' | 'amber' | 'green'>): State {
  const k = `${e.red ? 'R' : ''}${e.amber ? 'A' : ''}${e.green ? 'G' : ''}`;
  if (k === 'R') return 'R';
  if (k === 'RA') return 'RA';
  if (k === 'G') return 'G';
  if (k === 'A') return 'A';
  if (k === '') return 'off';
  return 'conflict';
}

/** Light phases with durations. Zero-length phases (two calls at the same instant) are dropped. */
export function phases(r: PyResult) {
  const changes = r.events.filter((e) => e.kind === 'lights');
  const out: { state: State; start: number; end: number }[] = [];
  changes.forEach((e, i) => {
    const end = i + 1 < changes.length ? changes[i + 1].t : r.time;
    if (end - e.t <= 1e-6 && i + 1 < changes.length) return;
    const s = stateOf(e);
    const last = out[out.length - 1];
    if (last && last.state === s) last.end = end;
    else out.push({ state: s, start: e.t, end });
  });
  return out;
}

const NEXT: Record<string, State> = { R: 'RA', RA: 'G', G: 'A', A: 'R' };

export function orderProblem(ph: ReturnType<typeof phases>) {
  for (let i = 1; i < ph.length; i++) {
    const a = ph[i - 1].state;
    const b = ph[i].state;
    if (NEXT[a] !== b)
      return `At ${ph[i].start}s the lights went from ${NAMES[a]} to ${NAMES[b]}. After ${NAMES[a]} the UK sequence shows ${NEXT[a] ? NAMES[NEXT[a]] : 'red'}.`;
  }
  return null;
}

const errorText = (r: PyResult) =>
  r.error ? `${r.error.type}${r.error.line ? ` on line ${r.error.line}` : ''}: ${r.error.message}` : null;

function staleOrMissing(a: CodeArtefact, tests: CodeTest[]) {
  if (a.ranCode !== a.code || tests.some((t) => !a.runs[t.id])) return 'Run the tests to check your latest code.';
  return null;
}

export const SEQUENCE_TESTS: CodeTest[] = [{ id: 'run', label: 'Run for 60 seconds', cfg: { world: 'junction', maxTime: 60 } }];
export const SENSOR_TESTS: CodeTest[] = [
  { id: 'quiet', label: 'Quiet road: no cars for 60 seconds', cfg: { world: 'junction', cars: [], maxTime: 60 } },
  { id: 'busy', label: 'Cars arrive at 10 s and 40 s', cfg: { world: 'junction', cars: [10, 40], maxTime: 70 } },
];

const SEQUENCE_START = `from junction import lights, wait

# One cycle of a UK traffic light.
lights.show("red")
wait(5)
lights.show("red+amber")
wait(2)
lights.show("green")
wait(5)
lights.show("amber")
wait(3)
lights.show("red")
`;

const SENSOR_START = `from junction import lights, wait, car_waiting

lights.show("red")

while True:
    if car_waiting():
        # Let the car through: red+amber, green, amber, then back to red.
        pass
    wait(1)
`;

const seqCriteria = [
  { id: 'order', label: 'The colours follow the UK order: red, red and amber, green, amber, red', marks: 2, objective: 'j277-2.2.sequence' },
  { id: 'timing', label: 'Red and green last at least 5 s, red and amber 1 to 3 s, amber 2 to 4 s', marks: 1, objective: 'j277-2.2.sequence' },
  { id: 'repeat', label: 'The full cycle repeats at least 3 times', marks: 1, objective: 'j277-2.2.sequence' },
  { id: 'loop', label: 'The program uses a loop instead of copying code', marks: 1, objective: 'j277-2.2.sequence' },
  { id: 'safe', label: 'Green is never shown together with red or amber', marks: 1, objective: 'j277-2.3.test' },
];

export const TRAFFIC_SEQUENCE: ActivityDefinition<CodeArtefact> = register<CodeArtefact>({
  id: 'code.traffic-sequence',
  version: 1,
  lab: 'codecraft',
  title: 'Control the traffic',
  summary: 'Program a UK traffic light sequence and make it repeat.',
  requirements: [
    'Show red, then red and amber, then green, then amber, then red again.',
    'Red and green last at least 5 seconds. Red and amber lasts 2 seconds and amber lasts 3 seconds.',
    'Repeat the whole sequence at least 3 times, using a loop.',
  ],
  objectives: ['j277-2.2.sequence', 'j277-2.3.test', 'ks3.prog.text'],
  allowed: ['lights.show(pattern)', 'red.on() / red.off()', 'wait(seconds)', 'for / while loops'],
  criteria: seqCriteria,
  defaultMode: 'guided',
  defaultFeedback: 'full',
  initial: () => ({ code: SEQUENCE_START, runs: {}, ranCode: null }),
  route: '/codecraft/traffic/sequence',
  estimatedMinutes: 20,
  mark: (a) => {
    const stale = staleOrMissing(a, SEQUENCE_TESTS);
    const r = a.runs.run;
    if (stale || !r)
      return sumCriteria(seqCriteria, Object.fromEntries(seqCriteria.map((c) => [c.id, { met: false, feedback: stale ?? 'Not run.' }])));
    const err = errorText(r);
    const ph = phases(r);
    const problem = orderProblem(ph);
    const timed = ph.slice(0, -1); // the final phase may be cut short by the 60 s limit
    const bad = timed.find(
      (p) =>
        ((p.state === 'R' || p.state === 'G') && p.end - p.start < 5 - 1e-6) ||
        (p.state === 'RA' && (p.end - p.start < 1 || p.end - p.start > 3)) ||
        (p.state === 'A' && (p.end - p.start < 2 || p.end - p.start > 4)),
    );
    const cycles = ph.filter((p, i) => p.state === 'R' && i > 0 && ph[i - 1].state === 'A').length;
    const conflict = ph.find((p) => p.state === 'conflict');
    return sumCriteria(seqCriteria, {
      order:
        ph.length >= 5 && !problem && !err
          ? { met: true, feedback: 'Every change follows the UK sequence.' }
          : {
              met: false,
              feedback: err ?? problem ?? `Only ${ph.length} light changes were shown. A full cycle needs five.`,
              hint: 'Write the four colours in order on paper, then match each lights.show() to one of them.',
              misconception: problem ? 'sequence-order' : 'incomplete-sequence',
            },
      timing: !bad && ph.length >= 4
        ? { met: true, feedback: 'Every phase lasts a sensible time.' }
        : {
            met: false,
            feedback: bad ? `${NAMES[bad.state][0].toUpperCase() + NAMES[bad.state].slice(1)} lasted ${+(bad.end - bad.start).toFixed(2)} s.` : 'Not enough phases to check the timing.',
            hint: 'The number inside wait() is how long the previous colour stays on.',
            misconception: 'wait-timing',
          },
      repeat: cycles >= 3
        ? { met: true, feedback: `The cycle ran ${cycles} times in 60 seconds.` }
        : { met: false, feedback: `The full cycle finished ${cycles} time${cycles === 1 ? '' : 's'}.`, hint: 'Put the sequence inside for i in range(3): and indent it.' },
      loop: r.features?.loop
        ? { met: true, feedback: 'A loop repeats the sequence.' }
        : { met: false, feedback: 'No for or while loop was found.', hint: 'A loop avoids copying the same lines again.', misconception: 'no-iteration' },
      safe: !conflict && ph.length > 0
        ? { met: true, feedback: 'No conflicting colours were ever shown.' }
        : { met: false, feedback: conflict ? `At ${conflict.start}s green was shown at the same time as red or amber.` : 'No lights were shown.', hint: 'Turn the old colour off before turning green on, or use lights.show().' },
    });
  },
});

const sensorCriteria = [
  { id: 'quiet', label: 'With no cars, the lights stay red', marks: 1, objective: 'j277-2.2.io' },
  { id: 'busy', label: 'When a car waits, the lights turn green within 3 seconds', marks: 2, objective: 'j277-2.2.io' },
  { id: 'order', label: 'Each change follows the UK order', marks: 1, objective: 'j277-2.2.sequence' },
  { id: 'select', label: 'The program uses selection (if) on the sensor', marks: 1, objective: 'j277-2.2.sequence' },
  { id: 'tested', label: 'Both test scenarios ran without errors', marks: 1, objective: 'j277-2.3.test' },
];

export const TRAFFIC_SENSOR: ActivityDefinition<CodeArtefact> = register<CodeArtefact>({
  id: 'code.traffic-sensor',
  version: 1,
  lab: 'codecraft',
  title: 'Sensor-controlled junction',
  summary: 'Keep the side-road light red until a car is detected, then let it through.',
  requirements: [
    'Keep the light red while no car is waiting.',
    'When car_waiting() is True, show red and amber, green for at least 5 seconds, amber, then red.',
    'Check the sensor with an if statement inside a loop.',
  ],
  objectives: ['j277-2.2.io', 'j277-2.2.sequence', 'j277-2.3.test'],
  allowed: ['lights.show(pattern)', 'wait(seconds)', 'car_waiting()', 'if / while'],
  criteria: sensorCriteria,
  defaultMode: 'independent',
  defaultFeedback: 'criteria',
  initial: () => ({ code: SENSOR_START, runs: {}, ranCode: null }),
  route: '/codecraft/traffic/sensor',
  estimatedMinutes: 25,
  mark: (a) => {
    const stale = staleOrMissing(a, SENSOR_TESTS);
    if (stale)
      return sumCriteria(sensorCriteria, Object.fromEntries(sensorCriteria.map((c) => [c.id, { met: false, feedback: stale }])));
    const quiet = a.runs.quiet;
    const busy = a.runs.busy;
    const qp = phases(quiet);
    const bp = phases(busy);
    const greens = bp.filter((p) => p.state === 'G');
    const served = [10, 40].map((t) => greens.find((g) => g.start >= t && g.start <= t + 3));
    const err = errorText(quiet) ?? errorText(busy);
    const problem = orderProblem(bp);
    return sumCriteria(sensorCriteria, {
      quiet: qp.length > 0 && qp.every((p) => p.state === 'R')
        ? { met: true, feedback: 'The light stayed red on the quiet road.' }
        : { met: false, feedback: qp.length ? `On the quiet road the light showed ${NAMES[qp.find((p) => p.state !== 'R')!.state]} at ${qp.find((p) => p.state !== 'R')!.start}s with no car waiting.` : 'No lights were shown.', hint: 'Only change the lights inside the if block.', misconception: 'ignores-sensor' },
      busy: served.every(Boolean)
        ? { met: true, feedback: 'Both cars got a green light within 3 seconds.' }
        : { met: false, feedback: `The car at ${served[0] ? 40 : 10}s did not get a green light within 3 seconds.`, hint: 'Check car_waiting() every second inside the loop.' },
      order: bp.length >= 5 && !problem
        ? { met: true, feedback: 'Every change follows the UK sequence.' }
        : { met: false, feedback: problem ?? 'The full sequence was not shown when a car arrived.', misconception: problem ? 'sequence-order' : undefined },
      select: busy.features?.selection
        ? { met: true, feedback: 'An if statement checks the sensor.' }
        : { met: false, feedback: 'No if statement was found.', misconception: 'no-selection' },
      tested: !err
        ? { met: true, feedback: 'Both scenarios ran to the end.' }
        : { met: false, feedback: err, hint: 'Read the error line number and fix that line first.' },
    });
  },
});

export const CODE_ACTIVITIES = [
  { def: TRAFFIC_SEQUENCE, tests: SEQUENCE_TESTS, slug: 'sequence' },
  { def: TRAFFIC_SENSOR, tests: SENSOR_TESTS, slug: 'sensor' },
];
