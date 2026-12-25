-- One place for lessons. Read and Learn pages can be made of blocks, a topic
-- area can be read as one lesson, and definitions kept in Terminology are used
-- by lessons, flashcards and feedback.
-- NOT APPLIED to production. Adds columns and replaces functions; it drops no
-- table, question, page, card or pupil answer. Safe to run again.
-- Needs 20261227090000 and 20261227090100.

-- ------------------------------------------------------------ question types

-- Feedback for each wrong option, and sorting shown as a tick table.
update qbank.question_types set answer_fields = answer_fields || '{"whys":{"type":"array"}}' where kind in ('choice', 'multi');
update qbank.question_types set content_fields = content_fields || '{"grid":{"type":"boolean"}}' where kind = 'categorise';

-- -------------------------------------------------------------------- blocks

-- What each kind of block needs. A new kind is a new row here: no table has to
-- change, and a site that does not know it yet leaves it out.
create table if not exists lessons.content_blocks (
  type text primary key check (type ~ '^[a-z][a-z_]{1,39}$'),
  label text not null,
  needs text[] not null default '{}',
  position int not null default 0
);
insert into lessons.content_blocks (type, label, needs, position) values
  ('heading', 'Small heading', '{text}', 1), ('paragraph', 'Text', '{text}', 2), ('definition', 'Definition', '{term}', 3),
  ('key_points', 'Points with reasons', '{items}', 4), ('scenario', 'Scenario', '{text}', 5), ('illustration', 'Picture', '{src,alt}', 6),
  ('annotated_diagram', 'Diagram with notes', '{name}', 7), ('table', 'Table', '{head,rows}', 8), ('comparison_table', 'Comparison table', '{head,rows}', 9),
  ('worked_example', 'Worked example', '{text}', 10), ('misconception', 'Common misconception', '{wrong,text}', 11),
  ('diagnostic_question', 'Diagnostic question', '{id,title}', 12), ('interactive_activity', 'Interactive activity', '{id,title}', 13),
  ('exam_question', 'Exam-style question', '{id,title}', 14), ('practical_challenge', 'Practical activity', '{url,title}', 15), ('summary', 'Summary', '{points}', 16)
on conflict (type) do nothing;
alter table lessons.content_blocks enable row level security;
revoke all on lessons.content_blocks from public, anon, authenticated;

-- What is wrong with a page, in words for the person editing it.
create or replace function lessons.page_problems(body jsonb) returns text[]
language plpgsql stable set search_path = '' as $$
declare s jsonb; b jsonb; k text; t lessons.content_blocks; out text[] := '{}'; h text;
begin
  if octet_length(body::text) > 400000 then return array['This page is too long to save.']; end if;
  if jsonb_typeof(body -> 'sections') is distinct from 'array' or jsonb_array_length(body -> 'sections') = 0 then return array['A page needs at least one section.']; end if;
  for s in select * from jsonb_array_elements(body -> 'sections') loop
    h := btrim(coalesce(s ->> 'heading', ''));
    if h = '' then out := out || 'Every section needs a heading.'::text; continue; end if;
    if s ? 'blocks' and jsonb_typeof(s -> 'blocks') <> 'array' then out := out || format('“%s” has blocks that cannot be read.', h); continue; end if;
    if btrim(coalesce(s ->> 'text', '')) = '' and jsonb_array_length(coalesce(s -> 'blocks', '[]')) = 0 then out := out || format('“%s” needs some text or a block.', h); end if;
    for b in select * from jsonb_array_elements(coalesce(s -> 'blocks', '[]')) loop
      select * into t from lessons.content_blocks x where x.type = b ->> 'type';
      if t.type is null then out := out || format('“%s” has a block of a type that is not known: %s.', h, coalesce(b ->> 'type', 'none')); continue; end if;
      foreach k in array t.needs loop
        if coalesce(b -> k, 'null') in ('null', '""', '[]') or (jsonb_typeof(b -> k) = 'string' and btrim(b ->> k) = '') then
          out := out || case when k = 'alt' then format('A picture in “%s” needs a description for people who cannot see it.', h)
                             else format('%s in “%s” is not finished.', t.label, h) end;
          exit;
        end if;
      end loop;
      if b ->> 'type' = 'illustration' and coalesce(b ->> 'src', '') !~ '^(asset:[A-Za-z0-9][A-Za-z0-9/._-]*|https://\S+)$' then out := out || format('The picture in “%s” has an address that cannot be used.', h); end if;
      if b ->> 'type' = 'practical_challenge' and coalesce(b ->> 'url', '') !~ '^(#/|https://)' then out := out || format('The activity in “%s” needs a link that starts with #/ or https://.', h); end if;
    end loop;
  end loop;
  return out;
end $$;

create or replace function lessons.page_questions(body jsonb) returns text[]
language sql immutable set search_path = '' as $$
  select coalesce(array_agg(distinct x #>> '{}'), '{}') from jsonb_path_query(body, '$.sections[*].blocks[*] ? (@.type == "diagnostic_question" || @.type == "interactive_activity" || @.type == "exam_question").id') x;
$$;
create or replace function lessons.page_terms(body jsonb) returns text[]
language sql immutable set search_path = '' as $$
  select coalesce(array_agg(distinct x #>> '{}'), '{}') from (
    select jsonb_path_query(body, '$.sections[*].blocks[*].term') x union all
    select jsonb_path_query(body, '$.sections[*].blocks[*].items[*].term') union all
    select to_jsonb(substr(c #>> '{}', 6)) from jsonb_path_query(body, '$.sections[*].blocks[*].rows[*][*] ? (@ starts with "term:")') c union all
    select jsonb_path_query(body, '$.words[*]')) y;
$$;

-- ---------------------------------------------------------------- flashcards

-- A card can take its wording from a term. `term_side`: the side that holds
-- the definition. Correcting the term corrects the card.
alter table public.examprep_flashcards add column if not exists term_id text references qbank.terms (id) on update cascade on delete set null;
alter table public.examprep_flashcards add column if not exists term_side text check (term_side in ('front', 'back'));

create or replace function qbank.term_to_cards() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.definition is distinct from old.definition then
    update public.examprep_flashcards f set v = f.v + 1, updated_at = now(),
           front = case when f.term_side = 'front' then new.definition else f.front end,
           back = case when f.term_side = 'back' then new.definition else f.back end
     where f.term_id = new.id and f.term_side is not null
       and case f.term_side when 'front' then f.front else f.back end is distinct from new.definition;
  end if;
  return null;
end $$;
drop trigger if exists qbank_term_to_cards on qbank.terms;
create trigger qbank_term_to_cards after update on qbank.terms for each row execute function qbank.term_to_cards();

-- ------------------------------------------------------------------- reading

create or replace function public.curriculum(unit text default null, spec text default null) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare t lessons.topic_pages; staff boolean := auth.uid() is not null and public.is_teacher();
begin
  if unit is null then
    return jsonb_build_object(
      'courses', (select coalesce(jsonb_agg(jsonb_build_object('id', c.id, 'stage', case when c.id = 'ks3' then 'Key Stage 3' else 'Key Stage 4' end,
            'title', case when c.id = 'ks3' then 'KS3 Computing' else y.code || ' ' || y.title end, 'unit', c.unit_label) order by y.position, c.position), '[]')
          from qbank.courses c join qbank.qualifications y on y.id = c.qualification_id where exists (select 1 from qbank.units u where u.course_id = c.id)),
      'units', (select coalesce(jsonb_agg(jsonb_build_object('id', u.id, 'course', u.course_id, 'code', u.code, 'title', u.title) order by u.position), '[]') from qbank.units u),
      'topics', (select coalesce(jsonb_agg(jsonb_build_object('id', o.id, 'unit', o.unit_id, 'code', o.code, 'title', o.title) order by o.unit_id, o.position), '[]') from qbank.topics o),
      'points', (select coalesce(jsonb_agg(jsonb_build_object('unit', r.unit_id, 'topic', r.topic_id, 'code', r.code, 'title', r.title, 'elements', r.elements,
            'page', g.unit_id is not null,
            -- Several lessons on one point, such as the four design tools in 1.1.
            'groups', (select coalesce(jsonb_agg(y.name order by y.n), '[]') from (
                select x ->> 'group' name, min(n) n from jsonb_array_elements(g.body -> 'sections') with ordinality z(x, n) where x ? 'group' group by 1) y),
            'questions', (select count(*) from qbank.questions q where q.unit_id = r.unit_id and q.spec_ref = r.code and q.status = 'published' and q.visibility = 'practice'),
            'lessons', case when staff then (select count(*) from lessons.lessons l where l.unit_id = r.unit_id and r.code = any (l.spec_refs) and l.archived_at is null and l.kind = 'lesson'
                                               and (l.owner_id = auth.uid() or (l.owner_id is null and l.status = 'published'))) else 0 end)
            order by r.unit_id, r.position), '[]')
          from qbank.spec_refs r left join lessons.topic_pages g on g.unit_id = r.unit_id and g.spec_ref = r.code and g.status = 'published'));
  end if;
  select * into t from lessons.topic_pages g where g.unit_id = curriculum.unit and g.spec_ref = curriculum.spec and (g.status = 'published' or staff);
  return (select jsonb_build_object('unit', r.unit_id, 'code', r.code, 'title', r.title, 'topic', r.topic_id, 'course', u.course_id, 'elements', r.elements,
      'body', case when t.unit_id is not null then t.body end, 'status', t.status,
      'area', (select jsonb_build_object('code', o.code, 'title', o.title, 'points', (
            select jsonb_agg(jsonb_build_object('code', x.code, 'title', x.title, 'page', exists (
                select 1 from lessons.topic_pages g where g.unit_id = x.unit_id and g.spec_ref = x.code and (g.status = 'published' or staff))) order by x.position)
              from qbank.spec_refs x where x.unit_id = r.unit_id and x.topic_id = r.topic_id))
          from qbank.topics o where o.id = r.topic_id),
      -- A lesson shows the terms it is made of, whether or not they are
      -- published for the rest of the site.
      'terms', (select coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object('id', m.id, 'term', m.term, 'definition', m.definition, 'example', m.example))), '[]')
          from qbank.terms m where m.id = any (lessons.page_terms(t.body))),
      -- Marks and status only. The questions themselves come from examprep_questions.
      'checks', (select coalesce(jsonb_object_agg(q.id, jsonb_build_object('marks', q.marks, 'status', q.status)), '{}')
          from qbank.questions q where q.id = any (lessons.page_questions(t.body)) and (staff or q.status = 'published')),
      'practice', (select coalesce(jsonb_agg(q.id order by q.position, q.id), '[]') from qbank.questions q where q.unit_id = r.unit_id and q.spec_ref = r.code
                     and lessons.usable(q) and q.scenario_id is null))
    || case when staff then jsonb_build_object('guidance', coalesce(t.guidance, '{}'),
      'lessons', (select coalesce(jsonb_agg(lessons.lesson_json(l) order by l.owner_id nulls first, l.title), '[]') from lessons.lessons l where l.unit_id = r.unit_id and r.code = any (l.spec_refs) and l.archived_at is null
                    and (l.owner_id = auth.uid() or (l.owner_id is null and l.status = 'published'))),
      'families', (select coalesce(jsonb_agg(jsonb_build_object('id', f.id, 'title', f.title, 'misconception', f.misconception) order by f.id), '[]') from qbank.families f where f.unit_id = r.unit_id and f.spec_ref = r.code)) else '{}' end
    from qbank.spec_refs r join qbank.units u on u.id = r.unit_id where r.unit_id = curriculum.unit and r.code = curriculum.spec);
end $$;
revoke all on function public.curriculum(text, text) from public;
grant execute on function public.curriculum(text, text) to anon, authenticated;

-- -------------------------------------------------------- content management

create or replace function public.learning_admin(action text, payload jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  p jsonb := coalesce(payload, '{}');
  d jsonb; t qbank.terms; g qbank.diagrams; w lessons.topic_pages; n int := 0; more int := 0; words int := 0; bad text[]; ids text[]; st text := p ->> 'status';
begin
  if not public.is_content_admin() then perform qbank.fail('Administrator access is required.'); end if;
  perform set_config('qbank.note', left(coalesce(p ->> 'note', ''), 300), true);
  if st is not null and st not in ('draft', 'published') then perform qbank.fail('Unknown status.'); end if;
  case action
  -- Kinds of block a page can hold.
  when 'blocks' then
    return (select jsonb_agg(jsonb_build_object('type', x.type, 'label', x.label, 'needs', x.needs) order by x.position) from lessons.content_blocks x);

  -- Every place that takes its wording from a term.
  when 'term_uses' then
    return jsonb_build_object(
      'pages', (select coalesce(jsonb_agg(l.unit_id || '/' || l.spec_ref order by l.spec_ref), '[]') from lessons.topic_pages l where p ->> 'id' = any (lessons.page_terms(l.body))),
      'cards', (select coalesce(jsonb_agg(x.id order by x.id), '[]') from public.examprep_flashcards x where x.term_id = p ->> 'id'),
      'questions', (select coalesce(jsonb_agg(q.id order by q.id), '[]') from qbank.questions q where (q.extras -> 'define') ? (p ->> 'id') or (q.extras -> 'terms') ? (p ->> 'id')));

  when 'terms' then
    return (select coalesce(jsonb_agg(qbank.term_json(x) order by lower(x.term)), '[]') from qbank.terms x where x.course_id = p ->> 'course' or x.course_id is null);

  when 'save_term' then
    d := p -> 'term';
    select * into t from qbank.terms x where x.id = d ->> 'id' for update;
    if (p ->> 'expected')::int is distinct from t.version then
      perform qbank.fail(case when p ->> 'expected' is null then 'That ID is already used.' else 'Someone else changed this term. Reload it before saving.' end);
    end if;
    insert into qbank.terms as x (id, term, aliases, definition, example, course_id, specs, status, updated_by)
    values (d ->> 'id', btrim(d ->> 'term'), qbank.texts(d -> 'aliases'), btrim(d ->> 'definition'), nullif(btrim(d ->> 'example'), ''),
            nullif(d ->> 'course', ''), qbank.texts(d -> 'specs'), coalesce(d ->> 'status', 'draft'), auth.uid())
    on conflict (id) do update set term = excluded.term, aliases = excluded.aliases, definition = excluded.definition, example = excluded.example,
      course_id = excluded.course_id, specs = excluded.specs, status = coalesce(d ->> 'status', x.status), version = x.version + 1, updated_by = auth.uid(), updated_at = now()
    returning * into t;
    perform qbank.log('term', t.id, t.version, case when t.version = 1 then 'created' else 'edited' end, qbank.term_json(t) || jsonb_build_object('title', t.term));
    return qbank.term_json(t);

  when 'set_term_status' then
    for t in update qbank.terms x set status = st, version = version + 1, updated_by = auth.uid(), updated_at = now()
              where x.id = any (qbank.texts(p -> 'ids')) and x.status <> st returning * loop
      perform qbank.log('term', t.id, t.version, case when st = 'published' then 'published' else 'unpublished' end, qbank.term_json(t) || jsonb_build_object('title', t.term));
      n := n + 1;
    end loop;
    return jsonb_build_object('changed', n);

  when 'diagrams' then
    return (select coalesce(jsonb_agg(jsonb_build_object('name', x.name, 'title', x.title, 'alt', x.alt, 'svg', x.svg, 'version', x.version, 'updated_at', x.updated_at,
        'questions', (select coalesce(jsonb_agg(q.id order by q.id), '[]') from qbank.questions q where strpos(q.assets::text || q.content::text, '"' || x.name || '"') > 0),
        'pages', (select coalesce(jsonb_agg(l.spec_ref order by l.spec_ref), '[]') from lessons.topic_pages l where strpos(l.body::text, '"' || x.name || '"') > 0))
      order by x.title), '[]') from qbank.diagrams x);

  when 'save_diagram' then
    d := p -> 'diagram';
    select * into g from qbank.diagrams x where x.name = d ->> 'name' for update;
    if (p ->> 'expected')::int is distinct from g.version then
      perform qbank.fail(case when p ->> 'expected' is null then 'That name is already used.' else 'Someone else changed this diagram. Reload it before saving.' end);
    end if;
    begin
      insert into qbank.diagrams as x (name, title, alt, svg, updated_by)
      values (d ->> 'name', btrim(d ->> 'title'), btrim(d ->> 'alt'), d ->> 'svg', auth.uid())
      on conflict (name) do update set title = excluded.title, alt = excluded.alt, svg = excluded.svg, version = x.version + 1, updated_by = auth.uid(), updated_at = now()
      returning * into g;
    exception when check_violation then
      perform qbank.fail('A diagram needs a short name, a title, a description of at least 10 characters, and an SVG drawing under 200 KB without scripts, links or outside images.');
    end;
    perform qbank.log('diagram', g.name, g.version, case when g.version = 1 then 'created' else 'edited' end, to_jsonb(g));
    return to_jsonb(g);

  -- Every specification point with its page and the questions that rely on it.
  when 'pages' then
    return (select coalesce(jsonb_agg(jsonb_build_object('unit', r.unit_id, 'spec', r.code, 'title', r.title,
        'page', case when l.unit_id is not null then jsonb_build_object('title', l.title, 'status', l.status, 'version', l.version, 'updated_at', l.updated_at,
                   -- The ID a question should name, so it survives a new heading.
                   'places', (select coalesce(jsonb_agg(jsonb_build_array(coalesce(x ->> 'id', x ->> 'heading'), concat_ws(': ', x ->> 'group', x ->> 'heading'))), '[]') from jsonb_array_elements(coalesce(l.body -> 'sections', '[]')) x),
                   'sections', (select coalesce(jsonb_agg(x ->> 'heading'), '[]') from jsonb_array_elements(coalesce(l.body -> 'sections', '[]')) x)) end,
        'questions', (select count(*) from qbank.questions q where q.unit_id = r.unit_id and q.spec_ref = r.code and q.status = 'published'),
        'unhinted', (select count(*) from qbank.questions q where q.unit_id = r.unit_id and q.spec_ref = r.code and q.status = 'published' and q.hints = '{}'),
        -- Questions that name a section the page does not have.
        'broken', (select coalesce(jsonb_agg(q.id order by q.id), '[]') from qbank.questions q where q.unit_id = r.unit_id and q.spec_ref = r.code
                     and q.extras #>> '{lesson,section}' is not null and not exists (
                       select 1 from lessons.topic_pages y, jsonb_array_elements(coalesce(y.body -> 'sections', '[]')) x
                        where y.unit_id = r.unit_id and y.spec_ref = coalesce(q.extras #>> '{lesson,spec}', r.code) and (lower(x ->> 'heading') = lower(q.extras #>> '{lesson,section}') or x ->> 'id' = q.extras #>> '{lesson,section}'))),
        'cards', (select count(*) from public.examprep_flashcards f where f.qualification = u.course_id and f.spec = r.code and f.published),
        'terms', (select count(*) from qbank.terms x where x.course_id = u.course_id and r.code = any (x.specs) and x.status = 'published'))
      order by u.position, r.position), '[]')
      from qbank.spec_refs r join qbank.units u on u.id = r.unit_id left join lessons.topic_pages l on l.unit_id = r.unit_id and l.spec_ref = r.code
     where u.course_id = p ->> 'course');

  when 'page' then
    select * into w from lessons.topic_pages x where x.unit_id = p ->> 'unit' and x.spec_ref = p ->> 'spec';
    return case when w.unit_id is not null then qbank.page_json(w) end;

  when 'save_page' then
    d := p -> 'page';
    select * into w from lessons.topic_pages x where x.unit_id = d ->> 'unit' and x.spec_ref = d ->> 'spec' for update;
    if (p ->> 'expected')::int is distinct from w.version then perform qbank.fail('Someone else changed this page. Reload it before saving.'); end if;
    bad := lessons.page_problems(d -> 'body');
    if coalesce(cardinality(bad), 0) > 0 then perform qbank.fail(array_to_string(bad[1:4], ' ')); end if;
    insert into lessons.topic_pages as x (unit_id, spec_ref, title, body, guidance, status)
    values (d ->> 'unit', d ->> 'spec', btrim(d ->> 'title'), d -> 'body', coalesce(d -> 'guidance', '{}'), coalesce(d ->> 'status', 'draft'))
    on conflict (unit_id, spec_ref) do update set title = excluded.title, body = excluded.body, guidance = excluded.guidance, status = coalesce(d ->> 'status', x.status),
      version = x.version + 1, updated_at = now()
    returning * into w;
    perform qbank.log('page', w.unit_id || '/' || w.spec_ref, w.version, case when w.version = 1 then 'created' else 'edited' end, qbank.page_json(w));
    if w.status = 'published' then
      perform public.learning_admin('publish_parts', jsonb_build_object('ids', jsonb_build_array(w.unit_id || '/' || w.spec_ref)));
    end if;
    return qbank.page_json(w);

  -- A published lesson cannot have holes in it, so the drafts it is made of
  -- (its questions and terms) are published with it. They pass the same checks
  -- as anywhere else.
  when 'publish_parts' then
    select coalesce(array_agg(distinct q.id), '{}') into ids from lessons.topic_pages l join qbank.questions q on q.id = any (lessons.page_questions(l.body))
     where l.unit_id || '/' || l.spec_ref = any (qbank.texts(p -> 'ids')) and q.status <> 'published';
    if cardinality(ids) > 0 then
      perform public.question_admin('set_status', jsonb_build_object('entity', 'question', 'ids', to_jsonb(ids), 'status', 'published'));
      more := cardinality(ids);
    end if;
    select coalesce(array_agg(distinct m.id), '{}') into ids from lessons.topic_pages l join qbank.terms m on m.id = any (lessons.page_terms(l.body))
     where l.unit_id || '/' || l.spec_ref = any (qbank.texts(p -> 'ids')) and m.status <> 'published';
    if cardinality(ids) > 0 then
      words := (public.learning_admin('set_term_status', jsonb_build_object('ids', to_jsonb(ids), 'status', 'published')) ->> 'changed')::int;
    end if;
    -- DesignCraft challenges and templates that belong to the page.
    select coalesce(array_agg(x.id), '{}') into ids from lessons.practicals x where x.unit_id || '/' || x.spec_ref = any (qbank.texts(p -> 'ids')) and x.status <> 'published';
    if cardinality(ids) > 0 then
      n := (public.design_admin('status', jsonb_build_object('ids', to_jsonb(ids), 'status', 'published')) ->> 'changed')::int;
    end if;
    return jsonb_build_object('questions', more, 'terms', words, 'activities', n);

  when 'set_page_status' then
    for w in update lessons.topic_pages x set status = st, version = version + 1, updated_at = now()
              where x.unit_id || '/' || x.spec_ref = any (qbank.texts(p -> 'ids')) and x.status <> st returning * loop
      perform qbank.log('page', w.unit_id || '/' || w.spec_ref, w.version, case when st = 'published' then 'published' else 'unpublished' end, qbank.page_json(w));
      n := n + 1;
    end loop;
    return jsonb_build_object('changed', n) || case when st = 'published' then public.learning_admin('publish_parts', jsonb_build_object('ids', p -> 'ids')) else '{}' end;
  else perform qbank.fail('Unknown action.');
  end case;
  return null;
end $$;
revoke all on function public.learning_admin(text, jsonb) from public, anon;
grant execute on function public.learning_admin(text, jsonb) to authenticated;

revoke all on all functions in schema qbank from public, anon, authenticated;
revoke all on all functions in schema lessons from public, anon, authenticated;

-- ------------------------------------------------------ practical activities

alter table qbank.revisions drop constraint if exists revisions_entity_check;
alter table qbank.revisions add constraint revisions_entity_check
  check (entity in ('question', 'scenario', 'paper', 'flashcard', 'term', 'diagram', 'page', 'practical'));

-- Challenges and templates for DesignCraft. Lessons, teachers' links and
-- DesignCraft open the same row.
create table if not exists lessons.practicals (
  id text primary key check (id ~ '^[a-z0-9][a-z0-9-]{2,59}$'),
  kind text not null check (kind in ('challenge', 'template')),
  tool text not null check (tool in ('mindmap', 'flowchart', 'visualisation', 'wireframe')),
  map_type text check (map_type in ('library', 'tunnel', 'presentation')),
  title text not null check (char_length(btrim(title)) between 1 and 120),
  brief text not null check (char_length(btrim(brief)) between 1 and 2000),
  tasks text[] not null default '{}' check (cardinality(tasks) <= 12),
  needs jsonb not null default '[]' check (jsonb_typeof(needs) = 'array' and jsonb_array_length(needs) <= 12),
  -- The design it begins with. null: a blank canvas.
  start jsonb check (start is null or (jsonb_typeof(start -> 'nodes') = 'array' and jsonb_typeof(start -> 'edges') = 'array' and octet_length(start::text) <= 60000)),
  unit_id text not null,
  spec_ref text not null,
  section text not null default '',
  level int not null default 1 check (level between 1 and 3),
  minutes int not null default 10 check (minutes between 1 and 120),
  position int not null default 0,
  status text not null default 'draft' check (status in ('draft', 'published')),
  version int not null default 1,
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users (id) on delete set null,
  foreign key (unit_id, spec_ref) references qbank.spec_refs (unit_id, code) on update cascade
);
create index if not exists practicals_spec on lessons.practicals (unit_id, spec_ref);
alter table lessons.practicals enable row level security;
revoke all on lessons.practicals from public, anon, authenticated;

create or replace function lessons.practical_json(x lessons.practicals) returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object('id', x.id, 'kind', x.kind, 'tool', x.tool, 'map_type', x.map_type, 'title', x.title, 'brief', x.brief, 'tasks', x.tasks, 'needs', x.needs, 'start', x.start,
    'lesson', jsonb_build_object('unit', x.unit_id, 'spec', x.spec_ref, 'section', x.section), 'level', x.level, 'minutes', x.minutes, 'status', x.status, 'version', x.version);
$$;

-- Everyone may use published ones; teachers also see drafts.
create or replace function public.design_activities() returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(lessons.practical_json(x) order by x.position, x.id), '[]') from lessons.practicals x
   where x.status = 'published' or (auth.uid() is not null and public.is_teacher());
$$;
revoke all on function public.design_activities() from public;
grant execute on function public.design_activities() to anon, authenticated;

create or replace function public.design_admin(action text, payload jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare p jsonb := coalesce(payload, '{}'); d jsonb := p -> 'activity'; x lessons.practicals; n int := 0;
begin
  if not public.is_content_admin() then perform qbank.fail('Administrator access is required.'); end if;
  case action
  when 'save' then
    select * into x from lessons.practicals y where y.id = d ->> 'id' for update;
    if (p ->> 'expected')::int is distinct from x.version then
      perform qbank.fail(case when p ->> 'expected' is null then 'That ID is already used.' else 'Someone else changed this activity. Reload it before saving.' end);
    end if;
    begin
      insert into lessons.practicals as y (id, kind, tool, map_type, title, brief, tasks, needs, start, unit_id, spec_ref, section, level, minutes, position, updated_by)
      values (d ->> 'id', d ->> 'kind', d ->> 'tool', nullif(d ->> 'map_type', ''), btrim(d ->> 'title'), btrim(d ->> 'brief'), qbank.texts(d -> 'tasks'), coalesce(d -> 'needs', '[]'), nullif(d -> 'start', 'null'),
        d #>> '{lesson,unit}', d #>> '{lesson,spec}', coalesce(d #>> '{lesson,section}', ''), coalesce((d ->> 'level')::int, 1), coalesce((d ->> 'minutes')::int, 10), (select coalesce(max(position), 0) + 1 from lessons.practicals), auth.uid())
      on conflict (id) do update set kind = excluded.kind, tool = excluded.tool, map_type = excluded.map_type, title = excluded.title, brief = excluded.brief, tasks = excluded.tasks, needs = excluded.needs, start = excluded.start,
        unit_id = excluded.unit_id, spec_ref = excluded.spec_ref, section = excluded.section, level = excluded.level, minutes = excluded.minutes, version = y.version + 1, updated_by = auth.uid(), updated_at = now()
      returning * into x;
    exception when check_violation or not_null_violation or foreign_key_violation then
      perform qbank.fail('An activity needs a short ID, a title, a brief, a design tool and a specification point.');
    end;
    perform qbank.log('practical', x.id, x.version, case when x.version = 1 then 'created' else 'edited' end, lessons.practical_json(x));
    return lessons.practical_json(x);
  when 'status' then
    if coalesce(p ->> 'status', '') not in ('draft', 'published') then perform qbank.fail('Unknown status.'); end if;
    for x in update lessons.practicals y set status = p ->> 'status', version = version + 1, updated_by = auth.uid(), updated_at = now()
              where y.id = any (qbank.texts(p -> 'ids')) and y.status <> p ->> 'status' returning * loop
      perform qbank.log('practical', x.id, x.version, case when x.status = 'published' then 'published' else 'unpublished' end, lessons.practical_json(x));
      n := n + 1;
    end loop;
    return jsonb_build_object('changed', n);
  else perform qbank.fail('Unknown action.');
  end case;
  return null;
end $$;
revoke all on function public.design_admin(text, jsonb) from public, anon;
grant execute on function public.design_admin(text, jsonb) to authenticated;
revoke all on function lessons.practical_json(lessons.practicals) from public, anon, authenticated;

-- History can only bring back what it holds. Content added by a migration has
-- no entry, so this adds one for the version each row is at now.
create or replace function qbank.log_missing() returns void
language sql set search_path = '' as $$
  select qbank.log(x.entity, x.id, x.version, 'added', x.snapshot) from (
    select 'page' entity, g.unit_id || '/' || g.spec_ref id, g.version, qbank.page_json(g) snapshot from lessons.topic_pages g union all
    select 'term', t.id, t.version, qbank.term_json(t) || jsonb_build_object('title', t.term) from qbank.terms t union all
    select 'practical', p.id, p.version, lessons.practical_json(p) from lessons.practicals p) x
   where not exists (select 1 from qbank.revisions r where r.entity = x.entity and r.entity_id = x.id and r.version = x.version);
$$;
revoke all on function qbank.log_missing() from public, anon, authenticated;
select qbank.log_missing();
