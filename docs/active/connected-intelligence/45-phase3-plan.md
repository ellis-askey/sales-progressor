# Phase 3 — implementation plan (APPROVED + amendments — implementation authorised 2026-12-05)

> **Status 2026-12-05:** reviewed and **approved with amendments**; **local implementation authorised**
> (Batches 3A→3E in order). Permitted: local implementation, isolated tests, documentation, file-scoped
> local commits. **No pushes, deployments, staging mutations or production changes.** One consolidated
> staging deployment at phase end, subject to separate authorisation. Proceed between batches without
> routine approval while the agreed acceptance criteria pass; stop only for a genuine security,
> architectural, commercial or canonical-behaviour decision outside the approved scope (§12).
>
> The six founder decisions and the required amendments are folded in throughout and summarised in §12.
> Phase 2 formal closure remains **separately outstanding** — do not repeat Phase 2 acceptance, and do not
> let Phase 3 changes obscure its remaining verification (next consolidated staging deploy + re-verify +
> UI running-app regression; response-accuracy corrections committed in `948bf61c`). The current
> deployment blocker (unrelated committed `/dev` work) is handled separately and is **not** in scope.
> Preserve unrelated work from other sessions (file-scoped commits only).

Phase 3 = **Transaction & relationship management**: the capability to stand a sale up and manage the
relationships around it through the connector. Phase 1 made the book readable; Phase 2 made the daily
operational loop operable; Phase 3 adds the *structural* writes — creating sales, managing contacts and
professionals, assigning files, building chain structure, and the external invitations that pull the
other parties in. Authoritative scope: roadmap [`29-mcp-capability-roadmap.md`](29-mcp-capability-roadmap.md)
**Part 8 Phase 3** (= doc 28 WS-D + WS-F), backed by Part 4 (lifecycle completeness), Part 5 (action
classification), Part 6 (tool families), Part 9 (security + acceptance). Phase-2 plan [`41`](41-phase2-plan.md)
and closure [`43`](43-phase2-implementation-report.md) are the pattern and the lessons.

Cadence unchanged ([[feedback_phase_deploy_cadence]]): local implementation + per-batch verification +
file-scoped commits; **one** consolidated staging deployment for the whole phase; RLS / privileged-bridge
isolation prepared and proven in the embedded-postgres harness, not against staging.

---

## 0. The dominant implementation reality (read first)

Unlike Phases 1–2, **most Phase-3 write logic lives in the server *actions*, not in reusable services.**
The validation, de-duplication, readiness gates, ownership resolution and orchestration that make a write
*canonical* begin with `requireSession()` and cannot be called from the MCP actor path as they stand:

| Surface | Where the canonical logic lives | Reuse readiness |
|---|---|---|
| **Sale creation** | `createTransactionImpl` (`app/actions/transactions.ts:168`, ~680 lines) — dedupe, readiness gates, ownership resolution, MOS auto-confirm, milestone init, reminder seed, chain seed, billing gates. The thin `createTransaction` *service* (`lib/services/transactions.ts:1108`) does **none** of that. | **Needs extract-service-from-action** (highest blast radius in the app) |
| **Chain structure** | `lib/services/chains.ts` functions take `userId` directly; validation + permission (`canManageChain`/`canManageStub`) live in the `/api/chains/*` routes | **Needs extract-service-from-action** (like chain-intel C3) |
| **File assignment** | `assignUserAction` / `reassignAgentAction` (`app/actions/transactions.ts`) — session-based, with the strong cross-business + role guards inline | **Needs extract or a verified actor wrapper** |
| **Contacts** | `createContact(input, scope)` service **already takes `AccessScope`** (`lib/services/contacts.ts:40`); dedupe (`findContactConflict`) + round-stamping live in the action | **Half-ready** — reuse the service, replicate dedupe via the shared `lib/contacts/dedupe.ts` helper (not a re-implementation) |
| **Solicitor / broker assign** | `saveSolicitorsAction` / `saveBrokerReferralAction` (actions) — handler-required invariant + progressor fee-write guard inline | **Needs extract or a verified actor wrapper** |
| **Invitations** | `sendPortalInviteByToken` (`lib/services/portal-invite.ts:21`) and `sendChainInvite` (`lib/chain/invite.ts:43`) are **already services** (shared choke points) | **Ready** — wrap with the `send_email` approval + intercept story |

**Consequence for the plan:** Phase 3 is dominated by *behaviour-preserving extraction of live,
high-consequence code*, proven against native parity — exactly the chain-intel C3 pattern, but on the
new-sale flow (the single most-used action in the product). This is the phase's principal risk and is why
sale-creation is sequenced last, in its own heaviest-verified batch, and why the **mandatory
running-application regression** (Phase-2 §8.5 lesson) is non-negotiable here. We do **not** re-implement
any of this logic in a parallel MCP path (Law 7 / founder directive); we move it verbatim into a service
that both the existing action (session→actor) and the MCP bridge (MCP actor→actor) call.

---

## 1. Capability reconciliation (every Phase-3 item, code-grounded)

Status key — native: ✓ supported / ✗ gap. Class: **A** human-only · **B** deferred (safeguards absent) ·
**C** approval-gated · **D** explicit-instruction internal.

| Capability | Native canonical reuse | MCP today | Proposed tool(s) | Class |
|---|---|---|---|---|
| **Create a sale** | `createTransactionImpl` → `createTransaction` + `initializeMilestoneCompletions` + `createInitialRemindersInline` + contacts + chain seed | ✗ | `preview_create_sale` → `create_sale` | **C** (+ mandatory duplicate preview) |
| **Duplicate-sale prevention** | inline dedupe `app/actions/transactions.ts:509-571` (per-agency, normalised address, returns `{duplicate, relistable}`) | ✗ | folded into `preview_create_sale` | — |
| **Relist (add buyer round)** | relist path + `attachRelistMosAction` | ✗ | **Phase 4** — preview may flag `relistable`, must NOT relist | — |
| **MOS ingestion** | parse = `app/api/agent/memo-parse` (AI, UI-only, pre-fill); store+auto-confirm VM2/PM2 inside create | ✗ | structured-field path in `create_sale` only; stored-PDF + auto-confirm **deferred** (§12.3) | C |
| **Contact create** | `createContact(input, scope)` + `findContactConflict` dedupe | ✗ | `manage_contact action:create` | **D** (recommended) |
| **Contact edit (name/phone/email)** | `updateContactAction` (no token rotation; redirects future comms) | ✗ | `manage_contact action:edit` | **C** (recommended) |
| **Portal token reissue** | `reissuePortalTokenAction` (rotates, invalidates old link) | ✗ | `manage_contact action:reissue_portal_link` | C |
| **Solicitor firm+handler assign** | `saveSolicitorsAction` (handler-required invariant) | read-only (presence; Phase-2 Part 1) | `assign_solicitor` | **C** |
| **Broker assign** | `saveBrokerReferralAction` (progressor fee-write guard) | ✗ | `assign_broker` | **C** (money-adjacent) |
| **File owner reassign** | `reassignAgentAction` (`agentUserId`, director-only) | ✗ | `assign_file action:owner` | **C** |
| **Progressor assign** | `assignUserAction` (`assignedUserId`, cross-business guard, push) | ✗ | `assign_file action:progressor` | **C** |
| **Chain create / add node / branch / edit-stub / insert-or-move within a wholly-unclaimed structure** | `createChainV2`, `addChainLink`, `addAboveLink`, `insertLinkAdjacent`, `addChainBranch` (max 3), `moveChainLinkAdjacent` (locked once claimed), `updateChainLinkStub` | private-intel writes only (C1–C3) | `manage_chain_structure` (action discriminator) | **D** (no external comms; unclaimed-only; subject to canonical permissions) |
| **Chain remove node / self-link / merge / any change affecting shared-claimed structure** | `removeChainLink`, `selfLinkOwnSale` (can merge) | ✗ | `manage_chain_structure` (same family, C variants) | **C** (shared/claimed structure affects other businesses — amendment) |
| **Chain neighbour invite / resend** | `sendChainInvite` (external branded email, 60-day token, resend cap 6) | ✗ | `invite_chain_neighbour` | **C** |
| **Chain share-link mint / revoke** | share route (mints/revokes `shareToken`, no email) | ✗ | `invite_chain_neighbour action:share_link` | **C** (external capability grant) |
| **Chain claim** | `/api/claim` — the *neighbour's* own action | — | — | **A** (excluded — another party's identity) |
| **Client portal invite / resend** | `sendPortalInviteByToken`, `inviteNewClientToPortalAction`, `resendPortalInviteAction` | ✗ | `invite_to_portal` | **C** |
| **Document upload** | agent path `POST /api/transactions/[id]/documents` (signed-URL, direct-to-storage) | read metadata only (`get_documents`) | — | **B** deferred (PII + storage + no binary channel) |
| **Document delete / share (agent)** | **native PRODUCT-GAP** (only portal clients can; no agent DELETE/PATCH route) | — | — | product-gap — close in-app first (§12) |

Everything in Phase 3 reuses a canonical path. The only genuinely *new* durable additions are the
already-shipped `McpIntegrationAudit` / `McpIdempotencyKey` / `McpApproval` patterns and, where a write
touches a table the restricted role isn't granted, the **privileged app-client bridge** precedent from
chain-intel C1–C3 (Option A) — no new store, no new RLS re-implementation of business rules.

---

## 2. Per-capability detail

### 2.1 Sale creation + duplicate prevention + readiness (the hard one)

**Native (verified):** `createTransactionImpl` (`app/actions/transactions.ts:168`) is the single
orchestration. In order: session + role; ownership resolution (`effectiveAgencyId` / `assignedUserId` /
`agentUserId` / `progressionBusinessId`); solicitor-pair invariant; outsourced handover readiness
(`checkOutsourcedHandoverReadiness`); outsourcing-mix guard; **duplicate guard** (`:509-571`); contact
pairwise-conflict guard; `createTransaction` service (`lib/services/transactions.ts:1108`, which also
creates `BuyerRound` #1 and the chase-rule snapshot and applies the billing gates); then
`initializeMilestoneCompletions` (`lib/services/milestones.ts:458`, filters `RETIRED_ENQUIRY_CODES`), MOS
auto-confirm (VM2/PM2), `createInitialRemindersInline`, outsource intro email, chain seed (`createChainV2`
+ `sendChainInvite` + `selfLinkOwnSale`), setup note.

**Duplicate prevention (pay attention):** app-level only — **no DB uniqueness on address** (`PropertyTransaction`
unique keys are `replyToken` + `migrationIdempotencyKey` only). The guard normalises the address inline
(`toLowerCase().replace(/\s+/g," ").trim()`), scans the **effective agency's** `active|on_hold|withdrawn`
files, compares in memory, and **returns** `{ duplicate:"address", duplicateId, status, relistable }`
rather than throwing. The UI offers relist-vs-already-exists. **MCP must surface this as a mandatory
duplicate check in `preview_create_sale`**: if a match exists, the preview reports it and does **not**
proceed to `create_sale` without an explicit human decision. Address similarity ≠ duplicate
(Professional-Intelligence observation 2, doc 40) — the preview presents the candidate, the human decides.

**Amendment — duplicate revalidation + concurrency (founder-directed):**
- **Revalidate the duplicate scan at EXECUTION, not only at preview** — a file matching the normalised
  address may have appeared between preview and execute; the bound approval re-runs the scan inside the
  execute path and refuses (fresh approval required) if a new match appears.
- **Explicit override is separately + precisely approved** — a create-anyway decision binds the specific
  `duplicateId` it was shown into the approval; a *different* duplicate at execute invalidates it. Never
  pass `forceCreate` silently or on a generic approval.
- **Relist is Phase 4** — the `create_sale` relist *execution* variant is **removed** from Phase 3. The
  preview may **report** `relistable:true`, but Phase 3 never performs a relist (no new buyer round).
- **Concurrency investigation (do before claiming safe):** establish whether the canonical create path
  actually protects against two simultaneous creates of the same address — (a) ordinary UI + MCP racing,
  (b) two MCP creates with *different* idempotency keys (so the idempotency table does not dedup them).
  There is **no DB uniqueness on address** (only `replyToken` / `migrationIdempotencyKey`), so the
  in-memory scan is a TOCTOU window the idempotency key does **not** close. **Do not assume idempotency
  alone solves this.** If closing the gap needs a material schema/architectural change (e.g. a
  normalised-address unique index + advisory lock), **report it before implementing** — it is outside the
  approved "no schema change" scope.

**Readiness:** two notions — `checkOutsourcedHandoverReadiness` (hard gate at accept-the-file for
outsourced files: reachable both parties + tenure + purchaseType + both solicitors with named handlers)
and `getFileSetup` (informational completeness, not a gate). The preview must report what the canonical
readiness gate will require/allow for the chosen service type; it cannot bypass it.

**Billing consequence (pay attention — §12 decision 1):** creating a sale **for an external progression
business** stamps `businessPerSaleChargedAt` **at add** (TSP's £5-per-sale, `lib/services/transactions.ts:1228`)
— a real commercial event. Creating an agency self-managed / outsourced file does **not** charge at add
(the agency accrual is stamped at **exchange**, VM19/PM26, `lib/services/billing-trigger.ts:37`). Creation
is also gated by `BillingSetupRequiredError` / `BusinessPaymentBlockedError` / `assertCanCreateFile` /
held-pending-card. The MCP path inherits every gate (it calls the same code). **Decision 1 (approved):**
business creation is **included**; the preview **must disclose the £5-at-add consequence**, all canonical
billing gates are preserved, and acceptance verifies **no duplicate charge and no real staging payment**
(the stamp is a DB write, not a Stripe charge; prove it lands exactly once and no Stripe call fires).

**Reuse approach (decision 2 — approved, extraction in Batch 3E):** extract `createTransactionImpl` into
`createSaleFlow(actor, input, { approvedDuplicateId? })` in `lib/services/` as a **behaviour-preserving
verbatim move** (`requireSession()`→injected actor; the thin action stays a session→actor wrapper +
`revalidatePath`). **This is an extraction, not a rewrite** — no unrelated sale-creation logic is improved;
escalate only if a genuinely material architectural decision is forced. `create_sale` calls the same flow.

**Crash/retry (founder-directed — verify, don't assume):** creation spans many records (tx + BuyerRound +
contacts + milestones + reminders + chain + billing stamp + post-commit emails/events). The canonical path
wraps the core in one `prisma.$transaction` but seeds milestones/reminders/chain and sends emails *after*
commit. **Do not assume the whole flow is atomic or idempotent.** Trace a crash after the core commit but
before the post-commit seed, and a retry: it must not create a second file or a second £5 stamp
(idempotency key on a caller token + resolved address + agency), and must converge the seed (canonical
recovery is `recoverSaleSetupAction` — confirm the MCP retry reaches the same converged state, or report
the gap). External emails are post-commit and intercepted (held).

**Downstream:** milestones seeded, reminders seeded, possible outsource-intro email + chain-invite emails
(both external → must run under the approval/intercept story, held on staging), setup note, PostHog
events, referral-ledger dual-write, `businessPerSaleChargedAt` for a business file. All already
idempotent/guarded in the canonical path.

**Tenancy:** ownership is resolved server-side from the actor exactly as the action resolves it from the
session — agency / assigned / business / platform; `progressionBusinessId` is the access boundary;
`TSP_ONLY_TX_WHERE` keeps TSP's book walled from external businesses. The MCP actor can only create within
its own resolved scope; the tool never accepts an agency/business id from args.

### 2.2 Contacts + identity + portal access

**Native:** `createContact(input, scope)` (service, already scope-injectable) mints a `portalToken` on
every contact and sets `portalEligible`; `updateContactAction` edits name/phone/email and **never rotates
the token** (editing an email silently redirects future chase/invite/milestone emails but the existing
portal link keeps working); `reissuePortalTokenAction` is the only rotation (invalidates the old link).
Uniqueness is per-transaction via `findContactConflict` (canonical phone / lowercased email), not a DB key.

**Reuse:** `manage_contact` with `action: create | edit | reissue_portal_link`. `create`/`edit` reuse
`createContact` / the `updateContactAction` service body (dedupe via the shared `lib/contacts/dedupe.ts`
helper — not re-implemented); `reissue_portal_link` reuses `reissuePortalTokenAction`'s logic. **No email
is sent by any of these** (invite is a separate class-C tool, §2.5) — the record-vs-send split from Phase 2.

**Class (recommended, §12 decision 5):** `create` = **D** (no send, reversible, consequence stated:
"portal-eligible contact added, a portal link is minted but **not** sent"); `edit` + `reissue_portal_link`
= **C** (edit of a principal's email redirects an existing client's comms; reissue invalidates a live
link — client-relied-upon state). The roadmap groups contact edit under C; this split keeps create light
and honest while gating the identity-changing operations.

**Tenancy/audit/downstream:** contacts are scoped through the parent transaction (`scopeOwnershipWhere`);
`logActivity` note; `revalidateTx`. Email-state columns (`unsubscribedAt`, `emailBouncedAt`,
`emailsPausedAt`, `chasesPausedUntil`) govern downstream automated comms — the edit response must state
that changing an email redirects future client comms.

### 2.3 Solicitor / broker assignment

**Native:** `saveSolicitorsAction` (`app/actions/transactions.ts:2239`) writes the per-side firm+handler
FKs on `PropertyTransaction` with the **handler-required invariant** (a firm may never be attached without
a named handler on that side; clearing a firm clears its handler). `saveBrokerReferralAction` (`:2554`)
writes purchaser or vendor-onward broker FKs + the referral ledger, with a **progressor fee-write guard**
(`sales_progressor` may set broker identity but not the agency fee). Firms/handlers are directory rows
(`SolicitorFirm` global, `BrokerFirm` per-agency); assigning requires the firm+handler to exist.

**Reuse:** `assign_solicitor(saleRef, side, firmRef, handlerRef, …)` and `assign_broker(saleRef, side,
firmRef, contactRef, …)`, reusing the action service bodies (extract or verified actor wrapper). **v1
assigns EXISTING firms/handlers only**, discoverable via a read (a solicitor/broker directory read, or
extend `get_sale_contacts`); creating brand-new directory firms via MCP is deferred (§12 decision 6).

**Class: C.** Changes the chase recipient, feeds handover-readiness, and (broker) touches the referral
ledger / fee — money-adjacent. The progressor fee-write guard and the handler-required invariant must be
honoured by the MCP path (it calls the same service), and proven by negative tests.

**Downstream:** `logActivity`; referral VAT snapshot; handover-readiness recompute; broker enables advisor
chasing + lights the portal broker card. No external send at assignment time.

### 2.4 File ownership / progressor assignment

**Native (two distinct writes — pay attention):**
- `assignUserAction(transactionId, assignedUserId|null)` — sets the **in-house / SP progressor**
  (`assignedUserId`), with the strong cross-business guard (in-house assignee must share the file's agency
  + be `isInHouseProgressor`; external file → assignee's `progressionBusinessId` must match; TSP file →
  reject external-business members) and a fire-and-forget **push to the new assignee**.
- `reassignAgentAction(transactionId, newAgentUserId)` — sets the **file owner / originating client
  manager** (`agentUserId`), director-only (negotiator allowed only under in-house progression); a file
  must always have an owner.
- Both are distinct from the Phase-2 `ManualTask.assignedToId` (a *to-do* assignee — already shipped,
  class D). This is *file* delegation, the roadmap's deliberate Phase-3 separation (doc 41 §1a).

**Reuse:** `assign_file(saleRef, action: progressor | owner | unassign_progressor, userRef)`, reusing the
two action services. Discover the assignable pool via a read (reuse the canonical
`listAssignableAgentsForAgency` pattern already used by `get_sale_tasks.assignableTeammates`, scoped and
minimised; add the progressor-eligible pool for the cross-business case).

**Class: C.** Internal but high-consequence (moves a whole file's ownership/responsibility, permission- and
billing-attribution-adjacent, cross-business guarded). The push to the new assignee is internal (not
client-facing) and is **held/intercepted on staging**. Negative tests must prove the cross-business guard
refuses, and that owner-reassign refuses a non-director.

### 2.5 Invitations (portal + chain) — external comms, class C

**Native (already services):** `sendPortalInviteByToken` (`lib/services/portal-invite.ts:21`) sends a real
agency-branded portal invite to `contact.email` and records an `OutboundMessage` (subject marker "Portal
invite" is load-bearing for the "invite sent" signal); `inviteNewClientToPortalAction` adds-and-invites in
one; `resendPortalInviteAction` re-sends. `sendChainInvite` (`lib/chain/invite.ts:43`) sends an
agency-branded chain invite (60-day `inviteToken`, resend cap 6, bounce handling), branded from the
originating file's agency. The share route mints/revokes a `shareToken` (no email) for a manual claim link.

**Reuse:** `invite_to_portal(saleRef, contactRef | {name,email,role}, action: invite | resend)` and
`invite_chain_neighbour(saleRef, linkRef, action: email_invite | share_link | revoke_share)`, each reusing
the shared service choke point with the **`send_email` approval + delivery-intercept story** verbatim
(preview → bound approval → execute; held reported as held on staging). The claimable-credential
`share_link` mint is class **C** too (it grants an external party a claim path, even without an email).

**Class: C** (all). `invite_to_portal action:invite` for a *new* contact implies a `manage_contact create`
first (class D, no send) + the invite (class C) — keep them as the two distinct operations, or expose a
combined `invite_to_portal {name,email,role}` that previews both the contact-create and the send as one
class-C approval. Recommend the combined preview so the human approves the whole visible effect once.

**Tenancy/downstream:** both brand from the correct agency; both record `OutboundMessage` (sent/failed);
bounce handling intact; chain invite is scoped by `canManageStub`, portal invite by `scopeOwnershipWhere`.
Delivery honesty: accepted ≠ delivered; held ≠ sent.

### 2.6 Chain structure (claimed vs unclaimed) — class D + C, privileged bridge

**Native:** structure writes in `lib/services/chains.ts` — `createChainV2` (seeds origin as a CLAIMED node
+ above/below stubs), `addChainLink` / `addAboveLink` / `insertLinkAdjacent`, `addChainBranch`
(`MAX_ONWARD_BRANCHES = 3`), `moveChainLinkAdjacent` (**locked the moment any other party claims a node**),
`updateChainLinkStub` (converting a placeholder transfers its search fields to a chase-log entry),
`removeChainLink`, `selfLinkOwnSale` (**can merge chains**). **Adding a link never auto-sends an invite.**
Permission lives in the routes: `canManageChain` / `canManageStub`. Claimed vs unclaimed is
`ChainLink.transactionId != null` ⇒ claimed; stub data (`stubPropertyAddress/AgencyName/AgentEmail…`) on
unclaimed nodes.

**Reuse:** `manage_chain_structure(saleRef, action: create | add_node | add_branch | insert | move |
edit_stub | remove | self_link, …)`, via **extract-service-from-action** of `chains.ts` + the route-level
permission checks (verbatim move, like chain-intel C3). Isolation uses the **privileged app-client bridge**
(Option A, the C1–C3 precedent) — the restricted role has **no grant** on the chain tables and we do
**not** add one (replicating the `canManageChain`/side-key model in RLS would be a parallel implementation
of the business rules). **The privileged bridge service must INDEPENDENTLY enforce the authenticated
actor's scope, role, ownership and business boundaries** (`canManageChain`/`canManageStub` built from the
actor, not the tool args) — it must **not** rely solely on a check an MCP tool performed earlier; the
`saleRef`/`linkRef` are verified in-scope via the restricted read AND the bridge re-gates every write. No
generic privileged DB access, no silent fallback; the bridge file is a deliberate allow-list entry in
`__tests__/mcp/no-privileged-fallback.test.ts` with mandatory negative security tests.

**Class (amendment — shared/claimed structure is NOT agency-private bookkeeping):**
- **Class D** — `create` a new chain; `add_node` / `add_branch` of **unclaimed** nodes; `edit_stub` of an
  **unclaimed** stub; `insert` / `move` of **unclaimed** nodes **within an entirely unclaimed structure**
  (subject to canonical permissions). These send nothing, are reversible, and touch only the actor
  agency's own unclaimed placeholders — the chain-intel/notes/tasks test.
- **Class C** — `remove` a node; `self_link` an existing transaction; **merge** existing chains; and **any
  otherwise-permitted structural change that affects shared, claimed chain structure** (a structure that
  another participating business can see/relies on). Bound approval + consequence preview (what moves/merges/
  detaches, which neighbours are affected). `move` is still **refused with a clear reason** once another
  party has claimed ("locked because a neighbour has claimed their sale") — and because a claimed node
  makes the structure shared, a permitted move/insert touching it is class C, not D.

**Human approval never overrides a canonical permission restriction** — a class-C approval authorises a
structural change the actor is *already permitted* to make; it can never grant edit rights the
`canManageChain`/`canManageStub` gate would refuse. `edit_stub` with an agent email sets up an invite
*target* but sends nothing (the invite is the separate class-C `invite_chain_neighbour` tool).

**Tenancy (pay attention — cross-agency + private intel):** chain *structure* (positions/claim state) is
cross-agency-visible via the `mcp_chain_shared` view; chain *private intel* (steps, chase log, break-chain
stance, solicitor notes) is side-key-walled and already covered by C1–C3. A structure write under agency A
can never read or write agency B's side-key-tagged rows; `selfLinkOwnSale`/`removeChainLink` only ever
touch nodes the actor's agency may manage. "null parent never widens" (the evidence-decision model) is
unaffected — structure writes carry no evidence decision.

### 2.7 Documents + MOS

**Documents:** the agent upload path is a browser signed-URL direct-to-storage PUT
(`POST /api/transactions/[id]/documents` finalises the row) — **there is no binary channel through MCP**,
and upload is a PII + storage-quota surface (doc 29 Part 5 class **B**). Agent-side per-document
delete/share is a **native product-gap** (only portal clients can delete/unshare their own uploads; no
agent DELETE/PATCH route). **Recommendation (§12 decision 4):** defer document upload to a later phase with
a safe mint-signed-URL mechanism + PII review, and close the agent delete/share product-gap *in-app first*
before exposing any share through MCP. `get_documents` (metadata-only read) already ships.

**MOS (decision 3 — approved):** v1 = the assistant extracts the MOS fields in-conversation and creates the
sale via `create_sale`'s structured fields (reusing the exact milestone-init + readiness paths). The
stored-MOS-PDF + VM2/PM2 auto-confirm is **deferred** (needs a binary channel). **Hard rule:** the tool and
its responses must **never represent a memorandum as stored or uploaded when it has not been** — `create_sale`
from structured fields does not auto-confirm VM2/PM2 (those require the stored document in the canonical
path) and must say so; no "MOS on file" language without a real stored doc.

**Decision 4 (approved):** document upload, deletion and sharing are **deferred** — recorded for future
consideration (§13), not implemented now; the agent-side delete/share product-gap is **not** closed in this
phase. `get_documents` (metadata-only read) already ships.

---

## 3. Proposed tool families (one per lifecycle, `action` discriminator — doc 29 Part 6)

| Family | Actions | Class | Canonical reuse |
|---|---|---|---|
| `preview_create_sale` / `create_sale` | create only (no relist — Phase 4); mandatory duplicate + readiness + billing preview, revalidated at execute | **C** | `createSaleFlow` (extracted `createTransactionImpl`) |
| `manage_contact` | `create` (D) · `edit` (C) · `reissue_portal_link` (C) | D/C | `createContact` + `updateContactAction`/`reissuePortalTokenAction` services + `dedupe.ts` |
| `assign_solicitor` | assign/clear per side | **C** | `saveSolicitorsAction` service |
| `assign_broker` | assign/clear per side | **C** | `saveBrokerReferralAction` service |
| `assign_file` | `progressor` · `unassign_progressor` · `owner` | **C** | `assignUserAction` / `reassignAgentAction` services |
| `invite_to_portal` | `invite` (incl. new-contact) · `resend` | **C** | `sendPortalInviteByToken` / `inviteNewClientToPortalAction` |
| `invite_chain_neighbour` | `email_invite` · `resend` · `share_link` · `revoke_share` | **C** | `sendChainInvite` / share route |
| `manage_chain_structure` | `create` · `add_node` · `add_branch` · `edit_stub` · `insert`/`move` (unclaimed-only) = **D**; `remove` · `self_link` · merge · any change touching shared/claimed structure = **C** | **D + C** | `chains.ts` (extracted) via privileged bridge |

Net: **~8 new tools** (families, not one-per-control), consistent with doc 29 Part 6 and the ~+8–12 phase
budget. Plus the targeted **read-back / discovery** additions each write needs (§8).

---

## 4. Action classification (doc 29 Part 5) + why

**Class C — bound approval (external send OR client-relied-upon / consequential / shared-structure state):**
`create_sale` (legal entity, milestones/reminders seeded, possible external emails, business £5-at-add);
`manage_contact` `edit` + `reissue_portal_link`; `assign_solicitor`; `assign_broker`; `assign_file` (all);
`invite_to_portal`; `invite_chain_neighbour` (incl. `share_link`); **`manage_chain_structure` `remove` /
`self_link` / merge / any change affecting shared-claimed structure** (amendment). Each: preview the exact
consequence (duplicate/readiness/billing for create — see compound-approval rule below; recipient + branding
for invites; who owns/progresses + guard outcome for assign; chase-recipient change for solicitor; what
moves/merges/detaches + affected neighbours for shared-structure changes), mint a bound single-use
connection-bound approval, **re-validate the material state server-side at execute** (recipients, ownership,
charges, duplicate, consequences — a change requires a fresh approval), intercept delivery on staging and
report held-not-sent.

**Class D — explicit-instruction internal (clear instruction + stated consequence, audited, no token):**
`manage_contact create`; `manage_chain_structure` `create` / `add_node` / `add_branch` / `edit_stub` /
`insert`-or-`move` **within a wholly-unclaimed structure** (send nothing, reversible, touch only the
actor's own unclaimed placeholders). No external send, no shared-claimed-structure effect.

**Compound-approval safeguard (founder-directed):** a class-C operation that triggers external
communications (sale creation can fire an outsource-intro email **and** chain-neighbour invites) must bring
those sends **under the exact existing approval model** — the preview identifies the **actual recipients,
branding, content and consequences** of every send, and execution revalidates them. A compound operation
must never bypass the per-send approval safeguards established in Phases 0–2.

**Class A — never exposed:** chain **claim** (the neighbour's own identity/action); anything on `commandDb`;
team/role changes; billing writes (the £5 at-add is a *consequence of the canonical create path*, not an
MCP-authored billing write — MCP never writes Stripe/invoice state directly).

**Class B — deferred (safeguards absent):** document upload (PII + storage + no binary channel); new
solicitor/broker **firm** directory creation (recommend v1 assign-existing-only); the stored-MOS-PDF +
auto-confirm path. Each is a legitimate future capability, recorded here so it is not lost.

---

## 5. Suggested batches (one consolidated staging deploy at phase end)

Sequenced lowest-risk → highest-risk so the Phase-3 write pattern (D and C, and the privileged bridge) is
proven before the new-sale extraction:

- **Batch 3A — Contacts & professional assignment.** `manage_contact` (create D / edit C / reissue C),
  `assign_solicitor` (C), `assign_broker` (C). Mostly service-ready (`createContact` takes scope);
  `saveSolicitorsAction`/`saveBrokerReferralAction` need a verified actor wrapper. Proves the Phase-3
  write pattern; honours the handler-required invariant + progressor fee-write guard.
- **Batch 3B — Invitations.** `invite_to_portal` + `invite_chain_neighbour` (all C). Reuses the shipped
  `send_email` approval + intercept story on already-shared service choke points — lowest new-mechanism
  risk among the class-C work.
- **Batch 3C — Chain structure.** `manage_chain_structure` (D for unclaimed-only create/add/edit/
  insert/move; **C** for remove / self-link / merge / shared-claimed-structure changes) via the
  extract-service-from-action of `chains.ts` + privileged bridge (the C1–C3 precedent, with independent
  per-write re-gating, §7). Behaviour-preserving; the live chain UI must be regression-tested.
- **Batch 3D — File assignment.** `assign_file` (C). `assignUserAction`/`reassignAgentAction` actor
  wrapper; the cross-business guard + director-only owner-reassign proven by negative tests.
- **Batch 3E — Sale creation (highest risk, own batch).** `preview_create_sale` → `create_sale` (C,
  create only — no relist) via the behaviour-preserving `createTransactionImpl` extraction. Mandatory
  duplicate + readiness + billing preview, revalidated at execute; the concurrency investigation (§2.1)
  and crash/retry trace completed before claiming safe. Heaviest regression (the new-sale UI flow must
  behave identically). Escalate only if a genuinely material architectural decision is forced (e.g. the
  duplicate-concurrency gap needs a schema change).

Each batch: local implementation → embedded-harness + `tsc` verification → file-scoped commit. **No
standalone deploys between batches.** One consolidated staging deploy at phase end → native acceptance +
independent DB verification + the mandatory running-application regression → closure.

---

## 6. Canonical services to reuse (index — no parallel logic)

- **Sale:** `createTransactionImpl` (`app/actions/transactions.ts:168`) → extract to `createSaleFlow`;
  `createTransaction` (`lib/services/transactions.ts:1108`), `initializeMilestoneCompletions`
  (`lib/services/milestones.ts:458`), `createInitialRemindersInline`, dedupe (`:509-571`),
  `checkOutsourcedHandoverReadiness` / `solicitorPairViolation` (`lib/services/handover-readiness.ts`),
  `getFileSetup` (`lib/services/file-setup.ts:161`), billing gates (`billing-trigger.ts`,
  `transactions.ts:1228`).
- **Contacts:** `createContact` (`lib/services/contacts.ts:40`), `updateContactAction` /
  `reissuePortalTokenAction` (`app/actions/contacts.ts`), `findContactConflict` (`lib/contacts/dedupe.ts`).
- **Professionals:** `saveSolicitorsAction` (`:2239`), `saveBrokerReferralAction` (`:2554`), directory
  reads (`app/actions/solicitors.ts`, `app/actions/brokers.ts`).
- **File assignment:** `assignUserAction` (`:1877`), `reassignAgentAction` (`:1812`),
  `listAssignableAgentsForAgency`.
- **Invitations:** `sendPortalInviteByToken` (`lib/services/portal-invite.ts:21`),
  `inviteNewClientToPortalAction`/`resendPortalInviteAction` (`app/actions/portal-invite.ts`),
  `sendChainInvite` (`lib/chain/invite.ts:43`), share route.
- **Chain structure:** `lib/services/chains.ts` (`createChainV2`, `addChainLink`, `addAboveLink`,
  `insertLinkAdjacent`, `addChainBranch`, `moveChainLinkAdjacent`, `updateChainLinkStub`, `removeChainLink`,
  `selfLinkOwnSale`) → extract to `lib/services/chain-structure.ts` (ChainActor param); route gates
  `canManageChain`/`canManageStub` (`lib/chain/permissions.ts`, `lib/chain/external-scope.ts`).
- **Write/approval plumbing:** `createPersistentApproval` / `consumeAndExecute` / `consumeApprovalOnTx`
  (privileged-bridge variant for chain tables), `executeIdempotentWrite`, `recordPersistentAudit`,
  `getMcpDeliveryMode`, the `preview_* → confirm_*` two-step — the `confirm_milestone` / `send_email`
  references (§ MCP infra map).

---

## 7. Security, tenancy & audit (Law 7, non-negotiable)

- **Restricted role for reads + the writes whose tables are granted** (`Contact`, `PropertyTransaction`
  solicitor/broker FK columns, `BrokerFirm`/`BrokerContact`): resolved `AccessScope` on every call;
  `scopeOwnershipWhere` before any contact/solicitor/broker/file write; new grants are **SELECT +
  INSERT/UPDATE, never DELETE**, parent-transaction-visible `WITH CHECK`, proven permit-in-scope /
  refuse-cross-tenant / refuse-no-context in the embedded harness.
- **Restricted role wherever practical; privileged bridge only where genuinely necessary** (tables the
  restricted role isn't granted, or orchestration spanning many tables — chain structure, sale creation,
  file assignment). **Each privileged service independently enforces the authenticated actor's scope,
  role, ownership and business boundaries** (built from the actor, re-gated per write) — it must **never**
  rely solely on a check an MCP tool did earlier. **No generic privileged DB access, no silent fallback.**
  Every new bridge file is a **deliberate** allow-list entry in
  `__tests__/mcp/no-privileged-fallback.test.ts` with **mandatory negative security tests** (cross-tenant,
  cross-business, wrong-role, no-context all refused by the bridge itself).
- **Ownership boundaries (pay attention):** `progressionBusinessId` is the access wall; `TSP_ONLY_TX_WHERE`
  keeps TSP's book separate from external businesses; `assignUserAction`'s cross-business guard must refuse
  an assignee from the wrong business; owner-reassign is director-only. All server-derived, never from
  tool args.
- **Contact identity / portal access:** the MCP path mints/rotates tokens only through the canonical
  actions; editing an email never silently rotates a token; a reissue invalidates the old link and the
  response must say so.
- **Cross-agency / private-intel:** structure writes touch only nodes the actor's agency manages; side-key
  walls (C1–C3) are unchanged; `mcp_chain_shared` stays SELECT-only.
- **Audit:** every write → `McpIntegrationAudit` (attempted → completed/failed), actor + grant bound;
  `correspondenceRef` bound where a write is grounded in an inbound item (e.g. creating a sale from a MOS
  email, or assigning a solicitor named in correspondence) — recorded, never inferred.
- **Idempotency:** `McpIdempotencyKey` on every write (create-sale especially — a retry must never create
  a second file or a second £5 charge; key on a caller idempotency token + resolved address + agency).
- **Delivery honesty:** every external send (invites, create's outsource-intro/chain-invite emails) runs
  post-commit through the existing delivery mechanism, intercepted on staging, reported as held.

---

## 8. Read-back & discovery (Phase-2 lesson — tested alongside writes)

Every write needs a discover-target read and a verify-result read; add fields to existing reads rather
than new tools where possible (the Phase-2 Acceptance-A approach):

| Write | Discover target | Verify result |
|---|---|---|
| `create_sale` | `list_sales` / `search_sales` (duplicate scan), directory reads for solicitor/broker | `get_sale_details` / `get_sale_milestones` (seeded) / `get_sale_contacts` |
| `manage_contact` | `get_sale_contacts` | `get_sale_contacts` (new/edited row; portal-eligible; link state) |
| `assign_solicitor` / `assign_broker` | directory read + `get_sale_contacts` (presence) | `get_sale_contacts` (firm/handler on side) |
| `assign_file` | assignable-pool read (reuse `listAssignableAgentsForAgency`; add progressor pool) | `get_sale_details` (owner/progressor) |
| `invite_to_portal` | `get_sale_contacts` (email on file) | `get_sale_activity` (invite OutboundMessage + delivery.state) + `get_sale_contacts` |
| `invite_chain_neighbour` | `get_chain_workspace` / `get_chain_checkins` (link + stub email) | `get_chain_workspace` (invite status) |
| `manage_chain_structure` | `get_chain_workspace` / `get_chain_checkins` | `get_chain_workspace` (nodes / positions / claim state) |

Gaps to close in-batch if a field is missing (e.g. a discoverable assignable-progressor pool for
`assign_file`, chain invite-status on `get_chain_workspace`) — reuse canonical logic, minimise, no new
grant beyond what the write needs.

---

## 9. Acceptance strategy (Phase-2 lessons baked in)

**Acceptance environment resolved at the START of Phase 3 (founder-directed), not at closure:**
- **Local automated proof** is the embedded-postgres harness (`mcp:canonical-verify` + the
  `mcp:corr-action-verify` / `mcp:persist-verify` suites) — real schema + RLS + restricted role, disposable,
  no staging contact. This is where every new action variant, grant, guard and idempotency case is proven.
- **Fixtures are prepared LOCALLY** (the `acc-p3-` builder script, §10) and run against the embedded/local
  DB. **No staging fixtures are created and staging is not mutated** before separate deployment
  authorisation.
- **Safe running-application regression strategy, prepared locally now:** the local `.env` points at the
  staging pooler, so the ordinary app's email / push / payment / external side-effects are **not** behind
  the MCP intercept — driving UI write-flows against it is unsafe. **MCP interception alone is
  insufficient.** The strategy is therefore a **local app + local DB** run with external side-effects hard
  disabled (a local Postgres seeded by the fixture builder; `EMAIL_SANDBOX_MODE` / no live SendGrid/Stripe/
  push creds), established at batch start. If a safe local app+DB cannot be stood up, that is a **genuine
  blocker to report** before the phase-end regression — not something to defer to staging. **No new
  infrastructure** is introduced for this without explicit approval.

Per family, per batch, the D1–D4 bar (doc 29 Part 9):

1. **Automated — every new action variant** (`mcp:canonical-verify` extended, embedded-postgres): restricted
   role permits in-scope / refuses cross-tenant + no-context for every granted write; every class-C
   variant's approval is required + server-re-validated + single-use + connection-bound; idempotency holds
   (no double-apply — **especially no second sale / second £5 charge**); the canonical guards fire
   (handler-required invariant; progressor fee-write refusal; cross-business assign refusal; owner-reassign
   non-director refusal; chain `move` locked-once-claimed; duplicate returns a preview not a silent
   create); privileged-bridge isolation (structure writes land only under the actor's side/agency; a
   foreign node is refused) proven via the scratchpad verify pattern as C1–C3 were; the audit row resolves.
   **No action variant ships without its own case.**
2. **Fresh synthetic fixtures from the outset (Phase-2 lesson).** Extend doc 44's `acc-` discipline with a
   labelled `acc-p3-` set created via the canonical paths (§10) — created *before* implementation so
   acceptance isn't blocked on fixture reconciliation.
3. **Native end-to-end, both paths.** Class D: add a contact (no send), build/move/remove chain structure,
   self-link (merge disclosed) — asserting no external send. Class C: create a sale (duplicate preview →
   decision → create, billing consequence disclosed), edit a contact, assign a solicitor + broker, assign
   a file (guard outcomes correct), portal invite + chain invite + share-link — each preview → approve →
   execute, **every external send reported HELD**. Then read back (§8) to confirm each landed.
4. **Independent DB verification of the native run (Phase-2 method).** Verify actual persisted outcomes
   *and* response accuracy together (the explicit Phase-2 lesson): the sale row + seeded milestones +
   reminders + contacts + chain exist and match; the business file stamped `businessPerSaleChargedAt`
   exactly once (and no real Stripe charge fired — billing dark); assignment moved exactly the right
   column; chain structure matches; no cross-tenant/cross-business row mutated; held sends left no
   delivered artifact; the audit trail resolves.
5. **Pagination + read-back tested alongside writes (Phase-2 lesson):** the duplicate scan, the assignable
   pool, and the chain-workspace read-back are exercised with the writes, with deterministic cursors.
6. **Complete restricted-role / permission coverage before deployment (Phase-2 lesson):** every new grant's
   negative proof (no DELETE; column-limited UPDATE; cross-tenant refusal) *and* every role/business gate
   (director-only, progressor fee guard, cross-business, handler-required, canManageStub) covered in the
   harness before the deploy.
7. **Running-application regression (MANDATORY — Phase-2 §8.5).** For every extract-service-from-action
   (sale creation, chain structure, file assignment, solicitor/broker assign), the **ordinary UI flow** on
   a running app + DB must behave exactly as before the extraction — the new-sale wizard, chain structure
   edits, file reassignment, solicitor/broker save. `tsc` + delegation review are explicitly insufficient.
   Run on the **safe local app + local DB** established at phase start (external side-effects hard
   disabled); the phase-end staging candidate is a second confirmation, not the only opportunity. Gating
   closure item.
8. **Validate the committed git tree, not just the working directory, before deployment (Phase-2 lesson;
   [[reference_icon_catalogue_uncommitted_dep]]):** confirm no new tool imports an untracked/uncommitted
   file before the consolidated push.

One staging deploy at phase end → native acceptance + DB verification + response-accuracy spot-checks +
mandatory running-app regression → formal closure. Phase 3 is **not** closed until those pass.

---

## 10. Fixtures (`acc-p3-`, prepared LOCALLY — extends doc 44; NOT applied to staging)

Created via canonical paths (so every fixture is a legitimate application state), labelled, in postcode
`ZZ3`, idempotent create-if-missing, hard production refusal, no collateral — the doc-44 guardrails. The
builder runs against the **embedded/local DB** during Phase 3; it is **not run against staging** until the
separate deployment authorisation (the doc-44 `acc-p2-` staging-first guard rails carry over for that later
run). Set:

- **Duplicate-detection pair:** one existing `acc-p3` sale at a known address (to collide with) + a clean
  address string, so `preview_create_sale` exercises both the duplicate-found and clean paths.
- **Contacts to edit** (vendor + purchaser principals, controlled `+alias` emails per doc 44).
- **Solicitor + broker directory rows** ("(ACC fixture)" suffix, controlled aliases) to assign from.
- **A second `acc-p3` agency** participating in a shared chain, with a claimed node + unclaimed stubs, so
  cross-agency isolation on structure writes + invites is provable; a stub with an alias email as an invite
  target.
- **A file to reassign** + a second same-agency user (valid assignee) + a cross-business user (must be
  refused) + a non-director (owner-reassign must refuse).
- **An external-progression-business `acc-p3` agency** so the £5-at-add billing consequence is surfaced in
  the preview and the stamp verified — confirming no real Stripe charge fires (billing dark-by-default).
- **Concurrency harness inputs:** two create requests racing the same normalised address (UI+MCP, and two
  MCP creates with different idempotency keys) to exercise the §2.1 investigation locally.

The builder is written + run against the embedded/local DB during Phase 3; the staging run is deferred to
the separate deployment authorisation.

---

## 11. Risk register (honest)

- **Sale-creation extraction** — `createTransactionImpl` is the app's most-used, highest-consequence
  action (ownership, billing gates, milestones, reminders, chain, emails). A behaviour-preserving extract
  is the only canonical-parity reuse, but the blast radius is the whole new-sale flow. Mitigation: own
  batch, last; byte-identical verbatim move (extraction, not rewrite); the mandatory running-app
  regression; escalate only if a genuinely material architectural decision is forced (§12 decision 2).
- **Duplicate prevention is advisory, not enforced by the DB** — the MCP preview must never silently
  `forceCreate`; a wrong create makes a duplicate legal file (+ a £5 charge for a business). Mitigation:
  mandatory duplicate preview with an explicit human decision; idempotency key on create.
- **Commercial consequence of create** — business files charge at add. Mitigation: disclose in preview;
  §12 decision 1; verify no real Stripe charge on staging.
- **Chain-structure privileged bridge** — widens the Option-A app-client surface. Mitigation: deliberate
  allow-list entry + the no-privileged-fallback tripwire; app-layer gate identical to the UI; isolation
  verified as C1–C3 were.
- **Broker/solicitor fee + handler invariants** — must not be weakened by the MCP path. Mitigation:
  negative tests prove the progressor fee-write guard and the handler-required invariant hold.

## 12. Founder decisions (RESOLVED 2026-12-05) + standing stop-conditions

1. **External-business sale creation — INCLUDED.** Disclose the £5-at-add consequence in the mandatory
   preview + approval; preserve all canonical billing gates; verify no duplicate charge and no real staging
   payment.
2. **`createTransactionImpl` extraction — APPROVED** in Batch 3E as a **behaviour-preserving extraction**,
   not a rewrite or a chance to improve unrelated sale-creation logic. Escalate only if a genuinely
   material architectural decision is required.
3. **MOS v1 — structured fields only.** Assistant extracts in-conversation. Binary storage + stored-MOS
   VM2/PM2 auto-confirm **deferred**. **Never represent a memorandum as stored/uploaded when it is not.**
4. **Document upload / delete / share — DEFERRED.** Recorded for future consideration (§13); the in-app
   product-gap is **not** closed now.
5. **Contact create = Class D; edit + portal-token reissue = Class C.** Verify create does **not** silently
   replace an existing principal, redirect existing comms, grant unintended portal access, or trigger an
   external send.
6. **Solicitor/broker — existing firms/handlers only** for v1, with **effective bounded directory
   discovery** so the assistant can find and disambiguate the correct professional.

**Amendments folded in:** chain structure split D (unclaimed-only create/add/edit/insert/move) vs **C**
(remove / self-link / merge / any shared-claimed-structure change) — human approval never overrides a
canonical permission restriction (§2.6, §4); duplicate revalidated at **execute** + explicit override
precisely bound + **relist removed to Phase 4** + concurrency investigated before claiming safe (§2.1);
privileged bridges each **independently** enforce actor/role/ownership/business + mandatory negative tests
(§7); compound class-C operations bring every external send under the exact approval model with real
recipients/branding/content disclosed + revalidated at execute (§4); crash/retry verified, atomicity/
idempotency not assumed (§2.1); acceptance environment + safe local running-app regression resolved at
phase **start** (§9).

**Standing stop-conditions (pause + report, do not proceed):** a duplicate-concurrency gap needing a
material schema/architectural change; any canonical operation found non-atomic/non-idempotent in a way that
risks a double file or double charge; a privileged bridge that cannot independently enforce a boundary; a
safe local app+DB that cannot be stood up for the running-app regression; any genuine security, commercial
or canonical-behaviour decision outside this approved scope.

## 13. Out of scope / deferred (recorded so nothing is lost)

- Document upload + agent document delete/share (decision 4) — later phase / in-app product-gap first.
- Stored-MOS-PDF + auto-confirm (decision 3) — with document upload.
- New solicitor/broker firm directory creation (decision 6) — v1 assigns existing only.
- Chain **claim**, team/role management, billing writes, `commandDb` surfaces, prospects/AI outreach —
  permanently human-only (class A).
- Milestone reverse/undo/not-required, booking changes, file status/relist/withdraw/resume, exchange/
  completion beyond the plain milestone path — **Phase 4** (consequence-preview + approval), unchanged.

---

*Approved with amendments; local implementation authorised (Batches 3A→3E). No pushes/deployments/staging
mutations/production changes; one consolidated staging deploy at phase end subject to separate
authorisation. No schema change, no new infra/polling/workers/projection store; any that surfaces mid-build
stops for separate approval (the §3a discipline Phase 2 used for task-remove). Preserve unrelated work from
other sessions. Phase 2 formal closure remains separately outstanding.*
