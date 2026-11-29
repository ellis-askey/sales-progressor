# Canonical-integration completion package (post-I-6)

**Status:** Proposed for approval. Required to COMPLETE canonical integration before customer-facing settings / visual-functionality work — **not** an indefinite future-improvements list (founder instruction, 2026-11-28).
**Baseline:** `staging` @ `6d77db0d`. Dev-DB only; no staging/prod/live-data/real-email/commit/push without separate approval.
**Context:** I-1 … I-6 landed the canonical spine (restricted-role DB isolation, real identity, canonical reads, persistent approvals/idempotency/audit, canonical milestone confirmation, canonical communications + notification matrix). This package closes the deferred edges those packages explicitly recorded.

Each item lists **what**, **why it was deferred**, and **the intended approach**. Sliced smallest-first like I-1…I-6; proposed order groups the shipped-code-touching items together so their regression surface is reviewed once.

---

## 1. Transaction completion status-flip
- **What:** when MCP confirms VM20/PM27, the transaction's completion status must flip exactly as the agent route does (`maybeAutoCompleteTransaction`).
- **Deferred because:** it is a post-commit effect that the I-5b MCP path skipped via `skipSystemSideEffects` (it runs on module-`prisma`, not the restricted tx).
- **Approach:** run it as a durable, narrowly-scoped post-commit job keyed to the confirmed completion (not a general privileged path); verify the flip on the dev DB against the baseline.

## 2. Onward-chain cascade
- **What:** `cascadeOnwardExchange` (exchange/completion rippling to the onward sale) for MCP confirmations.
- **Deferred because:** same post-commit, cross-scope (touches a chain-linked counterpart file) reason — must not run on the confirming party's restricted tx.
- **Approach:** a system-managed job with its own validated scope for the cascade target; verify against the X1↔X2 chain fixture.

## 3. Command Centre event logging
- **What:** the `recordEvent(...)` Command-Centre events the agent confirm emits (milestone_confirmed etc.).
- **Deferred because:** `recordEvent` uses `commandDb` (full-access, superadmin-gated) — must not be reachable from the restricted MCP tx.
- **Approach:** emit from the post-commit system job (same job family as #1/#2), preserving the existing event shapes.

## 4. Durable, narrowly-scoped system-managed side effects (incl. the notification firing)
- **What:** the mechanism items #1–#3 run on, PLUS firing the I-6 matrix-decided milestone notification — specifically the **FULL/short per-recipient split** through the shipped `sendMilestoneConfirmationNotifications`→`sendRichMilestoneEmails`.
- **Deferred because:** the shipped full-template sender is server-only, module-`prisma`-coupled, monolithic-per-transaction and PARITY-NOTEd (`confirmMilestoneAction` keeps an inline copy). Expressing "SHORT for the confirmed-bespoke recipient, FULL for the other" needs that shipped per-recipient send made skippable — a preservation-gated change to shipped parity-noted code, so I-6 did not bundle it silently.
- **Approach (for approval):** a durable post-commit job runner (one mechanism for #1–#4) that, per confirmed milestone, (a) runs status-flip/cascade/events, and (b) invokes the I-6 matrix: for recipients the matrix marks FULL, delegate to the shipped notification; for SHORT recipients, send the canonical brief email AND suppress just that recipient in the shipped sender via a small additive, guarded per-recipient skip (mirrored into the inline parity copy in the same change, per the PARITY NOTE). No rich-render duplication; same queue/webhook. Regression: the full non-MCP template path must be byte-for-byte unchanged for every ordinary confirmation.

## 5. Milestone execution through the actual running MCP server (not just jest)
- **What:** `confirm_milestone` + the comms tools executing over the live Streamable-HTTP MCP server, end-to-end, against the dev DB.
- **Deferred because:** the confirmation chain is `server-only`-coupled; the tsx MCP server can't load it, and it needs an injected dev-DB `mcpDb`. Jest-over-real-DB is today's authoritative execution proof.
- **Approach:** a `server-only`-aware dev runtime (or a thin execution shim) + injected dev `mcpDb`, then re-run the confirm + send flows over the real transport; keep jest as the regression harness.

## 6. Correct MCP confirmer display names
- **What:** `confirmMilestoneCore`'s MCP confirmer currently carries an empty display name.
- **Deferred because:** irrelevant while `summaryTemplate` is empty (no rendered summary uses it yet).
- **Approach:** resolve the confirmer's real display name (restricted-role own-row read, already granted) before any real summary rendering; verify the summary token output.

## 7. Manual-task `lastActivityAt` consistency
- **What:** `touchLastActivity` inside `createManualTask`/`createNote` under the restricted tx is fire-and-forget and may no-op (cosmetic `lastActivityAt`).
- **Deferred because:** the task/note row itself writes correctly; only the activity timestamp lags — cosmetic.
- **Approach:** ensure the MCP write path updates `lastActivityAt` with the same consequence as the UI (grant/RLS already present for the write tables; confirm the touch commits on the restricted tx), and add an assertion.

## 8. Outstanding chain-blocker + correspondence coverage (I-3 tail)
- **What:** real chain blockers/hold info (currently `blockers:"unavailable"`), complete authorised inbound+outbound correspondence, and the ManualTask coverage note in the tasks read.
- **Deferred because:** I-3 returned explicit `unavailable/unknown` rather than empty-implies-none; building the real reads was out of its scope.
- **Approach:** canonical reads for chain blockers + the full correspondence set through the restricted role, honouring the "unavailable, not empty" rule where a datum is genuinely absent.

## 9. Remaining regression scenarios (portal confirmations + side-effect failure handling)
- **What:** baseline-equivalence tests for the **portal buyer/seller** confirm path (`portalCompleteMilestone`) and for **existing side-effect failure handling** (which failures roll back vs are swallowed), proving the new MCP transaction boundary didn't change them.
- **Deferred because:** I-5b's extraction touched only the agent route (portal preserved by construction); explicit regression tests weren't written.
- **Approach:** extend the `confirm-baseline.int.test.ts` family with portal scenarios + fault-injection, asserting failure-rollback semantics match today's.

## 10. Complete migration + schema-management integration
- **What:** fold the `Mcp*` tables (approvals/idempotency/audit) + all the restricted-role grants/RLS into the real Prisma migration / schema-management process.
- **Deferred because:** I-4…I-6 applied everything to the disposable dev DB only (embedded-postgres), never touching `schema.prisma` or the generated client, so the app stayed unaffected.
- **Approach:** author the real migration file(s) (the I-4 draft at `migrations/20261128120000_mcp_persistence.sql` is the starting point) + RLS/grant migrations, staged-DB-first per Law 3, with the restricted role provisioned in the real environments. This is the gate that converts the dev-only proof into a deployable change.

---

### Proposed sequencing
1. **Items #6, #7, #8** — read/field-level, low blast radius, no shipped-behaviour change. (smallest)
2. **Item #9** — regression tests only (no production code).
3. **Items #1–#4** — the durable post-commit system-job runner + the preservation-gated notification unification (one shipped-code change, reviewed together).
4. **Item #5** — live-server execution runtime.
5. **Item #10** — migration/schema-management integration (the deploy gate; its own approval + staging-first).

Each slice: build → verify on the dev DB → update roadmap/HANDOVER → present the next. No gates between slices unless a genuine blocker arises, matching the I-5b/I-6 working agreement.
