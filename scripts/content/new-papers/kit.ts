// Short builders for new paper questions. Everything written with these is
// imported into the database as a draft for review. It is not part of the app
// bundle, so protected questions never reach a browser through the code.
import type {
  CommandWord,
  Context,
  FigureName,
  Item,
  LabelItem,
  Level,
  MarkPoint,
  Paper,
  PracticalItem,
  TableItem,
} from '../../../src/examprep/types';
import type { OcrFormatId } from '../../../src/examprep/bank/structure';

export type NewPaper = {
  paper: Omit<Paper, 'sections'>;
  sections: { title: string; letter: 'A' | 'B'; intro: string; context?: string; items: string[] }[];
  contexts: Context[];
  items: Item[];
};

export type Where = { sub: string; spec: string; element?: string; group: string; part?: string };

export function kit(opts: { context: string; protect: boolean; source: string }) {
  const base = (
    id: string, w: Where, format: OcrFormatId, command: CommandWord, marks: number,
    prompt: string, sectionB: boolean, difficulty: 1 | 2 | 3,
  ) => ({
    id,
    qualification: 'j836-r050',
    topic: 'r050-' + w.sub.split('-')[0],
    subtopic: w.sub,
    spec: w.spec,
    ...(w.element ? { element: w.element } : {}),
    group: w.group,
    ...(w.part ? { part: w.part } : {}),
    ...(sectionB ? { context: opts.context } : {}),
    format,
    section: sectionB ? ('B' as const) : ('A' as const),
    command,
    marks,
    difficulty,
    prompt,
    style: !sectionB ? ('knowledge' as const) : ('exam' as const),
    source: opts.source,
    status: 'draft' as const,
    ...(opts.protect ? { visibility: 'protected' as const } : {}),
  });
  type More = { a?: boolean; difficulty?: 1 | 2 | 3; misconceptions?: string[]; hint?: string; context?: string; figure?: FigureName };
  const extra = (m: More) => ({
    ...(m.misconceptions ? { misconceptions: m.misconceptions } : {}),
    ...(m.context ? { context: m.context } : {}),
    ...(m.figure ? { figure: m.figure } : {}),
    // Protected papers never give hints.
    ...(m.hint && !opts.protect ? { hint: m.hint } : {}),
  });

  return {
    one: (id: string, w: Where, prompt: string, options: string[], answer: number, why: string, m: More = {}): Item => ({
      ...base(id, w, 'F01', 'identify', 1, prompt + ' Tick (✓) one box.', !m.a, m.difficulty ?? 1),
      ...extra(m), kind: 'choice', options, answer, why,
    }),
    two: (id: string, w: Where, prompt: string, options: string[], answers: number[], why: string, m: More = {}): Item => ({
      ...base(id, w, 'F02', 'identify', 2, prompt + ' Tick (✓) two boxes.', !m.a, m.difficulty ?? 1),
      ...extra(m), kind: 'multi', options, answers, why,
    }),
    link: (id: string, w: Where, prompt: string, left: string[], right: string[], pairs: number[], why: string, m: More = {}): Item => ({
      ...base(id, w, 'F03', 'identify', left.length, prompt, !m.a, m.difficulty ?? 1),
      ...extra(m), kind: 'match', left, right, pairs, why,
    }),
    short: (id: string, w: Where, prompt: string, answers: number, accept: string[][], why: string, m: More & { reject?: string[] } = {}): Item => ({
      ...base(id, w, 'F04', 'identify', answers, prompt, !m.a, m.difficulty ?? 1),
      ...extra(m), kind: 'short', answers, accept, ...(m.reject ? { reject: m.reject } : {}), why,
    }),
    table: (id: string, w: Where, marks: number, prompt: string, columns: string[], rows: TableItem['rows'], bank?: string[], m: More & { format?: OcrFormatId; reuse?: boolean; choices?: TableItem['choices'] } = {}): Item => ({
      ...base(id, w, m.format ?? 'F06', 'complete', marks, prompt, !m.a, m.difficulty ?? 2),
      ...extra(m), kind: 'table', columns, rows, ...(bank ? { bank } : {}), ...(m.reuse ? { reuse: true } : {}), ...(m.choices ? { choices: m.choices } : {}),
    }),
    label: (id: string, w: Where, prompt: string, figure: FigureName, labels: LabelItem['labels'], bank: string[], m: More = {}): Item => ({
      ...base(id, w, 'F09', 'identify', labels.length, prompt, !m.a, m.difficulty ?? 1),
      ...extra(m), kind: 'label', figure, labels, bank,
    }),
    write: (
      id: string, w: Where, format: OcrFormatId, command: CommandWord, marks: number, prompt: string,
      points: MarkPoint[], model: string, m: More & { parts?: string[] } = {},
    ): Item => ({
      ...base(id, w, format, command, marks, prompt, !m.a, m.difficulty ?? 2),
      ...extra(m), kind: 'written', lines: Math.max(3, marks * 2),
      ...(m.parts ? { parts: m.parts } : {}), points, model,
    }),
    discuss: (id: string, w: Where, prompt: string, focus: string, indicative: string[], model: string): Item => ({
      ...base(id, w, 'F19', 'discuss', 9, prompt, true, 3),
      kind: 'written', lines: 18, levels: levels(focus), indicative, model,
    }),
    design: (
      id: string, w: Where, tool: PracticalItem['tool'], prompt: string, brief: string,
      requirements: string[], criteria: [string, 'point' | 'development'][],
    ): Item => ({
      ...base(id, w, tool === 'mindmap' ? 'F16' : tool === 'flowchart' ? 'F17' : 'F18', 'complete', criteria.length, prompt, true, 3),
      style: 'practical', kind: 'practical', tool, brief, requirements,
      criteria: criteria.map(([text, tag], i) => ({ id: 'c' + (i + 1), text, tag })),
    }),
  };
}

/** Pairs of a point and its development. */
export const pd = (...pairs: [string, string][]): MarkPoint[] =>
  pairs.flatMap(([point, development], i) => [
    { id: `p${i + 1}`, text: point, tag: 'point' as const },
    { id: `d${i + 1}`, text: development, tag: 'development' as const },
  ]);

const levels = (focus: string): Level[] => [
  { marks: [7, 9], label: 'Level 3', text: `Thorough discussion of ${focus}. Points for both sides are developed and applied to the scenario. The conclusion is supported. Correct terms throughout.` },
  { marks: [4, 6], label: 'Level 2', text: 'Sound discussion. Some points are developed and linked to the scenario. It may be mostly one-sided, or the conclusion is not fully supported.' },
  { marks: [1, 3], label: 'Level 1', text: 'Simple points, mostly listed, with little use of the scenario and no real conclusion.' },
];
