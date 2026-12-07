---
name: project_completions_redesign
description: "Completions page master-detail redesign — founder-gated, staging-committed, not pushed"
metadata: 
  node_type: memory
  type: project
  originSessionId: 30cf6c42-6dfd-4180-b25a-af6fcf934af6
---

Completions (`/agent/completions`) redesigned to a **master-detail** layout, **founder-gated to ellis@** server-side (`(session.user.email ?? "").toLowerCase().trim() === "ellis@thesalesprogressor.co.uk"` in `app/agent/completions/page.tsx`). Everyone else sees the current grouped list unchanged. Widen the gate (that one line) to release to everybody — Ellis wanted to stress-test on prod first and expects comments.

New components (self-contained CSS, drop-in, reuse real actions):
- `components/completions/CompletionsWorkspace.tsx` — Active/Completed tabs, sort + filter menus, compact rows with the **neutral selection shade** (`--agent-surface-nested` + 3px `--agent-border-strong` left bar, reused from All-files `.files-row-selected`, NOT a coral wash), list shifts left when panel open.
- `components/completions/CompletionDetailPanel.tsx` — floating right glass panel modelled on `FloatingFilePreview` (FFP shell), completions body (journey, info grid, pips, next step) + real actions (`completeFileAction`, `DateMenu`/`FeeMenu`).
- Preview harness (all states/roles): `/agent/dev/completions-redesign`.

Kept: `CompletionsMomentum` band + `CompletingTodayCard`. Retired for founder: week-ahead timeline + grouped `CompletionsGroupList` + `CompletedSection` (folded into the Completed tab). Row→client mapping deduped into `toCompletionRow()` shared by both paths. Visual/layout only — no data/action/permission change.

Status: **LIVE PROD** (pushed staging+master at 51df9792, 2026-11-15) but **founder-gated to ellis@** so only Ellis sees it; widen the one-line gate to release to all. Decisions pre-agreed: flatten Active to sort+filter (no urgency groups), drop grid toggle, actions in panel (no row three-dot), tonal status text (not pills), mobile detail = bottom sheet.

**Icon-shim gotcha (fixed):** b52293bf accidentally folded the in-progress phosphor→`@/components/icons/ph-ssr` shim swap into `completions/page.tsx` + the dev harness. The shim is **untracked** (not on prod), so shim imports would fail the prod build. Fixed forward in **51df9792** (reverted both to `@phosphor-icons/react/dist/ssr`, same as the earlier 6324172d fix). Rule: committed code must NOT import `@/components/icons/ph*` until the shim is committed. See [[feedback_icon_work_commit_isolation]].
