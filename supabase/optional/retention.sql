-- OPTIONAL, and it deletes old records, so it is not a migration. Run it in
-- the SQL editor only after deciding that these periods are right, and then
-- describe them in the privacy notice.

-- Guest hosts sign in without an account, and each one leaves an empty user
-- record. This removes those over 30 days old that own nothing. A guest who
-- sat a teacher-set exam is kept, because deleting them deletes their marks.
create or replace function guard.purge_guests() returns integer
language plpgsql security definer set search_path = '' as $$
declare
  n integer;
begin
  delete from auth.users u
   where u.is_anonymous and u.created_at < now() - interval '30 days'
     and not exists (select 1 from whiteboard.sessions s where s.teacher_id = u.id)
     and not exists (select 1 from examprep.attempts a where a.user_id = u.id);
  get diagnostics n = row_count;
  return n;
end $$;
revoke execute on function guard.purge_guests() from public, anon, authenticated;
select cron.schedule('guest-retention', '10 4 * * *', 'select guard.purge_guests()');

-- These two functions already exist but have never been scheduled. Read what
-- they delete before turning them on.
-- select cron.schedule('examprep-retention', '20 4 * * *', 'select examprep.purge()');
-- select cron.schedule('question-bank-retention', '30 4 * * *', 'select qbank.purge()');
