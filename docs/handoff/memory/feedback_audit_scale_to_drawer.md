---
name: audit-scale-to-drawer
description: "For drawer audits, scale the audit depth to the drawer. Binary destructive confirms get a small consistency polish, not 3 tranches + 10 features."
metadata: 
  node_type: memory
  type: feedback
  originSessionId: c4fc772b-7876-4cad-a99e-66065463da1e
---

For drawer audits in Cadence, **scale the audit depth to the drawer**. The 3-tranche + 10-feature bar (established in [[audit-depth-standard]]) applies to meaty drawers with real surface area, not every drawer in the app.

**Why:** On 2026-07-06, when I hit LeaveChallengeSheet (a 78-line binary destructive confirm), the honest call was "small polish, not full audit." I surfaced that upfront with an AskUserQuestion offering three tiers (small polish / just flip reviewed / full audit anyway). User picked small polish. Padding a destructive confirm with 10 features (share-this-leave / snapshot / confetti-on-LEAVE) would have been actively wrong — a destructive confirm's whole job is to be laser-focused. Applying the audit-depth-standard bar mechanically would break Cadence Law 11 (never half-build) by inventing un-earned features.

**How to apply:**
- Before proposing tranches, read the drawer file. If it's a binary destructive confirm, a two-button acknowledgment, or a purely informational drawer (< ~100 lines, no options, no real state), surface the judgment call before drafting a plan.
- Offer three tiers via `AskUserQuestion`: **Small polish** (kicker + StaggeredBody + aria-live for sibling-drawer consistency, ~15-line diff), **Just flip reviewed:true** (drawer already fine), **Full audit anyway** (I do it but flag that features will be padding).
- Meaty drawers (session detail, share sheet, wearable, past challenge, reschedule, confirm booking, year in fitness, etc.) still get the [[audit-depth-standard]] bar.
- Small confirmation modals get: canonical kicker for consistency + StaggeredBody + aria-live on the confirming action + registry flip. Nothing more.

Related: [[audit-depth-standard]] sets the bar; this feedback sets the exception.
