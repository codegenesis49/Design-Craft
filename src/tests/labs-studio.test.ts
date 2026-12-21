import { describe, expect, it } from 'vitest';
import { LocalStudio } from '../labs/studio/api';
import { summarise } from '../labs/studio/model';
import { scenarioById } from '../labs/logic/scenarios';
import '../labs/embedded/thermostat';

function memory() {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) };
}
const node = (id: string, type: string) => ({ id, type, x: 0, y: 0 });
const wire = (id: string, a: string, b: string, port = 'in') => ({ id, from: { node: a, port: 'out' }, to: { node: b, port } });

describe('Teaching Studio', () => {
  it('stores a mixed assignment, submissions and summarises by objective', async () => {
    const api = new LocalStudio(memory());
    const c = await api.createClass({ name: '10C', qualification: 'ocr-j277', pupils: ['Ada', 'Bilal'] });
    const a = await api.saveAssignment({
      classId: c.id, title: 'Smart city', kind: 'classwork', instructions: '', due: null, gamified: false, status: 'published',
      items: [
        { activityId: 'logic.streetlight', version: 1, mode: 'guided', feedback: 'full' },
        { activityId: 'embedded.thermostat', version: 1, mode: 'independent', feedback: 'criteria' },
      ],
    });
    const s = scenarioById('streetlight')!;
    const circuit = (gate: string) => ({ nodes: [node('d', 'ldr'), node('m', 'pir'), node('g', gate), node('l', 'lamp')], wires: [wire('1', 'd', 'g', 'a'), wire('2', 'm', 'g', 'b'), wire('3', 'g', 'l')] });
    for (const [pupil, gate] of [[c.pupils[0], 'and'], [c.pupils[1], 'or']] as const) {
      const art = { circuit: circuit(gate), tested: ['00', '01', '10', '11'] };
      await api.submit({ assignmentId: a.id, activityId: s.activity.id, version: 1, pupilId: pupil.id, artefact: art, result: s.activity.mark(art) });
    }
    const subs = await api.submissions(a.id);
    expect(subs).toHaveLength(2);
    expect((subs[0].artefact as any).circuit.nodes).toHaveLength(4);
    const sum = summarise(a, c.pupils, subs);
    expect(sum.rows.map((r) => [r.pupil.name, r.total, r.max])).toEqual([['Ada', 4, 10], ['Bilal', 3, 10]]);
    expect([...sum.misconceptions.keys()]).toEqual(['and-or-confusion']);
    expect(sum.objectives.get('j277-2.4.combine')).toEqual({ awarded: 3, possible: 4 });
  });
});
