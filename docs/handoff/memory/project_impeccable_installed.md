---
name: project-impeccable-installed
description: Impeccable design skill installed project-level in TSP; auto-hook + /impeccable commands
metadata: 
  node_type: memory
  type: project
  originSessionId: 56b151a9-3dda-43cc-a72b-0a43868417f8
---

Impeccable (github.com/pbakaus/impeccable) installed 2026-10-31 at **project level** via `npx impeccable install --providers=claude --scope=project`. Engine v0.1.18, skill version 4.8.0.

**What landed (all under `.claude/`):**
- `.claude/skills/impeccable/` — the skill (SKILL.md + reference/*.md + engine binary in scripts/bin/windows-x64/impeccable.exe, POSIX `impeccable` launcher + `impeccable.cmd`)
- `.claude/agents/impeccable-*.md` — 4 subagents (asset-producer, documenter, finish-reviewer, manual-edit-applier)
- `.claude/settings.local.json` — **the auto design hook** (SessionStart, PostToolUse on Edit|Write, Stop). This file is **gitignored** (.gitignore:53), so the hook is machine-local; teammates would re-run the installer.

**How it influences work:** BOTH — (1) automatic hook scans UI files after every Edit/Write and does a deep pass on Stop; (2) manual `/impeccable <command> <target>` (shape, critique, audit, bolder, quieter, distill, polish, harden, animate, colorize, typeset, layout, delight, overdrive, clarify, adapt, optimize, onboard, live, generate, init, document, extract).

**Not yet run:** `/impeccable init` (reads codebase → writes PRODUCT.md/DESIGN.md). Ellis to run when ready; deliberately left so no UI/app changes were made during install.

Note: Impeccable's generic design advice is secondary to TSP's own sources of truth — [[reference_app_light_look]], DESIGN_TOKENS.md, VOICE.md, COMPONENT_LIBRARY_CATALOG.md and the Laws. Those win on conflict.
