// Writes supabase/migrations/20261227090100_quick_marks_content.sql:
//
//   npx vite-node scripts/content/quick-marks/build.ts
//
// Everything is added as a draft (diagrams have no status; nobody sees one
// until something that uses it is published). Only missing rows are added, so
// running it again never replaces an edit.
import fs from 'node:fs';
import path from 'node:path';
import { R050_SPEC } from '../../../src/examprep/bank/structure';
import { itemToRow } from '../../../src/examprep/content/map';
import { diagrams } from './diagrams';
import { pages } from './pages';
import { questions } from './questions';
import { terms } from './terms';

const json = (v: unknown) => {
  const s = JSON.stringify(v);
  if (s.includes('$seed$')) throw new Error('Content contains the quote marker');
  return `$seed$${s}$seed$::jsonb`;
};
const unique = (ids: string[], what: string) => {
  const twice = ids.filter((x, i) => ids.indexOf(x) !== i);
  if (twice.length) throw new Error(`Two ${what} share a name: ${twice.join(', ')}`);
};
unique(questions.map((q) => q.id), 'questions');
unique(terms.map((t) => t.id), 'terms');
unique(terms.flatMap((t) => [t.term, ...t.aliases]).map((x) => x.toLowerCase()), 'term wordings');
for (const s of R050_SPEC) if (!pages.some((p) => p.spec === s.code)) throw new Error('No page for ' + s.code);
const drawn = new Set(diagrams.map((d) => d.name));
for (const q of questions) {
  const page = pages.find((p) => p.spec === q.spec)!;
  if (!page.body.sections.some((s) => s.heading === q.extras!.lesson!.section)) throw new Error(`${q.id}: no section called ${q.extras!.lesson!.section}`);
  for (const f of [q.figure, ...(q.kind === 'label' ? (q.gallery ?? []) : [])]) if (f && !drawn.has(f)) throw new Error(`${q.id}: no diagram called ${f}`);
  for (const t of q.extras!.terms ?? []) if (!terms.some((x) => x.id === t)) throw new Error(`${q.id}: no term ${t}`);
}
for (const p of pages) for (const s of p.body.sections) if (s.art && !drawn.has(s.art)) throw new Error('No diagram ' + s.art);

const rows = questions.map((q, n) => ({ ...itemToRow(q), position: 12000 + n }));
const sql = `-- Quick Marks content: ${questions.length} questions, ${terms.length} terms, ${diagrams.length} diagrams and ${pages.length} Read and Learn pages for R050.
-- NOT APPLIED to production. Written by scripts/content/quick-marks/build.ts.
-- Questions, terms and pages are added as DRAFTS: nobody but an administrator
-- sees them until they are published in Content Management. Only missing rows
-- are added; nothing is replaced. Needs 20261227090000_quick_marks.sql.

insert into qbank.diagrams (name, title, alt, svg)
select x ->> 'name', x ->> 'title', x ->> 'alt', x ->> 'svg' from jsonb_array_elements(${json(diagrams)}) x
on conflict (name) do nothing;

insert into qbank.terms (id, term, aliases, definition, example, course_id, specs, status)
select x ->> 'id', x ->> 'term', qbank.texts(x -> 'aliases'), x ->> 'definition', x ->> 'example', 'j836-r050', qbank.texts(x -> 'specs'), 'draft'
  from jsonb_array_elements(${json(terms)}) x
on conflict (id) do nothing;

insert into lessons.topic_pages (unit_id, spec_ref, title, body, guidance, status)
select x ->> 'unit', x ->> 'spec', x ->> 'title', x -> 'body', x -> 'guidance', 'draft' from jsonb_array_elements(${json(pages)}) x
on conflict (unit_id, spec_ref) do nothing;

insert into qbank.questions (id, unit_id, topic_id, subtopic_id, spec_ref, kind, style, section, format, prompt,
  difficulty, command_word, marks, content, answer, accepted, misconceptions, tags, hints, assets, source, provenance, extras, visibility, status, position)
select x ->> 'id', x ->> 'unit', x ->> 'topic', x ->> 'subtopic', x ->> 'spec', x ->> 'kind', x ->> 'style', x ->> 'section', x ->> 'format', x ->> 'prompt',
  (x ->> 'difficulty')::int, x ->> 'command', (x ->> 'marks')::int, x -> 'content', x -> 'answer', x -> 'accepted', qbank.texts(x -> 'misconceptions'),
  qbank.texts(x -> 'tags'), qbank.texts(x -> 'hints'), x -> 'assets', x ->> 'source', '{"set":"quick-marks-2"}', coalesce(x -> 'extras', '{}'), 'practice', 'draft', (x ->> 'position')::int
  from jsonb_array_elements(${json(rows)}) x
 where not exists (select 1 from qbank.questions q where q.id = x ->> 'id');
`;
const file = path.resolve(import.meta.dirname, '../../../supabase/migrations/20261227090100_quick_marks_content.sql');
fs.writeFileSync(file, sql);
const by = (k: (q: (typeof questions)[number]) => string) => Object.entries(questions.reduce<Record<string, number>>((a, q) => ({ ...a, [k(q)]: (a[k(q)] ?? 0) + 1 }), {})).map(([a, n]) => `${a} ${n}`).join(', ');
console.log(questions.length, 'questions,', terms.length, 'terms,', diagrams.length, 'diagrams,', pages.length, 'pages,', Math.round(sql.length / 1024) + ' KB');
console.log(by((q) => q.subtopic));
console.log(by((q) => q.kind));
