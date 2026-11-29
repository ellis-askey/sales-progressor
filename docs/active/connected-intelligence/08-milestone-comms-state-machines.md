# 08 — Milestone & communications state machines

**Deliverable 6.** The complete operation from user instruction → confirmed result, the non-atomic seams to close, the durable send-intent + per-recipient-per-milestone coverage mechanisms, and the preserved notification matrix. All reuses existing patterns; **no milestone business behaviour changes.**

---

## 1. Milestone confirm — full operation (instruction → result)

```
 Claude (user intent: "searches are back on 14 Church Road")
   │
   ▼  update_milestone { saleRef, milestoneCode:PM13, approvalToken? }
 [1] AUTHORISE        gateway token + privilege floor; TSP re-derive AccessContext; scopeOwnershipWhere guard
 [2] VALIDATE         milestone exists, prereqs, exchange-gate; actual-vs-planned; significant? → needs confirmation
 [3] PREVIEW          simulate(code) → per-recipient notification plan + gate/billing effects (read-only)   ◄── returned to Claude
        │  (user/approval confirms)
        ▼
 [4] TRANSITION  ── $transaction (atomic) ───────────────────────────────────────────────┐
        completeMilestone (wonRace first-writer-wins)                                     │
        internal side-effects (unlock dependents, reminders auto-close, chase cancel,     │
          exchange-gate unlock, proposal supersede, enquiry sync, VM↔PM reflections,      │
          billing stamp at exchange, referral)                                            │
        ** NEW: enqueue OutboundEmailQueue rows for client comms INSIDE this tx **        │  ◄── the fix (§3)
   ──── COMMIT ────────────────────────────────────────────────────────────────────────┘
 [5] DRAIN (existing 5-min cron)  claim-before-send → Graph/SMTP/SendGrid → webhook reconcile
 [6] COVERAGE   at send-time, upsert MilestoneCommCoverage (fullSentAt / shortSentAt / deliveredAt)
 [7] RESULT     CanonicalResult + SideEffectSummary → Claude ("confirmed; buyer+seller queued")   ── truthful, only on ok:true
```

**State model (unchanged):** `locked → available → complete` (+ `not_required`); prereq graph; exchange gates VM18/PM25; transaction-type auto-NR (freehold → management-pack NR; cash → mortgage NR; cash-from-proceeds → deposit NR); bidirectional VM↔PM reflection; idempotent first-writer-wins.

---

## 2. The non-atomic seams today (what must be fixed)

**Seam 1 (primary):** `completeMilestone` commits at `app/actions/milestones.ts:266`; **all** client notifications are fired in `after()` (post-response, `:323-518`). If the invocation is killed between commit and `after()`, the milestone is permanently `complete` with **no queue row and no retry** → the client is **silently never told**. The 04:00 reminder cron backstops *chases*, not milestone-confirmation emails.

Nuance: the client step emails *are* durable once enqueued (`OutboundEmailQueue`, 5-min drain, idempotent unique keys) — **but the enqueue itself lives in `after()`**, so durability only begins if `after()` runs. The lossy window is commit → enqueue.

**Seam 2 (secondary):** the drain's optimistic claim sets `sentAt=now` *before* `sendEmail`; a hard crash mid-send strands the row as "sent, unknown", never retried (at-most-once bias).

**Other gaps:** `COMPLETION_PACK` send-now (≤3 days), agent/progressor `sendAgentEmail().catch(()=>{})`, retention, push, and the no-`emailCopy` fallback are **synchronous/fire-and-forget** — lost on interruption, **double-sent on an MCP retry** (the action's `after()` is not gated on `wonRace`). Graph sends never confirm delivery (202, no id, no webhook). Synchronous SendGrid milestone sends stamp **no Message-ID**, so Outlook re-ingest dedups them only by the fuzzy subject+time arm.

---

## 3. Fix A — durable send-intent via a transactional outbox (reuse `OutboundEmailQueue`)

`OutboundEmailQueue` already **is** the outbox for every lane (durable, idempotent `@@unique([emailType, sourceId, recipientContactId])`, claim-before-send, transient-retry, dead-letter, SendGrid-webhook reconciliation). The only change:

- **Write the milestone queue rows inside the committed `$transaction`** (using `ptx`), not in `after()`. Recipients + copy derive from the milestone matrix + already-loaded `tx.contacts`; enqueue is a `create` with P2002-swallow — safe and idempotent inside the transaction.
- Result: **milestone `complete` ⟺ its `MILESTONE_CONFIRMATION` (+ `COMPLETION_PACK`/`READY_TO_EXCHANGE` where applicable) queue rows exist, atomically.** No post-response window can lose the client email. The existing drain gives durability/idempotency for free. `after()` degrades to genuinely best-effort extras (push, analytics).
- **Migrate the remaining synchronous client paths onto the queue** (completion-pack send-now → enqueue with `scheduledFor=now`; agent/progressor notifications → a queued `emailType` with `recipientUserId` + `sourceId:"tx:code"`), so the unique key dedups MCP retries — closing the double-send gap.
- Optional hardening for Seam 2: add `claimedAt`; the drain re-selects `sentAt!=null AND deliveredAt=null AND claimedAt<now-15m AND errorAt=null` as "possibly-stranded" for a bounded re-send — **SendGrid only** (Graph can never confirm).

**This is the "durable send-intent record" the roadmap requires — it already exists; the change is *when* the row is written (inside the commit) and *that every milestone lane uses it*.** No new sync, no business-logic change.

---

## 4. Fix B — per-recipient-per-milestone coverage ledger (drives short-vs-full)

A thin ledger keyed like `ClientChaseState` but recording **announcement coverage**, not cadence:

```
model MilestoneCommCoverage {
  id, transactionId, contactId, milestoneCode, buyerRoundId?,
  fullSentAt?, shortSentAt?, deliveredAt?, bouncedAt?,
  lastChannel?, queueRowId?, outboundMessageId?, providerMessageId?, internetMessageId?,
  @@unique([transactionId, contactId, milestoneCode, buyerRoundId])
}
```

- **Written** at the existing send-time chokepoint in the drain (beside `logAutomatedEmail`) — no new seam. Upsert `fullSentAt=now`, `queueRowId`, `outboundMessageId`.
- **Reconciled** without a second sync: SendGrid webhook already stamps `deliveredAt/bouncedAt/blockedAt` on the queue row (joined by `customArgs.queueId`); extend the webhook's existing mirror step to also stamp coverage. Stamp `buildOutboundMessageId("milestone-{txId}-{code}-{contactId}")` on the send and store it as `internetMessageId` — this **also closes the fuzzy-dedup gap** (Outlook re-ingest then recognises the send via the domain arm). Graph/SMTP already carry `x-tsp-sent` / `<sp-…>` dedup arms. **No new Outlook sync.**

---

## 5. The short-vs-full rule (preserves the full matrix exactly)

> **Amended 2026-11-28 — see [`15-provider-independent-coverage.md`](15-provider-independent-coverage.md).** The "short only on SendGrid `delivered`" wording below is **superseded**: the short rule now keys on **confirmed sending** (provider-independent — Graph/SMTP via the existing Sent-Items ingestion, SendGrid via its webhook), not on delivery, so Boardwalk's Graph sends can legitimately shorten. Full remains the default and fallback. The table below still holds with "delivered" read as "sent-confirmed".

Before composing a milestone comm for a recipient, read the coverage row:

| Coverage state | Compose |
|---|---|
| No row, or `fullSentAt` null | **FULL** template (default → the existing matrix is preserved unchanged) |
| `fullSentAt` set AND positively landed (`deliveredAt` set, or SendGrid `sentAt` with no bounce) **AND** a successful **bespoke MCP** communication already covered this recipient+milestone **AND** settings permit | **SHORT** notification (title/header/portal link) |
| `bouncedAt`/`blockedAt` set | back to **FULL** on the next touch |
| Graph-only send (no delivery proof) | stays **FULL** (safe default) |

**Short is only ever chosen on positive evidence the recipient already heard it via a confirmed bespoke MCP send.** This maps the playbook matrix precisely:

| Playbook scenario | Mechanism |
|---|---|
| Normal TSP milestone | no bespoke-MCP coverage → FULL (unchanged) |
| MCP milestone, no bespoke email | no bespoke coverage → FULL |
| MCP + successful bespoke update | bespoke coverage + delivered + permitted → SHORT, that recipient only |
| Buyer informed, seller not | per-recipient key → buyer SHORT, seller FULL |
| Notification disabled | existing `suppressPortalConfirmEmails` / preference respected (unchanged) |
| Bespoke send failed/uncertain | not marked covered (no `deliveredAt`) → FULL fallback after reconcile |
| Previously sent via independent Outlook | **not** auto-proof — coverage requires a confirmed TSP-tracked send, not a fuzzy Outlook match |
| Repeat/concurrent confirm | `wonRace` + queue unique key + coverage unique key → no duplicate transition or notification |
| Send before/after confirm, partial failure | outbox + webhook states → deterministic reconcile; no lost/duplicate |
| Recipients/settings changed after preview | re-evaluate coverage + approval at execution; stale approval invalidated (doc 09) |

---

## 6. Sent / failed / unknown (truthful outcomes)

- **SendGrid:** queue row lifecycle `pending → sent → delivered | deferred | bounced | blocked` via webhook. True delivery known.
- **Graph:** 202 accepted, no id, no webhook → **"sent (unknown)"** is the honest terminal state; coverage stays FULL-eligible (never claim delivered).
- **MCP contract:** `send_email`/`update_milestone` report `queued`/`sent`/`unknown` — **never "delivered" on accept**. Claude reports success only on `ok:true`; "unknown" is surfaced as unknown.

---

## 7. Communications routing (unchanged, reused)

Claude → TSP → Graph is preferred for property sends; TSP resolves authorised mailbox + sender + signature + branding via `resolveAgencySenderForTransaction` (multi-agency/independent-progressor correct); Graph (retains Sent Items) → SMTP → SendGrid fallback via `sendEmail`. Direct Claude→Outlook and manual sends remain supported and are ingested/reconciled by the **existing** mail ingestion — **no second sync loop** is introduced.

---

## 8. What changes vs what is preserved

**Changes (notification-layer only, Phase 06 packages):** move the milestone enqueue inside the committed transaction; migrate the remaining synchronous client sends onto the queue; add `MilestoneCommCoverage`; stamp a stable Message-ID on milestone sends; extend the SendGrid webhook mirror to stamp coverage; the short-vs-full compose rule.

**Preserved exactly:** the milestone state machine, prereqs, gates, bilateral reflections, billing stamp, the full notification matrix as the default, suppression preferences, all existing routing/ingestion. Existing non-MCP users see **no change** (they always get FULL, because they never have bespoke-MCP coverage).
