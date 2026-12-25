-- CraftMark scheduler: every minute, if a handed-in answer is waiting or an
-- example answer still needs its meaning vectors, the database asks the
-- craftmark Edge Function to do the work.
--
-- The key it sends is made here, inside the database, and kept in Supabase
-- Vault. Only its sha256 sits in craftmark.settings, where the function checks
-- it. Nothing secret is in this file or in the repository.
--
-- If the Supabase project changes, change its address below as well
-- (it is also in netlify.toml).

do $$
declare k text;
begin
  if not exists (select 1 from vault.secrets where name = 'craftmark_sweep_key') then
    k := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
    perform vault.create_secret(k, 'craftmark_sweep_key', 'Key the scheduler sends to the craftmark Edge Function');
  else
    select decrypted_secret into k from vault.decrypted_secrets where name = 'craftmark_sweep_key';
  end if;
  update craftmark.settings set sweep_key_hash = encode(sha256(convert_to(k, 'UTF8')), 'hex') where id;
end $$;

-- Sends one request to the function; used by the schedule and by hand.
create or replace function craftmark.call(body jsonb) returns bigint
language sql security definer set search_path = '' as $$
  select net.http_post(
    url := 'https://tcvpvmbsnlkhbaxwwcbd.supabase.co/functions/v1/craftmark',
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-craftmark-key',
                 (select decrypted_secret from vault.decrypted_secrets where name = 'craftmark_sweep_key')),
    body := body,
    timeout_milliseconds := 120000);
$$;
revoke all on function craftmark.call(jsonb) from public, anon, authenticated;

select cron.unschedule('craftmark-sweep') where exists (select 1 from cron.job where jobname = 'craftmark-sweep');
select cron.schedule('craftmark-sweep', '* * * * *', $job$
  select craftmark.call('{"action":"sweep"}'::jsonb)
   where (select enabled from craftmark.settings)
     and (exists (select 1 from craftmark.pending) or exists (select 1 from craftmark.examples where not embedded));
$job$);
