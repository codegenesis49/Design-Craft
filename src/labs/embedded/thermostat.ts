// Embedded Systems Lab: a programmable room thermostat. The pupil identifies
// its inputs, processes and outputs and configures its behaviour; the shared
// engine simulates a winter day and the marker reads the trace.
import { register, sumCriteria } from '../core/activity';
import { run, type World } from '../core/sim';

export type Role = 'input' | 'process' | 'output';

export const PARTS: { id: string; label: string; role: Role }[] = [
  { id: 'sensor', label: 'Temperature sensor (thermistor)', role: 'input' },
  { id: 'buttons', label: 'Up and down buttons', role: 'input' },
  { id: 'compare', label: 'Compare the reading with the target', role: 'process' },
  { id: 'schedule', label: 'Choose day or night target from the clock', role: 'process' },
  { id: 'relay', label: 'Boiler relay (heating on or off)', role: 'output' },
  { id: 'display', label: 'LCD display', role: 'output' },
];

export const PURPOSE = {
  question: 'Why is a thermostat an example of an embedded system?',
  options: [
    'It is a computer inside a larger device that does one dedicated job.',
    'It can run any program the user installs, like a laptop.',
    'It needs a network connection to the internet to work.',
    'It has a large hard drive to store data.',
  ],
  answer: 0,
};

export type ThermostatConfig = {
  ipo: Record<string, Role | ''>;
  dayTarget: number;
  nightTarget: number;
  /** Switching margin either side of the target (hysteresis), °C. */
  band: number;
  dayStart: number; // hour
  nightStart: number; // hour
  purpose: number | null;
};

export type Room = { temp: number };
export type Heater = { heating: boolean };

const DAY = 24 * 3600;
export const DT = 60;
export const outside = (t: number) => 5 - 3 * Math.cos(((t / 3600 - 4) / 24) * 2 * Math.PI);

export const roomWorld: World<Room, Heater> = {
  initial: () => ({ temp: 15 }),
  sense: (s, t) => ({ temperature: Math.round(s.temp * 10) / 10, hour: (t / 3600) % 24 }),
  step: (s, a, dt, t) => ({
    // Heater adds heat; the house loses heat to the outside.
    temp: s.temp + (dt / 3600) * ((a.heating ? 10 : 0) - 0.35 * (s.temp - outside(t))),
  }),
};

export function controller(c: ThermostatConfig) {
  return (sensors: Record<string, number | boolean>, _t: number, prev: Heater): Heater => {
    const hour = sensors.hour as number;
    const day = c.dayStart <= c.nightStart ? hour >= c.dayStart && hour < c.nightStart : hour >= c.dayStart || hour < c.nightStart;
    const target = day ? c.dayTarget : c.nightTarget;
    const temp = sensors.temperature as number;
    if (temp < target - c.band) return { heating: true };
    if (temp > target + c.band) return { heating: false };
    return prev;
  };
}

export function simulate(c: ThermostatConfig) {
  return run<Room, Heater>({
    world: roomWorld,
    controller: controller(c),
    initialActuators: { heating: false },
    dt: DT,
    duration: DAY,
    describe: (_k, v) => (v ? 'Heating switched ON' : 'Heating switched OFF'),
  });
}

const criteria = [
  { id: 'ipo', label: 'Inputs, processes and outputs are identified correctly', marks: 2, objective: 'j277-1.1.emb-ipo' },
  { id: 'comfort', label: 'From 07:30 to 22:00 the room stays between 19 °C and 22 °C', marks: 1, objective: 'j277-1.1.emb-ipo' },
  { id: 'night', label: 'Between 23:00 and 06:00 the room is kept at 18 °C or below to save energy', marks: 1, objective: 'j277-1.1.emb-ipo' },
  { id: 'wear', label: 'The heating never switches on more than 4 times in an hour', marks: 1, objective: 'j277-1.1.emb-ipo' },
  { id: 'purpose', label: 'Explain why the thermostat is an embedded system', marks: 1, objective: 'j277-1.1.emb-purpose' },
];

export const THERMOSTAT = register<ThermostatConfig>({
  id: 'embedded.thermostat',
  version: 1,
  lab: 'embedded',
  title: 'Keep it cosy: smart thermostat',
  summary: 'Identify the parts of a thermostat, then configure it to keep a home warm without wasting energy.',
  requirements: [
    'Sort each part of the thermostat into input, process or output.',
    'Keep the living room between 19 °C and 22 °C from 07:30 to 22:00 on a cold day.',
    'Let the house cool to 18 °C or below overnight (23:00 to 06:00).',
    'Avoid switching the boiler on and off rapidly: no more than 4 switch-ons in any hour.',
  ],
  objectives: ['j277-1.1.emb-ipo', 'j277-1.1.emb-purpose'],
  allowed: ['Day target', 'Night target', 'Switching margin', 'Day and night start times'],
  criteria,
  defaultMode: 'guided',
  defaultFeedback: 'full',
  initial: () => ({ ipo: Object.fromEntries(PARTS.map((p) => [p.id, ''])), dayTarget: 24, nightTarget: 24, band: 0, dayStart: 7, nightStart: 22, purpose: null }),
  route: '/systemscraft/embedded/thermostat',
  estimatedMinutes: 15,
  mark: (c) => {
    const right = PARTS.filter((p) => c.ipo[p.id] === p.role);
    const wrong = PARTS.filter((p) => c.ipo[p.id] && c.ipo[p.id] !== p.role);
    const { frames } = simulate(c);
    const hourOf = (t: number) => (t / 3600) % 24;
    const day = frames.filter((f) => hourOf(f.t) >= 7.5 && hourOf(f.t) < 22);
    const outside = day.filter((f) => f.state.temp < 19 - 0.05 || f.state.temp > 22 + 0.05);
    const night = frames.filter((f) => hourOf(f.t) >= 23 || hourOf(f.t) < 6);
    const warmNight = night.filter((f) => f.state.temp > 18.05);
    const ons: number[] = [];
    frames.forEach((f, i) => i > 0 && f.actuators.heating && !frames[i - 1].actuators.heating && ons.push(f.t));
    let worst = 0;
    for (const t of ons) worst = Math.max(worst, ons.filter((u) => u >= t && u < t + 3600).length);
    const first = outside[0];
    return sumCriteria(criteria, {
      ipo: right.length === PARTS.length
        ? { met: true, feedback: 'All six parts are in the right group.' }
        : {
            met: false,
            feedback: wrong.length ? `Check: ${wrong.map((w) => w.label).join('; ')}.` : `${PARTS.length - right.length} parts are not sorted yet.`,
            hint: 'Inputs bring data in, processes make decisions, outputs act on the world.',
            misconception: !wrong.length ? undefined : wrong.some((w) => w.role === 'process') ? 'process-as-device' : 'ipo-confusion',
          },
      comfort: outside.length === 0
        ? { met: true, feedback: 'The room stayed comfortable all day.' }
        : {
            met: false,
            feedback: `At ${String(Math.floor(hourOf(first.t))).padStart(2, '0')}:${String(Math.floor((hourOf(first.t) % 1) * 60)).padStart(2, '0')} the room was ${first.state.temp.toFixed(1)} °C.`,
            hint: first.state.temp > 22 ? 'Lower the day target or the margin so the room does not overheat.' : 'Raise the day target, or start the day setting earlier so the room warms up in time.',
          },
      night: warmNight.length === 0
        ? { met: true, feedback: 'The house cooled overnight, saving energy.' }
        : { met: false, feedback: `Overnight the room was kept at up to ${Math.max(...warmNight.map((f) => f.state.temp)).toFixed(1)} °C.`, hint: 'Set a lower night target.', misconception: 'no-setback' },
      wear: worst <= 4 && ons.length > 0
        ? { met: true, feedback: `At most ${worst} switch-on${worst === 1 ? '' : 's'} in any hour.` }
        : { met: false, feedback: ons.length ? `The heating switched on ${worst} times within one hour.` : 'The heating never switched on.', hint: 'A switching margin (for example 0.5 °C) stops the boiler flicking on and off.', misconception: 'no-hysteresis' },
      purpose: c.purpose === PURPOSE.answer
        ? { met: true, feedback: 'Correct: it is a dedicated computer built into a larger system.' }
        : { met: false, feedback: c.purpose === null ? 'Not answered.' : 'Not quite. Think about how many different jobs it is designed to do.', misconception: 'embedded-general-purpose' },
    });
  },
});
