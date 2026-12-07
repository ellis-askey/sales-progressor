---
name: append-batch-footer-after-prev
description: "When adding a new batch footer to docs/active/ellis-action-report.md, anchor on the PREVIOUS batch's last line (Test status / Blockers / closing line) and append after — never anchor on the NEXT batch's heading and prepend before."
metadata: 
  node_type: memory
  type: feedback
  originSessionId: 2540d28c-699a-4e54-97dd-f4fafe0a800b
---

When appending a new "### Batch N" footer to `docs/active/ellis-action-report.md`, do NOT anchor the Edit on the next batch's heading (e.g., matching `### Batch N+1 — …` and replacing it with `### Batch N — …\n\n...\n\n### Batch N+1 — …`). That repeatedly places the new footer BEFORE the previous batch in the file when the footers are written in numeric order top-to-bottom.

Instead: find the PREVIOUS batch's footer (typically its `**Test status**: …` closing line) and replace that single line with `original line + \n\n### Batch N — …`. That always appends in the right slot.

**Why:** I made this exact mistake on Batches 5, 6, 7, and 8 — each time prepending the new footer before the existing previous-batch footer, then having to do a second Edit pair to move it. Costs an extra round-trip every batch and risks shipping the file out-of-order if I forget to verify.

**How to apply:** When editing `ellis-action-report.md` to add Batch N's footer, the Edit's `old_string` should be the previous batch's final line (e.g., for Batch N=8 → match Batch 7's `Test status` line), and the `new_string` should be that same line + the full new Batch N footer. Verify with a quick `grep -n "^### Batch"` after the edit if uncertain.
