# Phase 4 — Batch 4C implementation report: survey / lender-valuation booking management

**Status 2026-12-23: Batch 4C IMPLEMENTED + verified on the isolated branch `mcp/phase4-batch-4c`
(worktree off `staging` @ `d14d8ae6`, which carries 4B + D-8). NOT pushed yet / NOT deployed / NOT
accepted. Independent GitHub review precedes any deploy. Batches 4D–4E not started.** Governance: plan
doc 50 §Batch-4C + §9 D-1; Batch 4B + D-8 closed (doc 59); all inherited gates preserved.

---

## Scope delivered

One Class-C tool pair — `preview_manage_booking` / `manage_booking` — exposing the three canonical
booking-management operations for the survey (PM9) and lender-valuation (PM6) steps, each behind a
bound, single-use, connection-bound, human-confirmed approval. All six founder-listed actions
(confirm / reschedule / release × PM9 / PM6) are covered:

| operation | canonical path (reused — Law 7) | what it does |
|---|---|---|
| **confirm** | `releaseProvisionalBooking` (outcome `confirm`, or `desktop` for a PM6 desktop valuation) | Confirm a buyer-logged PROVISIONAL booking: lifts the "awaiting confirmation" hold, stamps the date + key-collection, releases the held buyer/seller confirmation emails, portal push, outsourced-SP ping, and the agency agent's booking-day diary email (outsourced + keys-from-branch only). |
| **reschedule** | `changeBookingDateCore` (extracted from `changeBookingDateAction`) | Move a CONFIRMED booking's date. No client email; only the agency agent's "rescheduled" diary note (same guards) + an internal audit note. Requires `state:complete`. |
| **release** | `releaseProvisionalBooking` (outcome `silent`) / `markNotRequiredWithCascade` (outcome `not_required`) | Resolve a provisional booking WITHOUT client emails: `silent` logs it (internal note), `not_required` marks the step + its dependents (survey→survey-report) not required with a mandatory reason and an append-only decision. |

**Deliberate scope boundary (documented decision, 2026-12-23):** `manage_booking` manages buyer-logged
provisional bookings and reschedules — the workflows the existing tools cannot reach. Recording a
BRAND-NEW booking that no buyer has logged remains `confirm_milestone` (PM6/PM9 are not capped by D-3),
and un-confirming a booking remains `undo_milestone` (Batch 4A). This keeps one canonical confirm path
(no parallel direct-confirm logic in `manage_booking`). If the founder wants direct booking creation
folded into `manage_booking` too, that is a small follow-up.

## Files

- **`lib/mcp/booking-tools-canonical.ts`** (new) — the tool pair. Scoped reads (`canonicalMilestones` +
  `mcp.withScope`); per-operation applicability check (`planFor`) that refuses with NO approval minted
  when the action does not apply (nothing awaiting; reschedule of an unconfirmed booking; not_required
  with no reason); a compound `stateVersion` (milestone `status@seq` + a booking fingerprint of
  awaiting-flag / eventDate / keys / state) so a change between preview and execute goes stale;
  `payloadHash` binding the operation + code + dates + outcome + reason; accurate preview consequence
  text incl. the PM6 desktop wording, the PM6 mortgage-offer suppression and the past-date suppression;
  ADR-021 delivery-mode-accurate execution disclosures (held vs sent-for-delivery, never "delivered").
- **`lib/services/mcp-booking.ts`** (new) — the privileged execution bridge. `scopeAndConsume` re-applies
  `scopeOwnershipWhere` at execution (B-1) and co-commits the bound-approval consume (`consumeApprovalOnTx`:
  single-use, ABA `status@seq`, payload, connection-bound) with the authoritative mutation in ONE
  transaction. `executeBookingReleaseWithApproval` (confirm/desktop/silent) and
  `executeBookingRescheduleWithApproval` (reschedule); `release → not_required` reuses the Batch-4A
  `executeMarkNotRequiredWithApproval` (which keeps the D-6 fail-closed guard, correct for the only
  operation that appends a decision).
- **`lib/services/portal.ts`** — `releaseProvisionalBooking` gains an optional `opts.approvalHook`: when
  supplied, the authoritative flip co-commits with the approval consume in one transaction and an
  already-executed approval is an idempotent no-op (skips the flip AND the comms). Ordinary callers pass
  no opts and are byte-for-byte unchanged.
- **`lib/services/milestones.ts`** — new `changeBookingDateCore` extracted from `changeBookingDateAction`
  (the canonical reschedule core: lookup, PM6/PM9 + `state:complete` guards, same-day no-op, date move,
  internal note, optional `approvalHook` co-commit). `changeBookingDateAction` now delegates to it and
  fires the diary email on an actual change — behaviour-preserving.
- **`app/actions/milestones.ts`** — `changeBookingDateAction` delegates to `changeBookingDateCore`.
- **`lib/mcp/http/server.ts`** + **`lib/mcp/http/in-app.ts`** — register the tool pair (both transports).

## Safeguards (Phase-4 architecture, parity with 4A/4B)

- Canonical file-level ownership (D-1, no blanket director-only); mandatory bound human approval the
  caller cannot self-approve; connection-bound (`grant_id`); exact payload binding; compound
  `stateVersion` ABA staleness; atomic approval-consume + mutation; existing audit (`recordPersistentAudit`)
  and ADR-021 delivery-mode interception.
- **B-1 addressed:** the shared booking services are unscoped at their boundary (they also serve the
  token-scoped portal); the bridge therefore carries its own authoritative `scopeOwnershipWhere` re-check
  inside the consume transaction. A foreign transaction id is refused before any mutation.
- Preview/execute parity: the execute recomputes the SAME binding from live state and refuses a mint for
  an inapplicable action; disclosures report held/sent-for-delivery/suppressed accurately and never claim
  delivery.

## Verification — `scripts/phase4-4c-verify.ts` (disposable embedded Postgres, real services + bridge)

`tsc --noEmit` clean. **ALL BATCH 4C CHECKS PASSED** — the script exercises the ACTUAL MCP execution
bridge (`lib/services/mcp-booking`), the real canonical functions (`releaseProvisionalBooking`,
`changeBookingDateCore`, `markNotRequiredWithCascade`) and the real approval consume
(`consumeApprovalOnTx`) against a real Postgres (embedded, schema via `prisma db push`), not isolated
helpers:

1. **Confirm** provisional PM9 → `awaitingBookingConfirmation` flips false, `keyCollectionRequired`
   stamped, approval marked `executed` (single-use).
2. **Replay** the same confirm approval → graceful no-op (no second mutation).
3. **Reschedule** a confirmed PM6 → `eventDate` moved + internal note written.
4. **Reschedule refused** when the booking is not confirmed (`state != complete`) — and the approval is
   NOT consumed on a pre-mutation refusal.
5. **Release (silent)** a provisional PM9 → hold flipped, no client comms.
6. **Release (not_required)** a provisional PM9 → `state:not_required`, hold cleared, decision appended
   (append-only history), via the canonical `markNotRequiredWithCascade`.
7. **Stale approval refused** (bound `stateVersion` changed since preview).
8. **Payload-mismatch approval refused**.
9. **Unknown approval refused**.
10. **Foreign-transaction scope re-check (B-1)**: an agency-A actor is refused on an agency-B sale
    ("not within your permitted scope"), the foreign approval is NOT consumed, and the OWNING scope can
    act on its own sale (the re-check is the gate, not a blanket block).

Run: `node --import tsx --import ./scripts/e2e-server-only-loader.mjs scripts/phase4-4c-verify.ts`.

**Ordinary-app parity:** `changeBookingDateAction` and `confirmProvisionalBookingAction` now route through
the same extracted/injectable cores with no `opts` passed — behaviour-identical to before (the diary email
is fired by the action on an actual change exactly as it was). `releaseProvisionalBooking` with no
`opts.approvalHook` is byte-for-byte the prior single-update path.

## Not done / limitations / release gates (retained)

- No staging deployment or production change (branch only, pending independent review).
- Native acceptance (connector end-to-end: preview mint → in-app approve → execute) is prepared as a
  consolidated sequence (below / doc appendix) and runs only after an explicitly-authorised deploy.
- All inherited Phase-4 production-release gates (doc 50 §8) remain open and are not reopened or closed here.

## Native acceptance sequence (prepared — runs only after an authorised staging deploy)

**Fixture (seeded on staging, `scripts/phase4-4c-seed-staging.ts`):** `p4c-booking-sale` — "7 Booking Way,
Testington TE5 2BK" under **d8-fifty-agency** (MCP-enabled), serviceType outsourced. Provisional
(buyer-logged, awaiting our confirmation) **PM9 survey** dated 2027-03-15 and **PM6 lender valuation**
dated 2027-03-22. **Login `d8-director@d8fifty.staging` / `password`** (the Test-A MCP connection). One
fixture, one account — confirm → reschedule → release run in sequence. (Delivery mode is `intercept`, so
every email is held, never sent.)

1. **Confirm the survey (PM9).** `preview_manage_booking { saleRef, milestoneCode:"PM9", operation:"confirm",
   eventDate:"2027-03-15", keyCollectionRequired:true }` → preview states it will release the held buyer +
   seller confirmation emails + a portal update + the agency agent's booking-day diary email (outsourced +
   keys-from-branch). Approve in-app. `manage_booking { …same…, approvalRef }` → **executed**; the PM9 "to
   confirm" hold is lifted (it leaves the hub pile); response reports the comms were raised and **held
   (intercepted)**, no authority change recorded.
2. **Reschedule the survey (PM9).** `preview_manage_booking { milestoneCode:"PM9", operation:"reschedule",
   newDate:"2027-03-18" }` → preview: the date moves 15→18 Mar, **no client email**, only the agent's
   "rescheduled" diary note. Approve. `manage_booking { …, approvalRef }` → **executed**; eventDate = 18 Mar;
   an internal audit note records the change.
3. **Release the lender valuation (PM6).** `preview_manage_booking { milestoneCode:"PM6", operation:"release",
   outcome:"silent" }` → preview: the hold is lifted and the step stands confirmed with **no client emails**
   (internal note only). Approve. `manage_booking { …, approvalRef }` → **executed**; PM6 leaves the pile.
   (Variant for a fuller pass: `outcome:"not_required"` with `reason:"Logged in error, not a genuine booking"`
   → marks PM6 + its dependent not required and records the reason in the append-only history.)

**Optional safeguard spot-checks on the same fixture (no new fixtures):**
- **Replay:** call `manage_booking` again with a spent `approvalRef` → "already applied / nothing changed again".
- **Stale/refusal:** try `operation:"reschedule"` on PM6 *before* it is confirmed → refused "isn't confirmed
  yet", no approval minted.
- **Desktop (PM6):** if PM6 is still provisional, `operation:"confirm", desktop:true` → desktop wording,
  keys forced false, no diary.
- **Foreign transaction (B-1):** point `saleRef` at a sale from another agency → refused "not within your
  permitted scope", nothing minted or changed.

The automated verification above carries the detailed binding/guard burden; this manual pass confirms the
live connector behaviour, that approvals work end-to-end, and that the resulting booking state is correct.
