-- Move the monitor webhook secret out of plaintext SQL and into Supabase Vault.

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
