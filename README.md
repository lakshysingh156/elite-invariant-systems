<div align="center">

# Invariant.

**Your APIs evolve. Invariant shows you what could break.**

OpenAPI contract intelligence, consumer blast-radius mapping, runtime reliability, and reviewable migration plans in one workspace.

[![Open live demo](https://img.shields.io/badge/LIVE_DEMO-open_workspace-0a84ff?style=for-the-badge&logo=vercel&logoColor=white)](https://invariant-ebon.vercel.app)

[![Quality checks](https://github.com/lakshysingh156/elite-invariant-systems/actions/workflows/test.yml/badge.svg?branch=main)](https://github.com/lakshysingh156/elite-invariant-systems/actions/workflows/test.yml)
[![License](https://img.shields.io/badge/license-MIT-22c55e?style=flat-square)](./LICENSE)
[![React](https://img.shields.io/badge/React-19-149eca?style=flat-square&logo=react&logoColor=white)](https://react.dev)
[![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178c6?style=flat-square&logo=typescript&logoColor=white)](./tsconfig.json)
[![Supabase](https://img.shields.io/badge/Supabase-Postgres%20%2B%20Auth-3ecf8e?style=flat-square&logo=supabase&logoColor=white)](https://supabase.com)

</div>

![Invariant — API contract and runtime reliability](./public/screenshots/landing.png)

**[Open the live demo →](https://invariant-ebon.vercel.app)** — a complete, backend-free workspace running entirely in your browser. Register an API, upload an OpenAPI contract, inspect a real semantic diff, trace consumer impact, work an incident, and ask the reliability copilot. No account required.

Invariant helps engineering teams answer three questions before a customer finds the answer:

1. **What changed** in an OpenAPI contract?
2. **Which consumers** are exposed to that change?
3. **What should the team review or migrate** next?

Instead of a raw text diff, Invariant produces classified contract changes, exact version evidence, affected service dependencies, incidents, and deterministic Markdown migration plans. It can also analyze pushed runtime latency and status-code telemetry to surface traffic degradation.

## Try the live demo

| Tour stop             | What to try                                                                           |
| --------------------- | ------------------------------------------------------------------------------------- |
| **Dashboard**         | Fleet health, recent breaking changes, and open incidents at a glance.                |
| **APIs → Orders**     | Upload a new spec version and watch the semantic diff classify every change.          |
| **Contract**          | Compare two versions side by side with request/response direction and evidence paths. |
| **Reliability graph** | Trace the consumers exposed by a breaking change and inspect blast radius.            |
| **Incidents**         | Open `INV-231`, move its status, and review the generated migration plan.             |
| **Copilot**           | Ask “Explain incident INV-231” and get an answer grounded in the demo workspace.      |

Demo data lives in memory. **Reset demo** in the top strip restores the sample workspace at any time.

## Screenshots

| Landing — dark                                                           | Landing — light                                                                 |
| ------------------------------------------------------------------------ | ------------------------------------------------------------------------------- |
| ![Invariant landing page in dark mode](./public/screenshots/landing.png) | ![Invariant landing page in light mode](./public/screenshots/landing-light.png) |

| Demo workspace — dark                                                              | Demo workspace — light                                                                    |
| ---------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------- |
| ![Reliability overview dashboard in dark mode](./public/screenshots/dashboard.png) | ![Reliability overview dashboard in light mode](./public/screenshots/dashboard-light.png) |

| Contract intelligence                                                               | Reliability graph                                                                     |
| ----------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------- |
| ![Semantic OpenAPI diff with classified changes](./public/screenshots/contract.png) | ![Consumer impact and blast-radius graph](./public/screenshots/reliability-graph.png) |

<details>
<summary><strong>More screenshots</strong> — mobile landing and full-product authentication</summary>

| Landing — mobile                                                             | Authentication — dark                                                          | Authentication — light                                                                |
| ---------------------------------------------------------------------------- | ------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------- |
| ![Invariant landing page on mobile](./public/screenshots/landing-mobile.png) | ![Supabase-powered authentication in dark mode](./public/screenshots/auth.png) | ![Supabase-powered authentication in light mode](./public/screenshots/auth-light.png) |

</details>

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
| AI analyst                | Optional workspace-grounded analysis through any OpenAI-compatible provider using registered APIs, recent changes, and open incidents.                                                                                         |
| GitHub documentation PRs  | Optional PAT-based automation that commits `CONTRACT_CHANGES.md` and opens one documentation PR per unresolved incident. Repository owners are allow-listed.                                                                   |
| Reliability graph         | Force-directed API/service visualization with API-derived health and endpoint-scoped blast-radius highlighting.                                                                                                                |
| Hosted interactive demo   | Compiles the full product against an in-memory fixture store for a static, backend-free deployment with the same UI and workflows.                                                                                             |
| Adaptive interface        | Persistent light/dark themes, responsive navigation, product-specific motion, and reduced-motion support across marketing, authentication, and dashboard surfaces.                                                             |

## Capability boundaries

Invariant is designed to be useful without overstating what it knows:

- Runtime ingestion is **push-based**. Invariant does not proxy or automatically capture traffic.
- Runtime telemetry currently covers **status codes and latency**, not response-shape validation.
- Runtime drift is shown separately from contract drift and **does not automatically open incidents**.
- Migration plans are generated from recorded evidence and **require human review**.
- GitHub automation requires a configured PAT and an allowed repository owner.
- The AI analyst is optional and requires `AI_API_KEY` plus an OpenAI-compatible `AI_BASE_URL` and `AI_MODEL`.
- Billing, commercial quotas, SSO, and organization-wide policy controls are not enabled.

## Quick start

### Prerequisites

- Node.js 24 or newer
- npm
- A Supabase project with Auth enabled
- Supabase CLI when applying migrations to a local or linked project

### Try the demo locally (no backend)

```bash
npm ci
npm run build:demo
```

`build:demo` compiles the app against the in-memory demo store and writes a static SPA to `dist/client`, including `index.html`. Serve that directory with an SPA fallback so deep links such as `/dashboard` and `/incidents/:id` resolve to the shell. The demo build does not read `VITE_SUPABASE_*` variables and has no server runtime.

### Run the full product

#### Install and configure

```bash
cp .env.example .env
npm ci
```

On Windows PowerShell, use `Copy-Item .env.example .env`.

Fill in the Supabase values in `.env`. Only publishable/anon keys belong in `VITE_*` variables; the service role key is server-only.

#### Apply the database migrations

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

In Supabase Auth, configure the deployed application URL and its `/auth` route as allowed redirect URLs. Also allow the `/dashboard` path used by Google OAuth.

#### Start the application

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
AI_API_KEY=your_provider_key
AI_BASE_URL=https://api.openai.com/v1
AI_MODEL=gpt-4o-mini
```

The defaults use OpenAI. To use OpenRouter, Groq, Together, or another compatible service, change `AI_BASE_URL` and `AI_MODEL`; the adapter always sends a standard `Authorization: Bearer` header. The AI adapter uses a 20-second timeout and does not expose raw upstream error bodies.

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
| `AI_API_KEY`                    | For AI         | OpenAI-compatible provider credential                          |
| `AI_BASE_URL`                   | For AI         | Provider base URL; defaults to `https://api.openai.com/v1`     |
| `AI_MODEL`                      | For AI         | Model name; defaults to `gpt-4o-mini`                          |

Never expose `SUPABASE_SERVICE_ROLE_KEY`, `GITHUB_TOKEN`, `MONITOR_WEBHOOK_SECRET`, or `AI_API_KEY` through `VITE_*` variables.

## Architecture

Invariant uses TanStack Start server functions, React 19, TypeScript strict mode, Vite 8, Tailwind CSS v4, Supabase Postgres/Auth, and row-level security.

```text
src/
  components/       UI components, dashboard modules, graph, and marketing sections
  integrations/     Supabase integration adapters
  lib/              Diffing, persistence, graph, migration, runtime, and security logic
    demo/           In-memory fixture store and server-function adapter for the static demo
  routes/           File-based pages and public API handlers
  types/            Shared domain types
supabase/
  migrations/       Database schema, RPCs, policies, and scheduled jobs
tests/              Unit and regression tests
scripts/            Build helpers for the static demo deployment
```

The same pages drive both deployments. `useDemoServerFn` resolves to the real TanStack Start server function in the full product and to the in-memory implementation from `src/lib/demo/store.ts` when `VITE_DEMO_SITE` is compiled in. That keeps the hosted demo and the self-hosted product on one UI codebase.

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
| Demo fixture store               | `src/lib/demo/store.ts`                                          |
| Demo server-function adapter     | `src/lib/demo/use-demo-server-fn.ts`                             |
| Static demo build profile        | `vite.demo.config.ts`                                            |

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
npm run build:demo
npm audit --omit=dev --audit-level=high
```

The test suite covers semantic diffing, SSRF defenses, canonical fingerprints, migration plans, token handling, metric aggregation, consumer matching, and runtime drift. GitHub Actions runs the same checks on pushes and pull requests to `main`. See [CONTRIBUTING.md](./CONTRIBUTING.md) for local setup and contribution guidelines.

## Deployment

Invariant is a standard TanStack Start/Nitro application. Supabase is an independent database and auth provider; no hosted website builder, proprietary auth adapter, or proprietary AI gateway is required.

### Static demo build

The public demo is a separate, backend-free target:

```bash
npm ci
npm run build:demo
```

Output is `dist/client` with an `index.html` SPA shell. Deploy it to any static host that supports an `index.html` fallback for unknown paths. The demo build:

- Replaces every server function with the in-memory store in `src/lib/demo/`
- Skips authentication and routes `/auth` to the workspace
- Blocks `VITE_*` environment inlining (`envPrefix: "DEMO_"`), so no Supabase configuration ships with the demo
- Runs the real semantic diff engine, so uploaded specs are genuinely compared and classified

### Vercel static demo (clean project link)

The included `vercel.json` builds the backend-free demo and serves `dist/client` with an SPA fallback, so Vercel exposes it at the project address:

```bash
npx vercel login
npx vercel --prod --yes --project invariant
```

Live deployment: [invariant-ebon.vercel.app](https://invariant-ebon.vercel.app)

### Vercel (full product)

For a Git-connected deployment with the Supabase backend, replace `vercel.json` with `vercel.full.json` in the deployment branch (it runs `npm run build` and deploys `.vercel/output`), or deploy the prebuilt output directly:

1. Apply all migrations to the production Supabase project.
2. Configure the production environment variables.
3. Add the deployed origin and `/auth` to Supabase Auth's allowed redirect URLs. Google OAuth returns users to `/dashboard`.
4. Configure Vault secrets if scheduled monitoring is enabled.
5. Add GitHub and AI credentials only if those integrations are required.

```bash
npm ci
npm run build
npx vercel deploy --prebuilt --prod
```

### Cloudflare Workers

Build with the Cloudflare Nitro preset, then deploy the generated Wrangler project:

```bash
npm ci
NITRO_PRESET=cloudflare-module npm run build
npx wrangler deploy --cwd .output/server
```

Configure `SUPABASE_SERVICE_ROLE_KEY` in the host's server-side environment before using privileged mutations or runtime ingestion. A preview deployed without it may display the public experience, but protected server functions will fail closed.

## Troubleshooting

| Symptom                               | Check                                                                                                       |
| ------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| Runtime requests return `401`         | Confirm the bearer token is active, has not been revoked, and ingestion is not paused.                      |
| Runtime requests return `429`         | The API has exceeded the per-minute ingestion limit.                                                        |
| Samples are reported as duplicates    | Reuse the same `eventId` only when retrying the same event.                                                 |
| GitHub repository linking is disabled | Set both `GITHUB_TOKEN` and `GITHUB_ALLOWED_OWNERS`, then confirm the owner is allowed.                     |
| AI analysis is unavailable            | Confirm `AI_API_KEY`, `AI_BASE_URL`, `AI_MODEL`, provider availability, and remaining credits.              |
| Scheduled monitoring does not run     | Confirm the Vault secret names, HTTPS monitor URL, matching application secret, and `pg_net` delivery logs. |
| A spec URL is rejected                | Confirm it is public HTTPS on port 443 and does not resolve to a private or reserved address.               |

## License

MIT © 2026 Lakshay Singh.

## Roadmap

- GitHub App installation instead of a shared PAT
- Response-shape validation and runtime-to-contract correlation
- Runtime incident automation with configurable thresholds
- Slack and generic webhook notifications
- Organization-wide policy and commercial quota controls
- Self-hosted deployment templates and operational runbooks
