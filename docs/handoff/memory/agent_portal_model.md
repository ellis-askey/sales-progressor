---
name: Agent Portal Model
description: Business model and UX spec for the agent-facing portal — tiers, auth, to-do integration
type: project
originSessionId: badd9f4a-163b-484f-9804-e76021d6ae8a
---
> **CORRECTION (2026-11-01): current product facts live in `docs/PRODUCT_TRUTH.md` (repo).** This memory is early-blueprint context and is partly superseded:
> - **Self-service is now FREE (£0)**, not "£59/month" — the £59 self fee was retired 2026-08-31. The outsourced bands (£250/£300/£350 by sale price) below are still correct. See PRODUCT_TRUTH §2.
> - **The single-tenant data-model notes below are outdated** — the platform is now multi-tenant and also hosts **external sales-progression businesses** (TSP is "progression business #1"). See PRODUCT_TRUTH §1, §3.
> The original text is retained below as historical business-model context.

**We are NOT an estate agency. We are an outsourced sales progression company (The Sales Progressor). Agents are our clients — estate agents/negotiators from various firms who pay to use the platform.**

**Two service tiers per file:**
- Self-service (£59/month inc VAT): Agent runs their own progression using the portal
- Outsourced to us. Pricing by sale price:
  - Up to £349,999 → £250
  - £350,000–£499,999 → £300
  - £500,000+ → £350
- Agent can toggle a file to outsourced mid-sale. We then take over.

**Progressor-agent relationship:**
- Each of our progressors is assigned 1-5 agents
- A progressor handles ~100-120 sales at a time
- When a file is outsourced, it's assigned to that agent's dedicated progressor

**Agent signup — two flows:**
- Self-registration: agent finds us via marketing, signs up at /register
- Admin-created: we approach an agent, create their account, email them details

**Portal features (what agents see):**
- Dashboard: all their files, status, progress
- Completions view: upcoming completions for planning
- Submit requests to progressor's to-do list — both free-text and file-specific (for when a client calls the branch instead of us)
- Analytics: their pipeline only
- Comms/solicitor updates on their files
- NOT: other agents' files, our internal costs, business-level data

**Data model implications:**
- "Agency" in the current schema = The Sales Progressor (us, single tenant)
- Agents are Users with role `negotiator`, plus a `firmName` field (their estate agency employer e.g. "Hartwell & Partners")
- PropertyTransaction gets `serviceType` (self_managed | outsourced) and `agentUserId` (the negotiator who submitted it)
- Agent requests create a ManualTask flagged as `agentRequest: true`
- The old token-based AgentPortal model should be removed
