# Phase 01 — Read-only architecture audit

**Status:** Complete and founder-reviewed. Read-only: no code/DB/infra changed, no live client data touched.
**Baseline:** `staging` @ `6d77db0d`. Method: seven parallel read-only subsystem investigations + verification of MCP/Claude capabilities against current (Nov 2026) official docs. Every claim traces to `path:line`.

> This is the preserved Phase 01 deliverable (roadmap task 01.G). Phase 02 design work builds on it; see the `04-*`+ documents.

---

## Headline findings (the five that shape everything)

1. **The access-scope helper is reusable and central — but isolation is app-layer only.** `lib/security/access-scope.ts` resolves a session into six tenancy shapes (`agency/business/assigned/all/platform/demo`) with composable Prisma `where` guards. Every MCP tool touching tenant data must use it. **But** Postgres RLS is installed then bypassed (`USING(true)`; strict policies commented out, never activated — `prisma/migrations/20260503000014_rls_agency_isolation/migration.sql:90-144`). There is **no database-level backstop**. For a programmatic caller this is the dominant risk.

2. **"Same service as the UI button" is subtle.** `completeMilestone()` writes state but sends **no** client emails — the action layer does (`confirmMilestoneAction` / `sendMilestoneConfirmationNotifications`). The thin `POST /api/milestones` route is **not** equivalent to the button (no client emails/push/retention/bell). MCP writes must target the **server actions / canonical cores**, never the inner services or the thin route.

3. **No machine-auth story exists.** No API-token/PAT/bearer system (only `CRON_SECRET`, OAuth login, webhook secrets). Stateless-JWT revocation is next-request-only and fail-open — too loose for machine tokens. `lib/security/demo-session.ts` is the one precedent for a scoped, minted, hard-isolated session (template for the OAuth→scope bridge).

4. **The DB connection ceiling is the binding scalability constraint.** A 2026-11-10 outage (`EMAXCONN`, pooler 200-client cap) forced `connection_limit=3`/instance (`lib/prisma.ts:18-32`). A high-RPS gateway sharing that `DATABASE_URL` re-opens the exact failure → argues for a stateless gateway with no direct DB connections.

5. **Reuse surface is excellent; net-new surface is small.** Reusable wholesale: sender/branding resolution, the Graph→SMTP→SendGrid transport, ingestion/dedup, the scope-taking service layer, `AdminAuditLog`. Net-new: OAuth→scope bridge, durable per-send intent+status row, per-recipient-per-milestone communication-coverage ledger, integration audit log, read-only milestone "preview" projector.

---

## Access matrix — five live scopes (`access-scope.ts:19-25`)

| Scope | Who | Sees |
|---|---|---|
| `agency` | director/negotiator/viewer | their one agency's files |
| `business` | external progression-business owner/see-all | their tagged book |
| `assigned` | TSP progressor, or ext. member w/o see-all | own assigned files |
| `all` | TSP admin | every TSP file, never an external book |
| `platform` | superadmin/founder | everything incl. external books (single-file reach) |
| `demo` | sandbox visitor | only its sandbox's tx ids |

Enforcement is uniform across ~258 API routes + ~132 server actions: `getServerSession` → `getAccessScope` → `scopeOwnershipWhere(scope,id)` guard → act. Weaknesses for MCP: no DB-level isolation; `commandDb` full-access; superadmin/`platform` hinges on a 1-entry email allowlist (`lib/security/hybrid-emails.ts`); the Law 7 CI test is a regex heuristic (green ≠ isolated); three deliberately-unscoped functions (`phoneMatchContactIds`, `listLiveTransactionDocuments`, `transaction-notes` CRUD).

---

## Service-to-tool map

| Playbook tool | Backing function | Readiness |
|---|---|---|
| `get_pipeline_summary` | `reports.ts:getWeeklyReport(agencyId)` + `analytics.ts:getAnalytics(agencyId)` | Reuse (agency); compose from `listTransactions(…,scope)` for internal |
| `get_priority_sales` | `work-queue.ts:getWorkQueueItems(vis)` (+ `focus.ts`, `next-files.ts`) | Reuse as-is |
| `search_sales` | `compose.ts:searchComposeSales(query)` | Thin extract → `searchComposeSalesByScope(scope,query)` |
| `get_sale_details` | `transactions.ts:getTransactionByScope(id, scope)` | Reuse as-is (canonical) |
| `get_chain_status` | `chain-side-panel.ts:getChainSidePanelData` + `chain/status.ts` | Thin extract (peel `requireSession`) |
| `get_sale_activity` | `comms.ts:getActivityTimeline(txId, agencyId)` | Reuse behind scope check |
| `get_overdue_tasks` | `manual-tasks.ts:countAgentDueOrOverdue(…,scope)` + list fns | Reuse as-is |
| `get_exchange_forecast` | read `overridePredictedDate ?? expectedExchangeDate` + `isExchangeOverdueStuck` | Reuse as-is |
| `add_sale_note` | `comms.ts:createCommunicationRecord({…,scope})` | Reuse directly (no extraction) |
| `create_task` | `manual-tasks.ts:createManualTaskAction` | Thin extract → `createTaskCanonical` |
| `update_milestone` | `milestones.ts:confirmMilestoneAction` | Orchestration wrapper → `confirmMilestoneCanonical` |
| `prepare_email` | `compose.ts:getComposeContextAction` + `compose-recipients.ts` | "Prepare" = load context; no draft-write exists |
| `send_email` | `compose.ts:sendComposedEmail` → `email.ts:sendEmail` | Extract `sendComposedEmailCanonical` (largest lift) |
| `invite_chain_agent` | `chain/invite.ts:sendChainInvite` | Thin extract → `inviteChainLinkCanonical` (rules in route) |

---

## Milestone side-effects (summary)

Confirming fans out ~16 service-level effects (state write → `unlockDirectDependents` → reminder auto-close → chase cancel → exchange-gate unlock → proposal supersede → enquiry/raise-chase sync → bidirectional VM↔PM reflections → mortgage-offer expiry → out-of-order self-heal → billing stamp at exchange → chain notifications/celebration → CC events → referral ledger), plus action-layer client fan-out (push, ready-to-exchange, portal milestone email, auto-counterpart, completion pack, retention, SP bell, booking-diary). Billing stamps at VM19/PM26 (`maybeStampExchange`, idempotent, ring-fences external businesses). Idempotency: first-writer-wins `wonRace` early-return; prereq + exchange-gate guards block out-of-order. Suppression: `suppressPortalConfirmEmails`, `isDemo`, staleness backfill gate, separate chase stream. No single "simulate(code)" preview exists but all ingredients do.

## Comms stack (summary)

Reuse wholesale: `resolveAgencySenderForTransaction(txId)` (authorized From/Reply-To + branding + multi-agency rules), `email.ts:sendEmail` (Graph→SMTP→SendGrid), ingestion dedup (`x-tsp-sent` header + domain Message-ID), one unified `OutboundMessage` history. Graph is delegated-only (From must equal connected mailbox). Gaps: no durable pre-send intent for synchronous sends; milestone emails carry no stable Message-ID; no per-recipient-per-milestone coverage ledger; failed synchronous sends are console-only.

## Audit & realtime (summary)

`AdminAuditLog` (`schema.prisma:5202`) + `recordAdminAction*` is the right foundation — append-only (ESLint-enforced; DB REVOKE specified but unconfirmed), separate from tenant-visible activity. Net-new fields: verified-integration, authz-outcome, correlation-id (no request-id infra exists), structured recipients, execution result. **No realtime transport exists** (no Ably/Pusher/Supabase-channels); refresh is `revalidatePath` + `router.refresh()`; `web-push` provides a permission-scoped channel (dark pending `VAPID_*`). Realtime ranks: polling/visibility-refresh (trivial reuse) → push-to-refresh (moderate) → websockets (greenfield). Matches playbook's "realtime is a later enhancement."

## Infrastructure & cost (summary)

Vercel (region `dub1`, co-located with Supabase `eu-west-1`), Node serverless, 53 crons, ~258 non-cron API routes. CI = `tsc` + 105 jest suites (incl. Law 7 gate); Playwright manual. Rate limiting + PostHog provisioned-but-dark. **Cost reframe:** MCP has no per-call fee, and agencies use their own Claude plan → TSP pays ~£0 inference. Incremental cost = gateway hosting (flat/tiny) + downstream DB/compute/email. Binding constraint = DB connections (200-cap), not the gateway. Recalculated at current/10×/100× in the Phase 02 cost model.

## MCP/Claude verification (01.09)

Remote MCP = OAuth 2.1 resource server; mandatory PKCE, RFC 9728 Protected Resource Metadata, RFC 8414 AS metadata, **RFC 8707 audience binding** (reject tokens not issued for it; no token passthrough), short-lived tokens. Bearer in header, never query string. Claude custom connectors are reached **from Anthropic's cloud, not the local desktop** → gateway must be publicly reachable (settles the "desktop-first" question). Pro/Max/Team/Enterprise; per-user OAuth (DCR), org static credential (beta), Enterprise Managed Auth (beta). Team/Enterprise owners get org-wide enable + per-tool Always-allow/Needs-approval/Blocked. API MCP connector is **ZDR-ineligible** (data retained per standard policy) — an input to the privacy gate. Claude's per-tool approval ≠ TSP-verifiable approval; high-risk actions still need TSP-side approval bound to payload/actor/expiry.

---

## Risks ranked by severity

| # | Risk | Severity |
|---|---|---|
| 1 | No DB-level isolation — one unscoped query = silent cross-tenant leak | Critical |
| 2 | Superadmin/hybrid + `commandDb` escalation via 1-entry allowlist | Critical |
| 3 | Writes bypass side-effects if a tool calls the inner service / thin route | High |
| 4 | No durable send intent + no per-recipient-per-milestone coverage ledger | High |
| 5 | DB connection ceiling (200) re-triggers under gateway load | High |
| 6 | Stateless-JWT revocation next-request-only + fail-open | Medium |
| 7 | Rate limiting off; CI isolation test is a heuristic | Medium |
| 8 | Audit append-only is ESLint-only (DB REVOKE unconfirmed); no correlation-id | Medium |

Full per-subsystem evidence (with every `path:line`) was delivered in the Phase 01 session and is distilled into the Phase 02 design documents (`04-*`+).
