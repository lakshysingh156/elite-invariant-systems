-- Move the monitor webhook secret out of plaintext SQL and into Supabase Vault.

-- Service-role-only helper used once to seed/rotate the vault secret without
-- ever writing the plaintext value into a migration file.
create or replace function public.set_vault_secret(p_name text, p_value text)
returns void
language plpgsql
security definer
set search_path = public, vault
as $fn$
declare
  v_id uuid;
begin
  select id into v_id from vault.secrets where name = p_name;
  if v_id is null then
    perform vault.create_secret(p_value, p_name, 'Invariant managed secret');
  else
    perform vault.update_secret(v_id, p_value, p_name, 'Invariant managed secret');
  end if;
end;
$fn$;

revoke all on function public.set_vault_secret(text, text) from public, anon, authenticated;
grant execute on function public.set_vault_secret(text, text) to service_role;

-- Recreate the scheduled monitor so the auth header is read from Vault at run time.
select cron.unschedule('monitor-apis-every-5m')
where exists (select 1 from cron.job where jobname = 'monitor-apis-every-5m');

select cron.schedule(
  'monitor-apis-every-5m',
  '*/5 * * * *',
  $$
  select net.http_post(
    url:='https://project--9ae59306-b9cb-4dc7-93cd-6909ef876ca8-dev.lovable.app/api/public/hooks/monitor-apis',
    headers:=jsonb_build_object(
      'Content-Type','application/json',
      'x-monitor-secret',(select decrypted_secret from vault.decrypted_secrets where name = 'monitor_webhook_secret')
    ),
    body:='{}'::jsonb
  ) as request_id;
  $$
);