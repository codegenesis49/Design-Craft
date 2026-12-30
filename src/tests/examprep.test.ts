import { describe, expect, it } from 'vitest';
import {
  allItems,
  contexts,
  findItems,
  getItem,
  papers,
  topics,
  toLiveQuestion,
  toWhiteboardQuestion,
} from '../examprep/bank';
import {
  hierarchyTarget,
  hierarchyScored,
  mark,
  markShort,
  markTable,
  checkTestData,
  normalise,
} from '../examprep/marking';
import {
  recommendations,
  topicEvidence,
  nextActivity,
} from '../examprep/insights';
import { emptyState, recordAttempt, type ExamState } from '../examprep/store';
import type { Item } from '../examprep/types';

/** The full-mark answer for each auto-marked kind. */
function perfect(item: Item): unknown {
  switch (item.kind) {
    case 'choice':
      return item.answer;
    case 'multi':
      return item.answers;
    case 'match':
      return Object.fromEntries(item.pairs.map((r, l) => [l, r]));
    case 'short':
      return { answers: item.accept.slice(0, item.answers).map((g) => g[0]) };
    case 'label':
      return Object.fromEntries(item.labels.map((l) => [l.id, l.answer[0]]));
    case 'categorise':
      return Object.fromEntries(item.cards.map((c, i) => [i, c.category]));
    case 'hierarchy':
      return Object.fromEntries(
        hierarchyScored(item).map((t) => [t, hierarchyTarget(item, t)]),
      );
    default:
      return undefined;
  }
}

describe('ExamPrep bank', () => {
  it('has unique ids and valid topics, sub-topics and contexts', () => {
    const ids = allItems.map((i) => i.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const item of allItems) {
      const topic = topics.find((t) => t.id === item.topic);
      expect(topic, item.id).toBeTruthy();
      expect(
        topic!.subtopics.some((s) => s.id === item.subtopic),
        item.id,
      ).toBe(true);
      if (item.context) expect(contexts[item.context], item.id).toBeTruthy();
      expect(item.marks, item.id).toBeGreaterThan(0);
    }
  });

  it('covers all six R050 topic areas', () => {
    expect(topics.map((t) => t.code)).toEqual([
      'TA1',
      'TA2',
      'TA3',
      'TA4',
      'TA5',
      'TA6',
    ]);
    for (const t of topics)
      expect(findItems({ topic: t.id }).length, t.code).toBeGreaterThanOrEqual(
        5,
      );
  });

  it('builds mock papers worth 70 marks from existing items', () => {
    for (const p of papers) {
      const items = p.sections.flatMap((s) => s.items);
      for (const id of items)
        expect(getItem(id), `${p.id}: ${id}`).toBeTruthy();
      const total = items.reduce((n, id) => n + getItem(id)!.marks, 0);
      expect(total, p.id).toBe(70);
      expect(p.minutes).toBe(90);
    }
  });

  it('gives full marks for the correct answer to every auto-marked item', () => {
    for (const item of allItems) {
      const v = perfect(item);
      if (v === undefined) continue;
      const o = mark(item, v);
      expect(o.score, item.id).toBe(item.marks);
      expect(o.max, item.id).toBe(item.marks);
      expect(o.tags, item.id).toEqual([]);
    }
  });

  it('gives no marks for blank answers', () => {
    for (const item of allItems)
      expect(mark(item, undefined).score, item.id).toBe(0);
  });

  it('never auto-awards marks for written or practical work', () => {
    for (const item of allItems.filter(
      (i) => i.kind === 'written' || i.kind === 'practical',
    )) {
      const o = mark(item, {
        text: 'A long answer that mentions everything.',
        projectId: 'p1',
      });
      expect(o.pending, item.id).toBe(true);
      expect(o.auto).toBe(false);
      expect(o.score).toBe(0);
    }
  });

  it('adapts choice items for ITCraft Live and whiteboards', () => {
    const choice = allItems.find((i) => i.kind === 'choice')!;
    expect(toLiveQuestion(choice)).toBeTruthy();
    expect(toWhiteboardQuestion(choice)).toBeTruthy();
  });
});

describe('ExamPrep marking rules', () => {
  const short = allItems.find(
    (i) => i.kind === 'short' && i.answers >= 2 && i.accept.length >= 2,
  );

  it('does not give two marks for the same idea twice', () => {
    if (!short || short.kind !== 'short') return;
    const same = short.accept[0][0];
    const o = markShort(short, { answers: Array(short.answers).fill(same) });
    expect(o.score).toBe(1);
  });

  it('flags unrecognised short answers for the learner to check, not as wrong', () => {
    if (!short || short.kind !== 'short') return;
    const o = markShort(short, { answers: ['zzqv unusual wording'] });
    expect(o.lines[0].ok).toBeNull();
    expect(o.auto).toBe(false);
  });

  it('normalises case, spacing and punctuation', () => {
    expect(normalise('  Range   Check! ')).toBe(normalise('range check'));
  });

  it('checks test data against the boundary rules', () => {
    const cell = { check: 'boundary', min: 1, max: 10 } as const;
    expect(checkTestData(cell as never, '10')).toBe(true);
    expect(checkTestData(cell as never, '11')).toBe(false);
  });

  it('marks a table cell by cell', () => {
    const table = allItems.find((i) => i.kind === 'table');
    if (!table || table.kind !== 'table') return;
    const o = markTable(table, { cells: {} });
    expect(o.score).toBe(0);
    expect(o.max).toBe(table.marks);
  });
});

describe('ExamPrep progress and mastery', () => {
  const ta3 = topics.find((t) => t.code === 'TA3')!;

  const answer = (s: ExamState, items: Item[], right: boolean) =>
    items.reduce((st, item) => {
      const v = right ? perfect(item) : undefined;
      return recordAttempt(st, item.id, mark(item, v));
    }, s);

  it('shows no mastery or invented stats for a new student', () => {
    const s = emptyState();
    for (const t of topics) {
      const e = topicEvidence(t, s);
      expect(e.mastery).toBeNull();
      expect(e.accuracy).toBeNull();
      expect(e.attempted).toBe(0);
    }
    expect(recommendations(s)).toEqual([]);
    expect(nextActivity(s, topics).kind).toBe('topic');
  });

  it('does not award high mastery from one-mark questions alone', () => {
    const easy = findItems({ topic: ta3.id }).filter(
      (i) => i.marks === 1 && perfect(i) !== undefined,
    );
    expect(easy.length).toBeGreaterThanOrEqual(6);
    const s = answer(emptyState(), easy, true);
    const e = topicEvidence(ta3, s);
    expect(e.accuracy).toBe(1);
    expect(e.mastery).toBe('Developing');
  });

  it('uses first attempts, so retrying does not inflate mastery', () => {
    const items = findItems({ topic: ta3.id })
      .filter((i) => perfect(i) !== undefined)
      .slice(0, 6);
    let s = answer(emptyState(), items, false);
    s = answer(s, items, true);
    expect(topicEvidence(ta3, s).accuracy).toBe(0);
  });

  it('recommends revision once a misconception repeats', () => {
    const trapped = allItems.filter(
      (i) => i.kind === 'choice' && i.traps && Object.keys(i.traps).length,
    );
    const byTag = new Map<string, Item[]>();
    for (const i of trapped)
      if (i.kind === 'choice')
        for (const [idx, tag] of Object.entries(i.traps!))
          byTag.set(tag, [
            ...(byTag.get(tag) ?? []),
            { ...i, answer: i.answer, _pick: Number(idx) } as Item,
          ]);
    const [tag, list] =
      [...byTag.entries()].find(([, l]) => l.length >= 2) ?? [];
    if (!tag || !list) return;
    let s = emptyState();
    for (const i of list.slice(0, 2)) {
      const real = getItem(i.id)!;
      s = recordAttempt(
        s,
        real.id,
        mark(real, (i as unknown as { _pick: number })._pick),
      );
    }
    expect(recommendations(s).some((r) => r.rule.tag === tag)).toBe(true);
  });
});

describe('ExamPrep assigned exams', () => {
  it('keeps answers out of what pupils receive', async () => {
    const { splitItem } = await import('../examprep/assign');
    for (const item of allItems) {
      const { content, key } = splitItem(item);
      const pub = JSON.stringify(content);
      expect(pub, item.id).not.toMatch(
        /"(answer|accept|model|points|levels|criteria|why)"/,
      );
      if (item.kind === 'choice') expect(key.answer).toBe(item.answer);
      if (item.kind === 'categorise') expect(pub).not.toMatch(/"category"/);
    }
  });
});

describe('question bank structure', () => {
  it('tags every item with a known spec code, OCR format and section', async () => {
    const { allItems, R050_SPEC, OCR_FORMATS } =
      await import('../examprep/bank');
    const codes = new Set(R050_SPEC.map((s) => s.code));
    const formats = new Set(OCR_FORMATS.map((f) => f.id));
    for (const i of allItems) {
      expect(codes.has(i.spec ?? ''), `${i.id} spec ${i.spec}`).toBe(true);
      expect(formats.has(i.format!), `${i.id} format`).toBe(true);
      expect(['A', 'B']).toContain(i.section);
      expect(R050_SPEC.find((s) => s.code === i.spec)!.topic).toBe(
        i.topic.split('-')[1].toUpperCase(),
      );
    }
  });

  it('filters by spec code prefix and format', async () => {
    const { findItems } = await import('../examprep/bank');
    const data = findItems({ spec: '3.2' });
    expect(data.length).toBeGreaterThan(0);
    expect(data.every((i) => i.spec!.startsWith('3.2.'))).toBe(true);
    expect(findItems({ format: 'F01' }).every((i) => i.kind === 'choice')).toBe(
      true,
    );
  });
});

describe('new OCR formats', () => {
  const base = {
    id: 't',
    qualification: 'j836-r050',
    topic: 'r050-ta4',
    subtopic: 'ta4-threats',
    style: 'knowledge' as const,
    difficulty: 1 as const,
    prompt: 'p',
  };
  it('marks tick-two boxes and gives 0 for extra ticks', async () => {
    const { mark } = await import('../examprep/marking');
    const item = {
      ...base,
      kind: 'multi' as const,
      marks: 2,
      options: ['Worm', 'Phishing', 'Trojan', 'Baiting'],
      answers: [0, 2],
      why: 'w',
    };
    expect(mark(item, [2, 0]).score).toBe(2);
    expect(mark(item, [0, 1]).score).toBe(1);
    expect(mark(item, [0, 1, 2]).score).toBe(0);
  });
  it('marks draw-a-line links one mark each', async () => {
    const { mark } = await import('../examprep/marking');
    const item = {
      ...base,
      kind: 'match' as const,
      marks: 3,
      left: ['Phishing', 'Baiting', 'Pretexting'],
      right: ['Fake email', 'Infected USB', 'Invented story', 'Spare'],
      pairs: [0, 1, 2],
    };
    expect(mark(item, { 0: 0, 1: 1, 2: 2 }).score).toBe(3);
    expect(mark(item, { 0: 1, 1: 0 }).score).toBe(0);
  });
  it('keeps tick and link answers out of the pupil copy', async () => {
    const { splitItem } = await import('../examprep/assign');
    const multi = splitItem({
      ...base,
      kind: 'multi',
      marks: 2,
      options: ['a', 'b', 'c'],
      answers: [0, 1],
      why: 'w',
    });
    expect(multi.content.answers).toBeUndefined();
    expect(multi.key.answers).toEqual([0, 1]);
    const match = splitItem({
      ...base,
      kind: 'match',
      marks: 2,
      left: ['a', 'b'],
      right: ['x', 'y'],
      pairs: [1, 0],
    });
    expect(match.content.pairs).toBeUndefined();
    expect(match.key.pairs).toEqual([1, 0]);
  });
});

describe('bank integrity', () => {
  it('has unique ids, known contexts, figures and misconception tags', async () => {
    const { allItems, contexts, topics } = await import('../examprep/bank');
    const { rules } = await import('../examprep/insights');
    const known = new Set(rules.map((r) => r.tag));
    const ids = new Set<string>();
    const unknown = new Set<string>();
    for (const i of allItems) {
      expect(ids.has(i.id), `duplicate ${i.id}`).toBe(false);
      ids.add(i.id);
      if (i.context) expect(contexts[i.context], i.id).toBeTruthy();
      const t = topics.find((x) => x.id === i.topic)!;
      expect(
        t.subtopics.some((s) => s.id === i.subtopic),
        i.id,
      ).toBe(true);
      const traps = ('traps' in i && i.traps) || {};
      for (const tag of [...(i.tags ?? []), ...Object.values(traps)])
        if (!known.has(tag)) unknown.add(tag);
      if (i.kind === 'multi')
        expect(i.answers.every((a) => a < i.options.length)).toBe(true);
      if (i.kind === 'match') {
        expect(i.pairs.length).toBe(i.left.length);
        if (!i.many) expect(new Set(i.pairs).size).toBe(i.pairs.length);
      }
      if (i.kind === 'label' && i.bank)
        for (const l of i.labels)
          expect(
            i.bank.some((b) => l.answer.includes(b)),
            `${i.id} ${l.id}`,
          ).toBe(true);
    }
    expect([...unknown], 'tags without advice').toEqual([]);
  });
});

describe('accepted-answer normalisation (round 3)', async () => {
  const { canon, matches, matchAccepted } = await import('../examprep/answers');
  it('accepts plurals, case, spacing and punctuation', () => {
    for (const [a, b] of [
      ['Interviews', 'interview'],
      ['questionnaires', 'Questionnaire'],
      ['WEBSITES', 'website'],
      ['firewalls.', 'firewall'],
      ['  Range   Check! ', 'range check'],
      ['viruses', 'virus'],
      ['Libraries', 'library'],
    ])
      expect(canon(a)).toBe(canon(b));
  });
  it('expands abbreviations and spellings', () => {
    expect(canon('2FA')).toBe(canon('two-factor authentication'));
    expect(canon('NAS')).toBe(canon('Network Attached Storage'));
    expect(canon('DoS')).toBe(canon('denial of service'));
    expect(canon('DPA')).toBe(canon('Data Protection Act'));
    expect(canon('colour scheme')).toBe(canon('color scheme'));
    expect(canon('memory stick')).toBe(canon('USB flash drive'));
  });
  it('allows filler words but no open substring matching', () => {
    expect(matches('a firewall', 'firewall')).toBe(true);
    expect(matches('use a firewall', 'firewall')).toBe(true);
    expect(matches('not a firewall', 'firewall')).toBe(false);
    expect(matches('firewall and antivirus and passwords', 'firewall')).toBe(
      false,
    );
    expect(matches('a firewall', 'firewall', true)).toBe(false);
    expect(matchAccepted('nodes', [['sub node'], ['node']])).toBe(1);
    expect(matchAccepted('sub-nodes', [['node'], ['sub node']])).toBe(1);
  });
  it('gives no duplicate credit for the same answer in other words', () => {
    const item = {
      ...(getItem('wifi-tablets') as any),
      kind: 'short',
      answers: 2,
      marks: 2,
      accept: [['network attached storage'], ['cloud storage']],
      why: '',
    };
    const o = mark(item, { answers: ['NAS', 'network-attached storage'] });
    expect(o.score).toBe(1);
    const o2 = mark(item, { answers: ['NAS', 'Cloud-storage.'] });
    expect(o2.score).toBe(2);
  });
});

describe('round 3: papers, support levels, classification, matching', async () => {
  const { papers, getItem, allItems } = await import('../examprep/bank');
  const support = await import('../examprep/support');
  it('every full paper is 90 minutes and 70 marks at its own support level', () => {
    expect(papers.length).toBeGreaterThanOrEqual(6);
    for (const p of papers) {
      const ids = p.sections.flatMap((s) => s.items);
      for (const id of ids) expect(getItem(id), id).toBeTruthy();
      const raw = ids.reduce((n, id) => n + getItem(id)!.marks, 0);
      const asked = ids.reduce(
        (n, id) => n + support.paperItem(p, id)!.marks,
        0,
      );
      expect(raw, p.id).toBe(70);
      expect(asked, p.id).toBe(70);
      expect(p.minutes).toBe(90);
      // Every scenario section uses items written for that scenario.
      if (p.series === 'guided' && p.number === 1) continue;
      if (p.id === 'tool-library') continue;
      for (const s of p.sections.filter((x) => x.context))
        for (const id of s.items)
          expect(getItem(id)!.context, id).toBe(s.context);
    }
  });
  it('papers are named by level and no question appears in two papers', () => {
    const seen = new Map<string, string>();
    for (const p of papers) {
      expect(support.paperName(p)).toMatch(
        /^(Guided Practice|Intermediate Practice|Independent Practice Paper|Mock Examination|Mastery Challenge) \d\d$/,
      );
      for (const id of p.sections.flatMap((s) => s.items)) {
        expect(seen.get(id), `${id} in ${p.id}`).toBeUndefined();
        seen.set(id, p.id);
      }
    }
  });
  it('guided and independent support change the question, not the bank', () => {
    const shortItem = getItem('fm-16b')!;
    const guided = support.applySupport(shortItem, 'full');
    const bare = support.applySupport(shortItem, 'none');
    expect(guided.kind === 'short' && guided.bank?.length).toBeGreaterThan(2);
    expect(bare.kind === 'short' && bare.bank).toBeFalsy();
    // A table whose word bank is a practice aid is typed from memory.
    const t = getItem('os-15a')!;
    const typed = support.applySupport(t, 'none');
    expect(typed.kind === 'table' && typed.recall && !typed.bank).toBe(true);
    // ...but an OCR "choose from the list" table keeps its list.
    const f06 = support.applySupport(getItem('fm-16a')!, 'none');
    expect(f06.kind === 'table' && f06.bank?.length).toBeGreaterThan(0);
    // Written answers get sentence starters only in guided practice.
    const w = getItem('fm-17')!;
    expect(
      (support.applySupport(w, 'full') as any).starters.length,
    ).toBeGreaterThan(0);
    expect((support.applySupport(w, 'reduced') as any).starters).toBeFalsy();
    // Hints are removed under exam conditions.
    const withHint = allItems.find((i) => i.hint)!;
    expect(support.applySupport(withHint, 'none').hint).toBeUndefined();
    // The bank item itself is unchanged.
    expect((getItem('fm-16b') as any).bank).toBeUndefined();
  });
  it('typed recall answers in a table are marked with the accepted answers', () => {
    const t = support.applySupport(getItem('os-15a')!, 'none');
    const o = mark(t, {
      cells: { '0-1': 'antivirus', '1-1': 'key cards', '2-1': 'Training' },
      self: { '0-2': true, '1-2': true, '2-2': true },
    });
    expect(o.score).toBe(6);
  });
  it('storage classification marks one per category and reports item accuracy', () => {
    const it2 = getItem('r3-cls-storage-two')!;
    const all = { 0: 0, 1: 0, 2: 0, 3: 1, 4: 1 };
    expect(mark(it2, all).score).toBe(2);
    // One logical item misplaced: physical still all right, logical not.
    const oneWrong = { 0: 0, 1: 0, 2: 0, 3: 0, 4: 1 };
    const o = mark(it2, oneWrong);
    expect(o.score).toBe(0);
    expect(o.accuracy).toEqual({ right: 4, of: 5 });
    const big = getItem('r3-cls-storage-all')!;
    const right: Record<number, number> = {};
    (big as any).cards.forEach((c: any, i: number) => {
      if (c.category >= 0) right[i] = c.category;
    });
    expect(mark(big, right).score).toBe(3);
    // Placing the distractor spoils its category.
    expect(mark(big, { ...right, 9: 0 }).score).toBe(2);
  });
  it('many-to-one line matching marks each line', () => {
    const m = getItem('r3-lm-checks')!;
    expect(mark(m, { 0: 0, 1: 1, 2: 0, 3: 1, 4: 0 }).score).toBe(5);
    expect(mark(m, { 0: 1, 1: 1 }).score).toBe(1);
  });
  it('legislation requests distinguish personal data from FOI', () => {
    const it3 = getItem('cn-19a')!;
    expect(mark(it3, { 0: 0, 1: 1, 2: 2, 3: 0 }).score).toBe(4);
    expect(mark(it3, { 0: 1, 1: 1, 2: 1, 3: 0 }).score).toBe(2);
  });
});

describe('flashcards (round 3)', async () => {
  const { flashcards, setFlashcardCatalogue } = await import('../examprep/bank/flashcards');
  setFlashcardCatalogue((await import('../../scripts/content/flashcards/r050')).bundledFlashcards);
  const flash = await import('../examprep/flash');
  const { topics, R050_SPEC, allItems } = await import('../examprep/bank');
  it('cover every topic area and spec point with several cards, linked to the hierarchy', () => {
    const ids = new Set<string>();
    for (const c of flashcards) {
      expect(ids.has(c.id), c.id).toBe(false);
      ids.add(c.id);
      const t = topics.find((x) => x.id === c.topic);
      expect(t, c.id).toBeTruthy();
      expect(
        t!.subtopics.some((s) => s.id === c.subtopic),
        c.id,
      ).toBe(true);
      expect(
        R050_SPEC.some((p) => p.code === c.spec),
        c.id,
      ).toBe(true);
    }
    for (const p of R050_SPEC)
      expect(
        flashcards.filter((c) => c.spec === p.code).length,
        p.code,
      ).toBeGreaterThanOrEqual(2);
    expect(flashcards.length).toBeGreaterThan(150);
  });
  it('typed answers only on short recall cards, never containing exam keys', () => {
    for (const c of flashcards) {
      if (['advdis', 'compare', 'misconception', 'command'].includes(c.kind))
        expect(c.answers, c.id).toBeUndefined();
      for (const a of c.answers ?? []) expect(a.length).toBeLessThan(60);
    }
    // No card text copies a whole model answer from the question bank.
    const models = allItems
      .map((i) => ('model' in i && i.model ? i.model : ''))
      .filter((m) => m.length > 60);
    for (const c of flashcards)
      for (const m of models)
        expect(m.includes(c.back) && c.back.length > 60).toBe(false);
  });
  it('spaced repetition: Again resets, Got it lengthens, wrong typing never promotes', () => {
    const now = new Date('2027-01-01T09:00:00Z');
    let s = flash.rate(undefined, 'got', { now });
    expect(s.box).toBe(1);
    s = flash.rate(s, 'got', { now });
    expect(s.box).toBe(2);
    expect(new Date(s.due).getTime() - now.getTime()).toBe(3 * 86_400_000);
    s = flash.rate(s, 'again', { now });
    expect(s.box).toBe(0);
    const w = flash.rate(s, 'got', { now, typed: false });
    expect(w.box).toBe(0);
    expect(w.typed).toBe(1);
    expect(w.typedRight).toBe(0);
  });
  it('a card is secure only after spaced success and a correct typed recall', () => {
    const c = flashcards.find((x) => x.answers)!;
    let s = flash.rate(undefined, 'got');
    s = flash.rate(s, 'got');
    s = flash.rate(s, 'got');
    expect(flash.cardLevel(c, s)).toBe('learning'); // never typed
    s = flash.rate(s, 'got', { typed: true });
    expect(flash.cardLevel(c, s)).toBe('secure');
  });
  it('weak question results recommend flashcards for that spec point', () => {
    const st: any = { attempts: {}, cards: {} };
    const soc = allItems.filter((i) => i.spec === '4.1').slice(0, 3);
    for (const i of soc)
      st.attempts[i.id] = [
        { at: '', score: 0, max: i.marks, auto: true, mode: 'practice' },
      ];
    const weak = flash.weakSpecs(st);
    expect(weak[0].spec).toBe('4.1');
  });
});

describe('design tasks (round 3)', async () => {
  const { getItem } = await import('../examprep/bank');
  const { applySupport } = await import('../examprep/support');
  const { seedFor } = await import('../examprep/ui/Practical');
  it('guided design tasks start partial with a word bank; independent start empty', () => {
    const it = getItem('os-12b')!;
    const g = applySupport(it, 'full') as any;
    expect(g.scaffold.start).toBe('partial');
    expect(g.scaffold.words.length).toBeGreaterThan(2);
    expect((applySupport(it, 'none') as any).scaffold).toEqual({
      start: 'empty',
    });
    expect(seedFor(g).nodes[0].data.kind).toBe('central');
    expect(seedFor(getItem('pp-14b') as any).nodes[0].data.symbol).toBe(
      'start',
    );
  });
});

describe('progress separates supported and independent work (round 3)', async () => {
  const { topics, findItems } = await import('../examprep/bank');
  const { topicEvidence, breakdown } = await import('../examprep/insights');
  it('guided attempts never produce a mastery level on their own', () => {
    const t = topics.find((x) => x.id === 'r050-ta4')!;
    const st: any = { attempts: {} };
    for (const i of findItems({ topic: t.id }).slice(0, 12))
      st.attempts[i.id] = [
        {
          at: '',
          score: i.marks,
          max: i.marks,
          auto: true,
          mode: 'practice',
          support: 'full',
        },
      ];
    const e = topicEvidence(t, st);
    expect(e.mastery).toBeNull();
    expect(e.why).toMatch(/full support/);
    const b = breakdown(st);
    expect(b.support.get('full')!.n).toBe(12);
    expect(b.support.get('none')).toBeUndefined();
  });
});
