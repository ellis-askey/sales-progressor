# 16 — Canonical TSP integration plan (proposal, awaiting approval)

**Status:** proposed, 2026-11-28. Nothing built. No staging/prod/live-data/email/commit/push/deploy.

**Objective (founder):** the MCP layer becomes *another interface into TSP*, not a parallel sales-progression system. Replace the synthetic implementations with the real canonical business services, running against the **actual TSP schema** on an **isolated dev database of fictitious transactions**, with **outbound communications intercepted** by test transport. Integrate the P-G database-level protections into the **real** access paths and prove MCP genuinely uses the restricted role with no privileged fallback.

This is deliberately **not** a new architecture exercise. The direction is settled. This document only slices the work and defines the smallest first package for approval.

---

## What already exists in TSP (verified anchors — we plug into these, we don't rebuild)

| Capability | Canonical anchor |
|---|---|
| Access scope / isolation | `getAccessScope`, `canReadTransaction`, `scopeTransactionWhere` — `lib/security/access-scope.ts` (already reused by the synthetic layer) |
| Milestone engine (both sides) | `getMilestonesForTransaction` — `lib/services/milestones.ts:912` |
| Milestone confirmation + side effects | `completeMilestone(input, tx?, hints?)` — `lib/services/milestones.ts:1233` (prereq guards, round scope, side effects; accepts a tx client) |
| Milestone copy (full templates) | `getMilestoneCopy` — `lib/portal-copy.ts:1759` |
| Activity / notes timeline | `getActivityTimeline` — `lib/services/comms.ts:330`; `createNote` — `lib/services/transaction-notes.ts:23` |
| Chain | `getChainForTransaction` / `getChainTabPayload` — `lib/services/chains.ts` |
| Tasks / reminders / chase | `ChaseTask`, `ReminderLog` models (`prisma/schema.prisma`) + their services |
| Sender / signature / branding | `resolveAgencySenderForTransaction` — `lib/email/agency-sender.ts:141` |
| **Outbox (already a durable queue)** | `OutboundEmailQueue` — `prisma/schema.prisma:3643`: **`@@unique([emailType, sourceId, recipientUserId])`** (idempotency), `scheduledFor/sentAt/errorAt` (states), `deliveredAt/bouncedAt/deferredAt/blockedAt` (SendGrid webhook delivery), already reconciled by `/api/webhooks/sendgrid-bounce` |
| Comms mirror | `OutboundMessage` — `prisma/schema.prisma:2751` |

**Consequence:** our synthetic outbox + coverage + reconciliation (P-H) map almost 1:1 onto `OutboundEmailQueue` and the existing SendGrid webhook. We adopt the TSP queue rather than persist a parallel one.

### Gaps that genuinely need new persistence (new Prisma models, **dev-DB only** for now)
- `McpApproval` — pending→confirmed→consumed, bound to action+user+property+payloadHash+stateVersion+expiry, survives restarts.
- `McpIdempotencyKey` — write idempotency across restarts/concurrency (milestone confirm rides `completeMilestone`'s own state + this).
- `McpIntegrationAudit` — append-only, redacted, modification-protected integration log.
- `McpCommunicationCoverage` — per-recipient-per-milestone coverage (or derived from `OutboundEmailQueue` rows keyed by milestone; decided in I-6).

These need migration **files** before they could ever reach prod (Law 3), but in this phase they are applied to the **isolated dev DB only** via `db push`. No staging/prod migration is in scope.

---

## The restricted-role question (the crux)

Today `lib/prisma.ts` is a single client on `DATABASE_URL`; `lib/command/prisma.ts` (`commandDb`) is full-access. Neither is restricted. P-G proved a restricted `tsp_mcp` role + RLS + triggers on a *disposable* schema. Integration means:

1. A dedicated **MCP Prisma client** bound to the non-`BYPASSRLS` `tsp_mcp` role, with transaction-local scope GUCs, pointed at the **real schema**.
2. The P-G RLS read policies + `session_user`-gated write-guard triggers applied to the **real tables** (dev DB).
3. A **hard import boundary**: MCP code may import only the restricted client — never `prisma` (the privileged default) or `commandDb`. Enforced by an ESLint `no-restricted-imports` rule + a runtime assertion, and proven by a test that a privileged fallback is impossible.
4. **Recorded constraint (from P-H):** the disposable-DB demo is *not* production sign-off. This phase re-verifies the protections against the *real canonical access paths* on the dev DB; production wiring is a separate, later, explicitly-approved step.

---

## Proposed slicing (logical order, smallest first)

Each package is build → focused verification → update roadmap/handover → present next. The synthetic store is retired **progressively**; by I-6 nothing parallel remains.

| # | Package | What it does | New deps | DB change (dev only) |
|---|---|---|---|---|
| **I-1** | **Dev-DB + restricted-role spine** | Isolated local dev DB on the **real schema**, seeded fictitious-only; restricted `mcpDb` client; P-G RLS + triggers on the real tables; import/runtime no-fallback guard; **one** canonical read (`list_sales`/`get_sale_details`) wired through it to prove the spine end-to-end. | none (embedded-postgres already dev dep) | `prisma db push` real schema to throwaway PG + dev-only SQL for role/RLS/triggers |
| **I-2** | **Real authentication + identity** | Replace the synthetic login with real NextAuth credential verification against dev-DB users; principal → session → `getAccessScope`; actual roles/agency/permissions; privilege floor preserved. | none | none |
| **I-3** | **Canonical reads (fan-out)** | Swap every remaining synthetic read for the canonical service through `mcpDb`: pipeline/property, `getMilestonesForTransaction`, `getActivityTimeline`, tasks/reminders, `getChainForTransaction`, contacts, sender/branding. Retire the synthetic read repo. | none | none |
| **I-4** | **Persistent approval / idempotency / audit** | New models `McpApproval`, `McpIdempotencyKey`, `McpIntegrationAudit`; stores move in-memory → persistent (survive restarts); human confirmation via an **authenticated** TSP route (real session, not a query param); audit append-only + redacted + modification-protected. | none | add 3 models (dev-DB `db push`; migration files authored, not applied beyond dev) |
| **I-5** | **Canonical writes + milestone confirmation** | Notes via `createNote`; tasks/reminders via canonical services; milestone confirmation via `completeMilestone` + real side effects, inside a DB transaction on `mcpDb`; transactionally reliable, first-writer-wins, idempotent via I-4. | none | possibly 1 coverage model (decided in I-6) |
| **I-6** | **Canonical communications** | Adopt `OutboundEmailQueue` as the outbox (its unique key = idempotency; its webhook fields = reconciliation); send via the existing Graph/SMTP/SendGrid path + `resolveAgencySenderForTransaction`; notification matrix over real recipients; **test-transport interception** so nothing leaves; coverage persisted/derived. Retire the synthetic outbox. | none | coverage persistence (if not folded into the queue) |

---

## Package I-1 — detail (the one I'm asking you to approve first)

**Goal:** stand up the real spine — real schema, restricted role, DB-enforced isolation on real tables, no privileged fallback — and prove it with a single canonical read. No change to the running app; no tool behaviour change beyond that one read now reading real (fictitious) rows through the restricted client.

**Files (new, all under the MCP boundary):**
- `lib/mcp/db/canonical-client.ts` — the `mcpDb` Prisma client bound to `tsp_mcp`, with `withScope(scope, fn)` setting transaction-local GUCs (the P-G pattern, real schema).
- `lib/mcp/db/canonical-rls.sql` — dev-only RLS policies + `session_user`-gated write-guard triggers for the real tables in scope (PropertyTransaction + the read set for this slice).
- `lib/mcp/db/dev-harness.ts` — brings up embedded-postgres, `prisma db push` the real schema, applies `canonical-rls.sql`, seeds fictitious transactions, returns the restricted + app URLs.
- `lib/mcp/repo/canonical-reads.ts` — the first canonical read(s) behind `getAccessScope`, through `mcpDb`.
- `scripts/mcp-canonical-verify.ts` (+ `mcp:canonical-verify`) — the focused proof (below).
- `__tests__/mcp/no-privileged-fallback.test.ts` — asserts MCP code cannot import `prisma`/`commandDb`.
- `.eslintrc` rule (`no-restricted-imports`) scoping `lib/prisma` + `lib/command/prisma` out of `lib/mcp/**` (except the client wrapper).

**Files (edited):** `lib/mcp/tools.ts` — `list_sales`/`get_sale_details` read via `canonical-reads.ts` instead of the fixtures (behind a flag so the synthetic path still runs for the other, not-yet-migrated tools during the transition).

**Dependencies:** none new.

**DB changes:** dev DB only — `prisma db push` of the existing real schema to a throwaway embedded-postgres; `canonical-rls.sql` applied to that dev DB. No migration files, nothing to staging/prod.

**Seed:** fictitious transactions only (based on the existing `scripts/seed-demo.ts` shape, scrubbed — no real client data).

**Proof (`mcp:canonical-verify`):** against the real schema on the dev DB — (a) MCP reads go through `tsp_mcp` (not `postgres`/BYPASSRLS); (b) agency A cannot read agency B's real `PropertyTransaction` rows (DB-refused); (c) shared-chain + assigned-progressor scopes behave as agreed on real rows; (d) fail-closed with no scope context; (e) a privileged fallback is structurally impossible (import guard + runtime assert); (f) the one canonical read returns the seeded fictitious sale for the right identity and not-found out of scope.

**Boundaries:** synthetic-only data; dev DB torn down after; no app/stag/prod change; no comms; no writes yet (I-1 is read + spine).

**Out of scope for I-1:** auth swap (I-2), the read fan-out (I-3), persistence tables (I-4), writes (I-5), comms (I-6).

---

## Open decisions to confirm before I-1

1. **Dev DB engine:** reuse **embedded-postgres** (already a dev dep; zero founder setup) for the real-schema dev DB — agreed? (Alternative: a named local Postgres you provide a URL for.)
2. **Coverage persistence (affects I-6, not I-1):** derive coverage from `OutboundEmailQueue` rows (no new table) vs a dedicated `McpCommunicationCoverage` table. I lean derive-from-queue to avoid a parallel store — confirm later.
3. **Transition flag:** during I-1→I-3 some tools read canonical and some still read synthetic. I propose a per-tool `canonicalBacked` flag so each tool flips independently and the synthetic path is deleted only when its canonical replacement is proven — agreed?
