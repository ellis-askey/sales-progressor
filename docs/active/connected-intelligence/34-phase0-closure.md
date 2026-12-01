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

---

## Phase 0 closure addendum (2026-12-01) — connection-bound approvals implemented; refresh-retry analysed

### A. Connection-bound approvals — IMPLEMENTED (staging only, commit `3f8b4a05`)

Additive, approved, staging-only. Production migration NOT performed.

- **Schema:** `McpApproval.grant_id` (nullable) + `mcp_approval_grant_idx`. Applied to staging by a surgical idempotent `ALTER TABLE … ADD COLUMN IF NOT EXISTS` + `CREATE INDEX IF NOT EXISTS` (not a broad `db push`), so only the additive change landed. The Prisma model and the `mcp-persistence.ts` fallback DDL both carry it.
- **Binding:** the request's grant flows request → `McpActor.grantId` (`app/api/mcp/route.ts` → `in-app.ts`) → `createPersistentApproval` (stamped on INSERT). The synthetic/express path has no grant → `NULL` (legacy).
- **Execution:** `consumeAndExecute` + `consumeApprovalOnTx` enforce `executingGrantId === approval.grant_id` (when non-null) via `checkGrant`, so a **reconnection cannot execute a previous connection's approval**. All prior actor / tenant / payload / authority-state / expiry validation is retained.
- **Revocation sweep:** `revokeConnection` / `revokeAllForUser` / refresh-replay revocation expire that connection's outstanding (`proposed`/`approved`) approvals **in the same transaction** as the grant revoke; `executed`/`rejected` records are preserved. **Ordinary refresh rotation keeps the same `grantId` and does NOT sweep**, so legitimate approvals survive refresh.
- **Concurrency:** revoke and execute serialise on the `McpApproval` row (execute `SELECT … FOR UPDATE`; revoke `UPDATE … WHERE status IN ('proposed','approved')`) with consistent lock ordering — exactly one outcome (`executed` XOR `expired`), no double, no bypass.
- **Legacy treatment:** the outstanding `grant_id`-NULL approvals were swept to `expired` on staging — **17 rows** (records intact; 28 `executed` + 3 `rejected` untouched). The two previously-approved-but-unexecuted acceptance approvals (`f6f3eaed` on 22 Elm Grove, `0c092d3f` on 22 Elm Rise) are now `expired` with their rows preserved; no decision history touched.

**Verified:** `mcp:persist-verify` gains a connection-bound block — same-connection executes; reconnection refused; admin revocation + replay-detection revocation expire outstanding approvals; an un-revoked connection's approval stays approved (refresh-safe); `revoke-all` expires the user's approvals; the legacy sweep expires `grant_id`-NULL; concurrent revoke+execute yields exactly one outcome — **ALL PERSISTENCE CHECKS PASSED**. `mcp:corr-action-verify` green; jest mcp+milestones **112/112**; `tsc` clean.

### B. Refresh retry after a lost response — ANALYSED → retain strict replay, DEFERRED

**Scenario:** client refreshes with token T (gen n); server rotates to T′ (gen n+1); the response carrying T′ is lost; the legitimate client retries with T.

**Why a previous-token hash ALONE is not safe (your question):** the server cannot distinguish the legitimate client from an attacker who stole T — both present the **identical bearer token** T, and a bearer token is a pure capability (possession = authorisation). Within any grace window, a thief presenting the stolen T would **also** receive the live successor T′, obtaining valid non-revoked credentials; worse, the thief and the client would both then hold T′ — a silently forked, undetectable session. A previous-token hash proves only "this was a valid prior token", never "this is the same client that legitimately rotated it" — exactly the property a safe retry needs and a hash cannot provide.

**What would make it safe:** proof-of-possession binding the token to a client-held secret the thief lacks — RFC 9449 **DPoP** (the client signs each refresh with a private key; the server verifies against the key bound to the connection) or RFC 8705 **mTLS-bound** tokens. Then a stolen bearer token alone is useless and a grace retry is safe (the thief cannot produce the signature). This requires: (a) the MCP client supports DPoP/mTLS (not guaranteed for third-party clients), (b) storing the client's public key / cert thumbprint per connection (additional sensitive material + key management), (c) a signature check on every refresh (new crypto path) — i.e. additional sensitive storage + a material token-security-model change.

**Decision (per your instruction):** because the mechanism cannot safely distinguish a legitimate retry from a stolen-token replay without proof-of-possession infrastructure — and you directed me not to introduce recoverable token storage, weaken replay protection, or implement an insecure grace window — I **retain the existing STRICT replay behaviour** (a rotated-out refresh token presented again revokes the connection) and classify the safe-retry improvement as **DEFERRED**, contingent on a future decision to adopt DPoP/mTLS-bound tokens. This does not block Phase 0: a lost refresh response is rare and fully recoverable by re-authentication (the client re-runs the OAuth flow), and strict is the secure default.

### C. Targeted native acceptance sequence (run after this deploy verifies)

As Emily on the stable staging endpoint (confirm `get_connection_info` shows the new commit + "Staging"). The legacy sweep expired the old approvals, so use fresh actions on a **non-fixture** sale (e.g. 22 Elm Rise is fine to confirm→reverse freely; do not touch the chrono chain or 22 Elm Grove).

1. **Refresh preserves approvals.** Generate a milestone approval, approve it in TSP, leave it a few minutes so the connection refreshes its token, then execute → **succeeds** (refresh did not invalidate it).
2. **Admin revocation invalidates; reconnection requires fresh approval.** Generate + approve a new milestone approval (do NOT execute). Revoke your connection in the admin panel. Reconnect. (a) Ask to execute the previous approval → **refused** (expired / belongs to a different connection); (b) `list_pending_approvals` no longer offers it; (c) generate a **fresh** approval, approve, execute → **succeeds**.

Everything else you listed — replay-detection revocation, concurrent revoke+execute, legacy treatment, cross-tenant/cross-connection isolation, deactivation/agency-removal/suspension 403/503 — is covered by the automated suites (`mcp:persist-verify`, `mcp:auth-verify`) and does not need a native pass.

### D. Final Phase 0 status

**MCP-scoped foundation: COMPLETE** (all authorised fixes shipped + verified on staging; connection-bound approvals live on staging). **Remaining production release gates (explicitly tracked, unchanged):**
1. **External-AI data-protection / GDPR gate** — contractual, processing, retention, transfer, customer-authorisation — **OPEN; no live Boardwalk data exposure authorised.**
2. **Wider Law 7 access-scope finding** (`request-survey-recommendation.ts`, non-MCP portal-token boundary).
3. **Non-production ordinary-email interception** backlog (`docs/active/TODO.md`).
4. The **connection-bound-approval PRODUCTION migration** (staging done; prod is a separate authored `migrate deploy` gate) and the **DPoP/mTLS refresh-retry** mechanism (deferred, needs approval).

Phase 0 is ready to be formally closed once the single targeted native sequence (C) passes. No production deploy, live Boardwalk access, or Phase 1 implementation performed.
