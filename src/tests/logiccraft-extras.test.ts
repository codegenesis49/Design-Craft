import { describe, expect, it } from 'vitest';
import { historyReducer, type History } from '../labs/logic/history';
import { blend } from '../labs/logic/propagation';
import { evaluate, COMPONENTS, type Circuit } from '../labs/logic/model';
import { levels } from '../labs/logic/analyse';
import { equivalent, parse, toCircuit, combinationsOf, evalAst, variables } from '../labs/logic/expr';
import { introduceFault, diagnosticQuestion } from '../labs/logic/ui/Demo';
import { QUESTIONS, markQuestion, questionVars } from '../labs/logic/questions';
import { lightLevel, rescueRound, greenhouseRun } from '../labs/logic/ui/Arcade';
import { route } from '../labs/logic/routing';
import { addAttempt, EMPTY, statusOf, topicState, streak } from '../labs/logic/mastery';
import { validProject } from '../labs/logic/projects';
import { challengeById } from '../labs/logic/challenges';
import type { World } from '../labs/logic/worlds/store';

const ast = (s: string) => {
  const r = parse(s);
  if (!r.ok) throw new Error(r.error);
  return r.ast;
};

describe('undo history', () => {
  it('groups a drag into one undo step and clears redo on a new change', () => {
    let h: History<number> = { past: [], present: 0, future: [] };
    h = historyReducer(h, { type: 'set', value: 1 });
    h = historyReducer(h, { type: 'set', value: 2, group: 'drag' });
    h = historyReducer(h, { type: 'set', value: 3, group: 'drag' });
    expect(h.past).toEqual([0, 1]);
    h = historyReducer(h, { type: 'undo' });
    expect(h.present).toBe(1);
    h = historyReducer(h, { type: 'redo' });
    expect(h.present).toBe(3);
    h = historyReducer(h, { type: 'undo' });
    h = historyReducer(h, { type: 'set', value: 9 });
    expect(h.future).toEqual([]);
  });
});

describe('signal propagation display', () => {
  it('reveals the new state one level at a time, outputs last', () => {
    const { circuit } = toCircuit(ast('A AND B'), { output: { type: 'lamp', label: 'Q' } });
    const lv = levels(circuit);
    const snap = (env: Record<string, boolean>) => {
      const r = evaluate(circuit, env);
      return { ports: r.ports, inputs: r.inputs, wires: r.wires };
    };
    const before = snap({ A: true, B: false });
    const after = snap({ A: true, B: true });
    const lamp = circuit.nodes.find((n) => COMPONENTS[n.type]?.kind === 'output')!;
    const gate = circuit.nodes.find((n) => n.type === 'and')!;
    expect(blend(before, after, circuit, lv.of, 1).inputs[`${lamp.id}.in`]).toBeFalsy();
    const last = blend(before, after, circuit, lv.of, lv.max + 1);
    expect(last.inputs[`${lamp.id}.in`]).toBe(true);
    expect(last.ports[`${gate.id}.out`]).toBe(true);
  });
});

describe('teacher demonstration tools', () => {
  it('introduces a fault that changes the behaviour', () => {
    const { circuit } = toCircuit(ast('A AND B'), { output: { type: 'streetlight', label: 'Q' } });
    const f = introduceFault(circuit, () => 0)!;
    expect(f.description).toMatch(/AND gate has been swapped for OR/);
    expect(f.circuit.nodes.some((n) => n.type === 'or')).toBe(true);
  });
  it('removing a NOT keeps the circuit connected', () => {
    const { circuit } = toCircuit(ast('A AND NOT B'), { output: { type: 'lamp', label: 'Q' } });
    const nots = circuit.nodes.filter((n) => ['and', 'or', 'not'].includes(n.type));
    const idx = nots.findIndex((n) => n.type === 'not');
    const f = introduceFault(circuit, () => (idx + 0.5) / nots.length)!;
    expect(f.description).toMatch(/NOT/);
    const out = circuit.nodes.find((n) => n.type === 'lamp')!.id;
    const r = evaluate(f.circuit, { A: true, B: true });
    expect(r.out[out]).toBe(true);
  });
  it('writes a diagnostic question from the current situation', () => {
    const world = { env: 'streetlight', conditions: { dark: false, motion: true } } as unknown as World;
    const q = diagnosticQuestion(challengeById('11')!, world, {});
    expect(q.text).toMatch(/daylight/i);
    expect(q.text).toMatch(/Should the streetlight switch on\?/);
    expect(q.correct).toBe(false);
  });
});

describe('question bank', () => {
  it('every question has full metadata and a model answer that scores full marks', () => {
    expect(QUESTIONS.length).toBeGreaterThanOrEqual(18);
    for (const q of QUESTIONS) {
      expect(q.specification).toBe('OCR J277');
      expect(q.criteria.length).toBeGreaterThan(0);
      expect(q.model.length).toBeGreaterThan(0);
      if (q.options) {
        const i = q.options.findIndex((o) => o.correct);
        expect(i).toBeGreaterThanOrEqual(0);
        expect(markQuestion(q, { choice: i }).score).toBe(q.marks);
        const wrong = q.options.findIndex((o) => !o.correct);
        expect(markQuestion(q, { choice: wrong }).feedback.length).toBeGreaterThan(0);
      }
    }
  });
  it('marks truth tables with partial credit', () => {
    const q = QUESTIONS.find((x) => x.id === 'q05')!;
    const vars = questionVars(q);
    const rows = combinationsOf(vars).map((r) => evalAst(ast(q.behaviour!), r));
    expect(markQuestion(q, { table: rows }).score).toBe(3);
    const twoWrong = rows.map((v, i) => (i < 2 ? !v : v));
    expect(markQuestion(q, { table: twoWrong }).score).toBe(2);
  });
  it('accepts any equivalent expression', () => {
    const q = QUESTIONS.find((x) => x.id === 'q17')!;
    expect(markQuestion(q, { expression: 'NOT B AND A' }).score).toBe(q.marks);
    expect(markQuestion(q, { expression: 'A AND B' }).score).toBeLessThan(q.marks);
  });
});

describe('Logic Arcade generators', () => {
  it('Light It Up levels always have a winning switch setting', () => {
    for (let level = 0; level < 12; level++) {
      const { bulbs, target } = lightLevel(level, 42);
      expect(bulbs.length).toBeGreaterThanOrEqual(2);
      for (const b of bulbs) expect(evalAst(ast(b), target)).toBe(true);
    }
  });
  it('Circuit Rescue rounds have exactly the one broken gate to fix', () => {
    for (let level = 0; level < 10; level++) {
      const r = rescueRound(level, 7);
      expect(equivalent(r.faulty, r.good)).toBe(false);
      expect(r.answer).toBeGreaterThanOrEqual(0);
      expect(equivalent(r.options[r.answer].fixed, r.good)).toBe(true);
      expect(r.options[r.answer].label).toMatch(/^Change gate \d to (AND|OR)$/);
    }
  });
  it('drawn gate numbers match the repair options', () => {
    for (let level = 0; level < 10; level++) {
      const r = rescueRound(level, 11);
      const { circuit } = toCircuit(r.faulty, { output: { type: 'lamp', label: 'Q' } });
      const gates = circuit.nodes.filter((n) => n.type === 'and' || n.type === 'or');
      const out = circuit.nodes.find((n) => n.type === 'lamp')!.id;
      const vars = variables(r.good).sort();
      r.options.forEach((o, i) => {
        const swapped: Circuit = { ...circuit, nodes: circuit.nodes.map((n) => (n.id === gates[i].id ? { ...n, type: n.type === 'and' ? 'or' : 'and' } : n)) };
        for (const row of combinationsOf(vars)) expect(!!evaluate(swapped, row).out[out]).toBe(evalAst(o.fixed, row));
      });
    }
  });
  it('Save the Greenhouse rewards sensible logic', () => {
    const good = greenhouseRun('dry AND NOT rain AND water', 'hot');
    const flood = greenhouseRun('water', 'NOT hot');
    expect(good.health).toBeGreaterThan(flood.health);
  });
});

describe('routing', () => {
  it('ports facing each other close together never double back', () => {
    const pts = route({ x: 100, y: 50, dx: 1, dy: 0 }, { x: 120, y: 80, dx: -1, dy: 0 });
    for (let i = 1; i < pts.length; i++) {
      expect(pts[i].x === pts[i - 1].x || pts[i].y === pts[i - 1].y).toBe(true);
      expect(pts[i].x).toBeGreaterThanOrEqual(pts[i - 1].x);
    }
  });
});

describe('mastery', () => {
  it('needs repeated success in more than one context', () => {
    let r = EMPTY;
    for (let i = 0; i < 3; i++) r = addAttempt(r, { activity: `a${i}`, context: 'bench:build', topics: ['gate-and'], correct: true, hints: 0 }).record;
    expect(topicState(r, 'gate-and').mastered).toBe(false);
    r = addAttempt(r, { activity: 'a9', context: 'streetlight:build', topics: ['gate-and'], correct: true, hints: 0 }).record;
    expect(topicState(r, 'gate-and').mastered).toBe(true);
    expect(statusOf(r).next?.id).toBe('apprentice');
    r = addAttempt(r, { activity: 'b', context: 'bench:build', topics: ['binary-inputs'], correct: true, hints: 0 }).record;
    expect(statusOf(r).current?.id).toBe('apprentice');
  });
  it('counts consecutive days for the streak', () => {
    expect(streak(['2026-12-19', '2026-12-20', '2026-12-21'], '2026-12-21')).toBe(3);
    expect(streak(['2026-12-18', '2026-12-21'], '2026-12-21')).toBe(1);
  });
  it('rejects malformed imported projects', () => {
    expect(validProject({ nope: true })).toBe(false);
    expect(validProject(null)).toBe(false);
  });
});
