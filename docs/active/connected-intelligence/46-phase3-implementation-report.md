# Phase 3 — implementation report (local; staging deploy deferred)

> Running record of Phase 3 local implementation (Batches 3A→3E), per the approved plan
> [`45-phase3-plan.md`](45-phase3-plan.md). Local implementation + per-batch automated verification +
> file-scoped commits only. **No pushes, deployments, staging mutations or production changes.** One
> consolidated staging deploy at phase end (separate authorisation) → native acceptance + independent DB
> verification + the mandatory running-application regression → formal closure. This doc is the durable
> per-batch record; the consolidated acceptance / closure is tracked at phase end.

## Verification cadence (as agreed)

Each batch gets its strongest appropriate **local** verification now: `tsc`, the embedded-postgres
harness (`mcp:canonical-verify`) extended per variant (restricted-role permit/refuse, approval
required + single-use + stale/replay, idempotency, canonical guards, independent re-gating, persisted
outcomes), and canonical parity by behaviour-preserving extraction. Where a path is **server-only**
(the tool handler calls the module `prisma` singleton or dynamic-imports a `server-only` service), it
cannot run through the embedded harness as the tool handler; we instead exercise the **injectable
executor** on the embedded DB (the Batch-3A broker precedent) and record the full tool-handler
end-to-end as a **phase-end native-acceptance** item. No unexecuted path is claimed as passed.

---

## Batch 3A — contacts & professional assignment (COMPLETE, committed)

Commits: `68e77046` (manage_contact create D / edit + reissue C), `25d7351e` (assign_solicitor C +
find_solicitor directory), `115de1cf` (assign_broker C + find_broker directory). Harness: ALL PASS.
(Details in the commit messages; not repeated here.)

---

## Batch 3B — invitations (COMPLETE, committed locally)

**Scope.** Two class-C tool families, both reusing the canonical choke points:

- `invite_to_portal` (`invite` / `resend`) — emails an existing portal-eligible client their secure
  portal link. Reuses the canonical `sendPortalInviteByToken` render + "Portal invite" OutboundMessage
  bookkeeping.
- `invite_chain_neighbour` (`email_invite` / `resend` / `share_link` / `revoke_share`) — the chain
  placeholder invitation + the claimable manual share link. Reuses `sendChainInvite`'s credential mint
  (`markChainLinkInvited`) + branded render (`renderChainInviteEmail`) and the share-token mint/revoke.

(The one-shot "create a new contact AND invite" is intentionally **not** a combined tool: `manage_contact
create` (3A, class D) then `invite_to_portal` (3B, class C) already achieves it in two canonical steps,
so no capability is lost and the in-tx create+render ordering stays simple. Recorded for a later nicety.)

**Delivery vs the business operation (founder's particular attention).** The invitation **bookkeeping
and credential STATE CHANGES** (the "Portal invite" OutboundMessage marker; the chain `inviteToken` +
`inviteStatus=SENT`; the `shareToken` mint/revoke) are persisted **inside the approval-consume
transaction** and therefore survive interception — read-back works on staging. The external **SendGrid
delivery** is suppressed on every non-production environment (`getMcpDeliveryMode()` → `intercept`):
the issuance is recorded, the email is **held**, and the tool response is the honesty gate ("HELD, not
delivered"). On production-live the email dispatches **post-commit** through the exact canonical path
(byte-identical to the UI invite). **Share-link mint/revoke are state changes, not email** — fully
executed and independently verified under interception. Idempotency (`McpIdempotencyKey`, keyed on the
approval) guarantees one-time either way.

**Architecture / reuse (behaviour-preserving extractions; UI paths unchanged).**

- `lib/services/portal-invite.ts` — split into `renderPortalInviteByToken` (pure render) +
  `recordPortalInviteOutbound` (the shared OutboundMessage) + the unchanged `sendPortalInviteByToken`
  (= render → send → record). db-injectable so the render runs on the bridge's transaction.
- `lib/chain/invite.ts` — split into `freshChainInviteToken`, `markChainLinkInvited` (the SENT state
  change, db-injectable), `renderChainInviteEmail` (pure render) + `dispatchChainInviteEmail`
  (render + send). `sendChainInvite` now = mint token → markInvited → dispatch → analytics (unchanged).
- `lib/agency-email/templates.ts` — `resolvePortalInviteContent` (+ the internal `scopedRow` /
  `getRow` / `getBusinessRow` / `getPlatformRow`) made db-injectable (optional `db`, default = app
  singleton; every existing caller unchanged) so the invite copy resolves on the bridge's connection.
- `lib/services/chain-intel.ts` — `requireActorStubManage(actor, linkId, db)`: the actor-built
  equivalent of `canManageStub` + `loadChainEditContext` (stub-only; `canEditNodeIntel`; business-scope
  chain context). The **independent per-write re-gate** the privileged chain bridge requires (plan §7).
- `lib/services/mcp-invite.ts` — the privileged app-client bridge:
  `executePortalInviteWithApproval` + `executeChainInviteWithApproval`. Each renders read-only,
  re-verifies scope / re-applies `requireActorStubManage` **inside** the `consumeApprovalOnTx`
  transaction (never trusting the tool's earlier read), records the state change, and dispatches
  post-commit (live only). `db` injected in tests.
- `lib/mcp/repo/canonical-invite.ts` — the portal-invite tools (preview on the restricted role;
  execute delegates to the bridge). **Does not import `@/lib/prisma`** — no new no-privileged-fallback
  allow-list entry. Chain invite/share tools live in the already-allow-listed
  `lib/mcp/chain-tools-canonical.ts`.
- Registered in `lib/mcp/http/in-app.ts`.

**Security / tenancy.**
- Portal invite bookkeeping could run on the restricted role (OutboundMessage INSERT + Contact SELECT
  already granted), but the full render + send spans Agency/User/ProgressionBusiness + the external
  send, so it runs on the app-client bridge with the approval re-checked **and** `scopeOwnershipWhere`
  re-applied to the contact's sale. **No new DB grant.**
- Chain invite/share write `ChainLink` (not granted to the restricted role, deliberately) → the
  chain app-client bridge (the C1–C3 precedent), with `requireActorStubManage` re-gating each write
  (claimed-node refused, cross-agency stub refused, permission refused). **No new DB grant.**
- No new `no-privileged-fallback` allow-list entry (the bridge lives in `lib/services/**`; the MCP
  repo file stays prisma-free; chain tools reuse the existing allow-listed file).

**Local verification (`mcp:canonical-verify`, embedded postgres — ALL PASS).** New Batch-3B section:
- `preview_invite_to_portal` mints a bound approval + discloses recipient + held-on-staging; out-of-scope
  (B1) refused with no approval.
- `invite_to_portal`: unapproved refused (nothing recorded); **approved execute records the invite
  (bookkeeping persists) with delivery HELD** under interception; replay no-op (no second record);
  independent re-gate refuses a contact on an out-of-scope sale before any write.
- `requireActorStubManage`: own-agency stub permitted; claimed node refused; another agency's stub refused.
- `invite_chain_neighbour email_invite`: unapproved refused (still NOT_SENT, no token); **approved
  execute mints the credential + moves to SENT (state persists; delivery HELD)**; replay no-op.
- `share_link`: mints a shareToken (no email) + returns the claim URL under interception.
- `revoke_share`: clears the shareToken (fully executed under interception).
- `tsc --noEmit` clean for all Batch-3B files (one pre-existing error in an **untracked** file from
  another session, `components/ui/ScrollFade.tsx`, is not part of this work and excluded from the commit).

The harness switched `mcp:canonical-verify` to the established `e2e-server-only-loader` (already used by
the e2e scripts) so the `server-only` portal-invite render can execute in the node harness — a pure
no-op stub of the `server-only`/`client-only` markers; existing checks unaffected.

**Phase-end native-acceptance items (recorded, not yet executed).**
- The full tool-handler `invite_to_portal` / `invite_chain_neighbour` **execute** through the registered
  MCP handler (which resolves `getMcpDeliveryMode()` + calls the bridge on the module `prisma` singleton)
  — proven here via the injectable executor + the restricted-role preview; the handler-level end-to-end
  is a phase-end native item (same boundary as the Batch-3A broker/solicitor tool wiring and the chain
  C1–C3 reads).
- **Production-live delivery** (the actual SendGrid send + the canonical "sent" record on prod) — staging
  always intercepts, so the live path is verified by code reuse (`sendPortalInviteByToken` /
  `dispatchChainInviteEmail` are the exact UI transports) and confirmed at the phase-end prod step.

### 3B follow-up — read-back honesty under interception (RESOLVED)

Founder clarification: verify `inviteStatus=SENT` / the "Portal invite" record doesn't misrepresent
delivery in UI or MCP read-back. Findings + resolution:
- **MCP `get_sale_activity`** derives `delivery.state` via `deliveryOf` (canonical-detail.ts): a row
  with `sentAt` → `"sent"` (accepted, verified:false); `status:"queued"` + no `sentAt` → `"held"`.
  The original 3B portal invite recorded `status:"sent"` + `sentAt` under interception → it would have
  read as "accepted", which is FALSE (it was held, never handed to the mail system). **Fixed:** under
  interception the portal invite is now recorded as **held** (`status:"queued"`, no `sentAt`), so
  read-back reports `delivery.state="held"` and `getLastContactedByContact` (counts only
  sent/delivered/opened/clicked) does NOT treat it as contacted. Proven in the harness
  ("HELD invite stored as 'queued' + no sentAt"; "get_sale_activity reports … delivery.state='held'").
- **Chain `inviteStatus=SENT`** is surfaced by the canonical chain read as **"invited (not yet joined)"**
  (canonical-chain-intel.ts) — a credential/funnel fact, NOT a delivery claim. No read-back derives
  "delivered" from it; a chain invite writes no OutboundMessage, so `get_sale_activity` has nothing to
  misread. The tool response remains the honesty gate ("HELD, not sent"). No change needed.
- **UI contacts card** (`getPortalLinkSentByContact`) is a coarse binary "an invite exists / not failed"
  affordance (shows "Invite sent"), not a delivery-verified claim; unchanged (modifying that shared
  signal is out of scope and would be a behaviour change). The delivery SEMANTICS live in `deliveryOf`,
  which is now honest. Three states distinguished: **held** (recorded, not sent) vs **accepted**
  (`sent`, verified:false) vs **verified** (delivered/opened, verified:true).

---

## Batch 3C — chain structure management (COMPLETE slice, committed locally)

**Delivered:** `manage_chain_structure` + `preview_manage_chain_structure` for the structure-MANAGEMENT
operations on existing placeholders: **`edit_stub`**, **`move`**, **`remove`**.

**Dynamic D/C classification, determined server-side from live chain state (plan §2.6/§4):**
- `remove` → **always class C** (removing a node changes shared/claimed structure others rely on).
- `edit_stub` → **class C** when `chainHasForeignClaimedNode` (the chain holds a claimed sale owned by
  another party), else **class D**.
- `move` → **class D** (the canonical `moveChainLinkAdjacent` LOCKS the moment any other party has
  claimed, so it can never touch shared structure; a shared chain returns `locked`, surfaced as a
  clear refusal).
- The gate is re-checked at preview AND inside the execute transaction (`requireActorStubManage` for
  edit_stub/remove, `canActorManageChain` for move) — human approval never overrides a canonical
  restriction; the approval's `stateVersion` binds the shared flag + the node's claim/invite state, so
  a claim/shared change between preview and execute makes it stale (fresh approval required).

**Architecture (behaviour-preserving extractions; UI paths unchanged):**
- `lib/services/chains.ts` — `removeChainLink`, `moveChainLinkAdjacent`, `updateChainLinkStub` made
  db-injectable (optional `db`, default app singleton); `lib/chain/positions.ts` `repackPositions` too.
  So the class-C write co-commits with the approval consume in ONE transaction (atomic), and the harness
  runs the real writes on the embedded DB.
- `lib/services/chain-intel.ts` — `canActorManageChain` (actor-built `canManageChain` +
  `externalMemberChainAccess`) and `chainHasForeignClaimedNode` (the D/C determinant), both db-injectable.
- `lib/services/mcp-invite.ts` — `executeChainStructureChange(params, db)`: class C runs atomically via
  `consumeApprovalOnTx` with the gate re-applied inside the tx; class D is approval-free. `db` injected
  in tests.
- `lib/mcp/chain-tools-canonical.ts` (already allow-listed) — the two tools; the tool computes the class
  from live state, refuses a class-C action without an approvalRef, and routes class-D approval-free.

**Security:** no new DB grant (ChainLink stays ungranted to the restricted role; the write runs on the
chain app-client bridge). The gate is built from the actor, never tool args, and re-applied per write.
Private chain intel (side-key-walled, C1–C3) is never read or written by these ops.

**Local verification (`mcp:canonical-verify` — ALL PASS).** `chainHasForeignClaimedNode` TRUE for a
shared chain / FALSE for a wholly-own one; `canActorManageChain` TRUE for the actor's own chain;
edit_stub (class D) approval-free update lands; move (class D) reorders an all-own unclaimed chain;
move LOCKED on a shared/claimed chain; remove (class C) unapproved-refused / approved-atomic-remove /
replay-no-op. `tsc` clean (whole tree).

**Phase-3 FOLLOW-UP (bounded, not a Phase-4 deferral) — add-family + self-link + standalone create.**
Growing the chain (`add_above` / `add_below` / `add_branch` / `insert`), standalone `create`, and
`self_link`/merge are not yet exposed. Reason (not rushed): their canonical fns
(`addChainLink`/`addAboveLink`/`insertLinkAdjacent`/`addChainBranch`/`selfLinkOwnSale`) each end with a
`getChainV2(chainId)` read-back and (for self-link) a complex merge, so making the class-C path atomic
needs those + the large `getChainV2` reader made transaction-injectable. The gate (`canActorManageChain`)
+ the D/C determinant are already built and harness-proven, so the follow-up is bounded wiring + the
injectable refactor. `create` also overlaps 3E's chain seed. Tool descriptions say so ("Adding new nodes
or linking your own sale is not yet available here — use the app").

**Running-app regression (phase-end, mandatory):** the live chain drawer edit-stub / reorder / remove
must behave identically after the `chains.ts` db-injection (default-path behaviour is unchanged).

---

# HANDOVER for 3C (follow-up) → 3E (durable; reconnaissance complete)

> 3B is committed + verified. 3C–3E are **not started**. This is the precise resume plan; the
> patterns are all now established (privileged app-client bridge + `consumeApprovalOnTx`;
> injectable executor tested on the embedded DB; actor-built permission gate; delivery-intercept
> for external comms; class-C approval binding with `payloadHash` + `stateVersion`). Follow the
> Batch-3A broker + Batch-3B invite files as the templates. Standing rules unchanged: local only,
> file-scoped commits, no pushes/deploys/staging mutations, preserve other sessions' work, stop for
> the §12 stop-conditions.

## Shared harness reality (applies to 3C–3E)

The tool HANDLERS call the module `@/lib/prisma` singleton (the chain bridge, the sale-create flow),
which in the `mcp:canonical-verify` node harness points at a synthetic dummy URL → it cannot run the
handler end-to-end. The proven pattern (Batch 3A broker, Batch 3B invites) is an **injectable
executor** (`execute…WithApproval(params, db = prisma)`) that the harness calls with an embedded
`PrismaClient({ datasources: { db: { url: pg.superuserUrl } } })`, plus the restricted-role PREVIEW
path run through the registered handler. The full handler end-to-end + production-live delivery stay
**phase-end native-acceptance** items. `mcp:canonical-verify` now uses the `e2e-server-only-loader`,
so `server-only` services import fine in the harness.

## Batch 3C FOLLOW-UP — add-family / self-link / create (bounded; NOT started)

The structure-MANAGEMENT slice (edit_stub / move / remove) is DONE (see the completion record above).
Remaining, as a bounded Phase-3 follow-up:

- **Growing the chain:** `add_above` / `add_below` (spine), `add_branch` (`MAX_ONWARD_BRANCHES = 3`),
  `insert` (between). Fns: `addChainLink` / `addAboveLink` / `insertLinkAdjacent` / `addChainBranch`
  in `lib/services/chains.ts`. Gate = `canActorManageChain` (built + harness-proven).
- **`self_link`/merge:** `selfLinkOwnSale` (returns `{ok}|{ok:false, reason: at_limit|same_chain|
  chain_shared|chain_shape}`; can MERGE another chain; eligibility = `scopeTransactionWhere` + status
  in active/on_hold). Always class C.
- **standalone `create`:** `createChainV2` — overlaps 3E's chain seed; lowest priority.

**Why not done now (not rushed):** each add-family fn ends with a `getChainV2(chainId)` read-back and
`selfLinkOwnSale` runs a complex merge; to keep the class-C approval ATOMIC (co-commit with
`consumeApprovalOnTx`) these fns + the large `getChainV2` reader must be made transaction-injectable
(the same pattern already applied to remove/move/updateChainLinkStub/repackPositions). That is a
moderate, careful extraction on a 2891-line high-blast-radius file — a bounded next step, not a rush.
The actor gate + the D/C determinant (`chainHasForeignClaimedNode`) are already in place, so the
follow-up is: make the add-family + `getChainV2` injectable → add the actions to the existing tool
(class-D add on unclaimed/unshared via `runWrite`; class-C via `executeChainStructureChange`-style
bridge when shared or self_link) → extend the harness. Dynamic D/C rule unchanged (shared → C).

## Batch 3D — file assignment (COMPLETE, committed locally)

**Delivered:** `assign_file` + `preview_assign_file` (class C): `owner` (reassign the originating
client manager / `agentUserId`, director-only), `progressor` (set `assignedUserId`), and
`unassign_progressor`. Distinct from the Phase-2 manage_task assignee (a to-do assignee).

**Architecture (behaviour-preserving extraction; UI paths now delegate):**
- `lib/services/file-assign.ts` — `reassignOwnerForScope` + `assignProgressorForScope` extracted
  VERBATIM from `reassignAgentAction` / `assignUserAction` (session→actor), keeping the strong
  cross-business guard + the director-only / in-house permission inline. db-injectable. Plus the
  privileged bridge `executeFileAssignWithApproval(params, db)` (consumeApprovalOnTx + the service +
  a direct audit note, atomic). The actor-side `resolveBusinessOwner` = `progressionBusinessRole`
  === 'owner'.
- `app/actions/transactions.ts` — both UI actions now delegate to the services + keep the activity
  note (logActivity), the fire-and-forget push, and revalidate (unchanged behaviour).
- `lib/mcp/repo/canonical-file-assign.ts` — the tools (preview on the restricted role; execute via
  the bridge). Does NOT import @/lib/prisma. The internal push to the new assignee is held on
  non-production (fired post-commit, live only).

**Security (negative tests are the gate, all harness-proven):** owner-reassign REFUSES a non-director
and a target in another agency; progressor-assign REFUSES a plain agency director (no admin/owner/
in-house) and REFUSES a TSP/agency file assigned to an EXTERNAL progression-business member
(cross-business guard); the class-C approval is required + single-use (unapproved refused, approved
execute sets exactly the right column, replay no-op). No new DB grant (the write + its User/Agency/
ProgressionBusiness guard reads run on the app-client bridge).

**Local verification (`mcp:canonical-verify` — ALL PASS; tsc clean).** 8 new 3D checks (above).
Full tool-handler end-to-end + the live push remain phase-end native-acceptance.

**Minor follow-up:** a discoverable cross-business progressor pool read (the agency-teammate pool is
already served by `get_sale_tasks.assignableTeammates`); v1 validates whatever `userRef` is given and
the guard refuses an invalid/cross-business one.

## Batch 3E — sale creation (`preview_create_sale` → `create_sale`), class C — HIGHEST RISK

**Do the investigations BEFORE claiming safe (plan §2.1, §12 stop-conditions):**
1. **Concurrency/TOCTOU.** There is **no DB uniqueness on normalised address** (`PropertyTransaction`
   unique keys = `replyToken`, `migrationIdempotencyKey` only). The duplicate scan
   (`app/actions/transactions.ts:509-571`) is an in-memory per-agency scan → a TOCTOU window the
   idempotency key does NOT close (two MCP creates with different idempotency keys, or UI+MCP racing,
   can both create the same address). **If closing it needs a schema change (normalised-address unique
   index + advisory lock) → STOP and report** (outside the no-schema-change scope).
2. **Crash/retry atomicity.** The core create is one `prisma.$transaction`, but milestones/reminders/
   chain seed + emails run POST-commit. Trace a crash after core-commit before seed + a retry: must not
   create a second file or a second `businessPerSaleChargedAt` stamp. Idempotency key = caller token +
   resolved address + agency. Confirm the MCP retry converges to the same state as
   `recoverSaleSetupAction`, or report the gap.

**Build (decision 2, approved).** Behaviour-preserving extract `createTransactionImpl`
(`app/actions/transactions.ts:168`, ~680 lines) → `createSaleFlow(actor, input, { approvedDuplicateId? })`
in `lib/services/` (verbatim move; `requireSession()`→injected actor; the thin action stays a
session→actor wrapper + `revalidatePath`). `create_sale` calls the same flow. **Extraction, not a
rewrite** — escalate only on a genuinely material architectural decision.

**Mandatory `preview_create_sale`:** re-runs the duplicate scan + reports readiness
(`checkOutsourcedHandoverReadiness`) + the **£5-at-add billing consequence for an external business
file** (decision 1). A duplicate match → report it, do NOT proceed without an explicit human
decision that binds the specific `duplicateId` into the approval. **Revalidate the duplicate scan at
EXECUTE**, not only preview; a new/different match invalidates the approval (fresh approval needed).
Never pass `forceCreate` silently. **Relist is Phase 4 — removed from 3E** (preview may report
`relistable:true`, never relists).

**Compound external sends** (outsource-intro email + chain-invite emails fired by create) come under
the exact 3B approval/intercept story: the preview identifies the real recipients/branding, execute
revalidates, delivery held on staging.

**MOS v1 (decision 3):** structured fields only; `create_sale` from structured fields does NOT
auto-confirm VM2/PM2 and must say so. Never represent a memorandum as stored when it isn't.

**Verification:** heaviest. Harness: no duplicate charge / no second file on retry; billing stamp
lands exactly once + NO Stripe call fires (billing dark); seeded milestones/reminders/contacts/chain
match; held sends leave no delivered artifact; tenancy (ownership resolved server-side, never from
args; `TSP_ONLY_TX_WHERE`). **Running-app regression on the new-sale wizard is the gating closure item**
— needs the safe local app + local DB (external side-effects hard-disabled) that §9 says to stand up
at phase start; if it can't be stood up, that is a blocker to report.

## Phase-end (all batches, before closure)

One consolidated staging deploy (separate authorisation) → native MCP acceptance + independent DB
verification + response-accuracy spot-checks + the mandatory running-app regression (§7, §9.7) +
validate the committed git tree has no untracked-file imports ([[reference_icon_catalogue_uncommitted_dep]];
note the other-session `components/ui/ScrollFade.tsx` churn seen this session). Phase 2 formal closure
remains separately outstanding — do not let Phase 3 obscure it.
