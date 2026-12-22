import { describe, expect, it } from 'vitest';
import {
  CHALLENGES,
  challengeById,
  diagnose,
  expectedAst,
  inputSpecs,
  markChallenge,
  outputDef,
  palette,
  startCircuit,
  type Challenge,
} from '../labs/logic/challenges';
import { parse, toCircuit } from '../labs/logic/expr';
import { COMPONENTS, type Circuit } from '../labs/logic/model';
import { allActivities } from '../labs/core/activity';

const all = (c: Challenge) => {
  const keys: string[] = [];
  for (let i = 0; i < 1 << c.vars.length; i++) keys.push(i.toString(2).padStart(c.vars.length, '0'));
  return keys;
};

const solve = (c: Challenge, expression = c.expected): Circuit => {
  const p = parse(expression);
  if (!p.ok) throw new Error(p.error);
  const out = outputDef(c);
  const inputs = { bright: { type: 'light', label: 'Light sensor', var: 'bright' }, ...inputSpecs(c) };
  return toCircuit(p.ast, { inputs, output: { type: out.type, label: out.label } }).circuit;
};

describe('LogicCraft challenge library', () => {
  it('has at least 40 challenges with unique ids and functional criteria', () => {
    expect(CHALLENGES.length).toBeGreaterThanOrEqual(40);
    expect(new Set(CHALLENGES.map((c) => c.id)).size).toBe(CHALLENGES.length);
    // Numbers are stable (saved links and progress); the list itself is in learning order.
    expect(CHALLENGES.map((c) => c.n).sort((a, b) => a - b)).toEqual(CHALLENGES.map((_, i) => i + 1));
    const tiers = ['beginner', 'intermediate', 'advanced', 'mastery'];
    expect(CHALLENGES.map((c) => tiers.indexOf(c.tier))).toEqual(CHALLENGES.map((c) => tiers.indexOf(c.tier)).sort());
    for (const c of CHALLENGES) {
      expect(() => expectedAst(c)).not.toThrow();
      expect(c.hints.length).toBeGreaterThan(0);
      if (c.expected.includes(' ') && !c.given && c.kind !== 'table' && c.kind !== 'equivalence') expect(c.brief).not.toContain(c.expected); // never reveals the expression
      for (const p of palette(c)) expect(COMPONENTS[p.type], `${c.id} ${p.type}`).toBeDefined();
    }
    const registered = allActivities().filter((a) => a.id.startsWith('logic.c'));
    expect(registered).toHaveLength(CHALLENGES.length);
  });

  it('awards full marks to the model circuit for every circuit challenge', () => {
    for (const c of CHALLENGES.filter((x) => ['build', 'debug', 'optimise'].includes(x.kind))) {
      const r = markChallenge(c, { circuit: solve(c), tested: all(c) });
      expect(r.score, `${c.id}: ${JSON.stringify(r.criteria.filter((x) => !x.met))}`).toBe(r.max);
    }
  });

  it('accepts a different but equivalent circuit', () => {
    const c = challengeById('11')!;
    // NOT (NOT dark OR NOT motion)
    const r = markChallenge(c, { circuit: solve(c, 'NOT (NOT dark OR NOT motion)'), tested: all(c) });
    expect(r.score).toBe(r.max);
  });

  it('marks the OR streetlight wrong with a diagnostic table and contextual feedback', () => {
    const c = challengeById('11')!;
    const r = markChallenge(c, { circuit: solve(c, 'dark OR motion'), tested: all(c) });
    const logic = r.criteria.find((x) => x.id === 'logic')!;
    expect(logic.met).toBe(false);
    expect(logic.misconception).toBe('and-or-confusion');
    expect(logic.feedback).toContain('Your streetlight switches on when it is daylight and movement is detected');
    expect(r.rows.map((x) => `${x.key}:${x.expected ? 1 : 0}${x.actual ? 1 : 0}`).join(' ')).toBe('00:00 01:01 10:01 11:11');
  });

  it('gives progressively more detailed hints', () => {
    const c = challengeById('11')!;
    const wrong = solve(c, 'dark OR motion');
    const h0 = markChallenge(c, { circuit: wrong, tested: [], hintsUsed: 0 }).criteria.find((x) => x.id === 'logic')!.hint;
    const h2 = markChallenge(c, { circuit: wrong, tested: [], hintsUsed: 2 }).criteria.find((x) => x.id === 'logic')!.hint;
    expect(h0).not.toBe(h2);
    expect(h0).not.toMatch(/AND/);
  });

  it('starts every debugging challenge with a faulty circuit', () => {
    for (const c of CHALLENGES.filter((x) => x.kind === 'debug' || x.kind === 'optimise')) {
      const r = markChallenge(c, { circuit: startCircuit(c), tested: all(c) });
      expect(r.score, c.id).toBeLessThan(r.max);
    }
  });

  it('marks a sensor configuration fault through realistic readings', () => {
    const c = challengeById('35')!;
    const faulty = startCircuit(c);
    expect(diagnose(c, faulty).rows.some((r) => !r.correct)).toBe(true);
    const fixed = { ...faulty, nodes: faulty.nodes.map((n) => (n.type === 'thermo' ? { ...n, props: { ...n.props, above: true } } : n)) };
    expect(diagnose(c, fixed).rows.every((r) => r.correct)).toBe(true);
  });

  it('accepts an inverted light sensor as a repair of the back-to-front streetlight', () => {
    const c = challengeById('36')!;
    const r = markChallenge(c, { circuit: solve(c, 'NOT bright AND motion'), tested: all(c) });
    expect(r.score).toBe(r.max);
  });

  it('enforces a gate limit only when the challenge sets one', () => {
    const c = challengeById('39')!;
    const big = markChallenge(c, { circuit: startCircuit(c), tested: all(c) });
    expect(big.criteria.find((x) => x.id === 'logic')!.met).toBe(true);
    expect(big.criteria.find((x) => x.id === 'limit')!.met).toBe(false);
  });

  it('marks truth tables, expressions and equivalence questions', () => {
    const t = challengeById('6')!;
    expect(markChallenge(t, { circuit: { nodes: [], wires: [] }, tested: [], answers: { '00': false, '01': false, '10': false, '11': true } }).score).toBe(3);
    expect(markChallenge(t, { circuit: { nodes: [], wires: [] }, tested: [], answers: { '00': false, '01': true, '10': true, '11': true } }).score).toBe(1);
    const e = challengeById('29')!;
    expect(markChallenge(e, { circuit: { nodes: [], wires: [] }, tested: [], expression: 'A AND (B OR C)' }).score).toBe(3);
    expect(markChallenge(e, { circuit: { nodes: [], wires: [] }, tested: [], expression: '(A AND B) OR (A AND C)' }).score).toBe(3);
    expect(markChallenge(e, { circuit: { nodes: [], wires: [] }, tested: [], expression: 'A AND B OR C' }).score).toBe(1);
    expect(markChallenge(e, { circuit: { nodes: [], wires: [] }, tested: [], expression: 'A AND (B OR' }).score).toBe(0);
    const q = challengeById('30')!;
    expect(markChallenge(q, { circuit: { nodes: [], wires: [] }, tested: [], choice: 1 }).score).toBe(2);
    expect(markChallenge(q, { circuit: { nodes: [], wires: [] }, tested: [], choice: 0 }).score).toBe(0);
  });

  it('requires every combination to be tested in the simulation', () => {
    const c = challengeById('15')!;
    const r = markChallenge(c, { circuit: solve(c), tested: ['000', '111'] });
    expect(r.criteria.find((x) => x.id === 'tested')!.feedback).toContain('6 of 8');
  });
});
