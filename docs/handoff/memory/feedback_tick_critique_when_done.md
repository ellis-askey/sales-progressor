---
name: feedback_tick_critique_when_done
description: "Mark a CritiqueNote resolved the moment its work is BUILT/done — not when it's pushed to prod"
metadata: 
  node_type: memory
  type: feedback
  originSessionId: 105c1be6-a5d1-4ac9-bf8b-854f2d258c4c
---

When a founder critique's work is **done (built + committed)**, mark its `CritiqueNote` resolved **immediately** — do NOT wait until it's pushed to prod. (Ellis, 2026-10-01; supersedes the earlier "tick at ship/push time" rule.)

**Why:** Ellis tracks progress by the Command Centre's open/resolved list. Holding the tick until push leaves done work showing as open and makes the list lie about what's left.

**How to apply:** right after committing a critique's work (tsc/pre-commit clean), run the prod `CritiqueNote.updateMany` tick (resolvedAt + resolvedBy "ellis@thesalesprogressor.co.uk" + a short adminNotes incl. the commit hash). Still tell Ellis which commits remain unpushed so the push itself isn't forgotten — ticking ≠ pushed. See [[project_critique_remediation_28th]] for the batch + the CC uses its own display numbers (match by content, not number).
