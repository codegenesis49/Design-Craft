// Writes supabase/migrations/20261225090300_lessons_content.sql:
//
//   npx vite-node scripts/content/lessons/build.ts
//
// KS3 topics, question families, Read and Learn pages and three ready-made
// lessons. Only adds rows that are missing, so running it again never
// replaces an edit.
import fs from 'node:fs';
import path from 'node:path';
import { families } from './families';
import { rowsOf } from './kit';
import { library } from './lessons';
import { ks3, pages } from './topics';

const migrations = path.resolve(import.meta.dirname, '../../../supabase/migrations');
const json = (v: unknown) => {
  const s = JSON.stringify(v);
  if (s.includes('$seed$')) throw new Error('Content contains the quote marker');
  return `$seed$${s}$seed$::jsonb`;
};

const rows = families.flatMap(rowsOf).map((q, n) => ({ ...q, subtopic: q.spec.toLowerCase(), position: 9000 + n }));
const ids = new Set(rows.map((r) => r.id));
if (ids.size !== rows.length) throw new Error('Two questions have the same id');
for (const l of library) {
  const total = l.list.reduce((s, b) => s + b.minutes, 0);
  if (total !== l.minutes) throw new Error(`${l.title} is ${total} minutes, not ${l.minutes}`);
  for (const t of l.list.flatMap((b) => b.tasks)) {
    if (t.kind === 'bank' && !ids.has(t.question)) throw new Error('Unknown question ' + t.question);
  }
}
const familyRows = families.map((f) => ({
  id: f.id, unit: f.where.unit, spec: f.where.spec, title: f.title, objective: f.objective, misconception: f.misconception, followups: f.followups,
}));
const labels = families.flatMap((f) => (f.existing ?? []).map(([id, variant]) => ({ id, family: f.id, variant })));

// The catalogue function as it is, with one more condition.
const bankSql = fs.readFileSync(path.join(migrations, '20261222090000_question_bank.sql'), 'utf8');
const start = bankSql.indexOf('create or replace function public.examprep_catalogue');
const stop = bankSql.indexOf('end $$;', start) + 'end $$;'.length;
const condition = "where q.status = 'published' and q.visibility = 'practice'),\n    'scenarios'";
const original = bankSql.slice(start, stop);
if (original.split(condition).length !== 2) throw new Error('examprep_catalogue has changed; check this script');
const catalogue = original.replace(condition, `where q.status = 'published' and q.visibility = 'practice'
         and exists (select 1 from qbank.units u join qbank.courses c on c.id = u.course_id where u.id = q.unit_id and c.available)),
    'scenarios'`);

const sql = `-- Integrated teaching, part 4 of 4: content.
-- NOT APPLIED to production. Written by scripts/content/lessons/build.ts.
--
-- Adds KS3 topics, ${families.length} question families with ${rows.length} new questions, ${pages.length} Read and
-- Learn pages and ${library.length} ready-made lessons. APPLYING THIS PUBLISHES THEM, so read
-- the content first. Only missing rows are added; nothing is replaced.

insert into qbank.units (id, course_id, code, title, exam_structure, position)
values ('${ks3.unit.id}', '${ks3.unit.course}', '${ks3.unit.code}', '${ks3.unit.title}', '{}', 100)
on conflict (id) do nothing;

insert into qbank.topics (id, unit_id, code, title, colour, icon, summary, position)
select x ->> 'id', '${ks3.unit.id}', x ->> 'code', x ->> 'title', x ->> 'colour', 'data', '', 100 + n
  from jsonb_array_elements(${json(ks3.topics.map(({ points: _points, ...t }) => t))}) with ordinality t(x, n)
on conflict (id) do nothing;

insert into qbank.subtopics (id, topic_id, code, title, position)
select lower(x ->> 'code'), x ->> 'topic', x ->> 'code', x ->> 'title', n
  from jsonb_array_elements(${json(ks3.topics.flatMap((t) => t.points.map(([code, title]) => ({ topic: t.id, code, title }))))}) with ordinality t(x, n)
on conflict (id) do nothing;

insert into qbank.spec_refs (unit_id, code, topic_id, title, elements, target, position)
select t.unit_id, s.code, t.id, s.title, '{}', 6, s.position
  from qbank.subtopics s join qbank.topics t on t.id = s.topic_id where t.unit_id = '${ks3.unit.id}'
on conflict (unit_id, code) do nothing;

insert into qbank.families (id, unit_id, spec_ref, title, objective, misconception, followups)
select x ->> 'id', x ->> 'unit', x ->> 'spec', x ->> 'title', x ->> 'objective', x ->> 'misconception', x -> 'followups'
  from jsonb_array_elements(${json(familyRows)}) x
on conflict (id) do nothing;

insert into qbank.questions (id, unit_id, topic_id, subtopic_id, spec_ref, kind, style, section, format, prompt,
  difficulty, marks, content, answer, accepted, model_answer, marking_points,
  misconceptions, source, provenance, visibility, status, position, family_id, variant)
select x ->> 'id', x ->> 'unit', x ->> 'topic', x ->> 'subtopic', x ->> 'spec', x ->> 'kind', x ->> 'style', x ->> 'section',
  x ->> 'format', x ->> 'prompt', (x ->> 'difficulty')::int, (x ->> 'marks')::int,
  coalesce(x -> 'content', '{}'), coalesce(x -> 'answer', '{}'), coalesce(x -> 'accepted', '[]'), x ->> 'model', coalesce(x -> 'points', '[]'),
  qbank.texts(x -> 'misconceptions'), x ->> 'source', '{"set":"lessons-2026-12"}', 'practice', 'published', (x ->> 'position')::int, x ->> 'family', x ->> 'variant'
  from jsonb_array_elements(${json(rows)}) x
 where not exists (select 1 from qbank.questions q where q.id = x ->> 'id');

-- Questions already in the bank that belong to a family. Only a label.
update qbank.questions q set family_id = x ->> 'family', variant = x ->> 'variant'
  from jsonb_array_elements(${json(labels)}) x
 where q.id = x ->> 'id' and q.family_id is null;

insert into lessons.topic_pages (unit_id, spec_ref, title, body, guidance, status)
select x ->> 'unit', x ->> 'spec', x ->> 'title', x -> 'body', x -> 'guidance', 'published'
  from jsonb_array_elements(${json(pages)}) x
on conflict (unit_id, spec_ref) do nothing;

do $lessons$
declare x jsonb; nid uuid;
begin
  for x in select * from jsonb_array_elements(${json(library)}) loop
    continue when exists (select 1 from lessons.lessons l where l.slug = x ->> 'slug');
    insert into lessons.lessons (slug, kind, title, summary, year_group, course_id, unit_id, spec_refs, minutes, status)
    values (x ->> 'slug', 'lesson', x ->> 'title', x ->> 'summary', x ->> 'year_group', x ->> 'course', x ->> 'unit',
            qbank.texts(x -> 'specs'), (x ->> 'minutes')::int, 'published')
    returning id into nid;
    perform lessons.put_blocks(nid, x -> 'list');
  end loop;
end $lessons$;

-- KS3 is taught in lessons but is not an ExamPrep course yet (available is
-- false), so its questions are left out of ExamPrep's list.
${catalogue}
`;
fs.writeFileSync(path.join(migrations, '20261225090300_lessons_content.sql'), sql);
console.log(families.length, 'families,', rows.length, 'questions,', pages.length, 'pages,', library.length, 'lessons,', Math.round(sql.length / 1024) + ' KB');
