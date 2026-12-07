---
name: project_reminders_reliability_audit
description: Reminders reliability audit — Tiers 1-4 shipped to prod 2026-09-22; Item 1 (enquiries backstop) still pending
metadata: 
  node_type: memory
  type: project
  originSessionId: fedfeb6d-aa49-4811-a158-9e970efb2fef
---

Full audit of the reminders engine (the app's fundamental) run 2026-09-22 via 3 parallel agents; findings grouped into 4 tiers, worked one tier at a time, each reviewed + approved by Ellis before build. **Tiers 1-4 all LIVE on prod 2026-09-22** (final push `5ec1c9a6` → master).

Shipped:
- **Tier 1** — solicitor hand-over backstop (escalated/capped solicitor chase surfaces in Needs you instead of fake "on autopilot"); bounce handling (`Contact.emailBouncedAt` stops re-sending to a dead inbox + hands back a fix-email task).
- **Tier 2** — header/body dates read one source (`nextDueDate`); hand-over "Coming up" skipped when client chasing is paused (overdue→Needs you); client hold-until-date auto-resumes showing "resumes <date>".
- **Tier 3** — `pickLiveChase` picks the most-progressed pending chase everywhere; **partial unique indexes** `ReminderLog_active_tx_rule_key` + `ChaseTask_pending_log_key` (one live chase per reminder / one active reminder per rule) with P2002-safe create helpers (`isUniqueViolation`, `createPendingChaseTaskSafe`, `createActiveReminderLogSafe`) + createMany skipDuplicates; migration `20260922150000` self-dedupes then indexes; read-path creates stamp buyerRoundId+assignedToId (relist fix); "done" is atomic (confirm-then-mark).
- **Tier 4** — em-dashes removed; `revalidateReminderSurfaces` refreshes work queue after file-tab actions; per-file read scoping hardened (only explicit null unscoped); weekend-deferred double-send guard.

**Still OPEN — Item 1 (enquiries backstop):** the enquiries chase loop (VM10-15/PM14-19) has NO milestone-engine rule — it's delegated to `lib/enquiries/chase.ts` with no backstop; if that tracker misses a file those steps are never chased. Needs design (confirm tracker coverage first). Deferred by Ellis to discuss separately.

Deploy gotcha that shaped verification: [[reference_deploy_db_architecture]] — staging (db push) never ran the Tier 3 raw migration; validated it manually on staging (dedupe→0, P2002 rejection confirmed) before prod.
