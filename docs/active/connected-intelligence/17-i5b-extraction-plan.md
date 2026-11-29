# 17 — I-5b focused extraction plan (proposal, awaiting approval)

**Status:** proposed, 2026-11-28. Nothing built. The objective is to **extract existing confirmation behaviour, not redesign or simplify it**, so MCP can execute a milestone confirmation with the *complete* set of existing consequences through the restricted role — behaviour-preserving for the current UI callers.

**Hard sequence:** capture the current workflows in **regression tests FIRST**, then extract, then demonstrate equivalent behaviour against those tests. No change to the confirmation server actions until the regression tests exist and pass against today's code.

---

## 1. The existing confirmation workflows (what must be preserved)

Confirmation is **not** a single service today — it is orchestrated in several server actions around the core write `completeMilestone` (`lib/services/milestones.ts:1233`, which already takes an injectable `tx`). Entry points found:

- **Buyer/seller portal confirms:** `app/s/[token]/actions.ts`, `app/a/[token]/actions.ts` — call `completeMilestone`, then `isBilateralCounterpartComplete` + `computeHandoffDirection` (`lib/services/portal.ts:2491`) + the auto-counterpart fan-out (`AUTO_COUNTERPART_OF`, `lib/services/exchange-completion-rules.ts:45`), then reminders/notifications.
- **Agent (staff) confirm:** the "Done" path (to be located precisely in I-5b and captured in tests before any change — likely a server action under `app/agent/**` or an API route; it is NOT yet read).
- **Milestone copy / summary:** `completeMilestone` calls `generateSummaryText`, which currently reads via the module `prisma` (a privileged/wrong-DB path under the restricted role — must be DI'd).

**Side-effect families to account for** (the preview already enumerates these; execution must actually perform the DB-side ones and route external ones to synthetic transport): counterpart confirmation; tasks/reminders/chase-rule effects; chain updates; exchange + billing/fee consequences; portal updates; activity records; client notification requirements.

## 2. Intentional differences between workflows (must be preserved, not unified)

To capture and keep (not "simplify"):
- **Confirmer identity/provenance** differs by entry point — `completeMilestone`'s `confirmer` is `user` (agent) / `contact` (portal client) / `solicitor` / `advisor` / `auto`; each sets different `completedById` / `confirmedByPortal` / `confirmedBySolicitor*` / summary voice. MCP confirms as a **staff user** (`user`) — the agent-path semantics.
- **Bilateral vs auto-counterpart**: the portal path computes handoff direction + bilateral completeness; `AUTO_COUNTERPART_OF` fans out specific pairs (VM19↔PM26, VM20↔PM27, VM10↔PM14, PM20↔VM21). These are deliberate and must be reproduced exactly.
- **First-writer-wins** concurrency (the `updateMany` state-guard inside `completeMilestone`) and the **exchange gate** (`EXCHANGE_GATE_CODES = VM18/PM25`).
- **Notification fan-out** differs (who is emailed, and the "notify both sides once" rules around the enquiries pairs). I-5b routes these to synthetic transport; the real send is I-6.

I-5b must document each difference it encounters and preserve it; it must NOT collapse the portal and agent paths into one behaviour.

## 3. Exact business logic to extract

Extract the **agent-confirm orchestration** (the sequence the staff "Done" path runs after `completeMilestone`) into a single reusable, client-injectable function, e.g. `confirmMilestoneWithConsequences(input, { db, notifier }, hints)` in `lib/services/milestones.ts` (or a new `lib/services/milestone-confirmation.ts`), composed of the EXISTING helpers (no reimplementation): `completeMilestone`, the counterpart fan-out, reminder/chase scheduling, chain update, billing/fee trigger, portal/activity writes, and the notification enqueue. The existing server action(s) then call this same function so their behaviour is unchanged.

## 4. Dependency injection

- Thread the injected client (`Prisma.TransactionClient`) through the extracted function AND every nested helper it calls, so **no path touches the module `prisma`** under the restricted role — specifically `generateSummaryText`, the counterpart/reminder/chain/billing helpers, and any `touch`/activity writers (the I-5a pattern: optional `db = prisma`, default preserves callers).
- The notifier is injected: real sender for the app; **synthetic/captured transport** for MCP (and I-6 later).

## 5. All existing side effects (checklist to reproduce)

Core completion; counterpart/bilateral; reminders + chase rules; chain updates; exchange gate + billing/fee; portal updates; activity records; notifications. Each must be exercised by the regression tests in §7 and produced identically by the extracted function.

## 6. Database permissions + transaction boundaries

- Extend the restricted-role grants + RLS (the I-1/I-3/I-5a pattern) to every table the confirmation **writes** (e.g. `MilestoneCompletion`, `ReminderLog`/`ChaseTask`, chain tables, billing rows, `OutboundMessage`/activity) — parent-visible `WITH CHECK`, so an out-of-scope confirmation is DB-refused.
- Run the whole confirmation inside **one** restricted-role transaction via the I-4 `consumeAndExecute` (approval consume + all DB writes atomic; a failure rolls back the lot; idempotent; first-writer-wins preserved).
- **Post-commit / external** side effects (notifications, and anything that must survive the commit) are handled through a **durable outbox / reliable-recovery** mechanism (the I-4 approach + I-6 outbox), NOT assumed atomic with the DB transaction.

## 7. Before-and-after behavioural regression tests (FIRST)

Before any extraction, write tests that capture **today's** behaviour of the agent + portal confirm paths against a fictitious dev DB: for a representative set of milestones (incl. an exchange code, a bilateral/enquiries pair, a counterpart pair, a gated step), assert the full side-effect set (completion state + provenance, counterpart, reminders/chase, chain, billing, portal/activity, notification intents). Capture the agent and portal paths separately (their differences from §2). After extraction, the SAME tests must pass unchanged, and the server actions (now delegating to the extracted function) must produce identical results — demonstrating equivalence.

## 8. Notification interception + failure recovery

- All externally-notifying actions go through the injected notifier; MCP uses captured/synthetic transport (no real send) until I-6.
- Failure recovery: the DB consequences commit atomically; notification intents are enqueued durably (outbox) so a post-commit send failure is retried, never lost, and never double-sent — reconciled in I-6. A failed confirmation leaves no partial DB state (transaction rollback) and remains auditable (I-4 audit in its own transaction).

---

## Deliverables of I-5b (for approval as a package)

1. Regression tests capturing current agent + portal confirmation behaviour (committed first, green against today's code).
2. The extracted, injectable `confirmMilestoneWithConsequences` + the server actions delegating to it (behaviour-preserving).
3. Full DI (no module-`prisma` leak); restricted-role grants/RLS on all written tables.
4. MCP `confirm_milestone` enabled: `consumeAndExecute` → the extracted function on the restricted client, synthetic notifier, persistent audit.
5. Equivalence demonstration (the §7 tests pass unchanged) + a dev-DB verification (records updated, out-of-scope refused, idempotent/concurrent-safe, failed-rollback, consequences match).
6. Explicit list of any side effect deferred to I-6 (real notifications/delivery).
