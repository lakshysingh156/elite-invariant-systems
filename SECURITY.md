# Security policy

Invariant is an early-access product (`0.1.x`). Security fixes land on `main`.

## Reporting a vulnerability

Please report suspected vulnerabilities privately through GitHub's
[security advisory](https://github.com/lakshysingh156/elite-invariant-systems/security/advisories/new)
flow. Do not open a public issue for a suspected vulnerability.

Include:

- The affected route, server function, or module
- Reproduction steps and expected versus observed behavior
- Impact assessment (for example: cross-workspace data access, credential exposure, SSRF)
- Whether the issue reproduces in the hosted demo or only in a self-hosted install

Never include real credentials or customer data. Redact tokens, keys, and personal information.

## Scope

In scope:

- Workspace tenancy and authorization boundaries
- Server functions and RLS-protected data paths
- Runtime ingestion authentication, validation, and rate limits
- Spec URL fetching and SSRF defenses
- GitHub automation allow-listing and repository claims
- Secrets handling in build output and client bundles

Out of scope:

- The static demo workspace, which intentionally uses in-memory sample data and has no backend
- Denial-of-service reports based only on unbounded local resource use
- Findings that require a compromised browser, host, Supabase project, or GitHub account

## Handling

Reports are acknowledged as soon as practical. Please allow time for a fix and coordinated
disclosure before publishing details.
