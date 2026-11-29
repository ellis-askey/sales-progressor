# Connected Intelligence — TSP MCP project

**One platform. Any way of working.** Make an agency's existing AI assistant able to do its job inside TSP's infrastructure, through a secure, provider-independent MCP gateway. People provide judgement; AI assists with workload; TSP remains the authoritative record.

This directory is the persistent home for the project. It preserves the original decisions and reasoning so they are not lost as development proceeds across sessions.

---

## Status

| Field | Value |
|---|---|
| **Current phase** | Phase 02 — Architecture Decisions (investigation + planning). **Not** authorised to implement. |
| **Phase 01** | ✅ Complete (read-only architecture audit). Evidence in [`02-phase-01-audit.md`](02-phase-01-audit.md). |
| **Phase 00** | ✅ Confirmed — Boardwalk live on platform; MCP work does not divert its onboarding/stability. |
| **Baseline commit** | `6d77db0d27404a67d299fb8e9da183336365dee8` (branch `staging`, 2026-11-27) |
| **Working tree** | Known-dirty with pre-existing, unrelated changes. No MCP change has touched code/infra. |
| **Live data / prod access** | Not authorised for MCP testing. |
| **Release flag** | None yet — proposed, not implemented. |
| **Last session handover** | [`HANDOVER.md`](HANDOVER.md) |

### Approval boundary (current)

Authorised: **Phase 02 investigation + architecture planning, and maintaining this documentation only.**
NOT authorised: implementing the architecture, activating RLS, changing application code, installing dependencies, modifying infrastructure, running migrations, committing, pushing, or deploying. Stop at the Phase 02 gate and present for review before Phase 03.

---

## Contents

| File | What it is |
|---|---|
| [`00-playbook.md`](00-playbook.md) | The original project playbook (25 Nov 2026) — product vision, decisions, reasoning. Preserved verbatim-faithful. |
| [`01-roadmap.md`](01-roadmap.md) | The Master Roadmap — phased implementation checklist (Phases 00–11). The living execution checklist. |
| [`02-phase-01-audit.md`](02-phase-01-audit.md) | The complete Phase 01 read-only architecture audit (findings, evidence, risks). |
| `03-adr-register.md` | Architecture Decision Register — every significant decision, its reasoning, status. _(Phase 02)_ |
| `04-*` … | Phase 02 architecture deliverables (added as produced). |
| [`HANDOVER.md`](HANDOVER.md) | Latest session handover (append-only log of sessions). |

## Rules for every session (from the roadmap)

- The playbook is the decision record; the roadmap is the execution checklist. If they conflict, **report it — do not silently change a settled decision.**
- Do not divert Boardwalk onboarding/stability. Boardwalk is the first MCP pilot.
- No code/config/dependency/migration/infra/commit/push/deploy without explicit approval for that specific work.
- One bounded package at a time; approval for one is not approval for the next.
- Keep status honest: `[x]` only when verified with evidence. Use `BLOCKED`/`DEFERRED` with reasons.
- Preserve existing non-MCP workflows, templates, portals, UI, comms. Reuse canonical services; no parallel app, no raw CRUD/SQL gateway.
- Never use real client data in fixtures/prompts/logs/screenshots before the release gates.
- TSP determines scope from verified identity, never from AI instructions.

## Decision register — locked direction (not yet implementation)

Carried from the playbook + founder's Phase 02 approval. These are **agreed direction**; precise implementation is still under design.

- TSP is the authoritative record; preserve web, desktop, portals.
- Claude first; provider-independent remote gateway.
- Canonical services, **no** unrestricted CRUD/SQL.
- Thin gateway with **no direct database connections**; reuse existing TSP business logic; **one** canonical implementation of each action.
- Server-derived identity, agency membership and permissions — never client-supplied ids, shared admin credentials, token passthrough or fabricated sessions.
- **Founder / superadmin / platform / privileged admin scope must be unreachable through MCP.**
- Defence in depth for agency isolation (not app-layer alone) — but RLS activation is **not** approved yet.
- Prefer TSP Graph for property MCP sends; direct Outlook/manual remain supported; SendGrid retained.
- Per-recipient contextual short notifications; **no** regression to the existing non-MCP notification matrix.
- Cost discipline; model current / 10× / 100×; no hosting/capacity/vendor decision yet.
- Boardwalk integration first → Boardwalk pilot first → refine → independent progressors → consumers last.
- No implementation without explicit approval.
