import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import type { MigrationChange, MigrationDependency } from "@/lib/migration-plan";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

type ServerSupabase = SupabaseClient<Database>;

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

export const listIncidents = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const org = await orgId(context.supabase, context.userId);
    const { data, error } = await context.supabase
      .from("incidents")
      .select(
        "id, code, title, severity, status, summary, assignee, affected_services, affected_endpoints, opened_at, updated_at, api_id, apis(name)",
      )
      .eq("org_id", org)
      .order("opened_at", { ascending: false });
    if (error) throw new Error(error.message);
    return (data ?? []).map((incident) => ({
      ...incident,
      api_name: incident.apis?.name ?? "—",
    }));
  });

export const getIncidentDetail = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .validator((raw: unknown) => z.object({ incidentId: z.string().uuid() }).parse(raw))
  .handler(async ({ context, data }) => {
    const [incRes, evRes] = await Promise.all([
      context.supabase
        .from("incidents")
        .select("*, apis(name, base_url)")
        .eq("id", data.incidentId)
        .maybeSingle(),
      context.supabase
        .from("incident_events")
        .select("id, at, kind, label, detail")
        .eq("incident_id", data.incidentId)
        .order("at", { ascending: true }),
    ]);
    if (incRes.error) throw new Error(incRes.error.message);
    if (evRes.error) throw new Error(evRes.error.message);
    if (!incRes.data) return null;

    let changes: MigrationChange[] = [];
    let dependencies: MigrationDependency[] = [];
    let version: { id: string; version: string } | null = null;

    if (incRes.data.api_id) {
      let changesQuery = context.supabase
        .from("contract_changes")
        .select(
          "id, severity, kind, endpoint_path, method, target, summary, before_snippet, after_snippet, created_at",
        )
        .eq("api_id", incRes.data.api_id);
      if (incRes.data.last_version_id) {
        changesQuery = changesQuery.eq("to_version_id", incRes.data.last_version_id);
      }
      const [changesRes, depsRes] = await Promise.all([
        changesQuery.order("created_at", { ascending: true }).limit(100),
        context.supabase
          .from("dependencies")
          .select("id, source_service, endpoint_path, method, weight, repository, notes")
          .eq("target_api_id", incRes.data.api_id)
          .order("source_service"),
      ]);
      if (changesRes.error) throw new Error(changesRes.error.message);
      if (depsRes.error) throw new Error(depsRes.error.message);
      changes = changesRes.data ?? [];
      dependencies = depsRes.data ?? [];
    }

    if (incRes.data.last_version_id) {
      const { data: versionRow, error: versionErr } = await context.supabase
        .from("api_versions")
        .select("id, version")
        .eq("id", incRes.data.last_version_id)
        .maybeSingle();
      if (versionErr) throw new Error(versionErr.message);
      version = versionRow;
    }

    return {
      incident: { ...incRes.data, api_name: incRes.data.apis?.name ?? "—" },
      events: evRes.data ?? [],
      changes,
      dependencies,
      version,
    };
  });

export const updateIncidentStatus = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((raw: unknown) =>
    z
      .object({
        incidentId: z.string().uuid(),
        status: z.enum(["detected", "analyzing", "identified", "mitigating", "resolved"]),
      })
      .parse(raw),
  )
  .handler(async ({ context, data }) => {
    const org = await orgId(context.supabase, context.userId);
    const { data: incident, error: incidentErr } = await context.supabase
      .from("incidents")
      .select("id")
      .eq("id", data.incidentId)
      .eq("org_id", org)
      .maybeSingle();
    if (incidentErr) throw new Error(incidentErr.message);
    if (!incident) throw new Error("Incident not found in this workspace.");

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { error } = await supabaseAdmin
      .from("incidents")
      .update({ status: data.status, updated_at: new Date().toISOString() })
      .eq("id", data.incidentId)
      .eq("org_id", org);
    if (error) throw new Error(error.message);
    const { error: eventErr } = await supabaseAdmin.from("incident_events").insert({
      incident_id: data.incidentId,
      kind: data.status === "resolved" ? "stable" : "analyzing",
      label: `Status → ${data.status}`,
    });
    if (eventErr) throw new Error(eventErr.message);
    return { ok: true };
  });
