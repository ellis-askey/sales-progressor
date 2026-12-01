# 35 — Connected Intelligence (MCP): Phase 0 closure & Phase 1 resumption handover

**Definitive, self-contained handover. Sufficient for a fresh Claude Code session to resume with no prior conversation.**
Date: 2026-12-01. Author: Connected Intelligence (Phase 0). Development paused ~48h.

---

## 0. TL;DR

Phase 0 (the MCP "Connected Intelligence" foundation) is **COMPLETE and independently verified on STAGING** at commit **`3f8b4a05`** (plus the unpushed docs commit `339b84c1`). This is **staging foundation acceptance only — NOT production release authorisation.** Several release gates remain open (GDPR/DP chief among them). No production deploy, no live Boardwalk data, no Phase 1 work has been done. Resume by reading this doc + [doc 34](34-phase0-closure.md) + [doc 32](32-phase0-acceptance-programme.md), then begin Phase 1 per the capability audit ([doc 28](28-mcp-capability-audit.md)/[29](29-mcp-capability-roadmap.md)).

## 1. Final implementation status + deployed staging commit

- **Deployed staging commit:** `3f8b4a05` ("feat(mcp): connection-bound approvals"). Verify via `https://salesprogressor-git-staging-ellis-askeys-projects.vercel.app/api/healthz` → `commitSha`.
- **Stable staging alias:** `salesprogressor-git-staging-ellis-askeys-projects.vercel.app`. Vercel auto-aliasing is broken for this project — **after any staging push run `npm run staging:alias`** to repoint it (see [reference_vercel_master_webhook_flake] / scripts/point-staging-alias.mjs).
- All five native acceptance batches + the connection-bound-approval final pass: **PASSED natively + independently DB-verified.**

## 2. Current MCP capability inventory (the live tool surface)

The connector is **`The Sales Progressor`** (realm `tsp`), served at `app/api/mcp/route.ts` (Streamable HTTP, OAuth-gated). Tools (read-only unless marked **[write]**; every write is human-approval-gated + idempotent):

- **Discovery/overview:** `list_sales`, `search_sales`, `get_pipeline_overview`, `get_sale_details`, `get_sale_milestones` (now with optional `includeDecisionHistory`), `get_sale_activity`, `get_sale_tasks`, `get_sale_contacts`, `get_connection_info` (identity/agency-name/role/env), `get_evidence_log`.
- **Correspondence:** `get_correspondence`, `search_inbound_correspondence`.
- **Chain intelligence:** `get_chain_status`, `get_chain_assessment`, `get_chain_checkins`, `save_chain_intel` **[write]**, `set_chain_progress` **[write]**, `log_chain_update` **[write]**, `set_chain_solicitor` **[write]**, `set_chain_progress`/`mark_chain_chased`/`mark_chain_complete`/`confirm_chain_ready` **[write]**, and the evidence-chronology resolution pair `preview_chain_resolution`→`confirm_chain_resolution` **[write, approval-gated]** and `preview_retain_position`→`confirm_retain_position` **[write, approval-gated]**.
- **Milestones:** `preview_milestone_confirmation`→`confirm_milestone` **[write, approval-gated]**.
- **Tasks:** `create_task`, `complete_task`, `amend_task`, `reschedule_task`, `snooze_task` **[write, idempotent, no approval]**; `add_sale_note` **[write]**.
- **Comms:** `prepare_email`/`preview_email`→`send_email` **[write, approval-gated]**.
- **Approval lifecycle:** `check_approval_status`, `list_pending_approvals` (cross-conversation discovery; now exposes heading/property/consequence/recoverable link/both deadlines).

(~39 tools. The synthetic/express transports in `lib/mcp/http/server.ts` + `scripts/mcp-*` are dev-only doubles.)

## 3. Canonical services + architectural patterns established

- **Restricted DB role (`tsp_mcp`):** all MCP data access goes through `McpPrisma` (`lib/mcp/db/canonical-client.ts`) — a Prisma client bound to the `tsp_mcp` role, per-request GUC-scoped (`withScope`/`withScopeAndActor`/`withActor`), RLS-enforced, **no privileged fallback** (guarded by `__tests__/mcp/no-privileged-fallback.test.ts`). The ONE approved exception is the chain controlled-reapplication/chain-intel path (3 files use the app client for chain tables the restricted role isn't granted; app-layer-gated + approval-bound; allowlisted + tripwired in that test).
- **Canonical milestone transition mechanism** (`lib/services/milestone-transition.ts`): the SINGLE authority-state writer (`applyMilestoneTransition`) — one state write + one atomic `EvidencePositionDecision`; `basisKind` ∈ evidence|manual|reapplication|conflict_unresolved; positionKey = `sha256(agency:<id>:<side>|transaction|<txId>|milestone:<code>)`; `milestoneConfirmStateVersion` = `"<status>@<seq>"` (status + authority seq, the ABA guard).
- **Evidence-chronology (doc 31 v2):** three distinct layers — EVIDENCE (`CorrespondenceAction`, append-only), DECISIONS (`EvidencePositionDecision`, append-only authority log; current authority = greatest-seq non-conflict decision), CANONICAL (`ChainNodeStepMark`/`MilestoneCompletion`). Contradictions are surfaced as `conflict_unresolved`, never auto-applied; dates never rank authority.
- **Persistent approvals (`lib/mcp/actions/persistence.ts`):** `createPersistentApproval` (bound to action+agency+sale+payloadHash+stateVersion+**grantId**), human-approved via the confirm page (`lib/mcp/http/confirm-page.ts`, canonical-auth styled), consumed once via `consumeAndExecute`/`consumeApprovalOnTx` (FOR UPDATE, idempotency-keyed, atomic apply).
- **Connection-bound approvals (NEW):** `McpApproval.grant_id` binds each approval to its originating `McpOAuthGrant`; execution requires the same connection; revocation (admin/replay) expires that connection's outstanding approvals in-transaction; ordinary refresh rotation preserves them.
- **OAuth (`lib/mcp/oauth/*`):** per-request identity re-resolution (`identity.ts`), refresh rotation + replay-detection (`db-store.ts` `rotateRefresh`), connection revocation (`revokeConnection`/`revokeAllForUser`), audience-bound tokens.
- **Confirmation system effects (`lib/services/mcp-confirm/*`):** post-commit effects (client notification, cc events) via a durable effect ledger; on non-prod, client notifications are HELD (intercepted), never sent.
- **Delivery interception (`lib/services/mcp-controls.ts`):** `getMcpDeliveryMode()` forces `intercept` on any non-production `VERCEL_ENV` — MCP-originated email never leaves staging. (Distinct from ordinary chase email — see gate 3.)

## 4. Security / auth / approval / evidence / execution guarantees (all verified)

- **Multi-tenant isolation** via RLS on the restricted role; cross-tenant + cross-chain substitution refused.
- **Auth lifecycle:** 401 + `WWW-Authenticate` (RFC 9728) for invalid/expired/**revoked** credential → re-auth; 403 for authenticated-but-forbidden (audience, not-enabled, deactivation/agency-removal); 503 for emergency suspension; refresh **rotation + replay→revoke**; revoked connection can't read or execute (checked at the route layer before business logic).
- **Approvals:** human-confirmed (Claude cannot approve its own — DB trigger), one-time, bound (action/agency/sale/payload/authority-state/expiry/**connection**), replay-refused, **ABA-safe** (`state_version` carries the authority seq), stale → fresh-preview. Connection revocation invalidates outstanding approvals; reconnection requires fresh approval.
- **Execution:** idempotent (one `McpIdempotencyKey` per approval), atomic (apply co-commits with the decision), concurrency-safe (FOR UPDATE; revoke vs execute → exactly one outcome).
- **Honesty:** recorded ≠ verified; held ≠ sent; sent (accepted) ≠ delivered (webhook-verified); missing ≠ false; evidence assertion ≠ applied outcome.

## 5. Acceptance + regression test results

- **Native:** Batches 1–5 + connection-bound final pass — all PASSED, each independently DB-verified (recorded in [doc 32](32-phase0-acceptance-programme.md)).
- **Automated (all green at `3f8b4a05`):** `npx tsc --noEmit` clean; `npx jest __tests__/mcp __tests__/milestones` **112/112**; `npm run mcp:corr-action-verify` (evidence/chain/milestone/ABA/retain-both-evidence); `npm run mcp:persist-verify` (approvals/idempotency/connection-bound block); `npm run mcp:confirm-page-verify` (approval-page render, all states, light+dark, desktop/mobile/narrow). `mcp:auth-verify` covers OAuth rotation/replay/401-403/revocation.
- **Known failing (NON-MCP, open gate):** `__tests__/multi-tenant/access-scope-coverage.test.ts` — `request-survey-recommendation.ts` portal-token route (gate 2).

## 6. Outstanding PRODUCTION release gates (must clear before any prod enablement)

1. **External-AI data protection / GDPR / customer authorisation** — contractual, processing, retention, transfer requirements. **OPEN. No live Boardwalk data exposure authorised.**
2. **Wider Law 7 access-scope** — `app/actions/request-survey-recommendation.ts` (non-MCP portal-token boundary); classify/allowlist or refactor in the Law 7 programme.
3. **Non-production ordinary-email interception** — ordinary automated chases are NOT hard-intercepted on staging (only MCP comms are); `EMAIL_SANDBOX_MODE` empty. See `docs/active/TODO.md`.
4. **Production connection-bound-approval migration** — staging done (surgical ALTER); prod needs an authored `prisma migrate deploy` migration adding `McpApproval.grant_id` (nullable) + `mcp_approval_grant_idx`, plus the legacy sweep. **Separate prod gate.**
5. **DPoP/mTLS proof-of-possession** for safe refresh-retry — deferred (see §7).

## 7. Deferred improvements + rationale

- **Safe refresh-retry after a lost response:** a previous-token hash cannot distinguish a legitimate retry from a stolen-bearer-token replay (both present the same token). Safe only with proof-of-possession (DPoP/mTLS) binding the token to a client key — needs client support + per-connection key storage + a new crypto path. **Deferred; strict replay (rotated-out token → revoke) retained.**
- **Read-surface clarity (Batch-5 deferred):** explain which prerequisite locks a step; default an absent actor to "not recorded"; surface the status enum alongside holds; note "no decision history before the log existed". None are defects.
- **Canonical derived-field:** suppress the "exchange overdue" flag once exchange is recorded (canonical, non-MCP).
- **Professional Intelligence workstream (NOT built in Phase 0):** property-value ≠ priority; facts vs assumptions vs recommendations; newest ≠ authoritative; missing ≠ didn't-happen; funds-released ≠ completion; reconcile chases vs later correspondence; respect holds; shared ≠ private; repeated address ≠ duplicate; no unsupported lender/conveyancing claims; accurate dates/weekdays; progression over chasing. Preserved for its own workstream.

## 8. Phase 1 scope (from the existing capability audit)

Read [doc 28 (mcp-capability-audit)](28-mcp-capability-audit.md) + [doc 29 (mcp-capability-roadmap)](29-mcp-capability-roadmap.md) first — they define Phase 1. Direction: **operational capability expansion** on the Phase-0 foundation (broader read/intelligence coverage and additional approval-gated write capabilities), NOT changes to the security/approval/evidence core. Do not start Phase 1 until the founder authorises it.

## 9. Documentation references

- Acceptance programme + all batch results: [doc 32](32-phase0-acceptance-programme.md).
- Consolidated closure report: [doc 34](34-phase0-closure.md).
- Evidence-chronology architecture: [doc 31](31-evidence-chronology-schema-proposal.md) (v2).
- Chain intelligence: [doc 26](26-chain-intelligence-plan.md); inbound correspondence: [doc 27](27-inbound-correspondence-plan.md).
- Capability audit/roadmap (Phase 1): [doc 28](28-mcp-capability-audit.md) / [doc 29](29-mcp-capability-roadmap.md).
- Scripts registry: `docs/SCRIPTS_REGISTRY.md`. Non-prod delivery backlog: `docs/active/TODO.md`.
- Repo laws + conventions: `CLAUDE.md` (root) + `docs/PRODUCT_TRUTH.md`.

## 10. Exact repository / environment / migration state

- **Repo:** `ellis-askey/sales-progressor`. **Branch:** `staging`. **Default/prod branch:** `master` (prod deploy = `git push origin staging:master` — DO NOT do this; not authorised).
- **HEAD:** `339b84c1` (docs). **Pushed:** `origin/staging` is at `3f8b4a05` (the deployed code); HEAD is **ahead by 1** unpushed docs commit (`339b84c1`) + whatever this session commits (docs only, local).
- **Staging DB (Supabase `etidawkbqctarmsdjoxp`, eu-west-1):** the additive `McpApproval.grant_id` (nullable) + `mcp_approval_grant_idx` were applied by a **surgical idempotent ALTER** (not a broad `db push`); the legacy sweep expired 17 outstanding `grant_id`-NULL approvals (records intact). **Production DB (`gmkfustgwipgihpmpjpr`) has NOT been migrated.**
- **Env:** staging runs `VERCEL_ENV=preview` → MCP delivery hard-intercepted. `EMAIL_SANDBOX_MODE` on preview is empty (gate 3). Flags live in Vercel (`vercel env ls preview`), not the repo.
- **Prisma:** run `npx prisma generate` before `tsc` if the client is stale. Delete `.next/dev/types/validator.ts` if a torn dev-server write causes spurious tsc errors.

## 11. Uncommitted / unpushed work (MCP vs unrelated)

- **MCP Phase-0 work: fully committed** (the arc `25fb84a0 → 339b84c1`). `3f8b4a05` is pushed+deployed; `339b84c1` (docs) + this session's closure/handover doc commit are **local, unpushed** (per the "commit locally" instruction — no deploy).
- **Interleaved on the branch but NOT MCP (someone else's committed work):** `f06f8882` + `370381d5` (chain-rail UI). Leave as-is.
- **Uncommitted + NOT mine (pre-existing session dirt — DO NOT commit):** ~66 unrelated dirty files (`app/dev/**`, `components/proposal/**`, `docs/design-system/**`, `app/proposal/**`, etc.) + `docs/active/connected-intelligence/26-chain-intelligence-plan.md` (modified by others). These were dirty before this work and are unrelated to MCP.

## 12. Recommended starting point when development resumes

1. Read this doc + [doc 34](34-phase0-closure.md) + [doc 28](28-mcp-capability-audit.md)/[29](29-mcp-capability-roadmap.md).
2. Confirm staging is live: `curl …/api/healthz` → `3f8b4a05` (or newer); if the alias drifted, `npm run staging:alias`.
3. Decide with the founder whether to (a) clear a release gate (GDPR/DP, Law 7, prod migration), or (b) begin Phase 1 capability expansion. Do not assume; ask.
4. The push the docs commits need: `git push origin staging` (safe; staging only) when the founder is ready to resume.

## 13. Implementation + approval boundaries (standing)

- **No production deploy / no prod migration / no live Boardwalk data** without explicit founder approval.
- **No schema migration or material security-model change** without approval (the connection-bound prod migration + DPoP/mTLS are pre-scoped but still gated).
- **Do not weaken** replay protection, approval binding, tenant isolation, concurrency safeguards or the no-privileged-fallback boundary.
- **Preserve** acceptance fixtures (the `[CHRONOLOGY TEST]` chain, 22 Elm Grove, 22 Elm Rise histories) — read-only.
- **Commit discipline:** stage explicit MCP paths only; never sweep the ~66 unrelated dirty files.

---

## Resumption prompt (paste when returning)

> Resume the Connected Intelligence (MCP) work for The Sales Progressor. Read `docs/active/connected-intelligence/35-phase0-handover.md` first — it is the definitive Phase 0 closure + Phase 1 resumption handover and is self-contained. Phase 0 is complete and verified on STAGING at commit `3f8b4a05` (docs commits may be unpushed); this is staging foundation acceptance only, NOT production authorisation. Do not start Phase 1, deploy to production, run a production migration, or touch live Boardwalk data without my explicit go-ahead. First confirm staging healthz still serves `3f8b4a05` (or newer) and tell me the open release gates; then ask me whether to clear a gate or begin Phase 1 per docs 28/29. Preserve the acceptance fixtures and never commit the ~66 pre-existing unrelated dirty files.
