// New pictures for the three types of mind map in 1.1, after the lesson went live:
//   npx vite-node scripts/content/curriculum/map-pictures.ts
// They keep their names, so the lesson, the questions and Terminology follow.
import fs from 'node:fs';
import { mapExamples } from '../../../src/examprep/art/maps';

const OUT = 'supabase/migrations/20261229130000_mind_map_pictures.sql';
const json = (x: unknown) => '$seed$' + JSON.stringify(x) + '$seed$::jsonb';
const pictures = Object.entries(mapExamples).map(([type, d]) => ({ name: 'mm-' + type, ...d }));
const said = [
  ['It has many groups, each with its own list.', 'It looks like an ordinary mind map. The topic is in a circle in the centre, the groups are around it, and the details are joined to each group.'],
  ['It has a few large points, in the order they will be spoken about.', 'It looks like the menu of a website. The title is at the top. A few large points are in a row under it, in the order they will be spoken about.'],
  ['The branches lead in towards the outcome.', 'It looks like a spider. The outcome is the body. Each leg is a path that leads in to it.'],
];
fs.writeFileSync(OUT, `-- New pictures for the three types of mind map: library as a plain mind map of
-- circles, presentation like the menu of a website, tunnel timeline like a
-- spider. The lesson describes each shape and one question has a new hint.
-- NOT APPLIED to production. Written by scripts/content/curriculum/map-pictures.ts.
-- It only changes wording that is still as it was. Running it twice changes nothing.
do $do$
declare x jsonb; g qbank.diagrams; w lessons.topic_pages; words text;
begin
  for x in select * from jsonb_array_elements(${json(pictures)}) loop
    update qbank.diagrams d set title = x ->> 'title', alt = x ->> 'alt', svg = x ->> 'svg', version = version + 1, updated_at = now()
     where d.name = x ->> 'name' and d.svg <> x ->> 'svg' returning * into g;
    if found then perform qbank.log('diagram', g.name, g.version, 'edited', to_jsonb(g)); end if;
  end loop;

  select body::text into words from lessons.topic_pages where unit_id = 'j836-r050' and spec_ref = '1.1' for update;
  for x in select * from jsonb_array_elements(${json(said)}) loop
    words := replace(words, x ->> 0, x ->> 1);
  end loop;
  update lessons.topic_pages p set body = words::jsonb, version = version + 1, updated_at = now()
   where unit_id = 'j836-r050' and spec_ref = '1.1' and body <> words::jsonb returning * into w;
  if found then perform qbank.log('page', w.unit_id || '/' || w.spec_ref, w.version, 'edited', qbank.page_json(w)); end if;

  perform set_config('qbank.note', 'New hint for the new pictures', true);
  update qbank.questions set hints = array['Look at the shape of each map. Is there a title across the top, an outcome in the centre, or a topic with groups around it?']
   where id = 'ta1-mm-types' and array_to_string(hints, ' ') like '%how much detail there is%';
  perform set_config('qbank.note', '', true);
end $do$;
`);
console.log('Wrote ' + OUT);
