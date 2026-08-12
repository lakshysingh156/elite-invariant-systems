-- Lock down SECURITY DEFINER functions callable by signed-in users.

-- 1) Trigger-only function: no client should ever call it.
REVOKE ALL ON FUNCTION public.handle_new_user() FROM anon, authenticated, PUBLIC;

-- 2) Processing lock helpers: enforce org membership inside the function
--    and revoke from anon.
CREATE OR REPLACE FUNCTION public.claim_api_processing(_api_id uuid)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  claimed boolean;
  _org_id uuid;
BEGIN
  SELECT org_id INTO _org_id FROM public.apis WHERE id = _api_id;
  IF _org_id IS NULL THEN
    RETURN false;
  END IF;

  -- service_role (no auth.uid()) is allowed; signed-in users must be members.
  IF auth.uid() IS NOT NULL AND NOT public.is_org_member(_org_id, auth.uid()) THEN
    RAISE EXCEPTION 'not authorized';
  END IF;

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
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  _org_id uuid;
BEGIN
  SELECT org_id INTO _org_id FROM public.apis WHERE id = _api_id;
  IF _org_id IS NULL THEN
    RETURN;
  END IF;

  IF auth.uid() IS NOT NULL AND NOT public.is_org_member(_org_id, auth.uid()) THEN
    RAISE EXCEPTION 'not authorized';
  END IF;

  UPDATE public.apis
     SET is_processing = false,
         processing_started_at = NULL
   WHERE id = _api_id;
END;
$function$;

REVOKE ALL ON FUNCTION public.claim_api_processing(uuid) FROM anon, PUBLIC;
REVOKE ALL ON FUNCTION public.release_api_processing(uuid) FROM anon, PUBLIC;
GRANT EXECUTE ON FUNCTION public.claim_api_processing(uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.release_api_processing(uuid) TO authenticated, service_role;

-- 3) Membership helpers are only meaningful inside RLS policies; keep them
--    available to authenticated (policies need EXECUTE) but drop anon/public.
REVOKE ALL ON FUNCTION public.is_org_member(uuid, uuid) FROM anon, PUBLIC;
REVOKE ALL ON FUNCTION public.is_org_admin(uuid, uuid) FROM anon, PUBLIC;
GRANT EXECUTE ON FUNCTION public.is_org_member(uuid, uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.is_org_admin(uuid, uuid) TO authenticated, service_role;