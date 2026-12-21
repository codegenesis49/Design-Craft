import { describe, expect, it } from 'vitest';
import { BRIEFS, boot, canPlace, defaults, exampleBuild, markBrief, remove, totals, type Build } from '../labs/systems/builder';

describe('Computer Builder', () => {
  it('boots a complete build through every stage', () => {
    const r = boot(exampleBuild());
    expect(r.booted).toBe(true);
    expect(r.steps.map((s) => s.stage).filter((s, i, a) => a.indexOf(s) === i)).toEqual(['power', 'firmware', 'post', 'boot-device', 'load-os', 'desktop']);
    expect(r.bootDevice).toBe('bay1');
  });
  it('explains missing parts', () => {
    const b = exampleBuild();
    const without = (...slots: (keyof Build)[]) => { const c = { ...b }; for (const s of slots) delete c[s]; return boot(c).failure; };
    expect(without('ram1')).toBe('no-ram');
    expect(without('socket', 'cooler')).toBe('no-cpu');
    expect(without('psu')).toBe('no-psu');
    expect(without('bay1')).toBe('no-storage');
    expect(without('cooler')).toBe('overheat');
    expect(boot({ ...b, bay1: { kind: 'ssd', props: { tb: 0.5, os: 'empty' } } }).failure).toBe('no-os');
    expect(boot({ ...b, psu: { kind: 'psu', props: { watts: 250 } }, pcie16: { kind: 'gpu', props: { tier: 'high' } } }).failure).toBe('no-power');
  });
  it('checks slots and dependencies', () => {
    expect(canPlace({}, 'cpu', 'socket')).toMatchObject({ ok: false, reason: expect.stringMatching(/motherboard first/) });
    expect(canPlace({ board: defaults('motherboard') }, 'ram', 'socket')).toMatchObject({ ok: false });
    expect(canPlace({ board: defaults('motherboard') }, 'ram', 'ram2')).toEqual({ ok: true });
    const r = remove(exampleBuild(), 'board');
    expect(r.socket).toBeUndefined();
    expect(r.bay1).toBeDefined();
  });
  it('totals power and RAM', () => {
    const b = { ...exampleBuild(), ram2: { kind: 'ram' as const, props: { gb: 16 } } };
    expect(totals(b).ram).toBe(24);
    expect(totals(b).power).toBeLessThan(totals(b).capacity);
  });
  it('marks the office brief', () => {
    const office = BRIEFS[0];
    const b: Build = { ...exampleBuild(), pcie1: defaults('nic'), usb3: defaults('printer') };
    expect(markBrief(office, b).filter((n) => !n.met).map((n) => n.id)).toEqual([]);
    expect(markBrief(office, exampleBuild()).filter((n) => !n.met).map((n) => n.id)).toEqual(['print', 'wired']);
  });
});
