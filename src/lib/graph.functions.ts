import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import type { ApiStatus, GraphEdge, GraphNode } from "@/types";
import { dependencyMatchesChange, type MigrationChange } from "@/lib/migration-plan";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

type ServerSupabase = SupabaseClient<Database>;
type CurrentContractChange = MigrationChange & { api_id: string; to_version_id: string };
const STATUS_RANK: Record<ApiStatus, number> = {
  stable: 0,
  analyzing: 1,
  drifting: 2,
  breaking: 3,
};

async function orgId(supabase: ServerSupabase, userId: string): Promise<string> {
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

export const getReliabilityGraph = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const org = await orgId(context.supabase, context.userId);
    const [apisRes, depsRes] = await Promise.all([
      context.supabase
        .from("apis")
        .select("id, name, kind, status, genome, current_version_id")
        .eq("org_id", org),
      context.supabase
        .from("dependencies")
        .select(
          "id, source_service, target_api_id, endpoint_path, method, weight, repository, notes",
        )
        .eq("org_id", org),
    ]);
    if (apisRes.error) throw new Error(apisRes.error.message);
    if (depsRes.error) throw new Error(depsRes.error.message);

    const apis = apisRes.data ?? [];
    const deps = depsRes.data ?? [];
    const currentVersionIds = apis
      .map((api) => api.current_version_id)
      .filter((id): id is string => Boolean(id));
    let currentChanges: CurrentContractChange[] = [];
    if (currentVersionIds.length) {
      const { data, error } = await context.supabase
        .from("contract_changes")
        .select(
          "id, api_id, to_version_id, severity, kind, endpoint_path, method, target, summary, before_snippet, after_snippet",
        )
        .in(
          "api_id",
          apis.map((api) => api.id),
        )
        .in("to_version_id", currentVersionIds)
        .eq("severity", "breaking");
      if (error) throw new Error(error.message);
      currentChanges = data;
    }

    const apiById = new Map(apis.map((api) => [api.id, api]));
    const nodes: GraphNode[] = apis.map((api) => ({
      id: api.id,
      label: api.name,
      type: api.kind === "third-party" ? "external" : "api",
      status: api.status,
      health: api.genome,
    }));

    const serviceNames = [...new Set(deps.map((dependency) => dependency.source_service))];
    for (const service of serviceNames) {
      const targets = deps
        .filter((dependency) => dependency.source_service === service)
        .map((dependency) => apiById.get(dependency.target_api_id))
        .filter((api): api is NonNullable<typeof api> => Boolean(api));
      const worst = targets.reduce<GraphNode["status"]>(
        (current, api) => (STATUS_RANK[api.status] > STATUS_RANK[current] ? api.status : current),
        "stable",
      );
      nodes.push({
        id: `svc:${service}`,
        label: service,
        type: "service",
        status: worst,
        health: targets.length ? Math.min(...targets.map((api) => api.genome)) : 100,
      });
    }

    const edges: GraphEdge[] = deps.map((dependency) => ({
      id: dependency.id,
      source: `svc:${dependency.source_service}`,
      target: dependency.target_api_id,
      weight: dependency.weight,
      endpointPath: dependency.endpoint_path,
      method: dependency.method,
    }));

    const impactedDependencyIds = new Set<string>();
    for (const api of apis.filter(
      (item) => item.status === "breaking" || item.status === "drifting",
    )) {
      const candidates = deps.filter((dependency) => dependency.target_api_id === api.id);
      const changes = currentChanges.filter((change) => change.api_id === api.id);
      const impacted = changes.length
        ? candidates.filter((dependency) =>
            changes.some((change) => dependencyMatchesChange(dependency, change)),
          )
        : candidates;
      for (const dependency of impacted) impactedDependencyIds.add(dependency.id);
    }

    const reverse: Record<string, string[]> = {};
    for (const dependency of deps) {
      if (!impactedDependencyIds.has(dependency.id)) continue;
      const source = `svc:${dependency.source_service}`;
      (reverse[dependency.target_api_id] ??= []).push(source);
    }
    const blast: Record<string, string[]> = {};
    for (const api of apis.filter(
      (item) => item.status === "breaking" || item.status === "drifting",
    )) {
      const seen = new Set<string>([api.id]);
      const queue = [api.id];
      while (queue.length) {
        const current = queue.shift();
        if (!current) continue;
        for (const parent of reverse[current] ?? []) {
          if (!seen.has(parent)) {
            seen.add(parent);
            queue.push(parent);
          }
        }
      }
      blast[api.id] = [...seen];
    }

    return { nodes, edges, blast, dependencies: deps };
  });

export const listDependencies = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const org = await orgId(context.supabase, context.userId);
    const { data, error } = await context.supabase
      .from("dependencies")
      .select("*, apis(name)")
      .eq("org_id", org)
      .order("created_at", { ascending: false });
    if (error) throw new Error(error.message);
    return (data ?? []).map((dependency) => ({
      ...dependency,
      api_name: dependency.apis?.name ?? "Unknown API",
    }));
  });

export const upsertDependency = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((raw: unknown) =>
    z
      .object({
        dependencyId: z.string().uuid().optional(),
        sourceService: z.string().trim().min(1).max(80),
        targetApiId: z.string().uuid(),
        endpointPath: z
          .string()
          .max(500)
          .refine((value) => !value || value.startsWith("/"), "Endpoint paths must start with /")
          .nullable()
          .optional(),
        method: z
          .enum(["GET", "POST", "PUT", "PATCH", "DELETE", "HEAD", "OPTIONS"])
          .nullable()
          .optional(),
        weight: z.number().int().min(1).max(50).default(1),
        repository: z.string().trim().max(200).nullable().optional(),
        notes: z.string().trim().max(500).nullable().optional(),
      })
      .parse(raw),
  )
  .handler(async ({ context, data }) => {
    const org = await orgId(context.supabase, context.userId);
    const { data: target, error: targetErr } = await context.supabase
      .from("apis")
      .select("id")
      .eq("id", data.targetApiId)
      .eq("org_id", org)
      .maybeSingle();
    if (targetErr) throw new Error(targetErr.message);
    if (!target) throw new Error("Target API not found in this workspace.");

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const values = {
      source_service: data.sourceService,
      target_api_id: data.targetApiId,
      endpoint_path: data.endpointPath || null,
      method: data.method ?? null,
      weight: data.weight,
      repository: data.repository || null,
      notes: data.notes || null,
    };

    if (data.dependencyId) {
      const { data: existing, error: existingErr } = await context.supabase
        .from("dependencies")
        .select("id")
        .eq("id", data.dependencyId)
        .eq("org_id", org)
        .maybeSingle();
      if (existingErr) throw new Error(existingErr.message);
      if (!existing) throw new Error("Dependency not found in this workspace.");
      const { error } = await supabaseAdmin
        .from("dependencies")
        .update(values)
        .eq("id", data.dependencyId)
        .eq("org_id", org);
      if (error) throw new Error(error.message);
      return { id: data.dependencyId };
    }

    const { data: created, error } = await supabaseAdmin
      .from("dependencies")
      .insert({ org_id: org, ...values })
      .select("id")
      .single();
    if (error) throw new Error(error.message);
    return { id: created.id };
  });

export const deleteDependency = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((raw: unknown) => z.object({ dependencyId: z.string().uuid() }).parse(raw))
  .handler(async ({ context, data }) => {
    const org = await orgId(context.supabase, context.userId);
    const { data: existing, error: existingErr } = await context.supabase
      .from("dependencies")
      .select("id")
      .eq("id", data.dependencyId)
      .eq("org_id", org)
      .maybeSingle();
    if (existingErr) throw new Error(existingErr.message);
    if (!existing) throw new Error("Dependency not found in this workspace.");

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { error } = await supabaseAdmin
      .from("dependencies")
      .delete()
      .eq("id", data.dependencyId)
      .eq("org_id", org);
    if (error) throw new Error(error.message);
    return { ok: true };
  });
