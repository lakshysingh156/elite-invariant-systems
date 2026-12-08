import { motion } from "motion/react";
import { Check } from "lucide-react";
import { Link } from "@tanstack/react-router";
import { Eyebrow } from "./eyebrow";
import { EASE } from "@/lib/motion";
import { isDemoSite } from "@/lib/demo-mode";

const included = [
  "Semantic OpenAPI versioning and contract history",
  "Atomic, idempotent snapshot persistence",
  "Consumer dependency mapping and blast radius",
  "Incident evidence and Markdown migration plans",
  "Revocable runtime ingestion and drift analysis",
  "Optional GitHub documentation PRs and AI analyst",
];

export function Pricing() {
  const demo = isDemoSite();
  return (
    <section id="pricing" className="relative py-24 sm:py-32">
      <div className="mx-auto max-w-3xl px-6">
        <div className="text-center">
          <Eyebrow>Early access</Eyebrow>
          <h2 className="mt-5 text-balance text-4xl font-bold tracking-[-0.02em] sm:text-5xl">
            Start with the full product.
          </h2>
          <p className="mx-auto mt-4 max-w-lg text-sm text-muted-foreground">
            Invariant is in early access. Billing and commercial quotas are not enabled yet, so
            preview workspaces can evaluate every shipped capability.
          </p>
        </div>

        <motion.div
          initial={{ opacity: 0, y: 24 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, margin: "-60px" }}
          transition={{ duration: 0.5, ease: EASE }}
          className="mt-12 rounded-2xl border border-brand/40 bg-surface-raised p-6 shadow-[0_0_60px_-20px_var(--brand)] sm:p-8"
        >
          <div className="flex flex-wrap items-end justify-between gap-4 border-b border-hairline pb-6">
            <div>
              <div className="font-mono text-sm uppercase tracking-wider text-brand">Preview</div>
              <h3 className="mt-2 text-2xl font-semibold">Complete workspace</h3>
            </div>
            <div className="flex items-end gap-1">
              <span className="text-4xl font-bold tracking-tight">$0</span>
              <span className="mb-1 text-sm text-muted-foreground">during preview</span>
            </div>
          </div>
          <ul className="mt-6 grid gap-3 sm:grid-cols-2">
            {included.map((feature) => (
              <li key={feature} className="flex items-start gap-2.5 text-sm text-foreground/90">
                <Check className="mt-0.5 h-4 w-4 shrink-0 text-stable" strokeWidth={2.5} />
                {feature}
              </li>
            ))}
          </ul>
          <Link
            to={demo ? "/dashboard" : "/auth"}
            className="mt-7 inline-flex w-full items-center justify-center rounded-full bg-brand px-4 py-2.5 text-sm font-medium text-brand-foreground brand-glow transition-transform hover:scale-[1.01]"
          >
            {demo ? "Open the demo workspace" : "Start a preview workspace"}
          </Link>
          <p className="mt-3 text-center text-[11px] text-muted-foreground">
            {demo
              ? "The hosted demo runs entirely in your browser with sample data."
              : "Bring your own Supabase project and optional integration credentials."}
          </p>
        </motion.div>
      </div>
    </section>
  );
}
