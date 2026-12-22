// Writes the two content migrations from the bank in the repository:
//
//   npx vite-node scripts/content/build-seed.ts
//
// question_bank_seed    everything pupils can already use, with the same IDs
// question_bank_papers  new R050 papers and Quick Marks questions, as drafts
//
// Both only add rows that are missing, so running them again never replaces
// an edit made in the Content Management dashboard.
import fs from 'node:fs';
import path from 'node:path';
import { bundled } from '../../src/examprep/bank';
import { csTopics } from '../../src/examprep/bank/j277-topics';
import { itemToRow, type QuestionRow } from '../../src/examprep/content/map';
import { bundledCsItems } from '../../src/examprep/j277';
import type { Context, Item, Paper } from '../../src/examprep/types';
import { independent02 } from './new-papers/independent-02';
import { mock02 } from './new-papers/mock-02';
import { specials01 } from './new-papers/specials-01';
import { quickRecall } from './quick-recall';

const out = path.resolve(import.meta.dirname, '../../supabase/migrations');
const HCI_TARGET = 20;

const json = (v: unknown) => {
  const s = JSON.stringify(v);
  if (s.includes('$seed$')) throw new Error('Content contains the quote marker');
  return `$seed$${s}$seed$::jsonb`;
};
const chunks = <T,>(list: T[], n: number) =>
  Array.from({ length: Math.ceil(list.length / n) }, (_, i) => list.slice(i * n, i * n + n));

// -------------------------------------------------------------- hierarchy
const PAPER_1 = (id: string) => id.startsWith('1.');
const structure = {
  qualifications: [
    { id: 'j836', code: 'J836', title: 'OCR Cambridge National in IT' },
    { id: 'j277', code: 'J277', title: 'OCR GCSE Computer Science' },
    { id: 'ks3', code: 'KS3', title: 'KS3 Computing' },
  ],
  courses: bundled.qualifications.map((q) => ({
    id: q.id, qualification: q.id.split('-')[0], unit: q.unit, title: q.unitTitle,
    available: q.available, minutes: q.examMinutes, marks: q.examMarks, note: q.note,
  })),
  units: [
    { id: 'j836-r050', course: 'j836-r050', code: 'R050', title: 'IT in the digital world', minutes: 90, marks: 70, structure: { A: 15, B: 55 } },
    { id: 'j277-p1', course: 'j277', code: 'Paper 1', title: 'Computer systems', minutes: 90, marks: 80, structure: {} },
    { id: 'j277-p2', course: 'j277', code: 'Paper 2', title: 'Computational thinking, algorithms and programming', minutes: 90, marks: 80, structure: { A: 50, B: 30 } },
  ],
  topics: [
    ...bundled.topics.map((t) => ({ ...t, unit: 'j836-r050' })),
    ...csTopics.map((t) => ({ ...t, unit: PAPER_1(t.id) ? 'j277-p1' : 'j277-p2' })),
  ].map(({ qualification: _q, ...t }) => t),
  specs: [
    ...bundled.specs.map((s) => ({
      unit: 'j836-r050', code: s.code, topic: 'r050-' + s.topic.toLowerCase(), title: s.title, elements: s.elements,
      target: s.topic === 'TA2' ? HCI_TARGET : 6,
    })),
    ...csTopics.flatMap((t) => t.subtopics.map((s) => ({
      unit: PAPER_1(t.id) ? 'j277-p1' : 'j277-p2', code: s.code, topic: t.id, title: s.title, elements: [], target: 6,
    }))),
  ],
};

const structureSql = `
insert into qbank.qualifications (id, code, title, position)
select x ->> 'id', x ->> 'code', x ->> 'title', n
  from jsonb_array_elements(${json(structure.qualifications)}) with ordinality t(x, n)
on conflict (id) do nothing;

insert into qbank.courses (id, qualification_id, unit_label, title, available, exam_minutes, exam_marks, note, position)
select x ->> 'id', x ->> 'qualification', x ->> 'unit', x ->> 'title', (x ->> 'available')::boolean,
       (x ->> 'minutes')::int, (x ->> 'marks')::int, x ->> 'note', n
  from jsonb_array_elements(${json(structure.courses)}) with ordinality t(x, n)
on conflict (id) do nothing;

insert into qbank.units (id, course_id, code, title, exam_minutes, exam_marks, exam_structure, position)
select x ->> 'id', x ->> 'course', x ->> 'code', x ->> 'title', (x ->> 'minutes')::int, (x ->> 'marks')::int, x -> 'structure', n
  from jsonb_array_elements(${json(structure.units)}) with ordinality t(x, n)
on conflict (id) do nothing;

with t as (select x, n from jsonb_array_elements(${json(structure.topics)}) with ordinality t(x, n)),
topics as (
  insert into qbank.topics (id, unit_id, code, title, colour, icon, summary, position)
  select x ->> 'id', x ->> 'unit', x ->> 'code', x ->> 'title', x ->> 'colour', x ->> 'icon', x ->> 'summary', n from t
  on conflict (id) do nothing)
insert into qbank.subtopics (id, topic_id, code, title, notes, position)
select s ->> 'id', t.x ->> 'id', s ->> 'code', s ->> 'title', qbank.texts(s -> 'notes'), o
  from t, jsonb_array_elements(t.x -> 'subtopics') with ordinality y(s, o)
on conflict (id) do nothing;

insert into qbank.spec_refs (unit_id, code, topic_id, title, elements, target, position)
select x ->> 'unit', x ->> 'code', x ->> 'topic', x ->> 'title', qbank.texts(x -> 'elements'), (x ->> 'target')::int, n
  from jsonb_array_elements(${json(structure.specs)}) with ordinality t(x, n)
on conflict (unit_id, code) do nothing;
`;

// ---------------------------------------------------------------- content
const scenarioSql = (list: Context[], course: string) => `
insert into qbank.scenarios (id, course_id, title, paragraphs, facts)
select x ->> 'id', '${course}', x ->> 'title', qbank.texts(x -> 'paragraphs'), coalesce(x -> 'facts', '[]')
  from jsonb_array_elements(${json(list)}) x
 where not exists (select 1 from qbank.scenarios s where s.id = x ->> 'id');
`;

type Seed = QuestionRow & { position: number };
const seedRow = (item: Item, position: number, provenance: object): Seed => ({
  ...itemToRow(item), provenance: { ...provenance }, position,
});
const questionSql = (rows: Seed[], status: 'published' | 'draft') =>
  chunks(rows, 90).map((part) => `
insert into qbank.questions (id, unit_id, topic_id, subtopic_id, spec_ref, kind, style, section, format, prompt, scenario_id,
  difficulty, command_word, marks, group_label, part_label, content, answer, accepted, model_answer, marking_points,
  misconceptions, improve, tags, hints, assets, source, provenance, visibility, status, position)
select x ->> 'id', x ->> 'unit', x ->> 'topic', x ->> 'subtopic', x ->> 'spec', x ->> 'kind', x ->> 'style', x ->> 'section',
  x ->> 'format', x ->> 'prompt', x ->> 'scenario', (x ->> 'difficulty')::int, x ->> 'command', (x ->> 'marks')::int,
  x ->> 'group', x ->> 'part', x -> 'content', x -> 'answer', x -> 'accepted', x ->> 'model', x -> 'points',
  qbank.texts(x -> 'misconceptions'), x ->> 'improve', qbank.texts(x -> 'tags'), qbank.texts(x -> 'hints'), x -> 'assets',
  x ->> 'source', x -> 'provenance', coalesce(x ->> 'visibility', 'practice'), '${status}', (x ->> 'position')::int
  from jsonb_array_elements(${json(part)}) x
 where not exists (select 1 from qbank.questions q where q.id = x ->> 'id');
`).join('');

type SeedPaper = Omit<Paper, 'sections'> & {
  unit: string; structure: Record<string, number>; position: number;
  sections: { title: string; letter: string; intro?: string; context?: string; items: { id: string }[] }[];
};
const paperSql = (list: SeedPaper[], publish: boolean) => `
do $papers$
declare d jsonb; p qbank.papers;
begin
  for d in select * from jsonb_array_elements(${json(list)}) loop
    continue when exists (select 1 from qbank.papers where id = d ->> 'id');
    p := qbank.put_paper(d, null);
    update qbank.papers set position = (d ->> 'position')::int${publish ? ", status = 'published', published_at = now()" : ''} where id = p.id returning * into p;
    if cardinality(qbank.paper_problems(p.id)) > ${publish ? 0 : 1} then -- ${publish ? 'must be complete' : 'the only problem allowed: its questions are not published yet'}
      raise exception 'Paper %: %', p.id, qbank.paper_problems(p.id);
    end if;${publish ? "\n    perform qbank.log('paper', p.id, p.version, 'published', qbank.paper_json(p));" : ''}
  end loop;
end $papers$;
`;

const everything = [...bundled.items, ...bundledCsItems];
const marks = (ids: string[], pool: Map<string, Item>) =>
  ids.reduce((t, id) => {
    const item = pool.get(id);
    if (!item) throw new Error('Unknown question ' + id);
    return t + item.marks;
  }, 0);

const pool = new Map(everything.map((i) => [i.id, i]));
if (pool.size !== everything.length) throw new Error('Duplicate question ID');

const livePapers = bundled.papers.map((p, i): SeedPaper => {
  const letters = p.sections.map((_, n) => (n === 0 ? 'A' : 'B'));
  const structure: Record<string, number> = {};
  p.sections.forEach((s, n) => {
    structure[letters[n]] = (structure[letters[n]] ?? 0) + marks(s.items, pool);
  });
  return {
    ...p, unit: 'j836-r050', structure, position: i + 1,
    sections: p.sections.map((s, n) => ({ ...s, letter: letters[n], items: s.items.map((id) => ({ id })) })),
  };
});

const header = (text: string) =>
  `-- GENERATED by scripts/content/build-seed.ts. Edit the source, not this file.\n${text}
-- NOT APPLIED to production. Safe to run again: only missing rows are added.
`;

const seed = header(`-- Moves the existing ExamPrep content into the question bank: ${bundled.items.length} R050 and
-- ${bundledCsItems.length} J277 questions, ${Object.keys(bundled.contexts).length} scenarios and ${livePapers.length} papers. IDs are unchanged, so pupils' saved
-- progress keeps working. This content is already public, so it is published.
-- reviewed_at stays empty until an administrator reviews it, and
-- provenance.bank_status records the status it had in the code.`)
  + structureSql
  + scenarioSql(Object.values(bundled.contexts), 'j836-r050')
  + questionSql(everything.map((i, n) => seedRow(i, n + 1, { origin: 'app bundle, December 2026', bank_status: i.status ?? 'draft' })), 'published')
  + paperSql(livePapers, true);

const fresh = [specials01, independent02, mock02];
const papers = header(`-- New R050 papers (Section A 15, Section B 55, 70 marks, 90 minutes) as DRAFTS.
-- Pupils cannot see them until an administrator reviews and publishes them.`)
  + scenarioSql(fresh.flatMap((p) => p.contexts), 'j836-r050')
  + questionSql(fresh.flatMap((p) => p.items).map((i, n) => seedRow(i, 1000 + n, { origin: 'written for ' + (i.source ?? '').split(', ').pop(), bank_status: 'draft' })), 'draft')
  + paperSql(fresh.map((p, i) => {
    const all = new Map([...pool, ...p.items.map((x) => [x.id, x] as const)]);
    const structure = Object.fromEntries(p.sections.map((s) => [s.letter, marks(s.items, all)]));
    if (structure.A !== 15 || structure.B !== 55) throw new Error(p.paper.id + ' has the wrong marks: ' + JSON.stringify(structure));
    return {
      ...p.paper, unit: 'j836-r050', structure, position: 100 + i,
      sections: p.sections.map((s) => ({ ...s, items: s.items.map((id) => ({ id })) })),
    };
  }), false);

const quick = `\n-- Quick Marks: ${quickRecall.length} questions that mark themselves.\n`
  + questionSql(quickRecall.map((i, n) => seedRow(i, 2000 + n, { origin: 'written for Quick Marks', bank_status: 'draft' })), 'draft');

for (const [name, sql] of [['20261222090100_question_bank_seed.sql', seed], ['20261222090200_question_bank_papers.sql', papers + quick]] as const) {
  fs.writeFileSync(path.join(out, name), sql);
  console.log(name, Math.round(sql.length / 1024) + ' KB');
}
