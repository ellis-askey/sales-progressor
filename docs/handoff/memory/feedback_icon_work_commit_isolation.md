---
name: feedback_icon_work_commit_isolation
description: Never mix the Solar icon migration with non-icon work in a commit
metadata: 
  node_type: memory
  type: feedback
  originSessionId: 30cf6c42-6dfd-4180-b25a-af6fcf934af6
---

Founder rule (2026-11-03), stated explicitly: **nothing else ever gets committed in with the icon work unless it is icon work.** Icon-migration commits contain ONLY icon-migration files; every other change is staged by explicit path and committed separately.

**Why:** the Solar Bold Duotone icon migration is a large, still-UNCOMMITTED working-tree change (the shim in `components/icons/` + ~326 import-line swaps across the dashboards, gated by `ICON_MIGRATION_ENABLED` in `components/icons/flag.ts`). It sits intermixed with other uncommitted work. A broad `git add .` / `git add -A` / `git commit -a` would sweep it into an unrelated commit.

**How to apply:** always stage explicit paths (`git add <paths>`), never `git add .`/`-A`/`commit -a`. Pre-flight with `git diff --cached --name-only` before committing. Non-icon work → its own commit (e.g. the analytics pill/funnel/TodoTabs polish shipped as `b5e68dbf`, 3 files, zero icon files). Icon work → its own commit/branch when the founder approves it. Reinforces [[feedback_sales_prog_commit_sweep]] and [[feedback_no_auto_push]]. See [[project_icon_migration_solar]] for the migration state.

**Explicit paths are NOT enough — the trap is the import line inside the file (learned 2026-11-14, broke a prod build).** If a `.tsx` you're committing for non-icon reasons has ALREADY been icon-migrated in the working tree, `git commit --only <file>` captures its `from "@/components/icons/ph"` (or `/ph-ssr`, `/lu`) import. The shim is uncommitted, so prod can't resolve it and the Turbopack build fails (`Module not found: Can't resolve '@/components/icons/ph'`). **Before committing ANY .tsx, `git grep -l "@/components/icons" <file>` — if it hits, revert that import line to the real package (`@phosphor-icons/react`, `@phosphor-icons/react/dist/ssr`, `lucide-react` — same icon names) in the file, commit, push, then re-apply the shim import to the working tree to keep the icon WIP intact.** After pushing, verify with `git grep -l "components/icons" HEAD` (must be empty).
