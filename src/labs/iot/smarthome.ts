// IoTCraft: a smart home. A family member moves around the house during a
// winter day and a parcel is delivered while nobody is in. Pupils automate the
// hall light and the heating and send a phone alert when the front door opens.
import { register, sumCriteria } from '../core/activity';
import { clock, run, type World } from '../core/sim';
import { controllerFor, usableIn, type Asset, type IoTDesign, type PillarItem } from './engine';

export const HOME_ASSETS: Asset[] = [
  { id: 'motion', label: 'Motion sensor', kind: 'sensor', what: 'Notices when someone moves in the hall.', at: [-2.6, 2.2, 1.6], connects: true },
  { id: 'door', label: 'Door sensor', kind: 'sensor', what: 'Notices when the front door opens.', at: [-1.2, 1.9, 3.05], connects: true },
  { id: 'temp', label: 'Temperature sensor', kind: 'sensor', what: 'Measures how warm the living room is.', at: [2.9, 1.5, 0.6], connects: true },
  { id: 'lamp', label: 'Smart hall light', kind: 'actuator', what: 'A ceiling light the hub can switch on and off.', at: [-2.1, 2.3, 0.6], connects: true },
  { id: 'heater', label: 'Smart radiator', kind: 'actuator', what: 'Heats the living room when switched on.', at: [3.4, 0.5, -1.8], connects: true },
  { id: 'router', label: 'Wi-Fi router', kind: 'network', what: 'Connects the hub to the internet.', at: [-3.4, 0.9, -2.4], connects: true },
  { id: 'cloud', label: 'Cloud service', kind: 'cloud', what: 'Stores events online and sends messages.', at: [3.5, 6, -3], connects: false },
  { id: 'phone', label: 'Phone app', kind: 'app', what: 'Shows alerts and readings on a phone.', at: [6.4, 3.2, 1], connects: false },
];

export const HOME_PILLARS: PillarItem[] = [
  { id: 'owner', label: 'The owner who reads the alert at work', pillar: 'people' },
  { id: 'rule', label: 'Switching the light on whenever motion is detected', pillar: 'process' },
  { id: 'events', label: 'The time each door opening happened', pillar: 'data' },
  { id: 'sensor', label: 'The door sensor', pillar: 'things' },
];

export type Room = 'out' | 'hall' | 'living' | 'bed' | 'porch';
export type HomeState = { temp: number; room: Room; courier: boolean; doorOpen: boolean };

const H = (h: number, m = 0) => h * 3600 + m * 60;
/** Where the family member is at time t (seconds since midnight). */
export function whereIs(t: number): Room {
  const plan: [number, Room][] = [
    [H(2), 'hall'], [H(2, 3), 'bed'],
    [H(7), 'hall'], [H(7, 5), 'living'],
    [H(8), 'hall'], [H(8, 3), 'out'],
    [H(17, 30), 'hall'], [H(17, 34), 'living'],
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
export const outsideTemp = (t: number) => 4 + 3 * Math.sin((Math.PI * ((t / 3600) % 24 - 9)) / 12);

export const homeWorld: World<HomeState, Record<string, boolean>> = {
  initial: () => ({ temp: 16, room: 'bed', courier: false, doorOpen: false }),
  sense: (s) => ({ temp: Math.round(s.temp * 10) / 10, motion: s.room === 'hall', door: s.doorOpen }),
  step: (s, a, dt, t) => {
    const h = dt / 3600;
    const temp = s.temp + h * ((a.heater ? 9 : 0) - 0.3 * (s.temp - outsideTemp(t)));
    const nt = t + dt;
    return {
      temp,
      room: whereIs(nt),
      courier: nt >= COURIER[0] && nt < COURIER[1],
      doorOpen: DOOR_OPEN.some(([a0, b]) => nt >= a0 && nt < b),
    };
  },
};

export function simulateHome(d: IoTDesign) {
  const ctl = controllerFor(d, HOME_ASSETS);
  const phone = usableIn(d, HOME_ASSETS, 'router') && d.devices.includes('cloud') && d.devices.includes('phone');
  // The alert is a message, not a switch: it is sent whenever a rule turns it
  // on, then resets ready for the next event.
  return run<HomeState, Record<string, boolean>>({
    world: homeWorld,
    controller: (sensors, t, prev) => {
      const next = ctl(sensors, t, { ...prev, phone: false });
      if (!phone) next.phone = false;
      return next;
    },
    initialActuators: { lamp: false, heater: false, phone: false },
    dt: 60,
    duration: 24 * 3600,
    describe: (k, v) =>
      k === 'lamp' ? `Hall light switched ${v ? 'on' : 'off'}` : k === 'heater' ? `Radiator switched ${v ? 'on' : 'off'}` : v ? 'Alert sent to the phone: front door opened' : '',
  });
}

const criteria = [
  { id: 'built', label: 'The motion sensor, temperature sensor, hall light and radiator are added and connected', marks: 1, objective: 'j836-ta6.automation' },
  { id: 'light', label: 'The hall light is on whenever someone is in the hall and goes off once they leave', marks: 1, objective: 'j836-ta6.automation' },
  { id: 'warm', label: 'The living room stays between 18 °C and 22 °C from 17:40 to 22:30', marks: 1, objective: 'j836-ta6.uses' },
  { id: 'alert', label: 'The phone gets an alert when the parcel is delivered at 13:00', marks: 1, objective: 'j836-ta6.uses' },
  { id: 'secure', label: 'The router password is changed and Wi-Fi encryption is on', marks: 1, objective: 'j836-ta5.risk' },
  { id: 'ioe', label: 'Each example is matched to a pillar of the Internet of Everything', marks: 1, objective: 'j836-ta6.ioe-pillars' },
];

export const SMART_HOME = register<IoTDesign>({
  id: 'iot.smarthome',
  version: 1,
  lab: 'iot',
  title: 'Automate the smart home',
  summary: 'Make the hall light, the heating and a phone alert work on their own during a winter day.',
  requirements: [
    'Add the sensors and devices you need and connect them to the hub.',
    'Switch the hall light on when someone is in the hall, and off when they leave.',
    'Keep the living room between 18 °C and 22 °C in the evening.',
    'Send an alert to the phone when the front door opens.',
    'Secure the router and match each example to a pillar of the Internet of Everything.',
  ],
  objectives: ['j836-ta6.automation', 'j836-ta6.uses', 'j836-ta6.ioe-pillars', 'j836-ta5.risk'],
  allowed: HOME_ASSETS.map((a) => a.label),
  criteria,
  defaultMode: 'guided',
  defaultFeedback: 'full',
  initial: () => ({ devices: [], connected: {}, rules: [], security: { password: false, encryption: false }, pillars: {} }),
  route: '/emerging/iot/smart-home',
  estimatedMinutes: 20,
  mark: (d) => {
    const need = ['motion', 'temp', 'lamp', 'heater'];
    const label = (id: string) => HOME_ASSETS.find((a) => a.id === id)!.label;
    const missing = need.filter((n) => !d.devices.includes(n));
    const offline = need.filter((n) => d.devices.includes(n) && !d.connected[n]);
    const { frames } = simulateHome(d);
    // The light should be on in every minute someone is in the hall, and off
    // within two minutes of them leaving.
    const dark = frames.filter((f) => f.state.room === 'hall' && !f.actuators.lamp);
    const left = frames.filter((f, i) => f.actuators.lamp && f.state.room !== 'hall' && frames.slice(Math.max(0, i - 2), i + 1).every((g) => g.state.room !== 'hall'));
    const evening = frames.filter((f) => f.t >= H(17, 40) && f.t <= H(22, 30));
    const cold = evening.find((f) => f.state.temp < 18);
    const hot = evening.find((f) => f.state.temp > 22);
    const delivery = frames.some((f) => f.t >= H(13) && f.t <= H(13, 2) && f.actuators.phone);
    const cloud = usableIn(d, HOME_ASSETS, 'router') && d.devices.includes('cloud') && d.devices.includes('phone');
    const wrong = HOME_PILLARS.filter((p) => d.pillars[p.id] !== p.pillar);
    return sumCriteria(criteria, {
      built: !missing.length && !offline.length
        ? { met: true, feedback: 'All four devices are online.' }
        : { met: false, feedback: missing.length ? `Missing: ${missing.map(label).join(', ')}.` : `Not connected: ${offline.map(label).join(', ')}.`, hint: 'A device does nothing until it is connected to the hub.', misconception: offline.length ? 'device-not-connected' : undefined },
      light: !dark.length && !left.length
        ? { met: true, feedback: 'The light came on every time and went off after each visit.' }
        : dark.length
          ? { met: false, feedback: `At ${clock(dark[0].t)} someone was in the hall in the dark.`, hint: 'Add a rule: when the motion sensor detects motion, switch the hall light on.', misconception: 'no-trigger-rule' }
          : { met: false, feedback: `At ${clock(left[0].t)} the hall was empty but the light was still on.`, hint: 'Add a second rule that switches the light off when the sensor detects nothing.', misconception: 'no-off-rule' },
      warm: !cold && !hot
        ? { met: true, feedback: 'The living room was comfortable all evening.' }
        : { met: false, feedback: cold ? `At ${clock(cold.t)} the living room was ${cold.state.temp.toFixed(1)} °C, which is too cold.` : `At ${clock(hot!.t)} the living room was ${hot!.state.temp.toFixed(1)} °C, which is too warm.`, hint: cold ? 'Switch the radiator on when the temperature is below about 19 °C.' : 'Switch the radiator off when the temperature is above about 21 °C.', misconception: hot ? 'no-off-rule' : undefined },
      alert: delivery
        ? { met: true, feedback: 'The phone showed “Front door opened” at 13:00.' }
        : { met: false, feedback: !cloud ? 'The alert cannot reach the phone: it needs a connected router, the cloud service and the phone app.' : 'Nothing told the phone when the door opened.', hint: cloud ? 'Add the door sensor and a rule: when the door sensor detects the door open, send a phone alert.' : 'Messages travel from the hub, through the router, to the cloud and then to the phone.' },
      secure: d.security.password && d.security.encryption
        ? { met: true, feedback: 'The router uses its own password and encrypted Wi-Fi.' }
        : { met: false, feedback: !d.security.password ? 'The router still uses its default password, which attackers can look up.' : 'Wi-Fi traffic is not encrypted, so it could be intercepted.', misconception: 'default-credentials' },
      ioe: !wrong.length
        ? { met: true, feedback: 'People, process, data and things are all identified.' }
        : { met: false, feedback: `${wrong.length} example${wrong.length === 1 ? '' : 's'} not matched correctly.`, hint: 'Things are physical devices; data is what they record; a process is a rule; people use the results.' },
    });
  },
});
