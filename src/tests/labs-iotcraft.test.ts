import { describe, expect, it } from 'vitest';
import { HOME_PILLARS, SMART_HOME, simulateHome, whereIs } from '../labs/iot/smarthome';
import { controllerFor, sayRule, type IoTDesign } from '../labs/iot/engine';
import { GREENHOUSE_SCENARIO, HOME_SCENARIO } from '../labs/iot/scenarios';

const good: IoTDesign = {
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
  pillars: Object.fromEntries(HOME_PILLARS.map((p) => [p.id, p.pillar])),
};

const failing = (d: IoTDesign) => SMART_HOME.mark(d).criteria.filter((c) => !c.met).map((c) => c.id);

describe('IoTCraft smart home', () => {
  it('follows the family member around the house', () => {
    expect(whereIs(3 * 3600)).toBe('bed');
    expect(whereIs(7 * 3600 + 60)).toBe('hall');
    expect(whereIs(12 * 3600)).toBe('out');
    expect(whereIs(20 * 3600)).toBe('living');
  });
  it('passes a well designed home', () => {
    expect(failing(good)).toEqual([]);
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
    expect(failing({ ...good, connected: { ...good.connected, router: false } })).toEqual(['alert']);
  });
  it('sends the alert at 13:00', () => {
    const f = simulateHome(good).frames.find((x) => x.actuators.phone && x.t > 12 * 3600)!;
    expect(f.t).toBe(13 * 3600);
  });
  it('fails everything for an empty design', () => {
    expect(SMART_HOME.mark(SMART_HOME.initial()).score).toBe(0);
  });
});

describe('IoTCraft engine', () => {
  it('reads rules in plain English', () => {
    expect(sayRule(HOME_SCENARIO, good.rules[0])).toBe('When the motion sensor detects motion, switch the hall light on.');
    expect(sayRule(GREENHOUSE_SCENARIO, { sensor: 'temp', op: '>', value: 26, actuator: 'vent', action: 'on' })).toBe(
      'When the temperature sensor is above 26 °C, open the roof vent.',
    );
  });
  it('ignores rules for unconnected devices', () => {
    const ctl = controllerFor({ ...good, connected: { ...good.connected, lamp: false } }, HOME_SCENARIO.assets);
    expect(ctl({ motion: true, temp: 20, door: false }, 0, { lamp: false, heater: false, phone: false }).lamp).toBe(false);
  });
  it('every scenario simulates a day of minutes', () => {
    for (const s of [GREENHOUSE_SCENARIO, HOME_SCENARIO]) expect(s.simulate(s.activity.initial()).frames.length).toBe(1441);
  });
});
