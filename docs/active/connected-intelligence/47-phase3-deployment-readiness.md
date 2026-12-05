# Phase 3 — consolidated native-acceptance plan + deployment-readiness report

> Status 2026-12-05. All approved Phase-3 **implementation is complete and locally verified**; the
> remaining items are **native (connected-app) acceptance** and **one staging deploy**, both of which
> need separate authorisation (the standing cadence — local implementation + file-scoped commits now;
> one consolidated staging deploy at phase end). This doc is the durable resume point: another session
> can pick up from here without conversation history. Pairs with the running record
> [`46-phase3-implementation-report.md`](46-phase3-implementation-report.md) and the approved plan
> [`45-phase3-plan.md`](45-phase3-plan.md).

## Local commits this phase (branch `staging`, NOT pushed)

| Commit | What |
|---|---|
| `3e8abb84` | close the duplicate-creation race (advisory lock, no schema change) |
| `cb7e260d` | local acceptance environment (isolated embedded DB, external-off) |
| `d2574fd0` | extract `createSaleFlow` (behaviour-preserving) + verify in the isolated env |
| `cc7cd462` | 3E `create_sale` + `preview_create_sale` (self-managed; atomic approval; partial-setup honest) |
| `a38ca7f7` | **3C follow-up** — chain growth + self-link/merge + create (`grow_chain`) |
| `326f33f3` | **3E follow-up** — outsourced / external-business create (£5-at-add + intro held) |
| `d2a62e73` | Law 21 — drop em-dashes from the new acceptance check labels |
| `89283b87` | browser new-sale wizard regression harness (isolated serve + Playwright spec) |

(Plus the earlier 3A/3B/3C-management + docs commits recorded in doc 46.)

Earlier batches (3A contacts/solicitor/broker, 3B invitations, 3C structure-management edit/move/remove,
3D file assignment, 3E self-managed create) were completed and committed before this session — see doc 46.

---

## 1. Implemented AND verified locally

Verified = `tsc --noEmit` clean + the embedded-postgres harness (`npm run mcp:canonical-verify`, **281
checks, ALL PASSED**) and/or the isolated running-app env (`npm run local:acceptance`, all checks pass).

| Capability | Tool(s) | Class | Local proof |
|---|---|---|---|
| Contact create / edit / portal reissue | `manage_contact` | D / C / C | canonical-verify 3A |
| Solicitor + broker assign | `assign_solicitor`, `assign_broker` | C | canonical-verify 3A (handler-required + fee-guard) |
| Portal + chain invitations, share-link | `invite_to_portal`, `invite_chain_neighbour` | C | canonical-verify 3B (held-delivery honesty) |
| Chain structure edit/move/remove | `manage_chain_structure` | D/C | canonical-verify 3C |
| **Chain growth: add_node / add_branch / insert** | `grow_chain` | D (unshared) / C (shared) | canonical-verify 3C-grow |
| **Chain self-link + MERGE** | `grow_chain self_link` | C (always) | canonical-verify 3C-grow (merge folds + deletes incoming chain) |
| **Standalone chain create** | `grow_chain create` | D | canonical-verify 3C-grow |
| File owner / progressor assign | `assign_file` | C | canonical-verify 3D (cross-business + director-only guards) |
| **Sale create — self-managed** | `preview_create_sale` / `create_sale` | C | local:acceptance (atomic approval, dedupe, forceCreate, retry, partial-setup honest) |
| **Sale create — outsourced / external-business** | `preview_create_sale` / `create_sale` (business scope + `clientAgencyId`) | C | local:acceptance (£5-at-add EXACTLY once, no double on retry, intro HELD + not enqueued, duplicate surfaced) |

**Safeguards proven for the new work:**
- Canonical service reuse only (apply-core extractions + `createSaleFlow` + `coreTxHook`); no parallel logic.
- Dynamic server-side D/C classification from live chain state (`chainHasForeignClaimedNode`); human
  approval never overrides a canonical permission restriction (`canActorManageChain`/`requireActorStubManage`
  re-applied IN-TX, built from the actor, never from tool args).
- Approval binding + execution-time revalidation (payloadHash + stateVersion incl. a chain fingerprint);
  single-use; replay no-op; connection-bound grant.
- Atomicity: class-C writes co-commit with the approval consume in ONE transaction; the £5-at-add stamp
  co-commits with the file; a crash rolls both back.
- £5 recorded **once** under retry / concurrent-repeat / partial-setup (DB record, no Stripe).
- External comms honour interception (intro email HELD + not enqueued on non-prod; dispatched only on
  prod-live), never misrepresenting delivery; partial-setup reported as needing MANUAL recovery.
- Private chain intelligence untouched by structure/growth writes; no new DB grant (chain tables stay
  ungranted to the restricted role; writes run on the chain app-client bridge).

## 2. Awaiting NATIVE (connected-app) acceptance — needs the staging deploy + authorisation

These are the same class boundary doc 46 recorded for 3A–3E: the tool HANDLERS call the module `prisma`
singleton, which the node harness can't run end-to-end — so the handler-level end-to-end and production
delivery are confirmed natively, not in the harness. All underlying logic is proven via the injectable
executors + the isolated running-app env.

1. **Full tool-handler end-to-end for every Phase-3 tool** through the registered MCP server (OAuth
   identity → scope → tool → bridge on the module client), on staging under interception.
2. **Production-live external delivery** — the actual SendGrid send + the canonical "sent" record for
   portal/chain invites and the outsourced intro email (staging always intercepts; the live path is
   proven by code reuse — identical canonical transports).
3. **Native D1–D4 pass per family** (doc 45 §9): native end-to-end both paths, independent DB
   verification of the persisted outcome + response accuracy, pagination/read-back alongside writes.

## 3. Mandatory running-application regression (doc 45 §9.7)

- **Direct `createSaleFlow` regression — DONE** in the isolated env (`npm run local:acceptance`): a real
  create produces the full correct canonical outcomes; dedupe/forceCreate/retry/partial-setup/outsourced
  all behave correctly. This is strong integration coverage of the extraction.
- **Browser new-sale WIZARD regression — HARNESS BUILT, run gated.** `npm run local:acceptance:serve`
  (full `next dev` against the isolated DB, external-off) + `e2e/surface-new-sale-wizard-isolated.spec.ts`
  (login → manual wizard → Create file → assert file-detail + address + milestone checklist). **The only
  gate is the Next-16 single-dev-server lock:** a concurrent dev server runs on `:3001` (the normal dev
  workflow), and a second `next dev` in the same repo dir is refused while `next build` would corrupt the
  running server's `.next`. Run it when that dev server is momentarily stopped, or in the phase-end clean
  environment. One command each; no further build work needed.
- **The live chain drawer + new-sale wizard default (non-MCP) paths are unchanged** by the extractions
  (apply-core wrappers + `suppressPostCommitSends`/`coreTxHook` are opt-in; UI passes nothing). The
  browser regression confirms this observably.

## 4. Known limitations (by design / bounded, recorded so nothing is lost)

- **`grow_chain` self_link** is exposed for the "link beside an anchor node" (between) placement, which
  also drives the merge; the spine/column/branch self-link *placements* are reachable via add_node/insert
  + are a bounded nicety, not a lost capability.
- **`addAboveLink`** (column-top of a specific branch ladder) is not separately exposed — reachable via
  `insert` with placement above the ladder's top node. Deliberate, to keep the tool surface bounded.
- **`create_sale` MOS** is structured-fields-only (plan decision 3): no stored-MOS-PDF, no VM2/PM2
  auto-confirm; the tool never represents a memorandum as stored.
- **Document upload / agent delete / share** — deferred (plan decision 4), unchanged.
- **New solicitor/broker FIRM directory creation** — deferred; v1 assigns existing only (decision 6).
- **`clientAgencyId` discovery** for the outsourced create is caller-supplied in v1 (found via existing
  reads); a dedicated discoverable client-agency read is a recorded follow-up, not a blocker.
- **Partial-setup recovery is MANUAL** (`recoverSaleSetupAction`), never claimed as automatic.

## 5. Genuine unresolved blockers

- **None for implementation.** Finding 1 (duplicate-concurrency TOCTOU) was closed properly with the
  advisory lock, no schema change (committed `3e8abb84`, empirically proven).
- **One environmental gate (not an implementation gap):** the browser wizard regression can't run while
  a concurrent `next dev` holds the project's single-dev-server lock (§3). Resolution is one of: stop the
  `:3001` dev server briefly, or run at the phase-end clean deploy. No safe autonomous workaround (killing
  the user's dev server or running `next build` would disrupt active work).

## 6. Deployment readiness

- **Local cadence satisfied:** all Phase-3 implementation is on `staging` as file-scoped commits; `tsc`
  clean; the embedded-postgres harness + the isolated running-app acceptance both pass; other sessions'
  uncommitted work was preserved (never staged into these commits).
- **NOT yet done (require separate authorisation — do not do without it):** any push, the one consolidated
  staging deploy, remote migrations (there are none — no schema change this phase), production mutations.
- **Pre-deploy checklist (carry into the deploy):** validate the COMMITTED tree has no untracked-file
  imports ([[reference_icon_catalogue_uncommitted_dep]]); run the browser wizard regression once the dev
  lock is free; then on staging run native D1–D4 + independent DB verification + the running-app
  regression; confirm no real Stripe charge fired for the outsourced create (billing dark).
- **Phase 2 formal closure remains separately outstanding** — do not let Phase 3 obscure it.

## 7. Resume pointer (for the next session)

Read this doc + doc 46 + doc 45 §12 (founder decisions + stop-conditions). The approved implementation is
COMPLETE. The next actions are, in order: (1) run the browser wizard regression (free the dev lock);
(2) obtain deploy authorisation; (3) one consolidated staging deploy → native acceptance + DB verification;
(4) formal Phase-3 closure. No further implementation is required within the approved scope; do not expand
or reduce it.
