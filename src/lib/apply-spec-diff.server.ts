import { createHash, randomUUID } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Json } from "@/integrations/supabase/types";
import {
  diffOpenApiSpecs,
  stableStringify,
  summarizeSeverity,
  type OpenApiSpec,
  type Operation,
} from "./openapi-diff";

const HTTP_METHODS = ["get", "post", "put", "patch", "delete", "head", "options"] as const;
type ServerSupabase = SupabaseClient<Database>;
type FlatOperation = { method: string; path: string; operationId?: string; op: Operation };

export type ApplySpecDiffResult = {
  versionId: string;
  versionLabel: string;
  endpointCount: number;
  summary: { breaking: number; risky: number; safe: number; total: number };
  status: "stable" | "drifting" | "breaking";
  genome: number;
  incidentId: string | null;
  unchanged: boolean;
};

type SnapshotRpcResult = {
  version_id: string;
  version_label: string;
  endpoint_count: number;
  summary: ApplySpecDiffResult["summary"];
  status: ApplySpecDiffResult["status"];
  genome: number;
  incident_id: string | null;
  unchanged: boolean;
};

function record(value: unknown): Record<string, unknown> | undefined {
  return value !== null && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : undefined;
}

export function parseSpecText(specText: string): OpenApiSpec {
  let spec: unknown;
  try {
    spec = JSON.parse(specText);
  } catch {
    throw new Error("Unable to parse spec — please provide valid JSON OpenAPI.");
  }
  const value = record(spec);
  if (!value) throw new Error("Spec must be a JSON object.");

  const hasVersionField = typeof value.openapi === "string" || typeof value.swagger === "string";
  const paths = record(value.paths);
  if (!hasVersionField || !paths) {
    throw new Error("Doesn't look like a valid OpenAPI spec (missing openapi/paths).");
  }
  return value as OpenApiSpec;
}

export function fingerprintSpec(spec: unknown): string {
  return createHash("sha256").update(stableStringify(spec)).digest("hex");
}

function flattenOperations(spec: OpenApiSpec): FlatOperation[] {
  const flat: FlatOperation[] = [];
  for (const [path, item] of Object.entries(spec.paths ?? {})) {
    for (const method of HTTP_METHODS) {
      const op = record(item[method]);
      if (!op) continue;
      flat.push({
        method: method.toUpperCase(),
        path,
        operationId: typeof op.operationId === "string" ? op.operationId : undefined,
        op: op as Operation,
      });
    }
  }
  return flat;
}

async function runSpecDiff(
  supabase: ServerSupabase,
  apiId: string,
  specText: string,
  versionLabel?: string,
  source: "upload" | "monitor" = "upload",
): Promise<ApplySpecDiffResult> {
  const spec = parseSpecText(specText);
  const flat = flattenOperations(spec);

  const { data: api, error: apiErr } = await supabase
    .from("apis")
    .select("id, name, org_id, current_version_id, github_repo")
    .eq("id", apiId)
    .maybeSingle();
  if (apiErr) throw new Error(apiErr.message);
  if (!api) throw new Error("API not found or you don't have access to it.");

  let previousSpec: OpenApiSpec = {};
  if (api.current_version_id) {
    const { data: prev, error: prevErr } = await supabase
      .from("api_versions")
      .select("id, spec")
      .eq("id", api.current_version_id)
      .maybeSingle();
    if (prevErr) throw new Error(prevErr.message);
    if (prev) previousSpec = record(prev.spec) ?? {};
  }

  const changes = diffOpenApiSpecs(previousSpec, spec);
  const summary = summarizeSeverity(changes);
  const info = record(spec.info);
  const label =
    versionLabel?.trim() ||
    (typeof info?.version === "string" ? info.version : undefined) ||
    new Date().toISOString().slice(0, 10);

  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data: snapshot, error: snapshotErr } = await supabaseAdmin
    .rpc("apply_spec_snapshot", {
      _api_id: apiId,
      _spec: spec as unknown as Json,
      _fingerprint: fingerprintSpec(spec),
      _version: label,
      _source: source,
      _endpoints: flat.map((entry) => ({
        method: entry.method,
        path: entry.path,
        operation_id: entry.operationId ?? null,
        op: entry.op,
      })) as unknown as Json,
      _changes: changes.map((change) => ({
        ...change,
        endpoint_path: change.endpoint_path || null,
      })) as unknown as Json,
    })
    .single<SnapshotRpcResult>();
  if (snapshotErr) throw new Error(snapshotErr.message);

  const result: ApplySpecDiffResult = {
    versionId: snapshot.version_id,
    versionLabel: snapshot.version_label,
    endpointCount: snapshot.endpoint_count,
    summary: snapshot.summary,
    status: snapshot.status,
    genome: snapshot.genome,
    incidentId: snapshot.incident_id,
    unchanged: snapshot.unchanged,
  };

  if (snapshot.unchanged || !snapshot.incident_id || summary.breaking === 0) return result;

  if (api.github_repo && process.env["GITHUB_TOKEN"]) {
    try {
      const { isGithubRepoPermitted } = await import("./github-guard.server");
      if (!isGithubRepoPermitted(api.github_repo)) {
        throw new Error("Linked GitHub repository is not permitted for the shared token.");
      }
      const { data: incident, error: incidentLookupErr } = await supabaseAdmin
        .from("incidents")
        .select("github_pr_url")
        .eq("id", snapshot.incident_id)
        .maybeSingle();
      if (incidentLookupErr) throw incidentLookupErr;
      if (incident?.github_pr_url) return result;

      const { openBreakingChangePr } = await import("./github-pr.server");
      const pr = await openBreakingChangePr({
        repo: api.github_repo,
        apiName: api.name,
        versionLabel: label,
        changes: changes
          .filter((change) => change.severity === "breaking")
          .map((change) => ({
            endpoint_path: change.endpoint_path || null,
            method: change.method,
            target: change.target,
            summary: change.summary,
          })),
      });
      if (pr) {
        const { error: incidentErr } = await supabaseAdmin
          .from("incidents")
          .update({ github_pr_url: pr.url, github_pr_number: pr.number })
          .eq("id", snapshot.incident_id);
        if (incidentErr) throw incidentErr;
        const { error: eventErr } = await supabaseAdmin.from("incident_events").insert({
          incident_id: snapshot.incident_id,
          kind: "github",
          label: "Pull request opened",
          detail: pr.url,
        });
        if (eventErr) throw eventErr;
      }
    } catch (error) {
      console.error("[invariant] GitHub PR creation failed:", error);
    }
  }

  return result;
}

export async function applySpecDiff(
  supabase: ServerSupabase,
  apiId: string,
  specText: string,
  versionLabel?: string,
  source: "upload" | "monitor" = "upload",
): Promise<ApplySpecDiffResult> {
  parseSpecText(specText);
  if (source !== "monitor") {
    const { data: api, error } = await supabase
      .from("apis")
      .select("id")
      .eq("id", apiId)
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (!api) throw new Error("API not found or you don't have access to it.");
  }

  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const token = randomUUID();
  const { data: claimed, error: claimErr } = await supabaseAdmin.rpc("claim_api_processing", {
    _api_id: apiId,
    _token: token,
  });
  if (claimErr) throw new Error(claimErr.message);
  if (!claimed) {
    throw new Error("Another spec check is already running for this API — try again shortly.");
  }

  try {
    return await runSpecDiff(supabase, apiId, specText, versionLabel, source);
  } finally {
    const { error: releaseErr } = await supabaseAdmin.rpc("release_api_processing", {
      _api_id: apiId,
      _token: token,
    });
    if (releaseErr) console.error("[invariant] Failed to release API processing lock:", releaseErr);
  }
}

export function isDue(monitorInterval: string, lastChecked: string | null): boolean {
  if (!lastChecked) return true;
  const minutes: Record<string, number> = { "5m": 5, "15m": 15, "1h": 60, "6h": 360, "24h": 1440 };
  const gap = (minutes[monitorInterval] ?? 15) * 60_000;
  return Date.now() - new Date(lastChecked).getTime() >= gap;
}
