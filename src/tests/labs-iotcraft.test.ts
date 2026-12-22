import { describe, expect, it } from 'vitest';
import { HOME_LEGACY, HOME_PILLARS, HOME_WORLD, SMART_HOME, simulateHome, whereIs } from '../labs/iot/smarthome';
import { controllerFor, freeSpots, nameOf, newId, normalise, sayRule, starterRule, usableIn, type IoTDesign } from '../labs/iot/engine';
import { GREENHOUSE_SCENARIO, HOME_SCENARIO } from '../labs/iot/scenarios';

const good: IoTDesign = {
  devices: [
    { id: 'pir', type: 'motion-sensor', spot: 'hall-wall' },
    { id: 'bell', type: 'doorbell', spot: 'porch-bell' },
    { id: 'thermo', type: 'temp-sensor', spot: 'living-wall' },
    { id: 'bulb', type: 'smart-bulb', spot: 'hall-light' },
    { id: 'trv', type: 'radiator-valve', spot: 'living-radiator' },
    { id: 'wifi', type: 'router', spot: 'hall-table' },
    { id: 'cloud', type: 'cloud' },
    { id: 'app', type: 'phone-app' },
  ],
  connected: { pir: true, bell: true, thermo: true, bulb: true, trv: true, wifi: true },
  rules: [
    { sensor: 'pir', op: 'is', value: 1, actuator: 'bulb', action: 'on' },
    { sensor: 'pir', op: 'is', value: 0, actuator: 'bulb', action: 'off' },
    { sensor: 'thermo', op: '<', value: 19, actuator: 'trv', action: 'on' },
    { sensor: 'thermo', op: '>', value: 21, actuator: 'trv', action: 'off' },
    { sensor: 'bell', op: 'is', value: 1, actuator: 'app', action: 'on' },
  ],
  security: { password: true, encryption: true },
  pillars: Object.fromEntries(HOME_PILLARS.map((p) => [p.id, p.pillar])),
};

const failing = (d: IoTDesign) => SMART_HOME.mark(d).criteria.filter((c) => !c.met).map((c) => c.id);
const moveTo = (d: IoTDesign, id: string, spot: string) => ({ ...d, devices: d.devices.map((p) => (p.id === id ? { ...p, spot } : p)) });

describe('IoTCraft smart home', () => {
  it('follows Sam around the house', () => {
    expect(whereIs(3 * 3600)).toBe('bed');
    expect(whereIs(7 * 3600 + 60)).toBe('hall');
    expect(whereIs(7 * 3600 + 30 * 60)).toBe('kitchen');
    expect(whereIs(12 * 3600)).toBe('out');
    expect(whereIs(20 * 3600)).toBe('living');
  });
  it('passes a well designed home', () => {
    expect(failing(good)).toEqual([]);
  });
  it('a motion sensor in the wrong room cannot see the hall', () => {
    const d = moveTo(good, 'pir', 'bed-wall');
    const built = SMART_HOME.mark(d).criteria.find((c) => c.id === 'built')!;
    expect(built.met).toBe(false);
    expect(built.misconception).toBe('device-wrong-place');
    expect(built.feedback).toContain('bedroom');
    expect(failing(d)).toContain('light');
  });
  it('a temperature sensor in the kitchen controls the living room badly', () => {
    expect(failing(moveTo(good, 'thermo', 'kitchen-wall'))).toEqual(expect.arrayContaining(['built']));
  });
  it('a smart plug with a lamp in the hall lights the hall', () => {
    const d = { ...good, devices: good.devices.map((p) => (p.id === 'bulb' ? { id: 'bulb', type: 'smart-plug', spot: 'hall-socket' } : p)) };
    expect(failing(d)).toEqual([]);
  });
  it('leaves the light on with no off rule', () => {
    const r = SMART_HOME.mark({ ...good, rules: good.rules.filter((_, i) => i !== 1) });
    const light = r.criteria.find((c) => c.id === 'light')!;
    expect(light.met).toBe(false);
    expect(light.misconception).toBe('no-off-rule');
  });
  it('gets cold without heating rules', () => {
    expect(failing({ ...good, rules: good.rules.slice(0, 2).concat(good.rules[4]) })).toContain('warm');
  });
  it('cannot alert the phone without a connected router', () => {
    expect(failing({ ...good, connected: { ...good.connected, wifi: false } })).toEqual(['alert']);
  });
  it('a door sensor on the front door also catches the delivery at 13:00', () => {
    const d: IoTDesign = {
      ...good,
      devices: good.devices.map((p) => (p.id === 'bell' ? { id: 'bell', type: 'door-sensor', spot: 'front-door' } : p)),
    };
    const f = simulateHome(d).frames.find((x) => x.actuators.app && x.t > 12 * 3600)!;
    expect(f.t).toBe(13 * 3600);
    expect(failing(d)).toEqual([]);
    // on the back door it never sees the front door open
    expect(failing(moveTo(d, 'bell', 'back-door'))).toContain('alert');
  });
  it('reads saves from the first version', () => {
    const old = {
      devices: ['motion', 'door', 'temp', 'lamp', 'heater', 'router', 'cloud', 'phone'],
      connected: { motion: true, door: true, temp: true, lamp: true, heater: true, router: true },
      rules: [
        { sensor: 'motion', op: 'is', value: 1, actuator: 'lamp', action: 'on' },
        { sensor: 'motion', op: 'is', value: 0, actuator: 'lamp', action: 'off' },
        { sensor: 'temp', op: '<', value: 19, actuator: 'heater', action: 'on' },
        { sensor: 'temp', op: '>', value: 21, actuator: 'heater', action: 'off' },
        { sensor: 'door', op: 'is', value: 1, actuator: 'phone', action: 'on' },
      ],
      security: { password: true, encryption: true },
      pillars: good.pillars,
    } as unknown as IoTDesign;
    expect(normalise(old, HOME_LEGACY).devices[0]).toEqual({ id: 'motion', type: 'motion-sensor', spot: 'hall-wall' });
    expect(failing(old)).toEqual([]);
  });
  it('fails everything for an empty design', () => {
    expect(SMART_HOME.mark(SMART_HOME.initial()).score).toBe(0);
  });
});

describe('IoTCraft engine', () => {
  it('names devices by their room and reads rules in plain English', () => {
    expect(nameOf(HOME_WORLD, good, 'pir')).toBe('Motion sensor in the hall');
    expect(sayRule(HOME_WORLD, good, good.rules[0])).toBe('When the motion sensor in the hall detects motion, switch the smart bulb in the hall on.');
    const two = { ...good, devices: [...good.devices, { id: 'pir2', type: 'motion-sensor', spot: 'hall-wall-2' }] };
    expect(nameOf(HOME_WORLD, two, 'pir2')).toBe('Motion sensor 2 in the hall');
  });
  it('only offers places that fit the device and are free', () => {
    const spots = freeSpots(HOME_WORLD, good, 'smart-bulb').map((s) => s.id);
    expect(spots).not.toContain('hall-light');
    expect(spots).toContain('kitchen-light');
    expect(freeSpots(HOME_WORLD, good, 'smart-fridge').map((s) => s.id)).toEqual(['kitchen-fridge']);
    expect(freeSpots(HOME_WORLD, good, 'motion-sensor', 'pir').map((s) => s.id)).toContain('hall-wall');
  });
  it('gives new devices fresh ids and a starter rule from placed devices', () => {
    expect(newId(good, 'smart-bulb')).toBe('smart-bulb-1');
    expect(starterRule(HOME_WORLD, good)).toEqual({ sensor: 'pir', op: 'is', value: 1, actuator: 'bulb', action: 'on' });
    expect(starterRule(HOME_WORLD, { ...good, devices: [] }).sensor).toBe('');
  });
  it('ignores rules for unconnected or unplaced devices', () => {
    const ctl = controllerFor(HOME_WORLD, { ...good, connected: { ...good.connected, bulb: false } });
    expect(ctl({ pir: true }, 0, { bulb: false }).bulb).toBe(false);
    expect(usableIn(HOME_WORLD, moveTo(good, 'pir', undefined as unknown as string), 'pir')).toBe(false);
  });
  it('every scenario simulates a day of minutes', () => {
    for (const s of [GREENHOUSE_SCENARIO, HOME_SCENARIO]) expect(s.simulate(s.activity.initial()).frames.length).toBe(1441);
  });
  it('every legacy device lands on a spot that fits it', () => {
    for (const s of [GREENHOUSE_SCENARIO, HOME_SCENARIO])
      for (const [, v] of Object.entries(s.legacy)) {
        const t = s.catalogue.find((x) => x.type === v.type)!;
        if (!v.spot) expect(t.mounts).toEqual([]);
        else expect(t.mounts).toContain(s.spots.find((x) => x.id === v.spot)!.mount);
      }
  });
});
