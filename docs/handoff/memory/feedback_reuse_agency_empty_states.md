---
name: feedback_reuse_agency_empty_states
description: "For progressor/owner-facing empty states, reuse the agency hero components with a variant, don't build bespoke terse ones"
metadata: 
  node_type: memory
  type: feedback
  originSessionId: a313e174-14e4-4746-8ea0-5807bf8f16e8
---

When adding empty states for a new audience (e.g. progression-business owners), **reuse the existing rich agency onboarding hero components** — parameterise them with an `audience` / variant prop that swaps copy + CTA target — rather than branching the terse internal-staff card with reworded strings.

**Why:** the agent app already has good hero empty states on first landing (AllFilesEmptyState, AnalyticsEmptyState, EnquiriesEmptyState, CommsEmptyState, TodoEmptyState, HubEmptyState, and the inline Completions hero). Ellis called a terse-card-rewording pass a "total fail" and said: "we can re-use all the empty states we have on agents... we have good heros on all of them, we just needed the tweak phrasing and maybe some navs."

**How to apply:** progressors are treated as internal staff, so pages gate the rich hero behind `!isInternalStaff` and drop progressors into a plain card. To give an owner the hero: widen the gate to `!isInternalStaff || isBusinessOwner` and pass a progressor variant. Use [[feedback_verify_before_proposing_feature_build]] thinking — check what rich component already exists before writing new copy. Shipped in the S7 redo (commit 9c0d38c0) for [[project_independent_progressor_investigation]]; owner detection via `isBusinessOwnerViewer(session)` in lib/services/progression-clients.ts. Surfaces with no hero for any role (e.g. Reminders/work-queue) just get a phrasing tweak.
