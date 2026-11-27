import { createServerFn } from "@tanstack/react-start";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

async function orgId(supabase: SupabaseClient<Database>, userId: string) {
  const { data, error } = await supabase
    .from("organization_members")
    .select("org_id")
    .eq("user_id", userId)
    .order("created_at", { ascending: true })
    .limit(1)
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) throw new Error("No workspace");
  return data.org_id;
}

export const getDashboardOverview = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const org = await orgId(context.supabase, context.userId);

    const since30 = new Date(Date.now() - 30 * 24 * 3600 * 1000).toISOString();

    const [apisRes, incRes, changesRes, changes30Res, depsRes, recentChanges, recentIncidents] =
      await Promise.all([
        context.supabase
          .from("apis")
          .select("id, name, status, genome, kind, current_version_id, last_checked, updated_at")
          .eq("org_id", org)
          .order("updated_at", { ascending: false }),
        context.supabase
          .from("incidents")
          .select("id, code, title, severity, status, opened_at, updated_at, affected_endpoints")
          .eq("org_id", org)
          .neq("status", "resolved")
          .order("opened_at", { ascending: false })
          .limit(6),
        context.supabase
          .from("contract_changes")
          .select("severity, api_id", { count: "exact", head: false }),
        context.supabase
          .from("contract_changes")
          .select("severity, api_id")
          .gte("created_at", since30),
        context.supabase
          .from("dependencies")
          .select("id", { count: "exact", head: true })
          .eq("org_id", org),
        context.supabase
          .from("contract_changes")
          .select(
            "id, severity, kind, target, summary, endpoint_path, method, created_at, api_id, apis(name)",
          )
          .order("created_at", { ascending: false })
          .limit(12),
        context.supabase
          .from("incidents")
          .select("id, code, title, severity, opened_at")
          .eq("org_id", org)
          .order("opened_at", { ascending: false })
          .limit(4),
      ]);

    const apis = apisRes.data ?? [];
    const apiIds = new Set(apis.map((api) => api.id));
    const changesAll = (changesRes.data ?? []).filter((change) => apiIds.has(change.api_id));
    const changes30 = (changes30Res.data ?? []).filter((change) => apiIds.has(change.api_id));

    const avgGenome = apis.length
      ? Math.round(apis.reduce((sum, api) => sum + (api.genome ?? 0), 0) / apis.length)
      : 0;

    const statusCounts = {
      stable: apis.filter((api) => api.status === "stable").length,
      drifting: apis.filter((api) => api.status === "drifting").length,
      breaking: apis.filter((api) => api.status === "breaking").length,
      analyzing: apis.filter((api) => api.status === "analyzing").length,
    };

    const stats = {
      apiCount: apis.length,
      vendorCount: apis.filter((api) => api.kind === "third-party").length,
      internalCount: apis.filter((api) => api.kind === "internal").length,
      dependencyCount: depsRes.count ?? 0,
      changes30d: changes30.length,
      breaking30d: changes30.filter((change) => change.severity === "breaking").length,
      risky30d: changes30.filter((change) => change.severity === "risky").length,
      totalChanges: changesAll.length,
      openIncidents: incRes.data?.length ?? 0,
      avgGenome,
      statusCounts,
    };

    return {
      stats,
      apis,
      openIncidents: incRes.data ?? [],
      recentIncidents: recentIncidents.data ?? [],
      recentChanges: (recentChanges.data ?? [])
        .filter((change) => apiIds.has(change.api_id))
        .map((change) => ({
          ...change,
          api_name: change.apis?.name ?? "—",
        })),
    };
  });
