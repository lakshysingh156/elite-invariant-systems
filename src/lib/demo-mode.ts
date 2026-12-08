/**
 * Build-time switch for the public, no-backend demo deployment.
 * `VITE_DEMO_SITE=true npm run build:demo` compiles the whole product against
 * in-memory fixtures; the self-hosted build keeps the real Supabase backend.
 */
export const DEMO_SITE = import.meta.env.VITE_DEMO_SITE === "true";

export function isDemoSite(): boolean {
  return DEMO_SITE;
}
