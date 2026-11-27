// Guards the shared GITHUB_TOKEN against cross-tenant abuse.
//
// The PAT is process-wide, so an unvalidated free-text "owner/repo" would let
// any member of any workspace make the bot branch/commit/PR on any repository
// the token can reach. Two controls:
//   1. GITHUB_ALLOWED_OWNERS — optional comma-separated allow-list of GitHub
//      owners/orgs the shared token may act on. When unset, repo linking is
//      disabled entirely (fail closed) rather than trusting arbitrary input.
//   2. Exclusive claim — a repo may only be linked by one organization; a
//      second org attempting to link the same repo is rejected.

const REPO_RE = /^[A-Za-z0-9](?:[A-Za-z0-9-]{0,38})\/[A-Za-z0-9._-]{1,100}$/;

export function allowedGithubOwners(): string[] {
  return (process.env["GITHUB_ALLOWED_OWNERS"] ?? "")
    .split(",")
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
}

/** Normalizes and validates an "owner/repo" string. Throws a user-safe error. */
export function normalizeGithubRepo(input: string): string {
  const repo = input
    .trim()
    .replace(/^https?:\/\/github\.com\//i, "")
    .replace(/\.git$/i, "")
    .replace(/\/+$/, "");
  if (!REPO_RE.test(repo)) {
    throw new Error('GitHub repository must be in "owner/repo" form.');
  }
  const owners = allowedGithubOwners();
  if (owners.length === 0) {
    throw new Error(
      "GitHub integration is not configured for this deployment — repository linking is disabled.",
    );
  }
  const owner = repo.split("/")[0]!.toLowerCase();
  if (!owners.includes(owner)) {
    throw new Error(`GitHub owner "${owner}" is not permitted for this deployment.`);
  }
  return repo;
}

/** True when the shared token is allowed to act on this repo at PR time. */
export function isGithubRepoPermitted(repo: string | null | undefined): boolean {
  if (!repo) return false;
  try {
    normalizeGithubRepo(repo);
    return true;
  } catch {
    return false;
  }
}

/**
 * Rejects linking a repo that another organization already claimed, so the
 * shared credential can never be pointed at a different tenant's repository.
 */
export async function assertRepoClaimable(repo: string, orgId: string, apiId?: string) {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data, error } = await supabaseAdmin
    .from("apis")
    .select("id, org_id")
    .eq("github_repo", repo);
  if (error) throw new Error(error.message);
  const conflict = (data ?? []).find((row) => row.org_id !== orgId && row.id !== apiId);
  if (conflict) {
    throw new Error("This GitHub repository is already linked by another workspace.");
  }
}
