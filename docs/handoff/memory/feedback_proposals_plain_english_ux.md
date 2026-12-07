---
name: proposals-plain-english-ux
description: "Bundle proposals describe what the USER will experience in plain English — not file paths, hooks, service names, or code architecture. Implementation stays as deep as needed."
metadata: 
  node_type: memory
  type: feedback
  originSessionId: 3d26f1eb-b31f-4eac-b068-ec07f34f2f56
---

Bundle proposals (Cadence/Elevra + Sales Progressor audit-remediation loop) must describe the **user-visible change** in plain English. Zero code jargon, zero file references, zero hook/service names, zero architecture talk in the proposal itself.

The user reads the proposal to decide "do I want the client / coach / whoever using this app to experience *this*?" — not "is the refactor sound?" That's on me.

**Why:** the user isn't reviewing code — they're deciding product behaviour. File paths, `Promise.all`, `useAsyncData`, "sequential vs parallel RTT", "silent catches" all read as noise and force them to decode what the actual UX change is. Bundle 17's first draft (2026-07-19) had a "T4: `if (!data \|\| status === 'loading') return <ContentPulse />`" line in the proposal — exactly the kind of thing that belongs in code, not in a "should we do this?" question.

**How to apply:**
- Proposal table columns should be "What breaks today (in user words)" and "What we'll change (in user words)". Not "code path" and "fix".
- Describe the client's felt experience: what they tap, what they see, what feels wrong, what will feel different afterwards.
- Save code references (files, functions, hooks, service names, T#/CH#/#F# audit IDs) for AFTER the user approves — in the implementation phase, commit body, and end-of-session report.
- Audit IDs (T1, MSG7 etc.) can appear as a compact "which findings this closes" footer, but not inside the plain-English explanation of the change.
- Risk/cost sections stay plain English too — "if a slow load times out, we might show default numbers briefly" beats "per-call timeout may fire on a legitimately slow successful call".
- Implementation depth is my call. Under the hood it can be as deep as the fix demands — the proposal just doesn't leak that.

Related: [[explain-first]] (plain-English explanations both before AND after), [[present-then-wait]] (present the full plan, wait for the pick).
