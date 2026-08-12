ALTER TABLE public.apis
  ADD COLUMN IF NOT EXISTS last_check_error text,
  ADD COLUMN IF NOT EXISTS is_processing boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS processing_started_at timestamptz;

CREATE OR REPLACE FUNCTION public.claim_api_processing(_api_id uuid)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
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
$$;

CREATE OR REPLACE FUNCTION public.release_api_processing(_api_id uuid)
RETURNS void
LANGUAGE sql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
  UPDATE public.apis
     SET is_processing = false,
         processing_started_at = NULL
   WHERE id = _api_id;
$$;

GRANT EXECUTE ON FUNCTION public.claim_api_processing(uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.release_api_processing(uuid) TO authenticated, service_role;