import { createHash, timingSafeEqual } from "node:crypto";
import { createFileRoute } from "@tanstack/react-router";

const MAX_APIS_PER_RUN = 25;
const INTERVAL_MINUTES: Record<string, number> = {
  "5m": 5,
  "15m": 15,
  "1h": 60,
  "6h": 360,
  "24h": 1440,
};

function secretMatches(expected: string, provided: string): boolean {
  const left = createHash("sha256").update(expected).digest();
  const right = createHash("sha256").update(provided).digest();
  return timingSafeEqual(left, right);
}

export const Route = createFileRoute("/api/public/hooks/monitor-apis")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const expected = process.env["MONITOR_WEBHOOK_SECRET"] ?? "";
        const provided = request.headers.get("x-monitor-secret") ?? "";
        if (!expected || !secretMatches(expected, provided)) {
          return Response.json({ error: "Unauthorized" }, { status: 401 });
        }

        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        const { applySpecDiff, isDue } = await import("@/lib/apply-spec-diff.server");
        const { safeSpecFetch } = await import("@/lib/url-guard.server");

        const { data: apis, error } = await supabaseAdmin
          .from("apis")
          .select("id, name, spec_url, monitor_interval, last_checked")
          .not("spec_url", "is", null)
          .or("next_check_at.is.null,next_check_at.lte.now()")
          .order("last_checked", { ascending: true, nullsFirst: true })
          .limit(200);
        if (error) return Response.json({ error: error.message }, { status: 500 });

        const due = (apis ?? [])
          .filter((api) => api.spec_url && isDue(api.monitor_interval, api.last_checked))
          .slice(0, MAX_APIS_PER_RUN);
        const results: Array<Record<string, unknown>> = [];

        for (const api of due) {
          try {
            const response = await safeSpecFetch(api.spec_url ?? "", {
              headers: { accept: "application/json" },
            });
            if (!response.ok) {
              await response.body?.cancel();
              throw new Error(`Spec fetch failed with HTTP ${response.status}`);
            }
            const specText = await response.text();
            const result = await applySpecDiff(
              supabaseAdmin,
              api.id,
              specText,
              undefined,
              "monitor",
            );
            results.push({
              apiId: api.id,
              name: api.name,
              ok: true,
              unchanged: result.unchanged,
              breaking: result.summary.breaking,
              risky: result.summary.risky,
              safe: result.summary.safe,
              incidentId: result.incidentId,
            });
          } catch (caught) {
            const message = caught instanceof Error ? caught.message : "Unknown monitor error";
            const retryMinutes = INTERVAL_MINUTES[api.monitor_interval] ?? 15;
            const retryAt = new Date(Date.now() + retryMinutes * 60_000).toISOString();
            const { error: updateErr } = await supabaseAdmin
              .from("apis")
              .update({ last_check_error: message, next_check_at: retryAt })
              .eq("id", api.id);
            if (updateErr) console.error("[invariant] Failed to record monitor error:", updateErr);
            results.push({ apiId: api.id, name: api.name, ok: false, error: message });
          }
        }

        return Response.json({
          checked: results.length,
          due: due.length,
          candidates: apis?.length ?? 0,
          results,
        });
      },
    },
  },
});
