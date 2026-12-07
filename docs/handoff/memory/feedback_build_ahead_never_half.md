---
name: build-ahead-never-half-build
description: "Cadence Law 11 — \"Plan ahead, but never half-build.\" Bound by Law 8; extends 6 + 7. Propose insight beyond the spec; never ship dead controls; un-shippable ideas go to POLISH-TBD.md"
metadata: 
  node_type: memory
  type: feedback
  originSessionId: 2d72275a-de81-4c8a-bfa1-8c951f3100eb
---

Cadence's CLAUDE.md Law 11 (added 2026-06-08, commit `7051445` on `dev/gymuploadfeature`): **"Plan ahead, but never half-build."**

> Bound by Law 8: you think, propose, and stub ahead — you never build screens out of phase order. This extends Laws 6 and 7.

Three sub-rules to hold simultaneously when building or polishing a Cadence surface:

**(a) Ambition.** Don't just render what the spec lists — ask what derived insight or new capability would make this surface genuinely more useful to a coach, in service of the mission (give PTs autonomy, time back, and granular client data that drives client goals). **Propose it.** Bias toward surfacing more meaningful *content*, never more chrome.

**(b) Discipline.** Every feature is either fully real, or fully stubbed behind a typed service in `src/services/` that:
  - returns mock data in the real shape
  - renders all its states (loading / empty / error / first-time / populated)
  - carries a one-line `// lands: Phase X` marker

**Never ship a dead control.** No no-op links. No buttons that do nothing. No dashed-border "coming soon" placeholders. The seam is real even when the backend isn't.

- Good exemplar: [src/lib/compute/checkInInsights.ts](src/lib/compute/checkInInsights.ts) — deterministic local function, returns the real shape, comment marks where the real Claude integration lands.
- Banned exemplar: the "View full analysis →" link in CheckInReviewScreen's AI summary banner — onClick is `() => undefined` ([line 822-826](src/features/coach/checkin/CheckInReviewScreen.tsx#L822-L826)). Either build it or remove the link.

**(c) Triage.** Ideas generated mid-build that shouldn't ship *this pass* go to `docs/POLISH-TBD.md` with three columns: the screen, the opportunity in one line, an empty Decision field. **Never silently dropped, never half-built.**

**Why:** Surfaced in 2026-06-08 diagnostic on `/coach/checkins/:id`. The screen had a "View full analysis →" link that did nothing and a "Compliance — chart lands with reporting (Phase 6.3)" dashed-border placeholder visible in production UI. Both eroded the "Whoop / Linear / Apple Fitness" trust bar the brand is targeting. The rule codifies the pattern so ambition (which Ellis wants) doesn't slide into incompleteness (which kills coach trust).

**How to apply:**
- At plan time: name one capability beyond the spec that serves the mission. Propose; don't silently add.
- At build time: if a piece can't ship complete this pass, stub the service interface + mock data + all states, and tag `// lands: Phase X`. If even that's too much for the pass, file in POLISH-TBD.md and *don't render the affordance*.
- At review time: grep the diff for `() => undefined`, `// TODO`, `coming soon`, dashed-border placeholders, no-op `href="#"`. Any hit is a Rule 11 violation.

Related: [[explain-before-implementing]], [[ask-before-defaulting-to-quick-fix]].
