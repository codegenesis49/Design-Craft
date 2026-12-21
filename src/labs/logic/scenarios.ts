// LogicCraft scenario activities. Each is a registered activity: the same
// definition is used standalone, in missions and inside assignments.
// Marking is by logical equivalence over every input combination, so any
// correct circuit passes, not just the model layout.
import { register, sumCriteria, type ActivityDefinition } from '../core/activity';
import {
  circuitInputs,
  combinations,
  comboKey,
  COMPONENTS,
  dependsOn,
  evaluate,
  outputsOf,
  type Circuit,
} from './model';

export type PaletteItem = { type: string; var?: string; label?: string };

export type LogicArtefact = {
  circuit: Circuit;
  /** Input combinations the pupil has tried (keys like "10"). */
  tested: string[];
};

export type LogicScenario = {
  id: string;
  scene: 'streetlight' | 'alarm' | 'door' | 'machine' | 'greenhouse';
  variables: { id: string; label: string; on: string; off: string }[];
  output: { type: string; label: string; on: string; off: string };
  expected: (v: Record<string, boolean>) => boolean;
  palette: PaletteItem[];
  /** Shown in demonstration mode only. */
  model: string;
  activity: ActivityDefinition<LogicArtefact>;
};

function markLogic(
  s: Omit<LogicScenario, 'activity'>,
  criteria: ActivityDefinition['criteria'],
) {
  return (a: LogicArtefact) => {
    const vars = s.variables.map((v) => v.id);
    const outs = outputsOf(a.circuit).filter((n) => n.type === s.output.type);
    const present = new Set(circuitInputs(a.circuit).map((v) => v.id));
    const target = outs[0];
    const rows = combinations(vars);
    const wrong: string[] = [];
    let onCorrect = true;
    let offCorrect = true;
    for (const row of rows) {
      const want = s.expected(row);
      const got = target ? !!evaluate(a.circuit, row).out[target.id] : false;
      if (got !== want) {
        if (want) onCorrect = false;
        else offCorrect = false;
        const words = s.variables.map((v) => (row[v.id] ? v.on : v.off)).join(', ');
        wrong.push(`${words}: the ${s.output.label.toLowerCase()} is ${got ? s.output.on : s.output.off} but should be ${want ? s.output.on : s.output.off}`);
      }
    }
    const missing = s.variables.filter((v) => !present.has(v.id));
    const unused = target
      ? s.variables.filter((v) => present.has(v.id) && !dependsOn(a.circuit, target.id, v.id, vars))
      : s.variables;
    const testedAll = rows.every((r) => a.tested.includes(comboKey(vars, r)));
    const untested = rows.length - rows.filter((r) => a.tested.includes(comboKey(vars, r))).length;

    // Misconception tags for teacher reports.
    let misconception: string | undefined;
    if (target && wrong.length) {
      const asOr = rows.every((r) => !!evaluate(a.circuit, r).out[target.id] === vars.some((v) => r[v]));
      const always = rows.every((r) => !!evaluate(a.circuit, r).out[target.id]);
      misconception = always ? 'output-always-on' : asOr && vars.length === 2 ? 'and-or-confusion' : 'incorrect-logic';
    }

    return sumCriteria(criteria, {
      connected: target && missing.length === 0 && unused.length === 0
        ? { met: true, feedback: `Every required input affects the ${s.output.label.toLowerCase()}.` }
        : {
            met: false,
            feedback: !target
              ? `There is no ${s.output.label.toLowerCase()} in the circuit.`
              : missing.length
                ? `The circuit does not use: ${missing.map((m) => m.label).join(', ')}.`
                : `${unused.map((m) => m.label).join(', ')} is placed but does not change the ${s.output.label.toLowerCase()}. Check its wire reaches a gate.`,
            hint: 'Drag each sensor from the toolbox and wire its output to a gate input.',
            misconception: 'input-not-connected',
          },
      on: onCorrect && target
        ? { met: true, feedback: `The ${s.output.label.toLowerCase()} switches ${s.output.on} in exactly the right conditions.` }
        : { met: false, feedback: wrong.filter((w) => w.includes(`should be ${s.output.on}`)).join('. ') || 'Not connected yet.', hint: 'Look at the rows where the output should be 1. Which gate is 1 only then?', misconception },
      off: offCorrect && target
        ? { met: true, feedback: `The ${s.output.label.toLowerCase()} stays ${s.output.off} in every other situation.` }
        : { met: false, feedback: wrong.filter((w) => w.includes(`should be ${s.output.off}`)).join('. ') || 'Not connected yet.', hint: misconception === 'and-or-confusion' ? 'OR is 1 when either input is 1. Which gate needs both?' : 'Toggle each input and watch which wire lights up first when it should not.', misconception },
      tested: testedAll
        ? { met: true, feedback: `You tested all ${rows.length} input combinations.` }
        : { met: false, feedback: `${untested} of ${rows.length} input combinations have not been tested yet.`, hint: 'Use the truth table: press Test on every row.' },
    });
  };
}

function scenario(
  s: Omit<LogicScenario, 'activity'> & {
    title: string;
    summary: string;
    requirements: string[];
    objectives: string[];
  },
): LogicScenario {
  const out = s.output.label.toLowerCase();
  const criteria = [
    { id: 'connected', label: 'Every required sensor or switch is used', marks: 1, objective: s.objectives[0] },
    { id: 'on', label: `The ${out} is ${s.output.on} when it should be`, marks: 1, objective: s.objectives[1] ?? s.objectives[0] },
    { id: 'off', label: `The ${out} stays ${s.output.off} in every other case`, marks: 1, objective: s.objectives[1] ?? s.objectives[0] },
    { id: 'tested', label: 'Every input combination was tested', marks: 1, objective: s.objectives[2] ?? s.objectives[0] },
  ];
  const activity = register<LogicArtefact>({
    id: `logic.${s.id}`,
    version: 1,
    lab: 'logiccraft',
    title: s.title,
    summary: s.summary,
    requirements: s.requirements,
    objectives: s.objectives,
    allowed: s.palette.map((p) => p.label ?? COMPONENTS[p.type].label),
    criteria,
    defaultMode: 'guided',
    defaultFeedback: 'full',
    initial: () => ({ circuit: { nodes: [], wires: [] }, tested: [] }),
    mark: markLogic(s, criteria),
    route: `/systemscraft/logic/${s.id}`,
    estimatedMinutes: 10,
  });
  return { ...s, activity };
}

const OBJ = ['j277-2.4.gates', 'j277-2.4.combine', 'j277-2.4.truth'];

export const SCENARIOS: LogicScenario[] = [
  scenario({
    id: 'streetlight',
    scene: 'streetlight',
    title: 'Smart streetlight',
    summary: 'Light the street only when it is dark and something moves.',
    requirements: [
      'The streetlight must switch on only when it is dark AND movement is detected.',
      'In daylight the light stays off, even when something moves.',
      'Test every combination of the two sensors.',
    ],
    objectives: OBJ,
    variables: [
      { id: 'dark', label: 'Darkness sensor', on: 'dark', off: 'daylight' },
      { id: 'motion', label: 'Motion sensor', on: 'movement', off: 'no movement' },
    ],
    output: { type: 'lamp', label: 'Streetlight', on: 'on', off: 'off' },
    expected: (v) => v.dark && v.motion,
    palette: [{ type: 'ldr' }, { type: 'pir' }, { type: 'and' }, { type: 'or' }, { type: 'not' }, { type: 'lamp', label: 'Streetlight' }],
    model: 'Streetlight = Dark AND Motion',
  }),
  scenario({
    id: 'alarm',
    scene: 'alarm',
    title: 'Home security alarm',
    summary: 'Sound the alarm when it is set and a window opens or someone moves.',
    requirements: [
      'The alarm sounds only when the alarm is set.',
      'When set, it sounds if a window is opened OR movement is detected.',
      'Test all eight combinations.',
    ],
    objectives: OBJ,
    variables: [
      { id: 'armed', label: 'Alarm set switch', on: 'alarm set', off: 'alarm not set' },
      { id: 'open', label: 'Window sensor', on: 'window open', off: 'window closed' },
      { id: 'motion', label: 'Motion sensor', on: 'movement', off: 'no movement' },
    ],
    output: { type: 'buzzer', label: 'Alarm', on: 'sounding', off: 'silent' },
    expected: (v) => v.armed && (v.open || v.motion),
    palette: [{ type: 'armed' }, { type: 'window' }, { type: 'pir' }, { type: 'and' }, { type: 'or' }, { type: 'not' }, { type: 'buzzer' }],
    model: 'Alarm = Set AND (Window OR Motion)',
  }),
  scenario({
    id: 'door',
    scene: 'door',
    title: 'Automatic shop door',
    summary: 'Open the door when a customer is near, unless the shop is locked.',
    requirements: [
      'The door opens when the proximity sensor detects a person.',
      'When the night lock switch is on, the door never opens.',
      'Test all four combinations.',
    ],
    objectives: OBJ,
    variables: [
      { id: 'near', label: 'Proximity sensor', on: 'person near', off: 'nobody near' },
      { id: 'locked', label: 'Night lock switch', on: 'locked', off: 'unlocked' },
    ],
    output: { type: 'door', label: 'Door', on: 'open', off: 'closed' },
    expected: (v) => v.near && !v.locked,
    palette: [{ type: 'proximity' }, { type: 'switch', var: 'locked', label: 'Night lock switch' }, { type: 'and' }, { type: 'or' }, { type: 'not' }, { type: 'door' }],
    model: 'Door = Near AND NOT Locked',
  }),
  scenario({
    id: 'machine',
    scene: 'machine',
    title: 'Two-key safety press',
    summary: 'A workshop press may only run when two authorised keys are turned.',
    requirements: [
      'The motor runs only when key A AND key B are both turned.',
      'One key on its own must never start the motor.',
      'Test all four combinations.',
    ],
    objectives: OBJ,
    variables: [
      { id: 'keyA', label: 'Key switch A', on: 'key A on', off: 'key A off' },
      { id: 'keyB', label: 'Key switch B', on: 'key B on', off: 'key B off' },
    ],
    output: { type: 'motor', label: 'Motor', on: 'running', off: 'stopped' },
    expected: (v) => v.keyA && v.keyB,
    palette: [{ type: 'switch', var: 'keyA', label: 'Key switch A' }, { type: 'switch', var: 'keyB', label: 'Key switch B' }, { type: 'and' }, { type: 'or' }, { type: 'not' }, { type: 'motor' }],
    model: 'Motor = A AND B',
  }),
  scenario({
    id: 'greenhouse',
    scene: 'greenhouse',
    title: 'Greenhouse roof vent',
    summary: 'Open the vent when it is too hot, but keep it shut in the rain.',
    requirements: [
      'The vent opens when the temperature sensor reports it is too hot.',
      'If it is raining, the vent stays closed.',
      'Test all four combinations.',
    ],
    objectives: OBJ,
    variables: [
      { id: 'hot', label: 'Temperature sensor', on: 'too hot', off: 'cool' },
      { id: 'rain', label: 'Rain sensor', on: 'raining', off: 'dry' },
    ],
    output: { type: 'vent', label: 'Vent', on: 'open', off: 'closed' },
    expected: (v) => v.hot && !v.rain,
    palette: [{ type: 'thermo' }, { type: 'rain' }, { type: 'and' }, { type: 'or' }, { type: 'not' }, { type: 'vent' }],
    model: 'Vent = Hot AND NOT Rain',
  }),
];

export const scenarioById = (id: string) => SCENARIOS.find((s) => s.id === id);
