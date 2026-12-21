import { describe, expect, it } from 'vitest';
import { PARTS, PURPOSE, THERMOSTAT, simulate } from '../labs/embedded/thermostat';

const sorted = Object.fromEntries(PARTS.map((p) => [p.id, p.role]));
describe('Embedded thermostat', () => {
  it('starts with failing defaults (too hot, no setback, rapid switching)', () => {
    const r = THERMOSTAT.mark(THERMOSTAT.initial());
    expect(r.score).toBe(0);
  });
  it('passes a sensible configuration', () => {
    const c = { ...THERMOSTAT.initial(), ipo: sorted, dayTarget: 20.5, nightTarget: 16, band: 0.5, dayStart: 6.5, purpose: PURPOSE.answer };
    const r = THERMOSTAT.mark(c);
    expect(r.criteria.filter((x) => !x.met).map((x) => [x.id, x.feedback])).toEqual([]);
  });
  it('flags rapid switching without a margin', () => {
    const c = { ...THERMOSTAT.initial(), ipo: sorted, dayTarget: 20.5, nightTarget: 16, band: 0, dayStart: 6.5, purpose: 0 };
    const wear = THERMOSTAT.mark(c).criteria.find((x) => x.id === 'wear')!;
    expect(wear.met).toBe(false);
    expect(wear.misconception).toBe('no-hysteresis');
  });
  it('logs heater changes', () => {
    const { log } = simulate({ ...THERMOSTAT.initial(), band: 0.5 });
    expect(log[0].message).toBe('Heating switched ON');
  });
});
