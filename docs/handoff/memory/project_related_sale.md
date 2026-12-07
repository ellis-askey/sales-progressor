---
name: project_related_sale
description: "Buyer \"related sale\" tracker (mirror of seller onward) built + committed on staging 2026-08-29, unpushed"
metadata: 
  node_type: memory
  type: project
  originSessionId: d416c360-aabb-4d21-8cf6-1f68221ea2a4
---

Buyer-side mirror of the seller onward tracker: a buyer who is also selling (their "related sale", the chain link BELOW them) reports that sale's SELLING (VM) steps, exactly as sellers report their onward PURCHASE (PM) steps above. Related to [[project_onward_visibility]].

Built by EXTENDING the one OnwardTracker (Law 4), direction-aware via a `kind` discriminator (`onward_purchase` default | `related_sale`) + `@@unique([transactionId, kind])` so one file can carry both trackers. Option A: no completion gate on the related sale (it completes before/with our purchase). Covers mortgage + cash_from_proceeds buyers. Copy signed off by Ellis (buyer-POV VM voice in lib/related-sale-copy.ts).

All 6 build stages + signal writers committed on **staging branch, UNPUSHED** (2026-08-29). Two migrations applied to staging DB only: `20260829140000_related_sale_tracker_kind`, `20260829150000_client_move_info_selling_related`. Prod push runs `migrate deploy` for both.

**Why:** completes the chain-overhaul arc's buyer half. **How to apply:** when Ellis says push, push staging→prod, verify Vercel green (migrations run there). Spec + full status: docs/active/related-sale/00-spec.md. Not-yet-wired follow-up: chain-activity neighbour-update for the related sale (onward-only today).
