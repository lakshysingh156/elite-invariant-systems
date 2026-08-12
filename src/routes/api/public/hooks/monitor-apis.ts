import { createFileRoute } from "@tanstack/react-router";

// Scheduled monitor: pulls live OpenAPI specs for every API that has a spec_url
// and is due per its monitor_interval, then runs the SAME applySpecDiff logic
// used by the manual upload flow. Called every 5 minutes by pg_cron via pg_net.

export const Route = createFileRoute("/api/public/hooks/monitor-apis")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const expected = process.env["MONITOR_WEBHOOK_SECRET"] ?? "";
        const provided = request.headers.get("x-monitor-secret") ?? "";
        if (!expected || provided !== expected) {
          return new Response(JSON.stringify({ error: "Unauthorized" }), {
            status: 401,
            headers: { "Content-Type": "application/json" },
          });
        }

        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        const { applySpecDiff, isDue } = await import("@/lib/apply-spec-diff.server");
        const { safeSpecFetch } = await import("@/lib/url-guard.server");


        const { data: apis, error } = await supabaseAdmin
          .from("apis")
          .select("id, name, spec_url, monitor_interval, last_checked")
          .not("spec_url", "is", null);
        if (error) {
          return new Response(JSON.stringify({ error: error.message }), {
            status: 500,
            headers: { "Content-Type": "application/json" },
          });
        }

        const due = (apis ?? []).filter((a: any) =>
          isDue(a.monitor_interval as string, a.last_checked as string | null),
        );

        const results: Array<Record<string, unknown>> = [];

        const MAX_BYTES = 2 * 1024 * 1024;

        for (const api of due) {
          try {
            const controller = new AbortController();
            const timer = setTimeout(() => controller.abort(), 10_000);
            let specText: string;
            try {
              // SSRF-safe: https-only, public hosts only, redirects re-validated.
              const res = await safeSpecFetch(api.spec_url as string, {
                headers: { accept: "application/json" },
                signal: controller.signal,
              });

              if (!res.ok) throw new Error(`Spec fetch failed with HTTP ${res.status}`);

              const declared = Number(res.headers.get("content-length") ?? "");
              if (Number.isFinite(declared) && declared > MAX_BYTES) {
                controller.abort();
                throw new Error("Spec too large (over 2MB) — refusing to download.");
              }

              const buf = await res.arrayBuffer();
              if (buf.byteLength > MAX_BYTES) {
                throw new Error("Spec too large (over 2MB) — refusing to parse.");
              }
              specText = new TextDecoder().decode(buf);
            } catch (err) {
              if (err instanceof Error && err.name === "AbortError") {
                throw new Error("Spec fetch timed out after 10s.");
              }
              throw err;
            } finally {
              clearTimeout(timer);
            }

            const out = await applySpecDiff(
              supabaseAdmin,
              api.id as string,
              specText,
              undefined,
              "monitor",
            );
            await supabaseAdmin
              .from("apis")
              .update({ last_check_error: null })
              .eq("id", api.id);
            results.push({
              apiId: api.id,
              name: api.name,
              ok: true,
              breaking: out.summary.breaking,
              risky: out.summary.risky,
              safe: out.summary.safe,
              incidentId: out.incidentId,
            });
          } catch (e) {
            const message = e instanceof Error ? e.message : "Unknown error";
            // Always mark the API as checked, even when the pull or parse failed.
            await supabaseAdmin
              .from("apis")
              .update({ last_checked: new Date().toISOString(), last_check_error: message })
              .eq("id", api.id);
            results.push({ apiId: api.id, name: api.name, ok: false, error: message });
          }
        }

        return Response.json({
          checked: results.length,
          candidates: apis?.length ?? 0,
          results,
        });
      },
    },
  },
});
