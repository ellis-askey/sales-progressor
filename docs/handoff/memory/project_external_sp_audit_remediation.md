---
name: project_external_sp_audit_remediation
description: Final external-progression-business Q&A audit (4 parallel agents) + all 11 fixes built; 7 commits staging-UNPUSHED 2026-10-10
metadata: 
  node_type: memory
  type: project
  originSessionId: 105c1be6-a5d1-4ac9-bf8b-854f2d258c4c
---

Ran a final 4-agent Q&A audit of the external sales-progression business + its agents (team, tenant-isolation, client-management, file-ops/billing). Found 2 verified 🔴 + several ⚠; founder approved fixing all except item 12 (shared staff-control — left as-is).

**All built, 7 commits, STAGING, NOT PUSHED (2026-10-10):**
- `13d030d9` item 1 — `canReadTransaction` all-scope leak: `== null` → `=== null` (undefined now fails closed) + 4 callers select `progressionBusinessId` + regression tests.
- `7878b1dc` items 3/6/7/8/11 — reinstate re-syncs £39 seat; `resendTeamInviteAction` + Team UI button; **removed client frozen** (assertOwnerOfClient rejects `removedAt` by default, reinstate passes `{allowRemoved:true}`); P2002 friendly errors on addClientAgency + inviteClientColleague; getClientAgencyDetail invariant comment.
- `0266ded9` items 4/5 — handover rate-card (feeModel) gate; external-business files skip the client agency's trial anchor (stampTrialState).
- `74f5369d` item 10 — legacy price/status routes → `scopeOwnershipWhere`.
- `cfd4faf2` item 2 — on cancel, stamp £5 for every in-progress migrated sale so it's collected in the final invoice (nothing escapes post-cancel exchange).
- `ecb4225e` item 9 pt1 — agent "Send to us" never blocked: `fromAgentIntake` flag skips the card gate + dunning block in createTransaction (owner's own adds stay gated).
- `2c6828a9` item 9 pt2 — add-a-card escalation: `lib/progression/card-nudge.ts` (getBusinessCardNudge prompt day0-2/warn day3-6/blocked day7+ from oldest owed sale; shouldHoldAgentIntake; releaseHeldSales); `PropertyTransaction.heldPendingCardAt` (migration 20261010140000); held sales inert (action skips reminders+intro); release on `syncBusinessSubscriptionAction`; `CardNudgeBanner` server component on `/agent/hub`. See [[project_single_sender_mailbox_path]].

**Decisions locked:** item 2 = charge brought-in £5s at cancel even if still in progress. item 9 = never block the agent; day-7 blocks NEW intake only (live files always run), not a file-lock (avoids harming innocent buyers/sellers/agents).

**Follow-ups:** held sales still show in raw file lists (inert) — excluding them / a "waiting" view not built. Hold→release needs a live card-add test. Item 12 deliberately unchanged.
