---
name: reference_reconcile_lives_on_file
description: "Milestone reconciliation (\"where is this sale up to?\") lives on the property file after claim, NOT in the claim flow"
metadata: 
  node_type: memory
  type: reference
  originSessionId: 30cf6c42-6dfd-4180-b25a-af6fcf934af6
---

The milestone **reconciliation** step — the "Where is this sale up to?" picker (fresh / in-progress / later), the vendor→purchaser wizard, and back-dating completed milestones — **lives on the property file itself, reached after the agent has claimed and is inside.** It is deliberately NOT part of the claim flow.

- `ClaimConfirmForm` hides it via `const SHOW_RECONCILE = false` (the code is kept but gated; `// lands: reconcile relocation`).
- `ClaimLoginForm` still renders the live picker — that is the inconsistency/bug, not the intended design. Both claim entry points should create a clean file; reconcile happens later on the file page.

I have mis-read this TWICE (asking to "see the reconcile step in the claim flow", and treating confirm's hidden picker as a gap). It is not a gap — it moved on purpose. Do not propose reviving reconcile inside the claim flow. See [[project_reconciliation_arc]], [[project_milestone_unlock_selfheal]].
