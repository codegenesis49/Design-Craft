import { describe, expect, it } from 'vitest';
import { scenarioById } from '../labs/logic/scenarios';
import { expression, truthTable, type Circuit } from '../labs/logic/model';
import { visibleFeedback } from '../labs/core/activity';

const node = (id: string, type: string, props?: Record<string, string>) => ({ id, type, x: 0, y: 0, props });
const wire = (id: string, a: string, b: string, port = 'in') => ({ id, from: { node: a, port: 'out' }, to: { node: b, port } });

const street = scenarioById('streetlight')!;
const and: Circuit = {
  nodes: [node('d', 'ldr'), node('m', 'pir'), node('g', 'and'), node('l', 'lamp')],
  wires: [wire('w1', 'd', 'g', 'a'), wire('w2', 'm', 'g', 'b'), wire('w3', 'g', 'l')],
};
const all = ['00', '01', '10', '11'];

describe('LogicCraft streetlight', () => {
  it('awards full marks for a correct, fully tested circuit', () => {
    const r = street.activity.mark({ circuit: and, tested: all });
    expect(r.score).toBe(4);
    expect(r.max).toBe(4);
  });

  it('accepts an equivalent circuit with a different layout', () => {
    // NOT(NOT dark OR NOT motion) == dark AND motion (De Morgan)
    const c: Circuit = {
      nodes: [node('d', 'ldr'), node('m', 'pir'), node('n1', 'not'), node('n2', 'not'), node('o', 'or'), node('n3', 'not'), node('l', 'lamp')],
      wires: [wire('a', 'd', 'n1', 'a'), wire('b', 'm', 'n2', 'a'), wire('c', 'n1', 'o', 'a'), wire('e', 'n2', 'o', 'b'), wire('f', 'o', 'n3', 'a'), wire('g', 'n3', 'l')],
    };
    expect(street.activity.mark({ circuit: c, tested: all }).score).toBe(4);
  });

  it('explains an OR circuit and tags the misconception', () => {
    const c = { ...and, nodes: and.nodes.map((n) => (n.id === 'g' ? { ...n, type: 'or' } : n)) };
    const r = street.activity.mark({ circuit: c, tested: all });
    const off = r.criteria.find((x) => x.id === 'off')!;
    expect(off.met).toBe(false);
    expect(off.misconception).toBe('and-or-confusion');
    expect(off.feedback).toContain('daylight, movement');
    expect(r.score).toBe(3);
  });

  it('flags a sensor that is placed but not wired', () => {
    const c: Circuit = { nodes: [...and.nodes], wires: [wire('w1', 'd', 'l')] };
    const r = street.activity.mark({ circuit: c, tested: [] });
    expect(r.criteria[0].met).toBe(false);
    expect(r.criteria[0].feedback).toContain('Motion sensor');
  });

  it('hides hints unless the feedback policy is full', () => {
    const r = street.activity.mark({ circuit: { nodes: [], wires: [] }, tested: [] });
    expect(visibleFeedback(r, 'criteria')!.criteria.every((c) => !('hint' in c))).toBe(true);
    expect(visibleFeedback(r, 'score')!.criteria).toEqual([]);
    expect(visibleFeedback(r, 'none')).toBeNull();
  });

  it('builds the truth table and expression', () => {
    expect(truthTable(and).map((r) => r.outputs[0])).toEqual([false, false, false, true]);
    expect(expression(and, 'l')).toBe('(Darkness sensor AND Motion sensor)');
  });
});

describe('Other LogicCraft scenarios', () => {
  it('marks the three-input alarm by equivalence', () => {
    const s = scenarioById('alarm')!;
    const c: Circuit = {
      nodes: [node('s', 'armed'), node('w', 'window'), node('m', 'pir'), node('o', 'or'), node('a', 'and'), node('z', 'buzzer')],
      wires: [wire('1', 'w', 'o', 'a'), wire('2', 'm', 'o', 'b'), wire('3', 's', 'a', 'a'), wire('4', 'o', 'a', 'b'), wire('5', 'a', 'z')],
    };
    const keys = ['000', '001', '010', '011', '100', '101', '110', '111'];
    expect(s.activity.mark({ circuit: c, tested: keys }).score).toBe(4);
  });
});
