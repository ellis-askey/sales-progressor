# Phase 4 — Batch 4B implementation report (exchange, completion, reconciliation)

**Status 2026-12-13: Batch 4B IMPLEMENTED + locally verified on the isolated branch
`mcp/phase4-batch-4b` (worktree off the current staging lineage, carrying the Batch-4A closure commit
`313cf64a`). NOT pushed, NOT deployed, NOT accepted/closed. Batches 4C–4E not started.** Governance:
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
