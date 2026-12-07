---
name: Agent Security Reference
description: Checklist and rules for agency/agent data isolation on /agent/ routes — use before shipping any agent-facing feature
type: reference
---

Full document lives at `AGENT_SECURITY.md` in the project root.

Key rules:
- Every query on agency-owned data must include `agencyId: session.user.agencyId` in the where clause
- Per-agent data (drafts, own to-dos) must also filter by `agentUserId: session.user.id`
- Mutations must verify ownership before modifying (not just by ID)
- Director visibility widens agent filter but never widens agency filter
- If unsure whether a model needs agencyId scoping — ask before implementing
