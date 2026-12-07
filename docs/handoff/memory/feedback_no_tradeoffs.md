---
name: no-tradeoffs-just-do-the-work
description: "When user says \"all tranches + all features\", do every piece of work to completion — no \"this lands when X ships\" trade-offs, no soft proxies, no UI-only stubs. Add the migration, add the service surface, wire it for real"
metadata: 
  node_type: memory
  type: feedback
  originSessionId: 87f36274-5f25-4ae4-a3fc-dd0983fe155d
---

When the user picks all tranches + all features on a drawer review,
do every piece of work to completion. **Do not leave trade-offs in
the report.** That includes:

- "Lands when daily snapshots ship" → write the migration + service
  surface, wire it for real
- "Soft proxy until per-event tracking lands" → swap the proxy for
  the real signal (often already on `client.computed` or another
  existing surface)
- "Toggle without inline editing" → add the editing affordance
- "@ts-expect-error column lands in future migration" → write the
  migration now, drop the marker

**Why:** Caught on the ChallengeDetailSheet rebuild (2026-06-20).
Shipped 4 trade-offs in the Phase 6 report (sparkline empty state,
rank-history placeholder, check-in-history proxy for activity,
non-editable nudge bodies, plus @ts-expect-error on paused_at).
User called it out: "I don't want any trade-offs — why aren't you
just carrying these out as part of the run." All four closed in a
follow-up commit (020e0dc) with a real migration, a real snapshot
service, real activity reads from `client.computed.daysSinceActivity`,
and a real editable Textarea per row in the Nudge preview Modal.

**How to apply:**
- Before writing the Phase 6 report, scan for any "this lands
  when…" / "soft proxy" / "honest empty state" copy. Each one is a
  task, not a footnote.
- If a service surface is missing, add it. The Cadence migration
  pattern is well-established (sequential `00NN_name.sql` files,
  with RLS where appropriate).
- If real data exists elsewhere (`client.computed`, etc.), use it
  rather than a proxy.
- The exception: when a trade-off is genuinely a separate user
  decision ("should this also send a message?" — yes/no question for
  the user). Those go into the question step, not the report.
- Related: [[present-then-wait]], [[build-ahead-never-half]],
  [[drawer-review-process]].
