import { describe, expect, it } from 'vitest';
import type { ActivityDefinition } from '../labs/core/activity';
import { BUILD_OFFICE, BUILD_VIDEO, EMBEDDED_CLASSIFY, FDE_PREDICT, MEMORY_QUIZ, OS_QUIZ, PERFORMANCE, PROGRAM_SUM, PROGRAM_TRIPLE, STORAGE, STORAGE_SET, SYSTEMS_ACTIVITIES, TROUBLESHOOT, TROUBLE_SET, UTILITY_QUIZ, predictQuestions } from '../labs/systems/activities';
import { defaults, exampleBuild } from '../labs/systems/builder';
import { WORKLOADS, bestUpgrade, seconds, BASE_CPU } from '../labs/systems/performance';
import { objective } from '../labs/core/curriculum';

const full = (r: { score: number; max: number }) => expect(r.score).toBe(r.max);

describe('SystemsCraft activities', () => {
  it('start at zero and use known objectives', () => {
    for (const a of [...SYSTEMS_ACTIVITIES, EMBEDDED_CLASSIFY.def] as ActivityDefinition<any>[]) {
      expect(a.mark(a.initial()).score).toBe(0);
      for (const o of [...a.objectives, ...a.criteria.map((c) => c.objective)]) expect(objective(o), o).toBeDefined();
    }
  });
  it('marks a correct office build', () => {
    full(BUILD_OFFICE.mark({ build: { ...exampleBuild(), pcie1: defaults('nic'), usb3: defaults('printer') } }));
    const r = BUILD_OFFICE.mark({ build: { ...exampleBuild(), ram1: undefined } });
    expect(r.criteria[0].feedback).toMatch(/no ram installed/);
  });
  it('marks a correct video workstation', () => {
    const b = { ...exampleBuild(), socket: { kind: 'cpu' as const, props: { clock: 3.2, cores: 8, cache: 32 } }, ram1: { kind: 'ram' as const, props: { gb: 32 } }, pcie16: defaults('gpu'), bay2: { kind: 'hdd' as const, props: { tb: 4, os: 'empty' } }, display: { kind: 'monitor' as const, props: { res: '3840x2160' } }, psu: { kind: 'psu' as const, props: { watts: 650 } } };
    full(BUILD_VIDEO.mark({ build: b }));
  });
  it('marks perfect predictions', () => {
    const qs = predictQuestions();
    full(FDE_PREDICT.mark({ answers: Object.fromEntries(qs.map((q) => [q.index, q.answer])) }));
  });
  it('runs pupil programs against tests', () => {
    full(PROGRAM_SUM.def.mark({ cells: { 0: 'INPUT', 1: 'STORE 14', 2: 'INPUT', 3: 'ADD 14', 4: 'STORE 15', 5: 'OUTPUT 15', 6: 'HALT' } }));
    full(PROGRAM_TRIPLE.def.mark({ cells: { 0: 'INPUT', 1: 'STORE 14', 2: 'ADD 14', 3: 'ADD 14', 4: 'STORE 15', 5: 'OUTPUT 15', 6: 'HALT' } }));
    const r = PROGRAM_SUM.def.mark({ cells: { 0: 'INPUT', 1: 'STORE 14', 2: 'INPUT', 3: 'ADD 14', 4: 'STORE 15', 5: 'OUTPUT 15', 6: '200' } });
    expect(r.criteria.find((c) => c.id === 'halts')!.met).toBe(false);
  });
  it('performance model favours the right upgrade per task', () => {
    const best = Object.fromEntries(WORKLOADS.map((w) => [w.id, bestUpgrade(w)]));
    expect(best).toMatchObject({ game: 'clock', video: 'cores', data: 'cache' });
    full(PERFORMANCE.mark({ choices: { game: 'clock', video: 'cores', data: 'cache' } }));
    const w = WORKLOADS[1];
    expect(seconds({ ...BASE_CPU, cores: 8 }, w).total).toBeLessThan(seconds(BASE_CPU, w).total);
  });
  it('marks quizzes, storage and troubleshooting', () => {
    for (const q of [OS_QUIZ, UTILITY_QUIZ, MEMORY_QUIZ, EMBEDDED_CLASSIFY]) full(q.def.mark({ answers: Object.fromEntries(q.items.map((i) => [i.id, i.answer])) }));
    full(STORAGE.mark({ choices: Object.fromEntries(STORAGE_SET.map((s) => [s.id, { device: s.accept[0], because: s.because.slice(0, 2) }])) }));
    full(TROUBLESHOOT.mark({ cases: Object.fromEntries(TROUBLE_SET.map((f) => [f.id, { tests: [f.key[0]], cause: f.cause, fix: f.fix }])) }));
    const guess = TROUBLESHOOT.mark({ cases: Object.fromEntries(TROUBLE_SET.map((f) => [f.id, { tests: [], cause: f.cause, fix: f.fix }])) });
    expect(guess.criteria.filter((c) => c.id.endsWith('cause')).every((c) => !c.met)).toBe(true);
  });
});
