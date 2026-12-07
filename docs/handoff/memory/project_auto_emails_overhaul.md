---
name: project_auto_emails_overhaul
description: "/agent/automated-emails: original 6-PR overhaul (2026-08-11, shipped) PLUS an 8-PR mock-driven evolution (2026-09-03) committed on staging, NOT pushed, not visually verified"
metadata: 
  node_type: memory
  type: project
  originSessionId: e5cb85e0-9804-4f38-bc09-9e2ef16a95a5
---

## Evolution arc — 2026-09-03 (mock-driven, 8 PRs, staging, UNPUSHED)

Ellis approved an artifact evolving the page (keep everything, fold in the mock's best bits, in agent glass style not the dark mock). Built 8 one-concern PRs, each tsc-clean, committed via `git commit --only`, NOT pushed (per [[feedback_no_auto_push]]), NOT visually verified (no auth'd browser). Commits `6b1a10ea`→`a882af79` on `staging`.

- PR1 `6b1a10ea`: `AutomationBanner` health strip; overview service gains `banner` (nextSendAt, chasingToday, activeFiles, automationPaused=global gate).
- PR2 `143519d4`: typed attention cards + NEW `missing` IssueStatus (client contacts on active files with no email — invisible to bounce-based detection).
- PR3 `571bbbc2`: `automated-emails-coverage.ts` + `AutomationCoveragePanel` donut (covered/needInfo/paused per file); layout reorg → banner, Row A (attention|coverage), full-width activity.
- PR4 `27263f58`: Files tab (`getAutomationFiles` + `FilesView`), per-file rollup.
- PR5 `e63bd10c`: `SendingTodayPanel` (Row A now 3 cols) with inline Send now/Skip reusing existing race-safe actions.
- PR6 `7ec54fde`: CSV export route `app/api/agent/automated-emails/export/route.ts` + toolbar button.
- PR7 `eac26e78`: Chase performance tab (`getChasePerformance` + view) from ClientChaseState lastEngagedAt/statusReason; client-chase only.
- PR8 `a882af79`: Email health tab (`getEmailHealth` + view) from queue webhook cols; queue-only, awaiting≠delivered.

Watch-outs for review: (1) `CLIENT_CHASE_ENABLED` must be `"true"` in the env or banner shows "Automation paused" + coverage shows everything paused (honest, but surprising on staging). (2) missing-email signal may include archived-round buyers (minor false positive; consistent across attention/coverage/files). (3) inline Send now sends a REAL email — untested end-to-end. Other tab committed chains work (`ed86b1a5`) mid-run; no collision (--only scoping held). [[feedback_sales_prog_commit_sweep]] [[feedback_shared_repo_two_tabs]]

---

Full rebuild of the Automated-emails page into an operational control centre. Six commits on the `staging` branch, **committed locally, NOT pushed** (per [[feedback_no_auto_push]]) as of 2026-08-11. Each is one concern, tsc-clean, pre-commit passed.

- **PR 0** (78dad40): security — scoped the deep-linked `?fileId` lookup (was leaking another agency's property address in the subtitle). Law 7.
- **PR 1** (20e1f50): unified feed data layer — `OutboundEmailQueue` + solicitor sends in `OutboundMessage`. Dedup: solicitor rows = `createdByRole:"director"` (excludes the drain's client mirrors `"system"` and 1291 historical `null`). 0 solicitor rows in prod today (real-but-empty seam).
- **PR 2** (6bfc7e2): Automation activity panel (KPIs + per-day stacked chart) + Needs attention panel. New `components/automated-emails/` folder (README per Law 14) + `lib/services/automated-emails-scope.ts` (shared resolver) + `-overview.ts`.
- **PR 3** (c1e01d0): server-side search + filters, relabelled tabs, compact responsive rows grouped by day, load-more, and `EmailDetailDrawer` (composes `ui/Drawer`). New `app/actions/automated-emails.ts`.
- **PR 4** (ff4bf2d): race-safe Cancel (compare-and-swap on sentAt/errorAt null) + Send-now (PARKS the row via scheduledFor before sending, reusing the drain's exact helpers). **Live drain in `lib/email/outboundQueue.ts` untouched.**
- **PR 5** (d8a6df0): Upcoming forecast — client + solicitor chase predictions + "automation exhausted" (prod: 28 files genuinely exhausted). `-upcoming.ts` + `UpcomingView`.

**Verified:** tsc clean every commit; `next build` compiles + full-project TypeScript pass (build's page-data step fails only on an unrelated Command Centre route missing `ADMIN_TOTP_ENCRYPTION_KEY` locally). All service queries run against prod read-only. **NOT done:** browser/screenshot verification (no auth'd browser); Send-now not fired (sends a real email).

Deferred (documented in commits): the `OutboundEmailQueue(recipientContactId, sentAt)` index (not needed at current scale); solicitor mirror only logs agent-assigned sends (pre-existing pipeline gap). See [[feedback_no_tradeoffs]].
