ALTER TABLE public.apis
  ADD COLUMN IF NOT EXISTS runtime_token_hash text,
  ADD COLUMN IF NOT EXISTS runtime_token_last4 text,
  ADD COLUMN IF NOT EXISTS runtime_token_created_at timestamptz,
  ADD COLUMN IF NOT EXISTS runtime_ingest_enabled boolean NOT NULL DEFAULT true;

CREATE UNIQUE INDEX IF NOT EXISTS apis_runtime_token_hash_idx
  ON public.apis(runtime_token_hash)
  WHERE runtime_token_hash IS NOT NULL;

CREATE TABLE public.runtime_ingest_events (
  api_id uuid NOT NULL REFERENCES public.apis(id) ON DELETE CASCADE,
  event_id uuid NOT NULL,
  received_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (api_id, event_id)
);

CREATE INDEX runtime_ingest_events_received_idx
  ON public.runtime_ingest_events(received_at);

CREATE TABLE public.runtime_metrics (
  api_id uuid NOT NULL REFERENCES public.apis(id) ON DELETE CASCADE,
  bucket_start timestamptz NOT NULL,
  method text NOT NULL,
  endpoint_path text NOT NULL,
  request_count bigint NOT NULL DEFAULT 0,
  error_count bigint NOT NULL DEFAULT 0,
  client_error_count bigint NOT NULL DEFAULT 0,
  total_latency_ms bigint NOT NULL DEFAULT 0,
  max_latency_ms integer NOT NULL DEFAULT 0,
  latency_le_50 bigint NOT NULL DEFAULT 0,
  latency_le_100 bigint NOT NULL DEFAULT 0,
  latency_le_250 bigint NOT NULL DEFAULT 0,
  latency_le_500 bigint NOT NULL DEFAULT 0,
  latency_le_1000 bigint NOT NULL DEFAULT 0,
  latency_le_2500 bigint NOT NULL DEFAULT 0,
  latency_le_5000 bigint NOT NULL DEFAULT 0,
  latency_le_10000 bigint NOT NULL DEFAULT 0,
  latency_le_30000 bigint NOT NULL DEFAULT 0,
  latency_le_60000 bigint NOT NULL DEFAULT 0,
  latency_le_300000 bigint NOT NULL DEFAULT 0,
  PRIMARY KEY (api_id, bucket_start, method, endpoint_path)
);

CREATE INDEX runtime_metrics_api_time_idx
  ON public.runtime_metrics(api_id, bucket_start DESC);

REVOKE ALL ON public.runtime_ingest_events FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.runtime_ingest_events TO service_role;

REVOKE ALL ON public.runtime_metrics FROM PUBLIC, anon;
GRANT SELECT ON public.runtime_metrics TO authenticated;
GRANT ALL ON public.runtime_metrics TO service_role;

ALTER TABLE public.runtime_ingest_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.runtime_metrics ENABLE ROW LEVEL SECURITY;

CREATE POLICY "members read runtime metrics" ON public.runtime_metrics
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.apis a
       WHERE a.id = api_id
         AND private.is_org_member(a.org_id, auth.uid())
    )
  );

CREATE OR REPLACE FUNCTION public.ingest_runtime_metrics(_token_hash text, _samples jsonb)
RETURNS TABLE (api_id uuid, buckets_written integer, samples_written integer)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
#variable_conflict use_column
DECLARE
  v_api_id uuid;
  v_rows integer;
  v_samples integer;
  v_batch_count integer;
BEGIN
  IF _samples IS NULL OR jsonb_typeof(_samples) <> 'array'
     OR jsonb_array_length(_samples) < 1 OR jsonb_array_length(_samples) > 100 THEN
    RAISE EXCEPTION 'A batch must contain between 1 and 100 samples' USING ERRCODE = '22023';
  END IF;

  SELECT a.id INTO v_api_id
    FROM public.apis a
   WHERE a.runtime_token_hash = _token_hash
     AND a.runtime_ingest_enabled = true
   FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Invalid runtime token' USING ERRCODE = '28000';
  END IF;

  PERFORM pg_advisory_xact_lock(hashtextextended('runtime-ingest:' || v_api_id::text, 0));

  SELECT count(*)::integer INTO v_batch_count
    FROM jsonb_array_elements(_samples) sample
   WHERE (sample->>'timestamp')::timestamptz BETWEEN now() - interval '24 hours'
                                                AND now() + interval '5 minutes'
     AND upper(sample->>'method') IN ('GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'HEAD', 'OPTIONS')
     AND left(sample->>'path', 1) = '/'
     AND length(sample->>'path') <= 500
     AND (sample->>'statusCode')::integer BETWEEN 100 AND 599
     AND (sample->>'latencyMs')::integer BETWEEN 0 AND 300000;

  IF (
    SELECT coalesce(sum(request_count), 0)
      FROM public.runtime_metrics
     WHERE api_id = v_api_id
       AND bucket_start >= date_trunc('minute', now())
  ) + v_batch_count > 60000 THEN
    RAISE EXCEPTION 'Runtime ingestion rate limit exceeded' USING ERRCODE = '54000';
  END IF;

  WITH new_events AS (
    INSERT INTO public.runtime_ingest_events (api_id, event_id)
    SELECT DISTINCT ON ((sample->>'eventId')::uuid)
      v_api_id, (sample->>'eventId')::uuid
      FROM jsonb_array_elements(_samples) sample
    ON CONFLICT DO NOTHING
    RETURNING event_id
  ), prepared AS (
    SELECT DISTINCT ON (event.event_id)
      v_api_id AS api_id,
      date_trunc('minute', (sample->>'timestamp')::timestamptz) AS bucket_start,
      upper(sample->>'method') AS method,
      sample->>'path' AS endpoint_path,
      (sample->>'statusCode')::integer AS status_code,
      (sample->>'latencyMs')::integer AS latency_ms
      FROM new_events event
      JOIN jsonb_array_elements(_samples) sample
        ON (sample->>'eventId')::uuid = event.event_id
     WHERE (sample->>'timestamp')::timestamptz BETWEEN now() - interval '24 hours'
                                                  AND now() + interval '5 minutes'
       AND upper(sample->>'method') IN ('GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'HEAD', 'OPTIONS')
       AND left(sample->>'path', 1) = '/'
       AND length(sample->>'path') <= 500
       AND (sample->>'statusCode')::integer BETWEEN 100 AND 599
       AND (sample->>'latencyMs')::integer BETWEEN 0 AND 300000
  ), grouped AS (
    SELECT
      api_id,
      bucket_start,
      method,
      endpoint_path,
      count(*)::bigint AS request_count,
      count(*) FILTER (WHERE status_code >= 500)::bigint AS error_count,
      count(*) FILTER (WHERE status_code BETWEEN 400 AND 499)::bigint AS client_error_count,
      sum(latency_ms)::bigint AS total_latency_ms,
      max(latency_ms)::integer AS max_latency_ms,
      count(*) FILTER (WHERE latency_ms <= 50)::bigint AS latency_le_50,
      count(*) FILTER (WHERE latency_ms <= 100)::bigint AS latency_le_100,
      count(*) FILTER (WHERE latency_ms <= 250)::bigint AS latency_le_250,
      count(*) FILTER (WHERE latency_ms <= 500)::bigint AS latency_le_500,
      count(*) FILTER (WHERE latency_ms <= 1000)::bigint AS latency_le_1000,
      count(*) FILTER (WHERE latency_ms <= 2500)::bigint AS latency_le_2500,
      count(*) FILTER (WHERE latency_ms <= 5000)::bigint AS latency_le_5000,
      count(*) FILTER (WHERE latency_ms <= 10000)::bigint AS latency_le_10000,
      count(*) FILTER (WHERE latency_ms <= 30000)::bigint AS latency_le_30000,
      count(*) FILTER (WHERE latency_ms <= 60000)::bigint AS latency_le_60000,
      count(*) FILTER (WHERE latency_ms <= 300000)::bigint AS latency_le_300000
      FROM prepared
     GROUP BY api_id, bucket_start, method, endpoint_path
  ), written AS (
    INSERT INTO public.runtime_metrics (
    api_id, bucket_start, method, endpoint_path, request_count, error_count,
    client_error_count, total_latency_ms, max_latency_ms,
    latency_le_50, latency_le_100, latency_le_250, latency_le_500,
    latency_le_1000, latency_le_2500, latency_le_5000, latency_le_10000,
    latency_le_30000, latency_le_60000, latency_le_300000
  )
  SELECT
    api_id, bucket_start, method, endpoint_path, request_count, error_count,
    client_error_count, total_latency_ms, max_latency_ms,
    latency_le_50, latency_le_100, latency_le_250, latency_le_500,
    latency_le_1000, latency_le_2500, latency_le_5000, latency_le_10000,
    latency_le_30000, latency_le_60000, latency_le_300000
    FROM grouped
  ON CONFLICT (api_id, bucket_start, method, endpoint_path)
  DO UPDATE SET
    request_count = public.runtime_metrics.request_count + EXCLUDED.request_count,
    error_count = public.runtime_metrics.error_count + EXCLUDED.error_count,
    client_error_count = public.runtime_metrics.client_error_count + EXCLUDED.client_error_count,
    total_latency_ms = public.runtime_metrics.total_latency_ms + EXCLUDED.total_latency_ms,
    max_latency_ms = greatest(public.runtime_metrics.max_latency_ms, EXCLUDED.max_latency_ms),
    latency_le_50 = public.runtime_metrics.latency_le_50 + EXCLUDED.latency_le_50,
    latency_le_100 = public.runtime_metrics.latency_le_100 + EXCLUDED.latency_le_100,
    latency_le_250 = public.runtime_metrics.latency_le_250 + EXCLUDED.latency_le_250,
    latency_le_500 = public.runtime_metrics.latency_le_500 + EXCLUDED.latency_le_500,
    latency_le_1000 = public.runtime_metrics.latency_le_1000 + EXCLUDED.latency_le_1000,
    latency_le_2500 = public.runtime_metrics.latency_le_2500 + EXCLUDED.latency_le_2500,
    latency_le_5000 = public.runtime_metrics.latency_le_5000 + EXCLUDED.latency_le_5000,
    latency_le_10000 = public.runtime_metrics.latency_le_10000 + EXCLUDED.latency_le_10000,
    latency_le_30000 = public.runtime_metrics.latency_le_30000 + EXCLUDED.latency_le_30000,
    latency_le_60000 = public.runtime_metrics.latency_le_60000 + EXCLUDED.latency_le_60000,
    latency_le_300000 = public.runtime_metrics.latency_le_300000 + EXCLUDED.latency_le_300000
    RETURNING request_count
  )
  SELECT count(*)::integer, (SELECT count(*) FROM prepared)::integer
    INTO v_rows, v_samples
    FROM written;

  RETURN QUERY SELECT v_api_id, v_rows, v_samples;
END;
$function$;

REVOKE ALL ON FUNCTION public.ingest_runtime_metrics(text, jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.ingest_runtime_metrics(text, jsonb) TO service_role;

CREATE OR REPLACE FUNCTION public.cleanup_runtime_telemetry()
RETURNS void
LANGUAGE sql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
  DELETE FROM public.runtime_ingest_events WHERE received_at < now() - interval '7 days';
  DELETE FROM public.runtime_metrics WHERE bucket_start < now() - interval '90 days';
$function$;

REVOKE ALL ON FUNCTION public.cleanup_runtime_telemetry() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.cleanup_runtime_telemetry() TO service_role;

SELECT cron.unschedule('cleanup-runtime-telemetry-daily')
 WHERE EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'cleanup-runtime-telemetry-daily');

SELECT cron.schedule(
  'cleanup-runtime-telemetry-daily',
  '0 3 * * *',
  'SELECT public.cleanup_runtime_telemetry();'
);
