import { Link } from "@tanstack/react-router";
import { motion, type Variants } from "motion/react";
import { ArrowRight, BookText } from "lucide-react";
import { Eyebrow } from "./eyebrow";
import { TopologyField } from "./topology-field";
import { fadeUp as fade } from "@/lib/motion";
import { isDemoSite } from "@/lib/demo-mode";
import { usePrefersReducedMotion } from "@/lib/use-reduced-motion";

const headlineLine: Variants = {
  hidden: { y: "115%", opacity: 0 },
  show: (i: number) => ({
    y: "0%",
    opacity: 1,
    transition: { delay: 0.12 + i * 0.11, duration: 0.72, ease: [0.16, 1, 0.3, 1] },
  }),
};

const workflow = [
  { step: "01", title: "Detect", detail: "semantic contract drift" },
  { step: "02", title: "Trace", detail: "affected consumers" },
  { step: "03", title: "Review", detail: "migration evidence" },
];

export function Hero() {
  const reduceMotion = usePrefersReducedMotion();
  const demo = isDemoSite();

  return (
    <section className="relative overflow-hidden pt-36 pb-28 sm:pt-44 sm:pb-36">
      <div className="pointer-events-none absolute inset-0">
        <TopologyField className="h-full w-full opacity-60 dark:opacity-90" />
        <div className="absolute inset-0 grid-backdrop opacity-20 dark:opacity-30" />

        <motion.div
          className="absolute left-1/2 top-[38%] h-[560px] w-[560px] -translate-x-1/2 -translate-y-1/2 rounded-full border border-dashed border-brand/15"
          animate={reduceMotion ? undefined : { rotate: 360 }}
          transition={{ duration: 80, ease: "linear", repeat: Infinity }}
        >
          <span className="absolute left-1/2 top-[-3px] h-1.5 w-1.5 -translate-x-1/2 rounded-full bg-brand shadow-[0_0_16px_var(--brand)]" />
          <span className="absolute bottom-[12%] right-[12%] h-1 w-1 rounded-full bg-signal shadow-[0_0_12px_var(--signal)]" />
        </motion.div>

        <motion.div
          className="absolute left-1/2 top-[38%] h-[520px] w-[520px] -translate-x-1/2 -translate-y-1/2 rounded-full"
          style={{
            background:
              "radial-gradient(circle, color-mix(in oklab, var(--signal) 14%, transparent), transparent 62%)",
          }}
          animate={
            reduceMotion ? undefined : { opacity: [0.45, 0.75, 0.45], scale: [0.96, 1.04, 0.96] }
          }
          transition={{ duration: 9, ease: "easeInOut", repeat: Infinity }}
        />
        <div className="absolute inset-0 bg-gradient-to-b from-background/50 via-background/20 to-background" />
        <div className="absolute inset-x-0 top-0 h-40 bg-gradient-to-b from-background to-transparent" />
      </div>

      <div className="relative mx-auto max-w-4xl px-6 text-center">
        <motion.div variants={fade} custom={0} initial="hidden" animate="show">
          <Eyebrow>API contract &amp; runtime reliability</Eyebrow>
        </motion.div>

        <motion.h1
          initial="hidden"
          animate="show"
          className="mt-6 text-balance text-5xl font-bold leading-[0.98] tracking-[-0.035em] text-foreground sm:text-6xl md:text-7xl"
        >
          <span className="block overflow-hidden pb-1">
            <motion.span variants={headlineLine} custom={0} className="block">
              Your APIs evolve.
            </motion.span>
          </span>
          <span className="block overflow-hidden pb-1">
            <motion.span variants={headlineLine} custom={1} className="block text-foreground-dim">
              Invariant shows you
            </motion.span>
          </span>
          <span className="relative block overflow-hidden pb-3">
            <motion.span variants={headlineLine} custom={2} className="block">
              what could break.
            </motion.span>
            <motion.span
              className="absolute inset-x-0 bottom-0 mx-auto h-px w-2/3 bg-gradient-to-r from-transparent via-brand/70 to-transparent"
              initial={reduceMotion ? false : { scaleX: 0, opacity: 0 }}
              animate={{ scaleX: 1, opacity: 1 }}
              transition={{ delay: 0.72, duration: 0.9, ease: [0.16, 1, 0.3, 1] }}
            />
          </span>
        </motion.h1>

        <motion.p
          variants={fade}
          custom={2}
          initial="hidden"
          animate="show"
          className="mx-auto mt-7 max-w-xl text-balance text-base leading-relaxed text-muted-foreground sm:text-lg"
        >
          Compare OpenAPI contracts, analyze runtime latency and errors, and map the consumers that
          could be affected by a breaking change — with evidence your team can review and act on.
        </motion.p>

        <motion.div
          variants={fade}
          custom={3}
          initial="hidden"
          animate="show"
          className="mt-9 flex flex-wrap items-center justify-center gap-3"
        >
          <Link
            to={demo ? "/dashboard" : "/auth"}
            className="group inline-flex items-center gap-2 rounded-full bg-brand px-5 py-2.5 text-sm font-semibold text-brand-foreground transition-transform hover:scale-[1.03] active:scale-95 brand-glow"
          >
            {demo ? "Explore the live demo" : "Get started"}
            <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
          </Link>
          {demo ? (
            <a
              href="#how"
              className="inline-flex items-center gap-2 rounded-full border border-hairline bg-surface/60 px-5 py-2.5 text-sm font-medium text-foreground backdrop-blur transition-colors hover:bg-surface"
            >
              <BookText className="h-4 w-4" />
              See how it works
            </a>
          ) : (
            <Link
              to="/dashboard"
              className="inline-flex items-center gap-2 rounded-full border border-hairline bg-surface/60 px-5 py-2.5 text-sm font-medium text-foreground backdrop-blur transition-colors hover:bg-surface"
            >
              <BookText className="h-4 w-4" />
              Open dashboard
            </Link>
          )}
        </motion.div>

        <motion.div
          variants={fade}
          custom={4}
          initial="hidden"
          animate="show"
          className="mx-auto mt-12 grid max-w-2xl grid-cols-3 overflow-hidden rounded-2xl border border-hairline bg-surface/50 text-left backdrop-blur-xl"
          role="list"
          aria-label="Invariant workflow"
        >
          {workflow.map((item, i) => (
            <motion.div
              key={item.step}
              variants={fade}
              custom={4 + i}
              className="group relative px-3 py-4 transition-colors hover:bg-surface-raised/70 sm:px-5"
              role="listitem"
            >
              <div className="flex items-center justify-between font-mono text-[10px] uppercase tracking-[0.18em] text-muted-foreground">
                <span>{item.step}</span>
                <span className="h-1 w-1 rounded-full bg-signal live-dot" />
              </div>
              <div className="mt-2 text-sm font-semibold text-foreground">{item.title}</div>
              <div className="mt-0.5 text-[11px] leading-relaxed text-muted-foreground">
                {item.detail}
              </div>
              {i < workflow.length - 1 && (
                <ArrowRight className="absolute -right-2 top-1/2 z-10 h-3.5 w-3.5 -translate-y-1/2 rounded-full bg-background p-0.5 text-muted-foreground" />
              )}
            </motion.div>
          ))}
        </motion.div>

        <motion.p
          variants={fade}
          custom={7}
          initial="hidden"
          animate="show"
          className="mt-5 font-mono text-[11px] text-muted-foreground"
        >
          Semantic diff, not string diff · Bring your own Supabase
        </motion.p>
      </div>
    </section>
  );
}
