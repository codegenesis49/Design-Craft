// Reads question files (JSON or CSV) into rows for the import action. The
// database validates every row again; these checks give quicker messages.
import Papa from 'papaparse';
import type { QuestionRow, ScenarioRow } from '../examprep/content/map';
import type { Start } from './api';

export type Draft = {
  line: number;
  row?: QuestionRow;
  error?: string;
  notes: string[];
};
export type Parsed = {
  drafts: Draft[];
  scenarios: ScenarioRow[];
  error?: string;
};

export const CSV_HEADERS = [
  'id',
  'unit',
  'spec',
  'subtopic',
  'type',
  'question',
  'marks',
  'difficulty',
  'section',
  'command',
  'scenario',
  'options',
  'correct',
  'answers_needed',
  'automatic',
  'matches',
  'marking_points',
  'model_answer',
  'explanation',
  'hints',
  'tags',
  'source',
  'content_json',
  'answer_json',
];
const example = (r: Partial<Record<string, string>>) =>
  CSV_HEADERS.map((h) => r[h] ?? '');
export const csvTemplate = (unit: string, spec: string) =>
  Papa.unparse({
    fields: CSV_HEADERS,
    data: [
      example({
        unit,
        spec,
        type: 'choice',
        question: 'Which device forwards packets between networks?',
        marks: '1',
        options: 'Switch;Router;Hub;Monitor',
        correct: 'B',
        explanation: 'A router uses IP addresses to forward packets.',
      }),
      example({
        unit,
        spec,
        type: 'multi',
        question: 'Tick two input devices.',
        marks: '2',
        options: 'Keyboard;Speaker;Mouse;Projector',
        correct: 'A;C',
        explanation: 'Both send data into the computer.',
      }),
      example({
        unit,
        spec,
        type: 'short',
        question: 'State three cyber-security threats.',
        marks: '3',
        answers_needed: '3',
        automatic: 'yes',
        correct:
          'hacking|hacker|hackers;malware;social engineering;denial of service|DoS|DDoS',
        explanation: 'Each one can harm data or systems.',
        tags: 'quick-marks',
      }),
      example({
        unit,
        spec,
        type: 'match',
        question: 'Draw a line to link each device to its type.',
        marks: '2',
        matches: 'Keyboard=Input;Speaker=Output',
      }),
      example({
        unit,
        spec,
        type: 'written',
        question: 'Explain one benefit of a backup.',
        marks: '2',
        marking_points:
          'Data can be restored;so work can continue after a loss',
        model_answer:
          'Data can be restored, so work can continue after a loss.',
      }),
    ],
  });

export const exportJson = (rows: QuestionRow[], scenarios: ScenarioRow[]) =>
  JSON.stringify(
    {
      scenarios: scenarios.map(({ version: _v, ...s }) => s),
      questions: rows.map((r) => {
        const {
          status: _s,
          version: _v,
          position: _p,
          course: _c,
          provenance: _pr,
          ...q
        } = r;
        delete (q as { reviewed_at?: string }).reviewed_at;
        delete (q as { updated_at?: string }).updated_at;
        return q;
      }),
    },
    null,
    2,
  );
export const jsonTemplate = (unit: string, spec: string) =>
  JSON.stringify(
    {
      questions: [
        {
          unit,
          spec,
          kind: 'choice',
          prompt: 'Which device forwards packets between networks?',
          marks: 1,
          difficulty: 1,
          content: { options: ['Switch', 'Router', 'Hub', 'Monitor'] },
          answer: {
            answer: 1,
            why: 'A router uses IP addresses to forward packets.',
          },
        },
      ],
    },
    null,
    2,
  );

/** Fills in the topic and sub-topic, and checks the specification reference. */
function place(
  row: QuestionRow,
  start: Start,
  course: string,
  notes: string[],
) {
  const units = start.units.filter((u) => u.course === course);
  if (!row.unit && units.length === 1) row.unit = units[0].id;
  if (!units.some((u) => u.id === row.unit))
    throw new Error(
      `Unit “${row.unit ?? ''}” is not one of: ${units.map((u) => u.id).join(', ')}.`,
    );
  const spec = start.specs.find(
    (s) => s.unit === row.unit && s.code === row.spec,
  );
  if (!spec)
    throw new Error(
      `Specification reference “${row.spec ?? ''}” is not in ${row.unit}.`,
    );
  row.topic = spec.topic;
  const subs = start.topics.find((t) => t.id === spec.topic)?.subtopics ?? [];
  if (!row.subtopic) {
    // The most specific sub-topic whose code the reference falls under.
    const match =
      subs
        .filter(
          (s) =>
            s.code &&
            (s.code === row.spec || row.spec.startsWith(s.code + '.')),
        )
        .sort((a, b) => b.code.length - a.code.length)[0] ?? subs[0];
    row.subtopic = match?.id ?? '';
    notes.push(`Sub-topic set to ${match?.title ?? 'none'}.`);
  } else if (!subs.some((s) => s.id === row.subtopic))
    throw new Error(
      `Sub-topic “${row.subtopic}” is not part of ${spec.topicCode}.`,
    );
}

function complete(raw: Partial<QuestionRow>): QuestionRow {
  return {
    ...raw,
    style: raw.style ?? 'exam',
    difficulty: raw.difficulty ?? 1,
    marks: raw.marks ?? 1,
    assets: raw.assets ?? [],
    points: raw.points ?? [],
    accepted: raw.accepted ?? [],
    misconceptions: raw.misconceptions ?? [],
    tags: raw.tags ?? [],
    hints: raw.hints ?? [],
    source: raw.source ?? '',
    content: raw.content ?? {},
    answer: raw.answer ?? {},
  } as QuestionRow;
}

const DIFFICULTY: Record<string, number> = {
  foundation: 1,
  standard: 2,
  challenging: 3,
  '1': 1,
  '2': 2,
  '3': 3,
};
const many = (s: string) =>
  s
    .split(';')
    .map((x) => x.trim())
    .filter(Boolean);
const whole = (s: string, name: string, fallback: number) => {
  if (!s) return fallback;
  const n = Number(s);
  if (!Number.isInteger(n) || n < 1)
    throw new Error(`${name} must be a whole number.`);
  return n;
};
/** A to H, or the option's own words. */
function option(s: string, options: string[]) {
  const i = /^[a-h]$/i.test(s)
    ? s.toUpperCase().charCodeAt(0) - 65
    : options.findIndex((o) => o.toLowerCase() === s.toLowerCase());
  if (i < 0 || i >= options.length)
    throw new Error(`Correct answer “${s}” is not one of the options.`);
  return i;
}

function fromCsv(c: (name: string) => string): QuestionRow {
  const kind = c('type').toLowerCase();
  const options = many(c('options'));
  const why = c('explanation');
  const difficulty = c('difficulty')
    ? DIFFICULTY[c('difficulty').toLowerCase()]
    : 1;
  if (!difficulty)
    throw new Error('Difficulty must be foundation, standard or challenging.');
  const row = complete({
    id: c('id') || undefined,
    unit: c('unit'),
    spec: c('spec'),
    subtopic: c('subtopic'),
    kind,
    prompt: c('question'),
    marks: whole(c('marks'), 'Marks', 1),
    difficulty,
    section: c('section').toUpperCase() || undefined,
    command: c('command').toLowerCase() || undefined,
    scenario: c('scenario') || undefined,
    model: c('model_answer') || undefined,
    points: many(c('marking_points')).map((text, i) => ({
      id: 'p' + (i + 1),
      text,
    })),
    hints: many(c('hints')),
    tags: many(c('tags')),
    source: c('source'),
  });
  if (c('content_json') || c('answer_json')) {
    row.content = JSON.parse(c('content_json') || '{}');
    row.answer = JSON.parse(c('answer_json') || '{}');
    if (kind === 'short')
      row.accepted = many(c('correct')).map((g) =>
        g
          .split('|')
          .map((x) => x.trim())
          .filter(Boolean),
      );
    return row;
  }
  switch (kind) {
    case 'choice':
      row.content = { options };
      row.answer = { answer: option(c('correct'), options), why };
      break;
    case 'multi': {
      const answers = many(c('correct'))
        .map((x) => option(x, options))
        .sort((a, b) => a - b);
      row.content = { options, answers: answers.map(() => null) };
      row.answer = { answers, why };
      break;
    }
    case 'short': {
      const auto = /^(yes|true|1)$/i.test(c('automatic'));
      row.content = {
        answers: whole(c('answers_needed'), 'Answers needed', 1),
        ...(auto ? { auto } : {}),
      };
      row.accepted = many(c('correct')).map((g) =>
        g
          .split('|')
          .map((x) => x.trim())
          .filter(Boolean),
      );
      if (!row.accepted.length)
        throw new Error('List the accepted answers in “correct”.');
      row.answer = { why };
      break;
    }
    case 'match': {
      const pairs = many(c('matches')).map((p) => {
        const i = p.indexOf('=');
        if (i < 1) throw new Error('Write each match as left=right.');
        return [p.slice(0, i).trim(), p.slice(i + 1).trim()];
      });
      if (pairs.length < 2) throw new Error('Add at least two matches.');
      // Sorted, so the order on screen does not give the answer away.
      const right = [...new Set([...pairs.map((p) => p[1]), ...options])].sort(
        (a, b) => a.localeCompare(b),
      );
      row.content = {
        left: pairs.map((p) => p[0]),
        right,
        ...(new Set(pairs.map((p) => p[1])).size < pairs.length
          ? { many: true }
          : {}),
      };
      row.answer = { pairs: pairs.map((p) => right.indexOf(p[1])), why };
      break;
    }
    case 'written':
      row.content = { lines: Math.max(3, row.marks * 2) };
      row.answer = {};
      break;
    case 'table':
    case 'label':
    case 'categorise':
    case 'hierarchy':
    case 'practical':
      throw new Error(
        `Give “${kind}” questions in content_json and answer_json, or use a JSON file.`,
      );
    default:
      throw new Error(`Unknown question type “${c('type')}”.`);
  }
  return row;
}

export function readFile(text: string, start: Start, course: string): Parsed {
  const body = text.replace(/^\uFEFF/, '').trim();
  const fail = (error: string): Parsed => ({
    drafts: [],
    scenarios: [],
    error,
  });
  if (!body) return fail('The file is empty.');
  let scenarios: ScenarioRow[] = [];
  let rows: { line: number; make: () => QuestionRow }[];
  if (/^[[{]/.test(body)) {
    let data: unknown;
    try {
      data = JSON.parse(body);
    } catch (e) {
      return fail('This is not valid JSON. ' + (e as Error).message);
    }
    const doc = (Array.isArray(data) ? { questions: data } : data) as {
      questions?: unknown;
      scenarios?: unknown;
    };
    if (!Array.isArray(doc.questions))
      return fail('The file needs a “questions” list.');
    if (Array.isArray(doc.scenarios))
      scenarios = (doc.scenarios as ScenarioRow[]).map((s) => ({
        ...s,
        course,
      }));
    rows = doc.questions.map((q, i) => ({
      line: i + 1,
      make: () => {
        if (!q || typeof q !== 'object' || Array.isArray(q))
          throw new Error('This entry is not a question.');
        return complete(structuredClone(q) as QuestionRow);
      },
    }));
  } else {
    const csv = Papa.parse<Record<string, string>>(body, {
      header: true,
      skipEmptyLines: 'greedy',
      transformHeader: (h) => h.trim().toLowerCase(),
    });
    const missing = ['type', 'question', 'spec'].filter(
      (h) => !csv.meta.fields?.includes(h),
    );
    if (missing.length)
      return fail(
        `Missing columns: ${missing.join(', ')}. Start from the template.`,
      );
    rows = csv.data.map((r, i) => ({
      line: i + 2,
      make: () => {
        if (r.__parsed_extra)
          throw new Error(
            'This row has too many columns. Put quotes around text that contains commas.',
          );
        return fromCsv((name) => (r[name] ?? '').trim());
      },
    }));
  }
  if (!rows.length) return fail('The file has no questions.');
  if (rows.length > 500) return fail('Import up to 500 questions at a time.');
  const known = new Set([...start.scenarios, ...scenarios].map((s) => s.id));
  const ids = new Set<string>();
  const drafts = rows.map(({ line, make }): Draft => {
    const notes: string[] = [];
    try {
      const row = make();
      if (!start.types.some((t) => t.kind === row.kind))
        throw new Error(`Unknown question type “${row.kind ?? ''}”.`);
      if (typeof row.prompt !== 'string' || !row.prompt.trim())
        throw new Error('The question text is missing.');
      place(row, start, course, notes);
      if (row.scenario && !known.has(row.scenario))
        throw new Error(`Scenario “${row.scenario}” does not exist.`);
      if (row.id) {
        if (ids.has(row.id))
          throw new Error(`The ID “${row.id}” is used twice in this file.`);
        ids.add(row.id);
      }
      return { line, row, notes };
    } catch (e) {
      return { line, error: (e as Error).message, notes };
    }
  });
  return { drafts, scenarios };
}
