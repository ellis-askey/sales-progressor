---
name: feedback_dev_preview_before_approval
description: "When a decision is about how something LOOKS/BEHAVES visually, build it on a local /dev page for Ellis to see and curate — do NOT ask him to approve from a text description."
metadata: 
  node_type: memory
  type: feedback
  originSessionId: 81c24ce7-328b-451c-a6ab-4586ab95fbdc
---

When Claude needs Ellis to approve a visual or interaction choice (surface, hover, a new primitive behaviour, option A vs B), **build it on a local `/dev` page and point him there** — he decides by looking, not by reading a text description. "I need to see on /dev - i need to know what im approving not in text" (2026-10-24).

**Why:** he can't evaluate look/feel from prose; a described option isn't an approvable one.

**How to apply:** when a fork is visual/interaction, don't pose it as a text A/B question. Build the candidate(s) into the relevant `/dev` page (e.g. `/dev/menus` for the menus arc — gated 404 on production, local+staging only), commit locally (no push), and tell him exactly where to look and what to toggle (light/dark). Keep the text to a one-line pointer + what to judge. Only ask in plain text when the decision is genuinely non-visual (scope, data, risk). Pairs with [[feedback_no_choice_popups]] and the picker-demo precedent in [[project_menus_consolidation]].
