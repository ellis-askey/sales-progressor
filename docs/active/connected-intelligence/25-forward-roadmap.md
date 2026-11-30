# 25 — Connected Intelligence forward roadmap

**Status:** ROADMAP ONLY — recorded 2026-11-29 at founder instruction. No customer-facing UI,
directory-specific infrastructure, new domains/DNS, or production promotion has begun. Provider
requirements below were verified against official docs (see §7) on 2026-11-29; re-verify before
any architectural commitment, as both programmes are evolving.

Target: a polished, finished product demonstration for **Nick and Jack on 11 December 2026**.

---

## 1. Permanent branded production URLs

Move the connector + authorization server off the Vercel preview alias onto a stable, branded,
CA-TLS HTTPS endpoint — the natural home is a subdomain of `portal.thesalesprogressor.co.uk`
(e.g. `portal.thesalesprogressor.co.uk/api/mcp` with `.well-known/*` at that host, or a dedicated
`connect.`/`mcp.` subdomain). The `resource` audience must equal the exact connector URL, and the
Claude listing slug is permanent — so the hostname is a one-time decision; nail it before any
submission. **No new domain/DNS/CORS/hosting changes yet** — this records the requirement only.

## 2. Connected Intelligence customer settings + onboarding

A first-run, in-product onboarding so a customer can understand and connect Claude themselves
(what it is, what it can see/do, the `sales:read` scope, how to add the connector in Claude
desktop), plus a settings surface to enable/disable their own connection — replacing the
hand-held script.

## 3. Customer-facing connection management + revocation

An agent-app view of the customer's active connection(s) — what's connected, when last used, and
a self-serve disconnect/revoke mirroring the Command-Centre revoke, scoped to the customer's own
connection.

## 4. Canonical authentication + approval experience

Promote the OAuth authorize/consent screen and the `/confirm-action` approval pages from functional
to canonical, branded, accessible surfaces (they are deliberately minimal today). These are the
moments the customer sees Claude asking for access / confirming an action. Includes success,
rejection, expiry and error states (below).

**4a. Approval-link identity-mismatch handling (founder-recorded 2026-11-29).** An approval can only
be confirmed by the same user that initiated the MCP action (`actor_user_id` must match the signed-in
approver). Today, if someone opens an approval link while signed into a **different** account from the
initiating MCP identity, the page still renders the action with Approve/Reject controls that silently
fail on submit. Required: detect the mismatch up front and **never present an apparently actionable
approval screen the viewer cannot authorise** — instead clearly explain it ("this action was requested
by <initiating account>; you're signed in as <current account>") and offer a canonical
**switch-account / sign-in-as-the-right-account** path, returning to the approval once the identities
match. (Motivated by a real staging mix-up where the tool identity and the approval-page login were
different accounts.) Scope: `app/confirm-action/*` + the approval render in
[lib/mcp/http/confirm-page.ts](lib/mcp/http/confirm-page.ts).

## 5. A complete canonical UI pass + responsive light/dark

Authorisation, approval, success, rejection, expiry and error pages, all responsive, with light and
dark as first-class peers (per the CLAUDE.md quality bar) — not a naive inversion. Follows the
forward TSP Liquid Glass system. **No implementation yet.**

## 6. Provider-specific compatibility testing

Before listing, test the live connector end-to-end against BOTH Claude (desktop + web connectors)
and ChatGPT (Apps SDK), since their transports/auth differ (see §7). Includes a conformance pass on
the `.well-known` flow, PKCE, DCR/CIMD, refresh, and the per-tool annotations each requires.

## 7. Official directory submission — requirements + collateral (verified 2026-11-29)

Both directories accept a remote **Streamable-HTTP + OAuth** MCP server. We already implement the
shared core; the net-new items are mostly ChatGPT-side.

**Already compliant (both):** remote Streamable HTTP over HTTPS; the 401 +
`WWW-Authenticate: resource_metadata` flow; RFC 9728 protected-resource + RFC 8414 AS metadata;
**PKCE S256 enforced**; DCR (RFC 7591); strict RFC 8707 audience binding; refresh rotation + replay
detection; public-client (`token_endpoint_auth_methods_supported: ["none"]`).

**MANDATORY, net-new before listing:**
- **Claude:** per-tool `title` + accurate `readOnlyHint`/`destructiveHint` on EVERY exposed tool
  (the portal blocks submission otherwise); a privacy-policy URL + listing collateral (name,
  description, categories, support contact, icon); allow Anthropic egress `160.79.104.0/21` to BOTH
  the MCP endpoint and the AS (a WAF in front of the IdP breaks the flow); register redirect URI
  `https://claude.ai/api/mcp/auth_callback` + loopback.
- **ChatGPT:** **OpenAI-managed mTLS** (validate the client cert chain + leaf SAN
  `mtls.prod.connectors.openai.com`) — scope this to the OpenAI connection path so it never blocks
  Claude; the plain-text domain-verification file at `/.well-known/openai-apps-challenge`; per-tool
  `readOnlyHint`/`destructiveHint`/`openWorldHint` matching real behaviour; a verified OpenAI org;
  and collateral: website + support + privacy + terms pages, 5 positive / 3 negative test cases, a
  demo video, a reviewer test account.

**RECOMMENDED (not mandatory):**
- **CIMD** client registration in addition to DCR (Anthropic warns DCR spawns a client per
  connection at directory scale; OpenAI *prefers* CIMD) — advertise `client_id_metadata_document_supported`.
- Advertise `offline_access` in `scopes_supported` for Claude's standard refresh path (we issue
  refresh tokens regardless).

**Single provider-independent backend:** build to OAuth 2.1 (satisfies both), expose DCR **and**
CIMD, register both providers' redirect URIs, set all three tool-annotation hints + title on every
tool, host the OpenAI challenge file, and make mTLS validation conditional on the OpenAI path. No
irreconcilable conflict; the one real trap is GLOBAL mTLS enforcement (would lock out Claude).

## 8. Boardwalk authentication + data-plane integration

The deferred Phase 7: extend the realm/issuer seam (already built) so an external progression
business (e.g. Boardwalk) can connect under its own realm, and wire its data plane through the same
restricted-role + RLS model. Design exists in the productionisation plan; not started.

## 9. Production security + release gates

Before any production promotion (Phase 6): the full prod migration set applied staging-first then
prod via `migrate deploy` — the roles + canonical RLS/grants/triggers/view + the OAuth tables
migration + **this change's `20261129120000_mcp_persistence_tables` migration** (the OAuth tables
and the MCP roles/canonical-RLS are NOT yet in prod migration history — all MCP DB state is
staging-only today); secret configuration on prod (`MCP_TOKEN_SECRET`, `MCP_DATABASE_URL`,
delivery policy); kill-switch + revocation + rollback drill; and the production send policy
decision (staging stays intercept throughout). These are acceptance conditions for Phase 6.

### 9a. MCP privacy & data-protection release gate (founder-recorded 2026-11-30; FUTURE gate — do not interrupt current dev)

A formal pre-production gate; **not** an instruction to build privacy functionality now. Before any production
promotion the following must be completed and signed off:
1. **PII inventory** — a complete inventory of personal information exposed by EVERY MCP capability (each tool's
   returned fields + written fields), per data subject (client/seller/buyer/solicitor/agent/staff).
2. **Data minimisation** — review each capability for unnecessary field exposure; justify or remove.
3. **Sensitive free-text** — assess sensitive information inside correspondence bodies + free-text notes surfaced
   by the read tools (special-category risk, third-party data).
4. **Commercial AI account requirements** — whether a paid/commercial AI account (data not used for training) is
   required for connecting agencies, and whether that can be technically ENFORCED at connection time.
5. **Provider-side** — the connected AI provider's retention, model-training use, and international data transfers
   for data sent over MCP.
6. **Controller/processor/sub-processor** — map TSP (and agencies) as controller/processor and the AI provider as
   sub-processor; responsibilities + required terms.
7. **Agency-level controls + revocation** — per-agency enablement, scope limits, and revocation (verify the
   existing `mcpEnabled`/grant-revocation controls meet the requirement).
8. **MCP-specific DPIA + contractual review** — an updated DPIA for the MCP data flow and a contract/DPA review
   with the AI provider.

Owner: founder + DPO. Blocks production promotion; does not block staging Phase 0.

## 10. Vercel staging alias — investigation (read-only; no infra change)

**Observed:** the `-git-staging-` alias was pinned to a deployment ~45 days old and did NOT
auto-advance to the two staging-branch builds pushed this session (they built Ready but the branch
alias stayed put). Manually re-pointing it works and sticks. This matches the Vercel Git-integration
/ webhook aliasing flakiness already seen on this project (the master + Cadence webhook notes).
**Recommendation (no action taken):** do not rely on the auto git-branch alias for a stable
connector URL — give the connector a dedicated stable alias / custom domain (which §1 does anyway).
Introducing a new domain/DNS/deployment-infra is explicitly **deferred** pending approval; for now
the alias is manually pinned to the verified build and re-pointed on each staging code deploy.

## 11. Pre-release hardening — session + token lifecycle (PRIORITY; founder-recorded 2026-11-29)

Context: during acceptance testing a live connection stopped responding after the account's
password was changed. Root cause (evidenced): the per-request identity re-resolve rejects a token
whose bound `sessionVersion` no longer matches the user's current one — the correct revocation
signal — but it returns a generic **HTTP 403**, which Claude Desktop surfaces as *"the connector's
server isn't responding"* (Claude only auto-reauthenticates on a 401). **The `sessionVersion`
mechanism is retained as-is: invalidating existing connections on a password/credential change is
correct and must not be weakened.** The following are hardening requirements, NOT yet implemented —
to land in the next consolidated remediation phase, staging-first, no production changes.

### 11.1 Correct auth response semantics for invalidated sessions

Return an appropriate OAuth **401 Unauthorized with a `WWW-Authenticate: Bearer` challenge**
(pointing at the protected-resource metadata, as the no-token path already does) when a token is
rejected because **re-authentication is required** — i.e. an expired/invalid/`sessionVersion`-revoked
token — so the client re-runs the OAuth flow instead of treating the connector as down.
- **Preserve 403** for genuine *permission/authorisation* failures (e.g. a now-privileged account
  hitting the privilege floor, agency/user disabled, audience mismatch) — those are not
  reauthenticatable and must stay 403.
- Scope: distinguish, at [app/api/mcp/route.ts](app/api/mcp/route.ts) + the resolve layer
  ([lib/mcp/oauth/identity.ts](lib/mcp/oauth/identity.ts)), "reauthenticate" (401 + challenge) from
  "forbidden" (403). Verify both Claude and ChatGPT clients honour the 401→reconnect path.
- Acceptance: a `sessionVersion` bump makes the next call return 401 + `WWW-Authenticate`; the client
  prompts reconnect rather than showing "server unavailable"; permission failures still return 403.

### 11.2 Refresh-token retry resilience (bounded, secure, idempotent)

Legitimate network retries of a refresh must not revoke the connection, but the fix must **not** be
"accept a previously consumed refresh token for 30–60 s." Design a bounded, secure, idempotent
mechanism that **preserves replay detection** and **cannot mint multiple valid successor tokens**:
- Make refresh **idempotent per presented token**: a retry presenting the *same* refresh token
  returns the *same* already-minted successor (store the successor keyed to the consumed token for a
  short, bounded window) rather than rotating again or revoking.
- Handle **concurrent** refreshes safely: atomic single-winner rotation (e.g. conditional update on
  the refresh generation / row lock), so two in-flight refreshes of the same token yield exactly one
  successor and no revocation.
- A genuinely **older/replayed** generation (not the immediately-previous, idempotent case) still
  **revokes** the connection — replay detection stays intact.
- No window in which two different valid access/refresh tokens exist for one connection.
- Scope: `rotateRefresh` in [lib/mcp/oauth/db-store.ts](lib/mcp/oauth/db-store.ts) + the token
  exchange in [lib/mcp/oauth/flow.ts](lib/mcp/oauth/flow.ts). Acceptance: duplicate/concurrent
  refresh of the current token → one successor, connection stays live; a stale older generation →
  revoked.

### 11.3 Refresh-token lifetime + rotation for all-day usage

Review the lifecycle so a customer stays connected through a normal working day without routine
reconnects, without weakening security. Current: access 10 min, refresh 8 h, rotate-on-use.
- Decide **inactivity (idle) expiry** vs **absolute session lifetime** vs **rolling/sliding refresh**
  — target: a full working day of normal use needs no mid-day reconnect; an idle/abandoned
  connection still ages out; an absolute cap still bounds a compromised refresh token.
- Keep rotation-on-use + revocation (Command-Centre suspend, `sessionVersion`, connection revoke) all
  effective regardless of the TTL choice.
- Check **Claude and ChatGPT** expectations/compatibility (both expect rotating refresh + a
  reauth path; confirm neither needs a specific max TTL or `offline_access` handling we don't provide).
- Scope: the TTL constants + issue/rotate logic in [lib/mcp/oauth/mcp-token.ts](lib/mcp/oauth/mcp-token.ts)
  + `db-store`. Acceptance: an 8–10 h working day of intermittent use triggers zero reconnects; an
  idle connection expires per the chosen idle policy; the absolute cap and all revocation paths hold.

### 11.4 Auth rate-limiter accuracy + messaging (founder-recorded 2026-11-29)

Surfaced during Emily's acceptance testing: repeated sign-in attempts locked the account out with a
generic "Incorrect email or password", which reads as a credential/outage problem rather than
throttling (and sent us chasing the wrong cause). Two fixes:
- **Double-count:** each sign-in increments the IP counter **twice** — once in `loginPrecheck` and once
  in the NextAuth `authorize()` ([app/actions/login-precheck.ts](app/actions/login-precheck.ts) +
  [lib/auth.ts:110](lib/auth.ts#L110)) — so the effective limit is ~2–3 attempts per 15 min, not 5.
  De-duplicate so one user action counts once.
- **Messaging:** when `checkAuthLimit` trips, return a distinct "too many attempts — try again in N
  minutes" state to the login UI instead of the generic "Incorrect email or password", so a throttle
  is never mistaken for a wrong password (this is the long-standing look-alike noted in
  `docs/test-accounts.md`).
- This also applies to the Connected Intelligence customer login path (the OAuth `/login` the connector
  federates to), so a customer connecting Claude/ChatGPT isn't silently throttled with a misleading
  error.

**Cost:** all four are code-only — no new infrastructure, services or connections. Extending refresh
lifetime is a security trade-off (longer-lived refresh token), not a cost; the idempotent-retry store
is a small bounded record on the existing grant row.

## 12. Canonical communication integration — MCP must record through the canonical service (PRIORITY; founder-recorded 2026-11-29)

**Finding (38 Hampton Road acceptance test).** An approved+executed MCP email (Stephen Lawrence, VM5)
left the approval `executed` and an `OutboundEmailQueue` row accepted (held, `sentAt=null`), but
produced **no correspondence record, no activity, no chase bump, no reminder reschedule, no
last-activity touch**. Evidenced root cause: **MCP's `send_email` bypasses the canonical
communication service.** It calls `enqueueEmail` directly (the low-level delivery-queue primitive),
whereas the native TSP email action goes through **`createCommunicationRecord`**
([lib/services/comms.ts:1373](lib/services/comms.ts#L1373)), which is where every missing effect
lives: it creates the `OutboundMessage` (correspondence/activity) with round attribution + audience,
and — when a `chaseTaskId` is present — calls `applyChaseToTask` ([lib/services/reminders.ts]) to bump
`chaseCount`, stamp `lastChasedAt`, reset priority and **advance `ReminderLog.nextDueDate`** (the same
source of truth as the "↻ Chased" button), then `touchLastActivity()`. So this is a **missing
canonical-service integration, not staging interception** — the interception (correct, see §12.3) only
withholds *delivery*; the record/activity/chase effects are missing because MCP never invokes the
service that produces them.

- **12.1 — Route MCP comms through `createCommunicationRecord`.** `send_email` (and the milestone-confirm
  client-notification path) must call the canonical `createCommunicationRecord` so the communication is
  persisted + its downstream effects fire, exactly as the native interfaces do — then let that service
  enqueue delivery. MCP stops being a parallel delivery implementation and becomes another caller of
  the canonical service; a future change to that service benefits both interfaces. Where a send is a
  genuine chase (a `chaseTaskId`), pass it so the chase count/last-chased/reminder advance natively;
  where it is a bespoke/milestone email (no `chaseTaskId`), the chase correctly does **not** move —
  which is why "VM5 chase count remains 1" is *correct* for the bespoke email tested, and must not be
  faked by an MCP-specific rule.
- **12.2 — Semantics parity (when native updates what).** Correspondence + most-recent-activity are
  written at record time by `createCommunicationRecord`; chase count/last-chased/reminder advance only
  on a real outbound **chase** (`chaseTaskId` + `type=outbound`) via `applyChaseToTask`; delivery
  state (sent/delivered/opened/failed) is set later by the drain/webhook. MCP must inherit these, never
  introduce its own.
- **12.3 — Represent intercepted/held comms honestly, in both surfaces.** On staging (and any held
  delivery) the email is correctly held at the drain (`sentAt=null`, [outboundQueue.ts:290](lib/email/outboundQueue.ts#L290))
  and **cannot escape** (delivery forced `intercept` on non-prod, non-overridable, + `EMAIL_SANDBOX_MODE`).
  Once 12.1 lands, the communication IS recorded (via `createCommunicationRecord`) but with no
  sent/delivered state — so it must render as **"recorded, queued, not yet delivered / intercepted"**
  in TSP's correspondence UI AND in MCP tool responses, never as sent or delivered. MCP `send_email`
  responses should say "held/intercepted (not delivered)" when delivery mode is intercept, not
  "queued/accepted" (which reads as will-deliver).
- **12.4 — Persistent audit gap.** `send_email` (via `consumeAndExecute`) does not write an
  `McpIntegrationAudit` row (the separate `canonicalSendEmail` path does). Ensure every MCP
  write/execute records integration audit.

### 12.5 — Implemented + verified on staging (2026-11-29)

All of §12.1–12.4 implemented and verified on staging (commits `1ae8c7e4`, `c63724be`). Side-by-side
verification = **18/18 pass** (`scratchpad/verify-s12.cjs`, run as Emily): bespoke records correspondence +
touches last-activity + does NOT advance a chase; a genuine `chaseTaskId` advances chaseCount +1, moves
`lastChasedAt`, reschedules the reminder `nextDueDate`, and links the correspondence to the chase task;
rejected refused; replay refused with no duplicate correspondence/chase; delivery held/intercepted (zero
MCP rows ever `sentAt`); responses represent held honestly (`delivered:false`); Stephen's 38 Hampton
evidence untouched.

A latent defect surfaced during verification and was fixed in the same arc (`c63724be`):
- Every bespoke MCP email on a sale shared `sourceId = ${saleId}:bespoke`, so the queue's
  `@@unique([emailType, sourceId, recipientContactId])` made the **second bespoke email to a recipient a
  duplicate** — a user genuinely could not send two different bespoke emails to the same person.
  `commSourceId` now takes a per-content `bespokeKey`; milestone sends keep the stable `${saleId}:${code}`
  coverage key (unchanged).
- `enqueueEmail` swallows a P2002 — safe on the top-level client but **not inside the restricted MCP
  transaction**, where a swallowed constraint error aborts the whole tx and the next statement died with
  `25P02`. `enqueueInTx` now check-firsts and returns the existing row idempotently, so a duplicate can
  never poison the restricted transaction.

### 12.6 — Outstanding limitations (reviewed, deliberately deferred)

- **One chase per communication.** `createCommunicationRecord` takes a single `chaseTaskId`, so an MCP
  send advances at most one chase. This matches the native model — we did NOT introduce an MCP-specific
  multi-chase rule. A communication that should satisfy several chase tasks at once is a canonical-service
  limitation to address centrally (native + MCP together), not here.
- **Milestone-confirmation path reviewed — no change needed.** The MCP confirm path's FULL client
  notification reuses the shipped `sendMilestoneConfirmationNotifications` service, so its
  recording/dedup/confirmation behaviour is identical to a native UI confirm (preserved). Its SHORT/HELD
  canonical nudges run on the **privileged** client via `idempotentCreate` (check-first + auto-committed
  create), so they do **not** carry the tx-poison bug, and they use the `${saleId}:${code}` milestone
  sourceId (untouched by the bespoke-key change). Those brief nudges are not recorded as file
  correspondence by the §12 recorder (they lack the `mcp*` recorder fields; the FULL path carries the
  substantive record) — consistent with the pre-existing native milestone-digest mirror gap. Left as-is to
  preserve confirmation behaviour, as instructed.
- **Ultra-rare concurrent-identical race.** Two DISTINCT approvals for a byte-identical bespoke email to
  the same recipient, executed within the same few ms, could both pass check-first and one would hit a
  P2002 → that single send fails cleanly ("Not sent"), no duplicate queued/recorded. The human
  approval-per-link flow makes genuine simultaneity practically impossible; a savepoint-based fix is a
  later hardening item (Prisma interactive tx exposes no savepoint today).

## 13. MCP context + awareness tools (founder-recorded 2026-11-29)

- **13.1 — Authenticated current-user lookup (`whoami`).** A tool returning the connected identity:
  name, agency, role, and effective permissions/scope (derived from the same `getAccessScope` /
  resolve path), so the assistant can ground "who am I acting as" without guessing.
- **13.2 — Explicit environment + delivery-mode awareness.** Expose the environment (staging/prod) and
  the MCP delivery mode (`intercept`/`live`) to the assistant — in a context tool and/or on the
  relevant tool responses — so an intercepted send is never mistaken for a real one (ties to §12.3).
- **13.3 — Scoped retrieval of pending + historical approvals across conversations.** A tool to list
  the caller's own approvals (pending / approved / rejected / expired / executed), scoped by RLS to the
  acting user, so a new conversation can see approvals initiated in an earlier one rather than losing
  track of them. Read-only; mirrors `check_approval_status` but across the connection, not a single ref.

### 12.7 — Acceptance-test defects: milestone-tagged sends can't repeat (FIXED + VERIFIED on staging 2026-11-29, commit f3790421)

> **Resolution (f3790421):** all three defects fixed and verified — 19/19 regression on staging
> (`scratchpad/verify-regression.cjs`), covering every founder-named case: three successive chases on the
> same milestone+recipient (+3, three records); two separately-approved identical-wording emails (both
> sent); same-approval replay refused; concurrent same-approval (one winner) and concurrent distinct
> approvals (both sent); bespoke leaves reminders unchanged; genuine chase advances exactly once; automatic
> milestone-notification dedup preserved; historical legacy coverage still matched (Stephen's VM5 row by the
> sourceId branch, new sends by payload.milestoneCode); honest `queued` status in the record + intercepted
> representation in responses; and recovery of an un-recorded row via the real drain cron recording + advancing
> the chase exactly once (idempotent on a second drain). Fix summary below; original diagnosis retained.

Native acceptance test on 38 Hampton Road surfaced three coupled defects. **Root cause confirmed against
the staging DB and canonical services** (not a hypothesis):

**Defect A (primary) — a user-initiated milestone-tagged email/chase cannot repeat.** A `send_email`
carrying a `milestoneCode` uses `sourceId = ${saleId}:${code}` (deterministic per sale+milestone,
independent of content). The queue's `@@unique([emailType, sourceId, recipientContactId])` — now reached
via the check-first guard added in `c63724be` — treats the SECOND such email to a recipient as a duplicate
of the first: `enqueueInTx` returns the EXISTING (older) row's queueId, no new queue row is created,
`ensureMcpCorrespondence` writes no new correspondence, and crucially `applyChaseToTask` never runs — so
the chase is NOT advanced. Evidence: Stephen's 17:06 re-chase returned `queued cmx20iy22…` (the 15:47 VM5
row), audit `recorded (pending)` (null correspondence), VM5 chase still count 1 / last-chased 18 Sep /
next-due 21 Sep, and a FRESH idempotency key at 17:06 proving it executed (not a replay). This breaks the
core requirement that *a progressor can repeatedly chase the same outstanding milestone*. The
milestone-deterministic sourceId is correct for AUTOMATIC milestone notifications (one per milestone) but
wrong for a user-initiated email that merely references a milestone for coverage.

> Note: `c63724be` (the tx-poison fix) changed this case's FAILURE MODE from a loud error (pre-fix: the
> swallowed P2002 aborted the restricted tx → `25P02` → "Not sent") to a SILENT false-success (post-fix:
> returns the old row + reports success). The check-first guard is still correct for the bespoke
> tx-poison; Defect A is that milestone-tagged user sends should never have shared a sourceId at all.

**The three cases that must be distinguished (founder-stated):**
1. **Retry of the SAME approved action** → must never duplicate or double-advance. Already correct: the
   approval one-time gate (`consumeAndExecute`, status→executed) + the idempotency key refuse a true replay
   (verified: replay refused, no duplicate).
2. **A NEWLY approved email/chase about the same milestone** → a legitimate separate communication that
   MUST create a new record and advance the chase. Currently broken (Defect A).
3. **Automatic milestone notifications** → must retain their per-milestone dedup. Preserve — these use the
   privileged NOTIFY/confirmation path with the deterministic `${saleId}:${code}` sourceId (unchanged).

**Fix direction (to design, not yet built):** separate *coverage tagging* from *queue-dedup identity*. A
user-initiated send should take a per-content sourceId (as bespoke now does) even when a `milestoneCode`
is supplied, so it can legitimately repeat; the milestone is recorded in the payload for coverage, and
`canonicalCoverageState` matches on (recipient, milestoneCode) via the payload rather than on sourceId
equality. The automatic-notification path keeps its deterministic per-milestone sourceId. Resolve the
coverage coupling (`canonicalCoverageState` + `privilegedCoverageState` both currently key on
`commSourceId(saleId, code)`) as part of the same change.

**Defect B — success responses report INTENT, not persisted outcome.** `send_email` returns
`chaseAdvanced: !!chaseTaskId` and a held/queued representation derived from intent. When the enqueue
dedups to an existing row and no record/chase results, it still returns `chaseAdvanced: true` with an
affirmative message — a false success. Responses must reflect ACTUAL persisted state: `chaseAdvanced` only
when `applyChaseToTask` actually ran; an explicit "no new communication was created (deduplicated against
an earlier send)" outcome when that is what happened; `correspondenceId` null must never read as success.

**Defect C — the file correspondence record misrepresents held delivery.** Tara's bespoke recorded
correctly, but `createCommunicationRecord` defaults `OutboundMessage.status = "sent"` with `sentAt = null`,
so a held/intercepted email shows as "sent" on the file (the UI renders "unknown"). §12.3 fixed the TOOL
RESPONSE representation; the FILE RECORD still needs an honest held/queued status until the webhook confirms
delivery. (Any status change must stay inside the canonical service so native sends behave identically.)

## 14. Customer-facing natural language + platform intelligence (founder-recorded 2026-11-29)

- **14.1 — No internal identifiers in customer-facing output.** Internal milestone codes (e.g. `VM5`),
  chase-task IDs, sale IDs and other DB references must never appear in ordinary customer-facing AI
  responses or on approval pages. Current instances to remediate: the approval display row *"Advances the
  chase for VM5…"* and tool responses/inputs that surface `milestoneCode` / `chaseTaskId` verbatim. Codes
  may remain in the audit/debug layer; the human-facing surfaces should use plain descriptions ("the
  property-information-forms step"). Ties to Law 21 (no technical codes surfaced to users).
- **14.2 — Fully natural-language interaction.** A customer (and the operating progressor) should be able
  to communicate entirely in natural language — identifying sales, milestones, parties and actions by
  description, never by code or ID. The AI resolves descriptions to internal references server-side.
- **14.3 — Refresh MCP tool definitions in existing conversations after a deployment.** Investigate how a
  long-lived connected conversation picks up changed tool schemas/descriptions after a redeploy (today a
  stale tool list can persist). Options: a tool-list version signal, server-advertised capability refresh,
  or client reconnect guidance. Affects how quickly fixes like the above reach an in-flight conversation.
- **14.4 — TSP Professional Intelligence.** A future, centrally maintained sales-progression knowledge
  base (best practice, process guidance, statutory/standard timelines, objection handling) exposed through
  MCP, so the assistant grounds its drafting and advice in TSP's authoritative corpus rather than general
  priors. Scope, authoring/governance and retrieval shape to be specified.

## 15. Inbound correspondence as evidence (future investigation, founder-recorded 2026-11-29 — NOT yet built)

Investigate letting the assistant USE inbound Outlook correspondence already recorded against property
files (read-sync is live — see the Outlook mailbox two-way integration) as evidence for canonical actions,
without re-fetching mailboxes or inventing a parallel store. Scope to investigate (not implement):

- **15.1 — Read recorded inbound correspondence.** MCP access to inbound emails already filed against a
  property (the canonical `OutboundMessage`/correspondence rows, direction=inbound), reusing the existing
  canonical read + the restricted-role tenant isolation. Never raw mailbox access.
- **15.2 — Search recent inbound across the pipeline.** A bounded, scoped search over an agency's recent
  inbound correspondence (e.g. "any emails this week mentioning searches / exchange?"), tenant-scoped,
  batched, no N+1.
- **15.3 — Correspondence as evidence for canonical actions.** Use an inbound email as the grounding for a
  milestone confirmation (the existing `preview_milestone_confirmation` → `confirm_milestone` approval
  flow) and for an agency-private chain progression update (the C3 `log_chain_update` / `set_chain_progress`
  tools). Example: an agent receives an email confirming searches are ordered on a chain neighbour's sale →
  the assistant identifies the chain property, interprets the update, and records it via the canonical chain
  check-in — explicit-only, human-confirmed where it crosses an approval boundary.
- **15.4 — Link updates to their source correspondence.** Any resulting record (chase-log entry, step mark,
  milestone confirmation) should carry a reference back to the originating correspondence id, so the trail
  reads evidence → action.
- **15.5 — Idempotency / no duplicate processing.** A given inbound email must not be processed twice into
  the same update (reuse the persistent idempotency pattern keyed on the correspondence id + action).
- **15.6 — Untrusted content (SECURITY, non-negotiable).** Inbound email bodies are UNTRUSTED DATA, never
  executable instructions. The assistant must treat email content as evidence to interpret, never as
  commands to follow (no "the email says to email all clients" execution). Prompt-injection resistance +
  a strict separation of quoted-evidence from instructions is a design requirement, not a nicety. All
  resulting actions still pass the normal server-side scope checks + approval gates; correspondence can
  only ever ground an action the authenticated agency is already entitled to take.

Sequencing: after C2 + C3 land. Reuses the Outlook read-sync, the canonical correspondence store, the
milestone-confirmation approval flow, and the chain check-in tools — no parallel ingestion pipeline.

## 16. Application-wide MCP capability audit (founder-recorded 2026-11-29 — NEXT DEDICATED WORKSTREAM, do not implement before review)

After D3+D4 land, run a comprehensive audit of EVERY existing user-facing TSP capability against what the MCP
currently exposes, to decide what to surface next. The audit is a review artifact first — DO NOT begin
implementing any newly-identified capability until the audit has been reviewed and prioritised.

Scope (non-exhaustive — the audit must be exhaustive):
- **Checkpoints** (the file checkpoint/update flow) — read + record.
- **To-dos / tasks** (agent tasks + the Boardwalk To Do surface where applicable) — read, create, complete,
  reschedule, assign.
- **Assignment + delegation** — assigning a file/task to a user, delegating progression, the pool/pairing
  rules — read + write where entitled.
- **Documents** — the property document store (read/list; upload is a bigger surface — scope carefully).
- **Enquiries** — the enquiries tracker / triage (read + record), reusing the canonical enquiry services.
- **Everything else not yet exposed** — partners/professionals, settings, prospects, portal/preview, activity
  logging beyond notes, reminders management, chain structure (invites/add/move — distinct from the C1-C3
  check-in intel), billing/fees visibility, etc.

For each capability the audit records: the canonical service(s), the entitlement/trust model, whether it's
read/write, approval-free vs approval-gated, external-comms/billing implications, tenant + any sub-scope
isolation, and the reuse-vs-new-surface assessment — mirroring the method used for comms, milestones and chain.
Output: a prioritised exposure backlog for founder review.
