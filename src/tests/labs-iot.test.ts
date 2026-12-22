import { describe, expect, it } from 'vitest';
import { GREENHOUSE, GREENHOUSE_LEGACY, PILLAR_ITEMS, simulate, type GreenhouseDesign } from '../labs/iot/greenhouse';
import { normalise } from '../labs/iot/engine';

// Saved in the first version's format (device ids, no places): still read.
const good = {
  devices: ['temp', 'soil', 'vent', 'pump', 'gateway', 'dashboard'],
  connected: { temp: true, soil: true, vent: true, pump: true, gateway: true },
  rules: [
    { sensor: 'temp', op: '>', value: 26, actuator: 'vent', action: 'on' },
    { sensor: 'temp', op: '<', value: 22, actuator: 'vent', action: 'off' },
    { sensor: 'soil', op: '<', value: 40, actuator: 'pump', action: 'on' },
    { sensor: 'soil', op: '>', value: 60, actuator: 'pump', action: 'off' },
  ],
  security: { password: true, encryption: true },
  pillars: Object.fromEntries(PILLAR_ITEMS.map((p) => [p.id, p.pillar])),
} as unknown as GreenhouseDesign;

describe('IoT greenhouse', () => {
  it('passes a well designed system', () => {
    const r = GREENHOUSE.mark(good);
    expect(r.criteria.filter((c) => !c.met).map((c) => [c.id, c.feedback])).toEqual([]);
  });
  it('overheats and dries out with no automation', () => {
    const { frames } = simulate({ ...good, rules: [] });
    expect(Math.max(...frames.map((f) => f.state.temp))).toBeGreaterThan(34);
    expect(Math.min(...frames.map((f) => f.state.soil))).toBeLessThan(30);
  });
  it('explains a pump with no off rule', () => {
    const r = GREENHOUSE.mark({ ...good, rules: good.rules.slice(0, 3) });
    const water = r.criteria.find((c) => c.id === 'water')!;
    expect(water.met).toBe(false);
    expect(water.misconception).toBe('no-off-rule');
  });
  it('ignores rules for devices that are not connected', () => {
    const r = GREENHOUSE.mark({ ...good, connected: { ...good.connected, vent: false } });
    expect(r.criteria.find((c) => c.id === 'cool')!.met).toBe(false);
    expect(r.criteria.find((c) => c.id === 'built')!.misconception).toBe('device-not-connected');
  });
  it('reads the garden, not the greenhouse, when the temperature sensor is outside', () => {
    const d = normalise(good, GREENHOUSE_LEGACY);
    const moved = { ...d, devices: d.devices.map((p) => (p.id === 'temp' ? { ...p, spot: 'gh-outside' } : p)) };
    const r = GREENHOUSE.mark(moved);
    expect(r.criteria.find((c) => c.id === 'built')!.misconception).toBe('device-wrong-place');
    expect(r.criteria.find((c) => c.id === 'cool')!.met).toBe(false);
  });
});
