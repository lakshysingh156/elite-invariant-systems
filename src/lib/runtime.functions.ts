import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import {
  detectRuntimeDrift,
  summarizeRuntimeMetrics,
  type RuntimeMetricRow,
} from "@/lib/runtime-metrics";

type ServerSupabase = SupabaseClient<Database>;

async function currentOrgId(supabase: ServerSupabase, userId: string): Promise<string> {
  const { data, error } = await supabase
    .from("organization_members")
    .select("org_id")
    .eq("user_id", userId)
    .order("created_at", { ascending: true })
    .limit(1)
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) throw new Error("No workspace found for this user.");
  return data.org_id;
}

async function requireApi(
  supabase: ServerSupabase,
  userId: string,
  apiId: string,
): Promise<string> {
  const orgId = await currentOrgId(supabase, userId);
  const { data, error } = await supabase
    .from("apis")
    .select("id")
    .eq("id", apiId)
    .eq("org_id", orgId)
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) throw new Error("API not found in this workspace.");
  return orgId;
}

export const issueRuntimeToken = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((raw: unknown) => z.object({ apiId: z.string().uuid() }).parse(raw))
  .handler(async ({ context, data }) => {
    const orgId = await requireApi(context.supabase, context.userId, data.apiId);
    const [{ generateRuntimeToken, hashRuntimeToken, runtimeTokenLast4 }, { supabaseAdmin }] =
      await Promise.all([
        import("@/lib/runtime-token.server"),
        import("@/integrations/supabase/client.server"),
      ]);
    const token = generateRuntimeToken();
    const createdAt = new Date().toISOString();
    const { error } = await supabaseAdmin
      .from("apis")
      .update({
        runtime_token_hash: hashRuntimeToken(token),
        runtime_token_last4: runtimeTokenLast4(token),
        runtime_token_created_at: createdAt,
        runtime_ingest_enabled: true,
      })
      .eq("id", data.apiId)
      .eq("org_id", orgId);
    if (error) throw new Error(error.message);
    return { token, last4: runtimeTokenLast4(token), createdAt };
  });

export const revokeRuntimeToken = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((raw: unknown) => z.object({ apiId: z.string().uuid() }).parse(raw))
  .handler(async ({ context, data }) => {
    const orgId = await requireApi(context.supabase, context.userId, data.apiId);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { error } = await supabaseAdmin
      .from("apis")
      .update({
        runtime_token_hash: null,
        runtime_token_last4: null,
        runtime_token_created_at: null,
        runtime_ingest_enabled: false,
      })
      .eq("id", data.apiId)
      .eq("org_id", orgId);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const setRuntimeIngestion = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((raw: unknown) =>
    z.object({ apiId: z.string().uuid(), enabled: z.boolean() }).parse(raw),
  )
  .handler(async ({ context, data }) => {
    const orgId = await requireApi(context.supabase, context.userId, data.apiId);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { error } = await supabaseAdmin
      .from("apis")
      .update({ runtime_ingest_enabled: data.enabled })
      .eq("id", data.apiId)
      .eq("org_id", orgId);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const getRuntimeSummary = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .validator((raw: unknown) => z.object({ apiId: z.string().uuid() }).parse(raw))
  .handler(async ({ context, data }) => {
    await requireApi(context.supabase, context.userId, data.apiId);
    const since = new Date(Date.now() - 24 * 60 * 60_000).toISOString();
    const { data: rows, error } = await context.supabase
      .from("runtime_metrics")
      .select("*")
      .eq("api_id", data.apiId)
      .gte("bucket_start", since)
      .order("bucket_start", { ascending: true });
    if (error) throw new Error(error.message);
    const metrics = (rows ?? []) as RuntimeMetricRow[];
    const now = new Date();
    const start = new Date(now.getTime() - 24 * 60 * 60_000);
    const endpoints = [...new Set(metrics.map((row) => `${row.method} ${row.endpoint_path}`))].map(
      (key) => {
        const endpointMetrics = metrics.filter(
          (row) => `${row.method} ${row.endpoint_path}` === key,
        );
        const [method, ...path] = key.split(" ");
        return {
          method,
          path: path.join(" "),
          ...summarizeRuntimeMetrics(endpointMetrics, start, now),
        };
      },
    );
    endpoints.sort((left, right) => right.requests - left.requests);
    return {
      drift: detectRuntimeDrift(metrics, now),
      endpoints: endpoints.slice(0, 20),
    };
  });

export const getRuntimeDriftOverview = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const orgId = await currentOrgId(context.supabase, context.userId);
    const { data: apis, error: apisErr } = await context.supabase
      .from("apis")
      .select("id, name, status")
      .eq("org_id", orgId)
      .order("name");
    if (apisErr) throw new Error(apisErr.message);
    const list = apis ?? [];
    if (!list.length) return { apis: [] };

    const since = new Date(Date.now() - 24 * 60 * 60_000).toISOString();
    const { data: rows, error: metricsErr } = await context.supabase
      .from("runtime_metrics")
      .select("*")
      .in(
        "api_id",
        list.map((api) => api.id),
      )
      .gte("bucket_start", since);
    if (metricsErr) throw new Error(metricsErr.message);
    const metrics = (rows ?? []) as RuntimeMetricRow[];
    const now = new Date();
    return {
      apis: list.map((api) => ({
        ...api,
        runtime: detectRuntimeDrift(
          metrics.filter((row) => row.api_id === api.id),
          now,
        ),
      })),
    };
  });
