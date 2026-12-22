// IoTCraft engine: what every connected-system scenario shares. A scenario
// has a catalogue of real devices (smart bulbs, sensors, a router...) and the
// places in its 3D world where each kind of device can go. Pupils drag
// devices from the tray onto the canvas, connect them to the built-in hub,
// write WHEN/THEN rules and press Play: the shared simulation engine runs a
// whole day and the 3D scene replays it. Where a device is placed matters:
// a motion sensor only sees people in its own room.
import type { ActivityDefinition } from '../core/activity';
import type { Trace } from '../core/sim';

export type AssetKind = 'sensor' | 'actuator' | 'network' | 'cloud' | 'app';
export type V3 = [number, number, number];

/** A kind of device in the tray. */
export type DeviceType = {
  type: string;
  label: string;
  kind: AssetKind;
  /** One short, plain sentence. */
  what: string;
  /** The kinds of place it fits (a scenario's spot mounts). Empty for online services. */
  mounts: string[];
  /** Does it need connecting to the hub? Online services do not. */
  connects: boolean;
  /** How many a pupil may place. */
  max?: number;
  sensor?: { type: 'number' | 'yesno'; unit?: string; min?: number; max?: number; yes?: string; no?: string; start?: number; short?: [string, string] };
  /** Plain words for the THEN part; {name} is replaced by the device's name. */
  actuator?: { on: string; off: string };
};

/** A place in the world where a device can be put. */
export type Spot = {
  id: string;
  room: string;
  mount: string;
  at: V3;
  /** Which way the device faces, as a rotation about the vertical axis. */
  rotY?: number;
  /** For sockets: what is plugged in, and what switching it does. */
  appliance?: string;
  effect?: 'light' | 'heat';
};

/** The reading shown on the label over a sensor in 3D. */
export function shortReading(t: DeviceType, v: number | boolean | undefined) {
  if (!t.sensor || v === undefined) return '';
  if (t.sensor.type === 'number') return `${(v as number).toFixed(t.sensor.unit === ' %' ? 0 : 1)}${t.sensor.unit ?? ''}`;
  return t.sensor.short ? t.sensor.short[v ? 0 : 1] : v ? 'Yes' : 'No';
}

/** One device the pupil has placed. Online services have no spot. */
export type Placed = { id: string; type: string; spot?: string };

export type IoTRule = {
  sensor: string;
  /** "is" is used for yes/no sensors: value 1 means yes, 0 means no. */
  op: '>' | '<' | 'is';
  value: number;
  actuator: string;
  action: 'on' | 'off';
};

export type IoTDesign = {
  devices: Placed[];
  connected: Record<string, boolean | undefined>;
  rules: IoTRule[];
  security: { password: boolean; encryption: boolean };
  pillars: Record<string, string>;
};

export type PillarItem = { id: string; label: string; pillar: 'people' | 'process' | 'data' | 'things' };

export type Reading = { id: string; label: string; value: string; icon: 'temp' | 'water' | 'light' | 'motion' | 'door' | 'power' | 'alert' };

export type IoTScenario<S = any> = {
  id: string;
  title: string;
  scene: 'greenhouse' | 'home';
  activity: ActivityDefinition<any>;
  /** Short sentences, read aloud on the first step. */
  story: string[];
  catalogue: DeviceType[];
  spots: Spot[];
  rooms: Record<string, string>;
  /** How saves from the first version map onto placed devices. */
  legacy: Legacy;
  pillars: PillarItem[];
  /** Where the hub (controller) sits. */
  hub: V3;
  /** Where online services (cloud, phone) float in the scene. */
  online: Record<string, V3>;
  camera: { position: V3; target: V3; min: number; max: number };
  /** Sunrise and sunset, in hours. */
  daylight: [number, number];
  simulate: (d: IoTDesign) => Trace<S, Record<string, boolean>>;
  /** Big readings shown beside the 3D view. */
  readings: (state: S, sensors: Record<string, number | boolean>, act: Record<string, boolean>, d: IoTDesign, t: number) => Reading[];
  /** Time the scene shows before Play (seconds since midnight). */
  restTime: number;
};

export type World = Pick<IoTScenario, 'catalogue' | 'spots' | 'rooms'>;

// ---------------------------------------------------------------------------
// Older saves listed fixed devices by id. They are read as devices placed in
// the spot the old version used, keeping their ids, so rules still work.

export type Legacy = Record<string, { type: string; spot?: string }>;

export function normalise(d: any, legacy: Legacy): IoTDesign {
  const devices: Placed[] = (d?.devices ?? [])
    .map((x: any) => (typeof x === 'string' ? (legacy[x] ? { id: x, ...legacy[x] } : null) : x))
    .filter(Boolean);
  return {
    devices,
    connected: d?.connected ?? {},
    rules: d?.rules ?? [],
    security: d?.security ?? { password: false, encryption: false },
    pillars: d?.pillars ?? {},
  };
}

// ---------------------------------------------------------------------------

export const typeOf = (w: Pick<World, 'catalogue'>, d: IoTDesign, id: string) => {
  const p = d.devices.find((x) => x.id === id);
  return p ? w.catalogue.find((t) => t.type === p.type) : undefined;
};
export const spotOf = (w: Pick<World, 'spots'>, p?: Placed) => (p?.spot ? w.spots.find((s) => s.id === p.spot) : undefined);
export const placed = (d: IoTDesign, id: string) => d.devices.find((x) => x.id === id);

/** Placed in a valid spot (or an online service) and, if it needs one, connected to the hub. */
export function usableIn(w: World, d: IoTDesign, id: string) {
  const p = placed(d, id);
  const t = typeOf(w, d, id);
  if (!p || !t) return false;
  if (t.mounts.length && !spotOf(w, p)) return false;
  return t.connects ? !!d.connected[id] : true;
}

/** The device's name for pupils: "Smart bulb in the hall", numbered if there are two. */
export function nameOf(w: World, d: IoTDesign, id: string) {
  const p = placed(d, id);
  const t = typeOf(w, d, id);
  if (!p || !t) return 'a removed device';
  const s = spotOf(w, p);
  const same = d.devices.filter((x) => x.type === p.type && spotOf(w, x)?.room === s?.room);
  const n = same.length > 1 ? ` ${same.findIndex((x) => x.id === p.id) + 1}` : '';
  return s ? `${t.label}${n} in the ${w.rooms[s.room].toLowerCase()}` : `${t.label}${n}`;
}

/** A fresh id for a new device of a type. */
export function newId(d: IoTDesign, type: string) {
  let n = 1;
  while (d.devices.some((x) => x.id === `${type}-${n}`)) n++;
  return `${type}-${n}`;
}

/** The spots a device type fits that are still free (the device itself may keep its own). */
export function freeSpots(w: World, d: IoTDesign, type: string, self?: string) {
  const t = w.catalogue.find((x) => x.type === type);
  if (!t) return [];
  return w.spots.filter((s) => t.mounts.includes(s.mount) && !d.devices.some((p) => p.spot === s.id && p.id !== self));
}

export const sensorsIn = (w: World, d: IoTDesign) => d.devices.filter((p) => typeOf(w, d, p.id)?.sensor);
export const actuatorsIn = (w: World, d: IoTDesign) => d.devices.filter((p) => typeOf(w, d, p.id)?.actuator);

/** Applies the rules, top to bottom, once a minute. Unchanged actuators keep their state. */
export function controllerFor(w: World, d: IoTDesign) {
  return <A extends Record<string, boolean>>(sensors: Record<string, number | boolean>, _t: number, prev: A): A => {
    const next = { ...prev } as Record<string, boolean>;
    for (const r of d.rules) {
      if (!usableIn(w, d, r.sensor) || !usableIn(w, d, r.actuator)) continue;
      const raw = sensors[r.sensor];
      if (raw === undefined) continue;
      const v = typeof raw === 'boolean' ? (raw ? 1 : 0) : raw;
      const hit = r.op === '>' ? v > r.value : r.op === '<' ? v < r.value : v === r.value;
      if (hit) next[r.actuator] = r.action === 'on';
    }
    return next as A;
  };
}

/** Plain English for a rule, for the rule list and for reading aloud. */
export function sayRule(w: World, d: IoTDesign, r: IoTRule) {
  const st = typeOf(w, d, r.sensor)?.sensor;
  const at = typeOf(w, d, r.actuator)?.actuator;
  const sname = nameOf(w, d, r.sensor).replace(/^./, (c) => c.toLowerCase());
  const aname = nameOf(w, d, r.actuator).replace(/^./, (c) => c.toLowerCase());
  const when = !st
    ? '…'
    : st.type === 'yesno'
      ? `the ${sname} ${r.value ? st.yes : st.no}`
      : `the ${sname} is ${r.op === '>' ? 'above' : 'below'} ${r.value}${st.unit ?? ''}`;
  return `When ${when}, ${at ? (r.action === 'on' ? at.on : at.off).replace('{name}', `the ${aname}`) : '…'}.`;
}

/** A first rule for the rule builder, using devices the pupil has placed. */
export function starterRule(w: World, d: IoTDesign): IoTRule {
  const s = sensorsIn(w, d)[0];
  const a = actuatorsIn(w, d)[0];
  const st = s ? typeOf(w, d, s.id)!.sensor! : undefined;
  return {
    sensor: s?.id ?? '',
    op: st?.type === 'yesno' ? 'is' : '>',
    value: st?.type === 'yesno' ? 1 : st?.start ?? Math.round(((st?.min ?? 0) + (st?.max ?? 100)) / 2),
    actuator: a?.id ?? '',
    action: 'on',
  };
}

export const emptyDesign = (): IoTDesign => ({
  devices: [],
  connected: {},
  rules: [],
  security: { password: false, encryption: false },
  pillars: {},
});
