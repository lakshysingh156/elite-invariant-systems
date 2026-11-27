ALTER TABLE public.incidents
  ADD COLUMN IF NOT EXISTS last_version_id uuid REFERENCES public.api_versions(id) ON DELETE SET NULL;

ALTER TABLE public.dependencies
  ADD COLUMN IF NOT EXISTS repository text,
  ADD COLUMN IF NOT EXISTS notes text;

CREATE OR REPLACE FUNCTION public.set_incident_contract_version()
RETURNS trigger
LANGUAGE plpgsql
SET search_path TO 'public'
AS $function$
BEGIN
  IF TG_OP = 'INSERT' OR TG_OP = 'UPDATE' THEN
    SELECT current_version_id INTO NEW.last_version_id
      FROM public.apis
     WHERE id = NEW.api_id;
  END IF;
  RETURN NEW;
END;
$function$;

DROP TRIGGER IF EXISTS incidents_contract_version ON public.incidents;
CREATE TRIGGER incidents_contract_version
BEFORE INSERT OR UPDATE OF summary ON public.incidents
FOR EACH ROW EXECUTE FUNCTION public.set_incident_contract_version();

CREATE INDEX IF NOT EXISTS incidents_last_version_idx
  ON public.incidents(last_version_id);
