# Phase 4 — Batch 4B implementation report (exchange, completion, reconciliation)

**Status 2026-12-23: Batch 4B + D-8 CLOSED — accepted by the founder after full browser + native MCP
acceptance and read-only DB verification; staged on `staging` via merge `d14d8ae6`. See the closure record
(doc 59) for the accepted outcomes, retained verification limitations and outstanding production release
gates. No production promotion. Batches 4C–4E not started.** (History: implemented + locally verified
2026-12-13 on the isolated branch `mcp/phase4-batch-4b` carrying Batch-4A closure `313cf64a`.) Governance:
plan doc 50 §Batch-4B; Batch 4A closed (doc 51 §16); all inherited gates preserved.

---

## 1. Capabilities + tool contracts (four tools, all Class C)

| Tool pair | Canonical operation | Primary codes |
|---|---|---|
| `preview_confirm_exchange` → `confirm_exchange` | `confirmExchangeReconciliationFlow` (extracted from `confirmExchangeReconciliationAction`) | VM19 / PM26 (+ bilateral partner) |
| `preview_confirm_completion` → `confirm_completion` | same flow | VM20 / PM27 (+ bilateral partner) |

Each preview computes the canonical **reconciliation sweep list** (`computeExchangeReconciliationList`),
the canonical **billing outcome** (`describeExchangeBilling`), chain membership and the bilateral
partner, mints a bound approval, and discloses everything on BOTH the raw MCP payload and the approval
display. Each execute re-derives the same, binds a **compound stateVersion**, and delegates to the
`lib/services/mcp-exchange` bridge. "Do not treat an anticipated exchange as one that occurred" is
stated in the tool description; the human sees the exact outstanding steps + fee before approving.

## 2. Canonical services reused / extracted (no parallel logic; UI byte-identical)

- **Extracted behaviour-preservingly from `app/actions/milestones.ts`** (the `createSaleFlow`
  precedent — a flow in a `"use server"` module imported by an MCP bridge, shipped in Phase 3):
  - `confirmExchangeReconciliationAction` → thin wrapper (ownership guard + revalidates) that calls the
    new exported **`confirmExchangeReconciliationFlow(actor, input, opts?)`**. The flow is the original
    body verbatim; `opts.runDeferred` carries the post-response fan-out (UI passes Next `after()`, the
    bridge awaits inline); `opts.mcp` injects the app client + the in-tx **approvalHook** (consumed
    BEFORE any mutation) + `decisionApprovalRef` (threaded onto the sweep, primary and counterpart
    decisions). The UI path passes neither opt → identical execution (verified by the 4A parity suite
    re-run + grep that no UI caller passes `mcp`).
  - `getExchangeReconciliationList` → thin wrapper over exported **`computeExchangeReconciliationList(txId, defId, db)`** (same list: outstanding = not complete/NR, retired enquiry codes excluded, completion codes excluded on an exchange confirm, round-scoped).
- **Reused unchanged:** `completeMilestone` (which itself calls `maybeStampExchange` — so billing is
  inherent, no MCP billing logic), `applyMilestoneTransition` (append-only decisions),
  `maybeUnlockExchangeGate`/gate flips, `maybeAutoCompleteTransaction`, `evaluateTransactionReminders`,
  the push/portal/auto-counterpart/completion-pack fan-out, `handleExchangeReversal`, `computeFee`.
- **New read-only billing preview `describeExchangeBilling`** — co-located in the canonical
  `lib/services/billing-trigger.ts` (NOT in MCP), a **read-mirror of `maybeStampExchange`** reusing
  `computeFee` for the amount. A test asserts its prediction equals the actual stamp, so drift is
  caught (§4). Branches: already-billed · external-progression (agency never billed) · demo ·
  self-managed-free · trial-free · first-outsourced-free (£0 net, still billed) · agency-fee.
- **New bridge `lib/services/mcp-exchange.ts`** — `executeConfirmExchangeReconciliationWithApproval`,
  reusing the Batch-4A **`guardAndConsume`** (now exported): D-6 fail-closed → `scopeOwnershipWhere`
  re-check → `consumeApprovalOnTx` (compound-stateVersion ABA + connection grant + single-use), all
  in-tx, pre-mutation; co-commits the approval with the whole sweep + confirmation.
- **New tools `lib/mcp/exchange-tools-canonical.ts`** (registered in `http/in-app.ts` + `http/server.ts`):
  imports NO `@/lib/prisma` (allow-list clean — the privileged helpers are dynamically imported behind
  the bridge); the billing + reconciliation reads run on the restricted scoped client.
- **New disclosure helper `exchangeCompletionDisclosure`** in `lib/mcp/preview-disclosure.ts`.

## 3. Approval-bypass prevention — D-3

- **Entry-point audit:** `confirm_milestone` (write-tools-canonical.ts) is the ONLY MCP tool that
  confirms/completes a milestone (verified by grep: every other `completeMilestone`/`applyMilestoneTransition`
  reference in `lib/mcp/**` is a seed or a read projection). The enquiry/chain/task tools do not confirm.
- **Cap:** `confirm_milestone` (execute) AND `preview_milestone_confirmation` now refuse the
  gate/exchange/completion codes **{VM18, PM25, VM19, PM26, VM20, PM27}** and route the AI to the
  dedicated `preview_confirm_exchange`/`preview_confirm_completion` (the gate codes VM18/PM25 are
  handled as part of the exchange sweep, which reconciles them). Capped at BOTH preview and execute,
  so no approval is even minted for a consequential code via the ordinary path.
- Every ORDINARY milestone stays confirmable through `confirm_milestone` (the cap is a 6-code
  exclusion). Legitimate canonical exchange-readiness recalculation is untouched (it runs inside the
  services, not via `confirm_milestone`). Because all routes converge on `completeMilestone`, the cap
  closes the bilateral-cascade bypass too (confirming an exchange code would otherwise trigger
  `maybeStampExchange` + the bilateral partner without the exchange-specific disclosure).

## 4. Verification evidence (passed / native-only / not-claimed)

**PASSED — automated, disposable embedded Postgres (synthetic `.env`; `scripts/phase4b-exchange-verify.ts`, 21/21):**
- **Carried financial assertion:** `describeExchangeBilling` PREDICTION === actual `maybeStampExchange`
  stamp across self-managed-free / outsourced-bills / trial-free / demo / first-outsourced-free; the
  outsourced predicted `amountPence` === canonical `computeFee` (£300 band); exchangedAt stamped
  regardless of billing.
- **Duplicate/re-confirm prevention:** `billedAtExchange` stamped once; bilateral + retry are no-ops;
  `describeExchangeBilling` then reports `already-billed` (no second charge).
- **Carried CreditNote assertion:** pre-invoice reversal clears billing fields + writes NO CreditNote;
  post-invoice reversal writes exactly ONE CreditNote (no bilateral double-credit) for the gross fee
  and KEEPS `billedAtExchange` (history) while clearing `exchangedAt`.
- **£5-at-add preservation:** an external-progression file is NOT billed to the agency at exchange, its
  £5-at-add stays intact, and the reversal preserves the £5 and writes no agency CreditNote.
- **Carried gate-state assertion:** the exchange-readiness gate (VM18) flips locked→available only when
  every vendor blocker is complete, and stays shut while any blocker is incomplete.
- `tsc --noEmit` CLEAN (whole worktree); `no-privileged-fallback` 3/3 (the new tools file stays off the
  app client); the **Batch-4A parity suite re-run GREEN** — the shared `milestones.ts` extraction did
  not change reverse/undo/NR behaviour or the UI path.

**NATIVE-ONLY (recorded honestly — the server-only import graph, same as `confirm_milestone`/`create_sale`):**
- The approved EXECUTE end-to-end (the real sweep + confirm + billing stamp + fan-out) and the
  reconciliation-list accuracy against the real catalogue, and the **D-3 cap behaviour** in the live
  tool handlers — all exercise `next/*` + the confirmation graph the node harness cannot load. Covered
  by the §6 native sequence. The class-C machinery these call is already covered by the existing
  canonical-verify suites + the 4A machinery tests (unchanged).

**NOT RUN / environmental:**
- The full `mcp:canonical-verify` broad regression did not complete this session — its embedded-PG
  bootstrap repeatedly hit a stale/cross-session fixed `pgdata` path + "shared memory block still in
  use" from concurrent embedded instances (a harness quirk: the pgdata path is fixed, so parallel
  runs collide). The focused 4B + 4A suites were run in ISOLATION (one PG at a time) and pass. The
  broad regression should be re-run once on the deploy host; not a code signal.
- Browser-level verification: NOT performed; the runtime service-parity + canonical checks are NOT
  browser verification.

## 5. Financial, permission, schema

- **No commercial rule changed.** Billing is entirely the reused `maybeStampExchange`/`computeFee`/
  `handleExchangeReversal`; MCP computes nothing independently. External ring-fence, first-outsourced-
  free, self-managed-free, trial, demo, legacy fee tiers and the £5-at-add all behave exactly as the
  app does. No Stripe call on staging (billing stamps are DB-only; collection is the cron).
- **No permission/RLS/schema change.** Writes via the privileged bridge gated by the re-applied
  `scopeOwnershipWhere` + the consumed approval; reads on the restricted role. D-1 ownership parity
  (no director-only). The `describeExchangeBilling` param was widened to `Prisma.TransactionClient` so
  the preview can read on the scoped client — type-only, no behaviour change.

## 6. Proposed native acceptance sequence (for the authorised staging pass)

Fixtures must genuinely exercise billing + chain — the non-financial acc-p3 files are NOT enough.
Prepare: (a) an **outsourced** sale at exchange-ready that is NOT the agency's first outsourced
exchange (so it bills the real band fee), with some outstanding earlier steps (to exercise the sweep);
(b) a sale that IS the agency's first outsourced exchange (first-outsourced-free £0); (c) an
**external-progression** sale (agency-not-billed, £5-at-add intact); (d) a **chained** sale (neighbour
notification); (e) a completion-ready sale (exchange already recorded).

1. **Exchange with sweep + billing (outsourced, non-first):** `preview_confirm_exchange` on VM19 →
   payload + approval both list the exact outstanding steps to reconcile, the bilateral partner, the
   exact agency fee (£X, band) and chain effect → approve → `confirm_exchange` → read back: VM19+PM26
   complete, the listed steps reconciled (reconciledAtExchange), `exchangedAt` + `billedAtExchange` set
   once, `priceAtExchange` snapshot, reminders/chases stood down, neighbour notification HELD (never
   sent), one decision per step carrying the approvalRef.
2. **D-3 cap:** `preview_milestone_confirmation` and `confirm_milestone` on VM19 (and VM18) → both
   REFUSE and name `preview_confirm_exchange`; confirm an ORDINARY step still works.
3. **First-outsourced-free:** preview on fixture (b) → billing line says "first outsourced sale — £0";
   execute → `firstOutsourcedFree` stamped, £0 net.
4. **External progression:** preview on fixture (c) → "agency not charged; £5 taken at add"; execute →
   `exchangedAt` set, agency `billedAtExchange` NULL, £5-at-add unchanged.
5. **Completion + auto-complete:** `preview_confirm_completion` on VM20 (fixture e) → execute → VM20+PM27
   complete, file flips to completed and leaves the active list.
6. **Reverse an exchanged file (4A undo, post-invoice):** after issuing the month's invoice, undo VM19 →
   CreditNote raised for the gross fee, £5-at-add untouched, gate re-locks.
7. **Stale/replay:** preview exchange, change a milestone via the app, execute → refused (compound
   stateVersion); re-execute a consumed approval → graceful no-op.
8. **Cross-tenant:** preview exchange as another agency's user → refused, no approval minted.

## 7. Deployment readiness & blockers

- Branch `mcp/phase4-batch-4b` (isolated worktree; concurrent Future Glass / prod-promote untouched).
- No blockers. No material architectural or business-logic decision required founder input — the one
  placement question (flow in a `"use server"` module imported by the bridge) is settled precedent
  (`createSaleFlow`/`mcp-sale.ts`, shipped Phase 3).
- Not deployed/pushed. Deploy = the standard git-triggered staging procedure after founder
  authorisation, then §6. Re-run the broad `mcp:canonical-verify` on the deploy host (clean PG).
- Carried from Batch 4A as DISCHARGED here: explicit exchange-gate state assertions ✓ and
  financial-reversal/CreditNote assertions ✓ (§4).

---

## 8. Staging integration, automated verification & deployment evidence (2026-12-13)

### Integration + deployment
- `origin/staging` was at `37a97bd7` (the PM24 deposit commit) — **no intervening work**; a clean
  fast-forward of exactly two commits: `313cf64a` (Batch 4A closure docs) + `815af6fb` (Batch 4B).
  Verified the diff vs `origin/staging` is only the intended 4A-closure + 4B files; no overlapping
  canonical-service change from another session. Isolated worktree throughout; concurrent Future Glass
  / prod-promote work untouched.
- Deployed commit **`815af6fb`** → deployment **`salesprogressor-kk099z2td`** (● Ready, 09:19 UTC) →
  stable alias `salesprogressor-git-staging-ellis-askeys-projects.vercel.app` re-pointed.
- Endpoint: `GET /api/mcp` → 405 (POST-only) · unauth `POST /api/mcp` → 401 (OAuth) · `/api/healthz` → 200.
- Config: `EvidencePositionDecision` present on staging (48 rows), `EVIDENCE_DECISIONS_DISABLED` unset →
  evidence infra live; `VERCEL_ENV=preview` structural interception + `EMAIL_SANDBOX_MODE` → external
  comms held; billing collection is dark (stamps are DB-only; the Stripe collection cron is not run
  against staging). No production deploy or mutation.

### Outstanding automated verification — ONE clean isolated run
`mcp:canonical-verify` on the disposable embedded Postgres (synthetic `.env`), run in ISOLATION after
killing stray embedded-PG processes and clearing the stale cross-session pgdata: **271 PASS / 4 FAIL.**
- **The 4 FAILs are all the pre-existing F-4A-1 ManualTask/`User.image` grant regression** (create
  task / get_sale_tasks / lastActivityAt bump / manage_task fixture) — NOT Batch 4B, owned by the FG
  to-do workstream, unresolved there. The 3E TOCTOU control flake did not recur this run.
- **No Batch-4B check failed and no new regression appeared** — the `confirmExchangeReconciliationFlow`
  extraction + the D-3 cap left every existing check green (reverse/undo/NR, confirm_milestone for
  ordinary codes, chain, email, approvals machinery, etc.).
- Retained as existing evidence: Batch-4B focused suite **21/21** and Batch-4A parity **44/44** (both
  re-run in isolation). These are runtime canonical/service-parity checks, NOT browser verification.

### Native acceptance fixture readiness
- Step 1 staged on **1 Acceptance Rise** (outsourced, Hartwell): VM18 set to complete (one faithful
  row) so `canonicalMilestones` recomputes VM19 as `available` (its only prerequisite). Many earlier
  vendor + purchaser steps remain outstanding → a genuine reconciliation sweep. The agency is eligible
  with 0 prior outsourced exchanges → the preview will disclose **first-outsourced-free (£0, recorded
  then credited)** — a real, correct financial consequence to verify.
- Remaining fixtures prepared just-in-time as the sequence advances (one step at a time): the band fee
  on **3 Acceptance Court** AFTER Rise exchanges (prior becomes 1); self-managed-free + chain on **1
  Acceptance Way / 99 Acceptance Road**; external-progression + £5-at-add on **88 External Acceptance
  Road**; completion on an exchanged sale; the 4A undo CreditNote after a synthetic issued invoice;
  the D-3 cap on any exchange/completion code. All synthetic staging records only — no live payment
  collection, no external delivery.

### §6 step-1 note
Step 1 below is run as **first-outsourced-free + sweep** (the natural Rise state); the band-fee path is
exercised on a later step once Rise has exchanged. Both billing paths are covered without flag-flipping.

### §8 fixture correction (native step-1 blocked then fixed)
Native step 1 initially refused: VM19/PM26 read as `locked`. **Root cause = fixture, not a defect.**
`canonicalMilestones` (canonical-detail.ts:171) treats a PERSISTED completion row as authoritative
(`status = c.state`); the prereq-based recompute runs ONLY for codes with no row. VM19 had a persisted
`locked` row, so setting VM18 complete did not flip it — the ordinary app flips VM19→available via
`unlockDirectDependents` when VM18 is CONFIRMED through the service, which a raw-SQL update skips. The
MCP preview's `status === "available"` gate is correct and matches the app's exchange entry point
(`getExchangeReconciliationList` is only reachable once VM19 is available). **Corrected fixture on 1
Acceptance Rise:** vendor side fully progressed (VM1–VM18 complete/NR), VM19 set to `available` (what
`unlockDirectDependents` writes), VM20 locked; purchaser side left outstanding — 16 steps (incl. PM25)
for a genuine joint-exchange reconciliation sweep. No safeguard weakened; no business logic changed.

---

## 9. Native acceptance evidence (staging `kk099z2td` / `815af6fb`, 2026-12-13)

Read-only DB verification of each executed native step. Levels: EXECUTED = approved, run, read back.

### Step 1 — exchange + reconciliation sweep, 1 Acceptance Rise (approval `253465eb…`) — EXECUTED ✓
- VM19 + PM26 `complete`; **16** purchaser steps `reconciledAtExchange=true` (PM1–6,8–11,13,21–25);
  **18** EvidencePositionDecision rows carry the approvalRef, all `confirmed`/`manual` (16 swept + VM19
  + PM26). `exchangedAt=09:34:01Z` (no eventDate supplied → stamp time; `expectedExchangeDate` forecast
  left unchanged). status stayed `active`; VM20/PM27 unlocked to `available`.
- **Billing — £0 correctly applied:** `billedAtExchange` stamped, `priceAtExchange=425000`,
  **`firstOutsourcedFree=true`, `freeReason=first_outsourced_free`** — the canonical first-outsourced-
  free representation (stamped-but-flagged → £0 net on the invoice; NO CreditNote, by design). No
  Dec-2026 invoice yet (builds via cron).
- **Emails:** exactly TWO — the **client** vendor + buyer celebration emails (both the founder's own
  `+acc-*` synthetic aliases). NO agent/solicitor records. `status=sent` is the correspondence-RECORD
  status; `sentAt`/`deliveredAt` are NULL (and `deliveredAt` is NULL for all 2898 'sent' rows DB-wide).
- **Reminders/chases:** none exist on this file — the stand-down clause was a no-op.

### Step 2 — D-3 approval-bypass cap — EXECUTED ✓ (per native session: confirm_milestone/preview_milestone_confirmation refused the consequential code and routed to the dedicated tool; ordinary confirmation unaffected; no approval minted for the capped code)

### Step 3 — completion, 1 Acceptance Rise (approval `09e09bc6…`) — EXECUTED ✓
- VM20 + PM27 `complete` (09:47:39); **2** approval-linked decisions (`confirmed`/`manual`). status flipped
  to **`completed`**. `completionDate=2026-12-13` persisted. **Exchange billing stamps UNCHANGED** —
  completion did not re-bill (`billedAtExchange` still the 09:34 exchange time, `firstOutsourcedFree`
  intact). No reconciliation needed ("36 earlier steps already complete/NR, left untouched").
- **Approval page DID disclose the completion date** — `display.rows` included
  `Completion date = 2026-12-13` and the billing line `already billed for exchange; confirming again
  does not charge a second time`. (§5 — no finding.)
- **Notifications:** only ONE outbound in the completion window — an `internal_note` (no recipient/
  subject). NO client/agent/solicitor completion emails fired (the completion-pack is scheduled at
  EXCHANGE, not at the completion-milestone confirm).
- **Manual tasks:** 1 remains `open` after completion.
- **Future reminders/chases:** completed files are excluded — the generation queries filter
  `status: "active"` (reminders.ts:352/354/359), and a completed file no longer matches.

### Classification of findings (NOT yet corrected — backlog)
- **Implementation defects:** none found across steps 1–3.
- **Inherited canonical behaviour (not MCP-specific):** reconciled steps recorded as `manual` with
  reason "reconciled at exchange" (the extracted flow matches the UI's sweepCtx; distinguished by
  `reconciledAtExchange=true` + the reason); an open manual task retained after completion (the flow
  never touches ManualTask); completed files excluded from future reminder/chase generation.
- **Reporting / disclosure findings (wording, not data):**
  1. **Recipient over-statement** — the exchange disclosure's generic "clients, agents and solicitors
     are notified" over-states the actual canonical fan-out, which emailed only the TWO clients at
     exchange and sent no client email at completion (only an internal note). The execute responses'
     "clients were notified" is broader than what canonically fired on these files.
  2. **Email delivery semantics** — the correspondence record status is "sent" with null `sentAt`/
     `deliveredAt`; interception is environmental at the send adapter (sandbox/preview does not call
     SendGrid), not represented as a "held" row status, so the response's "held, never sent" wording
     is not mirrored by a row field. No evidence of any external delivery.

  These are candidate corrections for a later wording pass (make disclosures/responses state the
  ACTUAL determinable recipients + an accurate interception/record-status description). No data,
  billing, permission or safeguard issue. Logged here; not corrected in this batch.

---

## 10. DEFECT F-4B-1 — exchange/completion preview crashes for non-agency scopes (describeExchangeBilling)

**Discovered:** native step 4, as Oscar (external progression business, `business` scope) on 88 External
Acceptance Road. `preview_confirm_exchange` (VM19) threw:
`Invalid prisma.propertyTransaction.findUnique() invocation: Inconsistent query result: Field agency is required to return data, got null instead.` (PM26 correctly refused — still locked.)

**Classification: IMPLEMENTATION DEFECT (Batch-4B-introduced). Not a fixture issue, not an isolation hole.**
- 88 External's `agencyId=acc-p3-client-agency` is non-null and the Agency row exists (privileged read).
  `PropertyTransaction.agency` is a REQUIRED relation (schema L493).
- `describeExchangeBilling` (billing-trigger.ts:238) eagerly selects the required `agency` relation on
  the RESTRICTED scoped client. The Agency RLS policy `mcp_agency_self` (canonical-rls.ts:373) exposes
  an Agency row ONLY when `id = ANY(app.agency_ids)` — i.e. only to an **agency-scope** actor. Oscar is
  **business-scope** (agency_ids empty), so the client Agency is legitimately hidden → Prisma gets null
  for a required relation → throws BEFORE any billing branch runs.
- **This is correct isolation** (an external business must not read the client agency's billing config);
  the defect is that the preview demands the relation up-front even though it does not need it for an
  external-progression file (that branch returns before the agency-fee/first-free branches).

**Affected scope (broader than external-progression):** the MCP exchange/completion PREVIEW
(`describeExchangeBilling` on the restricted client) fails for ANY non-agency scope — `business`
(external progression) AND `assigned`/`all`/`platform` (internal sales_progressor / admin / superadmin),
whose `agency_ids` are empty. So an internal progressor previewing exchange on any file would also hit
it. Native steps 1–3 passed only because Emily is an agency-scope director (agency visible). **The
EXECUTE path is unaffected** — the bridge runs `maybeStampExchange` on the privileged app client, which
reads the agency fine; but the crash blocks the preview, so no approval can be minted. The ordinary app
is unaffected: its UI never calls `describeExchangeBilling` (billing is computed at stamp-time on the
privileged client).

**Proposed correction (preserves isolation; NO privileged fallback; no RLS/commercial change):**
Make `describeExchangeBilling` not require the agency relation up-front:
1. Select only the scalar fields it always needs (no nested `agency`).
2. Read the agency fee config via a SEPARATE optional scoped lookup, ONLY inside the first-outsourced-
   free + normal agency-fee branches that use it, tolerating null.
3. When the agency row is not readable on the current scope (RLS-hidden), return an honest degraded
   billing disclosure for the agency-fee branch — "an agency exchange fee applies; the exact amount is
   finalised at execution" — rather than crashing. External-progression / demo / self-managed / trial
   files return before this point and are unaffected (exact as today). The EXECUTE still computes and
   stamps the fee correctly on the privileged client.
This keeps the external-business ring-fence intact (it still never sees agency billing config), fixes
the preview for every non-agency scope, and leaves `maybeStampExchange` + commercial rules untouched.

**Status:** reported for approval; NOT implemented. Native step 4 (external-progression exchange)
remains BLOCKED until the correction is approved, applied and redeployed. The 88 External fixture is
staged and ready (VM19 available, 19 outstanding, £5-at-add intact) for re-run after the fix.

---

## 11. F-4B-1 CORRECTION — permission-aware billing disclosure (implemented 2026-12-13)

Approved boundaries: agency billing confidentiality preserved across ALL MCP scopes; no RLS widening;
no privileged DB fallback.

**Change (lib/services/billing-trigger.ts `describeExchangeBilling`):**
- No longer selects the REQUIRED `agency` relation on the `propertyTransaction.findUnique` (that was the
  crash). Scalars only up-front.
- The agency fee config is read via a SEPARATE optional `db.agency.findFirst` INSIDE the one branch
  that needs it (first-outsourced-free / normal agency fee), tolerating RLS-null.
- **Separation of calculation / binding / disclosure:**
  - *Calculation* — the real fee is computed + stamped at EXECUTE on the privileged client
    (`maybeStampExchange`/`computeFee`), unchanged.
  - *Disclosure* — scope-gated: **agency scope** sees the exact fee (reads its own agency via RLS);
    **external-progression (business)** gets the exact **£0 agency charge (ring-fence) + £5-at-add
    preserved, no additional charge**; a scope that cannot read the agency (internal `assigned`) gets
    an honest `agency-indeterminate` — "a fee MAY apply, finalised on the agency's invoice (any
    first-sale credit/exemption applied there); the exact amount is agency-private and not shown" — it
    does NOT assert a definite fee (requirement 2). No agency figure ever reaches a non-agency scope.
  - *Approval binding* — a new `bindingKey` folded into the billing fingerprint encodes exactly what the
    scope saw: `agency-fee:<pence>` (agency — a within-config fee change invalidates), `ringfence`,
    `alreadyBilled`, `first-outsourced-free`, `self-free`/`trial-free`/`demo`, or `agency-indeterminate`.
    **Requirement 1 resolved:** a material-consequence FLIP (ring-fence↔agency, →already-billed, →free)
    changes the branch and thus the bindingKey → the approval goes stale; a within-config amount change
    that the non-agency scope never saw does NOT force staleness (and carries no leaked figure) —
    because it is not part of what that scope approved. The agency scope DOES bind the amount.
- `all`/`platform` (admin/superadmin) cannot reach the preview at all — `mcpDb.withScope` refuses them
  (canonical-client.ts:27); they use Command Centre/`commandDb`, never the MCP restricted client.

**No change to:** commercial rules, `maybeStampExchange`, `computeFee`, Agency RLS, the exchange tool's
flow, or the ordinary app. The exchange tool now binds `billing.bindingKey` (not the raw amount) and
surfaces `amountKnown` in its payload; the display/body use the scope-appropriate `note`.

**Permission / disclosure matrix (verified):**

| Scope | Reaches MCP preview? | Agency-fee file | External-progression | £5-at-add |
|---|---|---|---|---|
| agency | yes | **exact fee** (own) | n/a | n/a |
| business (external) | yes | n/a (can't see plain agency file — isolation) | **£0 + £5 preserved, no extra** | shown |
| assigned (internal SP) | yes | **"a fee may apply, on the agency invoice" — no figure** | £0 ring-fence | n/a |
| all (admin) | **no — refused by mcpDb** | — | — | — |
| platform (superadmin) | **no — refused by mcpDb** | — | — | — |

**Verification (focused, disposable embedded PG, restricted role + real RLS):**
- `scripts/phase4b-f4b1-verify.ts` — **15/15 PASS**: agency=exact + amount-bound; assigned=indeterminate,
  no £ figure, bindingKey `agency-indeterminate`; first-outsourced-free (agency) vs indeterminate
  (assigned, does not assert a fee); external ring-fence £0 + £5 preserved + no additional charge;
  already-billed (no second charge, no agency read); **bindingKey flips** indeterminate→ringfence on a
  material change and is **stable** across a within-config amount change; **negative isolation** (agency
  B can't see agency A's sale; business can't see a plain agency file); `all`/`platform` refused;
  **no crash** for the scopes that reach the preview (the original F-4B-1 regression gone).
- Regression: `phase4b-exchange-verify.ts` **21/21** (billing/CreditNote/gate/£5 unchanged by the
  refactor); `no-privileged-fallback` **3/3**; `tsc` 0 errors.

**Completion previews + other disclosures:** confirmed unaffected — completion hits already-billed /
ring-fence / free branches before any agency read; no other MCP preview reads agency config.

### F-4B-1 deployment
Clean fast-forward of 5 commits (4 docs + `3853c518`) onto `origin/staging` (was `815af6fb`, no
intervening work; concurrent FG/prod-promote untouched). Deployed **`3853c518`** →
`salesprogressor-m0ww7mmaf` (● Ready) → stable alias repointed. Endpoint `POST /api/mcp`→401,
`/api/healthz`→200. 88 External fixture intact (VM19 available, £5-at-add 2026-12-06 preserved, not
yet exchanged). Native step 4 ready to re-run. No production change; all release gates preserved.

---

## 12. Native step 4 evidence (external-progression exchange, Oscar) + findings (2026-12-13)

**Step 4 — 88 External Acceptance Road, as Oscar (business scope), approval `780520ca…` — EXECUTED ✓**
1. `exchangedAt=10:54:23Z`; VM19 + PM26 `complete`; **19** `reconciledAtExchange=true`; **21** approval-
   linked decisions (19 swept + VM19 + PM26), all `confirmed`/`manual`. ✓
2. **Ring-fence held:** `billedAtExchange` **NULL** (agency never billed), `businessPerSaleChargedAt`
   unchanged (`2026-12-06`), **no CreditNote**, no additional charge. `priceAtExchange=37500000` was
   stamped — that is the business's own rate-card price snapshot (maybeStampExchange step 1b), NOT an
   agency billing stamp; `firstOutsourcedFree=false` (correct). The F-4B-1 fix worked natively: the
   preview succeeded for Oscar and disclosed £0 agency + £5 preserved with no agency config exposed. ✓
5. Two **client** exchange emails (synthetic seller/buyer `@example.invalid`), record status `sent`,
   `sentAt`/`deliveredAt` NULL → **intercepted, no external delivery**. ✓

### §3 finding — VM1/VM2 active reminders + pending chases on COMPLETE milestones: FIXTURE ARTEFACT
VM1 and VM2 are `complete` yet retain an active `ReminderLog` + a pending `ChaseTask` each. Cause: the
step-4 fixture completed the vendor side (VM1–VM18) via **raw SQL**, which bypasses the service-level
reminder/chase stand-down that a normal confirmation runs. The exchange reconciliation sweep only
cancels reminders for the **swept** codes (the 19 outstanding purchaser steps) — VM1/VM2 were already
complete, so the sweep correctly left them alone. **Not an MCP defect and not Batch-4B-introduced** —
in normal operation VM1/VM2 would have been completed through the service, cancelling their reminders.
**Could they send?** On staging, no — the preview/sandbox interception (`VERCEL_ENV=preview` +
`EMAIL_SANDBOX_MODE`) holds all outbound; and this residual-active-reminder-on-a-complete-step state
cannot arise through the ordinary service path. (Observation, not a fix: the chase display/candidate
query keys on the reminder-log status, not on live milestone completeness — worth a canonical check,
but out of Batch-4B scope.) NOT cancelled (per instruction).

### §4 finding — F-4B-2: automation-state read crashes for non-agency scopes (same root cause as F-4B-1)
`canonicalAutomationState` (lib/mcp/repo/canonical-detail.ts:522) selects the nested **required**
`agency` relation (`{ name, chaseEmailsEnabled }`). Under Oscar's business scope the agency is RLS-
hidden → Prisma "required relation returned null" → the automation-state lookup fails. This is the
SAME pattern as F-4B-1 (a nested required-agency select on a read reachable by non-agency scopes). The
result mapping (line 530) already reads `t.agency?.chaseEmailsEnabled` optionally, so the fix is the
same shape: read the agency's `chaseEmailsEnabled`/`name` via a SEPARATE optional scoped lookup (or
tolerate null) and, when not visible, treat the agency-level chase flag as not-disabled / disclose
"agency-level setting not visible in this scope" — the file-level + global pause still apply; the agency
chase toggle is agency-confidential and the real chase CRON honours it on the privileged client.
**Proposed, NOT implemented** (per instruction). Pattern sweep: the only other nested-agency MCP read
(canonical-detail.ts:835) is defensively `.catch(() => null)` (no crash); sale-reader.ts:120 is a
literal default (not a select). So F-4B-2 is the one remaining crash of this class.

### F-4B-1 closure recommendation
**Recommend CLOSING F-4B-1** (the exchange/completion billing preview): corrected, deployed
(`3853c518`/`m0ww7mmaf`), and now proven natively — Oscar's exchange preview + execute succeeded with
the ring-fence intact and no agency-config exposure, and the focused suite is 15/15. **Open a new
finding F-4B-2** for the automation-state read (same root pattern, separate read path) to be corrected
with the same permission-aware approach before Batch 4B closure.

---

## 13. Native step 5 evidence (completion, external-progression file) + step-6 fixture

**Step 5 — 88 External Acceptance Road completion, as Oscar, approval `a2fe51bf…` — EXECUTED ✓**
- `status=completed`, `completionDate=2026-12-13`; VM20 + PM27 `complete`; **2** approval-linked
  decisions (`confirmed`/`manual`). **Ring-fence held at completion too:** `billedAtExchange` still
  NULL, `businessPerSaleChargedAt` unchanged (`2026-12-06`), **no CreditNote, no additional charge**.
  The file left the active list. (Known fixture reminder artefacts + notification wording findings not
  re-investigated, per instruction.)

**Step-6 fixture staged — 3 Acceptance Court (Hartwell, outsourced):** vendor side progressed, VM19
`available`, 19 outstanding for the sweep. Hartwell now has 1 prior outsourced exchange (Rise), so
Court bills the **BAND FEE** (not first-outsourced-free) — step 6 therefore also covers the normal
agency-fee exchange path natively for the first time (step 1 was first-free). Step 6 is a two-part
sequence: (a) exchange Court (band fee stamped); (b) after an issued Dec-2026 Hartwell invoice is in
place, undo the exchange → post-invoice CreditNote for the gross fee, £5 n/a (agency file), gate
re-locks. Outstanding for correction before 4B closure: F-4B-2 + the recorded disclosure/reporting
findings.
