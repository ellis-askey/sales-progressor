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

## Batch 3E — sale creation — CONCURRENCY RESOLVED (committed `3e8abb84`); extraction IN PROGRESS

**Founder decision (2026-12-05): close the gap properly.** Done WITHOUT a schema change — a
transaction-scoped **advisory lock** on the canonical `createTransaction` was investigated and proven
sufficient, so no uniqueness constraint was introduced (the smallest robust canonical solution).
Finding 1's stop-condition is therefore **resolved**; the sub-sections below are retained as the
investigation record. The `createSaleFlow` extraction + `create_sale` write proceed on this base.

### Concurrency RESOLUTION (committed `3e8abb84`)
- An **opt-in `dedupeGuard`** on `createTransaction` takes `pg_advisory_xact_lock(hashtext(agency),
  hashtext(dedupe-normalised address))` as the first act of its create `$transaction`, then re-checks
  for a live (active/on_hold/withdrawn) file at that address and throws `DuplicateAddressError` unless
  `forceCreate`. Two concurrent same-address creates serialise on the lock; the loser sees the
  committed row and is rejected. Applies to the new-sale wizard now and the MCP `create_sale` via the
  SAME service. `$executeRaw` (the lock's `void` return can't be `$queryRaw`-deserialized).
- Investigated items, all satisfied: normalised-address consistency (same dedupe form for lock +
  re-check + pre-scan); agency boundaries (lock keyed per-agency; cross-agency same address →
  different lock); forceCreate (lock still taken, throw skipped); historical/withdrawn/completed
  (same status filter — completed never blocks); relisting (unchanged; separate op); every entry
  point (guard is OPT-IN → migration/seed/import, which dedupe via `migrationIdempotencyKey`, are
  untouched; UI + MCP opt in); concurrent different actors/keys (lock is address-keyed, not
  key-keyed → serialises regardless); lock ordering/deadlock (ONE lock per create, released at
  commit/rollback — no 2-lock ordering, no deadlock; transaction-mode-pool safe).
- **Empirical proof** (`mcp:canonical-verify`, SIMULTANEOUS requests, not sequential retry): CONTROL
  two concurrent unguarded same-address creates BOTH land (race is real); GUARDED two concurrent
  same-address → EXACTLY ONE lands, ONE rejected duplicate; cross-address → both land. All pass.
- **No schema change applied.** If a belt-and-braces DB uniqueness constraint is later wanted as
  defence-in-depth, it would be a per-agency partial unique index on the normalised address scoped to
  active-ish statuses — presented for separate approval before applying; NOT required for correctness
  given the lock.

### (Investigation record) Finding 1 — concurrency / TOCTOU (now RESOLVED above)

### Finding 1 — concurrency / TOCTOU (STOP-CONDITION)
The canonical create path does NOT protect against two simultaneous DISTINCT creates of the same
normalised address. Evidence (verified in code this session):
- The duplicate guard (`app/actions/transactions.ts:511-573`) is an in-memory `findMany` → `.find`
  that runs OUTSIDE the create transaction, BEFORE `createTransaction`.
- There is NO DB uniqueness on address: `PropertyTransaction`'s only unique keys are `replyToken`,
  `migrationIdempotencyKey`, `chainLinkId`, `activeBuyerRoundId` (schema-confirmed). No
  `pg_advisory_lock` anywhere in the create path.
- So two creates racing (ordinary UI + MCP, or two MCP creates with DIFFERENT idempotency keys) both
  pass the scan (neither sees the other's uncommitted row) and both insert → two legal files at the
  same address, each (for an external-business file) stamping its own £5 `businessPerSaleChargedAt`.
- The MCP `McpIdempotencyKey` dedups only a SINGLE caller's RETRY (same key); it does NOT close the
  concurrent-distinct-create race. Revalidating the scan at execute NARROWS the window to the
  scan→insert gap but does NOT close it. **Idempotency alone does not solve this** (as the plan
  warned, §2.1).
- This is a PRE-EXISTING property of the canonical path (the UI has the same race today); MCP adds
  another concurrent caller but does not change its kind.

Closing it PROPERLY needs a material change OUTSIDE the approved 'no schema change / no new infra'
scope — hence the stop:
- a **per-agency normalised-address partial unique index** (a stored `normalisedAddress` column or a
  functional/expression index on the normalised form, scoped to the active-ish statuses the guard
  checks), and/or a **Postgres advisory lock** keyed on (agency, normalised address) wrapping the
  scan+insert in ONE transaction so the loser is DB-rejected and routed to the duplicate path.

### Finding 2 — crash/retry atomicity (SAFE for double-file/double-charge; seed needs convergence)
- The CORE insert is atomic: `createTransaction` (`lib/services/transactions.ts:1183`) wraps the
  `PropertyTransaction.create` + the `businessPerSaleChargedAt` stamp + trial state in ONE
  `prisma.$transaction`. The £5 stamp is a DB column write co-committed with the file (`:1232`),
  NEVER a Stripe call — it lands exactly once per file (billing-dark verified: no Stripe call fires).
- The SEED runs POST-COMMIT, best-effort (`.catch`), NOT atomic with the core: milestone init, MOS
  auto-confirm, `createInitialRemindersInline`, the outsource-intro email, `createChainV2` +
  `sendChainInvite`, self-link. A crash after core-commit before the seed leaves a committed-but-
  unseeded file; the canonical recovery is `recoverSaleSetupAction` (`app/actions/transactions.ts:2164`).
- MCP retry story (sound): a retry keyed on (caller token + resolved address + agency) conflicts on
  the idempotency-key insert → refused → NO second file, NO second £5 stamp. The first file, if its
  seed was interrupted, must be converged via `recoverSaleSetupAction` (or the response must report
  it needs recovery). Post-commit external emails are intercepted/held on staging.
- So crash/retry does NOT risk a double file or double charge; the only residual is seed convergence,
  which the canonical recovery already handles and the MCP path can reuse.

### Decision — RESOLVED (founder: close the gap properly)
Chosen: **close the gap** — and the investigation found the advisory lock alone suffices, so it was
done WITHOUT the schema change (option A's goal, achieved by its lighter sub-option). Committed
`3e8abb84` + proven empirically (above). No uniqueness constraint introduced; a belt-and-braces DB
index remains available as optional future defence-in-depth (separate approval).

Remaining 3E extraction plan (now unblocked): behaviour-preserving `createTransactionImpl` →
`createSaleFlow(actor, input, {approvedDuplicateId?})`; the preview does the mandatory duplicate +
readiness + £5-at-add disclosure; execute passes `dedupeGuard` (race closed) + revalidates; compound
external sends under the approval/intercept story; MOS v1 structured-fields-only, never 'stored';
relist = Phase 4. Crash/retry hardening (empirical: approval-consume + core insert atomic; idempotency
same-key; different-key caught by the address lock; seed convergence — distinguish auto vs manual
recovery). The heaviest-verified batch + the new-sale-wizard running-app regression remain its gates.

### 3E progress (2026-12-05 pt.2) — env + extraction DONE; MCP tools remain

**Local acceptance environment — DONE (committed `cb7e260d`, `4f045336`).** `npm run local:acceptance`
(`scripts/local-acceptance.ts`): disposable isolated embedded postgres (loopback), real schema +
fictitious seed, external side-effects HARD-DISABLED (no SendGrid/Stripe/push/WhatsApp; MCP comms off;
email→sink) and VERIFIED fail-closed before any mutation (aborts if any DB url isn't loopback or a
prod/staging host appears). Reusable `captureSaleOutcome` reader. Lightweight; reuses existing
embedded-postgres tooling; no new infra/subscriptions.

**`createSaleFlow` extraction — DONE + verified (committed `d2574fd0`).** Behaviour-preserving: the
~650-line body is unchanged; it now takes the already-resolved `session` as a parameter (UI wrapper
builds it via requireSession + keeps the gates/applyViewAs + revalidate-on-success; MCP will build a
session-shaped actor). Running-app regression in the isolated env PASSES: a real create produces the
full correct canonical outcomes (ownership, no-£5 agency billing, both contacts, milestones, reminders,
no external email); same-address re-create returns the duplicate payload with no second file;
forceCreate makes a second. The concurrency `dedupeGuard` is wired through this flow.

**3E MCP tools — DONE + verified (self-managed v1).** `preview_create_sale` + `create_sale`
(`lib/mcp/repo/canonical-sale.ts`) + the bridge `lib/services/mcp-sale.ts`. Atomic approval-consume
via the opt-in `coreTxHook` on `createTransaction` (consume + idempotency key co-commit with the core
insert); the canonical `dedupeGuard` closes the race; the mandatory duplicate is surfaced at preview
(never silently created); billing disclosure (self-managed ⇒ no per-sale charge, no client email).
**Empirically proven in the acceptance env** (`npm run local:acceptance`): UNAPPROVED → no file +
approval not executed; APPROVED → exactly one file + approval EXECUTED (atomic); milestones + contacts
seeded; retry of the same consumed approval → no second file; **partial-setup** (post-core seed forced
to fail via an injected `MilestoneCompletion` trigger) → reported CREATED-BUT-SETUP-INCOMPLETE (manual
recovery), file exists, approval executed — never false success, never false no-sale; duplicate
surfaced at preview. `tsc` clean. create_sale runs the canonical flow on the app client, so it is
proven in the running-app acceptance env (not `mcp:canonical-verify`, which can't run module-`prisma`).

**v1 scope note:** self-managed agency creates (no £5-at-add, no outsource-intro email → no external
money/send on the create path). The OUTSOURCED / external-business create (£5-at-add + the
white-labelled intro email) is a bounded follow-up — it reuses the SAME createSaleFlow + the SAME
coreTxHook atomic-approval; it only adds the £5 preview disclosure + verification and the intro email
under the held-delivery seam (like 3B). Recorded, not deferred out of Phase 3.

**(Original design, now implemented as above):**
- Build a session-shaped actor from `mcp.readIdentity` (id/name/role/agencyId/progressionBusinessId/
  progressionBusinessRole/canViewAllFiles) and call `createSaleFlow(actor, input)`. The flow is proven.
- `preview_create_sale` (read-only): the mandatory duplicate scan (restricted-role `scopeTransactionWhere`
  read, normalised compare) + readiness (`checkOutsourcedHandoverReadiness`) + the **£5-at-add disclosure**
  for an external-business file; mint a bound approval binding the resolved inputs + the specific
  `duplicateId` shown (if any). Never auto-proceed on a duplicate.
- `create_sale` (execute): **atomic approval-consume + core insert** — the chosen design is to add an
  OPT-IN `coreTxHook?: (tx) => Promise<void>` to the canonical `createTransaction` (the precedent is the
  opt-in `dedupeGuard`), invoked INSIDE its create `$transaction`; `create_sale` passes a hook that runs
  `consumeApprovalOnTx` there, so the approval consume and the PropertyTransaction insert + £5 stamp
  co-commit (a crash rolls back BOTH). `createSaleFlow(session, input, { coreTxHook })` threads it
  through. Pass `dedupeGuard` (race closed) + `forceCreate` only on an explicit, duplicateId-bound
  approval; revalidate-at-execute (the dedupeGuard re-check already does this in-tx).
- **Crash/retry — verify EMPIRICALLY (founder-directed; recoverSaleSetupAction is MANUAL not auto):**
  in the acceptance env, simulate (a) throw after core-commit before the seed → assert the sale exists
  but setup is incomplete and the tool REPORTS "created, setup incomplete / needs recovery" (never
  "success", never "no sale"); (b) retry same idempotency key → no second file/charge; (c) retry
  different key → the address advisory lock catches it (duplicate); (d) interruption during the
  post-commit external sends → held, re-run idempotent. Distinguish auto vs human recovery in the
  response + docs.
- Verify in `mcp:canonical-verify` (injectable path) + the acceptance env; no external send fires.

## Batch 3C follow-up — DONE (committed `a38ca7f7`)

Chain growth + self-link/merge + standalone create are now exposed (the bounded follow-up above is
closed). Behaviour-preserving extraction, no schema change, no new DB grant.

- **`chains.ts`:** extracted `applyCreateChainV2` / `applyAddChainLink` / `applyInsertLinkAdjacent` /
  `applyAddChainBranch` / `applySelfLinkOwnSale` — each the inner body of its public fn operating on an
  INJECTED `tx` client. The public fns wrap the apply-core in the EXACT same `$transaction` +
  `getChainV2` read-back (UI + every caller byte-identical). The MCP class-C path calls the apply-core
  INSIDE `consumeApprovalOnTx` (atomic), so `getChainV2` is never needed in the atomic path — the big
  reader stays untouched (simpler + lower-risk than the handover's "make getChainV2 injectable" sketch).
- **`mcp-invite.ts`:** `executeChainGrowth(params, db)` — the actor-built `canActorManageChain` gate
  (and `scopeOwnershipWhere` own-sale check for create/self_link) re-applied IN-TX; class C co-commits
  via `consumeApprovalOnTx`, class D is approval-free; self_link always C (merge disclosed).
- **`chain-tools-canonical.ts`:** `preview_grow_chain` / `grow_chain` (create · add_node · add_branch ·
  insert · self_link). Dynamic D/C from live state (`chainHasForeignClaimedNode` → shared = C; self_link
  = C; create = D). `manage_chain_structure` description points here. Auto-registered via the same
  `registerCanonicalChainTools`.
- **Harness (`mcp:canonical-verify`):** 13 new 3C-grow checks (create/add_node/add_branch/insert class D;
  gate refusal on an unmanageable chain; self_link C unapproved/approved/replay; self_link MERGE folds
  the incoming chain + deletes its row; shared-chain add class C). **281 pass, ALL CANONICAL-INTEGRATION
  CHECKS PASSED. tsc clean.** Handler end-to-end + prod-live delivery remain phase-end native-acceptance
  (same boundary as 3B/3C).

## Batch 3E follow-up — OUTSOURCED / external-business create DONE (committed `326f33f3`)

`create_sale` is now at the full approved scope (plan decision 1). A progression-business OWNER creates
a file FOR a client agency (business scope + `clientAgencyId`) via the SAME `createSaleFlow` + the SAME
`coreTxHook` atomic-approval as the self-managed v1.

- **£5-at-add:** stamped inside `createTransaction`'s core `$transaction` (co-commits with the file +
  the approval consume); a DB billing record, NOT a Stripe call. Verified EXACTLY ONCE, and no second
  file/charge on retry or concurrent repeat (the canonical `dedupeGuard` advisory lock, per client agency).
- **Intro email under the held seam (like 3B):** `createSaleFlow` gained an opt-in
  `suppressPostCommitSends` (UI passes nothing → byte-identical). The MCP bridge always suppresses the
  flow's post-commit sends and governs the white-labelled intro itself: dispatched (canonical path)
  ONLY on production-live, HELD otherwise. Verified in the isolated env that the intro is **not even
  enqueued** under interception (the drain can never send it) and the response reports it HELD, never
  "sent". All canonical billing gates (card-on-file, dunning, client-link, fee set) inherited.
- **Acceptance (`npm run local:acceptance`):** 9 new outsourced checks — preview discloses £5 + intro
  HELD; UNAPPROVED refused (no file, no charge); APPROVED creates ONE file + £5 once (atomic); intro
  HELD + not enqueued; file owned by the client agency, tagged to the business, serviceType outsourced;
  retry no double file/charge; duplicate surfaced at preview. **ALL PASS. tsc clean.**

## Browser new-sale wizard regression — HARNESS BUILT; execution gated (committed `89283b87`)

Built the founder-required browser-level regression (direct `createSaleFlow` is integration coverage,
not a UI substitute):
- `scripts/local-acceptance-serve.ts` (`npm run local:acceptance:serve`) — boots the SAME isolated
  embedded DB + external-off env and spawns the full `next dev` app against it (fail-closed isolation
  verified before start), seeding the pipeline + the TSP ProgressionBusiness row. Stays up.
- `e2e/surface-new-sale-wizard-isolated.spec.ts` — logs in as the seeded agency-A director, completes
  the real `NewSaleFlow` manual wizard (address + Freehold + Mortgage), clicks **Create file**, and
  asserts it lands on a real file-detail page showing the address + the seeded milestone checklist.

**Execution gate (genuine environmental blocker, not an implementation gap):** Next 16 enforces ONE
`next dev` per project directory. This machine runs a concurrent dev server on `:3001` (the normal dev
workflow); a second `next dev` exits with "Another next dev server is already running", and `next build`
would overwrite the `.next` the running server depends on (disrupting active work). So the browser run
is deferred to **either** a moment when that dev server is stopped (then `npm run local:acceptance:serve`
+ `npx playwright test e2e/surface-new-sale-wizard-isolated.spec.ts`) **or** the phase-end clean
deployment environment. The harness + spec are complete and run as-is once the lock is free.

## Phase-end (all batches, before closure)

Local verification base is in place: `npm run local:acceptance` (isolated embedded DB, external-off,
verified fail-closed) now exercises the real createSaleFlow + the MCP create_sale end-to-end (self-managed
AND outsourced) with full outcome capture. STILL OUTSTANDING for phase-end:
- **Ordinary BROWSER-based new-sale wizard regression:** the harness + spec are BUILT (see the section
  above); the single remaining step is to RUN them once the `next dev` single-instance lock is free
  (stop the concurrent `:3001` dev server, or the phase-end clean environment). Not a lightweight
  afterthought anymore — a one-command run, just gated on the lock.
- **3C add-family / self-link / merge / create** — DONE + verified (section above).
- One consolidated staging deploy (separate authorisation) → native MCP acceptance + independent DB
  verification + response-accuracy spot-checks + the mandatory running-app regression (§7, §9.7) +
  validate the committed git tree has no untracked-file imports ([[reference_icon_catalogue_uncommitted_dep]]).
- Phase 2 formal closure remains separately outstanding — do not let Phase 3 obscure it.

See [`47-phase3-deployment-readiness.md`](47-phase3-deployment-readiness.md) for the consolidated
native-acceptance plan + deployment-readiness report (what is implemented+verified, what awaits native
acceptance, known limitations, genuine blockers).
