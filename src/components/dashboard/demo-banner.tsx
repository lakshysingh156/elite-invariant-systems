import { useQueryClient } from "@tanstack/react-query";
import { FlaskConical, RotateCcw } from "lucide-react";
import { toast } from "sonner";
import { isDemoSite } from "@/lib/demo-mode";
import { resetDemoStore } from "@/lib/demo/store";

export function DemoBanner() {
  const qc = useQueryClient();
  if (!isDemoSite()) return null;

  return (
    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-hairline bg-surface/70 px-3 py-1.5 font-mono text-[10px] uppercase tracking-[0.16em] text-muted-foreground">
      <span className="inline-flex items-center gap-2">
        <FlaskConical className="h-3 w-3 text-signal" />
        Live demo · sample workspace
        <span className="hidden normal-case tracking-normal text-muted-foreground/70 sm:inline">
          every action runs locally in your browser
        </span>
      </span>
      <button
        onClick={() => {
          resetDemoStore();
          void qc.invalidateQueries();
          toast.success("Demo workspace reset");
        }}
        className="inline-flex items-center gap-1.5 rounded border border-hairline bg-background px-2 py-1 text-[10px] uppercase tracking-[0.12em] transition-colors hover:bg-accent hover:text-foreground"
      >
        <RotateCcw className="h-3 w-3" /> Reset demo
      </button>
    </div>
  );
}
