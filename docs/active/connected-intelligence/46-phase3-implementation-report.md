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

---

---

# HANDOVER for 3C → 3E (durable; written after 3B, reconnaissance complete)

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

## Batch 3C — chain structure (`manage_chain_structure`), class D + C

**Native surface (verified this session).**
- Service fns in `lib/services/chains.ts` (all take plain params, use module `prisma`, NOT db-injectable):
  `createChainV2`, `addChainLink` (spine), `addAboveLink` (column top), `insertLinkAdjacent`
  (between), `addChainBranch` (`MAX_ONWARD_BRANCHES = 3`), `selfLinkOwnSale` (can MERGE; returns
  `{ ok, chain } | { ok:false, reason: at_limit|same_chain|chain_shared|chain_shape }`),
  `updateChainLinkStub`, `removeChainLink(linkId, chainId)`, `moveChainLinkAdjacent` (locked once a
  neighbour claims).
- Permission gates live in the ROUTES, replicate them actor-side:
  - **add / create / self_link** → agency-aware `canManageChain` (internal staff OR the actor's
    agency owns/created a link in the chain), with `externalMemberChainAccess(session, chainId)` for
    business members. Lift `agencyManagesChain` (`lib/chain/permissions.ts`) + the links-route
    `canManageChain` into an actor form; business members use `externalMemberChainAccess`'s
    `participates`.
  - **edit_stub / remove** → `canManageStub`. **Already done:** reuse `requireActorStubManage`
    (added in 3B to `lib/services/chain-intel.ts`).
  - **move** → same manage gate PLUS the "locked once another party has claimed" refusal
    (`moveChainLinkAdjacent` already enforces; surface a clear reason).
  - self_link eligibility → `scopeTransactionWhere` + status in (`active`,`on_hold`) (route lines ~96).
- **Adding a link never sends an invite** (invites are the separate 3B tool) — preserve that.

**Class split (plan §2.6/§4) — determine at runtime from claim state:**
- **Class D** (no approval, audited): `create`; `add_node`(spine/above)/`add_branch`/`edit_stub`/
  `insert`/`move` when the whole affected structure is UNCLAIMED and touches only the actor agency's
  own placeholders.
- **Class C** (bound approval + consequence preview): `remove`, `self_link`, any MERGE
  (`selfLinkOwnSale` folding in another chain), and ANY otherwise-permitted change touching
  **shared/claimed** structure (a node with `transactionId != null` that a *different* participating
  business can see). Helper to write: `chainStructureIsShared(chainId, actorAgency)` = any claimed
  node whose owning agency ≠ the actor's. `move` once a neighbour claimed is **refused** (locked),
  not downgraded.
- Human approval NEVER overrides a canonical permission refusal (preview re-checks the manage gate).

**Build.** `manage_chain_structure(saleRef, action, …)` + `preview_manage_chain_structure` for the
class-C actions, added to `lib/mcp/chain-tools-canonical.ts` (already allow-listed; reuses `chainActor()`,
`runWrite`, `createPersistentApproval`, `consumeApprovalOnTx`). Put the class-C execute bodies in an
injectable `executeChainStructureWithApproval(params, db)` in `lib/services/mcp-invite.ts` (or a new
`lib/services/mcp-chain-structure.ts`) so the harness can drive them on the embedded DB. Class-D
actions use the existing approval-free `runWrite` wrapper (like the other chain writes), with the
actor manage-gate applied first.

**Decide before building (small):** `chains.ts` structure fns are not db-injectable. Options: (a) add
an optional `db` param to the fns you call (behaviour-preserving, default = module prisma) so the
harness runs the real write on the embedded DB — *preferred for the verification bar*, moderate edit;
(b) accept native-acceptance for the writes and harness-prove only the gate + D/C determination +
approval machinery. Recommend (a) for `removeChainLink`/`selfLinkOwnSale`/`moveChainLinkAdjacent`
(the class-C ones) since those are the security-critical writes.

**Harness (extend `scripts/mcp-canonical-verify.ts`):** actor manage-gate permits own-agency / refuses
cross-agency / refuses a non-participant; `move` locked-once-claimed refused; D-vs-C determination
correct (unclaimed→D, shared/claimed→C); class-C approval required + single-use + stale/replay;
`addChainBranch` at-limit (3) refused; `selfLinkOwnSale` merge-of-shared refused (`chain_shared`);
cross-tenant write lands nothing. Use chain C1 (A1 claimed ↔ B1 claimed) + a seeded unclaimed stub.

**Running-app regression (phase-end, mandatory):** the live chain drawer add/insert/move/remove/
self-link must behave identically after any `chains.ts` change.

## Batch 3D — file assignment (`assign_file`), class C

**Native (verified).** `assignUserAction(txId, assignedUserId|null)` — in-house/SP progressor
(`assignedUserId`) with the cross-business guard (in-house assignee shares the file's agency +
`isInHouseProgressor`; external file → assignee's `progressionBusinessId` matches; TSP file → reject
external) + a fire-and-forget push to the new assignee. `reassignAgentAction(txId, newAgentUserId)` —
file owner (`agentUserId`), director-only (negotiator only under in-house progression); a file must
always have an owner. Both in `app/actions/transactions.ts` (~:1877 / ~:1812).

**Build.** Extract both into injectable `lib/services/file-assign.ts` (`assignProgressorForScope` /
`reassignOwnerForScope`, `(txId, userId, scope, db)` — verbatim move with `requireSession()`→actor,
keeping the cross-business guard + director-only inline; the UI actions delegate + keep push +
`revalidatePath`). `assign_file(saleRef, action: progressor | unassign_progressor | owner, userRef,
approvalRef)` + preview, all class C, in a new `lib/mcp/repo/canonical-file-assign.ts` (delegates to
the service; may run restricted — `PropertyTransaction` UPDATE is granted + write-guarded — EXCEPT the
push is post-commit, like portal-invite's dispatch). Discover the assignable pool via a read: reuse
`listAssignableAgentsForAgency` (already used by `get_sale_tasks.assignableTeammates`) + add a
progressor-eligible pool for the cross-business case (minimised: ref + name + role).

**Harness:** cross-business assignee refused; owner-reassign by a non-director refused; in-scope
assign sets exactly the right column (`assignedUserId` / `agentUserId`); approval required + replay;
cross-tenant lands nothing; the push is NOT sent under interception (held). Negative tests are the
gate (plan §2.4).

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
