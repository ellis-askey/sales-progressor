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

## Batch 3C — chain structure — _in progress / pending_

## Batch 3D — file assignment — _pending_

## Batch 3E — sale creation — _pending_
