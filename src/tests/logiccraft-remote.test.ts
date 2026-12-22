import { afterEach, describe, expect, it } from 'vitest';
import { BUILT_IN, CHALLENGES, challengeActivity, inputSpecs, outputDef, challengeById, markChallenge, nextChallenge, startCircuit } from '../labs/logic/challenges';
import { applyList, loadChallenges, mergeChallenges, rowProblems, toInputNames, type ChallengeRow } from '../labs/logic/remote';
import { exitQuestion } from '../labs/logic/ui/Exit';
import { toCircuit, parse } from '../labs/logic/expr';

const row = (over: Partial<ChallengeRow> = {}): ChallengeRow => ({
  n: 60,
  status: 'published',
  tier: 'intermediate',
  kind: 'build',
  title: 'Café door',
  brief: 'Open the café door when someone arrives and the café is open.',
  env: 'restaurant',
  vars: ['motion', 'open'],
  output: 'doors',
  expected: 'A AND B',
  hints: ['Both must be 1.'],
  ...over,
});

afterEach(() => applyList([...BUILT_IN]));

describe('LogicCraft challenges from the database', () => {
  it('reads expressions written with letters or input names', () => {
    expect(toInputNames('A AND NOT B', ['motion', 'open'])).toEqual({ ok: true, text: 'motion AND NOT open' });
    expect(toInputNames('motion and open', ['motion', 'open'])).toEqual({ ok: true, text: 'motion AND open' });
    expect(toInputNames('A AND C', ['motion', 'open']).ok).toBe(false);
    expect(toInputNames('A AND', ['motion', 'open']).ok).toBe(false);
  });

  it('explains every problem with a row instead of breaking the page', () => {
    expect(rowProblems(row())).toEqual([]);
    expect(rowProblems(row({ env: 'spaceship' }))[0]).toMatch(/no scene/);
    expect(rowProblems(row({ vars: ['motion', 'lock'] })).join(' ')).toMatch(/no input "lock"/);
    expect(rowProblems(row({ output: 'lamp' })).join(' ')).toMatch(/no output/);
    expect(rowProblems(row({ kind: 'debug' })).join(' ')).toMatch(/Faulty starting circuit/);
    expect(rowProblems(row({ exit: { prompt: 'Which?', options: ['x'], answer: 0, explain: 'Because.' } })).join(' ')).toMatch(/exit question/);
    expect(mergeChallenges([row({ env: 'spaceship' })])).toHaveLength(BUILT_IN.length);
  });

  it('adds, replaces and hides challenges, and ignores drafts', () => {
    const list = mergeChallenges([
      row(),
      row({ n: 1, title: 'Switch on the hall light', env: 'bench', vars: ['A'], output: 'lamp', expected: 'A', tier: 'beginner' }),
      row({ n: 2, status: 'hidden' }),
      row({ n: 61, status: 'draft' }),
    ]);
    expect(list.find((c) => c.n === 60)?.expected).toBe('motion AND open');
    expect(list.find((c) => c.n === 1)?.title).toBe('Switch on the hall light');
    expect(list.some((c) => c.n === 2)).toBe(false);
    expect(list.some((c) => c.n === 61)).toBe(false);
    // A new intermediate challenge goes at the end of the intermediate level.
    const at = list.findIndex((c) => c.n === 60);
    expect(list[at - 1].tier).toBe('intermediate');
    expect(list[at + 1].tier).toBe('advanced');
    // ...or straight after the challenge it names.
    const placed = mergeChallenges([row({ after: 11 })]);
    expect(placed[placed.findIndex((c) => c.n === 11) + 1].n).toBe(60);
  });

  it('a database challenge is marked, ordered and given an exit question like a built-in one', () => {
    applyList(mergeChallenges([row({ after: 47, exit: { prompt: 'When does the door open?', options: ['Movement only', 'Movement and open'], answer: 1, explain: 'Both inputs must be 1.' } })]));
    const c = challengeById('60')!;
    expect(c).toBeDefined();
    expect(nextChallenge(challengeById('47')!).n).toBe(60);
    expect(challengeActivity(c).title).toBe('60. Café door');
    const p = parse(c.expected);
    if (!p.ok) throw new Error(p.error);
    const out = outputDef(c);
    const right = markChallenge(c, { circuit: toCircuit(p.ast, { inputs: inputSpecs(c), output: { type: out.type, label: out.label } }).circuit, tested: [] });
    expect(right.rows.every((r) => r.correct)).toBe(true);
    expect(markChallenge(c, { circuit: startCircuit(c), tested: [] }).rows.every((r) => r.correct)).toBe(false);
    expect(exitQuestion(c).prompt).toBe('When does the door open?');
  });

  it('keeps the built-in challenges when the database cannot be reached or is not set up', async () => {
    expect(await loadChallenges(null)).toBe('built-in');
    expect(CHALLENGES).toHaveLength(BUILT_IN.length);
    const broken = { rpc: () => ({ abortSignal: async () => ({ data: null, error: { code: 'PGRST202', message: 'not found' } }) }) };
    expect(await loadChallenges(broken as never)).toBe('built-in');
    expect(CHALLENGES).toHaveLength(BUILT_IN.length);
    const working = { rpc: () => ({ abortSignal: async () => ({ data: { stamp: 's1', challenges: [row()] }, error: null }) }) };
    expect(await loadChallenges(working as never)).toBe('database');
    expect(CHALLENGES).toHaveLength(BUILT_IN.length + 1);
  });
});
