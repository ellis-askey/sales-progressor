# Connected Intelligence — Chain check-in coverage: gap analysis + implementation plan

Status: **investigation + plan only** (2026-11-29). No implementation, schema change, migration, commit, push or deploy. Read-only study of the shipped app, which is the source of truth.

Goal: let the authenticated agency's assistant READ and UPDATE its **own private chain intelligence** (nine-step progression, private check-in notes, freshness, readiness, break-chain intel) through MCP, reusing the canonical services and the existing trust boundary — **without** parallel functionality, new business rules, or any weakening of cross-agency isolation.

---

## 1. What exists today (the canonical system is extensive)

### 1.1 Data model (prisma/schema.prisma)
- **PropertyChain** (agency-scoped: `agencyId`, `status`, `holdStatus`) → **ChainLink[]**.
- **ChainLink** — one node. Position/branch (`position`, `branchKey`, `forkFromLinkId`), claim state (`transactionId`, `claimedByUserId`), unclaimed **stub** data (`stubPropertyAddress/AgencyName/AgentEmail/AgentName/AgentPhone/Notes`), invite funnel, withdrawal/detach, and the **private own-side intel fields**: `breakChainStance` (PREPARED/IF_REQUIRED/UNWILLING), `breakChainConditions`, `expectedTimescale`, `chainNotes` (legacy), `lastChainCheckAt` ("last checked" freshness), `lastAgentChasedAt` ("chased Xd ago"), `exchangeReadyConfirmedAt`/`ById`.
- **ChainLinkEntry** — a **dated, private chase-log entry** on a node ("Spoke to the agent, their buyer's mortgage is in"). `authorSideKey` is the privacy tag.
- **ChainNodeStepMark** — the **nine-step progression** marks on a neighbour node. One row per `(chainLinkId, sideKey, stepKey)`; `stepKey` ∈ the closed set in `lib/chain/check-in-steps.ts`.
- **ChainNodeSolicitor** — private note of who acts for the neighbour's buyer/seller. Per `(link, sideKey, side)`.
- **ChainCompletion** — a **per-side** private "this chain is complete" mark (`chainId, sideKey`).
- **ChainNeighbourUpdate** — queued digest to the onward agent (not in scope here).

### 1.2 The nine steps (`lib/chain/check-in-steps.ts`)
`dcp_issued, searches_ordered, finances_arranged, searches_received, enquiries_raised, enquiries_satisfied, contracts_issued, seller_signed_returned, buyer_signed_returned`. Weighted (sum = 100) → `chainStepsPercent()`. The two finale steps are the exchange-readiness signal: when all nine are marked, `ChainLink.exchangeReadyConfirmedAt` is stamped (and cleared if it drops below nine).

### 1.3 The trust boundary (`lib/chain/intel.ts` — pure, importable)
- `agencySideKey(agencyId)` → `agency:<id>`; `noteSideKey(viewer)` → `agency:<id>` / `business:<id>` / `tsp-internal`. **The side key is the privacy wall**: every entry / step mark / intel field is tagged by the owning side, and a neighbour agency resolves to its OWN key — it never sees yours, you never see theirs.
- `canViewNodeIntel(viewer, ownership)` / `canEditNodeIntel(viewer, ownership, ctx?)` — the view/edit gate. Break-chain stance/conditions are the single most sensitive negotiating fact (spec Decision 6, `docs/active/chain-overhaul/00-spec.md`): **own side + owning agency of that node only, never another agency, never the client.**

### 1.4 Canonical READ services (reusable)
- `getChainV2(chainId, viewerUserId?, viewer?, forSideKey?)` — `lib/services/chains.ts:652`. The full per-viewer, per-side chain; gates every private field via `canViewNodeIntel`, filters entries/steps/solicitors by `viewerSideKey`.
- `getChainForTransactionV2` (`:1136`) and **`getChainTabPayload(transactionId, viewer)`** (`:1175`) — the transaction-keyed read the file Chain tab + `/api/chains?transactionId=` actually use (guarded by `scopeOwnershipWhere`). **This is the intel-bearing read.** (Note: `getChainV2(id)` with NO viewer returns no private intel — the by-id API path is already safe.)
- `listCheckInsForScope(scope, ownerUserId?)` (`:2506`) — the "who to chase next" list: our private per-node chase history + step marks, least-recently-updated first.
- `getExchangePushForTransaction` / `listExchangePushForScope` (`lib/services/exchange-push.ts:285/:331`) — readiness per node + chain-wide "N/M ready".
- `computeChainSummary` (`lib/chain/summary.ts`) — chain value, claim rate, weakest link, predicted completion band, risk.

### 1.5 Canonical WRITE actions (reusable; all `app/actions/chain-intel.ts`, `requireSession()` + gate)
- `addChainEntryAction(linkId, body, contextTransactionId?)` — **the free-text phone-call log** (ChainLinkEntry). Gate: `canEditNodeIntel` OR in-chain `scopeTransactionWhere`; `contextTransactionId` re-checked with `scopeOwnershipWhere`. Mirrors an `internal_note` to the file Activity.
- `toggleChainStepAction(linkId, stepKey, done, contextTransactionId?)` — confirm/unconfirm a nine-step; validates `stepKey` ∈ `CHECK_IN_STEP_KEYS`; logs a confirmation line; stamps/clears `exchangeReadyConfirmedAt` at the all-nine boundary.
- `setChainExchangeReadyAction(linkId, ready, priorSteps, contextTransactionId?)` — bulk "confirm ready" (marks all nine + stamps) / revert.
- `saveChainIntelAction(linkId, input)` — break-chain stance/conditions/timescale + stamps `lastChainCheckAt`. Gate: `requireChainNodeEdit` (strict own-side).
- `setChainNodeSolicitorAction` / `removeChainNodeSolicitorAction` — neighbour-solicitor notes.
- `setChainCompleteAction(transactionId, complete)` — per-side ChainCompletion (gate: own file via `scopeOwnershipWhere`).
- `markChainLinkChasedAction(chainLinkId)` + `setChainLinkExchangeReadyAction(chainLinkId, ready, fileTransactionId?)` — `app/actions/chains.ts`; `lastAgentChasedAt` / manual ready toggle (gate: in-chain `scopeTransactionWhere`).

### 1.6 The agency-facing UI (what we are matching)
- **Chains** tab (`ChainsWorkspace`): per-chain card with size (`length`), position (`ourPosition`, "N below/above you"), agents-connected, blockers (to invite / bounced / declined), the complete/not-complete pill.
- **Check-ins** tab (`CheckInsList`): per-neighbour row, least-recently-updated first — nine "Confirm progress" pills, the "Last update {date}: {note}" line + expandable private history, staleness tone (7d amber / 14d red), "Ready to exchange" at all-nine. Actions: **Log update**, **tap a step**, **Confirm ready**.
- **Push to exchange** tab (`ExchangePushList`): readiness per node, "N/M ready", "chased X ago", "Book the exchange" at all-ready.
- **File Chain tab** (`app/agent/transactions/[id]/chain`): the full `ChainView` — per-node progress bar, "Chased · 3d ago", "Last updated" (`lastChainCheckAt`), the intel editor, the chase log, step ticks, solicitor notes, the completeness pill, `ChainSummaryCard`.

---

## 2. What the MCP exposes today, and the gap

### 2.1 Current MCP chain surface
- **`get_chain_status`** → `canonicalChain` (`lib/mcp/repo/canonical-detail.ts:272`). Reads the **`mcp_chain_shared` VIEW only** (`id, propertyAddress, status, chainId, position` of chain counterparts the scope owns a row in) + this sale's exchange blockers + holds + other-link at-risk alerts. **Shared, cross-agency-safe status/position only.**
- **`get_pipeline_overview`** → computes a per-file **`chainRisk`** flag + count (an at-risk neighbour in the shared view). No size, position, or freshness.
- **No private-intel read. No chain write of any kind.**

### 2.2 The restricted role cannot see the private tables
`tsp_mcp` has **no grant on PropertyChain / ChainLink / ChainLinkEntry / ChainNodeStepMark / ChainNodeSolicitor / ChainCompletion** — only `SELECT` on the `mcp_chain_shared` view (`lib/mcp/db/canonical-rls.ts`). So the agency's own private chain intelligence — which the agency **is** entitled to — is simply invisible to the assistant.

### 2.3 Gap (all data the authenticated agency is entitled to)
| Capability | Native UI | MCP today | Gap |
|---|---|---|---|
| Chain positions + shared status | ✓ | ✓ (`get_chain_status`) | — |
| This-sale exchange blockers / holds | ✓ | ✓ | — |
| Nine-step progress per neighbour (+ %) | ✓ | ✗ | **read** |
| Private chase-log history per node | ✓ | ✗ | **read** |
| Check-in freshness (`lastChainCheckAt` / `lastAgentChasedAt` / staleness) | ✓ | ✗ | **read** |
| Exchange-readiness per node + chain-wide N/M | ✓ | ✗ | **read** |
| Break-chain intel / timescale / notes | ✓ | ✗ | **read** |
| Neighbour-solicitor notes | ✓ | ✗ | **read** |
| Chain summary (value/claim-rate/weakest/risk) | ✓ | ✗ | **read** |
| Completeness (per-side) | ✓ | ✗ | **read** |
| Pipeline: chain size + position + freshness | partial | ✗ | **read** |
| Log a chase note after a phone call | ✓ | ✗ | **write** |
| Confirm/unconfirm a nine-step | ✓ | ✗ | **write** |
| Confirm chain-ready (bulk / manual) | ✓ | ✗ | **write** |
| Save break-chain intel / timescale / last-checked | ✓ | ✗ | **write** |
| Mark neighbour chased / solicitor notes / completeness | ✓ | ✗ | **write** |

---

## 3. Security design decision (the crux)

Two ways to reach the private tables:

- **Option A — privileged canonical-service bridge (RECOMMENDED).** A thin MCP layer calls the EXISTING canonical read services (`getChainTabPayload` / `listCheckInsForScope` / `getExchangePushForTransaction`) and the EXISTING write logic, constructing the `IntelViewer` from the authenticated MCP actor, so the **exact same `canViewNodeIntel` / `canEditNodeIntel` / `noteSideKey` gating applies**. Reads/writes run on the **privileged app client** — the same precedent already set for `lib/services/mcp-comm-record.ts` and the confirmation-effects runner. The security boundary is the **app-layer gate** (identical to the native UI), not a DB grant. **No new RLS, no new restricted-role grants, no migration.**
- **Option B — grant `tsp_mcp` narrow access + new RLS policies** on the five chain tables, replicating the side-key + `canEditNodeIntel` branches (director / see-all / assigned / business / platform / stub-creator) in SQL. **Rejected as primary:** replicating the nuanced pure-function trust model in RLS is a *parallel implementation of the business rules* — exactly what we must not do, and a divergence risk the founder flagged.

**Recommendation: Option A.** It reuses the canonical trust model verbatim, preserves every boundary, and needs no DB change. The `mcp_chain_shared` view + restricted-role boundary stay exactly as they are for the existing `get_chain_status`.

A required, mechanical enabler: **extract service-from-action.** The write actions (`addChainEntryAction` etc.) begin with `requireSession()` (NextAuth) and can't be called from MCP. Refactor each action body into a service function `fn(viewer, scope, args)` that BOTH the server action (session → viewer) and the MCP bridge (actor → viewer) call. One implementation, two entry points — canonical parity, zero duplicated write logic, no behaviour change for the UI.

---

## 4. Proposed implementation (phased; staging only)

### Phase C1 — Private chain-intel READ (the core gap)
New privileged bridge `lib/mcp/repo/canonical-chain-intel.ts` building an `IntelViewer` from the MCP actor, then:
- **`get_chain_checkins(saleRef)`** — reuse `getChainTabPayload`: per neighbour node → nine-step marks + weighted %, the private chase-log history, freshness (`lastChainCheckAt`, `lastAgentChasedAt`, staleness age + a plain "chased Xd ago"), exchange-ready (who/when), break-chain intel (where the viewer may see it), neighbour-solicitor notes, and the per-side completeness pill. Human-readable, no internal codes.
- **`get_chain_assessment(saleRef)`** — reuse `computeChainSummary` + the above: chain value, claim rate, weakest link, predicted-completion band, risk, N/M ready, freshness — a single call that gives a genuinely useful chain-wide picture from entitled data (answers "how's my chain looking / who's holding it up / who's overdue a check-in").
- `get_chain_status` is **unchanged** (shared view, cross-agency-safe) — the private read is additive.

### Phase C2 — Pipeline enrichment (founder Q7: efficient triage, no excess tool calls)
Enrich `get_pipeline_overview` per file with **chain size + position** (cheap — already querying `mcp_chain_shared`; add `COUNT` per `chainId` + the row's `position`) and **check-in freshness** (`lastChainCheckAt`, own links only). Freshness comes via the privileged enrichment (not a new restricted grant). Result: chain-wide triage ("which chains are stale / which position am I / how big") in the one pipeline call.

### Phase C3 — Chain check-in WRITE (natural-language updates)
Extract service-from-action, then MCP write tools (gated by `canEditNodeIntel`-or-in-chain, idempotent via the persistent idempotency key, audited — the same pattern as `add_sale_note`/`create_task`; **no approval gate** because these are internal, agency-private bookkeeping that send no external communication):
- **`log_chain_update(saleRef, neighbour, note)`** — the headline. Free text after a phone call → a `ChainLinkEntry` in the agent's words (reuse `addChainEntryAction`'s service), mirrored to the file Activity exactly as the UI does.
- **`set_chain_progress(saleRef, neighbour, steps[], done)`** — confirm/unconfirm nine-step marks (reuse `toggleChainStepAction`'s service). Claude maps NL ("searches are back and their mortgage's in") to explicit `stepKey`s and **echoes them for the agent to see** before/after; only marks steps the agent explicitly stated (conservative — no inferred marks).
- **`confirm_chain_ready(saleRef, neighbour, ready)`** — reuse `setChainExchangeReadyAction` / `setChainLinkExchangeReadyAction`.
- **`save_chain_intel(saleRef, neighbour, {breakChainStance, conditions, expectedTimescale})`** — reuse `saveChainIntelAction` (stamps `lastChainCheckAt`).
- Optional later: `set_chain_solicitor`, `mark_chain_complete`, `mark_chain_chased`.
- **Out of scope for this arc:** the neighbour-chase EMAIL send (`sendNeighbourChase`) — that sends an external comm and would need the ADR-021 interception + approval treatment already built for `send_email`. Logging/step/ready/intel writes send nothing.

---

## 5. Security & canonical parity

- **Trust model reused verbatim** — `canViewNodeIntel` / `canEditNodeIntel` / `noteSideKey` from `lib/chain/intel.ts`, the same pure functions the UI uses. No RLS re-implementation, no new rules.
- **Multi-agency same chain** — the `sideKey` filter (`agency:<id>`) in the canonical reads guarantees each agency sees only its OWN entries / step marks / intel / completeness; the bridge builds the viewer's side key from the authenticated actor, so agency A can never read agency B's private chain intelligence. Break-chain stance never crosses a side key. This is the identical guarantee the native UI gives.
- **Cross-agency exposure unchanged** — `get_chain_status` + `mcp_chain_shared` stay as-is; a counterpart's private file is still DB-refused under the restricted role. The new private read only ever returns the authenticated agency's OWN side.
- **Writes** — `canEditNodeIntel` (strict own-side) OR the in-chain `scopeTransactionWhere` fallback, exactly as the actions enforce; `contextTransactionId` re-verified with `scopeOwnershipWhere`. A viewer who may VIEW but not EDIT a node (e.g. read-only on an external-business node) is refused the write — parity with the UI.
- **No approval gate** for chain writes (internal, reversible, send-nothing) — matches `add_sale_note`. The only approval/interception-worthy chain action (sending a neighbour-chase email) is deliberately excluded.

## 6. Infrastructure implications

- **No schema change, no migration, no new RLS, no new restricted-role grant** (Option A). The chain tables are read/written by the privileged app client, which already has access; isolation is the app-layer gate. This removes the staging-first DB risk entirely for this arc.
- Service-from-action refactor is mechanical (move post-session logic into a service fn; action becomes a thin session→viewer wrapper). Low risk; the UI keeps calling the same action signature.
- Dynamic imports keep the chain service graph out of the MCP server boot (as `confirm_milestone` already does).
- Token/latency: `get_chain_assessment` is one scoped read; pipeline enrichment adds two cheap aggregates to an existing query — no per-node fan-out.

## 7. Acceptance tests (staging; no real comms/billing; preserve 38 Hampton + Emily)

Read:
1. **Read parity** — `get_chain_checkins` for a file equals `getChainTabPayload` for that viewer: same nine-step marks, chase-log entries, intel, freshness, readiness, completeness.
2. **Isolation / multi-agency** — as agency A, the MCP read never returns agency B's private entries / step marks / intel / break-chain stance for a shared-chain node; A and B each see only their own side. Verified on a chain with two participating agencies.
3. **Out-of-scope** — a chain/node the actor's agency doesn't participate in reads as not-found (boundary unchanged).
4. **Pipeline** — chain size + position + freshness present in one `get_pipeline_overview` call, matching the Chains UI numbers; no per-file fan-out.

Write:
5. **Log parity** — `log_chain_update` creates a `ChainLinkEntry` identical to `addChainEntryAction` (same `sideKey`, mirrored to file Activity), visible in the native Check-ins UI; idempotent on retry; audited.
6. **Step parity** — `set_chain_progress` toggles a `ChainNodeStepMark` identically; all-nine → `exchangeReadyConfirmedAt` stamped; drop-below clears; the confirmation line is logged.
7. **Edit-gate parity** — an actor who may view-but-not-edit a node is refused every chain write (matches `canEditNodeIntel`).
8. **No side effects** — no external email / billing is triggered by any chain write; interception state unchanged.

## 8. Open questions for founder sign-off (before build)

- Confirm **Option A** (privileged bridge, no RLS change) vs Option B (restricted-role grants).
- Write scope for v1: just `log_chain_update` + `set_chain_progress` + `confirm_chain_ready` + `save_chain_intel`, or also solicitor/completeness/chased?
- `set_chain_progress` NL mapping: conservative explicit-only marks (recommended) vs allowing Claude to infer step marks from the narrative.
- Keep the neighbour-chase EMAIL send out of this arc (recommended) until it gets the `send_email` interception treatment.

---

## 9. Founder decisions (2026-11-29) + pre-build verification

**Decisions:** Option A; full private-intel in v1 (notes, nine-step, readiness, break-chain, solicitors, completeness, chase) excluding external comms; **explicit-only** progression confirmations (interpret NL → steps, never infer unrelated steps complete); server-derive actor/agency/business/sideKey/permissions (never from tool args); rigorous cross-agency / out-of-scope / manipulated-id / claimed-unclaimed-declined / permission-level tests; distinguish confirmed / unconfirmed / outdated / conflicting, and **missing ≠ not-happened**; plain-English direction (bottom / above our sale / below our sale / top); logging a check-in must update the same freshness / ordering / activity as native; **logging ≠ chasing** (neither implies the other); verify downstream effects before classifying approval-free; human-readable terminology everywhere; pipeline enrichment batched + bounded (infra at 1x/10x/100x); preserve native exactly.

### 9.1 Downstream-effects verification (DONE — the approval-free gate)
Read every chain-intel write body verbatim (`app/actions/chain-intel.ts`, `app/actions/chains.ts`). **Finding: none produce an external effect.** Each writes only private rows (`ChainLinkEntry`, `ChainNodeStepMark`, `ChainNodeSolicitor`, `ChainCompletion`, `ChainLink` intel/readiness fields) plus an `internal_note` `OutboundMessage` mirror (`type: "internal_note"`, never client-visible, no push, no email). The `exchangeReadyConfirmedAt` flag (set at all-nine, by `toggleChainStepAction`/`setChainExchangeReadyAction`/`setChainLinkExchangeReadyAction`) is only **read** by the push-to-exchange display — it enqueues nothing, advances no milestone, triggers no billing, and never crosses to another agency or the client. `markChainLinkChasedAction` stamps only `lastAgentChasedAt`. **Conclusion: every chain-intel write is internal, reversible, agency-private bookkeeping → approval-free is correct** (same class as `add_sale_note`). The only external-comms chain action is the neighbour-chase EMAIL send, which is **excluded** from this arc.

### 9.2 Locked implementation design (turnkey)
- **Server-derived identity:** `mcp.readIdentity(actor.userId)` → `IntelViewer { userId, role, agencyId, businessId: progressionBusinessId, canViewAllFiles, scope }`. The `saleRef` from tool args is only ever **verified in scope** first (restricted-role RLS read); agency/sideKey/permissions come from the authenticated actor, never args.
- **C1 reads** — new `lib/mcp/repo/canonical-chain-intel.ts`: `assertSaleInScope` (restricted read) → `getChainTabPayload(saleRef, viewer)` (privileged, viewer-gated, applies `canViewNodeIntel` + sideKey). Shapes per node: plain-English **direction** (reuse `lib/chain/positions.ts` to avoid inverting top/bottom), the nine steps each as **confirmed / unconfirmed** (with an explicit "unconfirmed ≠ not done" note), **outdated** (freshness age from `intel.lastChainCheckAt` / newest entry / `lastAgentChasedAt`), **conflicting** (shared status vs our marks), chase-log entries, break-chain intel (where viewable), neighbour solicitors, readiness (all-nine), completeness. `get_chain_checkins(saleRef)` + `get_chain_assessment(saleRef)` (reuse `computeChainSummary`). `get_chain_status` unchanged.
- **C2 pipeline** — enrich `canonicalPipelineOverview` with chain **size + position** from one extra batched aggregate over `mcp_chain_shared` (`chainId`, `COUNT`, `position`) and **freshness** via a single bounded privileged read of own links' `lastChainCheckAt`/`lastAgentChasedAt` keyed by the page's `ids` (no per-file fan-out, no N+1).
- **C3 writes** — extract service-from-action into `lib/services/chain-intel.ts`, each taking an explicit `actor {userId,userName,role,agencyId,businessId,scope}` (verbatim move of the action bodies; `revalidatePath` stays in the thin action, `logActivity`/DB moves to the service). Both the server action (session→actor) and a new MCP bridge (McpActor→actor) call it — one implementation, native behaviour unchanged. Tools (idempotent + audited, **approval-free** per §9.1): `log_chain_update`, `set_chain_progress` (explicit stepKeys only), `confirm_chain_ready`, `save_chain_intel`, `set_chain_solicitor`, `mark_chain_complete`, `mark_chain_chased`. `log_chain_update` and `mark_chain_chased` are deliberately separate (logging ≠ chasing).

### 9.4 C1 SHIPPED + verified on staging (2026-11-29, commit a01b767f)
Read tools `get_chain_checkins` + `get_chain_assessment` live via `lib/mcp/repo/canonical-chain-intel.ts` (privileged bridge) + `lib/mcp/chain-tools-canonical.ts`, registered in both transports. Verification 11/11 (`scratchpad/verify-chain-c1.cjs`): structure, explicit confirmed/unconfirmed nine-step, distinct freshness-vs-chase, plain-English direction, no internal codes in responses, read parity vs the Hartwell-sideKey DB marks, **cross-agency isolation** (an injected foreign-sideKey mark is excluded from Emily's read), out-of-scope (another agency's file → not found), manipulated/fabricated id → not found, and the chain-wide assessment. No write path, no external comms, no schema/RLS change, no native-code change. **C2 (pipeline) + C3 (writes) are the remaining increments** — C3's extract-service-from-action touches live agency UI code and must be a behaviour-preserving, separately-verified pass.

### 9.3 Execution note
C1 is self-contained (no live-action change). C3 requires the extract-service-from-action refactor of `app/actions/chain-intel.ts` + `app/actions/chains.ts` — live code the whole agency UI uses — so it must be a behaviour-preserving verbatim move verified against native parity (the same server action, now delegating). Recommended build order: **C1 → C2 → C3**, each committed to staging as a whole, verified increment.

### 9.5 C2 + C3 SHIPPED + verified on staging (2026-11-29, commits 5e6c3c73, a8ba94a6)
**C2** — get_pipeline_overview now carries a per-file `chain` triage hint (size, positionFromTop/Bottom,
lastCheckedDays/lastChasedDays, checkInStale), batched (one shared-view aggregate + one bounded
privileged freshness read), no N+1; cost O(page) not O(book). Infra: at 1x/10x/100x the dominant cost
stays the pre-existing in-scope `all` scan; the two chain queries are bounded to <=MAX_SALES ids.
**C3** — write tools via extract-service-from-action: the write logic moved verbatim to
lib/services/chain-intel.ts (ChainActor param); the live server actions are now thin session->actor
wrappers (revalidatePath retained), so non-MCP users are unchanged (tsc clean; the MCP write exercises
the SAME service the native action delegates to). Tools: log_chain_update, set_chain_progress
(explicit-only), confirm_chain_ready, save_chain_intel, set_chain_solicitor, mark_chain_complete,
mark_chain_chased. Approval-free (verified internal-only), audited, human-readable.
Verification 13/13 (scratchpad/verify-chain-c2c3.cjs): C2 enrichment + size parity; every write lands
under the actor's own sideKey (isolation); log_chain_update creates an entry + Activity mirror and does
NOT stamp lastAgentChasedAt; mark_chain_chased stamps it and adds NO entry (log != chase); explicit-only
step rejection; save_chain_intel on own node; solicitor + completeness; out-of-scope nodeRef refused
with nothing written. No schema/RLS change, no external comms, no production change.
**The chain arc (C1+C2+C3) is complete on staging.** Outstanding: the neighbour-chase EMAIL send stays
excluded (needs the send_email interception treatment); §15 (inbound correspondence as evidence) is the
recorded future investigation.

## 10. Refinement backlog (founder-observed in native testing, 2026-11-29 — final pass, NOT yet built)

C1-C3 passed native acceptance (pipeline-wide assessment, NL updates, reversing confirmations, solicitor
updates, chase tracking). Record for a refinement pass:

- **R1 — "never chased" vs "never contacted".** `lastChased: "never chased"` (from `lastAgentChasedAt`
  null) is being read as "never contacted". These are different: a node can have chase-log entries /
  check-ins (contacted) with no `mark_chain_chased` stamp. Reword the freshness output so "never chased"
  can't be mistaken for "never contacted" (surface lastUpdate/lastChecked alongside, and label the chase
  stamp explicitly).
- **R2 — two different progress measures.** Clarify in the read output the difference between a connected
  file's `progressPercent` (milestone-weighted progression of the actual transaction) and the private
  nine-step check-in progression (`ChainNodeStepMark`, what WE have confirmed hearing). Label each so the
  assistant never conflates them.
- **R3 — transaction holds vs chain holds.** Distinguish `TransactionHoldPeriod` (a file's own hold,
  surfaced by get_chain_status/overview) from a chain-level hold (`PropertyChain.holdStatus` /
  `ChainHoldStatus`). Name them distinctly wherever surfaced.
- **R4 — read-but-not-write break-chain intel (INVESTIGATE).** Claude could READ a neighbour's break-chain
  intel but reported it could only WRITE on our own sale. Expected: `canViewNodeIntel` (read) is broader
  than `canEditNodeIntel` (write, strict own-side) — so a viewer may see intel on a node (e.g. an
  own-created stub, or own side) that `save_chain_intel` then refuses. Confirm this is exactly the native
  gate (no over-exposure on read), and make the tools state the view/edit asymmetry so it isn't surprising.
  Verify a CLAIMED neighbour (another agency's file) never exposes break-chain intel on read.
- **R5 — freshness/attention flags after an update.** Verify that after `log_chain_update` /
  `set_chain_progress`, the freshness + needs-attention flags recompute correctly on the next read (the
  entry refreshes lastUpdate; `save_chain_intel` refreshes lastChecked; a chase refreshes lastChased) — and
  that a just-updated node drops out of "needs attention".
- **R6 — recorded vs actual progress.** Keep reinforcing throughout that confirmed steps are what the
  agency has RECORDED hearing, not independently verified fact; unconfirmed/missing is "not recorded", not
  "not done". (Already in the copy; make sure the refinements above don't weaken it.)
