---
name: project_open_sent_chase_email
description: "Chase timeline: click a sent chase email to open the exact HTML we sent (read-only viewer)"
metadata: 
  node_type: memory
  type: project
  originSessionId: eb37710d-bdf3-4ff2-b174-8d04a865a2ef
---

Chase-timeline audit (2026-10-20) surfaced: you can read/edit the NEXT (unsent) chase email but every SENT row was a dead one-liner — the record was lossy. Built the fix. Plan artifact: https://claude.ai/code/artifact/348c866e-a8c2-4a59-aab7-ebd4ef602d81.

**Key fact**: the body was ALREADY stored — `OutboundMessage.sentEmailHtml` (+ `content` text, `subject`, `recipientEmail`, `sentAt`, `deliveredAt`, `openedAt`, `isEnquiryChase`), written at send time by `lib/enquiries/chase-log.ts` (enquiry), `lib/solicitor-confirm/chase.ts` (solicitor), `lib/email/outboundQueue.ts` (client). The code comment literally says it's stored "so the chase-history timeline can show a true-to-inbox preview." So this was just surfacing it.

**Built (commits `4c4e9e3f` + `cba88426`, STAGING unpushed 2026-10-20):**
- `lib/services/chase-timeline.ts`: each sent `ChaseThreadEvent` gets `sentEmailId`. Manual chases link DIRECTLY (their OutboundMessage, via `msgsByTask` — added `id` to the select). Auto-chase + enquiry events come from chase-state dates / `ChaseSend` records that DON'T reference the message, so they're MATCHED to the stored message by send time (`matchAutoSentEmail`: within 3 min, `isEnquiryChase` class must agree, claim-once Set to prevent two rows sharing one msg). NEW fetch added: `outboundMessage where {purpose:"chase", isAutomated:true}` (previously only `isAutomated:false` manual ones were pulled — the auto ones, the bulk, weren't fetched at all).
- `app/actions/sent-chase-email.ts`: `getSentChaseEmailAction(id)` — access-scoped (Law 7, `scopeOwnershipWhere`), chase-purpose only, returns subject/html/text/recipient/sentAt/delivery.
- `components/transaction/SentEmailModal.tsx`: the viewer. Centre modal desktop / bottom-sheet slide-up on tablet+mobile (<=1024px) — the `LogUpdateModal` `.lum-sheet` pattern (Ellis specifically wanted THIS, not a side `Drawer` and not the always-centred base `Modal`). HTML in a sandboxed `<iframe srcDoc sandbox="">`. Legacy sends with null html → plain-text fallback with an "older send" note.
- `components/transaction/ChaseTimeline.tsx`: `EventRow` is a `<button>` when `sentEmailId` present, with the "Open email" hint (text darkens on hover, arrow fades in with reserved space so text never shifts — Ellis's exact spec). Threaded `onOpenEmail` root→ThreadDetail→EventRow; label = `thread.trackLabel`.
- NO schema change (reads existing columns). NO migration.

**VERIFICATION GAP (be honest with Ellis)**: NOT exercised end-to-end. Staging has 262 chase OutboundMessages but **0 with sentEmailHtml** (staging sends predate the HTML-storage code), and 21 Redland's enquiry `ChaseSend`s have no matching OutboundMessage at all — so NOTHING is openable on staging/local :3001. Real stored-HTML chase emails exist on PROD (e.g. 27 Whitebeam). A seed to make a staging example openable was auto-DENIED (overwriting existing email records = fabricating sent content). So: verify on prod after push, OR Ellis authorizes a staging seed.

**Styling bench**: `app/dev/sent-email-viewer/` (page + SentEmailViewerSandbox) — the mockup Ellis approved the chrome on. Untracked/uncommitted; disposable per [[reference_test_route_convention]], deletable now the real `SentEmailModal` exists.

Related chase-timeline audit findings still open (from the audit): the send TIME isn't shown on scheduled/future sends (date only), "next" is shown 3× in the detail pane, past-ascending/future-descending ordering, "Standard reminder"/"file owner" copy. Those are separate from this.

Related: [[reference_test_route_convention]], [[reference_agent_security]].
