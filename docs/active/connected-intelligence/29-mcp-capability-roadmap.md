# 29 — Revised MCP capability matrix + consolidated Phase 0–6 roadmap

**Status:** INVESTIGATION + RECONCILIATION + DOCUMENTATION ONLY. Nothing here is implemented or approved to
build. This revises [doc 28](28-mcp-capability-audit.md) after founder review: it **supersedes doc 28 Parts C–H**
(coverage matrix, gaps, workstreams). Doc 28 Parts A–B (the 31-tool inventory + the 7-domain raw capability
inventory) remain the backing detail. Created 2026-11-30. Stop at the roadmap review gate ([25 §16](25-forward-roadmap.md)).

**What changed vs doc 28 (the corrections this revision carries):**
1. Doc 28 repeatedly said "MCP cannot advance a chase." **That is wrong.** Chase advancement is shipped and
   natively accepted. See Part 1.
2. Doc 28 flagged "MCP-created tasks may not be listable." **Wrong** — `get_sale_tasks` returns `ManualTask` rows.
3. Doc 28 said documents have "no user-facing delete." **Wrong** — portal *clients* can delete/unshare their own
   uploads; the real gap is agent/internal staff, not all users.
4. Doc 28 classified checkpoint-confirm (and other writes) as "approval-free because reversible." **Reassessed** —
   reversibility alone does not make a write safe; checkpoint-confirm unlocks the exchange gate. See Part 5.
5. Doc 28's "every action is audited" sat next to the §14 discrepancy unreconciled. **Reconciled.** See Part 1.
6. Workstreams WS-A…G are re-mapped into the founder's Phase 0–6 structure. See Part 8.

---

## Part 1 — Reconciliation: what is already SHIPPED vs genuinely MISSING

### 1.1 The live surface is real, canonical, and dark-by-default
The authenticated connection (`app/api/mcp/route.ts` → `lib/mcp/http/in-app.ts`) serves **31 canonical tools** on
the restricted `tsp_mcp` role — **no synthetic/demo data on this path** (the synthetic reader + `comms-tools.ts`
are prod-guarded and never wired live). Gated by: global DB kill-switch (`SystemSetting.mcpEnabled`, default
**false**), per-user AND per-agency default-deny enablement, grant-active check, and delivery mode
(`mcpDeliveryMode`, default **intercept**). So today the capability is **present but dark** pending explicit
enablement; "live" email delivery requires a DB flag on production.

### 1.2 SHIPPED — do NOT recommend rebuilding
**Reads (13):** `list_sales`, `get_pipeline_overview`, `get_sale_details`, `get_sale_milestones`,
`get_sale_activity`, `get_sale_tasks` *(returns ChaseTask + ReminderLog **and `ManualTask`** —
`canonical-detail.ts:238`)*, `get_sale_contacts`, `get_chain_status`, `get_chain_checkins`,
`get_chain_assessment`, `search_inbound_correspondence`, `get_correspondence`, `check_approval_status`.

**Writes (18):**
- Notes + manual tasks: `add_sale_note`, `create_task`, `complete_task`, `amend_task` (title/notes),
  `reschedule_task`, `snooze_task` (due-date push).
- Milestone: `preview_milestone_confirmation`, `confirm_milestone` — approval-gated, evidence-aware (D3/D4).
- **Email incl. genuine chase advancement:** `prepare_email`, `preview_email`, `send_email`. **When a
  `chaseTaskId` is bound, sending ADVANCES the chase** — `applyChaseToTask` runs inside the claim transaction
  (`comms-tools-canonical.ts:329`): `chaseCount`++, reminder `nextDueDate` reschedules, canonical correspondence
  is recorded, and a durable `send_chase` audit row is written. This is shipped and was natively accepted
  ([25 §12.5–12.7](25-forward-roadmap.md), commit f3790421). `milestoneCode` links coverage WITHOUT advancing a
  chase. Approval-gated; delivery intercepted on staging.
- Chain (approval-free, private, reversible, no external comms): `log_chain_update`, `set_chain_progress`,
  `confirm_chain_ready`, `save_chain_intel`, `set_chain_solicitor`, `mark_chain_complete`, `mark_chain_chased`.

### 1.3 GENUINELY MISSING chase-lifecycle operations (the real gap, corrected)
Chase advancement *by sending an email* is shipped. The missing operations are the ones that **do not send an
email** — all already implemented as canonical server actions, none exposed to MCP:
- **Record a manual chase done** without sending ("I phoned them") — `advanceChaseTaskAction` /
  `recordManualChaseAction` → `applyChaseToTask` (`reminders.ts:1519`).
- **Snooze** a chase (`snoozeReminderLog`), **wake / un-snooze** (`wakeUpReminderLog`).
- **Escalate** a chase (manual) + read escalation state.
- **Pause / resume / hold** chasing (file / side / contact) — `automation.ts`.
- **Reschedule** a chase per-lane (`rescheduleChaseThreadAction`), **edit next-send copy / skip / reset**
  (`chase-timeline.ts`), **chase-now-from-log** (`chaseNowFromLogAction`).
- **Batch** variants that exist in UI (snooze-all, mark-all-chased, advance-many).

### 1.4 Audit reconciliation (the §14 discrepancy, resolved)
There are **two** audit mechanisms, and doc 28 conflated them:
- **Ephemeral** `recordAudit` (`lib/mcp/audit.ts`) — in-memory + stderr, every tool call, the ADR-011 "shape the
  production log persists" foundation. **Not a durable DB trail.** This is the sense in which "every action is
  audited."
- **Durable** `recordPersistentAudit` → `McpIntegrationAudit` (restricted DB). Written by the **chain writes** and
  the **email send** path (verified: attempted+completed rows resolve). **`confirm_milestone` does NOT write one**
  — it records durably via `McpApproval` + `McpConfirmationEffect` + `CorrespondenceAction`, and stamps a
  synthetic `auditCorrelationId` (`confirm:<sale>:<code>`) that therefore resolves to **no** `McpIntegrationAudit`
  row.
- **Reconciled statement:** no action is unlogged, but the **durable integration-audit is not uniform** — the
  milestone-confirm path omits it. This is a Phase-0 trustworthiness fix (make `confirm_milestone` call
  `recordPersistentAudit` with the correlationId it already stamps), not a lost-action defect.

---

## Part 2 — Resolved inventory questions (doc 28 Part H closed)

- **Referral lifecycle — TWO orthogonal systems (do not conflate):**
  - **System 1 `QuoteRequest`** (TSP provider network: surveyor / mortgage_broker / structural_engineer). Status
    `pending|booked|won|not_chosen|lost|expired` (no "referred"/"sent" — the sent fact is `emailSentAt`). Client
    (token) creates; `applySurveyBooking` moves pending/booked/not_chosen/lost; **superadmin** marks `won` + fee
    (`commandDb`, `AdminAction`-audited). Client-facing emails go to the **surveyor/broker firms** (client is
    reply-to), plus a broker-callback path. **TSP income.**
  - **System 2 agency `Referral` ledger + tx columns** — `saveReferralAction` (solicitor; **no email**, ledger
    only), `saveBrokerReferralAction` (broker). `getReferralStats`/`getBrokerReferralStats` read the
    **tx columns**, not the ledger. **Agency income.**
- **Document lifecycle (correction to doc 28):** list/read/download/upload exist across agent, portal, inbound-
  email, outbound-compose, MoS. **Per-document delete + share-toggle EXIST — but portal-client-only**
  (`portalDeleteDocument`, `portalToggleDocumentShare`, scoped to the client's own uploads, preview-blocked).
  **Agent/internal staff have neither** a per-document delete nor a share-toggle in the file view — that is the
  genuine product gap. Other deletes: MoS replace-on-save, GDPR erasure, agency offboard. No "archive" verb
  (visibility is `buyerRoundId`-scoped).
- **Pipeline-board:** **display-only.** Stage is derived from the milestone engine (`getPipelineStageMap`); there
  is no drag/drop handler and no write-back. "Move a file between stages" is **not a capability** — stage changes
  only as a consequence of milestone completion.
- **MCP wiring:** the live path is **100% canonical, 31 tools** (Part 1.1). Definitively resolved.
- **Feature-flag census (code defaults; true state lives in Vercel/DB, not verifiable here):** MCP **dark by
  default** (global flag false, per-user default-deny, delivery intercept). Dark-by-default from code:
  `OUTLOOK_SEND_ENABLED`, `EMAIL_AI_READ_ENABLED`, `CLIENT_CHASE_ENABLED`, `PROGRESSION_BILLING_COLLECT`,
  `BILLING_AUTO_ISSUE_ENABLED`, `PROGRESSION_BUSINESSES_ENABLED`, `MOVE_INVITES_ENABLED`,
  `SIGNUP_JOIN_REQUESTS_ENABLED`, WhatsApp (credentials unset). Live-by-default: `aiEnabled`,
  `emailStudioEnabled`, experimental shell (now unconditional), `OUTSOURCED_INTAKE_ENABLED`. Role-restricted:
  messaging pilot (Ellis-only; clients empty), `WHATSAPP_PROMISES_INTERNAL_ONLY`.

---

## Part 3 — Revised coverage matrix

Status per capability: **SHIPPED** (live-canonical) · **PARTIAL** (some ops) · **MISSING** (service exists, no
tool) · **PRODUCT-GAP** (no native support — not an MCP gap) · **EXCLUDED** (see Part 5 class).

| Capability | Read | Write | Status | Note |
|---|---|---|---|---|
| Pipeline / sales list / one-sale detail | ✅ | — | SHIPPED | |
| Milestone checklist | ✅ | — | SHIPPED | |
| Milestone confirm (+ evidence) | ✅ | ✅⚙ | SHIPPED | D3/D4 |
| Milestone reverse / undo / not-required / reconcile | ✖ | ✖ | MISSING | cascades + emails → ⚙ |
| Survey/valuation booking (confirm/change/release) | ✖ | ✖ | MISSING | ⚙ (releases held emails) |
| Expected-date (client speculation) | ◑ | ✖ | MISSING | visible in milestone read |
| Tasks/reminders/chase **history** read | ✅ | — | SHIPPED | incl. ManualTask |
| Chase **advance via email** (chaseTaskId) | — | ✅⚙ | **SHIPPED** | corrected |
| Chase **record/snooze/wake/escalate/pause** (no email) | ◑ | ✖ | MISSING | services exist |
| ManualTask create/complete/amend/reschedule/snooze | ✅ | ✅ | SHIPPED | |
| ManualTask **assign/delegate/delete** | ✖ | ✖ | MISSING | |
| Checkpoints (read/create/confirm/nudge/archive) | ✖ | ✖ | MISSING | confirm unlocks exchange gate → ⚙ |
| Notes history | ✅ | ◑ | PARTIAL | `add_sale_note` internal-only; no audience/edit/delete/react/thread |
| Client email (+ chase) | — | ✅⚙ | SHIPPED | |
| Enquiries (read / movement / raise / satisfy / chase) | ✖ | ✖ | MISSING | core progression surface |
| Documents (list/read) | ✖ | — | MISSING | |
| Documents (upload) | — | ✖ | MISSING | PII/storage — Phase 3 |
| Documents (agent delete/share) | — | — | PRODUCT-GAP | no native agent support |
| Inbound correspondence (search/open evidence) | ✅ | — | SHIPPED | D1/D2 |
| Inbound "needs filing" tray | ✖ | ✖ | MISSING | |
| Chain shared-structure read | ◑ | — | PARTIAL | `get_chain_status`; no chains/check-ins workspace list |
| Chain structure writes (create/add/move/stub) | — | ✖ | MISSING | ⚙ |
| Chain neighbour invite / share link | — | ✖ | MISSING | external email → ⚙ |
| Chain private intel (read + 7 writes) | ✅ | ✅ | SHIPPED | best-covered write surface |
| Exchange-day / ready-override / completion-reconcile | ◑ | ◑ | PARTIAL | exchange/completion reachable via `confirm_milestone` only |
| Contacts read | ◑ | — | PARTIAL | minimised |
| Contacts create/edit; solicitor/broker assignment | ✖ | ✖ | MISSING | ⚙ |
| Client portal invite / resend | ✖ | ✖ | MISSING | external email → ⚙ |
| Client portal **engagement** read (visits/messages/engaged-time/expected-date/chase-note) | ✖ | — | MISSING | richest client-signal surface |
| Portal messaging (team→client reply) | ✖ | ✖ | MISSING | client-facing → ⚙ |
| Portal display config | ✖ | ✖ | MISSING | director-only |
| Partners/referrals (read/write, income) | ✖ | ✖ | MISSING | income director/admin-only |
| Team mgmt / roles / see-all | ✖ | — | EXCLUDED | permission escalation 🔒 |
| Assignment / delegation (file owner / progressor) | ✖ | ✖ | MISSING | strong existing guard → ⚙ |
| Communication preferences (chase toggles/cadence) | ✖ | ✖ | MISSING | director/owner → ⚙/deferred |
| Per-file pause / hold | ✖ | ✖ | MISSING | affects client chasing → explicit-instruction |
| Notifications (bell feed / prefs / push) | ✖ | ✖ | MISSING | bell feed = natural read |
| File edits: status / relist / withdraw | ✖ | ✖ | DEFERRED | destructive cascade → Phase 4 ⚙ + preview |
| File edits: dates / property details | ✖ | ✖ | MISSING | correction → ⚙ |
| File edits: service-type / fee / referral | ✖ | ✖ | EXCLUDED/DEFERRED | billing/money 🔒 |
| Sale creation / MOS ingest / initial setup | ✖ | ✖ | MISSING | Phase 3 ⚙ |
| Reporting/analytics (fees/at-risk/weekly-brief) | ◑ | — | PARTIAL | only via `get_pipeline_overview` |
| Billing visibility (running total/card/block/invoices) | ✖ | 🔒 | MISSING-read / EXCLUDED-write | read is safe; writes stay Stripe/human |
| Prospects / AI outreach | 🔒 | 🔒 | EXCLUDED | superadmin, real marketing email |
| Attention-lenses / risk score read | ✖ | — | MISSING | derived reads over existing services |
| Pipeline-board stage move | — | — | PRODUCT-GAP | display-only; not a capability |
| Sticky notes / Focus | ✖ | ✖ | MISSING / EXCLUDED | Focus is founder-only |
| Boardwalk To Do | — | — | OUT-OF-SCOPE | separate product + auth realm |

---

## Part 4 — Capability-lifecycle completeness (item 3)

For each lifecycle: which operations exist natively, and MCP status (S=shipped, M=missing, G=product-gap, X=excluded).

- **Checkpoints:** create (M, ⚙ — re-locks gate) · read (M) · confirm-per-party (M, ⚙ — unlocks gate + notifies) ·
  set-event-date (M) · un-confirm (M; *native action exists, no agent UI*) · nudge (M, push-only) · archive (M).
  Native edit/hard-delete = PRODUCT-GAP.
- **To-dos (ManualTask):** list (S) · create (S) · edit title/notes (S) · reschedule (S) · snooze-due (S) ·
  complete (S) · **reopen (M — corrected: `complete_task` only sends status→done; `canonicalUpdateTask`
  supports `"open"` but no tool exposes it)** · **assign/delegate (M)** · **delete (M)** · promote/dismiss
  possible-promise (M, internal). *(Traceability correction 2026-11-30: reopen belongs to Phase 2, not shipped.)*
- **Chase:** read history/state (S) · **advance-by-email (S)** · record-manual-no-email (M) · snooze (M) · wake (M)
  · escalate (M) · pause/resume/hold (M, explicit-instruction) · reschedule-lane (M) · edit-copy/skip/reset (M) ·
  chase-now-from-log (M) · batch snooze-all/mark-all (M).
- **Enquiries:** read triage + history (M) · log movement (M) · manual chase (M) · set expected/pack-hold (M) ·
  raise (M, ⚙ PM14 email) · satisfy (M, ⚙ PM20 email) · compose/send enquiry chase to solicitor (M, ⚙ external).
- **Documents:** discover/list (M) · read/download (M) · upload (M, Phase 3) · share/unshare (G for agent) ·
  delete (G for agent) · archive (G).
- **Sale creation / setup:** create sale (M, Phase 3 ⚙) · MOS ingest (M, Phase 3) · contact create (M) · assign
  (M, ⚙) · initial setup checklist (M).
- **Chain:** private intel read+write (S) · shared read (PARTIAL) · create/add/move/stub-edit (M, ⚙) ·
  invite/share-link/resend (M, ⚙ external) · claim (X — neighbour's own action) · withdrawal-response cascade
  (M, Phase 4 ⚙) · photo (M) · chain-email (M, ⚙ external).
- **Contacts & professionals:** read minimised (S) · read full (M) · create/edit (M, ⚙) · solicitor/broker
  assignment (M, ⚙) · partners directory (M) · referral records (M; income read director-only).
- **Client portal:** invite/resend (M, ⚙ external) · engagement read (M) · team→client reply (M, ⚙) · display
  config (M, director) · client-side actions (X — the client's identity, never an MCP actor).
- **Settings/preferences influencing progression:** chase toggles/cadence (M, ⚙/deferred) · per-file pause/hold
  (M, explicit-instruction) · portal-display (M) · suppress-portal-confirm (M, ⚙). Account/security/billing
  prefs (X).

Where an operation is **PRODUCT-GAP** (agent document delete/share, checkpoint edit/hard-delete, pipeline stage
move), the correct record is "native product gap" — **do not invent MCP-only business logic** to fill it.

---

## Part 5 — Action classification (item 4) + reassessed gates

Reversibility alone does **not** establish safety. Each write is re-assessed against its real downstream effects
(exchange gates, client-visible state, external comms, money, cascade).

**(A) Permanently human-only (🔒 — never an MCP write):** account security (password, 2FA, sessions, account
delete); permission escalation (team invite/remove, role change, see-all toggle, in-house-pool flags);
payment-method management (Stripe card capture); platform administration (prospects, AI outreach, CC insights,
anything on `commandDb`); client-identity actions (portal token actions are the *client's*; view-as/impersonation);
global solicitor-cadence singleton (pre-existing tenancy smell — do not amplify).

**(B) Deferred — safeguards not yet in place (revisit when consequence-preview + approval UX exist):** file status
change / relist / withdraw / resume (destructive, multi-party cascade — needs a consequence preview like the
existing `getAddressConsequencesAction`); service-type switch (billing-relevant); document upload (PII + storage
quota); communication-preference + portal-display config writes (agency-wide blast radius). These are *legitimate
operational actions* — recommended for **eventual** support via independently-approved canonical workflows, not
permanent exclusion.

**(C) Approval-gated (⚙ — mint bound approval, human confirms, re-validate at execute; reuse D3/D4 pattern):**
any external communication (send_email ✅shipped; portal invite; chain neighbour invite; enquiry chase); any
legal/transaction-state change a client relies on (milestone confirm ✅shipped; **reverse/undo/not-required**;
exchange; completion; reconciliation; **checkpoint create + confirm** — *reclassified here from doc 28's
"approval-free": confirming a blocking checkpoint unlocks the exchange gate and notifies the file, a consequential,
client-relevant state change*); booking confirm/change/release; assignment/delegation; contact edit + solicitor
assignment; file date/detail correction.

**(D) Explicit-instruction internal writes (◇ — only on a clear, specific user instruction, with the consequence
stated in the response; no silent action):** chain private-intel (log/step/ready/intel/solicitor/complete/chased —
already shipped this way; note `set_chain_progress` at step-9 stamps the shared `exchangeReadyConfirmedAt`, so
disclose it); internal note (`add_sale_note`); manual-task create/complete/amend/reschedule; expected-date set;
sticky notes; **chase record/snooze/wake/escalate/pause** — *these change whether a client gets chased, so they are
explicit-instruction with consequence disclosure, NOT silent approval-free.* A client-visible note (audience set)
jumps to class C.

**(E) Read-only (👁):** all informational reads — the whole of Phase 1.

---

## Part 6 — Architecture: coherent tool families, not one-per-control

The app has **hundreds** of nested controls (Part-H deep-dive enumerated them). Mapping one MCP tool per control
would bloat the `tools/list` schema (context cost per connection), degrade tool-selection accuracy, and expose an
unmanageable catalogue. Principle: **one tool per coherent capability-lifecycle, with an `action` discriminator**,
reusing the existing canonical service.

Proposed families (illustrative; final granularity at design time):

| Family | Shape | Replaces N controls | Canonical reuse | Gate |
|---|---|---|---|---|
| `manage_chase` | `action: record \| snooze \| wake \| escalate \| pause \| resume` (+ scope) | ~10 | `reminders.ts`, `automation.ts` | D (explicit-instruction) |
| `manage_checkpoint` | `action: create \| confirm \| nudge \| archive` | 4 | `checkpoints.ts` | C (create/confirm) / D (nudge) |
| extend `manage_task` | add `assign`, `delete` to existing task tools | 2 | `manual-tasks.ts` | D (+ ⚙ for cross-user assign) |
| `manage_enquiry` | `action: log_movement \| raise \| satisfy \| set_expected \| chase` | ~8 | `lib/enquiries/*` | C (raise/satisfy/chase) / D |
| `get_work_queue` | parameterised lens (`quiet \| no_comms \| no_solicitor \| exchanging \| at_risk`) | ~6 reads | `hub.ts`, `work-queue.ts`, `risk.ts` | 👁 |
| `get_enquiries` / `get_documents` / `get_portal_engagement` / `get_checkpoints` | targeted reads | many | respective services | 👁 |
| `manage_milestone` (extend) | add `reverse`, `undo`, `not_required`, `set_expected_date` | ~5 | `milestones.ts` | C |
| `manage_booking` | `action: confirm \| change_date \| release_provisional` | 3 | `survey-booking.ts`, portal | C |
| `invite_to_portal` / `invite_chain_neighbour` | single-purpose, approval-gated email | 3 | `portal-invite.ts`, `chain/invite.ts` | C |
| `manage_chain_structure` | `action: create \| add_node \| move \| edit_stub \| remove` | ~6 | `chains.ts` | C |
| `assign_file` | owner / progressor assignment | 2 | `transactions.ts` (existing guard) | C |

Net effect: the whole **Phase 1–2** surface is roughly **+8–12 tools**, not +40. Discoverability stays high;
schema/context cost stays bounded; selection accuracy is protected by distinct, lifecycle-named families with
clear descriptions (the discipline already used for the chain/comms/milestone tools).

**Hard architecture constraints (carried from the existing design):** no new polling, no new background workers,
no parallel business logic, no duplicated storage — every family calls an existing canonical service on the
restricted role; the only durable additions permitted without separate justification are the already-shipped
`CorrespondenceAction` ledger pattern and uniform `McpIntegrationAudit` rows. Any new read model (e.g. a
portal-engagement projection) must be justified as a read-only view over existing tables, not a new store.

---

## Part 7 — Cost model (current / 10× / 100×)

Cost drivers: (a) **tools/list schema** shipped once per session — grows with tool count (families keep this
bounded; ~+8–12 tools ≈ a few KB of schema, negligible vs a conversation); (b) **per-call DB queries** on the
restricted role (each read 1–few scoped `find`s; each write a short transaction); (c) **round trips** — every ⚙
write is preview→human-approve→execute (3 calls), already the pattern; (d) **model tokens** — reads return
proportionate summaries, not whole files (existing discipline).

| Dimension | Current (pilot, dark) | 10× (tens of agencies, enabled) | 100× (broad GA) |
|---|---|---|---|
| tools/list schema | 31 tools, sent per session | +8–12 (families) — still trivial | keep families; resist catalogue sprawl |
| DB read load | handful of calls/day | linear with active connections; scoped finds are cheap + indexed | **restricted-role connection-pool + Supabase connection ceiling is the real limit** (already flagged in [10 hosting](10-hosting-cost-model.md)); needs pooling review, not new infra |
| Write transactions | rare | linear; each is one short tx | same; idempotency keys already prevent double-writes |
| External email | intercepted | real sends metered by SendGrid/Graph (existing budget) | existing suppression + kill-switch apply |
| AI/model tokens | per-conversation | user-driven, not platform-fanned (no background AI) | bounded by on-demand-only rule |

**Conclusion:** the dominant scale risk is **DB connection pressure from concurrent restricted-role connections**,
not tool count or token cost — to be sized in Phase 6 against the Supabase pooler limits, reusing the existing
connection strategy (no new infra/subscription implied by Phase 1–5).

---

## Part 8 — Consolidated Phase 0–6 roadmap (everything mapped, nothing lost)

Each phase is a review-gated band; items are drawn from doc 25 (§1–16), doc 27 §13 (Batch-1/2/3 + chronology +
§14), and doc 28 WS-A…G. **Review gate between every phase; no build before founder prioritisation.**

### Phase 0 — Foundation & trustworthiness (prerequisites for trusting everything above)
- **Audit completeness:** `confirm_milestone` writes a uniform `McpIntegrationAudit` row (resolve the §14 dangle);
  every tool, read or write, leaves a resolvable durable trail. *(doc 27 §14)*
- **Evidence chronology safeguard:** received-date ordering so an older email can't overwrite a newer-corrected
  state — WITHOUT weakening the `WHERE status='executed'` dedup. *(doc 27 §13 Batch-2 1+2, founder-directed)*
- **Evidence read-back:** a read tool surfacing the `CorrespondenceAction` ledger (evidence→action trail). *(Batch-2 4)*
- **Identity correctness:** fix inbound sender-stored-as-recipient labelling across reads/activity. *(Batch-1 1, Batch-2 5)*
- **Permission terminology:** responses must distinguish "I can read this shared chain node" from "I may record
  private intel on it." *(Batch-1 3)*
- **Chain representation:** reconcile 3-vs-6 node counting (spine vs branches, claimed vs stub). *(Batch-1 4)*
- **Approval + delivery accuracy:** preview echoes the bound correspondence; approval-mismatch names the changed
  field where safe; held-notification outcomes clearly surfaced ("prepared but held", never "sent"); duplicate
  responses distinguish "already processed" from "current recorded position"; chain-readiness dedup native test;
  professional-intelligence must separate event-date vs confirmation-date vs evidence-receipt-date. *(Batch-3
  1,2,3,5,10; Batch-1 2 "to3seq" garble)*
- **Approval-page evidence presentation** folded into the canonical approval-page redesign. *(Batch-3 9; doc 25 §4)*
- Carried infra foundations already shipped/queued: stable staging endpoint (doc 27 §12), session/token lifecycle
  + rate-limiter (doc 25 §11), canonical-comms recording (doc 25 §12).

### Phase 1 — Complete information access (reads an authorised user can already see)
`get_enquiries`, `get_documents` (list/read), `get_portal_engagement` (visits/messages/engaged-time/expected-date/
chase-note), `get_checkpoints`, `get_work_queue` (attention lenses + risk), notification-bell feed read, billing-
visibility read (director-scoped), analytics/fees + weekly-brief-equivalent read, chain structural workspace read
(my-chains / check-ins / push-to-exchange). *(doc 28 WS-A, WS-G; doc 25 §13 context tools)*

### Phase 2 — Daily operational functionality (complete the core lifecycles)
`manage_chase` (record/snooze/wake/escalate/pause — the non-email ops), `manage_checkpoint` (confirm ⚙, nudge),
extend `manage_task` (assign/delete), `manage_enquiry` (movement/raise/satisfy/chase), follow-up handling. *(doc
28 WS-B, WS-C; corrects the "can't chase" error — this phase completes the loop around the already-shipped
email-chase)*

> **Reconciled + approved for build 2026-12-04 — see [`41-phase2-plan.md`](41-phase2-plan.md) for the final,
> code-grounded Phase-2 scope.** Refinements the plan locked in: `manage_checkpoint` = **create + confirm +
> nudge + archive** (all class C, un-confirm deferred); `manage_task` extend = **assign/reassign/reopen only**
> — **task removal is deferred** (native `ManualTaskStatus={open,done}` + hard-delete only; soft-remove needs a
> separately-approved schema change); every "chase"/"send" is **split into record (class D) vs send (class C)**.
> **Deferred out of Phase 2 (recorded here so they are not lost, candidates for a later phase):** chase
> **edit-next-send-copy / skip / reset**; chase **batch variants** (snooze-all / mark-all / advance-many);
> enquiry **set-outstanding-note**; **WhatsApp possible-promise** promote/dismiss. **File-ownership / progressor
> assignment stays Phase 3** (distinct from the Phase-2 ManualTask-assignee op).
>
> **Functionally accepted and closed 2026-12-06 — see [`49-phase2-closure.md`](49-phase2-closure.md)** (the
> Phase-2 status-of-record). Implemented + natively acceptance-tested (three executed passes + independent DB
> verification) + 206-check harness; deployed to **staging only** (now served by `cc7ad7f7`). Functional
> acceptance ≠ production authorisation. **One mandatory gate remains explicitly unmet:** the §8.5 ordinary-app
> (HTTP/UI) running-application regression for the refactored chase/enquiry/checkpoint/task paths (doc 49 §3 #1)
> — carried as an open production-readiness condition, not passed by assertion.

### Phase 3 — Transaction & relationship management
Sale creation + MOS ingestion + initial setup; contact create/edit; solicitor/broker assignment; file/task
assignment & delegation; chain structure (create/add/move/stub); chain neighbour + portal invitations (⚙ external);
document upload + (if the native gap is closed first) share. *(doc 28 WS-D, WS-F)*

> **Functionally accepted and closed 2026-12-06 — see [`48-phase3-closure.md`](48-phase3-closure.md)** (the
> Phase-3 status-of-record; supersedes `47-phase3-deployment-readiness.md`). Built across Batches 3A–3E +
> round-1/3 amendment/read additions; deployed to **staging only** (`cc7ad7f7` / `salesprogressor-g0l93czp2`),
> delivery intercepted, billing dark. **Functional acceptance ≠ production authorisation** and does not waive
> the open security/privacy/release gates (`SECURITY-FINDINGS.md`). Documented non-blocking limitations carried
> in doc 48 §3 (portal redaction wording partial; share-link/removal/self-link/share-of-freehold/`get_billing`
> native re-acceptance outstanding; amend downstream reminder rows not enumerated; browser wizard submission +
> file-detail todos/activity browser coverage incomplete). **Deferred into Phase 4:** relist execution
> (preview reports `relistable` only); document upload/share, new firm-directory creation, stored-MOS-PDF +
> VM2/PM2 auto-confirm remain deferred. MOS is structured-fields-only this phase.

### Phase 4 — Complex & consequential actions (approval + consequence previews mandatory)
Milestone reverse/undo/not-required; exchange-reconciliation sweep; booking changes; exchange + completion
confirmation beyond the plain milestone path; file status / relist / withdraw / resume — each behind a consequence
preview (reuse `getAddressConsequencesAction`/`getUndoImpact`/`getExchangeReconciliationList` patterns) and a bound
approval. *(doc 28 WS-E; Part-5 class B promoted here with safeguards)*

> **Discovery + plan drafted 2026-12-06 — see [`50-phase4-plan.md`](50-phase4-plan.md)** (read-only investigation;
> **implementation NOT authorised** — awaiting founder approval + decisions D-1/D-3/D-4/D-6). Proposed batches,
> dependency- & risk-ordered: **4A** milestone reverse/undo/not-required (safety net, built first) → **4B** exchange
> & completion confirm + reconciliation sweep (HIGH RISK — irreversible billing + chain cascade) → **4C** booking
> (survey PM9/valuation PM6) confirm/reschedule/release (BLOCKED on verifying the `applySurveyBooking` tenancy
> guard) → **4D** file status hold/withdraw/resume → **4E** relist/buyer-round (HIGHEST RISK — buyer-round
> isolation). "Booking" = PM6/PM9 appointment milestones (no generic booking entity). Exchange-day overlay,
> the nightly reconcile self-heal, service-type switch and round deletion are explicitly excluded.
>
> **Batch 4A (milestone reverse/undo/not-required) functionally accepted + CLOSED 2026-12-13** — native
> re-acceptance against staging `37a97bd7` / `salesprogressor-eaqh7c1k2`; evidence, D-7 deposit decision
> and accepted limitations in [`51-phase4-batch4a-report.md`](51-phase4-batch4a-report.md) §13–16.
> Batches 4B–4E not started; 4B carries two explicit acceptance requirements from 4A (exchange-gate
> state assertions + financial-reversal billing assertions). Batch closure ≠ Phase-4 closure.

### Phase 5 — Professional intelligence & cross-functional workflows
Combine existing canonical capabilities (no new business logic): evidence-to-action close-the-loop (correspondence
→ chase + enquiry + milestone); portal-signal-aware chasing; chain-aware readiness triage; weekly-brief-on-demand;
checkpoint+milestone dependency reasoning; correspondence-to-contact reconciliation. Build the
professional-intelligence knowledge base **progressively alongside Phases 1–4**, not as a big-bang. *(doc 28 Part
F; doc 25 §14)*

### Phase 6 — Production readiness
Comprehensive security + tenant-isolation review (every new tool through `scope*Where`); native + automated
regression across the full tool set; infra cost + the **restricted-role connection-pool/scale** sizing (Part 7);
operational resilience; controlled production pilot (per-agency enablement already exists); Boardwalk
authentication + data-plane rollout as a separate realm. *(doc 25 §6,§8,§9,§10; the Vercel-alias + flag controls
already in place)*

---

## Part 9 — Security requirements & acceptance criteria (every phase)

- **Security (non-negotiable, per Law 7):** restricted `tsp_mcp` role only; resolved `AccessScope` on every read
  and write; honour all five scope shapes + sub-scopes (chain `sideKey`, business book, director-only surfaces,
  token-auth-is-the-client); never `commandDb`/superadmin surfaces in the agency connector; untrusted-content
  discipline on any new read returning client/third-party text.
- **Approval:** class-C writes mint a bound, persistent, human-confirmed approval re-validated server-side, with
  `correspondenceRef` binding where evidenced; class-D writes require a clear user instruction and must state the
  consequence; class-A never exposed; class-B deferred until a consequence-preview + approval exists.
- **Acceptance bar (mirror D1–D4, applied per tool/family):** automated verify on the restricted role →
  native acceptance as a real user → **independent DB persistence verification** (the method proven in doc 27 §14)
  → audit-trail resolves → delivery honesty ("accepted ≠ delivered"; held reported as held). No tool ships
  without all five.
- **Tooling discipline:** families not one-per-control; no new polling/background/parallel-logic/duplicated
  storage without separate justification; tools/list kept lean.

## Part 10 — Remaining uncertainties (explicit)

- **True production flag + DB-setting state** (`mcpEnabled`, `mcpDeliveryMode`, per-user/agency enablement,
  `aiEnabled`, the dark-by-default domain flags) is **not verifiable from the repo** — lives in Vercel env + DB
  rows. Classifications in Part 2 are code-default only.
- **ChaseDrawer generic (non-enquiry) send** resolves through `sendEnquiryChaseAction`; a distinct non-enquiry
  client/solicitor chase-send action was not isolated — confirm whether that action is reused for all chase kinds
  before building `manage_enquiry`/chase families.
- **`applySurveyBooking` tenancy** on the agent caller path (`app/actions/survey-booking.ts`) was not traced to a
  `scopeOwnershipWhere` guard (the portal path is token-guarded upstream) — verify before exposing booking writes.
- **Agent document delete/share** is a native PRODUCT-GAP — decide whether to close it in-app first (then expose)
  or leave it client-only.
- **Boardwalk To Do** parity is deliberately **out of scope** (separate product + `FormTenantUser` auth realm) —
  confirm that exclusion holds for the TSP connector.
- **Per-panel control internals** not opened line-by-line: `CommsEntry.tsx`, `ManualTaskList.tsx` row menu
  (delete/assign), `ForecastView` target edit, stamp-duty control — their action sets were confirmed from the
  service/action layer, not every component body.
- **Scale ceiling:** the restricted-role connection-pool limit under 10×/100× concurrent connections needs sizing
  against Supabase pooler caps (Phase 6) — not determinable here.

---

*End of revised roadmap (Parts 1–10). Phase 0 is authorised; Phases 1–6 are not. Phase-0 implementation is
logged in Part 11 below.*

---

## Part 11 — Phase 0 implementation log (staging-only; authorised 2026-11-30)

Phase 0 is delivered as coherent, independently-verified staging releases (grouped to avoid needless deploy
cycles). Traceability: every Phase-0 finding from the prompt + docs 25/27/29 is listed below with its release
destination or exclusion — nothing dropped.

### Release 1 — Evidence & audit integrity (IMPLEMENTED + verified; code, no schema)
- **Durable, uniform integration audit for `confirm_milestone` (§14 fix).** The confirm path now writes an
  `McpIntegrationAudit` row (`attempted` → `completed`/`failed`) via `recordPersistentAudit`, and stamps the SAME
  `correlationId` onto the `CorrespondenceAction` — so the evidence row's `auditCorrelationId` resolves, uniform
  with the chain + email write paths. Business-action (write) only; reads stay ephemeral telemetry (so read
  auditing adds no storage — see the retention note). `lib/mcp/write-tools-canonical.ts`.
- **Evidence read-back tool `get_evidence_log`** (new; now 32 tools). Surfaces the `CorrespondenceAction`
  evidence→action trail for a sale, human-readable (what was done, from which email, received-time, recorded-at),
  read-only, RLS-scoped (parent-correspondence-visible). `lib/mcp/correspondence-tools-canonical.ts`,
  `lib/mcp/repo/canonical-correspondence-action.ts readEvidenceLog`.
- **Evidence chronology guard (no-schema, deterministic).** `checkEvidenceChronology` blocks ONLY the genuinely
  stale case — incoming evidence RECEIVED strictly earlier than the email that set the current position would
  change it — and surfaces the conflict for human resolution instead of applying. Equal / newer / unknown-order
  proceed as normal append-only corrections (the ledger preserves every row; nothing is destroyed). Not
  "newest-processed-wins": it keys on received time. Wired into `set_chain_progress`. Regression added
  (scenario 3b: strictly-older blocked, strictly-newer applies). `lib/mcp/repo/canonical-correspondence-action.ts`,
  `lib/mcp/chain-tools-canonical.ts`, `scripts/mcp-corr-action-verify.ts`.
- **Accurate (full) received-timestamp in attribution.** `attributionLine` now renders date+time UTC
  (was day-only), so duplicate/ordering checks are verifiable. (doc 27 §13 Batch-2 item 6.)
- **Verification:** `tsc` clean; `mcp:corr-action-verify` ALL PASS (incl. new chronology regression);
  `mcp:canonical-verify` ALL PASS.

### "to3seq" — RESOLVED as a DATA artifact, not a canonical bug (Law 10 honest finding)
The garbled "…from Hillcrest Estates to3seq that…" line comes from `agencyName = claimedBy.firmName`, and the
showcase chain's claiming `User.firmName` is literally **"Hillcrest Estates to3seq"** (a seed uniqueness suffix;
siblings show "to3rri"). The `checkInConfirmationLine` template is correct. **No production rendering change is
warranted** — the fix is to clean the showcase seed's firm-name generation (recommended, not done here, to avoid
touching unrelated seed data without approval). Recorded so the finding isn't lost.

### APPROVAL BOUNDARY reached (schema) — chronology controlled-reapplication + explicit supersedes link
The full item-3 solution (an explicit "this email corrects X" link; a durable record of a subsequent authorised
manual correction; and a safe, auditable path to RE-APPLY a legitimate correction after an intervening action)
needs a new column on `CorrespondenceAction` (e.g. `supersedesCorrespondenceKey` + a controlled-reapplication
marker). Per the deployment boundary, **a schema migration requires separate approval before application.**
Release 1 ships the safe no-schema subset (stale-overwrite prevention + conflict surfacing); the schema-gated
reapplication path is **proposed, pending approval** — it does not block the other releases.

### Remaining Phase-0 releases (scoped; not yet implemented)
- **Release 2 — Output accuracy & readability:** duplicate responses that state the CURRENT recorded position (not
  just "unchanged"); preview echoes the exact bound evidence; richer approval mismatch/replay messages (name the
  changed field where safe); chase cancellation vs chases-sent wording (already partly done in confirm_milestone);
  inbound sender/recipient terminology in the correspondence reads + `get_sale_activity`; shared-access vs
  structural vs private-intel permission terminology; chain representation / node-count reconciliation
  (get_chain_checkins/assessment/status); authenticated-connection identity + environment (staging/intercept)
  awareness in outputs; human-readable outputs minimising internal codes/ids; milestone activity ordering /
  latest-activity. (docs 27 §13 Batch-1/2/3; doc 29 Parts 1/5.)
- **Release 3 — Canonical approval-page redesign:** reuse the TSP auth-page design system (backgrounds, cards,
  typography, buttons, inputs, feedback), canonical email rendering + signature + countdown; show what's approved,
  the bound evidence, consequences, the authenticated identity; consistent pending/approved/rejected/expired/
  executed/identity-mismatch states; preserve independent approval + immutable payload binding. (doc 25 §4.)
- **Release 4 — Auth/session/refresh/revocation:** correct auth semantics for invalidated sessions, refresh-token
  retry resilience + lifetime/rotation, rate-limiter accuracy; scoped approval discovery across conversations.
  (doc 25 §11.)
- **Schema release (pending approval):** the chronology controlled-reapplication + explicit-supersedes column.

### Release 2 — Output accuracy & readability (IN PROGRESS; code, no schema)
Shipped this pass (verified: `tsc` clean; `mcp:corr-action-verify` ALL PASS incl. the attribution + chronology
regressions):
- **Chain activity attribution (item 3).** Evidence-backed chain confirmations now attribute the logged line to
  the EVIDENCE SOURCE (the solicitor/sender who emailed — display name if captured, else the sender address),
  not the claiming estate agency. Ordinary MANUAL chain updates are unchanged (still attribute to the agency).
  `lib/services/chain-intel.ts` (`evidenceAttribution` param on `toggleChainStepSvc` + `setChainExchangeReadySvc`),
  `lib/mcp/chain-tools-canonical.ts`, `loadEvidenceSource` now captures the sender display name.
- **Identity + environment awareness** — new `get_connection_info` read: who the connection acts as (name, scope)
  + the environment + whether MCP email is delivered or intercepted (non-prod is always intercept).
- **Scoped approval discovery** — new `list_pending_approvals` read: the actor's own still-open approvals
  (pending / approved-and-executable) across conversations, so a new chat can pick up a prior approval link.
  `lib/mcp/actions/persistence.ts listPendingApprovals`, `lib/mcp/comms-tools-canonical.ts`.
- Tool count: **34** (R1's 32 + these two).

Still outstanding in R2 (next pass): dedicated property search (`search_sales`); current-state-aware duplicate
responses (dup message states the current recorded position); human-readable-output sweep (minimise ids/codes
across all tool outputs); permission terminology (shared-access vs structural vs private-intel); chain
representation / node-count reconciliation; milestone activity ordering. (Delivery/held + chase-cancellation
reporting already landed in R1's `confirm_milestone`.)

### Releases 3 & 4 — not yet started
- **R3** canonical approval-page redesign (reuse TSP auth design system; `lib/mcp/http/confirm-page.ts`).
- **R4** auth/session/refresh/revocation (doc 25 §11).

### Build-OOM investigation (read-only, item 6 / review v2) — diagnosis + NODE_OPTIONS conclusion (nothing applied)
**Diagnosis — total CONTAINER RAM exhaustion, NOT a Node heap ceiling, NOT overlapping processes.** The build
report says the process was terminated by **SIGKILL** with an "Out of Memory" event — that is the OS OOM-killer
reclaiming container RAM, not V8's catchable "JavaScript heap out of memory" (which a `--max-old-space-size`
ceiling would produce). It occurs in `next build`'s "Running TypeScript" phase; the Sentry sourcemap upload
completed ~2 minutes *before* the kill (log: "Completed runAfterProductionCompile in 41s" → "Running
TypeScript" → SIGKILL), so it is **not** a concurrent-process overlap — it is the full-app type-check alone
filling the default build container's RAM. Intermittent (~2 of 6; a retrigger clears it; the deploy-and-repoint
workflow fails safe — an OOM'd build never repoints the stable URL).
**NODE_OPTIONS conclusion — a heap INCREASE is contraindicated; I am proposing none to apply.** Because the kill
is OS-level container-RAM exhaustion (not a V8 heap cap), raising `--max-old-space-size` would let Node consume
*more* RAM and make the container OOM *more* likely, not less. A *lower* cap could force earlier GC but risks a
hard JS-heap failure on the large type-check and is unlikely to help a whole-container shortfall — not worth the
regression risk. So **NODE_OPTIONS is the wrong lever here and I recommend applying no NODE_OPTIONS change.** The
only real fixes are the two you vetoed (`typescript.ignoreBuildErrors` — removes the phase; Enhanced Builds —
more RAM). Since you've confirmed this is not a Phase-0 blocker, the accepted mitigation is the existing safe
retrigger workflow. Applied nothing.

### Evidence chronology — IMPLEMENTED on staging (doc 31 v2; approved 2026-11-30)
Append-only `EvidencePositionDecision` log written by the canonical chain services. Additive staging migration
applied + verified (0 decisions; new `CorrespondenceAction` columns null on all existing rows; marks +
3028 completions unchanged; grant append-only SELECT+INSERT, no UPDATE/DELETE). Chain `set_chain_progress` now:
forward progression applies (not a conflict); a contradiction without an explicit `supersedesRef` is SURFACED
and the position HELD (a conflict_unresolved decision is recorded that does NOT replace authority); an explicit
validated same-source correction (`supersedesRef`) applies; a person's MANUAL decision is never silently
overridden (blocked + surfaced); date never ranks authority; a decision that diverges from the live canonical
state is treated as unclassified (disable/re-enable safe). Manual chain toggles record a `manual` decision.
Activation = table presence (kill-switch `EVIDENCE_DECISIONS_DISABLED`). `mcp:corr-action-verify` ALL PASS incl.
the four new decision scenarios. **Implementation note:** chain-link decisions run on the app client under the
existing `canEditNodeIntel`+sideKey gate, so the restricted-role RLS is fail-closed for chain-link targets and
delegates transaction-target decisions to `PropertyTransaction` RLS — faithful to the approved "target+scope,
never agencyId-only, null-parent never widens" model (no weakening). **Still to wire (next):**
`setChainExchangeReadySvc`, and the milestone/portal paths (`completeMilestone` chokepoint).

### Retention / cost note (item 4)
Durable auditing is for BUSINESS ACTIONS (writes) only — `McpIntegrationAudit` stores minimal structured values
(no bodies, no tokens, bounded ASCII — `auditSafe`). Reads remain ephemeral `recordAudit` (in-memory/stderr), so
read auditing adds ZERO durable storage at 1×/10×/100×. The §14 fix adds ~2 audit rows per milestone confirm (a
low-frequency action) — negligible at all scales. `get_evidence_log` is a bounded read (LIMIT 50) over an indexed
table, 1 query per call. No new polling / background / parallel store introduced.
