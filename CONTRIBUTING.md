# Contributing to Invariant

Thanks for taking the time to improve Invariant. Issues, bug reports, feature proposals, and focused pull requests are welcome.

## Local setup

Requirements: Node.js 24+, npm, and a Supabase project for full-product work.

```bash
npm ci
cp .env.example .env   # PowerShell: Copy-Item .env.example .env
npm run dev
```

To work on the backend-free demo without configuring Supabase:

```bash
npm run build:demo
```

The full product setup, database migrations, and environment variables are documented in the [README](./README.md#quick-start).

## Before opening a pull request

Run the same checks as CI:

```bash
npm run check
npm run audit
npm run build:demo   # when the demo or shared UI changes
```

`npm run check` covers formatting, linting, strict TypeScript, unit tests, and the production build. Keep pull requests focused and explain the user-visible outcome in the PR summary.

## Ground rules

- Never commit `.env`, credentials, tokens, or private workspace data.
- Never expose server-only secrets through `VITE_*` variables.
- Privileged mutations must verify workspace tenancy before writing.
- Contract persistence stays atomic and idempotent; new migrations must include RLS and permission changes.
- Keep runtime behavior and product claims aligned. If a capability has a boundary, document it instead of overstating it.
- Add or update tests for semantic diff rules, security boundaries, runtime ingestion, and migration-plan behavior.

## Security reports

Do not open a public issue for a vulnerability. Follow the private reporting process in [SECURITY.md](./SECURITY.md).

## Pull requests

- Branch from `main` and keep unrelated refactors out of the change.
- Confirm the PR template checklist.
- Update screenshots or README sections when the interface or workflow changes.
- Wait for the **Quality checks** workflow to pass.
