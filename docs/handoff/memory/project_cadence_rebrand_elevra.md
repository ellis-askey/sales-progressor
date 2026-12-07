---
name: project-cadence-rebrand-elevra
description: "Cadence is being rebranded to Elevra (NOT Elevri). Every user-facing \"Cadence\" string must become \"Elevra\"."
metadata: 
  node_type: memory
  type: project
  originSessionId: 35b74b9f-dabf-4887-b01e-c43802fe3f89
---

The Cadence app is being renamed to **Elevra** in all user-facing copy. Confirmed by founder 2026-06-30.

**Why:** product brand rename. The codebase/paths still say "cadence" (e.g. `C:\Users\ellis\Downloads\cadence-build-package\cadence-build-package`), but the user sees Elevra.

**How to apply:**
- In user-facing strings (JSX text, aria-labels, titles, placeholders, emails, push payloads, AI prompt outputs, marketing copy): replace `Cadence` with `Elevra`.
- In internal code (variable names, type names, file paths, function names, console logs, doc comments): leave as `cadence` for now. A dedicated rename PR can sweep these separately.
- Note: NOT "Elevri" — the user explicitly corrected this. Always **Elevra**.
- The first place this applies is the Batch 1 client-facing copy audit (`docs/audits/copy-audit-batch-1.md`).

Related: [[no-em-dashes-cadence]], [[cadence-app]]
