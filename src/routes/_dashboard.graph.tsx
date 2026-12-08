import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useDemoServerFn } from "@/lib/demo/use-demo-server-fn";
import { motion, AnimatePresence } from "motion/react";
import { Zap, X, Crosshair, Loader2, Boxes, Plus, Trash2, Pencil } from "lucide-react";
import { toast } from "sonner";
import { PageHeader } from "@/components/dashboard/page-shell";
import { StatusBadge } from "@/components/ui-kit/status-badge";
import { GenomeRing } from "@/components/ui-kit/metrics";
import { ForceGraph } from "@/components/graph/force-graph";
import {
  deleteDependency,
  getReliabilityGraph,
  listDependencies,
  upsertDependency,
} from "@/lib/graph.functions";
import { listApis } from "@/lib/apis.functions";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { GraphNode } from "@/types";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_dashboard/graph")({
  head: () => ({ meta: [{ title: "Reliability Graph — Invariant." }] }),
  component: GraphPage,
});

const METHODS = ["GET", "POST", "PUT", "PATCH", "DELETE", "HEAD", "OPTIONS"] as const;
type Method = (typeof METHODS)[number];
const EMPTY_FORM = {
  sourceService: "",
  targetApiId: "",
  endpointPath: "",
  method: "" as Method | "",
  weight: "1",
  repository: "",
  notes: "",
};

function GraphPage() {
  const [selected, setSelected] = useState<GraphNode | null>(null);
  const [trace, setTrace] = useState<string | null>(null);
  const [dependenciesOpen, setDependenciesOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | undefined>();
  const [form, setForm] = useState(EMPTY_FORM);
  const qc = useQueryClient();
  const graphFn = useDemoServerFn(getReliabilityGraph);
  const apisFn = useDemoServerFn(listApis);
  const dependenciesFn = useDemoServerFn(listDependencies);
  const upsertFn = useDemoServerFn(upsertDependency);
  const deleteFn = useDemoServerFn(deleteDependency);

  const { data, isLoading } = useQuery({
    queryKey: ["reliability-graph"],
    queryFn: () => graphFn(),
  });
  const { data: apis = [] } = useQuery({
    queryKey: ["apis"],
    queryFn: () => apisFn(),
    enabled: dependenciesOpen,
  });
  const { data: dependencies = [], isLoading: dependenciesLoading } = useQuery({
    queryKey: ["dependencies"],
    queryFn: () => dependenciesFn(),
    enabled: dependenciesOpen,
  });

  const refreshGraph = () => {
    qc.invalidateQueries({ queryKey: ["reliability-graph"] });
    qc.invalidateQueries({ queryKey: ["dependencies"] });
    qc.invalidateQueries({ queryKey: ["dashboard-overview"] });
  };

  const saveMutation = useMutation({
    mutationFn: () =>
      upsertFn({
        data: {
          dependencyId: editingId,
          sourceService: form.sourceService,
          targetApiId: form.targetApiId,
          endpointPath: form.endpointPath || null,
          method: form.method || null,
          weight: Number(form.weight),
          repository: form.repository || null,
          notes: form.notes || null,
        },
      }),
    onSuccess: () => {
      toast.success(editingId ? "Dependency updated" : "Dependency mapped");
      setForm(EMPTY_FORM);
      setEditingId(undefined);
      refreshGraph();
    },
    onError: (error) =>
      toast.error(error instanceof Error ? error.message : "Failed to save dependency"),
  });

  const deleteMutation = useMutation({
    mutationFn: (dependencyId: string) => deleteFn({ data: { dependencyId } }),
    onSuccess: () => {
      toast.success("Dependency removed");
      if (editingId) {
        setEditingId(undefined);
        setForm(EMPTY_FORM);
      }
      refreshGraph();
    },
    onError: (error) =>
      toast.error(error instanceof Error ? error.message : "Failed to remove dependency"),
  });

  const highlight = trace && data?.blast ? data.blast[trace] : undefined;
  const traceSources = data ? data.nodes.filter((node) => data.blast[node.id]).slice(0, 6) : [];

  const editDependency = (dependency: (typeof dependencies)[number]) => {
    setEditingId(dependency.id);
    setForm({
      sourceService: dependency.source_service,
      targetApiId: dependency.target_api_id,
      endpointPath: dependency.endpoint_path ?? "",
      method: (dependency.method ?? "") as Method | "",
      weight: String(dependency.weight),
      repository: dependency.repository ?? "",
      notes: dependency.notes ?? "",
    });
  };

  return (
    <>
      <PageHeader
        title="Reliability Graph"
        description="Map service consumers to APIs and trace the consumers exposed to recorded breaking changes."
        actions={
          <button
            onClick={() => setDependenciesOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-brand px-3 py-2 text-sm font-medium text-brand-foreground transition-transform hover:scale-[1.02]"
          >
            <Plus className="h-4 w-4" /> Map dependency
          </button>
        }
      />
      <div className="relative flex h-[calc(100vh-8.5rem)]">
        <div className="relative flex-1 overflow-hidden bg-background">
          <div className="absolute inset-0 grid-backdrop opacity-25" />

          {isLoading && (
            <div className="absolute inset-0 flex items-center justify-center text-muted-foreground">
              <Loader2 className="mr-2 h-4 w-4 animate-spin" /> Loading graph…
            </div>
          )}

          {!isLoading && data && data.nodes.length === 0 && (
            <div className="absolute inset-0 flex items-center justify-center">
              <div className="max-w-md rounded-xl border border-hairline bg-surface/60 p-6 text-center">
                <Boxes className="mx-auto h-8 w-8 text-muted-foreground" />
                <h3 className="mt-3 text-lg font-semibold">No APIs or dependencies yet</h3>
                <p className="mt-1 text-sm text-muted-foreground">
                  Register an API, then map the services that consume it to build your blast-radius
                  graph.
                </p>
                <button
                  onClick={() => setDependenciesOpen(true)}
                  className="mt-5 inline-flex items-center gap-1.5 rounded-lg bg-brand px-4 py-2 text-sm font-medium text-brand-foreground"
                >
                  <Plus className="h-4 w-4" /> Map your first dependency
                </button>
              </div>
            </div>
          )}

          {data && traceSources.length > 0 && (
            <div className="absolute left-4 top-4 z-10 flex flex-col gap-2">
              <div className="rounded-lg border border-hairline bg-background/80 p-2 backdrop-blur">
                <div className="mb-1.5 flex items-center gap-1.5 px-1 font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
                  <Crosshair className="h-3 w-3" /> Trace blast radius
                </div>
                <div className="flex flex-col gap-1">
                  {traceSources.map((source) => (
                    <button
                      key={source.id}
                      onClick={() =>
                        setTrace((current) => (current === source.id ? null : source.id))
                      }
                      className={cn(
                        "flex items-center gap-2 rounded-md px-2 py-1.5 text-left font-mono text-xs transition-colors",
                        trace === source.id
                          ? "bg-secondary text-foreground"
                          : "text-muted-foreground hover:bg-secondary/60",
                      )}
                    >
                      <span
                        className={cn(
                          "h-2 w-2 rounded-full",
                          source.status === "breaking"
                            ? "bg-breaking"
                            : source.status === "drifting"
                              ? "bg-drift"
                              : "bg-stable",
                        )}
                      />
                      {source.label}
                      {trace === source.id && <Zap className="ml-auto h-3 w-3 text-brand" />}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          <div className="absolute bottom-4 left-4 z-10 flex gap-4 rounded-lg border border-hairline bg-background/70 px-3 py-2 font-mono text-[11px] text-muted-foreground backdrop-blur">
            {[
              ["breaking", "bg-breaking"],
              ["drifting", "bg-drift"],
              ["stable", "bg-stable"],
              ["analyzing", "bg-analyzing"],
            ].map(([label, color]) => (
              <span key={label} className="inline-flex items-center gap-1.5">
                <span className={cn("h-2 w-2 rounded-full", color)} /> {label}
              </span>
            ))}
          </div>

          {data && data.nodes.length > 0 && (
            <ForceGraph
              nodes={data.nodes}
              edges={data.edges}
              highlight={highlight}
              selectedId={selected?.id}
              onSelect={setSelected}
              className="h-full w-full"
            />
          )}
        </div>

        <AnimatePresence>
          {selected && data && (
            <motion.aside
              initial={{ x: 40, opacity: 0 }}
              animate={{ x: 0, opacity: 1 }}
              exit={{ x: 40, opacity: 0 }}
              transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
              className="w-80 shrink-0 border-l border-hairline bg-surface/60 p-5"
            >
              <div className="flex items-start justify-between">
                <div>
                  <div className="font-mono text-[11px] uppercase tracking-wider text-muted-foreground">
                    {selected.type}
                  </div>
                  <h3 className="mt-1 font-mono text-lg font-semibold">{selected.label}</h3>
                </div>
                <button
                  onClick={() => setSelected(null)}
                  className="grid h-7 w-7 place-items-center rounded-md text-muted-foreground hover:bg-secondary"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="mt-5 flex items-center gap-4 rounded-lg border border-hairline bg-background/40 p-4">
                <GenomeRing score={selected.health} size={52} stroke={4} />
                <div>
                  <StatusBadge status={selected.status} pulse={selected.status !== "stable"} />
                  <div className="mt-2 font-mono text-xs text-muted-foreground">health score</div>
                </div>
              </div>

              <div className="mt-4 space-y-2">
                <div className="font-mono text-[11px] uppercase tracking-wider text-muted-foreground">
                  Direct connections
                </div>
                {data.edges
                  .filter((edge) => edge.source === selected.id || edge.target === selected.id)
                  .map((edge) => {
                    const other = edge.source === selected.id ? edge.target : edge.source;
                    const node = data.nodes.find((item) => item.id === other);
                    return (
                      <div
                        key={edge.id ?? `${edge.source}-${edge.target}`}
                        className="rounded-md bg-background/40 px-2.5 py-2 font-mono text-xs"
                      >
                        <div className="flex items-center gap-2">
                          <span
                            className={cn(
                              "h-1.5 w-1.5 rounded-full",
                              node?.status === "breaking"
                                ? "bg-breaking"
                                : node?.status === "drifting"
                                  ? "bg-drift"
                                  : "bg-stable",
                            )}
                          />
                          {node?.label}
                          <span className="ml-auto text-muted-foreground">×{edge.weight}</span>
                        </div>
                        {(edge.method || edge.endpointPath) && (
                          <div className="mt-1 pl-3.5 text-[10px] text-muted-foreground">
                            {edge.method ?? "*"} {edge.endpointPath ?? "all endpoints"}
                          </div>
                        )}
                      </div>
                    );
                  })}
              </div>

              {data.blast[selected.id] && (
                <button
                  onClick={() => setTrace(selected.id)}
                  className="mt-5 flex w-full items-center justify-center gap-2 rounded-lg bg-brand px-3 py-2 text-sm font-medium text-brand-foreground transition-transform hover:scale-[1.02] brand-glow"
                >
                  <Zap className="h-4 w-4" /> Show blast radius
                </button>
              )}
            </motion.aside>
          )}
        </AnimatePresence>
      </div>

      <Dialog
        open={dependenciesOpen}
        onOpenChange={(open) => {
          setDependenciesOpen(open);
          if (!open) {
            setEditingId(undefined);
            setForm(EMPTY_FORM);
          }
        }}
      >
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>{editingId ? "Edit dependency" : "Map a service dependency"}</DialogTitle>
          </DialogHeader>
          <form
            className="grid gap-3 sm:grid-cols-2"
            onSubmit={(event) => {
              event.preventDefault();
              saveMutation.mutate();
            }}
          >
            <div>
              <Label htmlFor="source-service">Consumer service</Label>
              <Input
                id="source-service"
                value={form.sourceService}
                onChange={(event) => setForm({ ...form, sourceService: event.target.value })}
                placeholder="Checkout API"
                required
              />
            </div>
            <div>
              <Label htmlFor="target-api">Target API</Label>
              <select
                id="target-api"
                value={form.targetApiId}
                onChange={(event) => setForm({ ...form, targetApiId: event.target.value })}
                className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
                required
              >
                <option value="">Select an API</option>
                {apis.map((api) => (
                  <option key={api.id} value={api.id}>
                    {api.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <Label htmlFor="endpoint-path">Endpoint path (optional)</Label>
              <Input
                id="endpoint-path"
                value={form.endpointPath}
                onChange={(event) => setForm({ ...form, endpointPath: event.target.value })}
                placeholder="/orders"
              />
            </div>
            <div>
              <Label htmlFor="method">Method (optional)</Label>
              <select
                id="method"
                value={form.method}
                onChange={(event) =>
                  setForm({ ...form, method: event.target.value as Method | "" })
                }
                className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
              >
                <option value="">All methods</option>
                {METHODS.map((method) => (
                  <option key={method}>{method}</option>
                ))}
              </select>
            </div>
            <div>
              <Label htmlFor="repository">Consumer repository (optional)</Label>
              <Input
                id="repository"
                value={form.repository}
                onChange={(event) => setForm({ ...form, repository: event.target.value })}
                placeholder="acme/checkout"
              />
            </div>
            <div>
              <Label htmlFor="weight">Impact weight</Label>
              <Input
                id="weight"
                type="number"
                min={1}
                max={50}
                value={form.weight}
                onChange={(event) => setForm({ ...form, weight: event.target.value })}
                required
              />
            </div>
            <div className="sm:col-span-2">
              <Label htmlFor="notes">Notes (optional)</Label>
              <Input
                id="notes"
                value={form.notes}
                onChange={(event) => setForm({ ...form, notes: event.target.value })}
                placeholder="Critical checkout path"
              />
            </div>
            <div className="flex justify-end gap-2 sm:col-span-2">
              {editingId && (
                <button
                  type="button"
                  onClick={() => {
                    setEditingId(undefined);
                    setForm(EMPTY_FORM);
                  }}
                  className="rounded-lg border border-hairline px-3 py-2 text-sm"
                >
                  Cancel
                </button>
              )}
              <button
                type="submit"
                disabled={saveMutation.isPending || !form.targetApiId}
                className="inline-flex items-center gap-1.5 rounded-lg bg-brand px-4 py-2 text-sm font-medium text-brand-foreground disabled:opacity-60"
              >
                {saveMutation.isPending && <Loader2 className="h-4 w-4 animate-spin" />}
                {editingId ? "Save changes" : "Map dependency"}
              </button>
            </div>
          </form>

          <div className="mt-5 border-t border-hairline pt-4">
            <div className="mb-2 font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
              Mapped dependencies
            </div>
            {dependenciesLoading ? (
              <div className="py-4 text-sm text-muted-foreground">Loading dependencies…</div>
            ) : dependencies.length === 0 ? (
              <div className="py-4 text-sm text-muted-foreground">No dependencies mapped yet.</div>
            ) : (
              <div className="max-h-64 space-y-2 overflow-auto">
                {dependencies.map((dependency) => (
                  <div
                    key={dependency.id}
                    className="flex items-center gap-2 rounded-md bg-background/40 px-3 py-2"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-sm font-medium">
                        {dependency.source_service}{" "}
                        <span className="text-muted-foreground">→ {dependency.api_name}</span>
                      </div>
                      <div className="font-mono text-[10px] text-muted-foreground">
                        {dependency.method ?? "*"} {dependency.endpoint_path ?? "all endpoints"}
                      </div>
                    </div>
                    <button
                      onClick={() => editDependency(dependency)}
                      className="grid h-7 w-7 place-items-center rounded text-muted-foreground hover:bg-secondary hover:text-foreground"
                      aria-label="Edit dependency"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </button>
                    <button
                      onClick={() => deleteMutation.mutate(dependency.id)}
                      disabled={deleteMutation.isPending}
                      className="grid h-7 w-7 place-items-center rounded text-muted-foreground hover:bg-breaking/10 hover:text-breaking"
                      aria-label="Delete dependency"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
