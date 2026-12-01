# 34 — Phase 0 closure report (Connected Intelligence MCP)

Date: 2026-12-01. One consolidated closure of the MCP foundation after all five native acceptance batches. MCP-scoped, staging-only. No production deploy. Preserves canonical business logic, tenant isolation, existing TSP functionality and all acceptance fixtures.

## 1. Findings consolidated (docs 25/27/29/32/33 + verification commits)

| Category | Status |
|---|---|
| **Confirmed functional defects** | 1 found + **fixed**: retain-position approval omitted the supporting email (§3). The earlier idempotency/ABA blocker (22 Elm Rise/Elm Grove) was fixed + verified in Batch 1. No other open functional defects. |
| **Security & lifecycle requirements** | Approval lifecycle is USER-bound; founder-approved move to connection-bound is a **gated migration** (§4). no-privileged-fallback reconciled as an approved boundary (§6). Auth lifecycle verified; refresh-retry mechanism proposed for approval (§5). |
| **Read-surface omissions** | Fixed: cross-conversation discovery (action/property/consequences/link/deadlines), connection agency-name+role, approval-vs-execution deadlines, suppression-reason reconciliation (§3). Deferred minor: lock-reason, null-actor label, status-enum-beside-holds, pre-log-history note (§2). |
| **Presentation refinements** | Fixed: execution-accurate wording, resolve-not-remove framing, UK dates, reduced repetition, chain-history/freshness consequence, friendly "Staging", held/intercepted/accepted/verified wording (§3). Visual design accepted earlier; no redesign. |
| **Historical data limitations** | Pre-remediation completions have no decision history (absence ≠ no approval); pre-log approvals lack approvalRef. Known, not fabricated. |
| **Synthetic fixture inconsistencies** | Repeated addresses + directly-seeded milestone states + missing solicitor details are demo-seed artifacts, not defects (§2). |
| **Professional-intelligence improvements** | Preserved for the dedicated PI workstream (§7); not built in Phase 0. |
| **Wider TSP issues (outside MCP)** | access-scope-coverage on `request-survey-recommendation.ts` (portal-token route); non-prod ordinary-email interception gap (docs/active/TODO.md). Remain open outside MCP scope. |

Already-verified functionality is NOT reopened (no regression evidence).

## 2. Batch 5 technical findings — classified (read-only investigation, staging fixtures)

**No MCP defects and no canonical defects requiring MCP change.** Evidence: the named fixtures are seeded demo duplicates (`12 Pembroke Villas` ×4, `9 Priory Gardens` ×3, `5 Anchor Mews` ×3; staging-wide `22 Rothamsted Avenue` ×15, `24 Mill Lane` ×13), with milestone states set directly rather than through the availability engine.

1. **Milestones "locked despite preceding complete"** (9 Priory Gardens, 12 Pembroke Villas, 12 Prospect Terrace) → **synthetic seed inconsistency** + legitimate **non-linear-prerequisite** distinction. The MCP read faithfully reports the persisted canonical state (as the app does). *Read-surface (deferred):* name which prerequisite locks a step.
2. **12 Pembroke Villas: exchange complete, completion locked, exchange "overdue"** → **synthetic seed** (VM19/PM26 complete but VM20/PM27 persisted `locked`, not re-derived; `expectedExchangeDate 2026-08-13` stale). The "overdue" flag is a canonical derived-field quirk (date vs today, ignores completion), **not MCP**. *Deferred (canonical):* suppress "overdue" once exchange is recorded.
3. **12 Prospect Terrace: withdrawal in activity while status on_hold; actor "undefined"** → **legitimate historical-vs-current distinction** (status `on_hold`, `0` active hold periods, `2` historical withdrawal activity rows — history ≠ current). No null-actor internal_note rows found; "undefined" is a model rendering of an absent actor field. *Read-surface (deferred):* default an absent actor to "not recorded".
4. **82 Pembroke Road: on hold while chain reports no hold** → **legitimate distinction**: status `on_hold`, `0` active `TransactionHoldPeriod`, and the sale is **not in a chain** (`chainLinkId` null). The coarse status enum ≠ structured hold periods ≠ chain status. *Read-surface (deferred):* surface the status enum alongside holds.
5. **Empty milestone decision histories despite completions** → **historical limitation** (completions predate the decision log). The read correctly returns empty (no fabrication). *Read-surface (deferred):* note "no decision history recorded before the log existed".
6. **5 Anchor Mews: connected-transaction progress ≠ private chain intel** → **legitimate distinction** (shared chain truth vs the agent's private chain-intel notes), compounded by synthetic duplicate rows.
7. **Missing solicitor details + repeated property records** → **synthetic fixture inconsistency** (confirmed duplicates above; some seeds omit solicitor data).

None are release blockers. The deferred read-surface items are small clarity improvements for a later pass.

## 3. Approval experience & discovery — RESOLVED (implemented this closure)

- **Retain-position shows both sides** — `preview_retain_position` now loads the supporting email (`current.basisCorrespondenceKey`) and renders "Supporting (position kept)" alongside "Contradiction (resolved, not deleted)". (The confirmed defect.)
- **Execution-accurate + preservation wording** — bodyLabel "What happens when executed"; "resolve the contradiction in its favour" (not "dismiss/remove"); "Both emails are preserved"; a shared freshness note ("A note is added to this node's chain history … your chain check-in and chase timers are not affected"). Applied to resolve + retain.
- **UK human-readable dates** — evidence dates render "6 December 2026" (shared `ukDate`), across resolve/retain/milestone previews.
- **Reduced repetition** — the retain rows dropped the duplicated contradiction rows now that evidence shows both emails.
- **Cross-conversation discovery enriched** — `list_pending_approvals` now returns heading, property, a consequence summary, the recoverable `[Open for approval]` link (pending), and BOTH deadlines; `listPendingApprovals` carries `approvalExpiresAt` + `executionDeadline`.
- **Approval vs execution deadlines distinguished** — in `list_pending_approvals` + `check_approval_status` wording.
- **Connection info** — `get_connection_info` now reports the agency/business display name + the caller's role, and a friendly environment ("Staging" for preview).
- **Delivery wording** — held effect reads "intercepted on this environment (generated, held, not sent)"; activity continues to separate accepted (`sent`, verified:false) from verified delivery (`delivered`/`opened`).
- **Suppression-reason reconciled** — a shared `suppressionReasonFor` helper drives BOTH the preview (`buildConsequences`) and the executor (`resolveClientNotificationPlan` → the describe layer), so the reason wording matches.

Verified by `mcp:corr-action-verify` (new retain-both-evidence + wording + UK-date asserts) and `mcp:confirm-page-verify` (render unchanged); `tsc` clean. No visual redesign.

## 4. Approval lifecycle policy — migration proposal (NOT applied; awaiting approval)

Founder-approved **in principle**: bind approvals to the originating MCP connection (`grantId`); explicit admin revocation + refresh-replay revocation invalidate that connection's outstanding approvals; ordinary refresh preserves them; reconnection requires fresh approval. Additive, staging-only. **Before applying**, for approval:

- **Schema change (additive):** `ALTER TABLE "McpApproval" ADD COLUMN grant_id text NULL;` plus `CREATE INDEX mcp_approval_grant_idx ON "McpApproval"(grant_id, status);`. Nullable — no backfill. (Staging via `prisma db push`; production needs an authored `migrate deploy` migration — a separate prod gate.)
- **Legacy approval treatment:** existing rows keep `grant_id = NULL`. A NULL `grant_id` is treated as "legacy, user-bound" and behaves exactly as today (so nothing in flight breaks). Only NEW approvals carry a grant_id. No historical execution record is deleted or rewritten.
- **Write path:** stamp `grant_id` from the authenticated request's grant at `createPersistentApproval` (the grantId already rides on the access token → `info.extra.grantId`). `consumeAndExecute`/`consumeApprovalOnTx` additionally require the executing request's grantId to equal the approval's (when non-NULL).
- **Revocation sweep (narrowly scoped):** in `revokeConnection` / `revokeAllForUser` / the replay-detection revoke, within the SAME transaction set `status='expired'` (NOT deleted) on that grant's `status IN ('proposed','approved')` approvals. Refresh rotation does NOT call revoke and keeps the same `grantId`, so legitimate approvals survive.
- **Transaction semantics / concurrency:** the sweep runs in the revoke transaction; `consumeAndExecute` already does `SELECT … FOR UPDATE` on the approval. A revoke that commits first → the execute sees `expired` → refused; an execute that commits first → the sweep's `UPDATE … WHERE status IN ('proposed','approved')` no-ops that row (already `executed`). So concurrent revoke+execute cannot both win — exactly one outcome, no bypass.
- **Security implications:** strictly tightens — a revoked connection's approvals become unusable even by a reconnection; refresh is unaffected. No widening. Preserves auditability (expired, not deleted).
- **Cost impact:** one nullable column + one index; the sweep is one bounded `UPDATE` per revoke (rare, admin-initiated). No new polling/workers/infrastructure. Negligible.

## 5. Authentication lifecycle — status + refresh-retry proposal

Verified (code + tests + native): invalid/expired/**revoked** credentials → **401 + `WWW-Authenticate` resource_metadata**; authenticated-but-forbidden (audience, not-enabled) → **403**; emergency suspension → **503**; refresh **rotation** + **replay detection** (old gen → revoke chain); secure **reconnection** = new grant. Covered by `mcp:auth-verify` + Batch 4 native + live checks. User **deactivation** / **agency-removal** are code-enforced (`resolveMcpIdentity` / `isMcpEnabledForUser` → 403) but were not natively exercised this cycle (noted, not blockers).

**Legitimate refresh retry after a lost response (investigated; NOT implemented):** today a retry with the just-rotated (previous-gen) refresh token is treated as replay → the connection is revoked. A lost refresh RESPONSE therefore looks identical to a replay. **Proposed safe mechanism (needs approval — adds sensitive token storage):** persist the IMMEDIATELY-previous refresh hash + a short grace TTL (e.g. 60s) on the grant; a presented previous-gen token WITHIN grace returns the SAME current token (idempotent refresh) rather than revoking; outside grace, or any older gen, still = replay → revoke. This does **not** weaken replay protection (only a single-step, time-boxed grace on the exact prior token). Because it stores an extra token hash, it is held for your approval before implementation.

## 6. Security release gates — reconciled

- **no-privileged-fallback** → **approved narrowly-scoped canonical boundary, resolved.** The 3 flagged files (`chain-tools-canonical.ts`, `repo/canonical-correspondence-action.ts`, `repo/canonical-pipeline.ts`) use the app client ONLY for chain operations the restricted role is deliberately not granted (chain decision tables, chain-link shared reads), each app-layer-gated (`resolveChainNodeEditScope`/`canEditNodeIntel` + `sideKey`) and approval-bound (`consumeApprovalOnTx`). The test now allowlists exactly these three for `@/lib/prisma`, keeps `commandDb` forbidden everywhere, and adds a tripwire so the allowlist can't grow or go stale. Not a blanket exclusion; justified + documented. **Jest 112/112.**
- **access-scope-coverage** (`request-survey-recommendation.ts`) → **non-MCP, remains an OPEN release gate.** It is a portal-token action (token → one contact → their transaction), a capability-scoped boundary the test's session-scope/superadmin model doesn't cover. Likely safe, but it is outside MCP scope and must be classified/allowlisted or refactored by the wider Law 7 programme before production. **Not silenced; not touched.**

## 7. Professional-intelligence findings — PRESERVED (not built in Phase 0)

For the dedicated TSP Professional Intelligence workstream: property value ≠ priority; keep recorded facts vs assumptions vs recommendations distinct; newest correspondence ≠ authoritative; missing confirmation ≠ event didn't happen; funds released ≠ legal completion; reconcile outstanding chases against later correspondence; respect holds before recommending contact; shared chain state ≠ private intel; repeated addresses ≠ duplicate transactions; avoid unsupported lender/conveyancing assertions; accurate dates/weekdays; prioritise meaningful progression over unnecessary chasing.

## 8. Final Phase 0 status

- **Resolved this closure:** the retain-evidence defect + all §3 approval-experience/read-surface/presentation refinements; the no-privileged-fallback gate (approved boundary, justified allowlist).
- **Classified + deferred:** all Batch-5 findings (§2, synthetic/historical/legitimate — small read-surface items deferred); the connection-bound-approval migration (§4, awaiting your approval); the refresh-retry grace mechanism (§5, awaiting approval); PI findings (§7, separate workstream).
- **Tests/regression:** `tsc` clean; jest `__tests__/mcp` + `__tests__/milestones` **112/112**; `mcp:corr-action-verify`, `mcp:persist-verify`, `mcp:confirm-page-verify` all green. Cost impact of the shipped changes: zero (wording/read-surface/display only; no new queries in hot paths beyond one bounded agency-name read in `get_connection_info` and a `display` column already selected in discovery).
- **Remaining production release gates (open):** (a) the **external-AI data-protection / GDPR gate** — contractual, processing, retention, transfer and customer-authorisation requirements — remains explicitly OPEN; **no live Boardwalk data exposure authorised**; (b) `access-scope-coverage` non-MCP portal-token classification; (c) the connection-bound-approval prod migration + the refresh-retry mechanism (both pending your approval); (d) the non-prod ordinary-email interception backlog item.
- **Targeted native retests genuinely required:** only one — once the connection-bound-approval change lands on staging, re-run the Batch-4 revoke→reconnect flow to confirm the previously-approved action now requires fresh approval (and that ordinary refresh preserves approvals). Nothing else needs re-testing.

**Phase 0 foundation status: COMPLETE and production-quality for the MCP-scoped surface, pending the open release gates above (GDPR/DP gate chief among them).** Ready to proceed to operational capability expansion (Phase 1) once those gates are cleared; the two approved-in-principle changes (connection-bound approvals, refresh-retry) can land on staging under their stated approval boundaries without blocking Phase 1 planning.
