-- More kinds of assessment for the paper builder: an end-of-unit assessment, a
-- revision booklet and a custom assessment. Everything already saved keeps its
-- type. Run after 20270102090000_paper_export.sql. Safe to run twice.
alter table lessons.lessons drop constraint if exists lessons_assess_check;
alter table lessons.lessons add constraint lessons_assess_check
  check (assess is null or assess in ('do_now', 'knowledge_check', 'classwork', 'homework', 'quiz', 'test', 'unit_test', 'mock', 'plenary', 'revision', 'custom'));

do $$
declare src text := pg_get_functiondef('lessons.lessons_v3(text,jsonb)'::regprocedure);
  old text := '''quiz'', ''test'', ''mock'', ''plenary'')'; new text := '''quiz'', ''test'', ''unit_test'', ''mock'', ''plenary'', ''revision'', ''custom'')';
begin
  if position(new in src) > 0 then return; end if;
  if position(old in src) = 0 then raise exception 'lessons.lessons_v3 is not the expected version'; end if;
  execute replace(src, old, new);
end $$;

do $$
declare src text := pg_get_functiondef('lessons.live_v3(text,jsonb)'::regprocedure);
  old text := '''quiz'', ''test'', ''mock'')'; new text := '''quiz'', ''test'', ''unit_test'', ''mock'', ''revision'', ''custom'')';
begin
  if position(new in src) > 0 then return; end if;
  if position(old in src) = 0 then raise exception 'lessons.live_v3 is not the expected version'; end if;
  execute replace(src, old, new);
end $$;
