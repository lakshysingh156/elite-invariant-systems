import { createFileRoute, Link } from "@tanstack/react-router";
import { useMemo, useState, type ReactNode } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useDemoServerFn } from "@/lib/demo/use-demo-server-fn";
import {
  ArrowLeft,
  Sparkles,
  Loader2,
  AlertOctagon,
  Activity,
  GitBranch,
  Wrench,
  CheckCircle2,
  Copy,
  Download,
  Network,
} from "lucide-react";
import { toast } from "sonner";
import { PageBody } from "@/components/dashboard/page-shell";
import { IncidentStatusBadge, StatusBadge } from "@/components/ui-kit/status-badge";
import { getIncidentDetail, updateIncidentStatus } from "@/lib/incidents.functions";
import { affectedDependencies, generateMigrationPlan } from "@/lib/migration-plan";
import { timeAgo, clockUTC } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { IncidentStatus, StatusKind } from "@/types";

export const Route = createFileRoute("/_dashboard/incidents/$incidentId")({
  head: () => ({ meta: [{ title: "Incident — Invariant." }] }),
  component: IncidentDetail,
});

const sevChip: Record<string, string> = {
  critical: "text-breaking bg-breaking/10 border-breaking/40",
  high: "text-drift bg-drift/10 border-drift/40",
  medium: "text-analyzing bg-analyzing/10 border-analyzing/40",
  low: "text-muted-foreground bg-secondary border-hairline",
};

const changeChip: Record<string, string> = {
  breaking: "text-breaking bg-breaking/10",
  risky: "text-drift bg-drift/10",
  safe: "text-stable bg-stable/10",
};

const tabs = [
  { id: "overview", label: "Overview", icon: AlertOctagon },
  { id: "timeline", label: "Timeline", icon: Activity },
  { id: "cause", label: "Root cause", icon: GitBranch },
  { id: "fix", label: "Migration plan", icon: Wrench },
] as const;

function eventStatus(kind: string): StatusKind {
  return kind === "stable" || kind === "drift" || kind === "breaking" || kind === "analyzing"
    ? kind
    : "analyzing";
}

function IncidentDetail() {
  const params = Route.useParams();
  const qc = useQueryClient();
  const [tab, setTab] = useState<(typeof tabs)[number]["id"]>("overview");
  const getFn = useDemoServerFn(getIncidentDetail);
  const updateFn = useDemoServerFn(updateIncidentStatus);

  const { data, isLoading } = useQuery({
    queryKey: ["incident", params.incidentId],
    queryFn: () => getFn({ data: { incidentId: params.incidentId } }),
  });

  const statusMut = useMutation({
    mutationFn: (status: IncidentStatus) =>
      updateFn({ data: { incidentId: params.incidentId, status } }),
    onSuccess: () => {
      toast.success("Status updated");
      qc.invalidateQueries({ queryKey: ["incident", params.incidentId] });
      qc.invalidateQueries({ queryKey: ["incidents"] });
      qc.invalidateQueries({ queryKey: ["dashboard-overview"] });
    },
    onError: (error) => toast.error(error instanceof Error ? error.message : "Failed"),
  });

  const impacted = data ? affectedDependencies(data.dependencies, data.changes) : [];
  const migrationPlan = useMemo(
    () =>
      data
        ? generateMigrationPlan({
            incidentCode: data.incident.code,
            apiName: data.incident.api_name,
            incidentSummary: data.incident.summary,
            openedAt: data.incident.opened_at,
            versionId: data.incident.last_version_id,
            changes: data.changes,
            dependencies: data.dependencies,
          })
        : "",
    [data],
  );

  const copyPlan = async () => {
    try {
      await navigator.clipboard.writeText(migrationPlan);
      toast.success("Migration plan copied");
    } catch {
      toast.error("Clipboard access is unavailable in this browser.");
    }
  };

  const downloadPlan = () => {
    if (!data) return;
    const blob = new Blob([migrationPlan], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `${data.incident.code.toLowerCase()}-migration-plan.md`;
    anchor.click();
    URL.revokeObjectURL(url);
    toast.success("Migration plan downloaded");
  };

  if (isLoading) {
    return (
      <PageBody>
        <div className="flex items-center justify-center py-24 text-muted-foreground">
          <Loader2 className="mr-2 h-4 w-4 animate-spin" /> Loading incident…
        </div>
      </PageBody>
    );
  }

  if (!data) {
    return (
      <PageBody>
        <div className="text-sm text-muted-foreground">Incident not found.</div>
      </PageBody>
    );
  }

  const { incident, events, changes, version } = data;
  const details: Array<[string, ReactNode]> = [
    ["API", incident.api_name],
    ["Evidence version", version?.version ?? "Not linked"],
    ["Severity", incident.severity],
    ["Status", <IncidentStatusBadge key="status" status={incident.status} />],
    ["Assignee", incident.assignee ?? "—"],
    ["Opened", timeAgo(incident.opened_at)],
    ["Updated", timeAgo(incident.updated_at)],
  ];

  return (
    <>
      <div className="border-b border-hairline bg-background/60 px-6 pt-5">
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0">
            <div className="flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.16em] text-muted-foreground">
              <Link
                to="/incidents"
                className="inline-flex items-center gap-1 hover:text-foreground"
              >
                <ArrowLeft className="h-3 w-3" /> incidents
              </Link>
              <span>/</span>
              <span>{incident.code}</span>
            </div>
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <span
                className={cn(
                  "rounded-md border px-2 py-1 font-mono text-[10px] font-semibold uppercase tracking-wider",
                  sevChip[incident.severity],
                )}
              >
                {incident.severity}
              </span>
              <IncidentStatusBadge status={incident.status} />
              <span className="font-mono text-xs text-muted-foreground">
                opened {timeAgo(incident.opened_at)}
                {incident.assignee ? ` · ${incident.assignee}` : ""}
              </span>
            </div>
            <h1 className="mt-2 truncate text-2xl font-semibold tracking-tight">
              {incident.title}
            </h1>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <select
              value={incident.status}
              onChange={(event) => statusMut.mutate(event.target.value as IncidentStatus)}
              className="rounded-lg border border-hairline bg-surface px-3 py-2 text-sm"
            >
              {["detected", "analyzing", "identified", "mitigating", "resolved"].map((status) => (
                <option key={status} value={status}>
                  {status}
                </option>
              ))}
            </select>
            <Link
              to="/copilot"
              className="inline-flex items-center gap-1.5 rounded-lg bg-brand px-3 py-2 text-sm font-medium text-brand-foreground transition-transform hover:scale-[1.02] brand-glow"
            >
              <Sparkles className="h-4 w-4" /> Investigate with Copilot
            </Link>
          </div>
        </div>

        <div className="mt-5 grid grid-cols-2 gap-px overflow-hidden rounded-t-lg border border-b-0 border-hairline bg-hairline sm:grid-cols-4">
          {[
            { l: "Affected services", v: incident.affected_services },
            { l: "Affected endpoints", v: incident.affected_endpoints },
            { l: "Contract changes", v: changes.length },
            { l: "Last update", v: timeAgo(incident.updated_at) },
          ].map((stat) => (
            <div key={stat.l} className="bg-background/60 px-4 py-3">
              <div className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
                {stat.l}
              </div>
              <div className="mt-1 font-mono text-base font-semibold tabular-nums">{stat.v}</div>
            </div>
          ))}
        </div>

        <div className="flex gap-1 overflow-x-auto">
          {tabs.map((item) => (
            <button
              key={item.id}
              onClick={() => setTab(item.id)}
              className={cn(
                "inline-flex items-center gap-1.5 border-b-2 px-3 py-2.5 text-sm transition-colors",
                tab === item.id
                  ? "border-brand text-foreground"
                  : "border-transparent text-muted-foreground hover:text-foreground",
              )}
            >
              <item.icon className="h-3.5 w-3.5" />
              {item.label}
            </button>
          ))}
        </div>
      </div>

      <PageBody className="space-y-5">
        {tab === "overview" && (
          <div className="grid gap-5 lg:grid-cols-[1.6fr_1fr]">
            <div className="space-y-5">
              <div className="rounded-xl border border-hairline bg-surface/60 p-5 elevate">
                <div className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
                  Summary
                </div>
                <p className="mt-2 text-sm leading-relaxed text-foreground/85">
                  {incident.summary ?? "—"}
                </p>
                {incident.root_cause && (
                  <div className="mt-4 rounded-lg border border-breaking/20 bg-breaking/5 p-3">
                    <div className="font-mono text-[10px] uppercase tracking-wider text-breaking/80">
                      Root cause
                    </div>
                    <p className="mt-1 text-sm text-foreground/90">{incident.root_cause}</p>
                  </div>
                )}
              </div>

              <div className="rounded-xl border border-hairline bg-surface/60 elevate">
                <div className="border-b border-hairline px-4 py-3 text-sm font-medium">
                  Contract changes
                </div>
                {changes.length === 0 ? (
                  <div className="px-4 py-6 text-sm text-muted-foreground">
                    No changes recorded.
                  </div>
                ) : (
                  <div className="divide-y divide-hairline">
                    {changes.map((change, index) => (
                      <div
                        key={change.id ?? `${change.target}-${index}`}
                        className="grid grid-cols-[auto_1fr] gap-3 px-4 py-3"
                      >
                        <span
                          className={cn(
                            "h-fit rounded px-1.5 py-0.5 font-mono text-[10px] uppercase",
                            changeChip[change.severity],
                          )}
                        >
                          {change.severity}
                        </span>
                        <div className="min-w-0">
                          <div className="text-sm">{change.summary}</div>
                          <div className="mt-0.5 truncate font-mono text-[11px] text-muted-foreground">
                            {change.method ?? ""} {change.endpoint_path ?? ""} · {change.target}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            <div className="space-y-5">
              <div className="rounded-xl border border-hairline bg-surface/60 elevate">
                <div className="border-b border-hairline px-4 py-3 text-sm font-medium">
                  Details
                </div>
                <dl className="divide-y divide-hairline text-sm">
                  {details.map(([key, value]) => (
                    <div key={key} className="flex items-center justify-between gap-3 px-4 py-2.5">
                      <dt className="shrink-0 text-muted-foreground">{key}</dt>
                      <dd className="truncate text-right font-medium">{value}</dd>
                    </div>
                  ))}
                </dl>
              </div>

              <div className="rounded-xl border border-hairline bg-surface/60 p-4 elevate">
                <div className="flex items-center gap-2 text-sm font-medium">
                  <Network className="h-4 w-4 text-brand" /> Consumer impact
                </div>
                {impacted.length === 0 ? (
                  <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
                    No consumers are mapped to these breaking changes. Add dependencies in the
                    Reliability Graph.
                  </p>
                ) : (
                  <div className="mt-3 space-y-2">
                    {impacted.map((dependency, index) => (
                      <div
                        key={`${dependency.source_service}-${dependency.endpoint_path}-${dependency.method}-${index}`}
                        className="rounded-md bg-background/40 px-3 py-2"
                      >
                        <div className="text-sm font-medium">{dependency.source_service}</div>
                        <div className="font-mono text-[11px] text-muted-foreground">
                          {dependency.method ?? "*"} {dependency.endpoint_path ?? "all endpoints"}
                        </div>
                        {dependency.repository && (
                          <div className="mt-0.5 font-mono text-[10px] text-muted-foreground">
                            {dependency.repository}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {tab === "timeline" && (
          <div className="rounded-xl border border-hairline bg-surface/60 p-5 elevate">
            {events.length === 0 ? (
              <div className="text-sm text-muted-foreground">No events yet.</div>
            ) : (
              events.map((event, index) => (
                <div key={event.id} className="relative flex gap-4 pb-5 last:pb-0">
                  <div className="flex flex-col items-center">
                    <StatusBadge status={eventStatus(event.kind)} label="" className="!px-1.5" />
                    {index < events.length - 1 && <span className="mt-1 w-px flex-1 bg-hairline" />}
                  </div>
                  <div className="pb-1">
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-medium">{event.label}</span>
                      <span className="font-mono text-xs text-muted-foreground">
                        {clockUTC(event.at)}
                      </span>
                    </div>
                    {event.detail && (
                      <div className="mt-0.5 font-mono text-xs text-muted-foreground">
                        {event.detail}
                      </div>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        )}

        {tab === "cause" && (
          <div className="space-y-4">
            <div className="rounded-xl border border-hairline bg-surface/60 p-5 elevate">
              <div className="font-mono text-[10px] uppercase tracking-wider text-analyzing">
                root cause
              </div>
              <p className="mt-2 text-sm leading-relaxed text-foreground/90">
                {incident.root_cause ??
                  "Root cause analysis pending. Ask Copilot to review the linked contract evidence and dependency map."}
              </p>
            </div>
            {changes.slice(0, 6).map((change, index) => (
              <div
                key={change.id ?? `${change.target}-${index}`}
                className="rounded-xl border border-hairline bg-surface/60 p-4 font-mono text-xs elevate"
              >
                <div className="mb-2 text-muted-foreground">
                  {change.method ?? ""} {change.endpoint_path ?? ""} · {change.target}
                </div>
                {change.before_snippet && (
                  <div className="whitespace-pre-wrap text-breaking/90">
                    - {change.before_snippet}
                  </div>
                )}
                {change.after_snippet && (
                  <div className="whitespace-pre-wrap text-signal/90">+ {change.after_snippet}</div>
                )}
                <div className="mt-1 text-muted-foreground/70">{change.summary}</div>
              </div>
            ))}
          </div>
        )}

        {tab === "fix" && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-signal/30 bg-signal/[0.04] p-4 elevate">
              <div>
                <div className="flex items-center gap-2 font-mono text-[10px] uppercase tracking-wider text-signal">
                  <CheckCircle2 className="h-3.5 w-3.5" /> evidence-linked migration plan
                </div>
                <p className="mt-1 text-xs text-muted-foreground">
                  Built from this incident's contract changes and mapped consumers. Review before
                  applying.
                </p>
              </div>
              <div className="flex gap-2">
                <button
                  onClick={copyPlan}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-hairline bg-surface px-3 py-2 text-xs hover:bg-secondary"
                >
                  <Copy className="h-3.5 w-3.5" /> Copy
                </button>
                <button
                  onClick={downloadPlan}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-hairline bg-surface px-3 py-2 text-xs hover:bg-secondary"
                >
                  <Download className="h-3.5 w-3.5" /> Download
                </button>
              </div>
            </div>
            <pre className="max-h-[60vh] overflow-auto rounded-xl border border-hairline bg-surface p-5 font-mono text-xs leading-relaxed text-foreground/85">
              {migrationPlan}
            </pre>
            <button
              onClick={() => statusMut.mutate("resolved")}
              disabled={statusMut.isPending || incident.status === "resolved"}
              className="inline-flex items-center gap-1.5 rounded-lg bg-brand px-4 py-2 text-sm font-medium text-brand-foreground brand-glow disabled:opacity-70"
            >
              {statusMut.isPending && <Loader2 className="h-4 w-4 animate-spin" />}
              Mark resolved
            </button>
          </div>
        )}
      </PageBody>
    </>
  );
}
