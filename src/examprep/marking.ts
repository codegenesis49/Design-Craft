// Pure marking for every question type. The same rules are mirrored by the
// examprep RPC for teacher-assigned exams, where keys never reach the browser.
import type {
  CategoriseItem,
  Cell,
  HierarchyItem,
  Item,
  LabelItem,
  Outcome,
  ShortItem,
  TableItem,
  WrittenItem,
  PracticalItem,
  ChoiceItem,
  MultiItem,
  MatchItem,
  MarkingSource,
} from './types';
import { canon, closeGroup, matchAccepted, sameAnswer,
  isCode,
  sameCode,
} from './answers';

export type ShortValue = { answers: string[]; confirmed?: number[] };
export type TableValue = {
  cells: Record<string, string>;
  self?: Record<string, boolean>;
};
export type HierarchyValue = Record<string, string>; // token -> 'root' | 'main' | 'under:<main>'
export type MatchValue = Record<string, number>; // left index -> right index
export type WrittenValue = {
  text: string;
  parts?: string[]; // labelled answer areas; text holds them joined
  ticks?: string[];
  level?: number;
  assessed?: boolean;
};
export type PracticalValue = {
  projectId?: string;
  ticks?: string[];
  assessed?: boolean;
};

export const normalise = (s: string) =>
  s
    .toLowerCase()
    .replace(/[’']/g, '')
    .replace(/[^a-z0-9%]+/g, ' ')
    .trim();

/** Which synonym group a short answer matches, or -1 (see answers.ts). */
export const matchGroup = (
  answer: string,
  groups: string[][],
  strict = false,
) => matchAccepted(answer, groups, strict);
export const isRejected = (answer: string, reject: string[] = []) =>
  reject.some((r) => sameAnswer(r, answer));

const cellKey = (r: number, c: number) => `${r}-${c}`;

export function markChoice(item: ChoiceItem, value: unknown): Outcome {
  const pick = typeof value === 'number' ? value : null;
  const ok = pick === item.answer;
  const tag = pick !== null && !ok ? item.traps?.[pick] : undefined;
  return {
    score: ok ? item.marks : 0,
    max: item.marks,
    auto: true,
    lines: [
      {
        ok,
        label: ok
          ? 'Correct'
          : pick === null
            ? 'Not answered'
            : `You chose “${item.options[pick]}”`,
        detail:
          (ok || pick === null || !item.whys?.[pick] ? '' : item.whys[pick] + ' ') +
          (ok ? '' : `The answer is “${item.options[item.answer]}”. `) +
          item.why,
      },
    ],
    tags: tag ? [tag] : [],
  };
}

export function markMulti(item: MultiItem, value: unknown): Outcome {
  const picks = Array.isArray(value) ? (value as number[]) : [];
  const want = new Set(item.answers);
  // OCR rule: more boxes ticked than asked for earns no marks.
  const tooMany = picks.length > item.answers.length;
  const right = tooMany ? 0 : picks.filter((p) => want.has(p)).length;
  const tags = picks
    .filter((p) => !want.has(p) && item.traps?.[p])
    .map((p) => item.traps![p]);
  const correct = item.answers.map((a) => `“${item.options[a]}”`).join(' and ');
  return {
    score: Math.min(item.marks, right),
    max: item.marks,
    auto: true,
    lines: [
      {
        ok: right === item.answers.length,
        label: !picks.length
          ? 'Not answered'
          : tooMany
            ? `You ticked ${picks.length} boxes`
            : `${right} of ${item.answers.length} correct`,
        detail:
          picks.filter((p) => !want.has(p) && item.whys?.[p]).map((p) => `“${item.options[p]}”: ${item.whys![p]} `).join('') +
          (tooMany
            ? `Tick only ${item.answers.length}. Extra ticks lose the marks. `
            : '') +
          (right === item.answers.length
            ? ''
            : `The answers are ${correct}. `) +
          item.why,
      },
    ],
    tags,
  };
}

/** Where a wrongly linked option should have gone. */
const belongs = (item: MatchItem, pick: number) => {
  if (!item.whys) return '';
  const to = item.pairs.indexOf(pick);
  return to < 0 ? ', which is not used' : `, which goes with ${item.left[to]}`;
};
export function markMatch(item: MatchItem, value: unknown): Outcome {
  const v = (value as MatchValue) ?? {};
  let right = 0;
  const lines: Outcome['lines'] = item.left.map((l, i) => {
    const pick = v[i];
    const ok = pick === item.pairs[i];
    if (ok) right++;
    const why = item.whys?.[i] ? ' ' + item.whys[i] : '';
    return {
      ok,
      label: l,
      detail: ok
        ? `Linked to “${item.right[pick]}”.${why}`
        : `${pick === undefined ? 'Not linked. ' : `Not “${item.right[pick]}”${belongs(item, pick)}. `}Answer: “${item.right[item.pairs[i]]}”.${why}`,
    };
  });
  if (item.why) lines.push({ ok: null, label: 'Why', detail: item.why });
  return {
    score: Math.min(item.marks, right),
    max: item.marks,
    auto: true,
    lines,
    tags: right < item.left.length && item.tags ? item.tags : [],
  };
}

export function markShort(item: ShortItem, value: unknown): Outcome {
  const v = (value as ShortValue) ?? { answers: [] };
  const used = new Set<number>();
  const seen = new Set<string>();
  let score = 0;
  let unsure = false;
  const lines = Array.from({ length: item.answers }, (_, i) => {
    const answer = (v.answers?.[i] ?? '').trim();
    if (!answer)
      return { ok: false, label: `Answer ${i + 1}`, detail: 'Not answered.' };
    if (isRejected(answer, item.reject))
      return {
        ok: false,
        label: `“${answer}”`,
        detail: 'Not accepted for this question.',
      };
    const code = item.accept.some((group) => group.some(isCode));
    let g = code
      ? item.accept.findIndex((group) => group.some((a) => sameCode(a, answer)))
      : matchGroup(answer, item.accept, item.strict);
    const near = g < 0 && item.auto && !code;
    if (near) g = closeGroup(answer, item.accept);
    if (seen.has(canon(answer)))
      return {
        ok: false,
        label: `“${answer}”`,
        detail: 'Repeats an earlier answer, so it cannot earn another mark.',
      };
    seen.add(canon(answer));
    if (g >= 0 && used.has(g))
      return {
        ok: false,
        label: `“${answer}”`,
        detail: item.auto
          ? 'Counts as the same answer as an earlier one, so it cannot earn another mark.'
          : 'Repeats an earlier answer, so it cannot earn another mark.',
      };
    if (g >= 0) {
      used.add(g);
      score++;
      return {
        ok: true,
        label: `“${answer}”`,
        detail: near
          ? `Accepted. Check your spelling: ${item.accept[g][0]}.`
          : 'Accepted.',
      };
    }
    if (v.confirmed?.includes(i)) {
      score++;
      return {
        ok: true,
        label: `“${answer}”`,
        detail: 'You checked this against the mark scheme and counted it.',
      };
    }
    if (item.auto)
      return {
        ok: false,
        label: `“${answer}”`,
        detail: 'Not one of the accepted answers.',
      };
    unsure = true;
    return {
      ok: null,
      label: `“${answer}”`,
      detail:
        'Not recognised automatically. Compare it with the accepted answers below.',
    };
  });
  return {
    score: Math.min(score, item.marks),
    max: item.marks,
    auto: !(v.confirmed && v.confirmed.length) && !unsure,
    lines,
    tags: score < item.marks && item.tags ? item.tags : [],
  };
}

export function checkTestData(
  cell: Extract<Cell, { check: string }>,
  raw: string,
) {
  const t = raw.trim();
  const n = Number(t);
  const whole = t !== '' && /^-?\d+$/.test(t);
  const inRange = whole && n >= cell.min && n <= cell.max;
  if (cell.check === 'valid') return inRange;
  if (cell.check === 'boundary')
    return whole && (n === cell.min || n === cell.max);
  return t !== '' && !inRange; // invalid: out of range or not a whole number
}

export function markTable(item: TableItem, value: unknown): Outcome {
  const v = (value as TableValue) ?? { cells: {} };
  const lines: Outcome['lines'] = [];
  const tags = new Set<string>();
  let score = 0;
  let pending = false;
  const invalidSeen = new Set<string>();
  item.rows.forEach((row, r) => {
    const rowLabel =
      row.find((c): c is { given: string } => 'given' in c)?.given ??
      `Row ${r + 1}`;
    let rowBankOk = true;
    row.forEach((cell, c) => {
      const k = cellKey(r, c);
      const answer = (v.cells?.[k] ?? '').trim();
      if ('bank' in cell && item.choices?.[c]) {
        const right = cell.bank.includes(answer);
        const ok = right && rowBankOk;
        if (ok) score++;
        lines.push({
          ok,
          label: `${rowLabel} · ${item.columns[c].toLowerCase()}`,
          detail: ok
            ? `“${answer}” is correct.`
            : right
              ? 'No mark: it must support the correct answer before it in the row.'
              : `${answer ? 'That does not fit. ' : 'Not answered. '}Answer: ${cell.bank[0]}`,
        });
      } else if ('bank' in cell) {
        const ok = cell.bank.some((b) =>
          item.id === 'ks3.select.7' && (b === '=' || b === "'Puzzle'")
            ? answer === b
            : sameAnswer(b, answer),
        );
        rowBankOk = rowBankOk && ok;
        if (ok) score++;
        else if (answer && item.traps?.[answer]) tags.add(item.traps[answer]);
        lines.push({
          ok,
          label: rowLabel,
          detail: ok
            ? `“${answer}” is correct.${cell.why ? ' ' + cell.why : ''}`
            : `${answer ? `“${answer}” is not right. ` : 'Not answered. '}Answer: ${cell.bank[0]}.${cell.why ? ' ' + cell.why : ''}`,
        });
      } else if ('check' in cell) {
        let ok = checkTestData(cell, answer);
        if (ok && cell.check === 'invalid') {
          if (invalidSeen.has(normalise(answer))) ok = false;
          invalidSeen.add(normalise(answer));
        }
        if (ok) score++;
        else tags.add('test-data');
        const want =
          cell.check === 'valid'
            ? `a whole number from ${cell.min} to ${cell.max}`
            : cell.check === 'boundary'
              ? `${cell.min} or ${cell.max}, on the edge of the range`
              : `a different value outside ${cell.min}–${cell.max} or not a whole number`;
        lines.push({
          ok,
          label: rowLabel,
          detail: `${answer ? `“${answer}”` : 'Not answered'}: ${ok ? 'suitable.' : `needs ${want}.`}`,
        });
      } else if ('text' in cell) {
        const self = v.self?.[k];
        // A justification only counts when the data type in the same row is right.
        if (self === undefined) pending = true;
        const ok = self === true && rowBankOk;
        if (ok) score++;
        lines.push({
          ok: self === undefined ? null : ok,
          label: `${rowLabel} · justification`,
          detail:
            self === undefined
              ? `Compare with the model: “${cell.text}”`
              : self && !rowBankOk
                ? 'No mark: a justification must support the correct data type.'
                : self
                  ? 'You matched the model justification.'
                  : `Model: “${cell.text}”`,
        });
      }
    });
  });
  return {
    score,
    max: item.marks,
    auto: !item.rows.some((r) => r.some((c) => 'text' in c)),
    pending,
    lines,
    tags: [...tags],
  };
}

export function markLabel(item: LabelItem, value: unknown): Outcome {
  const v = (value as Record<string, string>) ?? {};
  const tags = new Set<string>();
  let score = 0;
  const lines = item.labels.map((l) => {
    const answer = v[l.id] ?? '';
    const ok = l.answer.some((a) => sameAnswer(a, answer));
    if (ok) score++;
    else if (answer && item.traps?.[answer]) tags.add(item.traps[answer]);
    return {
      ok,
      label: `Label ${l.id}`,
      detail: ok
        ? `${answer}. ${l.why}`
        : `${answer ? `Not “${answer}”. ` : ''}Answer: ${l.answer[0]}. ${l.why}`,
    };
  });
  return { score, max: item.marks, auto: true, lines, tags: [...tags] };
}

export function markCategorise(item: CategoriseItem, value: unknown): Outcome {
  const v = (value as Record<string, number>) ?? {};
  const tags = new Set<string>();
  let right = 0;
  let wrongDistractors = 0;
  const lines: Outcome['lines'] = item.cards.map((card, i) => {
    const got = v[i];
    if (card.category < 0) {
      const ok = got === undefined;
      if (!ok) wrongDistractors++;
      return {
        ok,
        label: card.text,
        detail: ok
          ? `Correctly left out. ${card.why}`
          : `Not ${item.categories[got]}: it belongs in none of the groups. ${card.why}`,
      };
    }
    const ok = got === card.category;
    if (ok) right++;
    else if (got !== undefined) {
      const trap = item.traps?.[item.categories[got]];
      if (trap) tags.add(trap);
    }
    return {
      ok,
      label: card.text,
      detail: ok
        ? card.why
        : `${got === undefined ? 'Not placed. ' : `Not ${item.categories[got]}. `}${item.categories[card.category]}: ${card.why}`,
    };
  });
  const real = item.cards.filter((c) => c.category >= 0).length;
  let score: number;
  const policy = item.policy ?? 'scaled';
  if (policy === 'per-category') {
    score = item.categories.filter((_, ci) =>
      item.cards.every((c, i) =>
        c.category === ci ? v[i] === ci : v[i] !== ci,
      ),
    ).length;
    lines.push({
      ok: null,
      label: 'Marking',
      detail: `One mark for each group with all of its items, and only its items: ${score} of ${item.categories.length}.`,
    });
  } else if (policy === 'per-card') {
    score = Math.max(0, right - wrongDistractors);
  } else {
    score = Math.round(
      (Math.max(0, right - wrongDistractors) / real) * item.marks,
    );
  }
  return {
    score: Math.min(item.marks, score),
    max: item.marks,
    auto: true,
    lines,
    tags: [...tags],
    accuracy: { right, of: real },
  };
}

export function hierarchyTarget(item: HierarchyItem, token: string): string {
  if (token === item.root) return 'root';
  if (item.mains.some((m) => m.label === token)) return 'main';
  const parent = item.mains.find((m) => m.subs.includes(token));
  return 'under:' + parent!.label;
}
export function hierarchyTokens(item: HierarchyItem) {
  return [
    item.root,
    ...item.mains.map((m) => m.label),
    ...item.mains.flatMap((m) => m.subs),
  ];
}
/** Tokens the learner places in this mode. */
export function hierarchyScored(item: HierarchyItem) {
  if (item.mode === 'build') return hierarchyTokens(item);
  if (item.mode === 'repair') return Object.keys(item.misplaced ?? {});
  return item.mains.flatMap((m) => m.subs);
}
export function hierarchyStart(item: HierarchyItem): HierarchyValue {
  const v: HierarchyValue = {};
  if (item.mode === 'build') return v;
  v[item.root] = 'root';
  item.mains.forEach((m) => (v[m.label] = 'main'));
  if (item.mode === 'repair') {
    item.mains.forEach((m) =>
      m.subs.forEach((s) => (v[s] = 'under:' + m.label)),
    );
    for (const [token, wrong] of Object.entries(item.misplaced ?? {}))
      v[token] = 'under:' + item.mains[wrong].label;
  }
  return v;
}

export function markHierarchy(item: HierarchyItem, value: unknown): Outcome {
  const v = { ...hierarchyStart(item), ...((value as HierarchyValue) ?? {}) };
  let score = 0;
  let levelError = false;
  const lines = hierarchyScored(item).map((token) => {
    const want = hierarchyTarget(item, token);
    const got = v[token];
    const ok = got === want;
    const tier = (p: string) => (p === 'root' ? 0 : p === 'main' ? 1 : 2);
    if (ok) score++;
    else if (got && tier(got) !== tier(want)) levelError = true;
    const where = (p?: string) =>
      !p
        ? 'not placed'
        : p === 'root'
          ? 'the central idea'
          : p === 'main'
            ? 'a main node'
            : 'under ' + p.slice(6);
    const main = item.mains.find((m) => m.subs.includes(token));
    return {
      ok,
      label: token,
      detail: ok
        ? `Correct: ${where(want)}.`
        : `You placed it as ${where(got)}. It belongs as ${where(want)}.${main ? ` ${main.label} answers “${main.ask}”` : ''}`,
    };
  });
  return {
    score: Math.min(score, item.marks),
    max: item.marks,
    auto: true,
    lines,
    tags: score < item.marks || levelError ? ['mindmap-levels'] : [],
  };
}

export function markWritten(item: WrittenItem, value: unknown): Outcome {
  const v = (value as WrittenValue) ?? { text: '' };
  // A blank answer scores nothing; there is nothing to self-mark.
  if (!v.assessed && !v.text?.trim())
    return {
      score: 0,
      max: item.marks,
      auto: true,
      lines: [
        { ok: false, label: 'Not answered', detail: 'No answer was written.' },
      ],
      tags: [],
    };
  if (!v.assessed)
    return {
      score: 0,
      max: item.marks,
      auto: false,
      pending: true,
      lines: [],
      tags: [],
    };
  const tags = new Set<string>();
  let score = 0;
  let lines: Outcome['lines'] = [];
  if (item.levels) {
    score = Math.max(0, Math.min(item.marks, v.level ?? 0));
    const band = item.levels.find(
      (l) => score >= l.marks[0] && score <= l.marks[1],
    );
    lines = [
      {
        ok: null,
        label: band ? band.label : 'No level',
        detail: band ? band.text : 'No creditworthy content selected.',
      },
    ];
    if (score < Math.ceil(item.marks * 0.67)) tags.add('extended-response');
  } else {
    const ticks = new Set(v.ticks ?? []);
    const points = item.points ?? [];
    score = Math.min(item.marks, points.filter((p) => ticks.has(p.id)).length);
    lines = points.map((p) => ({
      ok: ticks.has(p.id),
      label: p.tag === 'development' ? 'Development' : 'Point',
      detail: p.text,
    }));
    const pointsHit = points.filter(
      (p) => p.tag === 'point' && ticks.has(p.id),
    ).length;
    const devHit = points.filter(
      (p) => p.tag === 'development' && ticks.has(p.id),
    ).length;
    // Identified a point but did not develop it: the classic "explain" gap.
    if (
      pointsHit > devHit &&
      (item.command === 'explain' || item.command === 'justify')
    )
      tags.add('explain-development');
  }
  for (const t of item.tags ?? [])
    if (
      score < item.marks &&
      t !== 'explain-development' &&
      t !== 'extended-response'
    )
      tags.add(t);
  return { score, max: item.marks, auto: false, lines, tags: [...tags] };
}

export function markPractical(item: PracticalItem, value: unknown): Outcome {
  const v = (value as PracticalValue) ?? {};
  if (!v.assessed && !v.projectId)
    return {
      score: 0,
      max: item.marks,
      auto: true,
      lines: [
        { ok: false, label: 'Not answered', detail: 'No design was started.' },
      ],
      tags: [],
    };
  if (!v.assessed)
    return {
      score: 0,
      max: item.marks,
      auto: false,
      pending: true,
      lines: [],
      tags: [],
    };
  const ticks = new Set(v.ticks ?? []);
  const score = Math.min(
    item.marks,
    item.criteria.filter((c) => ticks.has(c.id)).length,
  );
  return {
    score,
    max: item.marks,
    auto: false,
    lines: item.criteria.map((c) => ({
      ok: ticks.has(c.id),
      label: c.tag === 'development' ? 'Organisation' : 'Content',
      detail: c.text,
    })),
    tags: [],
  };
}

export function mark(item: Item, value: unknown): Outcome {
  const o = markRaw(item, value);
  const by = (value as { reviewedBy?: MarkingSource } | null)?.reviewedBy;
  return { ...o, source: by ?? (o.auto ? 'auto' : 'self') };
}

export const SOURCE_LABEL: Record<MarkingSource, string> = {
  auto: 'Marked automatically',
  self: 'Self-assessed against the mark scheme',
  ai: 'Suggested by CraftMark AI, not yet confirmed by a teacher',
  teacher: 'Reviewed by your teacher',
};

function markRaw(item: Item, value: unknown): Outcome {
  switch (item.kind) {
    case 'choice':
      return markChoice(item, value);
    case 'multi':
      return markMulti(item, value);
    case 'match':
      return markMatch(item, value);
    case 'short':
      return markShort(item, value);
    case 'table':
      return markTable(item, value);
    case 'label':
      return markLabel(item, value);
    case 'categorise':
      return markCategorise(item, value);
    case 'hierarchy':
      return markHierarchy(item, value);
    case 'written':
      return markWritten(item, value);
    case 'practical':
      return markPractical(item, value);
  }
}

/** True when no part of the question needs a person to judge the answer. */
export function marksItself(item: Item): boolean {
  if (item.stub) return !!item.auto;
  switch (item.kind) {
    case 'written':
    case 'practical':
      return false;
    case 'short':
      return !!item.auto;
    case 'table':
      return !item.rows.some((r) => r.some((c) => 'text' in c));
    default:
      return true;
  }
}

/** Has the learner given enough of a response to check it? */
export function answered(item: Item, value: unknown): boolean {
  if (value === undefined || value === null) return false;
  if (item.stub) return true; // the saved answer is there; its question is not loaded yet
  switch (item.kind) {
    case 'choice':
      return typeof value === 'number';
    case 'multi':
      return Array.isArray(value) && value.length > 0;
    case 'match':
      return Object.keys(value as object).length > 0;
    case 'short':
      return ((value as ShortValue).answers ?? []).some((a) => a.trim());
    case 'table':
      return Object.values((value as TableValue).cells ?? {}).some((a) =>
        a.trim(),
      );
    case 'label':
    case 'categorise':
      return Object.keys(value as object).length > 0;
    case 'hierarchy':
      return Object.keys(value as object).length > 0;
    case 'written':
      return !!(value as WrittenValue).text?.trim();
    case 'practical':
      return !!(value as PracticalValue).projectId;
  }
}

/** Accepted answers to show for self-checking short answers. */
export const acceptedList = (item: ShortItem) =>
  item.accept.map((g) => g[0]).join(' · ');

/** Splits a model answer into plain text and highlighted, labelled spans. */
export function parseModel(model: string): { text: string; label?: string }[] {
  const out: { text: string; label?: string }[] = [];
  const re = /\[\[([^\]|]+)\|([^\]]+)\]\]/g;
  let last = 0;
  for (let m; (m = re.exec(model)); ) {
    if (m.index > last) out.push({ text: model.slice(last, m.index) });
    out.push({ text: m[1], label: m[2] });
    last = m.index + m[0].length;
  }
  if (last < model.length) out.push({ text: model.slice(last) });
  return out;
}
export const plainModel = (model: string) =>
  parseModel(model)
    .map((p) => p.text)
    .join('');
