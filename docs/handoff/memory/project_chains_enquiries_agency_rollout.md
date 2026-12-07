---
name: project_chains_enquiries_agency_rollout
description: Enquiries + Chains pages opened to self-managing agencies; agency-rollout safety fixes LIVE prod 2026-09-14
metadata: 
  node_type: memory
  type: project
  originSessionId: 47aab8e5-1f39-4796-8e3c-15f163a1969d
---

Audited the two internal-only agent pages (Chains, Enquiries) for agency use and shipped them to self-managing agencies. LIVE staging+prod 2026-09-14 at commit f95b26fc.

**Enquiries** (commit 56a06a0f): opened to director/negotiator with self-managed files (same `showSelfPages`/`hasSelfManagedFiles` gate as Reminders/Auto-emails). Reads/writes already agency-scoped. Fixes: surface real `prereqs_missing` reason on Mark-satisfied fail; revalidate `/agent/transactions/[id]` too. Chase engine stays OFF per-agency (`enquiryReplyChaseEnabled`/`enquiryRaiseChaseEnabled` default false) — opening the page sends nothing; when on it sends AS the agency. "Mark satisfied" = identical path to confirming PM20 on steps tab (emails BOTH buyer + seller).

**Chains** (commits 01078502 + f95b26fc): agency-rollout safety pass, then opened to self-managing agencies via `canSeeChains(role, email, hasSelfManagedFiles)`.
- Blocker 1: `getChainV2` now strips private stub fields (stubAgentEmail/Name/Phone/stubNotes) for non-owning viewers, mirroring intel gating — was leaking to other agencies in a shared chain over the wire.
- Blocker 2: `canViewChain` agency-aware (whole owning agency sees the chain, not just the individual) — director was locked out of a chain their negotiator built.
- Cleanup 3: new `lib/chain/stub-permissions.ts` `canManageStub` = single agency-aware gate for stub edit/remove/invite/share/photo; ChainDrawer buttons gate on server `canEditStub`.
- Cleanup 4: PATCH `/api/chains/[id]` dropped the banned ad-hoc agencyId filter (Law 7); DELETE allows internal staff + owning-agency director.
- Removed dead person-based helpers canSendInvite/canDeleteLink/canViewStubDetails. Tests: lib/chain/__tests__/chain-agency-access.test.ts (10 green).

**Known follow-up (out of scope, flagged):** adding a node (`canAddAbove`/`canAddBelow`) is still person-based, so a director who can now VIEW a colleague's chain can't add nodes to it. Widen the same agency way if wanted. Spec: docs/active/chains-agency-rollout/00-spec.md.

Same push also shipped the other tab's Build Order H outreach + WhatsApp commits (Ellis: "that tab is paused, all work okay to push"). See [[feedback_shared_repo_two_tabs]].
