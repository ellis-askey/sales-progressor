---
name: rea-tool-and-attio-scrap
description: "REA (Reverse Engineer Anything) installed + fully configured 2026-10-19; Attio hub-reskin experiment built then SCRAPPED by Ellis 2026-10-20 — don't re-propose"
metadata: 
  node_type: memory
  type: project
  originSessionId: 277f20c7-7658-4a2c-b5b9-acfca0ea392d
---

**REA is installed and fully operational** (2026-10-19): MCP server `rea-agents@6.7.0` registered in `~/.claude.json` (Claude Code only), skill in `~/.claude/skills/reverse-engineer-anything`. Native-binary analysis works: Ghidra 12.1.4 at `C:\Users\ellis\Tools\ghidra_12.1.4_PUBLIC` (`GHIDRA_INSTALL_DIR` set), Temurin JDK 21 installed (`JAVA_HOME` set). Backup of pre-REA config: `~/.claude.json.rea.backup`.

**Attio cockpit experiment — SCRAPPED** (2026-10-20, "total waste of time"): used REA to extract Attio's design tokens from attio.com shipped CSS (navy-tinted shadows #00163e, cool neutral ramps, 4-step stroke hierarchy, blue #266df0, weight-500 type), built a `[data-theme="attio-cockpit"]` block + `/agent/dev/attio-hub` preview of the TSP hub. Ellis scrapped it after seeing it; all changes reverted (nothing was committed). Extracted Attio token data still in session scratchpad only.

**Why:** Ellis wanted polished-UI reuse without bespoke work, but the first full-mood preview didn't land. Two real technical learnings survive: (1) agent-app primary buttons read `--agent-btn-*` tokens injected per-user by `appColourCss` ([lib/agent/brand-theme.ts](lib/agent/brand-theme.ts)) — a themes.css block alone can't restyle them; (2) the warm WebGL aurora backdrop lives on `<html>`/layout level outside any page theme scope, and glass cards sample it, so page-scoped cool themes need an opaque painted canvas.

**How to apply:** Don't re-propose the Attio reskin or donor-app reskins unprompted. If Ellis revisits "borrow a polished look", start from his verdict on WHY this one failed (never captured). REA remains available for behaviour/feature reverse-engineering — that part he wanted. Also that day: dev-server slowness fixed by killing a 5.6GB node process + wiping a 3.1GB mixed `.next`; suggested Defender exclusion for the project folder (needs his admin run; unknown if done). Dev script is plain `next dev` — port 3001 needs `npx next dev -p 3001`.
