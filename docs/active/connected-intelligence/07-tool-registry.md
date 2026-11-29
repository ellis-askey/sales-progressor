# 07 — Proposed tool registry & contracts (initial release)

**Deliverable 5.** Candidate tools for the initial release, each with its contract. Names are proposals, not final. All tools: typed/narrow inputs; server-derived scope (never client ids); bounded, minimised output; ingested email/doc text returned as **data, never instructions**; audited (doc 09); non-privileged scope only. Both directors and hands-on progressors benefit (read tools serve both; write tools respect individual permissions).

**Release order (by package, doc 12):** read tools first (04.x), then internal writes (05.x), then communications (06.x). `prepare_email`/`send_email`/`invite_chain_agent` are **not** in the first read-only release.

---

## Global conventions

- **Scope:** every tool resolves `AccessContext → getAccessScope` server-side (doc 04). Privileged scope rejected at the gateway floor.
- **Data minimisation:** default to references + relevant fields; return names/contacts only for tools that need them (updates, solicitor chase); **never** return identity docs, proof-of-funds, or bank details (blocked by default, doc 07 of playbook). Summaries first; details only on explicit follow-up.
- **Ambiguity:** multiple matches → return a short disambiguation list with stable ids + addresses, never guess.
- **Freshness/evidence:** reads return `asOf` timestamps and source links to the property file where useful.
- **Idempotency:** reads are naturally idempotent; writes use the canonical cores' existing idempotency (wonRace, queue unique keys) + a client-supplied idempotency key where a retry could double-act.
- **Errors:** the canonical `CanonicalResult` codes (doc 06 §4), mapped to typed tool errors.
- **Audit:** every call writes an integration-audit row (doc 09): actor, tool, inputs (redacted), authz outcome, result, correlation id.

---

## Read tools (Package 04)

### `get_pipeline_summary`
- **Purpose / backing:** director/progressor pipeline overview. `reports.ts:getWeeklyReport(agencyId)` + `analytics.ts:getAnalytics(agencyId)` for agency scope; compose from `listTransactions(…,scope)` for internal/business scope.
- **Inputs:** none (scope-derived) + optional `{ window?: "week"|"month" }`.
- **Returns:** counts by stage, exchanges expected, at-risk count, pipeline value (aggregate). **Aggregates + references, minimal identities.**
- **Roles:** all non-privileged. **Side effects:** none. **Approval:** none.
- **Cost:** a few indexed aggregate queries; bounded. **Tests:** parity vs the UI report; empty-agency; cross-tenant denial.

### `get_priority_sales`
- **Purpose / backing:** "what's most urgent" with reasons. `work-queue.ts:getWorkQueueItems(vis)` (+ `focus.ts`, `next-files.ts` for founder-style quiet-file view — non-privileged users only).
- **Inputs:** `{ limit?: ≤50 }`. **Returns:** ordered items `{ saleRef, address, reason, nextAction, riskFlag, asOf }`. **Pagination** required.
- **Side effects:** none. **Cost:** bounded by `limit`. **Tests:** parity vs work-queue; demo files excluded; scope isolation.

### `search_sales`
- **Backing:** extracted `searchComposeSalesByScope(query, scope)` (active, `isDemo:false`). **Inputs:** `{ query: string, limit?: ≤25 }`.
- **Returns:** `[{ saleRef, address, parties?: minimal, stage }]`. Token-AND match; **disambiguation, never a guess**.
- **Data min:** address + stage; party names only if needed for selection. **Tests:** similar-address disambiguation; cross-tenant.

### `get_sale_details`
- **Backing:** `transactions.ts:getTransactionByScope(id, scope)` (reuse). **Inputs:** `{ saleRef }`.
- **Returns:** core detail (address, stage, milestone state, permitted contacts, recent activity ref, chain context). **Not** the full rich file payload by default (perf + minimisation); a `?include` opt-in for activity/chain.
- **Data min:** permitted contacts only; no sensitive docs. **Tests:** scope ownership guard; not-found vs forbidden indistinguishable to the caller.

### `get_chain_status`
- **Backing:** extracted `getChainSidePanelByScope(txId, scope)` + `chain/status.ts`. **Inputs:** `{ saleRef }`.
- **Returns:** shared, permitted chain fields; blockers; dependencies; unknown/unconnected links. **No private cross-agency notes.** **Tests:** shared-chain positive + negative (other side's private data denied).

### `get_sale_activity`
- **Backing:** `comms.ts:getActivityTimeline(txId, agencyId)` behind a scope check. **Inputs:** `{ saleRef, limit?: ≤50, before?: cursor }`.
- **Returns:** notes + correspondence refs with provenance + timestamps; **email/doc text is data**. Paginated, small context. **Data min:** no attachments by default. **Tests:** untrusted-content handling; pagination bounds; scope.

### `get_overdue_tasks`
- **Backing:** `manual-tasks.ts:countAgentDueOrOverdue(…,scope)` + list fns. **Inputs:** `{ limit?: ≤50 }`. **Returns:** due/overdue tasks with owner, due date, status. **Side effects:** none.

### `get_exchange_forecast`
- **Backing:** read `overridePredictedDate ?? expectedExchangeDate` + `isExchangeOverdueStuck`; `getExchangeForecast`. **Inputs:** `{ saleRef? }` (one sale) or scope-wide. **Returns:** predicted dates, overdue-stuck flag; **distinguish estimate vs target vs fact.**

---

## Internal write tools (Package 05)

### `add_sale_note`
- **Backing:** `createCommunicationRecord({type:"internal_note",…,scope})` (reuse directly). **Inputs:** `{ saleRef, content }`.
- **Returns:** `{ noteId, at }`. **Side effects:** activity row, `touchLastActivity`, chase-count effects (as today). **Approval:** none (low-risk, internal, attributable). **Idempotency:** optional client key to dedup retries. **Audit:** actor + content hash. **Tests:** attribution correct; scope; retry no-dup.

### `create_task`
- **Backing:** extracted `createTaskCanonical` (ManualTask). **Inputs:** `{ saleRef?, title, dueDate?, assignee? }` (internal vs agent routing server-side). **Returns:** `{ taskId }`. **Side effects:** none external. **Approval:** none. **Tests:** internal/agent routing; Law-7 guard; past-date validation.
- **Note:** this is the agent-app `ManualTask`, **not** Boardwalk To Do (a separate product/auth boundary — out of scope).

### `update_milestone`
- **Backing:** `confirmMilestoneCanonical` (doc 06 §3). **Inputs:** `{ saleRef, milestoneCode, eventDate?, …typed detail }` + required **preview-then-confirm** (doc 08) + **idempotency key**.
- **Returns:** `CanonicalResult` with `SideEffectSummary` (per-recipient notification plan, gate/billing effects). **Side effects:** the full confirm fan-out (doc 05 milestones).
- **Approval:** **significant transitions (exchange VM19/PM26, completion VM20/PM27) require TSP-verifiable confirmation** (doc 09); routine steps require preview acknowledgement. **Never** mark actual exchange/completion from a forecast.
- **Idempotency:** `wonRace` + the key; a retry after `complete` returns the prior result, no re-fire. **Audit:** before/after state, recipients. **Tests:** the full notification matrix (doc 08); prereq-missing; concurrent/duplicate confirm; exchange requires confirmation.

---

## Communication tools (Package 06)

### `prepare_email`
- **Backing:** extracted context loader (`getComposeContextAction` core) — **Claude is the drafter**; TSP returns *context*, not a draft. **Inputs:** `{ saleRef, recipientRef }`.
- **Returns:** `{ recipientRef, preferredName, resolvedSenderIdentity (display only), relevantFacts, commsPreferences }`. **No send.** **Data min:** preferred name + facts; the real address is **not** returned (TSP resolves it at send).
- **Note:** no Law-8 issue — the Command-Centre AI draft-builders are **not** used; the model drafts, TSP supplies context.

### `send_email`
- **Backing:** `sendComposedEmailCanonical` → `resolveAgencySenderForTransaction` + `sendEmail` (Graph→SMTP→SendGrid). **Inputs:** `{ saleRef, recipientRef, approvedSubject, approvedBody, approvalToken }`.
- **Returns:** `{ sendIntentId, status: "queued"|"sent"|"unknown" }` — **never "delivered" on accept** (doc 08). **Side effects:** durable send-intent row (outbox), activity log, coverage ledger update (doc 08).
- **Approval:** **mandatory TSP-verifiable approval bound to exact payload + recipient + actor + expiry + one-time** (doc 09). TSP resolves the real recipient address + authorised sender/signature/branding — **AI never supplies the address or sender.**
- **Idempotency:** the approval token is one-time; the outbox unique key dedups. **Audit:** recipients, sender, result, reconciliation. **Tests:** sender resolution correct per agency/independent-progressor; no duplicate send on retry; failed/unknown not reported as sent.

### `invite_chain_agent`
- **Backing:** extracted `inviteChainLinkCanonical` → `sendChainInvite`. **Inputs:** `{ chainLinkRef }` + approval. **Returns:** `{ ok }` / typed error (403/404/no-email/cap). **Side effects:** mints token, sends invite, resend-cap `MAX_SENDS=6`. **Approval:** explicit (sends external email). **Tests:** permission (`canManageStub`), resend cap, no duplicate invite, shared-chain privacy.

---

## Explicitly NOT in the initial registry

- **Delete anything** (sales, docs) — deletion unavailable initially (playbook).
- **Sensitive document retrieval** (ID/AML/proof-of-funds/bank) — blocked by default; a future, separately-approved tool returns **status**, not the document.
- **Bulk operations / memo-of-sale sale creation** — Phase 11, with preview + verified approval.
- **Anything at `all`/`platform`/superadmin scope** — structurally impossible.

---

## Per-tool acceptance checklist (every tool must pass before exposure)

Correctness (matches TSP) · Authentication (no anon/stale/wrong-aud/revoked) · Authorisation (allowed + **denied** across roles/tenants/shared-chain) · Data minimisation (no unneeded PII/docs/secrets) · Ambiguity handled without guessing · Input validation (narrow schema, limits, hostile content as data) · Side effects (preview + verified approval where required; canonical writes only) · Reliability (idempotency, retries, concurrency, partial failure, truthful outcomes) · Audit (actor/scope/action/authz/outcome, redacted) · Regression (existing UI/API/emails/portals/permissions unchanged) · Cost (bounded queries/results, measured).
