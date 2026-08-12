CREATE SCHEMA IF NOT EXISTS private;
REVOKE ALL ON SCHEMA private FROM PUBLIC, anon;
GRANT USAGE ON SCHEMA private TO authenticated, service_role;

-- Move the RLS helper functions out of the API-exposed public schema.
-- Existing policies reference them by OID, so they keep working.
ALTER FUNCTION public.is_org_member(uuid, uuid) SET SCHEMA private;
ALTER FUNCTION public.is_org_admin(uuid, uuid) SET SCHEMA private;

ALTER FUNCTION private.is_org_member(uuid, uuid) SET search_path TO 'public';
ALTER FUNCTION private.is_org_admin(uuid, uuid) SET search_path TO 'public';

REVOKE ALL ON FUNCTION private.is_org_member(uuid, uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION private.is_org_admin(uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION private.is_org_member(uuid, uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION private.is_org_admin(uuid, uuid) TO authenticated, service_role;

-- Lock helpers are only used by trusted server-side code now.
CREATE OR REPLACE FUNCTION public.claim_api_processing(_api_id uuid)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  claimed boolean;
BEGIN
  UPDATE public.apis
     SET is_processing = true,
         processing_started_at = now()
   WHERE id = _api_id
     AND (
       is_processing = false
       OR processing_started_at IS NULL
       OR processing_started_at < now() - interval '2 minutes'
     )
  RETURNING true INTO claimed;

  RETURN coalesce(claimed, false);
END;
$function$;

CREATE OR REPLACE FUNCTION public.release_api_processing(_api_id uuid)
 RETURNS void
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  UPDATE public.apis
     SET is_processing = false,
         processing_started_at = NULL
   WHERE id = _api_id;
$function$;

REVOKE ALL ON FUNCTION public.claim_api_processing(uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.release_api_processing(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.claim_api_processing(uuid) TO service_role;
GRANT EXECUTE ON FUNCTION public.release_api_processing(uuid) TO service_role;