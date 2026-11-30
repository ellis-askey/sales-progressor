# 28 — Application-wide MCP capability audit

> **Superseded in part (2026-11-30):** after founder review, Parts C–H (coverage matrix, gaps, security,
> opportunities, workstreams) are **revised and replaced by [doc 29](29-mcp-capability-roadmap.md)**, which
> corrects the chase/task/audit reconciliation, completes the inventory, reclassifies the gates, and restructures
> the roadmap into Phases 0–6. Parts A–B below (the 31-tool inventory + the 7-domain raw capability inventory)
> remain the backing detail. Read doc 29 for the current matrix and roadmap.

**Status:** INVESTIGATION + DOCUMENTATION ONLY. This is a review artifact. Nothing here is implemented; no
capability identified below may be built until this audit has been reviewed and prioritised (founder gate, per
[25 §16](25-forward-roadmap.md)). Created 2026-11-30, after D1–D4 functional acceptance was concluded
([27 §15](27-inbound-correspondence-plan.md)).

**Method:** worked in reverse per the founder's instruction — start from everything a user can see / understand /
configure / do in TSP, then establish whether their connected AI can accomplish the equivalent. The application
and codebase are the source of truth (routes, pages, components, server actions, API routes, canonical services,
permission models, background workflows); this is NOT a review limited to the existing MCP tools or docs.

**Legend for coverage:** ✅ complete · ◑ partial · ✖ absent · 🔒 intentionally human-only (should stay so) ·
⚙ approval-gated · ◇ approval-free write · 👁 read.

---

## Part A — The current MCP surface (authoritative, from code 2026-11-30)

31 tools registered (`lib/mcp/tools.ts`, `lib/mcp/repo/canonical-pipeline.ts`, `lib/mcp/chain-tools-canonical.ts`,
`lib/mcp/write-tools-canonical.ts`, `lib/mcp/comms-tools-canonical.ts`, `lib/mcp/correspondence-tools-canonical.ts`).
All reads run through the resolved `AccessScope` (`lib/mcp/scope.ts`) on the restricted `tsp_mcp` DB role; all
writes go through canonical services on that restricted role; every call is audited (`lib/mcp/audit.ts`).

### Reads (13)
| Tool | What it returns | Backing |
|---|---|---|
| `list_sales` | Sales in scope, paginated | `SaleReader.listSales` |
| `get_pipeline_overview` | Whole-book prioritised triage in one call | `canonical-pipeline.ts` |
| `get_sale_details` | One-sale overview (stage, next action, counts) | `SaleReader.getSale` |
| `get_sale_milestones` | Vendor + purchaser checklist, both sides, statuses | `SaleReader.getMilestones` |
| `get_sale_activity` | Comms + note history, delivery state | `SaleReader.getActivity` |
| `get_sale_tasks` | Tasks / reminders / chase history | `SaleReader.getTasks` |
| `get_sale_contacts` | People on a sale (minimised, no raw details) | `SaleReader.getContacts` |
| `get_chain_status` | Chain positions, blockers, holds (shared fields only) | `SaleReader.getChain` |
| `get_chain_checkins` | Your PRIVATE chain check-ins | `canonical-chain-intel.ts` |
| `get_chain_assessment` | Whole-chain assessment | `canonical-chain-intel.ts` |
| `search_inbound_correspondence` | Search recent inbound email (D1) | `canonical-correspondence.ts` |
| `get_correspondence` | Open one inbound email as untrusted evidence (D2) | `canonical-correspondence.ts` |
| `check_approval_status` | Pending/approved/rejected/expired/executed (no execute) | `actions/approval.ts` |

### Writes (18)
| Tool | Effect | Gate |
|---|---|---|
| `add_sale_note` | Note / telephone record on a sale | ◇ approval-free, idempotent |
| `create_task` | Manual task or follow-up reminder | ◇ |
| `complete_task` | Task → done | ◇ |
| `amend_task` | Edit task title/notes (NOT owner/sale/date) | ◇ |
| `reschedule_task` | Set a task's due date | ◇ |
| `snooze_task` | Push due date out N days | ◇ |
| `log_chain_update` | Private chain check-in note (`chain_entry`) | ◇ private, reversible, no external comms |
| `set_chain_progress` | Confirm/un-confirm a chain check-in step | ◇ |
| `confirm_chain_ready` | Mark a chain node ready to exchange (private) | ◇ |
| `save_chain_intel` | Private break-chain intelligence | ◇ |
| `set_chain_solicitor` | Private note of a neighbour's solicitor | ◇ |
| `mark_chain_complete` | Mark chain complete (own records, per-side) | ◇ |
| `mark_chain_chased` | Record you chased a chain agent | ◇ |
| `preview_milestone_confirmation` | Preview consequences + mint bound approval | 👁+mint |
| `confirm_milestone` | Execute approved confirmation (+ correspondenceRef, D3) | ⚙ human approval |
| `prepare_email` | Gather context to draft a client email (no address) | 👁 |
| `preview_email` | Render exact email + mint bound approval | 👁+mint |
| `send_email` | Send approved email (intercepted on staging) | ⚙ human approval |

**Shape of the current surface:** MCP today is strong on **one-sale reading**, **pipeline triage**, **private
chain intelligence** (read + write), **notes + manual tasks** (write), **milestone confirmation** (approval-gated
write, now evidence-aware), **outbound client email** (approval-gated write, now evidence-aware), and **inbound
correspondence as evidence** (read). It is thin-to-absent on: checkpoints, to-dos as a distinct surface, task
assignment/delegation, documents, enquiries, settings/preferences, contacts management, portal management,
prospects, partners, team management, notifications, billing visibility, and chain structure (invite/add/move).

---

## Part B — Application capability inventory (by domain)

> Populated from the domain investigations. Each capability: what the user can do · where · canonical
> service · permissions/tenancy · read/write · downstream effects. MCP coverage is mapped in Part C.

### B1 — Sales hub, pipeline, property files, search & navigation

Tenancy throughout: `getAccessScope` + `scope*Where` (AS), `resolveAgentVisibility` (RAV, agency), `resolveInternalVisibility` (RIV, internal staff). File-detail shell + every tab guarded by `lib/services/file-page-context.ts loadFilePageContext`.

**Navigation / shell** (`AgentShell`): role-aware left nav 👁 (Admin/Design-Lab/Progressor-Network gated to hard-coded founder-email allowlists, not roles); live "needs attention" badges 👁; recently-viewed (localStorage) 👁; **All/Mine view toggle** (`updateFileViewMode`) ✍; notification bell feed + mark-read ✍; theme/aurora prefs ✍; quick-action dock (New note / New email) ✍; view-as-operator banner (superadmin impersonation); welcome modals / onboarding / feedback.

**Global search** (⌘K; `app/api/agent/search`): search files (address), contacts (name/email/phone), solicitors; scoped per role (`admin_all`→`TSP_ONLY_TX_WHERE`, assigned→business/assigned, agency→agencyId); previous-buyer contacts flagged 👁.

**Hub** (`/agent/hub`; `lib/services/hub.ts`): pipeline KPI stats, health, subtitle signals 👁; filters (exchanging-this-week / completing / closing) deep-linking to filtered list 👁; flags / gone-quiet / no-comms / weekly-touch detectors 👁; onboarding/promo 👁.

**Work queue** (`lib/services/work-queue.ts`): alert list (stale, missing solicitor…) 👁; attachable-files lookup 👁. **Focus** (internal-staff-only read cockpit) 👁.

**Pipeline / all-files list** (`lib/services/transactions.ts listTransactions`): list files framed per role 👁; status tabs 👁; Pipeline board / List / Forecast / Map views 👁; smart filters (mine / owner / needs-attention / service / progressor) 👁; honest per-row next-step (`next-step.ts`) 👁; monthly fee target forecast 👁; "send a note to our team/progressor" ✍; empty-state onboarding.

**New-sale creation** (`createTransactionAction`, draft save/promote/discard, demo) ✍.

**Property-file hero + controls** (`app/actions/transactions.ts`, ~107 scope-guard sites): edit address (consequence preview) ✍; edit price / purchase-type / share-of-freehold / management-pack / housing-assoc ✍; set/override completion & exchange dates, revise overdue, recalibrate, snooze exchange reminder ✍; photo upload ✍; **change status** (active/on_hold/withdrawn/completed) ✍; withdraw / relist / resume + attach relist MOS ✍; **switch service type** (self↔outsourced, billing-relevant) ✍; reassign owner / assign in-house progressor ✍; edit agent fee / referral / broker referral ✍; edit solicitors / contact email / get solicitor portal link ✍; confirm sale-details delta / recover setup ✍; **toggle suppress portal confirm emails** ✍; internal sticky notes ✍.

**Property-file tabs** (assembled in `layout.tsx`): Overview (people/property/chain/risk/next-action/AI summary) 👁+✍(AI gen); Activity/Steps (the milestone engine — see B2); Reminders (see B2); Chain (see B4); Chase timeline (gated) 👁; To-Do (see B2); Documents (see B3); Client portal (preview + invite, see B5); WhatsApp (dark); Messages (fail-closed pilot); File setup; email-settings drawer ✍; stamp-duty drawer; exchange-day control.

**MCP coverage of B1 (preview):** **reads well covered** — `list_sales` ≈ pipeline list; `get_pipeline_overview` ≈ hub triage; `get_sale_details` ≈ file hero/overview; `get_sale_activity` ≈ activity feed; global search is implicitly served by `list_sales` + per-sale reads. **Gaps on reads:** no hub-filter/work-queue/gone-quiet/no-comms/weekly-touch *structured* equivalents (an AI can't ask "which of my files have gone quiet / have no solicitor / are exchanging this week" as a first-class query — only infer from `get_pipeline_overview`); no risk-score read; no notification-bell read (dup of B6). **File-level writes all ✖ absent**: status change, relist/withdraw/resume, service-type switch, price/purchase-type/property-detail edits, fee/referral edits, date overrides, suppress-portal-confirm toggle, photo. Of these, **status change, date overrides, property-detail corrections, and suppress-confirm toggle are plausible ⚙ approval-gated writes**; service-type switch, fee/referral edits, relist = 🔒 (billing / structural / destructive). The two most valuable *read* gaps are the **named work-queue/attention lenses** and **risk score** — both pure reads over existing services.

### B2 — Milestones, checkpoints, to-dos, tasks, reminders, chasing, snoozing

**Milestones** (engine `lib/services/milestones.ts`; `completeMilestone`/`confirmMilestoneCore`): confirm a milestone (+ optional eventDate) via **five surfaces** — agent action (`confirmMilestoneAction`), API route, client portal self-confirm, solicitor `/s/[token]`, advisor `/a/[token]`, and **MCP `confirm_milestone`** (`skipSystemSideEffects`, approval-gated) ✍; un-confirm/reverse with cascade (`reverseMilestoneWithCascade`) ✍; undo a completion (impact-preview then execute) ✍; set/change event date (at confirm only) ✍; mark not-required + cascade ✍; undo not-required ✍; set "expected date" (client speculation, re-anchors chase) ✍; reconcile-at-exchange (sweep outstanding) ✍; reconcile-at-claim ✍; admin backdated bulk-tick ✍; survey/valuation booking sub-lifecycle — confirm booking inline, record who booked, change booking date (PM6/PM9), release a provisional buyer-logged booking, client books from portal ✍; "signed in person" contract variant ✍; cash→mortgage switch + backfill ✍; exchange/completion quick-confirm from hub diary ✍.

**Checkpoints** (custom dated confirm gates; `lib/services/checkpoints.ts`): create (label/showTo/targetDate/blocksExchange — immediately re-locks exchange gate if blocking) ✍; confirm per party (agent/vendor/purchaser; **no email**, in-app notification; unlocks gate when all required done) ✍; confirm from client portal ✍; set event date (at confirm) ✍; un-confirm ✍ (action exists, no agent UI); nudge client (**push only**, no email fallback) ✍; archive (soft-delete) ✍; list/read + exchange-gate consumption 👁. **Lifecycle gaps: no edit/update, no hard delete.**

**Agent-app to-dos / tasks** (`ManualTask`; `lib/services/manual-tasks.ts` — distinct from Boardwalk To Do): create (title/notes/dueDate/assignee/link-to-tx/review-flag) ✍; edit/complete/reopen/reassign/reschedule (single update path) ✍; delete ✍; promote/dismiss WhatsApp "possible-promise" ✍; mark-as-review ✍; list surfaces (my to-dos, progressor inbox, in-house inbox, self-assigned, reviews, counts) 👁; **MCP `create_task`/`complete_task`/`amend_task`(title+notes only)/`reschedule_task`/`snooze_task`(due+N days)** ✍.

**Chase engine** (`lib/services/reminders.ts`, `client-chase-cron.ts`): "I chased them"/↻ advance cadence (single + batch + by-milestone) ✍; manual chase record (no cadence advance) ✍; chase-now (create task + send email, AI copy) ✍; snooze a chase (cancels pending task, suppresses client chases) ✍; un-snooze/wake ✍; escalate (manual) ✍; auto-escalate (agent engine + client autopilot) — cron ✍; reschedule chase per-lane hold (client/solicitor/enquiry-raise/enquiry-reply) ✍; complete/dismiss a chase task (routes to milestone confirm if targeted) ✍; pause chasing (file/side/contact/on-hold; agency policy; business policy; client-set timed) ✍; chase welcome toggles/cadence prefs ✍; neighbour-chase ✍; run engine (cron) ✍; work-queue/reminders read 👁.

**Personal work:** per-file sticky notes ✍; founder-only Focus read dashboard 👁. **Boardwalk To Do** is a separate product (FormTenantUser auth) — out of scope for the TSP connector.

**MCP coverage of B2 (preview):** Milestone confirm ✅ (approval-gated, evidence-aware) — but **un-confirm/reverse, undo, mark-not-required, set-expected-date, reconcile (exchange/claim), survey/valuation booking, change-booking-date, release-provisional are all ✖ absent.** ManualTask: create/complete/amend/reschedule/snooze ✅ — but **no task assignment, no delete, no task listing** (and `get_sale_tasks` reads ReminderLog/ChaseTask history, so MCP's own created tasks may not be reliably listed back — ◑ to verify). **Checkpoints: entirely ✖ absent** (create/confirm/nudge/archive/read — a coherent, bounded surface). **Chase engine: almost entirely ✖ absent** — the product's CORE loop (advance a chase, snooze, escalate, pause, "chase now") is invisible to MCP beyond the read in `get_sale_tasks`; MCP can *send* an email but cannot *advance/record a chase*, nor read chase cadence/escalation state as structured data. Confirm reversals + reconciliation carry billing/email cascades → ⚙/🔒. Checkpoint confirm + chase-advance/snooze are strong ◇/⚙ candidates (reversible, internal).

### B3 — Enquiries, documents, correspondence, email

**Enquiries** (`lib/services/enquiries.ts`, `lib/enquiries/*`, `app/actions/enquiries.ts`; access-scope gated; self-managed vs outsourced split). User can: view the triage list + "needs you" counts (`getOpenEnquiries`/`countOpenEnquiries`) 👁; expand chase-history timeline 👁; preview a sent chase email 👁; log enquiry movement (replies sent/received, partial, handover, correction — mirrors to client portals) ✍; log a manual chase ✍; set/clear expected-replies date + pack-hold (clock pauses) ✍; mark the loop satisfied (→ `confirmMilestoneAction` PM20→VM21, **fires client email + exchange gate**) ✍; mark enquiries raised (→ PM14 **client email**) ✍; raise-chase draft/send/snooze ✍; **compose + send a manual enquiry chase email to the court solicitor, CC clients, attachments** (`sendEnquiryChaseAction` → `sendChainEmail`) — **external email** ✍; set outstanding-enquiries note ✍. Auto-chase twin runs on cron (`lib/enquiries/chase.ts`, `raise-chase.ts`, `cadence.ts`).

**Documents** (bucket `transaction-documents`; `lib/services/transaction-documents.ts`, `lib/upload/document-upload.ts`; browser uploads go direct-to-storage via signed URL). User can: list live-tx documents (round-scoped, signed URLs) 👁; mint signed upload URL + finalize an agent upload (source "admin", `recordEvent file_uploaded`) ✍; view/download a doc (signed URL) 👁. Client-portal side: client mints upload URL + finalizes (source "portal") ✍, views/downloads filed docs 👁. System side: inbound email attachments auto-filed (source "email", `storeInboundAttachments`) ✍; outbound compose attachments filed ✍. **Lifecycle gap: NO user-facing delete/unshare for arbitrary documents** — only `deleteMany({source:"mos"})` during MoS re-import exists.

**Correspondence history** (canonical `lib/services/comms.ts`; `OutboundMessage` = outbound/inbound/internal_note). User can: view the file activity/comms timeline (`getActivityTimeline`, resolves inbound sender→contact identity) 👁; log a call/email/internal note with a "who sees this" audience (`createCommunicationRecord`; client-visible → push + client email) ✍; edit / delete / reply-thread (`parentNoteId`) / react to a comm row ✍; "draft for everyone" AI → save note or send client update ✍; global agency-wide comms log 👁; WhatsApp conversations view / paste-import / undo (internal-staff only) 👁✍; per-contact comms stats 👁; superadmin raw outbound-body view (`commandDb`, audited) 👁. MCP already: `search_inbound_correspondence` + `get_correspondence` (read, untrusted-content).

**Email drafting/sending/delivery** (`lib/email.ts sendEmail/sendChainEmail`; route order dev-redirect → agent's connected mailbox (Outlook Graph / SMTP) → SendGrid; multi-To/Bcc → SendGrid; per-audience kill-switch). User can: use the composer (search sale, To/Cc/Bcc, rich text, attachments, templates, signature, AI refine) 👁✍; send composed email now (`sendComposedEmail` → `resolveSenderForTransaction` → `sendEmail`, **external**, files attachments, threads) ✍; schedule-send + list/cancel scheduled (`compose-queue.ts`) ✍; continue-conversation threading whisper 👁; chain-email send (logs own-side check-in) ✍; send via connected Microsoft mailbox (Graph `/me/sendMail`) ✍; transactional/milestone/chase sends (agency-sender resolution) ✍. **Delivery status** tracked via SendGrid webhook (`deliveredAt`/`openedAt`/bounce/drop) 👁; suppression/unsubscribe enforced 👁✍. MCP already: `prepare_email`/`preview_email`/`send_email` (approval-gated, sender+recipient resolved server-side, intercepted on staging).

**Inbound ingestion & matching** (provider-neutral `lib/integrations/mail/*`; Outlook/IMAP/Gmail → `runMailboxSync`). Match one email to one LIVE file (folder authoritative; participant match requires property NAMED — 2026-09 cross-file-leak fix; chain/onward-aware) 👁; ingest/store as inbound/outbound with cleaned body + dedup, auto-reply tagging, attachment filing, phone-suggestion (AI read gated `EMAIL_AI_READ_ENABLED`, dark) ✍; "needs filing" tray for unplaced mail + file/dismiss ✍; forwarded-mail inner-party extraction 👁.

**MCP coverage of B3 (preview):** correspondence read ✅ (D1/D2). Email send ✅ (approval-gated). **Enquiries: ✖ absent** (no read, no triage, no raise/satisfy, no chase — all via canonical services that MCP could reuse). **Documents: ✖ absent** (no list/read/upload). Activity-note write partially overlaps `add_sale_note` (◑ — MCP note has no "who sees this" audience / client-visibility control, no edit/delete/react/thread). Delivery-status read ◑ (surfaced inside `get_sale_activity` but no dedicated query). Inbound "needs filing" tray: ✖.

### B4 — Chain management, private chain intelligence, exchange & completion

Two data classes enforced throughout: **SHARED structure** (addresses, agency names, positions, claim/invite state, withdrawal cascade, % progress — visible to every chain participant; gated `canViewChain`/`canManageChainLinks`) vs **PRIVATE own-side intel** (break-chain stance, chase-log notes, 9-step marks, noted neighbour solicitors, per-side completeness — scoped by `sideKey` `agency:<id>`/`business:<id>`/`tsp-internal`; gated `canViewNodeIntel`/`canEditNodeIntel`; the neighbour never sees it).

**A. SHARED structure** (`lib/services/chains.ts`, `lib/chain/permissions.ts`, `stub-permissions.ts`, `invite.ts`): view a sale's chain (drawer/tab) 👁; list chains / check-ins / push-to-exchange / needs-setup / no-chain workspace 👁; create a chain / confirm "no chain" ✍; add node above/below/insert/onward-branch(max 3)/self-link ✍ (`canManageChain`); edit/remove unclaimed stub + move link ✍ (`canManageStub`); upload/remove stub photo ✍; **invite a neighbour by email / mint-revoke share link / resend** ✍ **(external email, agency-branded)**; claim an invited/shared slot (neighbour side, token) ✍; email the chain's agents / compose chain-questions (`canManageStub`-gated; **full-chain compose founder-gated**) 👁→send; respond to a chain withdrawal (Remarket/Wait/Break/Withdraw — person-exact gate) ✍ **+ cascade** (`lib/chain/withdrawal.ts`, `split.ts`).

**B. PRIVATE own-side intel** — ALL via the single canonical `lib/services/chain-intel.ts` (shared by server actions AND the MCP bridge; this is why MCP already covers it): save break-chain stance/conditions/timescale (`saveChainIntelSvc`, strict own-side) ✍; log a dated chase-log entry (`addChainEntrySvc`) ✍; confirm/un-confirm one of 9 check-in steps (`toggleChainStepSvc`; all-9 → stamps `exchangeReadyConfirmedAt`) ✍; bulk confirm-ready/undo (`setChainExchangeReadySvc`) ✍; note a neighbour's solicitor (`setChainNodeSolicitorSvc`) ✍; mark chain chased (`markChainChasedSvc`) ✍; per-side "chain complete" mark (`setChainCompleteSvc`, derived pill per viewer) ✍; read private check-ins / assessment 👁. **MCP already exposes exactly these 7 writes + 2 reads** (`log_chain_update`, `set_chain_progress`, `confirm_chain_ready`, `save_chain_intel`, `set_chain_solicitor`, `mark_chain_complete`, `mark_chain_chased`; `get_chain_checkins`, `get_chain_assessment`) — ✅ private-intel is the best-covered write surface in the whole app.

**C. Exchange-readiness & completion** (`app/actions/milestones.ts`, `completions.ts`, `lib/services/exchange-day.ts`): manual "ready to exchange" override on a link (`setChainLinkExchangeReadySvc`) ✍; exchange-day overlay start/cancel (derived from timestamps; working-day + past-enquiries + completion-date gated) ✍; client gives solicitor authority to exchange (portal, token) ✍; **confirm exchange VM19/PM26** (`confirmMilestoneAction` — bilateral auto-counterpart, `expectedExchangeDate`, completion-pack emails, **billing stamp `exchangedAt`**) ✍; **confirm completion VM20/PM27** (`completeFileAction` → reconciliation sweep, flips file completed, completion emails) ✍; exchange prediction/overdue surfacing 👁.

**MCP coverage of B4 (preview):** Private intel ✅ (full read+write, evidence-aware). Shared chain **read** ◑ (`get_chain_status` gives positions/blockers/holds; but no "list all my chains / check-ins / push-to-exchange queue" equivalent of the workspace — `get_chain_checkins` is private-intel, not the structural workspace). Shared chain **structure writes ✖ absent**: create chain, add/move/remove nodes, edit stub, **invite a neighbour** (high-value — an external, agency-branded email with its own approval story), claim, withdrawal-response cascade. Exchange/completion **confirmation** is reachable only through `confirm_milestone` (VM19/PM26/VM20/PM27 are milestone codes) ◑ — so an AI *can* confirm exchange/completion via the approval-gated milestone path, but there is no exchange-day overlay control, no "ready to exchange" link override, and no reconciliation-sweep completion tool. These exchange/completion/invite writes carry billing + external-comms + cascade effects → must stay ⚙ approval-gated or 🔒.

### B5 — Client portals, contacts, partners & referrals

**Auth model:** portal = per-contact `Contact.portalToken` (UUID, no session); `isAgentPortalView()` makes every portal write a no-op when an internal user previews; dead-round + `PORTAL_WRITE_BLOCKED_STATUSES` guards. Agency-side = `getAccessScope` + `scopeOwnershipWhere`.

**Client-side (token) writes** (`app/actions/portal.ts`, `lib/services/portal.ts`): self-confirm a milestone step (`portalCompleteMilestone` → full cascade + bilateral counterpart + client emails; six agent-only codes hard-blocked; PM6/PM9 provisional-hold) ✍; confirm a checkpoint ✍; mark step not-required/undo (whitelist) ✍; set an expected date on a pending step (snoozes agent chase) ✍; leave a chase note ✍; two-way portal messaging client→team ✍; book/record survey (PM9) + lender valuation (PM6) ✍; upload/delete/share own documents ✍; save own costs/move-info/appearance/overview-layout ✍; add own broker / update own solicitor contact ✍; give solicitor authority to exchange ✍; set profile photo ✍; dismiss welcome / PWA / push-subscribe ✍; download vCard/calendar 👁; AI "explain this email" ✍(+Claude); property switcher + telemetry/engaged-time ✍. **Reads:** full portal view (overview/progress/updates/exchange/complete), round-scoped milestone visibility.

**Agency-side** (`app/actions/contacts.ts`, `portal-invite.ts`, `transactions.ts`): add/edit/remove a contact (vendor/purchaser/solicitor/broker; dedupe; portal-eligible auto-token) ✍; generate/rotate a portal token ✍; **invite/resend client portal link** (agency-branded email) ✍; preview a client's live portal (read-only) 👁; reply to a client portal message (push or branded email) ✍; configure what clients see (agency-wide director-only + per-file key-dates override) ✍; assign solicitor firm + case handler to a tx (pair-integrity invariant; referral VAT frozen) ✍; referral records (solicitor + broker) ✍; chain-node solicitor ✍.

**Partners & referrals** (`app/agent/partners`, `app/actions/solicitors.ts`/`brokers.ts`/`professionals.ts`): manage recommended solicitors (global `SolicitorFirm`/`SolicitorContact`, shared) ✍ director/admin; preferred broker (per-agency `BrokerFirm`, fee + VAT treatment) ✍ director/admin; agency-private firm notes ✍; add broker for a sale ✍ any agent; referral income/exchange stats 👁 **director/admin-only**.

**MCP coverage of B5 (preview):** contacts **read** ◑ (`get_sale_contacts` minimised, no raw details) — **no contact create/edit/remove**, no solicitor/broker assignment, no partners read/write, no referral-income read. **Portal management ✖ absent**: no portal-invite/resend, no portal-display config read, no "has the client engaged / self-confirmed / messaged" read (the richest client-signal surface in the app — `PortalVisit`, `PortalMessage`, engaged-time, expected-date, chase-note — is entirely invisible to MCP today; `get_sale_activity` sees logged comms but not portal engagement signals). Client-side portal writes are 🔒 (they are the *client's* actions, not the agent's — never an MCP target). **High-value safe gaps:** portal-invite/resend (⚜ a natural ⚙ approval-gated client-facing write, exactly the email story MCP already solved), portal-engagement read (👁), contact detail read + solicitor-assignment (⚙).

### B6 — Team, settings, communication preferences, notifications, roles, assignment/delegation

Two settings surfaces in `AccountShell`: **agency** (`app/(account)/agent/account/*`, director/negotiator) and **external-business** (`app/(business-settings)/agent/settings/*` + `/agent/team`, business owner/member, `progressionBusinessesEnabled`). Internal TSP staff manage via Command Centre.

**Team (agency)** — `app/api/agent/team/*`, `app/actions/invite-negotiator.ts`/`invite-director.ts`/`join-requests.ts`; all **director-only**, agency-scoped: list team 👁; invite negotiator ✍ (move-invite path if email exists); invite director/co-director ✍; resend ✍; cancel invite ✍; toggle member "see all files" (`canViewAllFiles`) ✍; edit member name/title/mobile ✍ (email+role locked); member photo up/remove ✍; remove member ✍ (soft: role→viewer, `sessionVersion++` kills session); reinstate ✍; approve/decline join request ✍; edit agency name/logo/tile colour ✍. **Team (external-business)** — `app/actions/progression-clients.ts`, owner-only: set member see-all ✍; invite/remove/cancel/reinstate/resend ✍ (remove unassigns their files).

**Assignment & delegation** — `app/actions/transactions.ts`: two ownership fields — `agentUserId` (agency owner) and `assignedUserId` (progressor). `reassignAgentAction` ✍ (director, or negotiator if `inHouseProgressionEnabled`; same-agency target). `assignUserAction` ✍ (TSP admin/founder any file; external-biz owner own book; in-house agency user) — strong cross-tenant guard; notifies assignee (push `fileAssigned`). Assign at creation + at Migrate-Sale import ✍. Default file-view mode pref ✍. **`User.isInHouseProgressor` pool membership + `Agency.inHouseProgressionEnabled` are set from the Command Centre, not agency-self-serve.**

**Communication preferences** — `app/actions/automation.ts`: 5-toggle chase grid → 6 `Agency` flags (`saveAgentChasePrefsAction`, director) ✍; per-milestone chase cadence (`AgencyChaseRuleOverride`, self-managed only) ✍; weekly-client-update / enquiry-auto-chase / chain-neighbour toggles ✍; solicitor chase cadence (**global singleton** `SolicitorChaseSettings` — a director edits a platform-wide default) ✍; business chase policy (owner) ✍. **Per-file email suppression (any agent on the file, `scopeOwnershipWhere`-gated):** pause/resume client emails (file-wide master); 4-way audience pause (seller/buyer/seller-firm/buyer-firm); per-contact pause; per-contact step-confirm pause; enquiry-chase pause; put-file-on-hold / reactivate / extend-hold ✍. Email wording/branding/sender: milestone step-wording overrides, automated-email editor, branding studio, queued-email subject/body edit (`updateEmailPayload`, scope-gated, pending CLIENT_CHASE/MILESTONE_CONFIRMATION only), per-member sending address ✍ (director/owner mostly).

**Client-portal defaults (director)** — `app/actions/portal-display.ts`: show/hide key-dates/costs/progress/welcome-sheet, auto-invite-on-add, AI explain-email, per-file key-dates override ✍.

**Notifications** — `app/actions/agent-preferences.ts`, `lib/agent/notification-prefs.ts`: toggle an email notification (digest/weekly-brief/client-confirmation/chain/appointment) ✍; toggle a push notification (8 `PushKey`s) ✍; register/remove push device ✍; send test push ✍; retention opt-out ✍; silenced-files list/manage 👁✍; **in-app bell feed + unread count** (`GET /api/agent/notifications`, visibility-scoped) 👁; mark bell read / what's-new-seen ✍. System notifications via `createNotification` (`lib/services/notifications.ts`).

**Security/profile (self, both roles)** — change password, TOTP 2FA, sessions, profile fields, signature, voice profile, data export + account delete, theme/appearance prefs.

**MCP coverage of B6 (preview):** **almost entirely ✖ absent.** Team management, assignment/delegation, communication preferences, portal defaults, notification prefs are all un-exposed. The highest-value *safe reads* are: **in-app bell/notification feed** (👁, user-scoped — a natural "what needs my attention" read) and **current communication-preference state** (👁 — "is chasing on for this agency / is this file paused"). Assignment (`assignUserAction`) is a plausible **approval-gated write** (assign a file to a named progressor) given its strong existing cross-tenant guard. Per-file pause/hold is a plausible ◇/⚙ write. Team CRUD, role changes, billing, 2FA, account delete = 🔒 human-only. Note: changing a global solicitor-cadence singleton from a director context is a pre-existing tenancy smell to avoid amplifying via MCP.

### B7 — Prospects, reporting/analytics, billing & subscriptions

**Headline:** Prospects + all AI outreach are **Command-Centre / superadmin-only** (`app/command/(protected)/prospects`, `.../ai-outreach`; `lib/command/prospects.ts`, `lib/prospects/*`, `lib/outreach/*`; every action `requireSuperAdmin`). **No agency user can see or run them** — so they are **out of scope for an agency-facing MCP** (🔒 platform-internal; real outbound marketing email + AI spend). The agency-facing pre-sale workflow is simply **"add a new sale"** (`app/agent/transactions/new`, `quick-add`, `[id]/setup`) — a tenant-scoped ✍ write that, for an external-business file, stamps the £5 TSP per-sale charge at add-time (`createTransaction` → `businessPerSaleChargedAt`). The agency-facing Progressor Network marketplace exists but is founder-email-gated (dark).

**Reporting/analytics (agency-facing):**
- Analytics page (`app/agent/analytics/page.tsx`; `lib/services/analytics.ts`) 👁 — pipeline value, our-fees/agent-fees, avg days to exchange, monthly volume, progressor leaderboard, conversion, files-at-risk, solicitor/referral/broker stats. Tenant-scoped via `resolveAgentVisibility`/`buildTxWhere`; leaderboard + `?user=` drill-down director-only.
- CSV export (`app/api/agent/analytics-export` — director-only 403 gate) 👁.
- Weekly brief email (`lib/services/agent-weekly-brief.ts` + cron) — outbound digest to director+negotiator, per-user opt-out ✍(email).
- Hub / morning digest / work-queue / risk scoring (`lib/services/agent.ts`, `morning-digest.ts`, `work-queue*.ts`, `risk.ts`) 👁 — adjacent agency-facing reads.
- Platform insights/forecasting/revenue (`app/command/.../insights|growth|forecasting|money|revenue`; `lib/command/insights/*`, `lib/services/insight/weekly-review.ts`) are **superadmin-only** 🔒.

**Billing (three flows per PRODUCT_TRUTH §2):**
- **Flow 1 agency→TSP** — Director Billing tab (`app/(account)/agent/account/billing/page.tsx`, director-only) 👁: live building invoice (`lib/billing/running-total.ts`), invoice history, payment-method capture (Stripe Elements ✍ real), plan/terms ack, payment-block banner. Exchange stamp `lib/services/billing-trigger.ts` (`maybeStampExchange` on VM19/PM26) ✍. Accrual→issuance→Stripe crons (`lib/billing/accrual.ts`, `issuance.ts`; **auto-issue DARK**). Webhook + dunning (`stripe-webhook.ts`, `payment-block.ts`) can **block new file creation** in arrears.
- **Flow 2 external-biz→TSP** (£59 base + £39 seat + £5/sale) — platform cron `business-billing` + `lib/progression/business-stripe.ts` (`PROGRESSION_BILLING_COLLECT` **on** in prod, real money); config in CC; owner sees a first-charge preview in the client page.
- **Flow 3 external-biz→client-agency** — business-owner surface in the agent app (`app/agent/clients/[agencyId]/page.tsx`, owner-only, `progressionBusinessesEnabled`); issue invoices + PDF (`lib/progression/business-client-invoice.ts`, `client-fees.ts`, cron) ✍ — the business's own rate card, not TSP money.

**MCP coverage of B7 (preview):** `get_pipeline_overview` already gives agency-scoped pipeline reporting via the connector ✅. Everything else is **✖ absent**: analytics reads, weekly-brief-equivalent summarisation, billing/fee visibility (an agency director asking "what will I owe this month / is my card ok / am I payment-blocked" has no MCP read). Prospects/outreach = 🔒 (platform-only, exclude). Billing **writes** (card capture, issuing invoices, stamping exchange) = 🔒 should stay human/Stripe-controlled. **Billing READ is a clean, safe gap** worth surfacing (director-scoped, read-only).

---

## Part C — MCP coverage matrix

Per capability cluster: **Read** = can the connected AI see it as structured fact; **Write** = can it perform/modify it (with the appropriate gate). ✅ complete · ◑ partial · ✖ absent · 🔒 should stay human/out-of-scope.

| # | Capability cluster | Canonical service | Read | Write | Notes |
|---|---|---|---|---|---|
| 1 | Sales list / pipeline triage | `transactions.ts`, `hub.ts`, pipeline | ✅ | — | `list_sales`, `get_pipeline_overview` |
| 2 | One-sale overview / details | `file-page-context.ts`, `agent.ts` | ✅ | — | `get_sale_details` |
| 3 | Milestone checklist (both sides) | `milestones.ts` | ✅ | — | `get_sale_milestones` |
| 4 | Milestone **confirm** | `completeMilestone` | ✅ | ✅ ⚙ | `confirm_milestone`, evidence-aware |
| 5 | Milestone **reverse / undo / not-required / reconcile** | `reverseMilestoneWithCascade`, `getUndoImpact`, `markNotRequiredWithCascade`, reconcile | ✖ | ✖ | real reversals/cascades — needed for honest correction |
| 6 | Survey / valuation **booking** (PM6/PM9) | `survey-booking.ts`, booking-confirmation | ✖ | ✖ | confirm booking, change date, release provisional |
| 7 | "Expected date" (client speculation, re-anchors chase) | `milestones.ts` | ◑ | ✖ | visible only inside milestone read |
| 8 | **Checkpoints** (create/confirm/nudge/archive) | `checkpoints.ts` | ✖ | ✖ | whole surface absent |
| 9 | Agent-app **to-dos / ManualTask** | `manual-tasks.ts` | ◑ | ◑ | create/complete/amend/reschedule/snooze ✅; **no assign, no delete, no reliable list-back** |
| 10 | **Chase engine** (advance / snooze / escalate / pause / chase-now) | `reminders.ts`, `client-chase-cron.ts` | ◑ | ✖ | history visible via `get_sale_tasks`; cannot advance/record/snooze a chase — the product's core loop |
| 11 | Tasks/reminders/chase **read** | `reminders.ts` | ✅ | — | `get_sale_tasks` |
| 12 | Comms & note **history** | `comms.ts` | ✅ | ◑ | `get_sale_activity`; note-write via `add_sale_note` lacks audience/edit/delete/react/thread |
| 13 | Outbound **client email** | `email.ts`, mcp comms | — | ✅ ⚙ | `prepare/preview/send_email`, intercepted on staging |
| 14 | **Enquiries** (triage / movement / raise / satisfy / chase) | `enquiries.ts`, `lib/enquiries/*` | ✖ | ✖ | whole surface absent |
| 15 | **Documents** (list / read / upload / share) | `transaction-documents.ts` | ✖ | ✖ | whole surface absent |
| 16 | **Inbound correspondence** (search / open as evidence) | `canonical-correspondence.ts` | ✅ | — | `search_inbound_correspondence`, `get_correspondence` (D1/D2) |
| 17 | Inbound "needs filing" tray | `pending-inbound.ts` | ✖ | ✖ | |
| 18 | Chain **shared structure** read | `chains.ts` | ◑ | — | `get_chain_status`; no "my chains / check-ins workspace" structural list |
| 19 | Chain **structure writes** (create/add/move/stub/invite/claim/withdrawal) | `chains.ts`, `invite.ts`, `withdrawal.ts` | — | ✖ | **invite-a-neighbour** is the standout gap (external, agency-branded email) |
| 20 | Chain **private intel** (read + 7 writes) | `chain-intel.ts` | ✅ | ✅ ◇ | best-covered write surface; evidence-aware |
| 21 | Exchange-readiness / completion confirm | `milestones.ts`, `completions.ts`, `exchange-day.ts` | ◑ | ◑ | reachable via `confirm_milestone` only; no exchange-day/ready-override/reconciliation-sweep tool |
| 22 | **Contacts** (read / create / edit / assign solicitor) | `contacts.ts`, `transactions.ts` | ◑ | ✖ | `get_sale_contacts` minimised read only |
| 23 | **Client portal** mgmt (invite / resend / display config) | `portal-invite.ts`, `portal-display.ts` | ✖ | ✖ | portal-invite is a natural ⚙ email write |
| 24 | **Client portal engagement** read (visits / messages / engaged-time / expected-date / chase-note) | `portal.ts`, `portal-events.ts`, `portal-messages.ts` | ✖ | — | richest client-signal surface, invisible to MCP |
| 25 | Portal messaging (team→client reply) | `portal-messages.ts` | ✖ | ✖ | |
| 26 | **Partners / referrals** (solicitors / brokers / income) | `solicitors.ts`, `brokers.ts`, `analytics.ts` | ✖ | ✖ | director/admin income is sensitive |
| 27 | **Team** mgmt (invite / remove / roles / see-all) | `app/api/agent/team/*`, progression-clients | ✖ | 🔒 | human-only |
| 28 | **Assignment / delegation** (agent owner / progressor) | `transactions.ts` | ✖ | ✖ (⚙ candidate) | strong existing cross-tenant guard |
| 29 | **Communication preferences** (chase toggles / cadence / pause / hold) | `automation.ts`, `agent-chase-prefs.ts` | ✖ | ✖ | per-file pause/hold is a plausible ◇ |
| 30 | Portal display / client-visibility config | `portal-display.ts` | ✖ | ✖ | |
| 31 | **Notifications** (bell feed / prefs / push) | `notifications.ts`, `notification-prefs.ts` | ✖ | ✖ | bell feed is a natural read |
| 32 | File-level edits (status / dates / price / details / photo) | `transactions.ts` | ✖ | ✖ (mixed ⚙/🔒) | status/date/detail ⚙; service-type/fee/relist 🔒 |
| 33 | **Reporting / analytics** (pipeline/fees/at-risk/weekly-brief) | `analytics.ts`, `agent-weekly-brief.ts` | ◑ | — | partial via `get_pipeline_overview`; no fee/at-risk/brief read |
| 34 | **Billing visibility** (running total / card / payment-block / invoices) | `running-total.ts`, `stripe.ts` | ✖ | 🔒 | read is a clean safe gap; writes stay Stripe/human |
| 35 | **Prospects / outreach** | `lib/command/prospects`, `lib/outreach/*` | 🔒 | 🔒 | superadmin-only; out of scope for an agency connector |
| 36 | **Sticky notes / Focus / Boardwalk To Do** | `sticky-notes.ts`, `focus.ts`, `lib/todo/*` | ✖ | ✖ | Boardwalk is a separate product/auth — out of scope |

**Summary:** MCP today is **read-strong, write-narrow**. Reads: pipeline, one-sale detail, milestones, activity, tasks, chain status, private chain intel, inbound correspondence — ✅. The large **read** holes are enquiries, documents, portal engagement, notifications, analytics/fees, named attention-lenses, risk. Writes: milestone confirm (⚙), email (⚙), notes, manual tasks, and the full private-chain-intel set (◇). The large **write** holes are the entire chase loop, checkpoints, enquiries, documents, contacts, portal-invite, assignment, and file-level edits — many of which are reversible/internal and would be safe, approval-gated or ◇ additions reusing existing canonical services.

## Part D — Prioritised gap analysis

Ranked by **(value to an AI progression assistant) × (safety / reuse) ÷ (effort & risk)**. Each reuses an existing canonical service — no new business logic unless flagged.

**Tier 0 — highest value, lowest risk, pure reuse (reads + reversible/internal writes):**
1. **Chase-loop writes** — advance a chase / record a manual chase / snooze / "chase now" via `applyChaseToTask`, `snoozeReminderLog`. The product's core loop; today MCP can email but can't *record the chase*. Reversible, internal, audited. (⚙ for chase-now-with-send; ◇ for record/snooze.) *Pairs directly with the D1/D2 inbound-evidence work: "the solicitor replied, mark the chase done."*
2. **Checkpoints read + confirm** — `listCheckpoints`, `confirmCheckpoint`. Bounded, in-app-notification-only (no external email), reversible. A coherent standalone capability.
3. **Enquiries read** — `getOpenEnquiries`, `getEnquiryHistory`. The enquiries tracker is a core progression surface wholly invisible to the AI. Read-only first.
4. **Portal-engagement read** — has the client visited / messaged / set an expected date / gone quiet (`portal.ts`, `portal-events.ts`, `portal-messages.ts`). The single richest client-signal surface, currently dark to MCP.
5. **Named attention-lenses read** — gone-quiet / no-comms / no-solicitor / exchanging-this-week / at-risk (`hub.ts`, `work-queue.ts`, `risk.ts`) as first-class queries, not inference.
6. **Documents read / list** — `listLiveTransactionDocuments` (+ `get_correspondence`-style "open one"). Upload is a bigger surface; read first.

**Tier 1 — high value, needs an approval story (external-facing or structural writes, reuse the D3/D4 approval pattern):**
7. **Portal invite / resend** — `sendPortalInviteByToken`. Client-facing email; exactly the approval story MCP already solved for `send_email`.
8. **Chain neighbour invite** — `sendChainInvite`. External, agency-branded email; approval-gated.
9. **Milestone reverse / undo / not-required** — honest correction of a mistaken confirm; cascades + emails → approval-gated, bound like `confirm_milestone`.
10. **Enquiries movement / raise / satisfy** — record replies, raise enquiries (PM14), satisfy (PM20) — reuses `confirmMilestoneAction`; approval-gated where it fires client email.
11. **Assignment / delegation** — assign a file to a named progressor (`assignUserAction`, strong existing guard) — approval-gated.
12. **Survey / valuation booking** — confirm/change/release (`survey-booking.ts`, `releaseProvisionalBooking`) — approval-gated where it releases held emails.

**Tier 2 — useful, lower frequency or more sensitive:**
13. Contact detail read (fuller than minimised) + solicitor assignment (⚙).
14. Per-file communication pause / hold (◇).
15. Billing visibility read (director-scoped: running total, payment-block, card-on-file) 👁.
16. Reporting/analytics read (fees, at-risk, weekly-brief equivalent) 👁.
17. Notification-bell feed read 👁.
18. Document upload ✍ (larger surface; scope carefully — MIME/size/path guards already exist).
19. Activity-note parity (audience/"who sees this", edit, thread, react) — extend `add_sale_note`.

**Tier 3 — keep human-only (🔒, document as deliberately excluded):**
Team management + role changes; billing writes (card capture, invoice issue, exchange billing stamp); service-type switch; fee/referral edits; relist/withdraw/resume; 2FA/account delete; prospects + AI outreach (superadmin, real marketing email); client-side portal actions (they are the *client's*, never the agent's); Boardwalk To Do (separate product/auth); global solicitor-cadence singleton (pre-existing tenancy smell — do not amplify).

## Part E — Security, permissions & approval considerations

- **Every new read** must go through the restricted `tsp_mcp` role and the resolved `AccessScope` (`scope*Where`), exactly as the current reads do — never a privileged client, never an ad-hoc `agencyId` filter (Law 7). The five scope shapes (agency / business / assigned / all / platform) must be honoured; internal-staff (`agencyId=null`) paths must use the helper.
- **Approval-gating rule of thumb:** a write is **⚙ approval-gated** if it (a) sends an external communication, (b) moves money / billing state, (c) changes legal/transaction state a client relies on (milestone confirm, exchange, completion, status), or (d) is hard to reverse. It can be **◇ approval-free** only if it is private, internal, reversible, and has no external/billing/cross-agency effect — the exact test already applied to the chain-intel + note + manual-task writes. Chase record/snooze, checkpoint confirm, per-file pause, sticky notes, expected-date all pass the ◇ test; portal/chain invites, milestone reverse, enquiry-satisfy, assignment, booking-release are ⚙.
- **Reuse the D3/D4 binding pattern** for any new ⚙ write: mint a bound, persistent, human-confirmed approval; re-validate server-side at execute; bind the inbound evidence (`correspondenceRef`) where the action is evidenced by correspondence. Never let the AI approve its own action.
- **Tenancy sub-scopes to respect:** chain private-intel `sideKey` walls; portal token-auth is the *client's* identity (never an MCP actor); external-progression-business `business` scope bounded to its own book; director-only surfaces (analytics income, portal display config, team, billing) must refuse non-directors; `commandDb`/superadmin surfaces (prospects, insights) must stay out of the agency connector entirely.
- **Untrusted-content discipline** (already applied to `get_correspondence`) extends to any new read that returns client/third-party text (portal messages, enquiry notes, documents): data, never instructions.
- **Audit completeness:** fix the §14 discrepancy (milestone-confirm path writes no `McpIntegrationAudit` row) as part of any confirm-path extension, so every MCP action — read or write — leaves a resolvable audit trail.
- **Delivery honesty:** keep the staging interception + "accepted ≠ delivered" semantics for every new external-comms write (portal invite, chain invite, enquiry chase).

## Part F — Cross-functional intelligence opportunities

Not "one tool per button" — coherent capabilities that COMBINE existing canonical services the UI keeps separate. Each reuses services; none needs a new data model.

1. **Evidence-to-action close-the-loop (extends D1–D4).** Inbound email → interpret → not just confirm a milestone, but *also* record the matching chase as done (`applyChaseToTask`), satisfy the enquiry (`markEnquiriesSatisfiedAction`), and set the expected date — one evidenced workflow across correspondence + chase + enquiries + milestones. Today each is a separate surface; the AI already reads the evidence (D2).
2. **Portal-signal-aware chasing.** Combine portal engagement (visited / went quiet / set expected date / messaged — `portal-events.ts`) with the chase engine (`reminders.ts`) so the AI can answer "who has gone quiet AND is overdue a chase?" and act (snooze if the client set a date, escalate if silent 14 days) — reusing the exact logic `client-chase-cron.ts` already encodes, but on demand and explainable.
3. **Chain-aware readiness triage.** Combine `get_chain_status` + private check-ins (`chain-intel.ts`) + exchange-readiness (`exchange-day.ts`) + milestone blockers so the AI can answer "which of my chains are one step from exchange, and what's the single blocker on each?" — stitching the push-to-exchange workspace that exists in UI but has no MCP read.
4. **Correspondence-to-contact reconciliation.** Combine inbound matching (`match.ts`) + contacts (`contacts.ts`) + "needs filing" tray (`pending-inbound.ts`) so the AI can propose filing an unplaced email against the right file/contact — surfacing, with human confirm, work the matcher is unsure about.
5. **Weekly-brief-on-demand.** Reuse `agent-weekly-brief.ts` + `risk.ts` + `analytics.ts` so the AI can generate the honest per-file state digest for any window/subset on request, rather than only the Monday cron email.
6. **Checkpoint + milestone dependency reasoning.** Combine checkpoints (exchange-gate blockers) + milestone prerequisites so "what is actually stopping this sale exchanging?" returns the real gate (a blocking checkpoint, an unmet prerequisite, an outstanding enquiry) rather than a guess.

Distinction the founder asked for, applied to the above: (1)(3)(6) are **combine existing** opportunities; the *missing-access* and *incomplete-access* gaps are catalogued in Parts C/D; **genuine new business logic** is NOT required for any Tier-0/1 item (all reuse canonical services) — the only place new logic would appear is if we wanted AI-authored *proposals* beyond what a service already computes, which should stay out of scope until reviewed.

## Part G — Recommended implementation workstreams & dependencies

Sequenced so each is a whole, independently shippable increment that reuses a canonical service and clears the existing acceptance bar (automated verify on the restricted role → native acceptance → independent persistence check), mirroring D1–D4.

- **WS-A — Read breadth (Tier 0 reads).** Enquiries read, portal-engagement read, named attention-lenses, risk score, documents list, checkpoints read. No writes, no approval. Unlocks opportunities F2/F3/F6. *Depends on: nothing.* Lowest risk; do first.
- **WS-B — Chase-loop writes.** Advance/record/snooze/chase-now. ◇ for internal record/snooze, ⚙ for chase-now-with-send. *Depends on: WS-A (chase read) + the existing approval pattern.* Highest product value; pairs with D1–D4 evidence.
- **WS-C — Checkpoints confirm + enquiries movement.** Checkpoint confirm (◇), enquiry replies/raise/satisfy (⚙ where client email). *Depends on: WS-A reads.*
- **WS-D — Client-facing invites (approval-gated).** Portal invite/resend + chain neighbour invite — reuse `send_email`'s approval + delivery-interception story. *Depends on: nothing new; reuses comms approval infra.*
- **WS-E — Honest correction.** Milestone reverse / undo / not-required, survey-booking confirm/change/release — ⚙, bound like `confirm_milestone`. *Depends on: the confirm approval infra + the §14 audit fix.*
- **WS-F — Assignment & file-level ⚙ edits.** Assign-to-progressor, status change, date overrides, suppress-portal-confirm. *Depends on: approval infra; careful tenancy review (reuses `assignUserAction` guard).*
- **WS-G — Visibility reads.** Billing-visibility read, analytics/fees read, notification-bell read, contact-detail read. Director-scoped where sensitive. *Depends on: nothing; low risk, medium value.*
- **Cross-cutting (do within WS-B/E):** close the §14 audit-trail gap so every MCP action resolves an `McpIntegrationAudit` row; and carry the Batch-1/2/3 remediation items (doc 27 §13) — several (inbound sender/recipient labelling, ledger read tool, dedup chronology safeguard) are prerequisites for trustworthy cross-functional workflows (F1/F4).

**Review gate:** this backlog is for founder review and prioritisation. Nothing in WS-A…G is to be built until reviewed (per [25 §16](25-forward-roadmap.md) and the standing D-arc discipline).

## Part H — Areas that could not be conclusively investigated

- **Platform-default `ReminderRule` edit write-path** — a CC RulesView UI exists but no `reminderRule.update/upsert` was found in app/lib; may be seed/migration-only or an unwired admin action.
- **Boardwalk To Do** full parity was catalogued but treated as **out of scope** (separate `FormTenantUser` auth, not the TSP connector's identity) — confirm that exclusion is intended.
- **QuoteRequest referral-send lifecycle** (how a client is actively referred to a broker/solicitor; where `status` becomes `won`/`referred` outside `applySurveyBooking`) — read-side confirmed; full send path not isolated (a sub-investigation did not return).
- **Document delete/unshare** — only `source:"mos"` bulk delete during MoS re-import was found; no per-document user-facing delete/unshare located (appears to be a genuine product lifecycle gap, not just an MCP gap).
- **In-house pool writers** — `User.isInHouseProgressor` / `Agency.inHouseProgressionEnabled` are read everywhere but appear to be set from the Command Centre; no agency-self-serve writer found.
- **Per-tab control-by-control inventory** inside `hub-view.tsx` and each file-tab panel component (`StepsPanel`, `ActivityPanel`, `ChainAwareSidebar`, `DocumentsPanel`, etc.) — routes + services verified first-hand; not every button/modal within each panel was enumerated.
- **Pipeline-board drag/drop** — whether stage changes write back or are display-only was not traced to a write action.
- **Live feature-flag states** (e.g. `OUTLOOK_SEND_ENABLED`, `EMAIL_AI_READ_ENABLED`, `BILLING_AUTO_ISSUE_ENABLED`, MCP per-agency enablement) live in Vercel, not the repo — not verified here.
- **MCP canonical-vs-synthetic wiring in production** (`comms-tools.ts` synthetic vs `comms-tools-canonical.ts`) was not fully traced through `lib/mcp/http/server.ts` for every tool.

---

*End of audit. Investigation + documentation only; no capability herein is implemented or approved for implementation. For founder review and prioritisation per [25 §16](25-forward-roadmap.md).*
