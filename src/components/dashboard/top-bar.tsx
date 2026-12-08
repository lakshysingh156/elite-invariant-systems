import { Link } from "@tanstack/react-router";
import { Search, Bell, Building2 } from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { useDemoServerFn } from "@/lib/demo/use-demo-server-fn";
import { SidebarTrigger } from "@/components/ui/sidebar";
import { ThemeToggle } from "@/components/theme-toggle";
import { getCurrentWorkspace } from "@/lib/apis.functions";
import { getDashboardOverview } from "@/lib/dashboard.functions";

export function TopBar({ onOpenPalette }: { onOpenPalette: () => void }) {
  const workspaceFn = useDemoServerFn(getCurrentWorkspace);
  const dashboardFn = useDemoServerFn(getDashboardOverview);
  const { data: workspace } = useQuery({
    queryKey: ["current-workspace"],
    queryFn: () => workspaceFn(),
  });
  const { data: dashboard } = useQuery({
    queryKey: ["dashboard-overview"],
    queryFn: () => dashboardFn(),
  });

  const workspaceName = workspace?.name ?? "Workspace";
  const workspaceInitials =
    workspaceName
      .split(/\s+/)
      .map((part) => part[0])
      .join("")
      .slice(0, 2)
      .toUpperCase() || "W";
  const activeIncidents = dashboard?.stats.openIncidents ?? 0;
  const apiCount = dashboard?.stats.apiCount ?? 0;
  const avgGenome = dashboard?.stats.avgGenome ?? 0;

  return (
    <header className="sticky top-0 z-30 flex h-14 items-center gap-2 border-b border-hairline bg-background/85 px-3 backdrop-blur-xl">
      <SidebarTrigger className="text-muted-foreground" />
      <div className="mx-1 h-5 w-px bg-hairline" />

      <Link
        to="/settings"
        className="flex h-8 max-w-48 items-center gap-1.5 rounded-md border border-hairline bg-surface/60 px-2.5 text-xs font-medium text-foreground/90 transition-colors hover:bg-surface"
        title="Workspace settings"
      >
        <Building2 className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
        <span className="truncate">{workspaceName}</span>
      </Link>

      <button
        onClick={onOpenPalette}
        className="ml-1 flex h-8 min-w-0 flex-1 items-center gap-2 rounded-md border border-hairline bg-surface/60 px-2.5 text-xs text-muted-foreground transition-colors hover:bg-surface md:max-w-md"
      >
        <Search className="h-3.5 w-3.5 shrink-0" />
        <span className="truncate">Search APIs, incidents, changes, endpoints…</span>
        <kbd className="ml-auto hidden rounded border border-hairline bg-background px-1.5 py-0.5 font-mono text-[10px] sm:inline">
          ⌘K
        </kbd>
      </button>

      <div className="ml-auto flex items-center gap-2">
        <ThemeToggle />
        <div className="hidden items-center gap-3 rounded-md border border-hairline bg-surface/60 px-2.5 py-1 font-mono text-[11px] text-muted-foreground md:flex">
          <span>
            <span className="text-foreground">{avgGenome}</span> avg genome
          </span>
          <span className="h-3 w-px bg-hairline" />
          <span>
            <span className="text-foreground">{apiCount}</span> APIs
          </span>
          <span className="h-3 w-px bg-hairline" />
          <span className="inline-flex items-center gap-1.5">
            <span
              className={
                activeIncidents > 0
                  ? "h-1.5 w-1.5 rounded-full bg-breaking"
                  : "h-1.5 w-1.5 rounded-full bg-stable"
              }
            />
            <span className="text-foreground">{activeIncidents}</span> active
          </span>
        </div>

        <Link
          to="/incidents"
          className="relative grid h-8 w-8 place-items-center rounded-md text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
          aria-label="Open incidents"
        >
          <Bell className="h-4 w-4" />
          {activeIncidents > 0 && (
            <span className="absolute right-1.5 top-1.5 h-1.5 w-1.5 rounded-full bg-breaking live-dot" />
          )}
        </Link>

        <Link
          to="/settings"
          className="grid h-7 w-7 place-items-center rounded-full bg-brand/15 font-mono text-[10px] font-semibold text-brand ring-1 ring-inset ring-brand/30"
          title={workspaceName}
        >
          {workspaceInitials}
        </Link>
      </div>
    </header>
  );
}
