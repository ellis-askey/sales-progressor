---
name: project_instruction_architecture
description: "The repo's AI-instruction architecture after the 2026-12-05 optimisation — lean CLAUDE.md root + retrieved LAWS_REFERENCE/PROJECTS; keep it lean"
metadata: 
  node_type: memory
  type: project
  originSessionId: bb9c0052-220e-40fe-bd85-de13df81b656
---

Following the 2026-12-05 AI-instruction/usage audit (founder-approved), the
agent-facing context is deliberately layered. Keep it that way — do not re-bloat
the always-loaded files.

**Always loaded (keep lean):**
- `CLAUDE.md` — operative root only: Laws (terse rule + exception + `[enforced]`
  tag), multi-tenancy principle, surfaces, source-of-truth table, UI-preservation,
  approval boundaries. ~5.5K tok (was ~12.3K).
- `memory/MEMORY.md` — durable preferences/process/reference only. ~2K tok
  (was ~4.8K). Project/arc *status* does NOT belong here.

**Retrieved on demand (do not auto-load):**
- `docs/LAWS_REFERENCE.md` — per-Law rationale, history, and the *real*
  enforcement status (several Laws' enforcement is warn-only / unbuilt / diverged
  — notably 7, 8, 18, 21). Read before trusting an enforcement claim.
- `memory/PROJECTS.md` — all in-flight project/arc status (staging/prod/pushed).
- `docs/meta/CLAUDE_CHANGELOG.md` — dated evolution of CLAUDE.md.
- `docs/meta/CLAUDE_MIGRATION_MAP.md` — proof the compression lost nothing.

**Relocated:** the old `Downloads/CLAUDE.md` (a client-email voice-audit matrix
that auto-loaded as ancestor project instructions, ~15.5K tok) is now
`Downloads/CLIENT_EMAIL_MATRIX.md` — out of the auto-load path, contents
unchanged.

**Rule going forward:** a new durable instruction goes in CLAUDE.md only if it is
operative and always needed; rationale/history goes to the retrieved docs;
project status goes to PROJECTS.md; prefer a mechanical check over a written rule
where one genuinely fits. See [[feedback_no_tradeoffs]] and the audit's Phase 2
safeguard findings.
