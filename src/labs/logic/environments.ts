// Real-world environments for LogicCraft. Each environment names the
// sensors it can provide (with the exact meaning of 0 and 1 there) and the
// output devices it animates. Timed worlds (streetlight, supermarket,
// greenhouse) are pure step functions so the tests can check, for example,
// that the cat triggers the motion sensor and that the door never closes on
// a customer. The React scenes only draw these states.

export type EnvVar = {
  id: string;
  /** Component type placed for this input. */
  sensor: string;
  label: string;
  /** Clause used in feedback when the value is 1 / 0: "it is dark". */
  on: string;
  off: string;
};

export type EnvOutput = { id: string; type: string; label: string; on: string; off: string };

export type EnvId = 'bench' | 'streetlight' | 'alarm' | 'supermarket' | 'greenhouse' | 'classroom' | 'themepark' | 'car' | 'vending';

export type Environment = {
  id: EnvId;
  title: string;
  blurb: string;
  vars: EnvVar[];
  outputs: EnvOutput[];
};

const v = (id: string, sensor: string, label: string, on: string, off: string): EnvVar => ({ id, sensor, label, on, off });
const o = (id: string, type: string, label: string, on: string, off: string): EnvOutput => ({ id, type, label, on, off });

export const ENVIRONMENTS: Record<EnvId, Environment> = {
  bench: {
    id: 'bench',
    title: 'Electronics bench',
    blurb: 'Switches, a pressure pad, a light sensor, a bulb and an LED on a workbench.',
    vars: [
      v('A', 'switch', 'Switch A', 'switch A is on', 'switch A is off'),
      v('B', 'switch', 'Switch B', 'switch B is on', 'switch B is off'),
      v('C', 'switch', 'Switch C', 'switch C is on', 'switch C is off'),
      v('weight', 'pressure', 'Pressure pad', 'someone stands on the pad', 'nobody is on the pad'),
      v('bright', 'light', 'Light sensor', 'it is bright', 'it is dark'),
    ],
    outputs: [o('lamp', 'lamp', 'Bulb', 'lights up', 'stays off'), o('led', 'led', 'LED', 'lights up', 'stays off')],
  },
  streetlight: {
    id: 'streetlight',
    title: 'Smart streetlight',
    blurb: 'A street with houses, a streetlight, a motion sensor and a light sensor. A cat, a pedestrian and a cyclist pass by.',
    vars: [
      v('dark', 'ldr', 'Darkness sensor', 'it is dark', 'it is daylight'),
      v('motion', 'pir', 'Motion sensor', 'movement is detected', 'nothing is moving'),
      v('sound', 'sound', 'Sound sensor', 'a noise is heard', 'it is quiet'),
      v('override', 'switch', 'Manual override', 'the maintenance override is on', 'the override is off'),
      v('bright', 'light', 'Light sensor', 'it is bright', 'it is not bright'),
    ],
    outputs: [o('streetlight', 'streetlight', 'Streetlight', 'switches on', 'stays off')],
  },
  alarm: {
    id: 'alarm',
    title: 'Burglar alarm',
    blurb: 'A house with a front door, windows, a motion sensor, a keypad, a smoke detector and an alarm siren.',
    vars: [
      v('armed', 'armed', 'Alarm set switch', 'the alarm is set', 'the alarm is not set'),
      v('door', 'doorsensor', 'Door sensor', 'the door is opened', 'the door is closed'),
      v('window', 'window', 'Window sensor', 'a window is opened', 'the windows are closed'),
      v('motion', 'pir', 'Motion sensor', 'movement is detected inside', 'nothing moves inside'),
      v('smoke', 'smoke', 'Smoke sensor', 'smoke is detected', 'there is no smoke'),
      v('button', 'button', 'Doorbell button', 'the doorbell is pressed', 'the doorbell is not pressed'),
      v('quiet', 'switch', 'Quiet mode switch', 'quiet mode is on', 'quiet mode is off'),
    ],
    outputs: [
      o('siren', 'siren', 'Alarm siren', 'sounds', 'stays silent'),
      o('chime', 'buzzer', 'Door chime', 'rings', 'stays silent'),
    ],
  },
  supermarket: {
    id: 'supermarket',
    title: 'Supermarket doors',
    blurb: 'Sliding doors with a motion sensor on each side, an opening-hours switch and a maintenance lock.',
    vars: [
      v('shop', 'timer', 'Opening hours timer', 'the shop is open', 'the shop is closed'),
      v('outside', 'proximity', 'Outside sensor', 'a customer approaches from outside', 'nobody is outside'),
      v('inside', 'proximity', 'Inside sensor', 'a customer approaches from inside', 'nobody is inside the doorway'),
      v('lock', 'switch', 'Maintenance lock', 'the maintenance lock is on', 'the maintenance lock is off'),
    ],
    outputs: [o('doors', 'autodoor', 'Sliding doors', 'open', 'stay closed')],
  },
  greenhouse: {
    id: 'greenhouse',
    title: 'Smart greenhouse',
    blurb: 'Plants in soil, a water tank, a sprinkler, a roof vent and sensors for soil moisture, water level, rain and temperature.',
    vars: [
      v('dry', 'moisture', 'Soil moisture sensor', 'the soil is dry', 'the soil is moist'),
      v('water', 'water', 'Water level sensor', 'there is enough water in the tank', 'the tank is nearly empty'),
      v('rain', 'rain', 'Rain sensor', 'it is raining', 'it is dry outside'),
      v('hot', 'thermo', 'Temperature sensor', 'it is too hot', 'it is cool enough'),
    ],
    outputs: [o('sprinkler', 'sprinkler', 'Sprinkler', 'sprays', 'stays off'), o('vent', 'vent', 'Roof vent', 'opens', 'stays closed')],
  },
  classroom: {
    id: 'classroom',
    title: 'Smart classroom',
    blurb: 'A classroom with lights, a fan, opening windows, a projector and sensors for people, daylight, temperature and rain.',
    vars: [
      v('occupied', 'occupancy', 'Occupancy sensor', 'people are in the room', 'the room is empty'),
      v('dark', 'ldr', 'Daylight sensor', 'it is dark in the room', 'there is enough daylight'),
      v('hot', 'thermo', 'Temperature sensor', 'the room is too warm', 'the room is cool enough'),
      v('rain', 'rain', 'Rain sensor', 'it is raining', 'it is not raining'),
      v('lesson', 'timer', 'Lesson timer', 'it is lesson time', 'it is outside lesson time'),
      v('teacher', 'switch', 'Teacher switch', 'the teacher switch is on', 'the teacher switch is off'),
    ],
    outputs: [
      o('lights', 'lamp', 'Classroom lights', 'switch on', 'stay off'),
      o('fan', 'fan', 'Fan', 'spins', 'stays off'),
      o('window', 'smartwindow', 'Smart window', 'opens', 'stays closed'),
      o('projector', 'tv', 'Projector', 'switches on', 'stays off'),
    ],
  },
  themepark: {
    id: 'themepark',
    title: 'Theme park ride',
    blurb: 'A rollercoaster car with a safety barrier, seat restraints, an operator start button and an emergency stop.',
    vars: [
      v('barrier', 'doorsensor', 'Barrier sensor', 'the safety barrier is closed', 'the safety barrier is open'),
      v('restraint', 'pressure', 'Restraint sensor', 'every restraint is locked', 'a restraint is not locked'),
      v('operator', 'button', 'Operator button', 'the operator presses start', 'the operator has not pressed start'),
      v('estop', 'switch', 'Emergency stop', 'the emergency stop is pressed', 'the emergency stop is not pressed'),
    ],
    outputs: [o('ride', 'ride', 'Ride motor', 'runs', 'stays stopped')],
  },
  car: {
    id: 'car',
    title: 'Smart car',
    blurb: 'A car dashboard with a driver, engine, seat belt sensor, door sensor, headlights and a warning light.',
    vars: [
      v('engine', 'switch', 'Engine switch', 'the engine is running', 'the engine is off'),
      v('belt', 'seatbelt', 'Seat belt sensor', 'the seat belt is fastened', 'the seat belt is not fastened'),
      v('door', 'doorsensor', 'Door sensor', 'a door is open', 'the doors are shut'),
      v('dark', 'ldr', 'Darkness sensor', 'it is dark', 'it is daylight'),
      v('rain', 'rain', 'Rain sensor', 'it is raining', 'it is dry'),
    ],
    outputs: [
      o('warning', 'warning', 'Seat belt warning light', 'lights up', 'stays off'),
      o('headlights', 'lamp', 'Headlights', 'switch on', 'stay off'),
      o('chime', 'buzzer', 'Door chime', 'sounds', 'stays silent'),
    ],
  },
  vending: {
    id: 'vending',
    title: 'Vending machine',
    blurb: 'A snack machine with a product button, card payment, a stock sensor, a dispenser and an error display.',
    vars: [
      v('selected', 'button', 'Product button', 'a product is selected', 'nothing is selected'),
      v('paid', 'rfid', 'Card reader', 'payment is accepted', 'payment has not been made'),
      v('stock', 'pressure', 'Stock sensor', 'the product is in stock', 'the product is sold out'),
    ],
    outputs: [o('dispenser', 'dispenser', 'Dispenser', 'dispenses', 'stays still'), o('error', 'display', 'Error display', 'shows an error', 'stays blank')],
  },
};

export const envVar = (env: EnvId, id: string) => ENVIRONMENTS[env].vars.find((x) => x.id === id);

// ---------------------------------------------------------------------------
// Streetlight world

export type Walker = { id: number; kind: 'cat' | 'pedestrian' | 'bicycle'; x: number; speed: number };
export type StreetState = {
  t: number;
  /** Light level 0-100 %. */
  light: number;
  target: number;
  walkers: Walker[];
  /** Seconds of noise remaining. */
  noise: number;
  override: boolean;
  /** Motion forced on by the "Trigger motion" control. */
  forced: boolean;
  next: number;
  clouds: number;
};

export const BEAM = { from: 430, to: 610 };
export const STREET_END = 900;

export const street = {
  initial: (night = false): StreetState => ({
    t: 0,
    light: night ? 5 : 90,
    target: night ? 5 : 90,
    walkers: [],
    noise: 0,
    override: false,
    forced: false,
    next: 1,
    clouds: 0,
  }),
  release(s: StreetState, kind: Walker['kind']): StreetState {
    const speed = kind === 'cat' ? 120 : kind === 'pedestrian' ? 80 : 240;
    return { ...s, walkers: [...s.walkers, { id: s.next, kind, x: -60, speed }], next: s.next + 1 };
  },
  step(s: StreetState, dt: number): StreetState {
    const diff = s.target - s.light;
    const light = Math.abs(diff) < 1 ? s.target : s.light + Math.sign(diff) * Math.min(Math.abs(diff), 45 * dt);
    let noise = Math.max(0, s.noise - dt);
    const walkers: Walker[] = [];
    for (const w of s.walkers) {
      const x = w.x + w.speed * dt;
      // The cyclist rings a bell as they approach the streetlight.
      if (w.kind === 'bicycle' && w.x < 300 && x >= 300) noise = 1.5;
      if (x < STREET_END) walkers.push({ ...w, x });
    }
    return { ...s, t: s.t + dt, light, walkers, noise, clouds: (s.clouds + dt * 12) % 900 };
  },
  inBeam: (x: number) => x >= BEAM.from && x <= BEAM.to,
  /** Sensor readings. Light is a number; the sensors apply their thresholds. */
  sense(s: StreetState): Record<string, boolean | number> {
    return {
      dark: s.light,
      bright: s.light,
      motion: s.forced || s.walkers.some((w) => street.inBeam(w.x)),
      sound: s.noise > 0 ? 80 : 35,
      override: s.override,
    };
  },
};

// ---------------------------------------------------------------------------
// Supermarket world: customers walk to the doors and through them when the
// doors are open. The doors are driven by the circuit, but a safety edge
// stops them closing while anyone is in the doorway.

export type Customer = { id: number; from: 'outside' | 'inside'; x: number; waiting: number };
export type ShopState = { t: number; customers: Customer[]; door: number; next: number; held: boolean };

export const DOORWAY = { from: 360, to: 440 };
export const shop = {
  initial: (): ShopState => ({ t: 0, customers: [], door: 0, next: 1, held: false }),
  add(s: ShopState, from: Customer['from']): ShopState {
    return { ...s, customers: [...s.customers, { id: s.next, from, x: from === 'outside' ? -40 : 840, waiting: 0 }], next: s.next + 1 };
  },
  inDoorway: (c: Customer) => c.x > DOORWAY.from - 20 && c.x < DOORWAY.to + 20,
  step(s: ShopState, open: boolean, dt: number): ShopState {
    const occupied = s.customers.some(shop.inDoorway);
    // Door position 0 (closed) to 1 (open). Safety edge: never close on someone.
    const want = open || occupied ? 1 : 0;
    const held = !open && occupied && s.door > 0;
    const door = want > s.door ? Math.min(1, s.door + dt * 2.5) : want < s.door ? Math.max(0, s.door - dt * 2.5) : s.door;
    const customers: Customer[] = [];
    for (const c of s.customers) {
      const dir = c.from === 'outside' ? 1 : -1;
      let x = c.x + dir * 110 * dt;
      // Wait in front of a closed door.
      const front = c.from === 'outside' ? DOORWAY.from - 30 : DOORWAY.to + 30;
      const before = c.from === 'outside' ? c.x <= front : c.x >= front;
      const after = c.from === 'outside' ? x > front : x < front;
      let waiting = c.waiting;
      if (before && after && door < 0.9) {
        x = front;
        waiting += dt;
      }
      if (x > -60 && x < 860) customers.push({ ...c, x, waiting });
    }
    return { ...s, t: s.t + dt, customers, door, held };
  },
  sense(s: ShopState) {
    return {
      outside: s.customers.some((c) => c.x > 180 && c.x < DOORWAY.from && c.from === 'outside'),
      inside: s.customers.some((c) => c.x < 620 && c.x > DOORWAY.to && c.from === 'inside'),
    };
  },
};

// ---------------------------------------------------------------------------
// Greenhouse world in accelerated time: soil dries in the sun, the sprinkler
// wets it and uses tank water, rain wets the soil and refills the tank.

export type GreenState = { hour: number; moisture: number; tank: number; temp: number; health: number; raining: boolean };

export const greenhouse = {
  initial: (): GreenState => ({ hour: 8, moisture: 45, tank: 70, temp: 22, health: 80, raining: false }),
  /** dt is in simulated hours. */
  step(s: GreenState, act: { sprinkler: boolean; vent: boolean }, dt: number): GreenState {
    const sun = s.raining ? 0.2 : Math.max(0, Math.sin(((s.hour - 6) / 12) * Math.PI));
    let moisture = s.moisture - dt * (2 + 6 * sun);
    let tank = s.tank;
    if (act.sprinkler && tank > 0) {
      moisture += dt * 25;
      tank -= dt * 12;
    }
    if (s.raining) {
      moisture += dt * 10;
      tank += dt * 8;
    }
    const temp = s.temp + dt * ((14 + 18 * sun - s.temp) * 0.5 - (act.vent ? 4 : 0));
    moisture = Math.max(0, Math.min(100, moisture));
    tank = Math.max(0, Math.min(100, tank));
    // Plants do well between 30 % and 80 % moisture and below 32 °C.
    const good = moisture >= 30 && moisture <= 80 && temp < 32;
    const health = Math.max(0, Math.min(100, s.health + dt * (good ? 6 : -10)));
    return { ...s, hour: (s.hour + dt) % 24, moisture, tank, temp, health };
  },
  sense(s: GreenState): Record<string, boolean | number> {
    return { dry: s.moisture, water: s.tank, rain: s.raining, hot: s.temp };
  },
};

// ---------------------------------------------------------------------------
// Readings used when a challenge is tested row by row. Threshold sensors get
// a realistic number for each row, so a sensor set to the wrong threshold or
// direction gives the wrong answer, just as it would in the scene. A light
// sensor and a darkness sensor in the same street read the same light level.

type Reading = { from: string; on: number; off: number };
const READINGS: Partial<Record<EnvId, Record<string, Reading>>> = {
  bench: { bright: { from: 'bright', on: 90, off: 5 } },
  streetlight: { dark: { from: 'dark', on: 5, off: 90 }, bright: { from: 'dark', on: 5, off: 90 }, sound: { from: 'sound', on: 80, off: 35 } },
  greenhouse: { dry: { from: 'dry', on: 20, off: 60 }, water: { from: 'water', on: 70, off: 10 }, hot: { from: 'hot', on: 30, off: 18 } },
  classroom: { dark: { from: 'dark', on: 5, off: 90 }, hot: { from: 'hot', on: 30, off: 18 } },
  car: { dark: { from: 'dark', on: 5, off: 90 } },
};

/** Environment values for one truth-table row of an environment. */
export function rowValues(env: EnvId, row: Record<string, boolean>): Record<string, boolean | number> {
  const out: Record<string, boolean | number> = { ...row };
  for (const [key, r] of Object.entries(READINGS[env] ?? {})) if (r.from in row) out[key] = row[r.from] ? r.on : r.off;
  return out;
}
