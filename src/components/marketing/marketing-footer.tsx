import { Link } from "@tanstack/react-router";
import { Wordmark } from "@/components/brand/wordmark";
import { isDemoSite } from "@/lib/demo-mode";

const productLinks = [
  { label: "Features", href: "#features" },
  { label: "How it works", href: "#how" },
  { label: "Architecture", href: "#architecture" },
  { label: "Pricing", href: "#pricing" },
];

export function MarketingFooter() {
  return (
    <footer className="border-t border-hairline bg-surface/40">
      <div className="mx-auto grid max-w-6xl gap-10 px-6 py-16 md:grid-cols-[1.4fr_1fr_1fr]">
        <div>
          <Wordmark />
          <p className="mt-4 max-w-xs text-sm leading-relaxed text-muted-foreground">
            API contract and runtime reliability, with dependency impact and reviewable migration
            evidence in one workspace.
          </p>
          <div className="mt-5 flex items-center gap-2 font-mono text-xs text-muted-foreground">
            <span className="h-1.5 w-1.5 rounded-full bg-signal" />
            Early access · preview workspace
          </div>
        </div>
        <div>
          <div className="font-mono text-[11px] uppercase tracking-[0.2em] text-muted-foreground/70">
            Product
          </div>
          <ul className="mt-4 space-y-2.5">
            {productLinks.map((link) => (
              <li key={link.href}>
                <a
                  href={link.href}
                  className="text-sm text-muted-foreground transition-colors hover:text-foreground"
                >
                  {link.label}
                </a>
              </li>
            ))}
          </ul>
        </div>
        <div>
          <div className="font-mono text-[11px] uppercase tracking-[0.2em] text-muted-foreground/70">
            Project
          </div>
          <ul className="mt-4 space-y-2.5 text-sm text-muted-foreground">
            <li>
              <a
                href="https://github.com/lakshysingh156/elite-invariant-systems"
                target="_blank"
                rel="noreferrer"
                className="transition-colors hover:text-foreground"
              >
                Source repository
              </a>
            </li>
            <li>
              {isDemoSite() ? (
                <Link to="/dashboard" className="transition-colors hover:text-foreground">
                  Live demo
                </Link>
              ) : (
                <Link to="/auth" className="transition-colors hover:text-foreground">
                  Sign in
                </Link>
              )}
            </li>
            <li>
              <Link to="/dashboard" className="transition-colors hover:text-foreground">
                Open dashboard
              </Link>
            </li>
          </ul>
        </div>
      </div>
      <div className="border-t border-hairline">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-3 px-6 py-5 text-xs text-muted-foreground sm:flex-row">
          <span className="font-mono">© 2026 Invariant.</span>
          <span>Built for reviewable API change management.</span>
        </div>
      </div>
    </footer>
  );
}
