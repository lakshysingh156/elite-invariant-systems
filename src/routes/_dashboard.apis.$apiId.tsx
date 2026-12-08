import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useDemoServerFn } from "@/lib/demo/use-demo-server-fn";
import { AlertTriangle, ArrowLeft, Loader2, Upload, KeyRound, Radio, Copy } from "lucide-react";
import { toast } from "sonner";
import { PageHeader, PageBody, Panel } from "@/components/dashboard/page-shell";
import { StatusBadge, SeverityPill } from "@/components/ui-kit/status-badge";
import { GenomeRing } from "@/components/ui-kit/metrics";
import { getApiDetail, submitSpecVersion, updateApiSettings } from "@/lib/apis.functions";
import {
  getRuntimeSummary,
  issueRuntimeToken,
  revokeRuntimeToken,
  setRuntimeIngestion,
} from "@/lib/runtime.functions";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";
import { timeAgo, shortDate } from "@/lib/format";

export const Route = createFileRoute("/_dashboard/apis/$apiId")({
  head: () => ({ meta: [{ title: "API — Invariant." }] }),
  notFoundComponent: () => (
    <PageBody>
      <div className="text-sm text-muted-foreground">API not found.</div>
    </PageBody>
  ),
  component: ApiDetail,
});

const tabs = ["Endpoints", "Versions", "Contract Changes", "Runtime"] as const;
type Tab = (typeof tabs)[number];

const methodColor: Record<string, string> = {
  GET: "text-stable",
  POST: "text-analyzing",
  PUT: "text-drift",
  PATCH: "text-drift",
  DELETE: "text-breaking",
};

function ApiDetail() {
  const { apiId } = Route.useParams();
  const detailFn = useDemoServerFn(getApiDetail);
  const { data, isLoading } = useQuery({
    queryKey: ["api-detail", apiId],
    queryFn: () => detailFn({ data: { apiId } }),
  });
  const [tab, setTab] = useState<Tab>("Endpoints");
  const qc = useQueryClient();
  const submitFn = useDemoServerFn(submitSpecVersion);
  const [uploadOpen, setUploadOpen] = useState(false);
  const [specText, setSpecText] = useState("");
  const [versionLabel, setVersionLabel] = useState("");
  const [specUrl, setSpecUrl] = useState<string | null>(null);
  const [githubRepo, setGithubRepo] = useState<string | null>(null);
  const [runtimeToken, setRuntimeToken] = useState<string | null>(null);
  const settingsFn = useDemoServerFn(updateApiSettings);
  const runtimeSummaryFn = useDemoServerFn(getRuntimeSummary);
  const issueTokenFn = useDemoServerFn(issueRuntimeToken);
  const revokeTokenFn = useDemoServerFn(revokeRuntimeToken);
  const ingestionFn = useDemoServerFn(setRuntimeIngestion);
  const { data: runtime, isLoading: runtimeLoading } = useQuery({
    queryKey: ["runtime-summary", apiId],
    queryFn: () => runtimeSummaryFn({ data: { apiId } }),
    enabled: tab === "Runtime",
  });

  const issueTokenMutation = useMutation({
    mutationFn: () => issueTokenFn({ data: { apiId } }),
    onSuccess: (result) => {
      setRuntimeToken(result.token);
      qc.invalidateQueries({ queryKey: ["api-detail", apiId] });
      toast.success("Runtime token issued — copy it now, it will not be shown again");
    },
    onError: (error) =>
      toast.error(error instanceof Error ? error.message : "Failed to issue token"),
  });
  const revokeTokenMutation = useMutation({
    mutationFn: () => revokeTokenFn({ data: { apiId } }),
    onSuccess: () => {
      setRuntimeToken(null);
      qc.invalidateQueries({ queryKey: ["api-detail", apiId] });
      toast.success("Runtime token revoked");
    },
    onError: (error) =>
      toast.error(error instanceof Error ? error.message : "Failed to revoke token"),
  });
  const ingestionMutation = useMutation({
    mutationFn: (enabled: boolean) => ingestionFn({ data: { apiId, enabled } }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["api-detail", apiId] }),
    onError: (error) =>
      toast.error(error instanceof Error ? error.message : "Failed to update ingestion"),
  });

  const saveSpecUrl = useMutation({
    mutationFn: (value: string) =>
      settingsFn({
        data: {
          apiId,
          specUrl: value.trim() || null,
          githubRepo: (githubRepo ?? "").trim() || null,
        },
      }),
    onSuccess: () => {
      toast.success("Spec URL saved");
      qc.invalidateQueries({ queryKey: ["api-detail", apiId] });
      qc.invalidateQueries({ queryKey: ["apis"] });
    },
    onError: (error) =>
      toast.error(error instanceof Error ? error.message : "Failed to save spec URL"),
  });

  const submitMutation = useMutation({
    mutationFn: () =>
      submitFn({ data: { apiId, specText, versionLabel: versionLabel || undefined } }),
    onSuccess: (res) => {
      setUploadOpen(false);
      setSpecText("");
      setVersionLabel("");
      setTab("Contract Changes");
      toast.success(
        res.unchanged
          ? `Version ${res.versionLabel} is unchanged`
          : `Version ${res.versionLabel} analyzed`,
        {
          description: res.unchanged
            ? "No duplicate version was created."
            : `${res.summary.breaking} breaking · ${res.summary.risky} risky · ${res.summary.safe} safe`,
        },
      );
      qc.invalidateQueries({ queryKey: ["api-detail", apiId] });
      qc.invalidateQueries({ queryKey: ["apis"] });
    },
    onError: (error) =>
      toast.error(error instanceof Error ? error.message : "Failed to analyze spec"),
  });

  async function onFile(file: File | undefined) {
    if (!file) return;
    setSpecText(await file.text());
  }

  if (isLoading) {
    return (
      <PageBody>
        <div className="flex items-center justify-center py-24 text-muted-foreground">
          <Loader2 className="mr-2 h-4 w-4 animate-spin" /> Loading…
        </div>
      </PageBody>
    );
  }
  if (!data) throw notFound();
  const { api, versions, changes, endpoints } = data;
  const runtimeEndpoint =
    typeof window === "undefined"
      ? "/api/public/hooks/runtime"
      : `${window.location.origin}/api/public/hooks/runtime`;
  const runtimeExample = `curl -X POST "${runtimeEndpoint}" \\
  -H "Authorization: Bearer ${runtimeToken ?? "$INVARIANT_RUNTIME_TOKEN"}" \\
  -H "Content-Type: application/json" \\
  -d '{"samples":[{"eventId":"11111111-1111-4111-8111-111111111111","timestamp":"2026-11-28T12:00:00Z","method":"GET","path":"/orders","statusCode":200,"latencyMs":120}]}'`;

  return (
    <>
      <PageHeader
        eyebrow={api.owning_team ?? undefined}
        title={api.name}
        description={api.base_url}
        actions={
          <div className="flex items-center gap-2">
            <button
              onClick={() => {
                setSpecUrl(api.spec_url ?? "");
                setGithubRepo(api.github_repo ?? "");
                setUploadOpen(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-lg border border-hairline bg-surface px-3 py-2 text-sm text-muted-foreground hover:text-foreground"
            >
              <Upload className="h-4 w-4" /> Upload new spec version
            </button>
            <Link
              to="/apis"
              className="inline-flex items-center gap-1.5 rounded-lg border border-hairline bg-surface px-3 py-2 text-sm text-muted-foreground hover:text-foreground"
            >
              <ArrowLeft className="h-4 w-4" /> Inventory
            </Link>
          </div>
        }
      />
      <PageBody className="space-y-6">
        {api.last_check_error && (
          <div className="flex items-start gap-2.5 rounded-xl border border-breaking/30 bg-breaking/5 px-4 py-3 text-sm">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-breaking" />
            <span className="text-muted-foreground">
              Last automated check failed:{" "}
              <span className="font-mono text-xs text-foreground">{api.last_check_error}</span>
            </span>
          </div>
        )}
        <div className="grid gap-4 rounded-xl border border-hairline bg-surface/60 p-5 sm:grid-cols-[auto_1fr_auto] sm:items-center">
          <div className="flex items-center gap-4">
            <GenomeRing score={api.genome} size={68} stroke={5} />
            <div>
              <div className="font-mono text-[11px] uppercase tracking-wider text-muted-foreground">
                Genome score
              </div>
              <div className="mt-1 flex items-center gap-2">
                <StatusBadge status={api.status} pulse={api.status !== "stable"} />
                <span className="font-mono text-xs text-muted-foreground">{api.kind}</span>
              </div>
            </div>
          </div>
          <div className="grid grid-cols-3 gap-4 text-center sm:col-start-3 sm:gap-6">
            {[
              { l: "Endpoints", v: endpoints.length },
              { l: "Versions", v: versions.length },
              { l: "Interval", v: api.monitor_interval },
            ].map((s) => (
              <div key={s.l}>
                <div className="font-mono text-lg font-semibold tabular-nums">{s.v}</div>
                <div className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
                  {s.l}
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="flex gap-1 border-b border-hairline">
          {tabs.map((t) => (
            <button
              key={t}
              onClick={() => setTab(t)}
              className={cn(
                "relative px-3 py-2.5 text-sm transition-colors",
                tab === t ? "text-foreground" : "text-muted-foreground hover:text-foreground",
              )}
            >
              {t}
              {tab === t && (
                <span className="absolute inset-x-3 -bottom-px h-0.5 rounded-full bg-brand" />
              )}
            </button>
          ))}
        </div>

        {tab === "Endpoints" && (
          <Panel>
            {endpoints.length === 0 ? (
              <div className="px-4 py-12 text-center text-sm text-muted-foreground">
                No endpoints yet — upload an OpenAPI spec from the API Inventory.
              </div>
            ) : (
              <table className="w-full text-sm">
                <thead className="border-b border-hairline">
                  <tr className="font-mono text-[11px] uppercase tracking-wider text-muted-foreground/70">
                    <th className="px-4 py-2.5 text-left">Method</th>
                    <th className="px-4 py-2.5 text-left">Path</th>
                    <th className="px-4 py-2.5 text-left">Operation</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-hairline">
                  {endpoints.map((endpoint) => (
                    <tr key={endpoint.id} className="hover:bg-surface-raised/60">
                      <td
                        className={cn(
                          "px-4 py-3 font-mono font-semibold",
                          methodColor[endpoint.method],
                        )}
                      >
                        {endpoint.method}
                      </td>
                      <td className="px-4 py-3 font-mono">{endpoint.path}</td>
                      <td className="px-4 py-3 font-mono text-xs text-muted-foreground">
                        {endpoint.operation_id ?? "—"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </Panel>
        )}

        {tab === "Versions" && (
          <Panel>
            {versions.length === 0 ? (
              <div className="px-4 py-12 text-center text-sm text-muted-foreground">
                No versions yet.
              </div>
            ) : (
              <div className="divide-y divide-hairline">
                {versions.map((version) => (
                  <div key={version.id} className="flex items-center gap-4 px-4 py-3.5">
                    <div className="font-mono text-sm font-medium">{version.version}</div>
                    {version.is_current && (
                      <span className="rounded-full bg-brand/15 px-2 py-0.5 font-mono text-[10px] uppercase text-brand ring-1 ring-inset ring-brand/25">
                        current
                      </span>
                    )}
                    <div className="ml-auto flex items-center gap-4 font-mono text-xs text-muted-foreground">
                      <span>{version.endpoint_count} endpoints</span>
                      <span>{version.change_count} changes</span>
                      {version.breaking_count > 0 && (
                        <span className="text-breaking">{version.breaking_count} breaking</span>
                      )}
                      <span>{shortDate(version.created_at)}</span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Panel>
        )}

        {tab === "Contract Changes" && (
          <Panel>
            {changes.length === 0 ? (
              <div className="px-4 py-12 text-center text-sm text-muted-foreground">
                No contract changes detected. Upload a new spec version to trigger a diff.
              </div>
            ) : (
              <div className="divide-y divide-hairline">
                {changes.map((change) => (
                  <div key={change.id} className="flex items-start gap-3 px-4 py-3.5">
                    <SeverityPill severity={change.severity} />
                    <div className="min-w-0 flex-1">
                      <div className="font-mono text-sm text-foreground/90">{change.target}</div>
                      <div className="mt-0.5 text-xs text-muted-foreground">{change.summary}</div>
                    </div>
                    <div className="font-mono text-xs text-muted-foreground">
                      {timeAgo(change.created_at)}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Panel>
        )}

        {tab === "Runtime" && (
          <div className="space-y-5">
            <Panel title="Runtime ingestion">
              <div className="space-y-4 p-4">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div>
                    <div className="flex items-center gap-2 text-sm font-medium">
                      <KeyRound className="h-4 w-4 text-brand" /> Per-API ingest token
                    </div>
                    <p className="mt-1 max-w-2xl text-xs leading-relaxed text-muted-foreground">
                      Send request timings and status codes from your gateway, service mesh, or
                      instrumentation agent. Only a SHA-256 hash is stored. Rotating or revoking a
                      token immediately blocks ingestion.
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      onClick={() => issueTokenMutation.mutate()}
                      disabled={issueTokenMutation.isPending}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-brand px-3 py-2 text-sm font-medium text-brand-foreground disabled:opacity-60"
                    >
                      {issueTokenMutation.isPending && <Loader2 className="h-4 w-4 animate-spin" />}
                      {api.runtime_token_last4 ? "Rotate token" : "Issue token"}
                    </button>
                    {api.runtime_token_last4 && (
                      <button
                        onClick={() => {
                          if (
                            window.confirm(
                              "Revoke this runtime token? Existing integrations will stop immediately.",
                            )
                          ) {
                            revokeTokenMutation.mutate();
                          }
                        }}
                        disabled={revokeTokenMutation.isPending}
                        className="rounded-lg border border-breaking/30 px-3 py-2 text-sm text-breaking hover:bg-breaking/10"
                      >
                        Revoke
                      </button>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-3 rounded-lg border border-hairline bg-background/40 px-3 py-2 text-xs">
                  <span className="font-mono text-muted-foreground">
                    {api.runtime_token_last4
                      ? `Token ending in ${api.runtime_token_last4}`
                      : "No token issued"}
                  </span>
                  {api.runtime_token_last4 && (
                    <label className="ml-auto inline-flex items-center gap-2 text-muted-foreground">
                      <input
                        type="checkbox"
                        checked={api.runtime_ingest_enabled}
                        onChange={(event) => ingestionMutation.mutate(event.target.checked)}
                        disabled={ingestionMutation.isPending}
                      />
                      Ingestion enabled
                    </label>
                  )}
                </div>

                {runtimeToken && (
                  <div className="rounded-lg border border-signal/30 bg-signal/[0.04] p-3">
                    <div className="font-mono text-[10px] uppercase tracking-wider text-signal">
                      Shown once
                    </div>
                    <div className="mt-1 flex items-center gap-2">
                      <code className="min-w-0 flex-1 truncate text-xs">{runtimeToken}</code>
                      <button
                        onClick={() =>
                          void navigator.clipboard
                            .writeText(runtimeToken)
                            .then(() => toast.success("Token copied"))
                        }
                        className="inline-flex items-center gap-1 rounded border border-hairline px-2 py-1 text-xs"
                      >
                        <Copy className="h-3 w-3" /> Copy
                      </button>
                    </div>
                  </div>
                )}

                <div>
                  <div className="mb-1 font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
                    Example batch
                  </div>
                  <pre className="overflow-auto rounded-lg bg-surface p-3 font-mono text-[11px] leading-relaxed text-foreground/80">
                    {runtimeExample}
                  </pre>
                  <p className="mt-1 text-[11px] text-muted-foreground">
                    Maximum 100 samples and 256 KB per request. Use a unique eventId per sample so
                    retries remain idempotent.
                  </p>
                </div>
              </div>
            </Panel>

            <Panel title="Runtime health — last 24 hours">
              {runtimeLoading ? (
                <div className="flex items-center justify-center py-12 text-muted-foreground">
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" /> Loading telemetry…
                </div>
              ) : !runtime || runtime.drift.requests === 0 ? (
                <div className="px-4 py-12 text-center">
                  <Radio className="mx-auto h-7 w-7 text-muted-foreground" />
                  <div className="mt-3 text-sm font-medium">No runtime samples yet</div>
                  <p className="mt-1 text-xs text-muted-foreground">
                    Issue a token and send a batch to start tracking latency and errors.
                  </p>
                </div>
              ) : (
                <div>
                  <div className="grid grid-cols-2 gap-px border-b border-hairline bg-hairline sm:grid-cols-4">
                    {[
                      { label: "Requests", value: runtime.drift.requests.toLocaleString() },
                      { label: "5xx errors", value: runtime.drift.errors.toLocaleString() },
                      { label: "P95 latency", value: `${runtime.drift.p95} ms` },
                      { label: "Avg latency", value: `${runtime.drift.avgLatency.toFixed(1)} ms` },
                    ].map((metric) => (
                      <div key={metric.label} className="bg-surface/60 px-4 py-3">
                        <div className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
                          {metric.label}
                        </div>
                        <div className="mt-1 font-mono text-lg font-semibold">{metric.value}</div>
                      </div>
                    ))}
                  </div>
                  <div className="border-b border-hairline px-4 py-3">
                    <div className="flex items-center gap-2 text-sm">
                      <span
                        className={cn(
                          "h-2 w-2 rounded-full",
                          runtime.drift.status === "breaking"
                            ? "bg-breaking"
                            : runtime.drift.status === "drifting"
                              ? "bg-drift"
                              : runtime.drift.status === "stable"
                                ? "bg-stable"
                                : "bg-muted-foreground",
                        )}
                      />
                      <span className="font-medium capitalize">
                        {runtime.drift.status === "no_data"
                          ? "Collecting baseline"
                          : runtime.drift.status}
                      </span>
                    </div>
                    {runtime.drift.reasons.length > 0 && (
                      <p className="mt-1 text-xs text-muted-foreground">
                        {runtime.drift.reasons.join(" ")}
                      </p>
                    )}
                  </div>
                  <div className="divide-y divide-hairline">
                    {runtime.endpoints.map((endpoint) => (
                      <div
                        key={`${endpoint.method}-${endpoint.path}`}
                        className="grid grid-cols-[1fr_auto] gap-3 px-4 py-2.5 text-xs"
                      >
                        <div className="font-mono">
                          {endpoint.method} {endpoint.path}
                        </div>
                        <div className="font-mono text-muted-foreground">
                          {endpoint.requests} req · {endpoint.p95}ms p95 ·{" "}
                          {(endpoint.errorRate * 100).toFixed(1)}% 5xx
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </Panel>
          </div>
        )}
      </PageBody>

      <Dialog open={uploadOpen} onOpenChange={setUploadOpen}>
        <DialogContent className="sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>Upload new spec version</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="version-label">Version label (optional)</Label>
              <Input
                id="version-label"
                placeholder="2026-08-01"
                value={versionLabel}
                onChange={(e) => setVersionLabel(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="spec-url">Live spec URL (optional)</Label>
              <div className="flex gap-2">
                <Input
                  id="spec-url"
                  placeholder="https://api.example.com/openapi.json"
                  value={specUrl ?? ""}
                  onChange={(e) => setSpecUrl(e.target.value)}
                />
                <button
                  type="button"
                  disabled={saveSpecUrl.isPending}
                  onClick={() => saveSpecUrl.mutate(specUrl ?? "")}
                  className="shrink-0 rounded-lg border border-hairline bg-surface px-3 py-2 text-sm text-muted-foreground hover:text-foreground disabled:opacity-50"
                >
                  Save
                </button>
              </div>
              <p className="text-xs text-muted-foreground">
                Where the live OpenAPI JSON is served. Scheduled checks use this URL on your monitor
                interval when monitoring is configured.
              </p>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="github-repo">GitHub repo (optional)</Label>
              <Input
                id="github-repo"
                placeholder="owner/repo"
                value={githubRepo ?? ""}
                onChange={(e) => setGithubRepo(e.target.value)}
              />
              <p className="text-xs text-muted-foreground">
                With a configured GitHub token, breaking changes can open a documentation pull
                request here.
              </p>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="spec-file">Spec file</Label>
              <Input
                id="spec-file"
                type="file"
                accept=".json,application/json"
                onChange={(e) => void onFile(e.target.files?.[0])}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="spec-text">Or paste JSON OpenAPI</Label>
              <textarea
                id="spec-text"
                value={specText}
                onChange={(e) => setSpecText(e.target.value)}
                rows={12}
                spellCheck={false}
                placeholder='{ "openapi": "3.0.0", "paths": { ... } }'
                className="w-full rounded-lg border border-hairline bg-surface px-3 py-2 font-mono text-xs outline-none focus:ring-1 focus:ring-brand"
              />
            </div>
          </div>
          <DialogFooter>
            <button
              disabled={!specText.trim() || submitMutation.isPending}
              onClick={() => submitMutation.mutate()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-brand px-3 py-2 text-sm font-medium text-brand-foreground disabled:opacity-50"
            >
              {submitMutation.isPending ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Upload className="h-4 w-4" />
              )}
              Analyze &amp; save version
            </button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
