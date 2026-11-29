# Connected Intelligence — The MCP project playbook

**One platform. Any way of working.**
Private working playbook · Version 1.0 · 25 November 2026.

> **Preservation note:** this is a faithful in-repo transcription of the founder's original 15-page playbook PDF, preserved per the Phase 02 documentation approval. It is the **decision record**. The roadmap ([`01-roadmap.md`](01-roadmap.md)) is the execution checklist. If they ever conflict, the discrepancy is reported — a settled decision is never silently changed. "Settled" = agreed product direction; "proposed" = implementation still to validate; "open" = the audit/provider checks must answer it.

---

## 00 — Orientation: the idea, in one minute

This is an **evolution of TSP, not another pivot.** Keep the visual product; make it accessible to the AI assistants people already use.

**The goal:** make an agency's existing AI assistant capable of doing its job within the infrastructure we have built. People provide judgement. AI assists with workload. TSP provides the record, rules and shared experience.

**What we know vs what we don't:** TSP already has core sales workflows, Outlook ingestion and Microsoft Graph outbound sending; Boardwalk has approved using Graph. The repository was not inspected in the originating discussion — exact service boundaries, provider support, prices and legal terms must be checked before release. This document is not permission to build or deploy.

---

## 01 — Architecture: build once, use everywhere

MCP (Model Context Protocol) lets a compatible AI assistant discover and call defined tools. It is **another way of accessing TSP, not a second system of record or an AI model.**

Layered model:

- **Interfaces:** TSP web / desktop · Claude first · ChatGPT and other compatible assistants later.
- **Entry points:** existing application API | provider-independent remote MCP gateway.
- **Security boundary:** identity · role and agency scope · validation · approval · rate limits.
- **Canonical business services:** sales · milestones · chains · notes · tasks · emails · documents · invitations · reporting.
- **Authoritative records:** TSP data, transaction activity, audit records and events.

Buyer/seller portals, dashboards and chain views reflect the resulting records according to each participant's permissions. **A tool must call the same service as the existing UI button, not duplicate its business rules.**

**The non-negotiable:** no generic SQL tool, unrestricted database access or direct AI authority. The gateway accepts narrow, typed business requests and TSP decides what is allowed. A remote HTTPS MCP endpoint with individual OAuth is the proposed approach; exact deployment and authentication design remain open.

---

## 02 — Workflows: what a working day looks like

Directors can ask high-level questions; progressors can use Claude as their day-to-day workspace. Neither needs to abandon TSP.

1. **09:00 — "What is most urgent?"** Prioritised pipeline, overdue actions, stalled sales, likely exchanges, chain dependencies, with the reasons behind each recommendation.
2. **09:15 — "Review my correspondence."** Find matching emails/documents, suggest milestones, identify uncertainty, prepare chasers. Use TSP's ingested activity first; Outlook can help find missing correspondence.
3. **10:00 — "Searches are actually underway."** The progressor knows more than the recorded data. Record the telephone note, confirm the correct milestone, update associated tasks, show the result.
4. **11:00 — "Why can't this chain exchange?"** Read shared, authorised chain information. Identify the blocker; propose a chaser or an invitation to the agent not yet connected.
5. **12:00 — "Prepare my client updates."** Draft individual updates using relevant transaction context, review recipient and final text, send through the correct mailbox, record the activity.
6. **Later — "We are exchanging tomorrow."** Record an anticipated exchange date. **Do not mark actual exchange complete until the authorised person confirms it has happened.**

**Proposed tool families.** Read: pipeline summary/priorities, sale search and detail, chain status, activity and correspondence, tasks, exchange forecasts, management reports, relevant document retrieval. Write: add notes, create/complete tasks, update milestones, prepare/send emails, invite agents, create sales from memo of sale; document workflows and controlled bulk changes later.

**Grounded, not infallible.** Return links to the property, evidence and freshness where useful. Ask for clarification if the sale or intent is ambiguous. Recorded data can be incomplete or wrong; AI can misread it. **Never claim an action succeeded until TSP returns a confirmed result.**

---

## 03 — Communication: one email history, three routes

Boardwalk has approved the existing Microsoft Graph sending integration. The agent can stay in Claude regardless of which route sends.

| Route | What happens | Decision |
|---|---|---|
| **Claude → TSP → Graph** | TSP resolves property, authorised mailbox, recipient, signature and sending policy; records intent and result. | Preferred for property-related MCP sends. |
| **Claude → Outlook** | Claude's separate Microsoft connector sends from the authorised mailbox; TSP ingests/reconciles. | Supported parallel route, not a second TSP workflow. |
| **Outlook or TSP manually** | Existing Outlook ingestion, Graph sending or SendGrid continues. | Preserve existing behaviour. |

**Why TSP should orchestrate its own sends:** the advantage is not keeping the user in Claude (either route does that) — it is knowing the transaction before sending, consistently applying the chase/reminder rules, validating mailbox and recipients, and recording a durable action that can be reconciled after a failure.

Key considerations: actual mailbox (Graph when connected, retains Sent Items; SendGrid for alternatives); branding and signatures (independent progressor may work across agencies — resolve the correct permitted sender/signature/branding from the transaction, don't let AI guess; API sending may not add Outlook's UI signature automatically); one history (stable message identifiers + send intents, reconcile ingested sent mail, prevent duplicate imports/retries, reuse current ingestion); failure handling (a send and a DB update are not one atomic transaction — persist intent, reconcile ambiguous outcomes, retry safely, distinguish sent/failed/unknown, never blindly resend).

**Open:** verify Graph permissions, shared/delegated mailbox behaviour, Sent Items, signature source, current ingestion identifiers and routing. Deliverability expected broadly comparable using the same authorised mailbox and equivalent content, not guaranteed.

---

## 04 — Notifications: never send the same update twice

**The most important refinement:** do not regress the existing configurable milestone emails for anyone who isn't using MCP.

**The agreed experience:** Claude's bespoke progress updates can carry the detail. When the same recipient has already been informed via a confirmed MCP communication, the corresponding milestone email can become a short transactional notification (title, header, portal link).

| Scenario | Expected behaviour |
|---|---|
| Normal TSP milestone confirmation | Existing full template, per agency/user settings. No change. |
| MCP confirmation without a bespoke email | Existing full template. MCP alone does not mean a shortened email. |
| MCP confirmation + successful bespoke update | Short notification for that recipient, if permitted by configuration. |
| Buyer informed; seller not informed | Short buyer notification; normal seller email if enabled. |
| Bespoke send failed or is uncertain | Do not mark as informed. Reconcile before deciding whether to send the full fallback. |
| Repeat confirmation / retry | No duplicated milestone transition or client notification. |

**What Claude needs to know:** preview a milestone action's effects (notifications by recipient, configured templates, tasks/reminders, portal updates). Let the user choose the usual template, an approved bespoke message, or an already-communicated path where permitted. Track the specific milestone and recipient; don't guess from vaguely similar text. A separately sent Outlook email is **not** automatically proof the milestone was communicated.

Acceptance: test existing templates unchanged, buyer/seller split, no-notification preferences, duplicate requests, concurrent updates, out-of-order send/confirm, failed sends, recovery and accurate logs.

---

## 05 — Visual experience: watch TSP update, don't move the mouse

Talking to Claude and seeing TSP change alongside it is the desired experience. It is not necessary for the AI to click around the desktop application.

| User is looking at… | TSP response |
|---|---|
| That property file | Milestone, activity and other affected data refresh. |
| The hub | Refresh affected counters; show an optional toast with a link to the property. |
| A chain or another view | Refresh relevant authorised data. Never force navigation. |
| Not logged in | Everything is persisted and visible on return. |

Use efficient permission-controlled events or subscriptions, not constant polling. **Live updates are a later enhancement if needed, not a prerequisite to read-only MCP.** Test access controls and costs before committing to Supabase Realtime or another mechanism. Canonical business actions (previews, clear consequences, recoverability, audit records, notification controls) can eventually improve ordinary TSP workflows too — no UI regression, no unnecessary glows, user control over AI activity toasts.

---

## 06 — Security: agency separation must be A*

**The most important engineering requirement. An AI mistake must never be sufficient to access another agency's confidential information.** TSP decides the scope — never the AI.

Controls to enforce in the server:

- **Identity and access:** individual OAuth, short-lived revocable tokens; derive agency membership and property scope from authenticated identity. Never trust an agency ID supplied by Claude.
- **Defence in depth:** authorise every read/write; database-level tenant isolation where practical. Inspect Prisma/Supabase privileged connections, RLS bypass and service-role use.
- **Real-world overlaps:** shared chain information is not shared private notes. An independent progressor may manage several agencies; each sees only its permitted records. Test positive and negative access.
- **Every data path:** scope search, caches, queued jobs, documents, activity, aggregates, tools, events and errors. No cross-tenant leakage through counts, previews or logs.

**Security acceptance:** automated adversarial tests for guessed IDs, wrong organisations, role changes, revoked tokens, shared chains and multi-agency progressors. Treat email/document text as untrusted instructions. Independent security assessment before production. No absolute "never breached" promise.

---

## 07 — Control and audit: trust the user, verify the action

Agency directors configure AI access, individual staff permissions still apply, and TSP independently enforces the stricter of the two.

| Capability | Default proposal |
|---|---|
| Read pipeline, files, authorised correspondence | Allowed within role and agency scope. |
| Notes and tasks | Allowed when enabled and authorised. |
| Milestones | Validate actual vs planned state, preview side effects; confirmation for significant transitions. |
| Send emails, invite agents, bulk operations | Explicit approval of the exact action and recipient(s). |
| Exchange, completion and sensitive changes | Explicit, independently verifiable confirmation. |
| Delete sales / identity or financial documents | Deletion unavailable initially; sensitive documents blocked by default. |

An AI saying "the user approved this" is **not trusted proof.** For higher-risk actions, bind approval to the exact payload, property, recipients, actor and expiry; prevent replay. If the provider cannot supply verifiable approval, a secure authenticated TSP confirmation link is the fallback. Desktop-first does not guarantee business-account identity.

**Audit record should contain:** actor, verified integration, action, previous/new values, source, approval (if required), timestamp, request ID, organisation, authorisation decision and execution result. Audit reads, requested records, attempted and denied actions, before/after values, outbound recipients and results, approvals, and suspicious access. Keep ordinary property activity readable; provide a separate integration audit log and revocation controls. Avoid unnecessary copies of personal data; set retention limits. TSP can audit only requests reaching TSP, not Claude's entire chat or other connector actions.

---

## 08 — Data minimisation: full functionality, proportionate access

Both directors and hands-on progressors should use MCP. Names and contact details are not universally forbidden; access is contextual, authorised and necessary.

| Task | Data needed |
|---|---|
| Director's briefing | References, statuses, risks, relevant revenue and aggregates; avoid unnecessary identities. |
| Review individual property | Address, relevant milestone state, permitted contacts, recent activity and chain context. |
| Personalised update | Preferred name, transaction facts and relevant communication preferences. |
| Solicitor chase | Name, outstanding issues and pertinent correspondence. |
| Send through TSP | Approved body and recipient reference; TSP resolves actual mailbox and address. |
| Missing / incoming correspondence | Relevant message content and sender information, where authorised. |
| Identity / financial evidence | Status rather than original identity documents, bank details or proof of funds by default. |

Example (buyer email): retrieve only relevant context (e.g. `recipient reference PURCHASER_01`); Claude drafts "Hi Sophie…"; progressor reviews; TSP resolves the real recipient address + authorised sender/signature, records the result, reconciles the notification.

**The boundary:** if Claude independently reads Outlook, TSP cannot prevent data exposure via that connection. Agencies must govern both AI and mailbox permissions. Property addresses and references can still be personal data; minimisation is not anonymisation.

---

## 09 — Privacy and release: earn trust before asking for it

The agency already trusts TSP with its transaction data. Trust in an external AI provider is a separate issue. Launch only after safeguards are verified.

- **Business accounts first:** Claude initially; approved business workspace, desktop-first pilot. Business/commercial plans were discussed as excluding customer data from model training by default — verify current plan terms and workspace verification before launch.
- **No training ≠ no retention:** business providers process data and may retain conversations. Do not promise zero retention. Desktop clients can still use cloud-hosted remote connectors. Assess provider settings and actual data flows.

**Pre-release checklist (legal + operational):** DPIA and lawful basis (consent is not automatically required for every buyer/seller); contracts and roles (controller/processor, TSP + agency DPAs, provider DPA, subprocessors); transparency (privacy notices, AI usage guidance); transfers and retention; technical and staff controls (security review, acceptable-use policy, permissions, training, approvals, revocation, test evidence, incident procedure).

Illustrative: if Boardwalk independently buys Claude it may contract separately with TSP and Anthropic; if TSP provides AI services directly, subprocessor responsibilities differ. Confirm with a UK data-protection specialist; no live data before review. References to recheck: ICO AI and data-protection guidance; OpenAI DPA; Anthropic Legal Centre. Provider capabilities and terms can change.

---

## 10 — Cost discipline: MCP is not another AI subscription

MCP is an open protocol with no inherent per-tool-call licence fee. The agency uses its own AI plan; the incremental MCP gateway hosting can be small.

Illustrative only (from the originating discussion, **not independently reverified, not a benchmark**): Cloudflare Workers Paid at $5/month including 10m requests + 30m CPU-ms; overages $0.30/m requests and $0.02/m CPU-ms. A free tier of 100,000 requests/day was discussed. No hosting vendor or deployment architecture has been selected. The illustrative "$12.40" figure assumed **10,000 active staff** (22m requests/month), not 1,000 — it must be recalculated for real pilot usage.

**Keep it efficient:** return small summaries first, fetch details only when necessary, bound pagination and bulk operations, avoid unbounded polling, prefer events where justified, rate-limit by actor/agency. One conversation can produce many HTTP requests; auth, session state and streaming may alter costs.

**Approval gate:** estimate incremental gateway cost separately from existing TSP subscriptions and compute; quantify downstream database, email, data-transfer and support impacts without double-counting; model current usage, 10× and 100×; validate with actual load tests; do not implement a cost-increasing change without explicit approval.

---

## 11 — Rollout: Boardwalk first, then scale

The corrected order matters: Boardwalk's existing integration comes first; Boardwalk is the first MCP pilot, not a simultaneous multi-agency experiment.

1. **Complete Boardwalk integration — immediate priority.** Onboarding, migration, operational requirements, progressor connection, platform stability. Do not divert current work into MCP.
2. **MCP architecture audit — read-only.** Review current services, data model, authentication, isolation, mail/notification side effects, infrastructure costs. Agree the technical plan before changes.
3. **Secure foundation + synthetic data.** Implement only after approval. OAuth, scopes, tool schemas, rate limits, audit, safe read/write services. Fictitious transactions to test.
4. **Boardwalk MCP pilot.** Read-only first, then notes/tasks, milestone preview + controlled writes, then approved sends/invitations. Directors, negotiators, in-house progressors. Complete the privacy/security release gate.
5. **Refine with Boardwalk.** Measure actual use, accuracy, costs, failures, staff feedback; harden; only then expand.
6. **Independent progressor businesses.** Test multi-agency permissions, agency branding, mailbox routing. Annalise a possible participant, subject to agreement. Then wider agency rollout.
7. **Buyer/seller personal AI — later.** Separate permission model, consumer account privacy, verified portal identity. Explore Muse or others where they support compatible integrations; do not assume support.

**Customer setup:** agency administrator enables the connector in an approved business workspace; each staff member authenticates with their TSP account; access configured centrally. Initial commercial suggestion: include MCP in existing software pricing; revisit against actual value/costs.

---

## 12 — Engineering handoff: first task is an audit

Do not implement anything yet. Read-only investigation: map existing services; map security and identities; map communications; propose the smallest gateway. Example tool names (not final contracts): `get_pipeline_summary`, `get_priority_sales`, `search_sales`, `get_sale_details`, `get_chain_status`, `get_sale_activity`, `get_overdue_tasks`, `get_exchange_forecast`, `add_sale_note`, `create_task`, `update_milestone`, `prepare_email`, `send_email`, `invite_chain_agent`. Prefer business-level operations over raw database CRUD.

**Gates before expanding:** read-only (results match TSP, include evidence/freshness, no unauthorised retrieval); writes (exactly one canonical state transition, correct role, clear result + side effects); messaging (mailbox/signature/recipient/notifications correct; no duplicate send/import after retries or ambiguous failures); security (cross-agency, stale/revoked tokens, prompt injection, replay, shared-chain edges); reliability (retry, concurrent edits, stale data, failed/partial actions, audit reconciliation).

**Required audit output:** a service-to-tool map, gaps and risks, proposed architecture, approval/security model, notification state machine, test plan, hosting options and costs at current/10×/100×, plus a phased implementation proposal. No edits, commits, dependency/config changes, migrations or deployments without explicit approval.

---

## 13 — Strategy: the demo is the product

The commercial goal: walk into an agency, connect an approved AI workspace, let them ask real pipeline questions and show the results in TSP. "Don't take my word for it. Ask it yourself."

**Why the visual product still matters:** a progressor may spend most of the day in Claude, a director may prefer dashboards, buyers/sellers use portals. Visual views are better for scanning timelines, comparing sales, seeing charts, verifying actions, sharing consistent information. AI and UI are complementary entrances to the same record.

**The honest competitive risk.** Easier to replace: generic drafting, forms, tasks, navigation; a standalone chatbot/MCP connector; basic dashboards. Harder to displace if TSP executes well: property-specific workflows, reliable transaction history and permissions; shared chains, agency/progressor relationships, client portals, network adoption; trust, integrations, reliable events, verified operational data. **MCP itself is not the moat** — defensibility comes from being the reliable, widely-connected transaction infrastructure, and making it easy to work with, not locking data away.

**Longer-term:** the Boardwalk partnership can extend the same pattern to forms, tasks and wider agency operations — develop a capability once, expose it visually and via canonical AI tools. Provider-independent by design, Claude first.

**TSP becomes the platform people work through, even when they aren't working in it.**
