// IoT Lab: a connected greenhouse. Pupils add sensors, actuators and a
// gateway, connect them to the controller, write automation rules and secure
// the system. The shared engine simulates a summer day.
import { register, sumCriteria } from '../core/activity';
import { run, type World } from '../core/sim';

export type DeviceId = 'temp' | 'soil' | 'light' | 'vent' | 'pump' | 'gateway' | 'dashboard';

export const DEVICES: { id: DeviceId; label: string; kind: 'sensor' | 'actuator' | 'network' | 'cloud'; description: string }[] = [
  { id: 'temp', label: 'Temperature sensor', kind: 'sensor', description: 'Measures the air temperature inside, in °C.' },
  { id: 'soil', label: 'Soil moisture sensor', kind: 'sensor', description: 'Measures how wet the soil is, from 0 to 100 %.' },
  { id: 'light', label: 'Light sensor', kind: 'sensor', description: 'Measures sunlight, from 0 to 100 %.' },
  { id: 'vent', label: 'Roof vent motor', kind: 'actuator', description: 'Opens the roof vent to let hot air out.' },
  { id: 'pump', label: 'Water pump', kind: 'actuator', description: 'Waters the plants through drip pipes.' },
  { id: 'gateway', label: 'Wi-Fi gateway', kind: 'network', description: 'Connects the controller to the internet.' },
  { id: 'dashboard', label: 'Cloud dashboard', kind: 'cloud', description: 'Stores readings online and shows them on a phone.' },
];

export type Sensor = 'temp' | 'soil' | 'light';
export type Actuator = 'vent' | 'pump';
export type Rule = { sensor: Sensor; op: '>' | '<'; value: number; actuator: Actuator; action: 'on' | 'off' };

export type Pillar = 'people' | 'process' | 'data' | 'things';
export const PILLAR_ITEMS: { id: string; label: string; pillar: Pillar }[] = [
  { id: 'gardener', label: 'The gardener who gets an alert on their phone', pillar: 'people' },
  { id: 'rule', label: 'Watering automatically whenever the soil is dry', pillar: 'process' },
  { id: 'readings', label: 'Soil moisture readings sent every minute', pillar: 'data' },
  { id: 'pump', label: 'The water pump', pillar: 'things' },
];

export type GreenhouseDesign = {
  devices: DeviceId[];
  connected: Partial<Record<DeviceId, boolean>>;
  rules: Rule[];
  security: { password: boolean; encryption: boolean };
  pillars: Record<string, Pillar | ''>;
};

export type Air = { temp: number; soil: number; water: number };
export type Outputs = { vent: boolean; pump: boolean };

const DAY = 24 * 3600;
export const hourOf = (t: number) => (t / 3600) % 24;
export const sun = (t: number) => Math.max(0, Math.sin((Math.PI * (hourOf(t) - 6)) / 14));
export const outsideTemp = (t: number) => 14 + 7 * Math.sin((Math.PI * (hourOf(t) - 9)) / 12);

export const greenhouseWorld: World<Air, Outputs> = {
  initial: () => ({ temp: 14, soil: 55, water: 0 }),
  sense: (s, t) => ({ temp: Math.round(s.temp * 10) / 10, soil: Math.round(s.soil), light: Math.round(sun(t) * 100) }),
  step: (s, a, dt, t) => {
    const h = dt / 3600;
    const temp = s.temp + h * (14 * sun(t) - (a.vent ? 1.6 : 0.3) * (s.temp - outsideTemp(t)));
    const dry = 1.4 + 0.18 * Math.max(0, s.temp - 15);
    const soil = Math.max(0, Math.min(100, s.soil + h * ((a.pump ? 32 : 0) - dry)));
    return { temp, soil, water: s.water + (a.pump ? h * 120 : 0) };
  },
};

export const usable = (d: GreenhouseDesign, id: DeviceId) => d.devices.includes(id) && !!d.connected[id];

export function controller(d: GreenhouseDesign) {
  return (sensors: Record<string, number | boolean>, _t: number, prev: Outputs): Outputs => {
    const next = { ...prev };
    for (const r of d.rules) {
      if (!usable(d, r.sensor) || !usable(d, r.actuator)) continue;
      const v = sensors[r.sensor] as number;
      if (r.op === '>' ? v > r.value : v < r.value) next[r.actuator] = r.action === 'on';
    }
    return next;
  };
}

export function simulate(d: GreenhouseDesign) {
  return run<Air, Outputs>({
    world: greenhouseWorld,
    controller: controller(d),
    initialActuators: { vent: false, pump: false },
    dt: 60,
    duration: DAY,
    describe: (k, v) => `${k === 'vent' ? 'Roof vent' : 'Water pump'} ${k === 'vent' ? (v ? 'opened' : 'closed') : v ? 'started' : 'stopped'}`,
  });
}

const criteria = [
  { id: 'built', label: 'Both sensors and both actuators are added and connected to the controller', marks: 1, objective: 'j836-ta6.automation' },
  { id: 'cool', label: 'The greenhouse is above 30 °C for no more than 20 minutes', marks: 1, objective: 'j836-ta6.automation' },
  { id: 'water', label: 'Soil moisture stays between 30 % and 80 % all day', marks: 1, objective: 'j836-ta6.uses' },
  { id: 'efficient', label: 'The pump runs for less than 4 hours in total', marks: 1, objective: 'j836-ta6.uses' },
  { id: 'cloud', label: 'Readings reach the cloud dashboard through the gateway', marks: 1, objective: 'j836-ta6.automation' },
  { id: 'secure', label: 'The default password is replaced and Wi-Fi encryption is on', marks: 1, objective: 'j836-ta5.risk' },
  { id: 'ioe', label: 'Each example is matched to a pillar of the Internet of Everything', marks: 1, objective: 'j836-ta6.ioe-pillars' },
];

export const GREENHOUSE = register<GreenhouseDesign>({
  id: 'iot.greenhouse',
  version: 1,
  lab: 'iot',
  title: 'Automate the greenhouse',
  summary: 'Build a connected greenhouse that ventilates and waters itself, then send its data safely to the cloud.',
  requirements: [
    'Add the sensors and actuators you need and connect each one to the controller.',
    'Write automation rules so the greenhouse stays below 30 °C on a sunny day.',
    'Keep the soil between 30 % and 80 % without running the pump for 4 hours or more.',
    'Send the readings to a cloud dashboard through a gateway, and secure the gateway.',
    'Match each example to a pillar of the Internet of Everything.',
  ],
  objectives: ['j836-ta6.automation', 'j836-ta6.uses', 'j836-ta6.ioe-pillars', 'j836-ta5.risk'],
  allowed: DEVICES.map((d) => d.label),
  criteria,
  defaultMode: 'guided',
  defaultFeedback: 'full',
  initial: () => ({ devices: [], connected: {}, rules: [], security: { password: false, encryption: false }, pillars: {} }),
  route: '/emerging/iot/greenhouse',
  estimatedMinutes: 25,
  mark: (d) => {
    const need: DeviceId[] = ['temp', 'soil', 'vent', 'pump'];
    const missing = need.filter((n) => !d.devices.includes(n));
    const offline = need.filter((n) => d.devices.includes(n) && !d.connected[n]);
    const { frames } = simulate(d);
    const hot = frames.filter((f) => f.state.temp > 30).length; // minutes
    const peak = Math.max(...frames.map((f) => f.state.temp));
    const dry = frames.find((f) => f.state.soil < 30);
    const wet = frames.find((f) => f.state.soil > 80);
    const pumpMin = frames.filter((f) => f.actuators.pump).length;
    const cloud = usable(d, 'gateway') && d.devices.includes('dashboard');
    const wrong = PILLAR_ITEMS.filter((p) => d.pillars[p.id] !== p.pillar);
    const at = (t: number) => `${String(Math.floor(hourOf(t))).padStart(2, '0')}:${String(Math.floor((hourOf(t) % 1) * 60)).padStart(2, '0')}`;
    const label = (id: DeviceId) => DEVICES.find((x) => x.id === id)!.label;
    return sumCriteria(criteria, {
      built: !missing.length && !offline.length
        ? { met: true, feedback: 'All four devices are online.' }
        : { met: false, feedback: missing.length ? `Missing: ${missing.map(label).join(', ')}.` : `Not connected: ${offline.map(label).join(', ')}.`, hint: 'A device does nothing until it is connected to the controller.', misconception: offline.length ? 'device-not-connected' : undefined },
      cool: hot <= 20
        ? { met: true, feedback: `The highest temperature was ${peak.toFixed(1)} °C.` }
        : { met: false, feedback: `It was above 30 °C for ${Math.round(hot / 6) / 10} hours (peak ${peak.toFixed(1)} °C).`, hint: 'Open the vent before it gets too hot, for example when the temperature is above 26 °C, and close it when it cools down.', misconception: d.rules.some((r) => r.actuator === 'vent') ? 'threshold-too-late' : 'no-vent-rule' },
      water: !dry && !wet
        ? { met: true, feedback: 'The soil stayed healthy all day.' }
        : { met: false, feedback: dry ? `At ${at(dry.t)} the soil fell to ${dry.state.soil.toFixed(0)} % and the plants wilted.` : `At ${at(wet!.t)} the soil reached ${wet!.state.soil.toFixed(0)} %, which drowns the roots.`, hint: dry ? 'Start the pump when the soil is below about 40 %.' : 'Add a rule that stops the pump when the soil is wet enough.', misconception: wet ? 'no-off-rule' : undefined },
      efficient: pumpMin < 240 && pumpMin > 0
        ? { met: true, feedback: `The pump ran for ${Math.round(pumpMin)} minutes.` }
        : { met: false, feedback: pumpMin ? `The pump ran for ${Math.round(pumpMin / 6) / 10} hours.` : 'The pump never ran.', hint: 'Stop the pump once the soil reaches about 60 %.' },
      cloud: cloud
        ? { met: true, feedback: 'Readings are uploaded every minute.' }
        : { met: false, feedback: !d.devices.includes('dashboard') ? 'There is no cloud dashboard.' : 'The controller cannot reach the internet: add and connect a gateway.', hint: 'IoT devices send data through a gateway to a cloud service.' },
      secure: d.security.password && d.security.encryption
        ? { met: true, feedback: 'The gateway uses its own password and encrypted Wi-Fi.' }
        : { met: false, feedback: !d.security.password ? 'The gateway still uses its default password, which attackers can look up.' : 'Wi-Fi traffic is not encrypted, so readings and commands could be intercepted.', misconception: 'default-credentials' },
      ioe: !wrong.length
        ? { met: true, feedback: 'People, process, data and things are all identified.' }
        : { met: false, feedback: `${wrong.length} example${wrong.length === 1 ? '' : 's'} not matched correctly.`, hint: 'Things are physical devices; data is what they measure; a process is a rule or workflow; people use the results.' },
    });
  },
});
