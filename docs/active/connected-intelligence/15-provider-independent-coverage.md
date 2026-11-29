# 15 — Provider-independent communication-coverage model

**Supersedes the "SendGrid `delivered` required to shorten" rule in [`08`](08-milestone-comms-state-machines.md) §5 and [`13`](13-phase02-clarifications.md) §4.3.** Addresses the founder's correction (2026-11-28): Boardwalk sends via Microsoft Graph and is the first MCP pilot; a SendGrid-only delivery requirement would make every Graph send fall back to a full milestone email — reintroducing the exact duplication we set out to remove. **Design only; nothing approved. Reuses existing infrastructure; introduces no new sync and no new polling.**

---

## 1. The reframe: key the short rule on confirmed **sending**, not delivery

"Never send the same update twice" is about not duplicating the **content** to a recipient. That needs reliable evidence the bespoke communication **was sent** — it does **not** require proof of **delivery** (a higher bar only some providers give). So the short-notification rule triggers on **confirmed sending**, which is achievable provider-independently.

### The five states (explicit, per your instruction)
| State | Meaning | **Not** sufficient for short? |
|---|---|---|
| **Accepted** | provider API returned 2xx (Graph 202 / SendGrid 202) | **Correct — a Graph 202 alone is NOT confirmation sending completed.** Not sufficient. |
| **Sent (confirmed)** | corroborated evidence the message actually left our sending system | **This is the trigger for short.** |
| **Delivered** | recipient's mail server accepted it (SendGrid `delivered`, or a DSN) | a bonus; not required |
| **Failed** | bounce / block / NDR / transport error | reverts to full |
| **Unknown** | accepted but no corroboration yet | stays full (fail-safe) until corroborated |

---

## 2. Provider-independent sources of "sent (confirmed)" — all existing, no new polling

| Transport | Sent-confirmation source (reused) | Correlation key |
|---|---|---|
| **Microsoft Graph** (Boardwalk) | **Outlook Sent Items ingestion** — the existing 15-min sync (`SENT_ITEMS_ENABLED`, live) observes the message in the mailbox's **Sent Items**. Appearance in Sent = the message left the mailbox = sending completed. | the stamped stable Message-ID (`buildOutboundMessageId`) + `x-tsp-sent` header + `conversationId` (the existing dedup arms) |
| **SMTP** (connected mailbox) | the SMTP transaction result (`250 OK`) **and** the same Sent-Items ingestion where the mailbox exposes a Sent folder | stored Message-ID |
| **SendGrid** (TSP shared sender) | the SendGrid **event webhook** — `processed`/`delivered` = sent-confirmed (no mailbox Sent folder exists for SendGrid) | `customArgs.queueId` / `outboundMessageId` |

Every transport has a sent-confirmation signal **already flowing into TSP**. The model keys on the **coverage-ledger state**, populated by whichever signal the transport provides — so it is genuinely **provider-independent** at the ledger level. **No new sync loop** is introduced (the playbook's explicit constraint): we reuse Outlook ingestion, the SendGrid webhook, and the existing queue drains.

> **Critical:** a Graph 202 is recorded as **Accepted**, never **Sent-confirmed**. Only the Sent-Items observation upgrades it. This satisfies "do not treat a Graph 202 response alone as confirmation that sending completed."

---

## 3. The coverage ledger (updated from doc 08)

`MilestoneCommCoverage` records the lifecycle, not just a boolean:
```
acceptedAt?        // provider 2xx — NOT enough to shorten
sentConfirmedAt?   // Sent-Items observed (Graph/SMTP) OR SendGrid processed/delivered
sentConfirmedVia?  // "sent_items" | "smtp_250" | "sendgrid_processed" | "sendgrid_delivered"
deliveredAt?       // SendGrid delivered / DSN (bonus)
failedAt?          // bounce / NDR / block / transport error
providerMessageId? / internetMessageId?   // correlation (ties the send to its Sent-Items reappearance)
@@unique([transactionId, contactId, milestoneCode, buyerRoundId])
```

**Short-vs-full decision** (full is always the default and the fallback):
- `sentConfirmedAt` set (by **any** source) **and** settings permit → **SHORT** for that recipient.
- Only `acceptedAt` (e.g. a Graph 202 not yet seen in Sent) → **FULL** (unknown — fail-safe).
- `failedAt` set → **FULL** (and the next touch).
- No coverage row (incl. every non-MCP user) → **FULL** (unchanged behaviour).

Because Graph reaches `sentConfirmedAt` via Sent-Items ingestion, **Boardwalk's Graph sends can legitimately shorten the milestone email** — the duplication is removed, which is the whole point.

---

## 4. Ambiguity, later failure, no blind resend, no new polling

- **Grace window (ambiguity):** the milestone email is itself **queued and drained every 5 min**; Sent-Items ingestion runs every 15 min. So there is natural slack for confirmation to arrive. If, at the moment the milestone email is composed, the bespoke send is still only `acceptedAt` (not yet confirmed), the rule **defaults to full** — never blocks or loses the update. (Optionally the milestone email can hold one drain cycle for a near-simultaneous confirm, but full-on-timeout is the safe default.)
- **Later failure (short already sent, bespoke then bounces):** a Graph/SMTP **NDR** lands in the mailbox and is ingested; a SendGrid **bounce** hits the webhook → `failedAt` is set. On a **confirmed** failure after a short was sent, one **evidence-driven** reconciliation sends the **full** milestone email (keyed by the coverage unique key, so exactly once) — this is a reconciliation on proof of failure, **not** a timer-based blind resend.
- **No blind resend:** every send is keyed by the `OutboundEmailQueue` unique key **and** the coverage unique key; reconciliation fires only on positive failure evidence.
- **No new polling / no extra cost:** Sent-Items ingestion, the SendGrid webhook and the queue drains **already run**. The coverage ledger is updated at those existing hooks (the send-time log, the webhook mirror, the ingestion match). Nothing new is polled.

---

## 5. Preserved: the full matrix + non-MCP behaviour

- **Full template is the default**; it is only downgraded on **positive sent-confirmation** of a bespoke MCP send to that exact recipient+milestone. It can never wrongly suppress: absent confirmation → full.
- **Existing non-MCP users** never have bespoke coverage → **always full** → zero change.
- Suppression preferences (`suppressPortalConfirmEmails`, disabled notifications), buyer/seller independence (per-recipient key), repeat/concurrent idempotency (queue + coverage unique keys), and routing (Graph→SMTP→SendGrid via `resolveAgencySenderForTransaction` + `sendEmail`) are all unchanged.
- The full playbook notification matrix maps exactly as in doc 08 §5, with the single change that the "MCP + successful bespoke update → short" row is now driven by **provider-independent sent-confirmation** (Graph included), not SendGrid delivery.

---

## 6. Caveats / dependencies
- Sent-Items ingestion requires the mailbox connected + `SENT_ITEMS_ENABLED` (live in prod). Boardwalk uses a connected Graph mailbox → works. **If a transport has no sent-confirmation source for a given send** (e.g. a mailbox not ingesting Sent), that send stays **unknown → full** (fail-safe) — never a wrong short.
- The stable Message-ID stamp (doc 08) is the correlation key that both ties the bespoke send to its Sent-Items reappearance **and** prevents the ingestion from double-filing it — so stamping it is a prerequisite for this model (and already proposed).
- This is a notification-layer design; **no milestone business behaviour changes**, and it is not implemented until the comms package (P-H/P-I) is approved.

---

## 7. ADR update
Supersedes the delivery-evidence wording. Recorded as **ADR-015 — provider-independent communication-coverage keyed on confirmed sending (Sent-Items ingestion / SMTP result / SendGrid webhook), not delivery.** ADR-009 amended to point here.
