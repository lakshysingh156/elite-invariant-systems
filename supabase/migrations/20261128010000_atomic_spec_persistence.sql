ALTER TABLE public.api_versions
  ADD COLUMN IF NOT EXISTS spec_fingerprint text;

CREATE INDEX IF NOT EXISTS api_versions_fingerprint_idx
  ON public.api_versions(api_id, spec_fingerprint)
  WHERE spec_fingerprint IS NOT NULL;

ALTER TABLE public.apis
  ADD COLUMN IF NOT EXISTS processing_token uuid,
  ADD COLUMN IF NOT EXISTS next_check_at timestamptz;

CREATE OR REPLACE FUNCTION public.claim_api_processing(_api_id uuid, _token uuid)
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
         processing_started_at = now(),
         processing_token = _token
   WHERE id = _api_id
     AND (
       is_processing = false
       OR processing_started_at IS NULL
       OR processing_started_at < now() - interval '15 minutes'
     )
  RETURNING true INTO claimed;

  RETURN coalesce(claimed, false);
END;
$function$;

CREATE OR REPLACE FUNCTION public.release_api_processing(_api_id uuid, _token uuid)
RETURNS void
LANGUAGE sql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
  UPDATE public.apis
     SET is_processing = false,
         processing_started_at = NULL,
         processing_token = NULL
   WHERE id = _api_id
     AND processing_token = _token;
$function$;

REVOKE ALL ON FUNCTION public.claim_api_processing(uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.release_api_processing(uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.claim_api_processing(uuid, uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.release_api_processing(uuid, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.claim_api_processing(uuid, uuid) TO service_role;
GRANT EXECUTE ON FUNCTION public.release_api_processing(uuid, uuid) TO service_role;

CREATE OR REPLACE FUNCTION public.apply_spec_snapshot(
  _api_id uuid,
  _spec jsonb,
  _fingerprint text,
  _version text,
  _source text,
  _endpoints jsonb,
  _changes jsonb
)
RETURNS TABLE (
  version_id uuid,
  version_label text,
  endpoint_count integer,
  summary jsonb,
  status public.api_status,
  genome integer,
  incident_id uuid,
  unchanged boolean
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_api public.apis%ROWTYPE;
  v_current public.api_versions%ROWTYPE;
  v_previous_version_id uuid;
  v_version_id uuid;
  v_summary jsonb;
  v_breaking integer;
  v_risky integer;
  v_safe integer;
  v_total integer;
  v_status public.api_status;
  v_genome integer;
  v_affected_endpoints integer;
  v_affected_services integer;
  v_incident_id uuid;
BEGIN
  PERFORM pg_advisory_xact_lock(hashtextextended('apply-spec-snapshot:' || _api_id::text, 0));

  SELECT * INTO v_api FROM public.apis WHERE id = _api_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'API not found' USING ERRCODE = 'P0002';
  END IF;

  IF auth.uid() IS NOT NULL AND NOT private.is_org_member(v_api.org_id, auth.uid()) THEN
    RAISE EXCEPTION 'Not authorized for this workspace' USING ERRCODE = '42501';
  END IF;

  SELECT * INTO v_current
    FROM public.api_versions
   WHERE id = v_api.current_version_id
   FOR UPDATE;

  IF FOUND AND (_fingerprint = v_current.spec_fingerprint OR v_current.spec = _spec) THEN
    UPDATE public.api_versions
       SET spec_fingerprint = _fingerprint,
           is_current = true
     WHERE id = v_current.id;

    UPDATE public.apis
       SET last_checked = now(),
           last_check_error = NULL,
           next_check_at = NULL
     WHERE id = _api_id;

    RETURN QUERY SELECT
      v_current.id,
      v_current.version,
      v_current.endpoint_count,
      jsonb_build_object('breaking', 0, 'risky', 0, 'safe', 0, 'total', 0),
      v_api.status,
      v_api.genome,
      NULL::uuid,
      true;
    RETURN;
  END IF;

  v_previous_version_id := v_current.id;
  v_breaking := coalesce((SELECT count(*) FROM jsonb_array_elements(_changes) c WHERE c->>'severity' = 'breaking'), 0);
  v_risky := coalesce((SELECT count(*) FROM jsonb_array_elements(_changes) c WHERE c->>'severity' = 'risky'), 0);
  v_safe := coalesce((SELECT count(*) FROM jsonb_array_elements(_changes) c WHERE c->>'severity' = 'safe'), 0);
  v_total := jsonb_array_length(_changes);
  v_summary := jsonb_build_object(
    'breaking', v_breaking,
    'risky', v_risky,
    'safe', v_safe,
    'total', v_total
  );
  v_status := CASE WHEN v_breaking > 0 THEN 'breaking'::public.api_status
                   WHEN v_risky > 0 THEN 'drifting'::public.api_status
                   ELSE 'stable'::public.api_status END;
  v_genome := greatest(0, 100 - v_breaking * 15 - v_risky * 5);

  UPDATE public.api_versions
     SET is_current = false
   WHERE api_id = _api_id
     AND is_current = true;

  INSERT INTO public.api_versions (
    api_id, version, spec, spec_fingerprint, source, endpoint_count,
    change_count, breaking_count, is_current
  )
  VALUES (
    _api_id, _version, _spec, _fingerprint, _source, jsonb_array_length(_endpoints),
    v_total, v_breaking, true
  )
  RETURNING id INTO v_version_id;

  INSERT INTO public.endpoints (version_id, api_id, method, path, operation_id, spec)
  SELECT v_version_id, _api_id, item->>'method', item->>'path',
         nullif(item->>'operation_id', ''), item->'op'
    FROM jsonb_array_elements(_endpoints) item;

  INSERT INTO public.contract_changes (
    api_id, from_version_id, to_version_id, severity, kind, endpoint_path,
    method, target, summary, before_snippet, after_snippet
  )
  SELECT _api_id, v_previous_version_id, v_version_id,
         (item->>'severity')::public.change_severity,
         (item->>'kind')::public.change_kind,
         nullif(item->>'endpoint_path', ''),
         nullif(item->>'method', ''),
         item->>'target', item->>'summary',
         nullif(item->>'before_snippet', ''), nullif(item->>'after_snippet', '')
    FROM jsonb_array_elements(_changes) item;

  UPDATE public.apis
     SET current_version_id = v_version_id,
         status = v_status,
         genome = v_genome,
         last_checked = now(),
         last_check_error = NULL,
         next_check_at = NULL
   WHERE id = _api_id;

  IF v_breaking > 0 THEN
    v_affected_endpoints := (
      SELECT count(DISTINCT coalesce(c->>'endpoint_path', '(api)'))
        FROM jsonb_array_elements(_changes) c
       WHERE c->>'severity' = 'breaking'
    );
    v_affected_services := (
      SELECT count(DISTINCT d.source_service)
        FROM public.dependencies d
       WHERE d.target_api_id = _api_id
         AND d.org_id = v_api.org_id
         AND (
           d.endpoint_path IS NULL
           OR EXISTS (
             SELECT 1 FROM jsonb_array_elements(_changes) c
              WHERE c->>'severity' = 'breaking'
                AND (
                  c->>'endpoint_path' IS NULL
                  OR (
                    c->>'endpoint_path' = d.endpoint_path
                    AND (
                      d.method IS NULL
                      OR c->>'method' IS NULL
                      OR upper(d.method) = upper(c->>'method')
                    )
                  )
                )
           )
         )
    );

    SELECT i.id INTO v_incident_id
      FROM public.incidents i
     WHERE i.api_id = _api_id
       AND i.status <> 'resolved'
     ORDER BY i.opened_at DESC
     LIMIT 1
     FOR UPDATE;

    IF FOUND THEN
      UPDATE public.incidents
         SET summary = 'Version ' || _version || ' introduced ' || v_breaking ||
                       ' breaking change' || CASE WHEN v_breaking = 1 THEN '' ELSE 's' END ||
                       ' (' || v_risky || ' risky, ' || v_safe || ' safe) across ' ||
                       v_affected_endpoints || ' endpoint' ||
                       CASE WHEN v_affected_endpoints = 1 THEN '' ELSE 's' END || '.',
             affected_endpoints = v_affected_endpoints,
             affected_services = v_affected_services,
             updated_at = now()
       WHERE id = v_incident_id;
    ELSE
      INSERT INTO public.incidents (
        org_id, api_id, code, title, severity, status, summary,
        affected_services, affected_endpoints
      )
      VALUES (
        v_api.org_id,
        _api_id,
        'INC-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8)),
        'Breaking change detected: ' || v_api.name,
        'critical',
        'detected',
        'Version ' || _version || ' introduced ' || v_breaking ||
          ' breaking change' || CASE WHEN v_breaking = 1 THEN '' ELSE 's' END ||
          ' (' || v_risky || ' risky, ' || v_safe || ' safe) across ' ||
          v_affected_endpoints || ' endpoint' ||
          CASE WHEN v_affected_endpoints = 1 THEN '' ELSE 's' END || '.',
        v_affected_services,
        v_affected_endpoints
      )
      RETURNING id INTO v_incident_id;
    END IF;

    INSERT INTO public.incident_events (incident_id, kind, label, detail)
    VALUES (
      v_incident_id,
      'breaking',
      'Breaking contract update',
      v_breaking || ' breaking changes across ' || v_affected_endpoints ||
        ' endpoints; ' || v_affected_services || ' consumer services mapped'
    );
  END IF;

  RETURN QUERY SELECT
    v_version_id,
    _version,
    jsonb_array_length(_endpoints),
    v_summary,
    v_status,
    v_genome,
    v_incident_id,
    false;
END;
$function$;

REVOKE ALL ON FUNCTION public.apply_spec_snapshot(uuid, jsonb, text, text, text, jsonb, jsonb)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.apply_spec_snapshot(uuid, jsonb, text, text, text, jsonb, jsonb)
  TO service_role;

REVOKE INSERT, UPDATE, DELETE ON public.apis FROM authenticated;
REVOKE INSERT, UPDATE, DELETE ON public.api_versions FROM authenticated;
REVOKE INSERT, UPDATE, DELETE ON public.endpoints FROM authenticated;
REVOKE INSERT, UPDATE, DELETE ON public.contract_changes FROM authenticated;
REVOKE INSERT, UPDATE, DELETE ON public.dependencies FROM authenticated;
REVOKE INSERT, UPDATE, DELETE ON public.incidents FROM authenticated;
REVOKE INSERT, UPDATE, DELETE ON public.incident_events FROM authenticated;

CREATE OR REPLACE FUNCTION public.invoke_scheduled_monitor()
RETURNS bigint
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'vault'
AS $function$
DECLARE
  v_url text;
  v_secret text;
BEGIN
  SELECT decrypted_secret INTO v_url
    FROM vault.decrypted_secrets
   WHERE name = 'monitor_webhook_url';
  SELECT decrypted_secret INTO v_secret
    FROM vault.decrypted_secrets
   WHERE name = 'monitor_webhook_secret';

  IF v_url IS NULL OR v_secret IS NULL THEN
    RAISE EXCEPTION 'Monitor is not configured: set monitor_webhook_url and monitor_webhook_secret in Vault';
  END IF;
  IF v_url NOT LIKE 'https://%' THEN
    RAISE EXCEPTION 'Monitor URL must use HTTPS';
  END IF;

  RETURN net.http_post(
    url := v_url,
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-monitor-secret', v_secret
    ),
    body := '{}'::jsonb
  );
END;
$function$;

REVOKE ALL ON FUNCTION public.invoke_scheduled_monitor() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.invoke_scheduled_monitor() TO service_role;

SELECT cron.unschedule('monitor-apis-every-5m')
 WHERE EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'monitor-apis-every-5m');

SELECT cron.schedule(
  'monitor-apis-every-5m',
  '*/5 * * * *',
  'SELECT public.invoke_scheduled_monitor();'
);
