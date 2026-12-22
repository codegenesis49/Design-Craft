// Pure helpers for the paper builder.
import type { PaperRow } from '../examprep/content/map';
import type { QuestionSummary } from './api';

export type Sections = PaperRow['sections'];
export type Spot = { section: number; index: number };

/** Moves a question to a place in the paper, or inserts a new one there. */
export function place(sections: Sections, id: string, to: Spot): Sections {
  let entry: Sections[number]['items'][number] = { id };
  let index = to.index;
  const without = sections.map((s, n) => ({
    ...s,
    items: s.items.filter((x, i) => {
      if (x.id !== id) return true;
      entry = x;
      // Taking it out shifts everything after it up by one.
      if (n === to.section && i < to.index) index--;
      return false;
    }),
  }));
  return without.map((s, n) =>
    n === to.section
      ? {
          ...s,
          items: [...s.items.slice(0, index), entry, ...s.items.slice(index)],
        }
      : s,
  );
}
export const remove = (sections: Sections, id: string): Sections =>
  sections.map((s) => ({ ...s, items: s.items.filter((x) => x.id !== id) }));

/** 1, 2, 3(a), 3(b)…: neighbours in the same question group share a number. */
export function renumber(
  sections: Sections,
  get: (id: string) => Pick<QuestionSummary, 'group' | 'scenario'> | undefined,
): Sections {
  const flat = sections.flatMap((s, n) =>
    s.items.map((x) => ({ x, n, group: get(x.id)?.group })),
  );
  const together = (a?: (typeof flat)[number], b?: (typeof flat)[number]) =>
    !!a &&
    !!b &&
    !!a.group &&
    a.group === b.group &&
    a.n === b.n &&
    get(a.x.id)?.scenario === get(b.x.id)?.scenario;
  let number = 0;
  let part = 0;
  const out = new Map<string, { number: string; part?: string }>();
  flat.forEach((e, i) => {
    if (together(flat[i - 1], e)) part++;
    else {
      number++;
      part = 0;
    }
    const parts = part > 0 || together(e, flat[i + 1]);
    out.set(e.x.id, {
      number: String(number),
      ...(parts ? { part: `(${String.fromCharCode(97 + part)})` } : {}),
    });
  });
  return sections.map((s) => ({
    ...s,
    items: s.items.map((x) => ({ id: x.id, ...out.get(x.id)! })),
  }));
}

export function totals(sections: Sections, marks: (id: string) => number) {
  const each = sections.map((s) =>
    s.items.reduce((n, x) => n + marks(x.id), 0),
  );
  const letters: Record<string, number> = {};
  sections.forEach((s, i) => {
    if (s.letter) letters[s.letter] = (letters[s.letter] ?? 0) + each[i];
  });
  return { each, letters, all: each.reduce((a, b) => a + b, 0) };
}
