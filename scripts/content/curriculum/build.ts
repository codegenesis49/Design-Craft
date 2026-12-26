// Writes the lesson migrations from the files beside this one:
//
//   npx vite-node scripts/content/curriculum/build.ts
//
// New questions, terms, cards and pages arrive as DRAFTS. An existing page or
// term is only replaced while it is still the untouched first draft, and an
// existing question only while it is still version 1, so nothing edited in
// Content management is overwritten. Running a migration twice changes nothing.
import fs from 'node:fs';
import path from 'node:path';
import { R050_SPEC } from '../../../src/examprep/bank/structure';
import { itemToRow } from '../../../src/examprep/content/map';
import { findSection, type Block } from '../../../src/lessons/TopicBody';
import { diagrams as earlier } from '../quick-marks/diagrams';
import { terms as earlierTerms } from '../quick-marks/terms';
import type { Fix, Unit } from './kit';
import { ta1 } from './ta1';
import { questions as firstQuestions } from '../quick-marks/questions';
import { context, corrections, families, reworded } from './question-context';
import { ta2 } from './ta2';
import { ta3 } from './ta3';
import { ta4 } from './ta4';
import { acts } from './acts';
import { ta5 } from './ta5';
import { ta6 } from './ta6';

const json = (v: unknown) => {
  const s = JSON.stringify(v);
  if (s.includes('$seed$')) throw new Error('Content contains the quote marker');
  return `$seed$${s}$seed$::jsonb`;
};

function verify(u: Unit, others: Unit[]) {
  const fail = (s: string): never => { throw new Error(`${u.name}: ${s}`); };
  const unique = (ids: string[], what: string) => { const twice = ids.filter((x, i) => ids.indexOf(x) !== i); if (twice.length) fail(`two ${what} share a name: ${twice.join(', ')}`); };
  unique(u.questions.map((q) => q.id), 'questions');
  unique(u.cards.map((c) => c.id), 'cards');
  const all = [...earlierTerms.filter((t) => !u.terms.some((x) => x.id === t.id) && !others.some((o) => o.terms.some((x) => x.id === t.id))), ...[u, ...others].flatMap((x) => x.terms)];
  unique(all.map((t) => t.id), 'terms');
  unique(all.flatMap((t) => [t.term, ...(t.aliases ?? [])]).map((x) => x.toLowerCase()), 'term wordings');
  const term = new Set(all.map((t) => t.id));
  const question = new Set([...u.questions, ...u.fixes, ...firstQuestions].map((q) => q.id));
  const practical = new Set((u.practicals ?? []).map((x) => x.id));
  const drawn = new Set([...earlier, ...u.diagrams].map((d) => d.name));
  const used: string[] = [];
  for (const pg of u.pages) {
    unique(pg.body.sections.map((s) => s.id ?? s.heading), 'sections');
    for (const w of pg.body.words ?? []) if (!term.has(w)) fail('no term ' + w);
    const look = (b: Block, where: string) => {
      if (b.type === 'definition' && !term.has(b.term)) fail(`${where}: no term ${b.term}`);
      if (b.type === 'key_points') for (const i of b.items) if (!term.has(i.term)) fail(`${where}: no term ${i.term}`);
      if (b.type === 'table' || b.type === 'comparison_table') for (const c of b.rows.flat()) if (c.startsWith('term:') && !term.has(c.slice(5))) fail(`${where}: no term ${c}`);
      if ((b.type === 'table' || b.type === 'comparison_table') && b.rows.some((r) => r.length !== b.head.length)) fail(`${where}: a row does not fit its table`);
      if (b.type === 'annotated_diagram' && !drawn.has(b.name)) fail(`${where}: no diagram ${b.name}`);
      if (b.type === 'practical_challenge' && b.url.includes('challenge=') && !practical.has(b.url.split('challenge=')[1])) fail(`${where}: no practical activity ${b.url}`);
      if ('id' in b) { if (!question.has(b.id)) fail(`${where}: no question ${b.id}`); used.push(b.id); }
    };
    for (const s of pg.body.sections) for (const b of s.blocks ?? []) look(b, s.heading);
  }
  const place = (spec: string, sec: string, who: string) => {
    const s = findSection(u.pages.find((x) => x.spec === spec)?.body.sections ?? [], sec) ?? fail(`${who}: no section ${sec} on ${spec}`);
    if (!s.blocks?.some((b) => !('id' in b)) && !s.text) fail(`${who}: section ${sec} has nothing to read`);
  };
  for (const q of u.questions) {
    place(q.extras!.lesson!.spec!, q.extras!.lesson!.section!, q.id);
    if (!used.includes(q.id)) fail(`${q.id} is not in the lesson`);
    for (const t of [...(q.extras!.define ?? []), ...(q.extras!.terms ?? [])]) if (!term.has(t)) fail(`${q.id}: no term ${t}`);
    for (const f of [q.figure, ...(q.kind === 'label' ? [q.figure, ...(q.gallery ?? [])] : [])]) if (f && !drawn.has(f)) fail(`${q.id}: no diagram ${f}`);
  }
  for (const [id, [spec, sec]] of Object.entries(u.reading)) place(spec, sec, id);
  for (const x of u.practicals ?? []) place(x.lesson.spec, x.lesson.section, x.id);
}

const point = (list: Fix['points']) => list?.map(([t, text], i) => ({ id: 'p' + (i + 1), text, tag: t === 'P' ? 'point' : t === 'D' ? 'development' : 'judgement' }));

function sql(u: Unit, position: number) {
  const rows = u.questions.map((q, n) => ({ ...itemToRow(q), position: position + n }));
  const fixes = u.fixes.map(({ points, ...f }) => ({ ...f, ...(points ? { points: point(points) } : {}) }));
  return `-- ${u.name}: ${u.pages.length === 1 ? 'one Read and Learn page' : u.pages.length + ' Read and Learn pages'}, ${u.questions.length} questions, ${u.terms.length} terms, ${u.cards.length} flashcards, ${u.diagrams.length} diagrams,
-- and corrections to ${u.fixes.length} questions that are already in the bank.
-- NOT APPLIED to production. Written by scripts/content/curriculum/build.ts.
-- New content is added as DRAFTS. Corrections to published questions and cards
-- take effect at once; each question keeps its ID and its old wording stays in
-- its history. Needs 20261228090000_curriculum_blocks.sql.
select set_config('qbank.note', ${`'${u.name}, lesson standard'`}, true);

${u.specs.map((s) => `update qbank.spec_refs set title = ${lit(s.title)}, elements = array(select jsonb_array_elements_text(${json(s.elements)})) where unit_id = 'j836-r050' and code = '${s.code}';`).join('\n')}

insert into qbank.diagrams (name, title, alt, svg)
select x ->> 'name', x ->> 'title', x ->> 'alt', x ->> 'svg' from jsonb_array_elements(${json(u.diagrams)}) x
on conflict (name) do nothing;

insert into qbank.terms as t (id, term, aliases, definition, example, course_id, specs, status)
select x ->> 'id', x ->> 'term', qbank.texts(x -> 'aliases'), x ->> 'definition', x ->> 'example', 'j836-r050', qbank.texts(x -> 'specs'), 'draft'
    from jsonb_array_elements(${json(u.terms.map((t) => ({ aliases: [], ...t })))}) x
  on conflict (id) do update set term = excluded.term, aliases = excluded.aliases, definition = excluded.definition, example = excluded.example, specs = excluded.specs,
    version = t.version + 1, updated_at = now()
   where t.version = 1 and t.definition <> excluded.definition;

insert into lessons.topic_pages as g (unit_id, spec_ref, title, body, guidance, status)
select 'j836-r050', x ->> 'spec', x ->> 'title', x -> 'body', x -> 'guidance', 'draft' from jsonb_array_elements(${json(u.pages)}) x
on conflict (unit_id, spec_ref) do update set title = excluded.title, body = excluded.body, guidance = excluded.guidance, version = g.version + 1, updated_at = now()
 where g.version = 1 and g.status = 'draft';

insert into qbank.questions (id, unit_id, topic_id, subtopic_id, spec_ref, kind, style, section, format, prompt,
  difficulty, command_word, marks, content, answer, accepted, model_answer, marking_points, misconceptions, improve, tags, hints, assets, source, provenance, extras, visibility, status, position)
select x ->> 'id', x ->> 'unit', x ->> 'topic', x ->> 'subtopic', x ->> 'spec', x ->> 'kind', x ->> 'style', x ->> 'section', x ->> 'format', x ->> 'prompt',
  (x ->> 'difficulty')::int, x ->> 'command', (x ->> 'marks')::int, x -> 'content', x -> 'answer', x -> 'accepted', x ->> 'model', x -> 'points', qbank.texts(x -> 'misconceptions'), x ->> 'improve',
  qbank.texts(x -> 'tags'), qbank.texts(x -> 'hints'), x -> 'assets', x ->> 'source', '{"set":"lesson-standard"}', coalesce(x -> 'extras', '{}'), 'practice', 'draft', (x ->> 'position')::int
  from jsonb_array_elements(${json(rows)}) x
 where not exists (select 1 from qbank.questions q where q.id = x ->> 'id');

-- Corrections, only where nobody has edited the question since it was added.
do $$
declare f jsonb;
begin
  for f in select * from jsonb_array_elements(${json(fixes)}) loop
    perform set_config('qbank.note', left(f ->> 'note', 300), true);
    update qbank.questions q set
      prompt = coalesce(f ->> 'prompt', q.prompt), model_answer = coalesce(f ->> 'model', q.model_answer), marking_points = coalesce(f -> 'points', q.marking_points),
      accepted = coalesce(f -> 'accepted', q.accepted), content = q.content || coalesce(f -> 'content', '{}'), answer = q.answer || coalesce(f -> 'answer', '{}'),
      misconceptions = case when f ? 'misconceptions' then qbank.texts(f -> 'misconceptions') else q.misconceptions end,
      hints = case when f ? 'hints' then qbank.texts(f -> 'hints') else q.hints end, improve = coalesce(f ->> 'improve', q.improve)
     where q.id = f ->> 'id' and q.version = 1;
  end loop;
  perform set_config('qbank.note', '', true);
end $$;

-- Where “Read the lesson” opens. A link is not a new version of a question.
update qbank.questions q set extras = q.extras || jsonb_build_object('lesson', jsonb_build_object('spec', x.value ->> 0, 'section', x.value ->> 1))
  from jsonb_each(${json(u.reading)}) x
 where q.id = x.key and q.extras -> 'lesson' is distinct from jsonb_build_object('spec', x.value ->> 0, 'section', x.value ->> 1) and (q.extras #>> '{lesson,section}' is null or q.extras #>> '{lesson,section}' !~ '^[a-z0-9-]+$');

-- Flashcards that already exist take the approved wording once; new ones are drafts.
with card as (select x, n from jsonb_array_elements(${json(u.cards)}) with ordinality y(x, n)),
old as (
  update public.examprep_flashcards f set front = x ->> 'front', back = x ->> 'back', kind = x ->> 'kind', answers = nullif(qbank.texts(x -> 'answers'), '{}'),
      term_id = x ->> 'term', term_side = x ->> 'side', v = f.v + 1, updated_at = now()
    from card where f.id = x ->> 'id' and f.term_id is null and (f.front, f.back) is distinct from (x ->> 'front', x ->> 'back')
  returning f.id)
insert into public.examprep_flashcards (id, qualification, topic, subtopic, spec, kind, front, back, answers, term_id, term_side, sort_order, published, review_status)
select x ->> 'id', 'j836-r050', x ->> 'topic', x ->> 'subtopic', x ->> 'spec', x ->> 'kind', x ->> 'front', x ->> 'back', nullif(qbank.texts(x -> 'answers'), '{}'), x ->> 'term', x ->> 'side', ${position} + n, false, 'needs_review'
  from card where not exists (select 1 from old where old.id = x ->> 'id') and not exists (select 1 from public.examprep_flashcards f where f.id = x ->> 'id');
${u.practicals ? `
-- DesignCraft challenges and templates, as drafts.
insert into lessons.practicals (id, kind, tool, map_type, title, brief, tasks, needs, start, unit_id, spec_ref, section, level, minutes, position)
select x ->> 'id', x ->> 'kind', x ->> 'tool', x ->> 'map_type', x ->> 'title', x ->> 'brief', qbank.texts(x -> 'tasks'), x -> 'needs', nullif(x -> 'start', 'null'), x #>> '{lesson,unit}', x #>> '{lesson,spec}', x #>> '{lesson,section}',
  (x ->> 'level')::int, (x ->> 'minutes')::int, n from jsonb_array_elements(${json(u.practicals)}) with ordinality y(x, n)
on conflict (id) do nothing;
` : ''}
-- So History can bring back these versions later.
select qbank.log_missing();
`;
}
const lit = (s: string) => `'${s.replace(/'/g, "''")}'`;

/** Short contexts and families for questions that are already in the bank. */
function repairs() {
  const twice = families.flatMap((f) => f.questions).filter((q, i, all) => all.indexOf(q) !== i);
  if (twice.length) throw new Error('In two families: ' + twice.join(', '));
  return `-- R050 questions: a short context for ${Object.keys(context).length} questions that named an organisation
-- without saying what it is, and ${families.length} families of similar questions, so Quick
-- Marks does not ask two of them in one test.
-- NOT APPLIED to production. Written by scripts/content/curriculum/build.ts.
-- A question that somebody has edited (version 2 or later) keeps its wording.
-- Run it after the TA2 to TA5 lessons. Running it twice changes nothing.
select set_config('qbank.note', 'Short context added', true);
update qbank.questions q set prompt = x.value || E'\\n\\n' || q.prompt
  from jsonb_each_text(${json(context)}) x
 where q.id = x.key and q.version = 1 and left(q.prompt, char_length(x.value)) <> x.value;
update qbank.questions q set prompt = replace(q.prompt, x ->> 1, x ->> 2)
  from jsonb_array_elements(${json(reworded)}) x
 where q.id = x ->> 0 and strpos(q.prompt, x ->> 1) > 0 and strpos(q.prompt, x ->> 2) = 0;
select set_config('qbank.note', 'Wording or marking corrected', true);
${corrections.replace(/LAWS/g, () => json(Object.values(acts)))}select set_config('qbank.note', '', true);

insert into qbank.families (id, unit_id, spec_ref, title)
select x ->> 'id', 'j836-r050', x ->> 'spec', x ->> 'title' from jsonb_array_elements(${json(families)}) x
on conflict (id) do nothing;
-- A family is a label: it does not make a new version of a question.
update qbank.questions q set family_id = x ->> 'id'
  from jsonb_array_elements(${json(families)}) x
 where x -> 'questions' ? q.id and q.family_id is null;
`;
}

const migration = (file: string, text: string) => fs.writeFileSync(path.resolve(import.meta.dirname, '../../../supabase/migrations', file), text);
/** Units that are live are checked but never written again. */
const live: Unit[] = [ta6, ta1];
const units: [Unit, string, number][] = [
  [ta2, '20261229090000_ta2_lessons.sql', 15000], [ta3, '20261229090100_ta3_lessons.sql', 16000],
  [ta4, '20261229090200_ta4_lessons.sql', 17000], [ta5, '20261229090300_ta5_lessons.sql', 18000],
];
const everyUnit = [...live, ...units.map((x) => x[0])];
for (const u of everyUnit) {
  verify(u, everyUnit.filter((x) => x !== u));
  for (const s of u.specs) if (!R050_SPEC.some((x) => x.code === s.code)) throw new Error('Unknown specification point ' + s.code);
}
for (const [u, file, position] of units) {
  const text = sql(u, position);
  migration(file, text);
  console.log(file, Math.round(text.length / 1024) + ' KB:', u.questions.length, 'questions,', u.terms.length, 'terms,', u.cards.length, 'cards,', u.fixes.length, 'corrections');
}
migration('20261229090400_question_context.sql', repairs());
