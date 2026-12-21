// IoTCraft engine: what every connected-system scenario shares. A scenario
// lists its assets (sensors, actuators, network and cloud parts), the
// readings its sensors give and the physical world they live in. Pupils add
// assets, connect them to the built-in controller (the hub), write WHEN/THEN
// rules and press Play: the shared simulation engine runs a whole day and the
// 3D scene replays it.
import type { ActivityDefinition } from '../core/activity';
import type { Trace } from '../core/sim';

export type AssetKind = 'sensor' | 'actuator' | 'network' | 'cloud' | 'app';

export type Asset = {
  id: string;
  label: string;
  kind: AssetKind;
  /** One short, plain sentence. */
  what: string;
  /** Where it sits in the 3D scene. */
  at: [number, number, number];
  /** Does it need connecting to the hub? Cloud services do not. */
  connects: boolean;
};

export type SensorInfo = {
  id: string;
  label: string;
  type: 'number' | 'yesno';
  unit?: string;
  min?: number;
  max?: number;
  /** Words for a yes/no sensor, e.g. "detects motion" / "detects nothing". */
  yes?: string;
  no?: string;
};

export type ActuatorInfo = { id: string; label: string; on: string; off: string };

export type IoTRule = {
  sensor: string;
  /** "is" is used for yes/no sensors: value 1 means yes, 0 means no. */
  op: '>' | '<' | 'is';
  value: number;
  actuator: string;
  action: 'on' | 'off';
};

export type IoTDesign = {
  devices: string[];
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
  assets: Asset[];
  sensors: SensorInfo[];
  actuators: ActuatorInfo[];
  pillars: PillarItem[];
  /** Where the hub (controller) sits. */
  hub: [number, number, number];
  simulate: (d: IoTDesign) => Trace<S, Record<string, boolean>>;
  /** Big readings shown beside the 3D view. */
  readings: (state: S, sensors: Record<string, number | boolean>, act: Record<string, boolean>) => Reading[];
  /** Sensor value shown on the label over a sensor in 3D. */
  label: (id: string, sensors: Record<string, number | boolean>) => string;
  starter: IoTRule;
  /** Time the scene shows before Play (seconds since midnight). */
  restTime: number;
};

export const usableIn = (d: IoTDesign, assets: Asset[], id: string) => {
  const a = assets.find((x) => x.id === id);
  if (!a || !d.devices.includes(id)) return false;
  return a.connects ? !!d.connected[id] : true;
};

/** Applies the rules, top to bottom, once a minute. Unchanged actuators keep their state. */
export function controllerFor(d: IoTDesign, assets: Asset[]) {
  return <A extends Record<string, boolean>>(sensors: Record<string, number | boolean>, _t: number, prev: A): A => {
    const next = { ...prev } as Record<string, boolean>;
    for (const r of d.rules) {
      if (!usableIn(d, assets, r.sensor) || !usableIn(d, assets, r.actuator)) continue;
      const raw = sensors[r.sensor];
      const v = typeof raw === 'boolean' ? (raw ? 1 : 0) : (raw as number);
      const hit = r.op === '>' ? v > r.value : r.op === '<' ? v < r.value : v === r.value;
      if (hit) next[r.actuator] = r.action === 'on';
    }
    return next as A;
  };
}

/** Plain English for a rule, for the rule list and for reading aloud. */
export function sayRule(s: IoTScenario, r: IoTRule) {
  const sensor = s.sensors.find((x) => x.id === r.sensor);
  const act = s.actuators.find((x) => x.id === r.actuator);
  const when = !sensor
    ? '…'
    : sensor.type === 'yesno'
      ? `the ${sensor.label.toLowerCase()} ${r.value ? sensor.yes : sensor.no}`
      : `the ${sensor.label.toLowerCase()} is ${r.op === '>' ? 'above' : 'below'} ${r.value}${sensor.unit ?? ''}`;
  return `When ${when}, ${act ? (r.action === 'on' ? act.on : act.off) : '…'}.`;
}

export const emptyDesign = (): IoTDesign => ({
  devices: [],
  connected: {},
  rules: [],
  security: { password: false, encryption: false },
  pillars: {},
});
