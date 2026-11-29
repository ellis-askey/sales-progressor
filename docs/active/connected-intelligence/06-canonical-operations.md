# 06 — Canonical business operations design

**Deliverable 4.** One implementation of each business action, called by **both** the UI and MCP, including every side effect. Finding: the service layer is already scope-first; the Next.js actions are thin glue. The work is small, mostly-mechanical **extractions**, not rewrites. Avoiding unnecessary change is a design goal.

> **Principle:** a `*Canonical(input, actor, scope)` core contains the ownership guard + business logic + all side effects. The thin action wrapper adds only UI concerns (`revalidatePath`, the advisory toast payload, analytics). The MCP gateway calls the canonical core with a minted `AccessContext` (doc 04 §4). `revalidatePath` **must never** live in a canonical core — it is a Next.js request-cache API and is meaningless/harmful outside a UI request; it stays in the action wrapper.

---

## 1. The rule

```
UI action (thin wrapper)                 MCP gateway
  requireSession()                         validate token → AccessContext
  getAccessScope(session)                  getAccessScope(ctx)
        │                                        │
        └──────────────► fooCanonical(input, actor, scope) ◄───────┘
                              • ownership guard (scopeOwnershipWhere)
                              • business logic + ALL side effects
                              • returns a structured result
  revalidatePath(...)   ← UI-only, stays in the wrapper
  toast payload         ← UI-only
```

`actor = { userId, userName, userRole, agencyId, progressionBusinessId }` — a plain struct, never a `Session`. `scope = AccessScope`. Both are server-derived (doc 04).

---

## 2. Per-operation extraction plan (with regression risk)

| Operation | Backing today | Verdict | What moves into the canonical core | Risk |
|---|---|---|---|---|
| **add note** | `addNoteAction` → `createCommunicationRecord({…,scope})` | **REUSE DIRECTLY** — the service already takes `scope`, does its own ownership guard, owns all side effects | nothing | **none** |
| **create task** | `createManualTaskAction` → `createManualTask` (dumb `create`) | **THIN EXTRACT** `createTaskCanonical` | the validation + internal/agent routing + **both Law-7 guards** currently in the action (`manual-tasks.ts` action body) | **low** (mechanical; verbatim port from old routes) |
| **invite chain agent** | route POST → `sendChainInvite` | **THIN EXTRACT** `inviteChainLinkCanonical` | the link fetch + `canManageStub` permission + email-present guard + resend cap (`MAX_SENDS=6`), returning a discriminated result the route/tool map to status | **low–med** (needs a `session→actor` adapter for `canManageStub`, which already converts internally) |
| **confirm milestone** | `confirmMilestoneAction` → `completeMilestone` + inline `after()` fan-out | **ORCHESTRATION WRAPPER** `confirmMilestoneCanonical` | reuses `completeMilestone`, `evaluateTransactionReminders`, `maybeAutoCompleteTransaction`, and the **already-canonical** `sendMilestoneConfirmationNotifications` (replacing the inline `after()` copy) | **med** — see §3 |
| **send email** | `sendComposedEmail` (~250 lines inline) → `sendEmail` + `resolveSenderForTransaction` | **LARGER EXTRACT** `sendComposedEmailCanonical` | the ownership guard + recipient validation + threading + attachment + the 3-branch `OutboundMessage` logging + chain check-ins | **med by volume**, not entanglement (branches only on `session.user.*`, all capturable in `actor`) |
| **read tools** | mixed | 4 reuse directly (`getTransactionByScope`, `countAgentDueOrOverdue`, `getActivityTimeline`, `getWorkQueueItems` via `resolveInternalVisibility`); 2 thin extracts (`getChainSidePanelData`, `searchComposeSales` — peel `requireSession`) | peel the session glue off the two `"use server"` reads | **low** |

**Total: 1 direct reuse + 4 write extractions + 2 read extractions.** None is a rewrite.

---

## 3. The one that needs a decision: `confirmMilestoneCanonical`

The milestone confirm is an **orchestration** extraction (it assembles functions that already exist and are already arg/scope-driven), but it carries one real behaviour choice the founder must rule on:

- The action's inline `after()` fan-out is a **hand-maintained duplicate** of `lib/services/milestone-confirm-notify.ts:sendMilestoneConfirmationNotifications` (the file's own header flags the parity debt; tracked in `docs/POLISH_TBD.md`). Unifying onto the canonical helper serves the MCP seam **and retires the debt** — but the two have **one divergence**: the helper has a "backfill → stay silent" push guard the inline copy lacks. Switching the UI action to the helper is therefore a small **behaviour change** (arguably a fix), not a silent swap.
- **Recommendation:** unify onto `sendMilestoneConfirmationNotifications` as part of the extraction, with founder sign-off on that specific behaviour delta, so UI and MCP share exactly one notification path. This is also the natural home for the transactional-outbox change in doc 08 (move the enqueue inside the committed transaction).

Ordering nuance to preserve: for completion milestones (VM20/PM27) the reminder re-eval runs **synchronously before** the status flip; the canonical core must keep that ordering. The advisory `notifications[]` toast payload stays in the UI wrapper (MCP doesn't need it; MCP gets its own structured result).

---

## 4. Canonical result contract (shared shape)

Every write canonical returns a discriminated result so both the UI and the MCP tool can map it without re-deriving rules:

```
type CanonicalResult<T> =
  | { ok: true; data: T; sideEffects: SideEffectSummary }
  | { ok: false; code: "forbidden" | "not_found" | "prereqs_missing"
        | "validation" | "conflict" | "send_failed" | "unknown";
      detail?: unknown }
```

`SideEffectSummary` is the honest record of what happened (e.g. which recipients were queued/skipped, whether billing stamped, whether the gate unlocked) — this feeds the MCP audit (doc 09) and the "preview then confirm" parity (the same summary shape a preview projects). The UI keeps building its toast from it; MCP returns it (minimised) to Claude so it can truthfully report "done" only on `ok:true`.

---

## 5. `revalidatePath` and other UI concerns — handled cleanly

`revalidatePath`/`revalidateTag`/`router.refresh` are Next.js request-scoped cache APIs. They are already only in the actions, never the services (verified). Rule for every extraction: **leave `revalidate*` in the action wrapper, after the canonical call returns.** The MCP gateway calls the canonical core and simply does not revalidate — a non-UI caller has no page cache to invalidate. If/when a live "watch TSP update" refresh is built (doc: realtime is deferred), it is a *separate* event emission, not a `revalidatePath` from the gateway.

---

## 6. Why extract at all (consequence of not doing it)

If MCP tools called the *inner services* directly (e.g. `completeMilestone` instead of the confirm flow), they would **silently skip the side effects the UI fires** (client emails, counterpart, billing-adjacent effects) — the exact Phase-01 landmine (the thin `/api/milestones` route proves it). If they re-implemented the rules, we'd have two divergent implementations (a Law-4/Law-16 violation and a correctness hazard). The canonical seam is the only way to guarantee "AI == button" with one implementation. The extractions are small; the cost of *not* doing them is divergent behaviour and lost notifications.

---

## 7. Scope of change (for the implementation package, when approved)

- New: `lib/services/*Canonical` cores (or co-located `*.canonical.ts`) for confirm-milestone, create-task, send-composed-email, invite-chain-link; 2 read `*ByScope` extracts.
- Changed: the 4–5 existing actions become thin wrappers calling the canonical cores (behaviour-preserving, except the sanctioned milestone-notify unification in §3).
- Unchanged: `createCommunicationRecord` (already canonical), all inner services, all business rules, the DB schema (the outbox/coverage changes in doc 08 are separate, Phase-06 packages).
- Verification: existing E2E for each surface + a diff review confirming the action-via-canonical path is behaviourally identical to today (Law 17 baseline).
