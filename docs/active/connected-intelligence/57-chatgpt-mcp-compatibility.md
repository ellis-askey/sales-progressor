# Future workstream — ChatGPT compatibility for the TSP MCP server (NOT STARTED)

Recorded 2026-12-23. **Do not begin until explicitly authorised.** This is a forward record so the
intention is captured; no implementation, design decision or acceptance is claimed here.

## Architectural intention (binding on the eventual work)
**One shared MCP implementation serving multiple AI clients (Claude today, ChatGPT next), NOT separate
Claude-specific and ChatGPT-specific business logic.** The canonical services, tool contracts, security
(ADR-020 default-deny enablement, tenant scoping, approval binding), billing safeguards and audit are
client-agnostic and must stay single-sourced. Any client-specific concern is confined to the transport /
auth / tool-advertisement edge, never the business layer.

## Current server (the thing ChatGPT would connect to)
- MCP endpoint `app/api/mcp/route.ts` + OAuth at `app/api/mcp/oauth/*`; enablement gate
  `isMcpEnabledForUser` (global + tenant + user, default-deny); delivery interception on non-production.
- Tools are canonical-service-backed (milestone confirm/preview, exchange/completion reversal, billing
  disclosure) with approval minting + single-use connection-bound approvals.

## Known compatibility areas to assess (when the work is authorised)
1. **OAuth / client registration** — whether ChatGPT's connector uses the same dynamic client
   registration + authorize/token flow the Claude connector uses, and any redirect/PKCE differences.
2. **Tool-schema dialect** — confirm the advertised tool JSON-Schema (zod-derived) is consumed identically;
   watch for client-specific schema constraints (required/optional, enum, annotations).
3. **Transport** — streamable HTTP vs SSE expectations; session/connection-bound approval semantics.
4. **Capability/annotation differences** — read-only vs destructive hints, confirmation UX, result shapes.
5. **Enablement** — reuse the same `isMcpEnabledForUser` gate; no second permission system.

## Guardrails for the eventual workstream
- No fork of business logic. No second tenant-isolation or approval path. No relaxation of the default-deny
  enablement or the non-production delivery interception. Any divergence that a shared implementation
  genuinely cannot absorb must be surfaced and decided before coding (Law 6/11), not reconciled silently.

Status: **recorded, not scheduled, not started.**
