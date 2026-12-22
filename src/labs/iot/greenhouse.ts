// IoTCraft: a connected greenhouse. Pupils place sensors and actuators from
// the tray, connect them to the hub, write automation rules and secure the
// system. The shared engine simulates a summer day.
import { register, sumCriteria } from '../core/activity';
import { run, type World as SimWorld } from '../core/sim';
import { controllerFor, nameOf, normalise, spotOf, typeOf, usableIn, type DeviceType, type IoTDesign, type Legacy, type Spot, type World } from './engine';

const Q = Math.PI / 2;

export const GREENHOUSE_DEVICES: DeviceType[] = [
  { type: 'temp-sensor', label: 'Temperature sensor', kind: 'sensor', what: 'Measures how warm the air around it is.', mounts: ['hang', 'outside'], connects: true, sensor: { type: 'number', unit: ' °C', min: 10, max: 40, start: 26 } },
  { type: 'soil-sensor', label: 'Soil moisture sensor', kind: 'sensor', what: 'Pushed into the soil, it measures how wet the soil is.', mounts: ['soil'], connects: true, sensor: { type: 'number', unit: ' %', min: 0, max: 100, start: 40 } },
  { type: 'light-sensor', label: 'Light sensor', kind: 'sensor', what: 'Measures how bright the sun is.', mounts: ['hang', 'roof', 'outside'], connects: true, sensor: { type: 'number', unit: ' %', min: 0, max: 100, start: 50 } },
  { type: 'humidity-sensor', label: 'Humidity sensor', kind: 'sensor', what: 'Measures how damp the air is.', mounts: ['hang'], connects: true, sensor: { type: 'number', unit: ' %', min: 0, max: 100, start: 60 } },
  { type: 'vent-motor', label: 'Roof vent motor', kind: 'actuator', what: 'Opens the roof vent to let hot air out.', mounts: ['vent'], connects: true, max: 1, actuator: { on: 'open the roof vent', off: 'close the roof vent' } },
  { type: 'water-pump', label: 'Water pump', kind: 'actuator', what: 'Pumps water from the tank through drip pipes.', mounts: ['tank'], connects: true, max: 1, actuator: { on: 'start the water pump', off: 'stop the water pump' } },
  { type: 'fan', label: 'Fan', kind: 'actuator', what: 'Moves air around. It cools a little.', mounts: ['post'], connects: true, actuator: { on: 'switch {name} on', off: 'switch {name} off' } },
  { type: 'grow-light', label: 'Grow light', kind: 'actuator', what: 'Gives plants extra light on dark days.', mounts: ['roof'], connects: true, actuator: { on: 'switch {name} on', off: 'switch {name} off' } },
  { type: 'gateway', label: 'Wi-Fi gateway', kind: 'network', what: 'Connects the hub to the internet.', mounts: ['post', 'outside'], connects: true, max: 1 },
  { type: 'dashboard', label: 'Cloud dashboard', kind: 'cloud', what: 'Keeps readings online and shows them on a phone.', mounts: [], connects: false, max: 1 },
];

export const GREENHOUSE_ROOMS: Record<string, string> = { inside: 'Greenhouse', outside: 'Garden outside' };

export const GREENHOUSE_SPOTS: Spot[] = [
  { id: 'gh-hang-1', room: 'inside', mount: 'hang', at: [-0.8, 1.9, 0] },
  { id: 'gh-hang-2', room: 'inside', mount: 'hang', at: [1.8, 1.9, 0] },
  { id: 'gh-roof', room: 'inside', mount: 'roof', at: [3.2, 2.4, -2.35] },
  { id: 'gh-roof-2', room: 'inside', mount: 'roof', at: [-2.4, 3.3, 0] },
  { id: 'gh-bed-1', room: 'inside', mount: 'soil', at: [1.6, 0.42, 1.25] },
  { id: 'gh-bed-2', room: 'inside', mount: 'soil', at: [-1.5, 0.42, -1.25] },
  { id: 'gh-vent', room: 'inside', mount: 'vent', at: [0, 3.55, -0.9] },
  { id: 'gh-tank', room: 'inside', mount: 'tank', at: [-3.3, 0.66, -1.6] },
  { id: 'gh-post', room: 'inside', mount: 'post', at: [3.86, 1.6, 1.6], rotY: -Q },
  { id: 'gh-post-2', room: 'inside', mount: 'post', at: [-3.86, 1.6, -0.3], rotY: Q },
  { id: 'gh-outside', room: 'outside', mount: 'outside', at: [5.6, 1.6, 2.6] },
];

export const GREENHOUSE_WORLD: World = { catalogue: GREENHOUSE_DEVICES, spots: GREENHOUSE_SPOTS, rooms: GREENHOUSE_ROOMS };

/** Saves from the first version, which had one fixed place for each device. */
export const GREENHOUSE_LEGACY: Legacy = {
  temp: { type: 'temp-sensor', spot: 'gh-hang-1' },
  soil: { type: 'soil-sensor', spot: 'gh-bed-1' },
  light: { type: 'light-sensor', spot: 'gh-roof' },
  vent: { type: 'vent-motor', spot: 'gh-vent' },
  pump: { type: 'water-pump', spot: 'gh-tank' },
  gateway: { type: 'gateway', spot: 'gh-outside' },
  dashboard: { type: 'dashboard' },
};

export type Pillar = 'people' | 'process' | 'data' | 'things';
export const PILLAR_ITEMS: { id: string; label: string; pillar: Pillar }[] = [
  { id: 'gardener', label: 'The gardener who gets an alert on their phone', pillar: 'people' },
  { id: 'rule', label: 'Watering automatically whenever the soil is dry', pillar: 'process' },
  { id: 'readings', label: 'Soil moisture readings sent every minute', pillar: 'data' },
  { id: 'pump', label: 'The water pump', pillar: 'things' },
];

/** Older code and tests call the design by this name. */
export type GreenhouseDesign = IoTDesign;

export type Air = { temp: number; soil: number; water: number };

const DAY = 24 * 3600;
export const hourOf = (t: number) => (t / 3600) % 24;
export const sun = (t: number) => Math.max(0, Math.sin((Math.PI * (hourOf(t) - 6)) / 14));
export const outsideTemp = (t: number) => 14 + 7 * Math.sin((Math.PI * (hourOf(t) - 9)) / 12);
export const humidity = (s: Air) => Math.max(20, Math.min(95, 40 + s.soil * 0.45 - (s.temp - 20) * 1.2));

/** Which kinds of actuator are on. */
export function running(d: IoTDesign, a: Record<string, boolean>) {
  const on = (type: string) => d.devices.some((p) => p.type === type && a[p.id]);
  return { vent: on('vent-motor'), pump: on('water-pump'), fan: on('fan'), grow: on('grow-light') };
}

function world(d: IoTDesign): SimWorld<Air, Record<string, boolean>> {
  return {
    initial: () => ({ temp: 14, soil: 55, water: 0 }),
    sense: (s, t) => {
      const out: Record<string, number | boolean> = {};
      for (const p of d.devices) {
        const spot = spotOf(GREENHOUSE_WORLD, p);
        if (!spot) continue;
        const outside = spot.room === 'outside';
        if (p.type === 'temp-sensor') out[p.id] = Math.round((outside ? outsideTemp(t) : s.temp) * 10) / 10;
        if (p.type === 'soil-sensor') out[p.id] = Math.round(s.soil);
        if (p.type === 'light-sensor') out[p.id] = Math.round(sun(t) * 100);
        if (p.type === 'humidity-sensor') out[p.id] = Math.round(humidity(s));
      }
      return out;
    },
    step: (s, a, dt, t) => {
      const h = dt / 3600;
      const r = running(d, a);
      const temp = s.temp + h * (14 * sun(t) - ((r.vent ? 1.6 : 0.3) + (r.fan ? 0.3 : 0)) * (s.temp - outsideTemp(t)));
      const dry = 1.4 + 0.18 * Math.max(0, s.temp - 15);
      const soil = Math.max(0, Math.min(100, s.soil + h * ((r.pump ? 32 : 0) - dry)));
      return { temp, soil, water: s.water + (r.pump ? h * 120 : 0) };
    },
  };
}

export function simulate(raw: IoTDesign) {
  const d = normalise(raw, GREENHOUSE_LEGACY);
  const initial = Object.fromEntries(d.devices.filter((p) => typeOf(GREENHOUSE_WORLD, d, p.id)?.actuator).map((p) => [p.id, false]));
  return run<Air, Record<string, boolean>>({
    world: world(d),
    controller: controllerFor(GREENHOUSE_WORLD, d),
    initialActuators: initial,
    dt: 60,
    duration: DAY,
    describe: (k, v) => {
      const p = d.devices.find((x) => x.id === k);
      if (p?.type === 'vent-motor') return `Roof vent ${v ? 'opened' : 'closed'}`;
      if (p?.type === 'water-pump') return `Water pump ${v ? 'started' : 'stopped'}`;
      return `${nameOf(GREENHOUSE_WORLD, d, k)} switched ${v ? 'on' : 'off'}`;
    },
  });
}

const criteria = [
  { id: 'built', label: 'A temperature sensor inside, a soil moisture sensor in a bed, the roof vent motor and the water pump are placed and connected', marks: 1, objective: 'j836-ta6.automation' },
  { id: 'cool', label: 'The greenhouse is above 30 °C for no more than 20 minutes', marks: 1, objective: 'j836-ta6.automation' },
  { id: 'water', label: 'Soil moisture stays between 30 % and 80 % all day', marks: 1, objective: 'j836-ta6.uses' },
  { id: 'efficient', label: 'The pump runs for less than 4 hours in total', marks: 1, objective: 'j836-ta6.uses' },
  { id: 'cloud', label: 'Readings reach the cloud dashboard through the gateway', marks: 1, objective: 'j836-ta6.automation' },
  { id: 'secure', label: 'The default password is replaced and Wi-Fi encryption is on', marks: 1, objective: 'j836-ta5.risk' },
  { id: 'ioe', label: 'Each example is matched to a pillar of the Internet of Everything', marks: 1, objective: 'j836-ta6.ioe-pillars' },
];

const NEEDS = [
  { type: 'temp-sensor', room: 'inside', words: 'a temperature sensor inside the greenhouse' },
  { type: 'soil-sensor', room: 'inside', words: 'a soil moisture sensor in a bed' },
  { type: 'vent-motor', room: 'inside', words: 'the roof vent motor' },
  { type: 'water-pump', room: 'inside', words: 'the water pump on the tank' },
];

export const GREENHOUSE = register<IoTDesign>({
  id: 'iot.greenhouse',
  version: 2,
  lab: 'iot',
  title: 'Automate the greenhouse',
  summary: 'Place sensors and actuators in a greenhouse that ventilates and waters itself, then send its data safely to the cloud.',
  requirements: [
    'Drag the sensors and actuators you need from the tray into the greenhouse and connect each one to the hub.',
    'Write automation rules so the greenhouse stays below 30 °C on a sunny day.',
    'Keep the soil between 30 % and 80 % without running the pump for 4 hours or more.',
    'Send the readings to a cloud dashboard through a gateway, and secure the gateway.',
    'Match each example to a pillar of the Internet of Everything.',
  ],
  objectives: ['j836-ta6.automation', 'j836-ta6.uses', 'j836-ta6.ioe-pillars', 'j836-ta5.risk'],
  allowed: GREENHOUSE_DEVICES.map((d) => d.label),
  criteria,
  defaultMode: 'guided',
  defaultFeedback: 'full',
  initial: () => ({ devices: [], connected: {}, rules: [], security: { password: false, encryption: false }, pillars: {} }),
  route: '/emerging/iot/greenhouse',
  estimatedMinutes: 25,
  mark: (raw) => {
    const d = normalise(raw, GREENHOUSE_LEGACY);
    const problems = NEEDS.map((n) => {
      const all = d.devices.filter((p) => p.type === n.type);
      const here = all.filter((p) => spotOf(GREENHOUSE_WORLD, p)?.room === n.room);
      if (here.some((p) => usableIn(GREENHOUSE_WORLD, d, p.id))) return null;
      if (here.length) return { feedback: `Connect ${n.words} to the hub.`, misconception: 'device-not-connected' };
      if (all.some((p) => spotOf(GREENHOUSE_WORLD, p))) return { feedback: 'Your temperature sensor is outside, so it measures the garden, not the greenhouse.', misconception: 'device-wrong-place' };
      return { feedback: `Add ${n.words}.` };
    }).filter(Boolean) as { feedback: string; misconception?: string }[];
    const { frames } = simulate(d);
    const hot = frames.filter((f) => f.state.temp > 30).length; // minutes
    const peak = Math.max(...frames.map((f) => f.state.temp));
    const dry = frames.find((f) => f.state.soil < 30);
    const wet = frames.find((f) => f.state.soil > 80);
    const pumpMin = frames.filter((f) => running(d, f.actuators).pump).length;
    const gateway = d.devices.some((p) => p.type === 'gateway' && usableIn(GREENHOUSE_WORLD, d, p.id));
    const dashboard = d.devices.some((p) => p.type === 'dashboard');
    const wrong = PILLAR_ITEMS.filter((p) => d.pillars[p.id] !== p.pillar);
    const at = (t: number) => `${String(Math.floor(hourOf(t))).padStart(2, '0')}:${String(Math.floor((hourOf(t) % 1) * 60)).padStart(2, '0')}`;
    return sumCriteria(criteria, {
      built: !problems.length
        ? { met: true, feedback: 'All four devices are in place and online.' }
        : { met: false, feedback: problems.map((p) => p.feedback).join(' '), hint: 'A device does nothing until it is placed and connected to the hub.', misconception: problems.find((p) => p.misconception)?.misconception },
      cool: hot <= 20
        ? { met: true, feedback: `The highest temperature was ${peak.toFixed(1)} °C.` }
        : { met: false, feedback: `It was above 30 °C for ${Math.round(hot / 6) / 10} hours (peak ${peak.toFixed(1)} °C).`, hint: 'Open the vent before it gets too hot, for example when the temperature is above 26 °C, and close it when it cools down.', misconception: d.rules.some((r) => d.devices.find((p) => p.id === r.actuator)?.type === 'vent-motor') ? 'threshold-too-late' : 'no-vent-rule' },
      water: !dry && !wet
        ? { met: true, feedback: 'The soil stayed healthy all day.' }
        : { met: false, feedback: dry ? `At ${at(dry.t)} the soil fell to ${dry.state.soil.toFixed(0)} % and the plants wilted.` : `At ${at(wet!.t)} the soil reached ${wet!.state.soil.toFixed(0)} %, which drowns the roots.`, hint: dry ? 'Start the pump when the soil is below about 40 %.' : 'Add a rule that stops the pump when the soil is wet enough.', misconception: wet ? 'no-off-rule' : undefined },
      efficient: pumpMin < 240 && pumpMin > 0
        ? { met: true, feedback: `The pump ran for ${Math.round(pumpMin)} minutes.` }
        : { met: false, feedback: pumpMin ? `The pump ran for ${Math.round(pumpMin / 6) / 10} hours.` : 'The pump never ran.', hint: 'Stop the pump once the soil reaches about 60 %.' },
      cloud: gateway && dashboard
        ? { met: true, feedback: 'Readings are uploaded every minute.' }
        : { met: false, feedback: !dashboard ? 'There is no cloud dashboard.' : 'The hub cannot reach the internet: place and connect a gateway.', hint: 'IoT devices send data through a gateway to a cloud service.' },
      secure: d.security.password && d.security.encryption
        ? { met: true, feedback: 'The gateway uses its own password and encrypted Wi-Fi.' }
        : { met: false, feedback: !d.security.password ? 'The gateway still uses its default password, which attackers can look up.' : 'Wi-Fi traffic is not encrypted, so readings and commands could be intercepted.', misconception: 'default-credentials' },
      ioe: !wrong.length
        ? { met: true, feedback: 'People, process, data and things are all identified.' }
        : { met: false, feedback: `${wrong.length} example${wrong.length === 1 ? '' : 's'} not matched correctly.`, hint: 'Things are physical devices; data is what they measure; a process is a rule or workflow; people use the results.' },
    });
  },
});
