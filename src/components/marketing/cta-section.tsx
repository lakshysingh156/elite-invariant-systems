import { motion } from "motion/react";
import { Link } from "@tanstack/react-router";
import { ArrowRight } from "lucide-react";
import { inViewProps, EASE } from "@/lib/motion";
import { isDemoSite } from "@/lib/demo-mode";

export function CtaSection() {
  const demo = isDemoSite();
  return (
    <section className="relative py-24 sm:py-32">
      <div className="mx-auto max-w-4xl px-6">
        <motion.div
          {...inViewProps}
          transition={{ duration: 0.6, ease: EASE }}
          className="relative overflow-hidden rounded-3xl border border-hairline bg-surface/60 px-8 py-16 text-center"
        >
          <div className="absolute inset-0 grid-backdrop opacity-30" />
          <div className="absolute -inset-x-20 -top-32 h-64 bg-[radial-gradient(ellipse_at_center,var(--brand),transparent_60%)] opacity-[0.12]" />
          <div className="relative">
            <h2 className="mx-auto max-w-xl text-balance text-4xl font-bold tracking-[-0.02em] sm:text-5xl">
              Stop finding out from production.
            </h2>
            <p className="mx-auto mt-4 max-w-md text-sm text-muted-foreground">
              Register an API, upload its OpenAPI contract, and map its consumers. Turn the next
              breaking change into evidence your team can act on.
            </p>
            <div className="mt-8 flex flex-wrap justify-center gap-3">
              <Link
                to={demo ? "/dashboard" : "/auth"}
                className="group inline-flex items-center gap-2 rounded-full bg-brand px-5 py-2.5 text-sm font-medium text-brand-foreground transition-transform hover:scale-[1.03] active:scale-95 brand-glow"
              >
                {demo ? "Open the live demo" : "Get started free"}
                <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
              </Link>
              {demo ? (
                <a
                  href="https://github.com/lakshysingh156/elite-invariant-systems"
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center rounded-full border border-hairline bg-background/40 px-5 py-2.5 text-sm font-medium text-foreground backdrop-blur transition-colors hover:bg-secondary"
                >
                  View source
                </a>
              ) : (
                <Link
                  to="/dashboard"
                  className="inline-flex items-center rounded-full border border-hairline bg-background/40 px-5 py-2.5 text-sm font-medium text-foreground backdrop-blur transition-colors hover:bg-secondary"
                >
                  Open dashboard
                </Link>
              )}
            </div>
          </div>
        </motion.div>
      </div>
    </section>
  );
}
