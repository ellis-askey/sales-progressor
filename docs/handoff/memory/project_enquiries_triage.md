---
name: project_enquiries_triage
description: "Enquiries triage page arc — internal-only page to blitz-confirm whose court each open enquiry loop is in; spec agreed 2026-09-07, not started"
metadata: 
  node_type: memory
  type: project
  originSessionId: 66769d66-6613-47b5-a06f-ffc5815228ef
---

Enquiries goes cold; no single home for the back-and-forth loop. New arc: a nav-item **Enquiries triage page** listing every open `EnquiryTracker` (closedAt null) with whose court it's in (`currentlyWith`), quiet-duration (worst-first), and blitz confirm/flip/satisfy/chase/snooze actions reusing the existing `EnquiryTrackerSection` server actions.

Spec (source of truth): **docs/active/enquiries-triage/00-spec.md**.

Locked decisions 2026-09-07:
1. Internal only first (admin/sales_progressor/superadmin), widen to agents later behind the same gate.
2. Nav item in the agent shell.
3. Fully remove open enquiry loops from "Needs your attention" — delete the `stalled` block in `getHubAttentionItems` ([[reference nothing]] lib/services/hub.ts:1749-1772). Normal chase flow for *reaching* enquiries (VM10/PM14) stays; once the tracker opens this page owns the loop.
4. Portal client self-report ("ball's in the other court") PARKED; when revisited, log as an unconfirmed buyer_report/seller_report movement the team confirms, never auto-flip.

Building blocks already exist: `EnquiryTracker` (currentlyWith seller_solicitor|buyer_solicitor, lastMovementAt, escalatedAt, closedAt), `EnquiryMovement` (source + flipsCourtTo), `EnquiryTrackerSection` (per-file UI + actions), portal `PortalFollowupButton` already shows the client the court + lets them email their own solicitor (but no self-serve flip).

Status: **LEVEL-UP (full mock) BUILT + committed (529721cc), UNPUSHED 2026-09-07.** Adds 4 tiles (in-enquiries/need-checking/awaiting-replies/expected-today), search+side-filter+sort, court slider, typed status pills, adaptive actions (Replies sent | Add update + Still with them), expandable detail (round/last-update/expected-date add-clear/log-a-chase phone|email/chase-history timeline lazy via getEnquiryHistoryAction). NEW: EnquiryMovement.kind enum+column (migration 20260907160000_enquiry_movement_kind — applies ON PUSH; direct DB unreachable locally so NOT testable local-first, test on staging after deploy). schema.prisma change got swept into OTHER TAB's commit 7d2fe6be (two-tab hazard) but is correct. New actions: logEnquiryChaseAction, setEnquiryExpectedDateAction (reuses snoozedUntil = "expected by"), getEnquiryHistoryAction. FLAG: no sale/purchase field exists → rows show tenure+price instead of "Sale/Purchase".

Prior v1: **committed 569ee42b.** Page at /agent/enquiries (internal-gated), nav item with open-loop badge, `lib/services/enquiries.ts` (getOpenEnquiries/countOpenEnquiries, scopeTransactionWhere), client `EnquiriesTriageList` (Still-with-them=touch / Move-to-other-side=handover+flip via logEnquiryMovementAction + router.refresh). Stalled block removed from getHubAttentionItems. v1 scope: confirm/flip on the page; snooze/note/mark-satisfied via "Open file" (no one-shot close action exists — loop closes via the enquiries-satisfied milestone). NOT visually verified. Query verified against staging (returns real rows, e.g. 40 Maple Mews Teddington).
