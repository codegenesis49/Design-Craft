// IoTCraft: a smart home. Sam moves around the house during a winter day and
// a parcel is delivered while nobody is in. Pupils choose real smart devices
// from the tray, place them in the rooms where they are needed, automate the
// hall light and the heating, and send a phone alert when the door opens.
import { register, sumCriteria } from '../core/activity';
import { clock, run, type World as SimWorld } from '../core/sim';
import {
  controllerFor,
  nameOf,
  normalise,
  spotOf,
  typeOf,
  usableIn,
  type DeviceType,
  type IoTDesign,
  type Legacy,
  type PillarItem,
  type Spot,
  type World,
} from './engine';

const Q = Math.PI / 2;

export const HOME_DEVICES: DeviceType[] = [
  { type: 'motion-sensor', label: 'Motion sensor', kind: 'sensor', what: 'Notices people moving in the room it is in.', mounts: ['wall', 'ceiling'], connects: true, sensor: { type: 'yesno', yes: 'detects motion', no: 'detects nothing', short: ['Motion', 'Still'] } },
  { type: 'door-sensor', label: 'Door sensor', kind: 'sensor', what: 'Two small magnets that notice when a door or window opens.', mounts: ['door', 'window'], connects: true, sensor: { type: 'yesno', yes: 'senses it open', no: 'senses it shut', short: ['Open', 'Shut'] } },
  { type: 'temp-sensor', label: 'Temperature sensor', kind: 'sensor', what: 'Measures how warm the room it is in is.', mounts: ['wall'], connects: true, sensor: { type: 'number', unit: ' °C', min: 5, max: 30, start: 19 } },
  { type: 'doorbell', label: 'Video doorbell', kind: 'sensor', what: 'A camera by the front door that notices visitors.', mounts: ['bell'], connects: true, max: 1, sensor: { type: 'yesno', yes: 'sees someone at the door', no: 'sees nobody at the door', short: ['Visitor', 'Nobody'] } },
  { type: 'camera', label: 'Security camera', kind: 'sensor', what: 'Watches a room or the porch and notices people.', mounts: ['wall', 'porch'], connects: true, sensor: { type: 'yesno', yes: 'sees someone', no: 'sees nobody', short: ['Person', 'Clear'] } },
  { type: 'smoke-alarm', label: 'Smoke alarm', kind: 'sensor', what: 'Notices smoke from a fire.', mounts: ['ceiling'], connects: true, sensor: { type: 'yesno', yes: 'detects smoke', no: 'detects no smoke', short: ['Smoke!', 'Clear'] } },
  { type: 'smart-fridge', label: 'Smart fridge', kind: 'sensor', what: 'A fridge that reports when its door is left open.', mounts: ['fridge'], connects: true, max: 1, sensor: { type: 'yesno', yes: 'reports its door open', no: 'reports its door shut', short: ['Door open', 'Door shut'] } },
  { type: 'smart-bulb', label: 'Smart bulb', kind: 'actuator', what: 'A ceiling light the hub can switch on and off.', mounts: ['light'], connects: true, actuator: { on: 'switch {name} on', off: 'switch {name} off' } },
  { type: 'radiator-valve', label: 'Smart radiator valve', kind: 'actuator', what: 'Fits on a radiator and turns its heat on or off.', mounts: ['radiator'], connects: true, actuator: { on: 'turn on the heat with {name}', off: 'turn off the heat with {name}' } },
  { type: 'smart-plug', label: 'Smart plug', kind: 'actuator', what: 'Goes in a socket and switches whatever is plugged into it.', mounts: ['socket'], connects: true, actuator: { on: 'switch {name} on', off: 'switch {name} off' } },
  { type: 'smart-speaker', label: 'Smart speaker', kind: 'actuator', what: 'Plays a chime or a spoken message.', mounts: ['surface'], connects: true, actuator: { on: 'play a chime on {name}', off: 'stop {name}' } },
  { type: 'router', label: 'Wi-Fi router', kind: 'network', what: 'Connects the hub to the internet.', mounts: ['surface'], connects: true, max: 1 },
  { type: 'cloud', label: 'Cloud service', kind: 'cloud', what: 'Stores events online and sends messages.', mounts: [], connects: false, max: 1 },
  { type: 'phone-app', label: 'Phone app', kind: 'app', what: 'Shows alerts on Sam’s phone.', mounts: [], connects: false, max: 1, actuator: { on: 'send an alert to the phone', off: 'send no alert' } },
];

export const HOME_ROOMS: Record<string, string> = { hall: 'Hall', living: 'Living room', kitchen: 'Kitchen', bed: 'Bedroom', bath: 'Bathroom', porch: 'Porch' };

export const HOME_SPOTS: Spot[] = [
  // hall
  { id: 'hall-light', room: 'hall', mount: 'light', at: [-4.75, 2.6, 2.5] },
  { id: 'hall-ceiling', room: 'hall', mount: 'ceiling', at: [-3.45, 2.6, 4.35] },
  { id: 'hall-wall', room: 'hall', mount: 'wall', at: [-6.36, 2.1, 0.9], rotY: Q },
  { id: 'hall-wall-2', room: 'hall', mount: 'wall', at: [-3.08, 2.1, 4.3], rotY: -Q },
  { id: 'front-door', room: 'hall', mount: 'door', at: [-4.38, 2.2, 4.86], rotY: Math.PI },
  { id: 'hall-radiator', room: 'hall', mount: 'radiator', at: [-6.22, 0.62, 4.42], rotY: Q },
  { id: 'hall-socket', room: 'hall', mount: 'socket', at: [-6.36, 0.3, 3.0], rotY: Q, appliance: 'table lamp', effect: 'light' },
  { id: 'hall-table', room: 'hall', mount: 'surface', at: [-6.12, 0.82, 1.55] },
  // porch
  { id: 'porch-bell', room: 'porch', mount: 'bell', at: [-5.52, 1.35, 5.14] },
  { id: 'porch-wall', room: 'porch', mount: 'porch', at: [-3.85, 2.3, 5.14] },
  // living room
  { id: 'living-light', room: 'living', mount: 'light', at: [1.75, 2.6, 2.5] },
  { id: 'living-ceiling', room: 'living', mount: 'ceiling', at: [5.7, 2.6, 0.7] },
  { id: 'living-wall', room: 'living', mount: 'wall', at: [-2.3, 1.5, 0.08] },
  { id: 'living-wall-2', room: 'living', mount: 'wall', at: [6.36, 1.5, 0.9], rotY: -Q },
  { id: 'living-window', room: 'living', mount: 'window', at: [1.3, 2.2, 4.86], rotY: Math.PI },
  { id: 'living-radiator', room: 'living', mount: 'radiator', at: [4.72, 0.62, 4.74], rotY: Math.PI },
  { id: 'living-socket', room: 'living', mount: 'socket', at: [-2.6, 0.3, 4.86], rotY: Math.PI, appliance: 'floor lamp', effect: 'light' },
  { id: 'living-tv', room: 'living', mount: 'surface', at: [6.05, 0.56, 3.75] },
  // kitchen
  { id: 'kitchen-light', room: 'kitchen', mount: 'light', at: [1.25, 2.6, -2.4] },
  { id: 'kitchen-ceiling', room: 'kitchen', mount: 'ceiling', at: [3.0, 2.6, -0.5] },
  { id: 'kitchen-wall', room: 'kitchen', mount: 'wall', at: [3.42, 1.6, -1.4], rotY: -Q },
  { id: 'back-door', room: 'kitchen', mount: 'door', at: [3.22, 2.2, -4.86] },
  { id: 'kitchen-window', room: 'kitchen', mount: 'window', at: [1.6, 2.2, -4.86] },
  { id: 'kitchen-fridge', room: 'kitchen', mount: 'fridge', at: [-0.52, 0, -4.5] },
  { id: 'kitchen-socket', room: 'kitchen', mount: 'socket', at: [2.0, 1.08, -4.86], appliance: 'kettle' },
  { id: 'kitchen-counter', room: 'kitchen', mount: 'surface', at: [0.25, 0.92, -4.55] },
  // bedroom
  { id: 'bed-light', room: 'bed', mount: 'light', at: [-3.75, 2.6, -2.5] },
  { id: 'bed-ceiling', room: 'bed', mount: 'ceiling', at: [-1.6, 2.6, -0.6] },
  { id: 'bed-wall', room: 'bed', mount: 'wall', at: [-1.08, 2.1, -1.2], rotY: -Q },
  { id: 'bed-window', room: 'bed', mount: 'window', at: [-3.65, 2.2, -4.86] },
  { id: 'bed-radiator', room: 'bed', mount: 'radiator', at: [-3.52, 0.62, -4.74] },
  { id: 'bed-socket', room: 'bed', mount: 'socket', at: [-6.36, 0.3, -4.0], rotY: Q, appliance: 'bedside lamp', effect: 'light' },
  { id: 'bed-table', room: 'bed', mount: 'surface', at: [-6.12, 0.62, -1.0] },
  // bathroom
  { id: 'bath-light', room: 'bath', mount: 'light', at: [5, 2.6, -2.5] },
  { id: 'bath-ceiling', room: 'bath', mount: 'ceiling', at: [6.0, 2.6, -0.5] },
  { id: 'bath-wall', room: 'bath', mount: 'wall', at: [3.58, 1.7, -1.6], rotY: Q },
  { id: 'bath-window', room: 'bath', mount: 'window', at: [6.36, 2.2, -2.75], rotY: -Q },
  { id: 'bath-radiator', room: 'bath', mount: 'radiator', at: [5.12, 0.62, -0.2], rotY: Math.PI },
];

export const HOME_WORLD: World = { catalogue: HOME_DEVICES, spots: HOME_SPOTS, rooms: HOME_ROOMS };

/** Saves from the first version, which had one fixed place for each device. */
export const HOME_LEGACY: Legacy = {
  motion: { type: 'motion-sensor', spot: 'hall-wall' },
  door: { type: 'door-sensor', spot: 'front-door' },
  temp: { type: 'temp-sensor', spot: 'living-wall' },
  lamp: { type: 'smart-bulb', spot: 'hall-light' },
  heater: { type: 'radiator-valve', spot: 'living-radiator' },
  router: { type: 'router', spot: 'hall-table' },
  cloud: { type: 'cloud' },
  phone: { type: 'phone-app' },
};

export const HOME_PILLARS: PillarItem[] = [
  { id: 'owner', label: 'Sam, who reads the alert at work', pillar: 'people' },
  { id: 'rule', label: 'Switching the light on whenever motion is detected', pillar: 'process' },
  { id: 'events', label: 'The time each door opening happened', pillar: 'data' },
  { id: 'sensor', label: 'The door sensor', pillar: 'things' },
];

export type Room = 'out' | 'hall' | 'living' | 'kitchen' | 'bed' | 'bath' | 'porch';
export const ROOMS_HEATED = ['hall', 'living', 'kitchen', 'bed', 'bath'] as const;
export type HomeState = {
  /** The living room temperature, shown in the readings. */
  temp: number;
  temps: Record<string, number>;
  room: Room;
  courier: boolean;
  doorOpen: boolean;
  fridgeOpen: boolean;
};

const H = (h: number, m = 0) => h * 3600 + m * 60;
/** Where Sam is at time t (seconds since midnight). */
export function whereIs(t: number): Room {
  const plan: [number, Room][] = [
    [H(2), 'hall'], [H(2, 3), 'bath'], [H(2, 8), 'hall'], [H(2, 10), 'bed'],
    [H(7), 'hall'], [H(7, 2), 'bath'], [H(7, 15), 'hall'], [H(7, 17), 'kitchen'], [H(7, 45), 'living'],
    [H(8), 'hall'], [H(8, 3), 'out'],
    [H(17, 30), 'hall'], [H(17, 34), 'living'], [H(19), 'kitchen'], [H(19, 45), 'living'],
    [H(22, 30), 'hall'], [H(22, 33), 'bed'],
  ];
  let room: Room = 'bed';
  for (const [at, r] of plan) if (t >= at) room = r;
  return room;
}
/** Front door openings: leaving, the parcel delivery and coming home. */
export const DOOR_OPEN: [number, number][] = [
  [H(8, 2), H(8, 3)],
  [H(13), H(13, 2)],
  [H(17, 30), H(17, 31)],
];
export const COURIER: [number, number] = [H(12, 58), H(13, 4)];
export const FRIDGE_OPEN: [number, number] = [H(7, 20), H(7, 24)];
export const outsideTemp = (t: number) => 4 + 3 * Math.sin((Math.PI * ((t / 3600) % 24 - 9)) / 12);
const within = (t: number, [a, b]: [number, number]) => t >= a && t < b;

/** What a placed sensor reads. */
function read(d: IoTDesign, id: string, s: HomeState): number | boolean | undefined {
  const p = d.devices.find((x) => x.id === id)!;
  const spot = spotOf(HOME_WORLD, p);
  if (!spot) return undefined;
  switch (p.type) {
    case 'motion-sensor':
      return s.room === spot.room;
    case 'camera':
      return spot.room === 'porch' ? s.courier : s.room === spot.room;
    case 'doorbell':
      return s.courier;
    case 'door-sensor':
      return spot.id === 'front-door' ? s.doorOpen : false;
    case 'temp-sensor':
      return Math.round((s.temps[spot.room] ?? s.temp) * 10) / 10;
    case 'smoke-alarm':
      return false;
    case 'smart-fridge':
      return s.fridgeOpen;
  }
  return undefined;
}

/** Rooms lit or heated by the actuators that are on. */
export function effects(d: IoTDesign, a: Record<string, boolean>) {
  const lit = new Set<string>();
  const heated = new Set<string>();
  for (const p of d.devices) {
    if (!a[p.id]) continue;
    const spot = spotOf(HOME_WORLD, p);
    if (!spot) continue;
    if (p.type === 'smart-bulb' || (p.type === 'smart-plug' && spot.effect === 'light')) lit.add(spot.room);
    if (p.type === 'radiator-valve') heated.add(spot.room);
  }
  return { lit, heated };
}

function homeWorld(d: IoTDesign): SimWorld<HomeState, Record<string, boolean>> {
  return {
    initial: () => ({ temp: 16, temps: Object.fromEntries(ROOMS_HEATED.map((r) => [r, 16])), room: 'bed', courier: false, doorOpen: false, fridgeOpen: false }),
    sense: (s) => {
      const out: Record<string, number | boolean> = {};
      for (const p of d.devices) {
        const v = read(d, p.id, s);
        if (v !== undefined) out[p.id] = v;
      }
      return out;
    },
    step: (s, a, dt, t) => {
      const h = dt / 3600;
      const { heated } = effects(d, a);
      const temps = Object.fromEntries(ROOMS_HEATED.map((r) => [r, s.temps[r] + h * ((heated.has(r) ? 9 : 0) - 0.3 * (s.temps[r] - outsideTemp(t)))]));
      const nt = t + dt;
      return {
        temp: temps.living,
        temps,
        room: whereIs(nt),
        courier: within(nt, COURIER),
        doorOpen: DOOR_OPEN.some((w) => within(nt, w)),
        fridgeOpen: within(nt, FRIDGE_OPEN),
      };
    },
  };
}

/** The phone alert needs a connected router, the cloud service and the app. */
export const canAlert = (d: IoTDesign) =>
  d.devices.some((p) => p.type === 'router' && usableIn(HOME_WORLD, d, p.id)) && d.devices.some((p) => p.type === 'cloud') && d.devices.some((p) => p.type === 'phone-app');

export function simulateHome(raw: IoTDesign) {
  const d = normalise(raw, HOME_LEGACY);
  const ctl = controllerFor(HOME_WORLD, d);
  const phone = d.devices.find((p) => p.type === 'phone-app')?.id;
  const ok = canAlert(d);
  const initial = Object.fromEntries(d.devices.filter((p) => typeOf(HOME_WORLD, d, p.id)?.actuator).map((p) => [p.id, false]));
  return run<HomeState, Record<string, boolean>>({
    world: homeWorld(d),
    controller: (sensors, t, prev) => {
      // The alert is a message, not a switch: it is sent whenever a rule turns
      // it on, then resets ready for the next event.
      const next = ctl(sensors, t, phone ? { ...prev, [phone]: false } : prev);
      if (phone && !ok) next[phone] = false;
      return next;
    },
    initialActuators: initial,
    dt: 60,
    duration: 24 * 3600,
    describe: (k, v) => {
      const p = d.devices.find((x) => x.id === k);
      if (p?.type === 'phone-app') return v ? 'Alert sent to Sam’s phone' : '';
      if (p?.type === 'smart-speaker') return v ? `${nameOf(HOME_WORLD, d, k)} played a chime` : '';
      return `${nameOf(HOME_WORLD, d, k)} switched ${v ? 'on' : 'off'}`;
    },
  });
}

const criteria = [
  { id: 'built', label: 'A motion sensor and a light in the hall, and a temperature sensor and radiator valve in the living room, all connected', marks: 1, objective: 'j836-ta6.automation' },
  { id: 'light', label: 'The hall light is on whenever someone is in the hall and goes off once they leave', marks: 1, objective: 'j836-ta6.automation' },
  { id: 'warm', label: 'The living room stays between 18 °C and 22 °C from 17:40 to 22:30', marks: 1, objective: 'j836-ta6.uses' },
  { id: 'alert', label: 'The phone gets an alert when the parcel is delivered at 13:00', marks: 1, objective: 'j836-ta6.uses' },
  { id: 'secure', label: 'The router password is changed and Wi-Fi encryption is on', marks: 1, objective: 'j836-ta5.risk' },
  { id: 'ioe', label: 'Each example is matched to a pillar of the Internet of Everything', marks: 1, objective: 'j836-ta6.ioe-pillars' },
];

type Need = { types: string[]; room: string; words: string; light?: boolean };
const NEEDS: Need[] = [
  { types: ['motion-sensor', 'camera'], room: 'hall', words: 'a motion sensor in the hall' },
  { types: ['smart-bulb', 'smart-plug'], room: 'hall', words: 'a smart bulb in the hall', light: true },
  { types: ['temp-sensor'], room: 'living', words: 'a temperature sensor in the living room' },
  { types: ['radiator-valve'], room: 'living', words: 'a smart radiator valve in the living room' },
];

/** Checks one needed device: missing, in the wrong room, or not connected. */
function checkNeed(d: IoTDesign, n: Need) {
  const all = d.devices.filter((p) => n.types.includes(p.type) && (!n.light || p.type !== 'smart-plug' || spotOf(HOME_WORLD, p)?.effect === 'light'));
  const here = all.filter((p) => spotOf(HOME_WORLD, p)?.room === n.room);
  if (here.some((p) => usableIn(HOME_WORLD, d, p.id))) return null;
  if (here.length) return { feedback: `Connect ${n.words} to the hub.`, misconception: 'device-not-connected' };
  const elsewhere = all.find((p) => spotOf(HOME_WORLD, p));
  if (elsewhere) {
    const room = HOME_ROOMS[spotOf(HOME_WORLD, elsewhere)!.room].toLowerCase();
    return { feedback: `Your ${typeOf(HOME_WORLD, d, elsewhere.id)!.label.toLowerCase()} is in the ${room}. You need ${n.words}.`, misconception: 'device-wrong-place' };
  }
  return { feedback: `Add ${n.words}.` };
}

export const SMART_HOME = register<IoTDesign>({
  id: 'iot.smarthome',
  version: 2,
  lab: 'iot',
  title: 'Automate the smart home',
  summary: 'Place smart devices around a house, then make the hall light, the heating and a phone alert work on their own during a winter day.',
  requirements: [
    'Drag the devices you need from the tray into the right rooms and connect them to the hub.',
    'Switch the hall light on when someone is in the hall, and off when they leave.',
    'Keep the living room between 18 °C and 22 °C in the evening.',
    'Send an alert to the phone when the parcel is delivered.',
    'Secure the router and match each example to a pillar of the Internet of Everything.',
  ],
  objectives: ['j836-ta6.automation', 'j836-ta6.uses', 'j836-ta6.ioe-pillars', 'j836-ta5.risk'],
  allowed: HOME_DEVICES.map((a) => a.label),
  criteria,
  defaultMode: 'guided',
  defaultFeedback: 'full',
  initial: () => ({ devices: [], connected: {}, rules: [], security: { password: false, encryption: false }, pillars: {} }),
  route: '/emerging/iot/smart-home',
  estimatedMinutes: 25,
  mark: (raw) => {
    const d = normalise(raw, HOME_LEGACY);
    const problems = NEEDS.map((n) => checkNeed(d, n)).filter(Boolean) as { feedback: string; misconception?: string }[];
    const { frames } = simulateHome(d);
    const hallLit = (a: Record<string, boolean>) => effects(d, a).lit.has('hall');
    // The light should be on in every minute someone is in the hall, and off
    // within two minutes of them leaving.
    const dark = frames.filter((f) => f.state.room === 'hall' && !hallLit(f.actuators));
    const left = frames.filter((f, i) => hallLit(f.actuators) && f.state.room !== 'hall' && frames.slice(Math.max(0, i - 2), i + 1).every((g) => g.state.room !== 'hall'));
    const evening = frames.filter((f) => f.t >= H(17, 40) && f.t <= H(22, 30));
    const cold = evening.find((f) => f.state.temps.living < 18);
    const hot = evening.find((f) => f.state.temps.living > 22);
    const phone = d.devices.find((p) => p.type === 'phone-app')?.id;
    const delivery = !!phone && frames.some((f) => within(f.t, COURIER) && f.actuators[phone]);
    const cloud = canAlert(d);
    const wrong = HOME_PILLARS.filter((p) => d.pillars[p.id] !== p.pillar);
    return sumCriteria(criteria, {
      built: !problems.length
        ? { met: true, feedback: 'Every device is in the right room and online.' }
        : { met: false, feedback: problems.map((p) => p.feedback).join(' '), hint: 'Where a device goes matters: a sensor only measures the room it is in.', misconception: problems.find((p) => p.misconception)?.misconception },
      light: !dark.length && !left.length
        ? { met: true, feedback: 'The light came on every time and went off after each visit.' }
        : dark.length
          ? { met: false, feedback: `At ${clock(dark[0].t)} Sam was in the hall in the dark.`, hint: 'Add a rule: when the motion sensor in the hall detects motion, switch the smart bulb in the hall on.', misconception: 'no-trigger-rule' }
          : { met: false, feedback: `At ${clock(left[0].t)} the hall was empty but the light was still on.`, hint: 'Add a second rule that switches the light off when the sensor detects nothing.', misconception: 'no-off-rule' },
      warm: !cold && !hot
        ? { met: true, feedback: 'The living room was comfortable all evening.' }
        : { met: false, feedback: cold ? `At ${clock(cold.t)} the living room was ${cold.state.temps.living.toFixed(1)} °C, which is too cold.` : `At ${clock(hot!.t)} the living room was ${hot!.state.temps.living.toFixed(1)} °C, which is too warm.`, hint: cold ? 'Turn the living room radiator on when the living room is below about 19 °C.' : 'Turn the radiator off when the temperature is above about 21 °C.', misconception: hot ? 'no-off-rule' : undefined },
      alert: delivery
        ? { met: true, feedback: 'Sam’s phone showed an alert when the parcel arrived.' }
        : { met: false, feedback: !cloud ? 'The alert cannot reach the phone: it needs a connected Wi-Fi router, the cloud service and the phone app.' : 'Nothing told the phone when the parcel arrived.', hint: cloud ? 'Put a door sensor on the front door, or a video doorbell on the porch, and add a rule that sends a phone alert.' : 'Messages travel from the hub, through the router, to the cloud and then to the phone.' },
      secure: d.security.password && d.security.encryption
        ? { met: true, feedback: 'The router uses its own password and encrypted Wi-Fi.' }
        : { met: false, feedback: !d.security.password ? 'The router still uses its default password, which attackers can look up.' : 'Wi-Fi traffic is not encrypted, so it could be intercepted.', misconception: 'default-credentials' },
      ioe: !wrong.length
        ? { met: true, feedback: 'People, process, data and things are all identified.' }
        : { met: false, feedback: `${wrong.length} example${wrong.length === 1 ? '' : 's'} not matched correctly.`, hint: 'Things are physical devices; data is what they record; a process is a rule; people use the results.' },
    });
  },
});
