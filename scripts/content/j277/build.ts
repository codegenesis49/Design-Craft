// Writes the J277 lessons: npx vite-node scripts/content/j277/build.ts
//   before.json   the lessons as they were live on 31 December 2026
//   terms.txt     the definitions        pictures.ts  the drawings
//   lessons.ts    what each lesson keeps, changes and adds
// Out: public/curriculum/j277/*.svg, src/tests/data/j277-lessons.json, and the migration.
import { existsSync, mkdirSync, readdirSync, readFileSync, unlinkSync, writeFileSync } from 'node:fs';
import type { Block, Section, TopicBody } from '../../../src/lessons/TopicBody';
import { CODE, INTROS, LESSONS, WORDS, type Kept, type New } from './lessons';
import { PICTURES } from './pictures';

const HERE = 'scripts/content/j277/', OUT = 'public/curriculum/j277/', MIGRATION = 'supabase/migrations/20270104090000_j277_lessons.sql';
type Page = { unit: string; spec: string; title: string; version: number; guidance?: unknown; body: TopicBody };
type Intro = { topic: string; title: string; version: number; body: TopicBody };
const before = JSON.parse(readFileSync(`${HERE}before.json`, 'utf8')) as { pages: Page[]; introductions: Intro[] };
const terms = readFileSync(`${HERE}terms.txt`, 'utf8').split('\n').filter((l) => l.trim() && !l.startsWith('#')).map((l) => {
  const [id, term, definition, example] = l.split('|').map((x) => x.trim());
  return { id, term, definition, example: example || null, specs: [] as string[] };
});
const known = new Map(terms.map((t) => [t.id, t]));
const wrong: string[] = [];
const must = (ok: unknown, say: string) => { if (!ok) wrong.push(say); };
must(known.size === terms.length, 'A term is listed twice');

const used = new Set<string>();
const picture = (name: string): Block => {
  const p = PICTURES[name];
  must(p, `No picture ${name}`); used.add(name);
  return { type: 'illustration', src: `asset:curriculum/j277/${name}.svg`, alt: p?.alt ?? '', ...(p?.caption ? { caption: p.caption } : {}) };
};
const introPicture = (topic: string, id: string) => before.introductions.find((o) => o.topic === topic)!.body.sections.find((s) => s.id === id)!.blocks!.find((b) => b.type === 'illustration')!;
const define = (ids: string[]): Block[] => ids.length === 0 ? [] : [{ type: 'key_points', items: ids.map((i) => ({ term: `cs-${i}` })) }];
const real = (b: Block): Block => b.type === 'illustration' && b.src.startsWith('intro:') ? introPicture(...(b.src.slice(6).split('/') as [string, string])) : b;
const gone: Record<string, string> = { table: 'table comparison_table', pictures: 'illustration', paragraphs: 'paragraph heading', worked: 'worked_example' };

function step(spec: string, page: TopicBody, s: Kept | New): Section {
  if (!('keep' in s)) {
    return { id: s.id, heading: s.h, text: '', blocks: [...define(s.def ?? []), ...(s.text ? [{ type: 'paragraph', text: s.text } as Block] : []), ...(s.pic ? [picture(s.pic)] : []), ...(s.blocks ?? [])].map(real) };
  }
  const old = page.sections.find((x) => x.id === s.keep);
  if (!old) { wrong.push(`${spec} has no step ${s.keep}`); return { heading: '?', text: '?' }; }
  const drop = s.drop ?? [], cut = drop.includes('blocks') ? null : drop.map((d) => gone[d] ?? '').join(' ').split(' ');
  const kept = cut ? (old.blocks ?? []).filter((b) => !cut.includes(b.type)) : [];
  const text = s.text ?? old.text, code = drop.includes('code') ? undefined : CODE[`${spec}/${s.keep}`] ?? old.code, table = drop.includes('table') ? undefined : old.table;
  const extra = [...(s.pic ? [picture(s.pic)] : [])], first = [...define(s.def ?? []), ...(s.first ?? [])], last = s.last ?? [];
  const base = { id: s.keep, heading: s.h ?? old.heading };
  // The meaning comes first. Code comes before its explanation, because it is what the step is about.
  const whole = code || old.art
    ? { ...base, text, ...(code ? { code } : {}), ...(old.art ? { art: old.art } : {}), ...(table ? { table } : {}), blocks: [...first, ...extra, ...kept, ...last] }
    : { ...base, text: '', blocks: [...first, ...(text ? [{ type: 'paragraph', text } as Block] : []), ...extra, ...kept.filter((b) => b.type === 'illustration'), ...(table ? [{ type: 'table', ...table } as Block] : []), ...kept.filter((b) => b.type !== 'illustration'), ...last] };
  if (!whole.blocks.length) delete (whole as Section).blocks;
  else whole.blocks = whole.blocks.map(real);
  return whole;
}
const say = <X,>(x: X): X => JSON.parse(WORDS.reduce((t, [a, b]) => t.replaceAll(a, b), JSON.stringify(x)));
const termsOf = (list: Section[]) => [...new Set(list.flatMap((s) => (s.blocks ?? []).flatMap((b) => b.type === 'definition' ? [b.term] : b.type === 'key_points' ? b.items.map((i) => i.term) : [])))];

const pages = before.pages.map((p) => {
  const plan = LESSONS[p.spec];
  must(plan, `No plan for ${p.spec}`);
  const check = p.body.sections.filter((s) => s.id === `check-${p.spec.replaceAll('.', '-')}`);
  must(check.length === 1, `${p.spec}: questions`);
  const sections = [...plan.map((s) => step(p.spec, p.body, s)), ...check];
  sections[0].nav = undefined;
  must(new Set(sections.map((s) => s.id)).size === sections.length, `${p.spec} repeats a step`);
  const words = termsOf(sections);
  for (const w of words) { must(known.has(w), `${p.spec}: no term ${w}`); known.get(w)?.specs.push(p.spec); }
  return { ...p, body: say({ intro: p.body.intro, links: p.body.links, vocab: [], sections, words }) as TopicBody };
});
const introductions = before.introductions.map((o) => {
  const i = INTROS[o.topic];
  const text = { type: 'paragraph', text: i.text } as Block;
  const sections: Section[] = [
    { id: 'what', heading: i.h === o.title ? 'The main idea' : i.h, text: '', blocks: [text, i.pic === 'keep:what' ? introPicture(o.topic, 'what') : picture(i.pic), ...define(i.def)] },
    { id: 'map', heading: 'What you will learn', text: '', blocks: [{ type: 'paragraph', text: `This topic is in **Paper ${o.topic[0]}**. It has ${i.rows.length === 1 ? 'one lesson' : `${['', '', 'two', 'three', 'four', 'five'][i.rows.length]} lessons`}.` }, { type: 'table', head: ['Lesson', 'The question it answers'], rows: i.rows.map((r) => r.split(' | ')) }] },
  ];
  const words = termsOf(sections);
  for (const w of words) must(known.has(w), `${o.topic}: no term ${w}`);
  return { ...o, body: say({ intro: o.body.intro, links: o.body.links, vocab: [], sections, words }) as TopicBody };
});
for (const t of terms) must(t.specs.length, `${t.id} is not used`);
for (const n of Object.keys(PICTURES)) must(used.has(n), `Picture ${n} is not used`);
if (wrong.length) { console.error(wrong.join('\n')); process.exit(1); }

mkdirSync(OUT, { recursive: true });
for (const n of used) writeFileSync(`${OUT}${n}.svg`, PICTURES[n].svg);
const named = new Set([...JSON.stringify([pages, introductions]).matchAll(/asset:curriculum\/j277\/([^"]+)"/g)].map((m) => m[1]));
for (const f of readdirSync(OUT)) if (!named.has(f)) { console.log('not shown now:', f); if (process.argv.includes('--tidy')) unlinkSync(OUT + f); }
for (const f of named) if (!existsSync(OUT + f)) { console.error('missing', f); process.exit(1); }

const out = { terms, pages: pages.map(({ unit, spec, title, version, body }) => ({ unit, spec, title, version, body })), introductions: introductions.map(({ topic, title, version, body }) => ({ topic, title, version, body })) };
mkdirSync('src/tests/data', { recursive: true });
writeFileSync('src/tests/data/j277-lessons.json', JSON.stringify(out));
const text = (t: string) => `$seed$${t}$seed$`;
const j = (x: unknown) => `$seed$${JSON.stringify(x)}$seed$::jsonb`;
writeFileSync(MIGRATION, `-- J277 Paper 1 and Paper 2: ${pages.length} lessons, ${introductions.length} introductions and ${terms.length} definitions.
-- Written by scripts/content/j277/build.ts. The site must be live first: the pictures ship with it.
-- A lesson or introduction that was edited after 31 December 2026 is left alone.
-- The lessons as they are now, so History can bring them back.
select qbank.log_missing();
select set_config('qbank.note', 'J277 lessons, December 2026', true);

insert into qbank.terms as t (id, term, definition, example, course_id, specs, status)
select x ->> 'id', x ->> 'term', x ->> 'definition', x ->> 'example', 'j277', qbank.texts(x -> 'specs'), 'published'
  from jsonb_array_elements(${j(terms)}) x
on conflict (id) do nothing;

${pages.map((p) => `insert into lessons.topic_pages as g (unit_id, spec_ref, title, body, guidance, status) values ('${p.unit}', '${p.spec}', ${text(p.title)}, ${j(p.body)}, ${j(p.guidance ?? {})}, 'published')
on conflict (unit_id, spec_ref) do update set body = excluded.body, status = 'published', version = g.version + 1, updated_at = now() where g.version <= ${p.version};`).join('\n')}

${out.introductions.map((o) => `update lessons.topic_overviews set body = ${j(o.body)}, status = 'published', version = version + 1, updated_at = now() where topic_id = '${o.topic}' and version <= ${o.version};`).join('\n')}

-- So History can bring back these versions later.
select qbank.log_missing();
select set_config('qbank.note', '', true);
`);
console.log(`${pages.length} lessons, ${introductions.length} introductions, ${terms.length} terms, ${named.size} pictures, ${pages.reduce((n, p) => n + p.body.sections.length, 0)} steps (before: ${before.pages.reduce((n, p) => n + p.body.sections.length, 0)})`);
