---
name: project_christmas_shutdown_date_logic
description: Shared closed-day calendar (weekends + bank holidays + Christmas close-down) for all automated client sends
metadata: 
  node_type: memory
  type: project
  originSessionId: 30cf6c42-6dfd-4180-b25a-af6fcf934af6
---

Critique #297. One shared "office closed" calendar now governs every automated send, replacing weekend/bank-holiday logic that was duplicated across four files on different clocks. Commit `4ccf6e85` on **staging, NOT pushed**.

**Single source:** `lib/dates/closed-days.ts` — `BANK_HOLIDAYS_ENG_WALES` (2026–2028 only) + `CLOSURE_WINDOWS` (inclusive YYYY-MM-DD ranges). Christmas 2026 = **closed 23 Dec 2026 → 3 Jan 2027, reopen Mon 4 Jan** (last working day 22 Dec). Helpers: `isBankHolidayKey`, `isClosureKey`, `isHolidayOrClosureKey` (key-based so client-importable).

**Rule:** nothing automated reaches a client on a weekend, E&W bank holiday, or during a closure; anything scheduled in the window rolls to the first working day back.

**Key design points (don't regress):**
- `working-hours.ts` `isWorkingDay` now also excludes closures; added `isClosureDay`, `isHolidayOrClosureDay`, `rollPastHolidayOrClosure`. Roll loop bounds bumped 14→20 to clear the 12-day window.
- `outboundQueue.ts` `scheduleForBusinessHours` now skips BH **and** closure (was weekends-only — this also fixed a standing bug where queued client emails went out on ordinary bank holidays). Default schedule for most queued client emails.
- **By-design weekend carve-out (Ellis approved):** milestone confirmations + the Saturday weekly update STILL send on normal weekends — only BH/closure are blocked. Weekly update uses `isClosureDay` guard; milestone confirmations roll their `scheduledFor` past BH/closure at **enqueue** via `rollPastHolidayOrClosure` (portal.ts ~2799). **Do NOT gate the milestone drain** — a drain gate holds rows whose 24h retry age-out then dead-letters them on resume (the bug the independent review caught). Roll the send date, don't gate.
- `fees.ts` split: `isBusinessDay` (weekend+BH, feeds `businessDaysSince` file-aging, deliberately UNCHANGED) vs `isDeliverableBusinessDay` (+closure, feeds `rollToBusinessDay` so client-shown predicted exchange/completion dates never land in the window — Ellis saw a predicted 30 Dec).
- Solicitor/enquiry/raise chase guards: `!isWeekdayLondon(now) || isHolidayOrClosureDay(now)`.
- Completion pack: `rollToWorkingDay(decision.scheduledFor)` at the enqueue call site in portal.ts.
- Exchange-day: button faded (`closedToday`) + `startExchangeDayAction` rejects via `isWorkingDay` on non-working days (completion physically impossible then).
- Agent-facing only, left as-is: `nextChaseSendDay`/`isLondonWeekday` stay weekday-only (feed the automated-emails dashboard "next send" label, never a client).

**YEARLY MAINTENANCE:** add a new `CLOSURE_WINDOWS` entry each Christmas, and extend `BANK_HOLIDAYS_ENG_WALES` before 2028 runs out. Both are explicit static lists by design.

Related: [[reference_exchange_date_business_day]], [[project_critiques_281_300]], [[reference_live_email_copy]].
