---
name: ""
metadata: 
  node_type: memory
  originSessionId: 858750b5-752d-473f-be6a-919342214055
---

/agent/automated-emails bottom-half rework (founder 2026-10-25). Plan: docs/active/auto-emails-cockpit/PLAN.md. Approved mock: claude.ai/code/artifact/01a1b04c. Clickable /dev demo at **/dev/auto-emails-rethink** (app/dev/auto-emails-rethink/page.tsx — LOCAL/UNCOMMITTED throwaway sandbox, full-page mock incl. top cards).

**Cockpit BUILT, INTERNAL-ONLY (TSP), staging UNPUSHED (0cb51d4c; em-dash fix c8d5aec5):** new "By sale" tab = file-centric cockpit replacing the email LOG. Groups: Needs you (bounced/missing/errored/chased-out, one safe action each → file) / Chasing now (soonest predicted chase per file, common next-run in group header, deviation chip only when a row differs; who·milestone·chase N of M dots) / All set + Paused (collapsed). Default landing tab for internal (sales_progressor/admin/superadmin via `cockpitEnabledForRole`); agencies/external SP keep Outbox (now relabelled "Schedule"). **Roll out later = relax cockpitEnabledForRole.** Data reuses getAutomationFiles + getNeedsAttention + memoised forecast (PredictedItem gained `chaseMax`) + 1 photo-signing query; pure assembler `assembleCockpit` unit-tested (lib/services/automated-emails-cockpit.ts). View: components/automated-emails/BySaleView.tsx — REAL primitives only (StatusPill, PropertyThumb, agent-btn), bare icons NO backers, data-bloom load-in, agent-hover-row. Founder design rule reinforced: no bespoke faded-bg pills, no coloured icon-backers, group header carries the common fact (a row shows only what differs).

**Same arc, also staging UNPUSHED:**
- 63c75a3b — weekend honesty: chases run Mon-Fri, so "Still to send today" = 0 on a weekend and the backlog groups under the next send day (Outbox). Helpers isLondonWeekday + nextChaseSendDay in lib/emails/working-hours.ts.
- f31498c7 — perf: forecast was re-run on every tab/filter/toggle (server component). Now memoised 60s per scope (lib/utils/ttl-memo.ts, Date-safe in-memory). First load still pays; repeated clicks snappy.
- 3edbcaed — completions nav badge DST slop fixed (used buggy local londonDayBounds; now the correct lib/utils one).

NEXT once layout signed off: per-row Chase-now (ChaseDrawer) + Pause wiring (actions exist elsewhere); then broaden the gate to agencies/external SP. Everything in this arc is UNPUSHED (bundles with the WhatsApp/promises/sender-ladder work on staging).

**Refinement pass, staging UNPUSHED (d08fdf66; em-dash test fix 0bf28b25):**
- **Missing-email false positives FIXED (the big one).** Old rule was per-CONTACT (`contacts.some(c=>!c.email)`) so a side flagged if ANY contact lacked an address — wrongly flagged every couple with one email between them. New shared `sidesWithNoEmail(contacts, activeBuyerRoundId)` in lib/contacts/round-scope.ts: a side is a gap only when it has active-round contacts and NONE is emailable. Round-scoped (archived prev buyer ignored). Wired into getAutomationCoverage, getAutomationFiles, AND getNeedsAttention (now ONE item per unreachable SIDE, not per email-less contact). Prod check 2026-10-25: old=19 flagged, new=2 genuine (Applewood vendor; 7 Hall Park both sides); 17 were reachable households. Tested: __tests__/contacts/sides-with-no-email.test.ts (6 cases).
- **Named contact + per-side avatar.** NeedsAttentionItem gained `recipientImage`; missing items now name the people (`joinNames` → "Jennifer and David Robinson"). Cockpit "Needs you" rows + NeedsAttentionPanel lead with ContactAvatar (per-side tint seller-blue/buyer-green/solicitor-navy, or photo), same as the contact card. Copy: "We don't have an email for X" / "Missing the buyer's email". Removed the old tinted-square glyph + MailGlyph/ScaleGlyph/UserGlyph helpers.
- **Banner icon:** dropped the faded tile backer; bare glyph in state colour at 26px (AutomationBanner.tsx).
- **Glass picks APPLIED:** auto-cockpit-row + auto-cockpit-quiet added to DEFAULT_PICKS (frosted main cs-b7c9ec28 light / cs-053799eb dark).
