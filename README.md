# Invariant

**API contract intelligence, consumer impact, and runtime reliability in one workspace.**

[![Quality checks](https://github.com/lakshysingh156/elite-invariant-systems/actions/workflows/test.yml/badge.svg)](https://github.com/lakshysingh156/elite-invariant-systems/actions/workflows/test.yml) [![Live demo](https://img.shields.io/badge/demo-live-brightgreen)](https://id-preview--9ae59306-b9cb-4dc7-93cd-6909ef876ca8.lovable.app)

Invariant helps engineering teams answer three questions before a customer finds the answer:

1. **What changed** in an OpenAPI contract?
2. **Which consumers** are exposed to that change?
3. **What should the team review or migrate** next?

Instead of a raw text diff, Invariant produces classified contract changes, exact version evidence, affected service dependencies, incidents, and deterministic Markdown migration plans. It can also analyze pushed runtime latency and status-code telemetry to surface traffic degradation.

## Features

| Capability                | What it does                                                                                                                                                                                                                   |
| ------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Semantic contract diffing | Classifies breaking, risky, and safe OpenAPI changes with request/response direction awareness. Supports local references, recursive schemas, composition, media types, headers, enums, parameters, and security requirements. |
| Atomic version history    | Persists versions, endpoints, changes, API health, and incident evidence in one transaction. Canonical SHA-256 fingerprints make repeated uploads idempotent.                                                                  |
| Consumer impact           | Maps services to APIs, optionally scoped to an HTTP method and path. Incident and graph views use the same breaking-change matching rules.                                                                                     |
| Migration plans           | Generates deterministic Markdown with evidence, affected repositories, recommended actions, rollout checks, and rollback guidance. Every plan requires human review.                                                           |
| Runtime reliability       | Ingests status codes and latency in bounded batches, aggregates minute-level metrics, calculates approximate P95 from histograms, and compares the latest hour with the prior 23-hour baseline.                                |
| Scheduled monitoring      | Uses `pg_cron`, Supabase Vault, and `pg_net` to check configured OpenAPI URLs every five minutes.                                                                                                                              |
| Incident workflow         | Reuses unresolved incidents across repeated breaking snapshots while attaching the exact contract version to each update.                                                                                                      |
| AI analyst                | Optional workspace-grounded analysis through the Lovable AI Gateway using registered APIs, recent changes, and open incidents.                                                                                                 |
| GitHub documentation PRs  | Optional PAT-based automation that commits `CONTRACT_CHANGES.md` and opens one documentation PR per unresolved incident. Repository owners are allow-listed.                                                                   |
| Reliability graph         | Force-directed API/service visualization with API-derived health and endpoint-scoped blast-radius highlighting.                                                                                                                |

## Capability boundaries

Invariant is designed to be useful without overstating what it knows:

- Runtime ingestion is **push-based**. Invariant does not proxy or automatically capture traffic.
- Runtime telemetry currently covers **status codes and latency**, not response-shape validation.
- Runtime drift is shown separately from contract drift and **does not automatically open incidents**.
- Migration plans are generated from recorded evidence and **require human review**.
- GitHub automation requires a configured PAT and an allowed repository owner.
- The AI analyst is optional and requires `LOVABLE_API_KEY` plus available gateway credits.
- Billing, commercial quotas, SSO, and organization-wide policy controls are not enabled.

## Quick start

### Prerequisites

- Node.js 24 or newer
- npm
- A Supabase project with Auth enabled
- Supabase CLI when applying migrations to a local or linked project

### 1. Install and configure

```bash
cp .env.example .env
npm ci
```

On Windows PowerShell, use `Copy-Item .env.example .env`.

Fill in the Supabase values in `.env`. Only publishable/anon keys belong in `VITE_*` variables; the service role key is server-only.

### 2. Apply the database migrations

```bash
supabase link --project-ref your-project-ref
supabase db push
```

Apply migrations in timestamp order. The new migrations add:

- Atomic and idempotent spec persistence
- Exact incident-version evidence and consumer-impact metadata
- Runtime telemetry tables, ingestion RPCs, and retention jobs
- Tightened write permissions and scheduled monitoring support

After `20261128010000_atomic_spec_persistence.sql` is applied, core contract writes must go through the application's server functions.

In Supabase Auth, configure the deployed application URL and its `/auth` route as allowed redirect URLs.

### 3. Start the application

```bash
npm run dev
```

Open `http://localhost:8080`, create an account, and confirm the email if your Supabase project requires email confirmation.

## Core workflows

### Register and version an API

1. Open **APIs** and register an API.
2. Upload a JSON OpenAPI document or configure a public HTTPS `spec_url`.
3. Review the classified changes and saved version.
4. Use the API detail view to inspect endpoints, history, incidents, and runtime health.

The first snapshot establishes a baseline. Later snapshots are compared with the current version.

### Map consumers and trace impact

1. Open **Reliability Graph**.
2. Map a service to an API.
3. Optionally provide the exact method, endpoint path, repository, and notes.
4. Trace a breaking or drifting API to see the mapped consumers exposed to its recorded breaking changes.

Dependencies without a path are treated as API-wide consumers. When operation-level evidence is unavailable, graph impact falls back to a conservative API-wide view.

### Investigate an incident

Open **Incidents**, select an incident, and review:

- The exact contract version and classified changes
- Affected services and endpoints
- Incident timeline and status
- A generated migration plan that can be copied or downloaded

### Analyze runtime health

Open an API's **Runtime** tab to issue, rotate, pause, or revoke its ingestion token, then send telemetry batches as described below. The **Drift** dashboard summarizes runtime status across the workspace.

## Runtime ingestion

Issue a per-API token from the **Runtime** tab. The plaintext token is displayed once; Invariant stores only its SHA-256 hash and last four characters.

Send a batch to:

```http
POST /api/public/hooks/runtime
Authorization: Bearer inv_your_token
Content-Type: application/json
```

Example request:

```json
{
  "samples": [
    {
      "eventId": "11111111-1111-4111-8111-111111111111",
      "timestamp": "2026-11-28T12:00:00Z",
      "method": "GET",
      "path": "/orders",
      "statusCode": 200,
      "latencyMs": 120
    }
  ]
}
```

Example response:

```json
{
  "accepted": 1,
  "duplicates": 0,
  "bucketsWritten": 1
}
```

Use a unique UUID for `eventId` so retries remain idempotent. Timestamps must fall within the prior 24 hours through five minutes in the future.

| Limit                  | Value                                                      |
| ---------------------- | ---------------------------------------------------------- |
| Samples per request    | 1–100                                                      |
| Request body           | 256 KB                                                     |
| Accepted methods       | `GET`, `POST`, `PUT`, `PATCH`, `DELETE`, `HEAD`, `OPTIONS` |
| Status code            | 100–599                                                    |
| Latency                | 0–300,000 ms                                               |
| Ingestion rate         | Up to 60,000 samples per API per minute                    |
| Event dedupe retention | 7 days                                                     |
| Metric retention       | 90 days                                                    |

Drift detection requires at least 20 requests in the recent hour. With a mature baseline, it flags:

- Error rate above the greater of **5%** or **3× baseline**
- P95 latency above the greater of **500 ms** or **2× baseline**

Severe deviations are classified as breaking. Without enough baseline traffic, only absolute thresholds apply.

## Scheduled spec monitoring

Set `MONITOR_WEBHOOK_SECRET` in the application environment, then store the same secret and the deployed monitor URL in Supabase Vault:

```sql
select vault.create_secret(
  'https://your-app.example.com/api/public/hooks/monitor-apis',
  'monitor_webhook_url',
  'Invariant scheduled spec monitor'
);

select vault.create_secret(
  'replace-with-a-long-random-secret',
  'monitor_webhook_secret',
  'Invariant monitor authentication'
);
```

The migration schedules `public.invoke_scheduled_monitor()` every five minutes. It fails closed when Vault configuration is absent or the URL is not HTTPS. Delivery results are available through `pg_net` logs and the monitor response.

Spec URLs are fetched with HTTPS-only requests, DNS validation, public-IP checks, IP pinning, redirect revalidation, a 2 MB response limit, and a 10-second timeout.

## Optional integrations

### GitHub documentation PRs

Set:

```dotenv
GITHUB_TOKEN=your_repository_scoped_pat
GITHUB_ALLOWED_OWNERS=your_github_user_or_organization
```

The PAT needs repository contents and pull-request permissions. Repository linking fails closed when no owner is configured or the owner is not allowed. The same repository cannot be claimed by another workspace.

### AI analyst

Set:

```dotenv
LOVABLE_API_KEY=your_gateway_key
```

The AI adapter uses a 20-second timeout and does not expose raw upstream error bodies.

## Environment variables

| Variable                        | Required       | Purpose                                                        |
| ------------------------------- | -------------- | -------------------------------------------------------------- |
| `VITE_SUPABASE_PROJECT_ID`      | Yes            | Browser-visible Supabase project identifier                    |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | Yes            | Browser-visible publishable/anon key                           |
| `VITE_SUPABASE_URL`             | Yes            | Browser-visible Supabase project URL                           |
| `SUPABASE_PROJECT_ID`           | Yes            | Server-side project identifier                                 |
| `SUPABASE_PUBLISHABLE_KEY`      | Yes            | Server-side publishable/anon key                               |
| `SUPABASE_URL`                  | Yes            | Server-side project URL                                        |
| `SUPABASE_SERVICE_ROLE_KEY`     | Yes            | Server-only privileged key for guarded mutations and ingestion |
| `MONITOR_WEBHOOK_SECRET`        | For monitoring | Shared secret matching the Vault monitor secret                |
| `GITHUB_TOKEN`                  | For GitHub PRs | Repository-scoped PAT                                          |
| `GITHUB_ALLOWED_OWNERS`         | For GitHub PRs | Comma-separated owners permitted to use the shared PAT         |
| `LOVABLE_API_KEY`               | For AI         | Lovable AI Gateway credential                                  |

Never expose `SUPABASE_SERVICE_ROLE_KEY`, `GITHUB_TOKEN`, `MONITOR_WEBHOOK_SECRET`, or `LOVABLE_API_KEY` through `VITE_*` variables.

## Architecture

Invariant uses TanStack Start server functions, React 19, TypeScript strict mode, Vite 8, Tailwind CSS v4, Supabase Postgres/Auth, and row-level security.

```text
src/
  components/       UI components, dashboard modules, graph, and marketing sections
  integrations/     Supabase and Lovable integration adapters
  lib/              Diffing, persistence, graph, migration, runtime, and security logic
  routes/           File-based pages and public API handlers
  types/            Shared domain types
supabase/
  migrations/       Database schema, RPCs, policies, and scheduled jobs
tests/              Unit and regression tests
```

Key implementation entry points:

| Piece                            | Location                                                         |
| -------------------------------- | ---------------------------------------------------------------- |
| Semantic diff rules              | `src/lib/openapi-diff.ts`                                        |
| Atomic persistence orchestration | `src/lib/apply-spec-diff.server.ts`                              |
| Persistence RPC                  | `supabase/migrations/20261128010000_atomic_spec_persistence.sql` |
| Consumer impact evidence         | `supabase/migrations/20261128020000_consumer_impact.sql`         |
| Runtime telemetry RPC            | `supabase/migrations/20261128030000_runtime_telemetry.sql`       |
| Runtime ingestion route          | `src/routes/api/public/hooks/runtime.ts`                         |
| Scheduled monitor route          | `src/routes/api/public/hooks/monitor-apis.ts`                    |
| GitHub PR automation             | `src/lib/github-pr.server.ts`                                    |
| Migration-plan generator         | `src/lib/migration-plan.ts`                                      |
| AI gateway adapter               | `src/lib/ai-gateway.server.ts`                                   |

`package-lock.json` is the canonical lockfile used by CI.

## Security model

- Authenticated server functions establish the current workspace; mutations verify tenancy before privileged admin writes.
- RLS restricts organization data. Direct authenticated writes to core contract tables are revoked so invariants cannot be bypassed.
- Runtime tokens are high-entropy, revocable, and stored only as SHA-256 hashes.
- Public ingestion validates and bounds every batch, deduplicates event IDs, and enforces per-API rate limits.
- Monitor authentication uses constant-time digest comparison.
- Spec URLs are protected against SSRF, including private/reserved IPs and DNS rebinding.
- GitHub automation is restricted to allow-listed owners and exclusive repository claims.
- `.env` is ignored. Use `.env.example` as the configuration template and rotate any credential that was previously committed.

## Quality checks

Run the complete local verification suite:

```bash
npm run check
npm run audit
```

Or run each check individually:

```bash
npm run format:check
npm run lint
npm run typecheck
npm test
npm run build
npm audit --omit=dev --audit-level=high
```

The test suite covers semantic diffing, SSRF defenses, canonical fingerprints, migration plans, token handling, metric aggregation, consumer matching, and runtime drift. GitHub Actions runs the same checks on pushes and pull requests to `main`.

## Deployment

1. Apply all migrations to the production Supabase project.
2. Configure the production environment variables.
3. Configure Supabase Auth redirect URLs for the deployed `/auth` route.
4. Install and build:

   ```bash
   npm ci
   npm run build
   ```

5. Deploy the generated `.output` directory to a Nitro/TanStack Start-compatible host.
6. Configure Vault secrets if scheduled monitoring is enabled.
7. Add GitHub and AI credentials only if those integrations are required.

The repository is connected to Lovable; pushes to the connected branch sync back to the Lovable editor. Do not rewrite published Git history.

## Troubleshooting

| Symptom                               | Check                                                                                                       |
| ------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| Runtime requests return `401`         | Confirm the bearer token is active, has not been revoked, and ingestion is not paused.                      |
| Runtime requests return `429`         | The API has exceeded the per-minute ingestion limit.                                                        |
| Samples are reported as duplicates    | Reuse the same `eventId` only when retrying the same event.                                                 |
| GitHub repository linking is disabled | Set both `GITHUB_TOKEN` and `GITHUB_ALLOWED_OWNERS`, then confirm the owner is allowed.                     |
| AI analysis is unavailable            | Confirm `LOVABLE_API_KEY`, gateway availability, and remaining credits.                                     |
| Scheduled monitoring does not run     | Confirm the Vault secret names, HTTPS monitor URL, matching application secret, and `pg_net` delivery logs. |
| A spec URL is rejected                | Confirm it is public HTTPS on port 443 and does not resolve to a private or reserved address.               |

## Roadmap

- GitHub App installation instead of a shared PAT
- Response-shape validation and runtime-to-contract correlation
- Runtime incident automation with configurable thresholds
- Slack and generic webhook notifications
- Organization-wide policy and commercial quota controls
- Self-hosted deployment templates and operational runbooks
