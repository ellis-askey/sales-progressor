---
name: project_mortgage_offer_expiry
description: Mortgage-offer expiry is CAPTURED in the portal Information tab (Batch 3); no agent-side tracker exists yet — that flagging/reminders work is a future to-do
metadata: 
  node_type: memory
  type: project
  originSessionId: e5cb85e0-9804-4f38-bc09-9e2ef16a95a5
---

The buyer's **mortgage-offer expiry date is captured in the client portal Information tab** (Batch 3 of [[project_portal_customise_arc]]) — it's the single most operationally useful field there (a lapsed offer blows a completion). Confirmed with Ellis 2026-08-17.

No "mortgage-expiry tracker" has ever been built — that was only ever a deferred idea, and Ellis corrected the framing. Once the Information tab ships, the **agent-side flagging/reminders** (warn the progressor as expiry approaches, detect completion-date conflicts) goes on the to-do list as a **future agent-side batch**, not part of the capture work.

**UPDATE 2026-10-01 — agent-side tracker now EXISTS + auto-set BUILT (commit 96485186, staging, UNPUSHED).** The whole surrounding system was already live (hub "mortgage-offer-expiring" card `getUpcomingMortgageExpiries` in lib/services/hub.ts, morning digest, push/bell `mortgage_offer_expiring`, portal Information tab field). New critique (2026-09-30): auto-pencil the buyer's expiry = +6 months on PM11 (offer received) confirmation. Built: `ClientMoveInfo.mortgageOfferExpiryApprox` flag + migration 20261001085945; auto-set in completeMilestone PM11 block (anchor = confirm day / input.eventDate, never overwrites existing, best-effort); approx cleared to exact on user save (app/actions/portal.ts + intro-call.ts); shown as "approx" on the portal field (PortalInformationTab) + hub card subtext (hub-view.tsx). Buyer side only — SELLER ONWARD deferred (ClientMoveInfo.onwardMortgageOfferExpiry exists + onward has the step, but not reliable yet; logged docs/active/TODO.md). Staging DB column applied via pooler. tsc clean.
