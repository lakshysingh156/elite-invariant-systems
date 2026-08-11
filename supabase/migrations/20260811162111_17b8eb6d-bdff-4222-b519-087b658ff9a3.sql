-- The vault secret has been seeded; drop the one-time seeding helper so no
-- SECURITY DEFINER function that can write vault secrets remains in the API schema.
drop function if exists public.set_vault_secret(text, text);