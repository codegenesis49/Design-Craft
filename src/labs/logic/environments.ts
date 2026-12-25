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

export type EnvId =
  | 'bench'
  | 'streetlight'
  | 'alarm'
  | 'supermarket'
  | 'greenhouse'
  | 'classroom'
  | 'themepark'
  | 'car'
  | 'vending'
  | 'garden'
  | 'petfeeder'
  | 'railway'
  | 'stadium'
  | 'smartroom'
  | 'crossing'
  | 'restaurant'
  | 'firealarm'
  | 'bedroom'
  | 'trafficlight'
  | 'lightsequence'
  | 'zebra'
  | 'trainbarrier'
  | 'castle'
  | 'corridor';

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
    // Kept as 'bench' so saved projects and progress still open; shown as a home.
    title: 'Home',
    blurb: 'A living room with wall switches, a ceiling light, a night-light LED, a doormat pad and a light sensor on the window.',
    vars: [
      v('A', 'switch', 'Wall switch A', 'switch A is on', 'switch A is off'),
      v('B', 'switch', 'Wall switch B', 'switch B is on', 'switch B is off'),
      v('C', 'switch', 'Wall switch C', 'switch C is on', 'switch C is off'),
      v('weight', 'pressure', 'Doormat pad', 'someone stands on the doormat', 'nobody is on the doormat'),
      v('bright', 'light', 'Window light sensor', 'it is bright outside', 'it is dark outside'),
    ],
    outputs: [o('lamp', 'lamp', 'Ceiling light', 'lights up', 'stays off'), o('led', 'led', 'Night-light LED', 'lights up', 'stays off')],
  },
  streetlight: {
    id: 'streetlight',
    title: 'Smart streetlight',
    blurb: 'A street with houses, a streetlight, a motion sensor and a darkness sensor. A cat, a pedestrian and a cyclist pass by.',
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
    blurb: 'Sliding doors with a motion sensor, side sensors, an opening-hours switch and a maintenance lock. Shoppers come and go with their bags.',
    vars: [
      v('motion', 'pir', 'Door motion sensor', 'someone approaches the door', 'nobody is near the door'),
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
    title: 'Rollercoaster',
    blurb: 'A rollercoaster station: passengers board, the gate closes, restraints lock and the operator presses start. An emergency stop overrides everything.',
    vars: [
      v('barrier', 'doorsensor', 'Gate sensor', 'the station gate is closed', 'the station gate is open'),
      v('restraint', 'pressure', 'Restraint sensor', 'every restraint is locked', 'a restraint is not locked'),
      v('operator', 'button', 'Operator button', 'the operator presses start', 'the operator has not pressed start'),
      v('estop', 'switch', 'Emergency stop', 'the emergency stop is pressed', 'the emergency stop is not pressed'),
    ],
    outputs: [o('ride', 'ride', 'Ride motor', 'runs', 'stays stopped')],
  },
  car: {
    id: 'car',
    title: 'Smart car',
    blurb: 'Inside a car: a driver, the ignition, a seat belt sensor, a door sensor, headlights and a dashboard warning light.',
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
  garden: {
    id: 'garden',
    title: 'Smart garden',
    blurb: 'A garden with plants, sunshine, rain clouds, a soil moisture sensor, a rain sensor and a sprinkler.',
    vars: [
      v('dry', 'moisture', 'Soil moisture sensor', 'the soil is dry', 'the soil is moist'),
      v('rain', 'rain', 'Rain sensor', 'it is raining', 'it is not raining'),
    ],
    outputs: [o('sprinkler', 'sprinkler', 'Sprinkler', 'sprays', 'stays off')],
  },
  petfeeder: {
    id: 'petfeeder',
    title: 'Automatic pet feeder',
    blurb: 'A kitchen with a dog, a food bowl and a feeder. A pet sensor sees the dog and a bowl sensor checks for food.',
    vars: [
      v('pet', 'proximity', 'Pet sensor', 'the dog is at the bowl', 'the dog is not at the bowl'),
      v('empty', 'beam', 'Bowl sensor', 'the bowl is empty', 'there is food in the bowl'),
    ],
    outputs: [o('feeder', 'dispenser', 'Food dispenser', 'dispenses food', 'stays closed')],
  },
  railway: {
    id: 'railway',
    title: 'Railway level crossing',
    blurb: 'A road crossing a railway, with track sensors on both sides, warning lights, barriers and waiting cars.',
    vars: [
      v('left', 'proximity', 'Left track sensor', 'a train approaches from the left', 'no train on the left'),
      v('right', 'proximity', 'Right track sensor', 'a train approaches from the right', 'no train on the right'),
    ],
    outputs: [o('crossing', 'crossing', 'Warning lights and barriers', 'flash and lower', 'stay up')],
  },
  stadium: {
    id: 'stadium',
    title: 'Football stadium',
    blurb: 'A football pitch with players, spectators, floodlights, a darkness sensor and a match switch.',
    vars: [
      v('dark', 'ldr', 'Darkness sensor', 'it is dark', 'it is daylight'),
      v('match', 'timer', 'Match switch', 'a match is in progress', 'no match is being played'),
    ],
    outputs: [o('floodlights', 'lamp', 'Floodlights', 'switch on', 'stay off')],
  },
  smartroom: {
    id: 'smartroom',
    title: 'Smart window',
    blurb: 'A room that warms up in the sun, with a temperature sensor, a rain sensor and a motorised window.',
    vars: [
      v('hot', 'thermo', 'Temperature sensor', 'the room is too hot', 'the room is cool enough'),
      v('rain', 'rain', 'Rain sensor', 'it is raining', 'it is not raining'),
    ],
    outputs: [o('window', 'smartwindow', 'Smart window', 'opens', 'stays closed')],
  },
  crossing: {
    id: 'crossing',
    title: 'School crossing',
    blurb: 'A pedestrian crossing outside a school with a push button, a traffic-stopped sensor and a green-figure signal.',
    vars: [
      v('button', 'button', 'Crossing button', 'the button has been pressed', 'the button has not been pressed'),
      v('stopped', 'pressure', 'Traffic sensor', 'the traffic has stopped', 'traffic is moving'),
    ],
    outputs: [o('walk', 'crossing', 'Green figure signal', 'shows the green figure', 'shows the red figure')],
  },
  restaurant: {
    id: 'restaurant',
    title: 'Restaurant door',
    blurb: 'A restaurant on a high street in the evening, with an automatic door, a motion sensor above it and an OPEN sign that staff switch on and off.',
    vars: [
      v('motion', 'pir', 'Door motion sensor', 'someone is moving near the door', 'nobody is near the door'),
      v('open', 'switch', 'Open sign switch', 'the restaurant is open', 'the restaurant is closed'),
    ],
    outputs: [o('doors', 'autodoor', 'Automatic door', 'opens', 'stays closed')],
  },
  firealarm: {
    id: 'firealarm',
    title: 'Fire alarm',
    blurb: 'A school food technology room with a smoke sensor and a heat sensor on the ceiling, a fire alarm bell and a fire exit.',
    vars: [
      v('smoke', 'smoke', 'Smoke sensor', 'smoke is detected', 'the air is clear'),
      v('hot', 'thermo', 'Heat sensor', 'the ceiling is very hot', 'the temperature is normal'),
      v('test', 'button', 'Test button', 'the caretaker presses the test button', 'the test button is not pressed'),
    ],
    outputs: [o('bell', 'siren', 'Fire alarm bell', 'rings', 'stays silent')],
  },
  bedroom: {
    id: 'bedroom',
    title: 'Alarm clock',
    blurb: 'A bedroom before dawn. Someone is fast asleep next to an alarm clock with a wake-up time and a snooze button.',
    vars: [
      v('time', 'timer', 'Wake-up time reached', 'it is 7:00 or later', 'it is before 7:00'),
      v('snooze', 'button', 'Snooze button', 'snooze is on', 'snooze is off'),
    ],
    outputs: [o('alarm', 'buzzer', 'Alarm buzzer', 'rings', 'stays silent')],
  },
  trafficlight: {
    id: 'trafficlight',
    title: 'Traffic light',
    blurb: 'A busy town road with a traffic light, a pressure pad that feels waiting cars and a sensor that spots the duck family on the crossing.',
    vars: [
      v('car', 'pressure', 'Car pad', 'a car is waiting', 'no car is waiting'),
      v('ducks', 'pir', 'Duck sensor', 'ducks are on the crossing', 'the crossing is empty'),
    ],
    outputs: [o('go', 'traffic', 'Traffic light', 'turns green', 'stays red')],
  },
  lightsequence: {
    id: 'lightsequence',
    title: 'Traffic light timer',
    blurb: 'A traffic light run by a timer that counts through four steps: red, red and amber, green, amber. Lamps you do not build are already working.',
    vars: [
      v('timerA', 'timer', 'Timer A', 'timer A is 1', 'timer A is 0'),
      v('timerB', 'timer', 'Timer B', 'timer B is 1', 'timer B is 0'),
    ],
    outputs: [
      o('green', 'led', 'Green lamp', 'lights up', 'stays off'),
      o('red', 'lamp', 'Red lamp', 'lights up', 'stays off'),
      o('amber', 'warning', 'Amber lamp', 'lights up', 'stays off'),
    ],
  },
  zebra: {
    id: 'zebra',
    title: 'Zebra crossing',
    blurb: 'A zebra crossing with a pressure pad on each pavement, flashing crossing lights and a sound sensor that hears ambulance sirens.',
    vars: [
      v('left', 'pressure', 'Left pad', 'someone waits on the left', 'nobody is on the left pad'),
      v('right', 'pressure', 'Right pad', 'someone waits on the right', 'nobody is on the right pad'),
      v('ambulance', 'sound', 'Siren sensor', 'an ambulance is coming', 'no ambulance is coming'),
    ],
    outputs: [o('lights', 'warning', 'Crossing light', 'flashes', 'stays off')],
  },
  trainbarrier: {
    id: 'trainbarrier',
    title: 'Train barrier',
    blurb: 'A country road across a railway, with a track sensor, a barrier with warning lights and a crossing keeper who has their own switch.',
    vars: [
      v('train', 'proximity', 'Track sensor', 'a train is coming', 'no train is coming'),
      v('keeper', 'switch', 'Keeper’s switch', 'the keeper’s switch is on', 'the keeper’s switch is off'),
    ],
    outputs: [o('barrier', 'crossing', 'Train barrier', 'comes down', 'stays up')],
  },
  castle: {
    id: 'castle',
    title: 'Castle rescue',
    blurb: 'A castle hall with two magic stones and a heavy gate. Two dogs, Bella and Max, want to free their friend Biscuit from the cage while a dragon sleeps nearby.',
    vars: [
      v('stoneA', 'pressure', 'Stone A', 'Bella stands on stone A', 'nobody is on stone A'),
      v('stoneB', 'pressure', 'Stone B', 'Max stands on stone B', 'nobody is on stone B'),
      v('awake', 'pir', 'Dragon sensor', 'the dragon is awake', 'the dragon is asleep'),
    ],
    outputs: [o('door', 'door', 'Cage gate', 'opens', 'stays shut')],
  },
  corridor: {
    id: 'corridor',
    title: 'Corridor at night',
    blurb: 'A dark upstairs corridor between a bedroom and a bathroom, with a movement sensor and an LED night-light on the wall. A child and a cat walk past.',
    vars: [v('motion', 'pir', 'Movement sensor', 'someone is moving in the corridor', 'nobody is in the corridor')],
    outputs: [o('led', 'led', 'LED night-light', 'lights up', 'stays off')],
  },
};

export const envVar = (env: EnvId, id: string) => ENVIRONMENTS[env].vars.find((x) => x.id === id);

// ---------------------------------------------------------------------------
// Streetlight world

export type Walker = { id: number; kind: 'cat' | 'pedestrian' | 'bicycle' | 'car'; x: number; speed: number };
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

/**
 * Street layout, in scene units, shared by the drawing and the detection
 * logic. Walkers travel left to right, so the motion sensor sits on the
 * streetlight pole and looks down and to the LEFT, along the pavement the
 * walkers approach from. Anyone on the pavement between ZONE.from and ZONE.to
 * is detected: from well before they reach the lamp until they have passed
 * beneath it. Cars on the road are outside the sensor's view.
 */
export const POLE = { x: 540, top: 120, sensorY: 205, ground: 392 };
export const ZONE = { from: 280, to: 580 };
/** Kept for older code: the detection zone. */
export const BEAM = ZONE;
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
    const speed = kind === 'cat' ? 120 : kind === 'pedestrian' ? 80 : kind === 'car' ? 330 : 220;
    return { ...s, walkers: [...s.walkers, { id: s.next, kind, x: -60, speed }], next: s.next + 1 };
  },
  step(s: StreetState, dt: number): StreetState {
    const diff = s.target - s.light;
    const light = Math.abs(diff) < 1 ? s.target : s.light + Math.sign(diff) * Math.min(Math.abs(diff), 30 * dt);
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
  inBeam: (x: number) => x >= ZONE.from && x <= ZONE.to,
  /** True when the motion sensor can see this walker (pavement users inside the zone). */
  detects: (w: Walker) => w.kind !== 'car' && street.inBeam(w.x),
  /** Sensor readings. Light is a number; the sensors apply their thresholds. */
  sense(s: StreetState): Record<string, boolean | number> {
    return {
      dark: s.light,
      bright: s.light,
      motion: s.forced || s.walkers.some(street.detects),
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
  garden: { dry: { from: 'dry', on: 20, off: 60 } },
  smartroom: { hot: { from: 'hot', on: 30, off: 18 } },
  stadium: { dark: { from: 'dark', on: 5, off: 90 } },
  firealarm: { hot: { from: 'hot', on: 45, off: 21 } },
};

/** Environment values for one truth-table row of an environment. */
export function rowValues(env: EnvId, row: Record<string, boolean>): Record<string, boolean | number> {
  const out: Record<string, boolean | number> = { ...row };
  for (const [key, r] of Object.entries(READINGS[env] ?? {})) if (r.from in row) out[key] = row[r.from] ? r.on : r.off;
  return out;
}
