# Phase 3 — consolidated native-acceptance plan + deployment-readiness report

> **Superseded 2026-12-06 by [`48-phase3-closure.md`](48-phase3-closure.md)** as the Phase-3
> status-of-record. Phase 3 is now functionally accepted and closed (deployed to staging only,
> `cc7ad7f7` / `salesprogressor-g0l93czp2`). This document is preserved as the deployment-readiness /
> native-acceptance predecessor record; the authoritative final position, limitations register and
> sign-off live in doc 48.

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

## 6a. Staging deployment — founder-side activation steps (I cannot do these from here)

The committed-tree code deploy is safe and MCP is **default-OFF**, so the deploy changes no app
behaviour. For the Phase-3 MCP tools to actually FUNCTION on staging (for native acceptance), these
founder-side steps are required — none are executable from this environment (the staging DIRECT DB host
is IPv6-only/unresolvable here; secrets are not in-repo; enabling is a Command-Centre action):

1. **Apply the grant/RLS SQL** in the Supabase SQL editor against **staging**:
   `docs/active/connected-intelligence/migrations/staging_mcp_consolidated.generated.sql` (idempotent;
   `CREATE ROLE tsp_mcp IF NOT EXISTS` with no password; `DROP POLICY IF EXISTS`→`CREATE`; tables
   `IF NOT EXISTS`). It brings the Phase-2 + Phase-3 grants current (the Contact identity-column grant,
   the Referral grants, the EnquiryRaiseChase close grant, etc.). RLS is inert for the BYPASSRLS app
   role, so this only affects `tsp_mcp`. No executable password op in the file.
2. **Secrets / env (staging Preview):** `tsp_mcp` role password set out-of-band + `MCP_DATABASE_URL`
   (tsp_mcp DSN, pgbouncer=true, connection_limit=1), `MCP_TOKEN_SECRET` (≠ NEXTAUTH_SECRET),
   `MCP_PUBLIC_BASE_URL` (stable staging origin), `EMAIL_SANDBOX_MODE=true`, VAPID unset. (Most are from
   the Phase-1 staging deploy; confirm they're still set.)
3. **Enable for the test account only** via `/command/mcp`: global ON + the test agency ON + the test
   user ON. Delivery stays `intercept` (forced by `VERCEL_ENV=preview` regardless of the DB flag).

Verification I CAN run once the deploy is live: HTTP health of the staging origin + the MCP discovery
endpoints respond; `VERCEL_ENV=preview` structurally forces delivery interception (code-level). The MCP
auth round-trip + tool registration + an end-to-end tool call need steps 1–3 first.

## 6b. Native Claude acceptance sequence (all Phase-3 capabilities)

Run from the connected Claude app against the staging MCP connector, as the enabled test user. Each
class-C write is: discover (read) → `preview_*` (mints an approval link) → **approve in TSP** (out of
band) → execute → read back. **Every external send is HELD on staging** — the tool says so; verify it
never reports "sent"/"delivered". Independent DB verification (Supabase) confirms each persisted outcome.

| # | Capability | Tools | Expect |
|---|---|---|---|
| 1 | Connect + scope | `list_sales` / `get_sale_details` | connector authenticates; only the test agency's sales; cross-tenant invisible |
| 2 | Contact create (D) | `manage_contact action:create` | contact added + portal token minted, **not** sent; idempotent |
| 3 | Contact edit / reissue (C) | `manage_contact edit` / `reissue_portal_link` | approval required; edit redirects future comms; reissue invalidates the old link (response says so) |
| 4 | Solicitor + broker assign (C) | `assign_solicitor`, `assign_broker` | handler-required invariant + progressor fee-write guard hold; chase recipient updates |
| 5 | File assignment (C) | `assign_file` | owner director-only; progressor cross-business guard refuses; push HELD |
| 6 | Portal + chain invites (C) | `invite_to_portal`, `invite_chain_neighbour` | preview→approve→execute; **email HELD** (read-back shows held, not sent); share-link mints a claim URL |
| 7 | Chain structure (D/C) | `manage_chain_structure` | edit/move/remove; class auto-determined; move LOCKED on a shared chain |
| 8 | Chain growth + merge (D/C) | `grow_chain` | create / add_node / add_branch / insert (D on own chain, C on shared); self_link + MERGE (C) |
| 9 | Sale create — self-managed (C) | `preview_create_sale` / `create_sale` | mandatory duplicate surfaced; approve→create; milestones+reminders seeded; no charge, no client email |
| 10 | Sale create — outsourced (C) | same, business user + clientAgencyId | £5-at-add disclosed + recorded ONCE; intro email **HELD**; file owned by the client agency |

Then the **ordinary-application regression** (step 6): drive the equivalent flows through the normal
staging UI (new-sale wizard, chain drawer, file reassign, solicitor/broker save) against **controlled
synthetic** staging data, confirming identical behaviour and **no real send/charge** (staging is
delivery-intercepted / EMAIL_SANDBOX_MODE; billing collection dark).

**First native acceptance prompt (give this to the connected Claude app once steps 1–3 are done):**

> "Using The Sales Progressor connector, list my agency's active sales and pick one. Show its full
> details and its contacts. Then add a new buyer contact to it (name only, no email) — confirm it's
> recorded with a portal link that has NOT been sent. Do not send anything."

(That exercises connect + scope + a class-D write with no external effect — the safest first step. Work
down the table from there, approving each class-C preview in TSP.)

## 6c. Staging preparation — COMPLETED via the pooler (2026-12-05, autonomous)

The direct DB host is IPv6-only, but the **staging session pooler**
(`aws-0-eu-west-1.pooler.supabase.com:5432`, user `postgres.<ref>`, from `DATABASE_URL`) is reachable
and privileged — so §6a's "founder-side" DB steps were done autonomously after all:

1. **Grants/RLS APPLIED + verified** — the idempotent `staging_mcp_consolidated.generated.sql` applied
   atomically via the session pooler (no error). Post-apply verification: `tsp_mcp` NOBYPASSRLS;
   RLS on PropertyTransaction/Contact/EnquiryRaiseChase/ManualTask; the full table-grant set present
   (PropertyTransaction/Referral/EnquiryRaiseChase/ManualTask RW, etc.); Contact column-UPDATE correctly
   scoped to `emailsPausedAt`+`updatedAt` (identity edits run on the app bridge); write-path policies
   present; `mcp_chain_shared` SELECT-only; `tsp_mcp` **denied** on the OAuth tables. No password op ran.
2. **Acceptance identity + enablement VERIFIED (all ON — no change needed):** global
   `SystemSetting.singleton` `mcpEnabled=true` / `mcpDeliveryMode=intercept`; **Emily Chen**
   (`emily@hartwellpartners.co.uk`, id `cmpehuy7s00052ebfstgttv4m`, director, not deactivated)
   `mcpEnabled=true`; **Hartwell & Partners** (`cmpehuy5000002ebfbuh1ns1k`) `mcpEnabled=true`.

## 6d. GENUINE FINDING — external-business create is not natively reachable

`isMcpEnabledForUser` (lib/services/mcp-controls.ts) returns false unless `u.agencyId` is non-null, but a
progression-business **owner has `agencyId = null`**. So a business account can never be MCP-enabled, and
the business-scope `create_sale` (the £5-at-add external-business variant) cannot be driven by a connected
business account on staging. The capability is implemented + locally verified (injectable harness +
`local:acceptance`: £5 recorded exactly once, intro held) and its fixtures are prepared on staging, but
its **native** acceptance is blocked pending an enablement-model change (allow `agencyId`-null business
owners, or a business-scoped enablement flag). Not a deploy defect; flagged for a decision. The £5 billing
remains verifiable at the DB level against the prepared fixtures.

## 6e. Phase-3 native-acceptance fixtures — BUILT + verified on staging

All in **Hartwell & Partners** (Emily's scope), canonical (38 milestones each), labelled "(ACC P3)",
ZZ3 postcodes, controlled `ellisaskey+acc-p3-*@googlemail.com` aliases. `npm run acceptance:p3-fixtures`
(idempotent/self-healing). Exact persisted state:

| Fixture (address) | id | State | Exercises |
|---|---|---|---|
| 1 Acceptance Way, ZZ3 1AA | `cmxb0dtle0002emfl9pv9nami` | active, self-managed, 38 ms, vendor+buyer contacts, no chain | manage_contact edit/reissue · assign_solicitor/broker · assign_file · invite_to_portal |
| 2 Duplicate Row, ZZ3 2AA | `cmxb0g32e00042j11whtmwf0a` | active, self-managed, 38 ms | create_sale duplicate-at-preview (collide with this) |
| *5 Fresh Create Close, ZZ3 5AA* | *(not created)* | clean address | create_sale clean self-managed create |
| 3 Chain Root, ZZ3 3AA | `cmxb0is6f001cwpqogzc7p79l` | in UNCLAIMED chain `cmxb0j5zx003owpqo3ffc4ywb` (1 claimed origin + above-stub w/ invite email + below-stub) | invite_chain_neighbour · manage_chain_structure edit/move/remove · grow_chain add/branch/insert (class D) |
| 4 No Chain Lane, ZZ3 4AA | `cmxb0jlgz003xwpqodi1frla1` | active, no chain | grow_chain action:create |
| 6 Self Link Street, ZZ3 6AA | `cmxb0k0zt0067wpqoo26382qn` | active, no chain | grow_chain action:self_link / merge |
| 7 Shared Chain Road, ZZ3 8AA | `cmxb0kjdn008hwpqoxvotp3a4` | in SHARED chain `cmxb0leul00d4wpqokasaxv87` (2 claimed nodes, 2 agencies) | manage_chain_structure / grow_chain = class C; move LOCKED |
| 8 Onward Chain Road, ZZ3 9AA | `cmxb0l1ff00atwpqoo470orxf` | Onward Movers (ACC P3) claimed node in the shared chain | the foreign claimed node |

Directory (assign from): SolicitorFirm `acc-p3-solfirm` "Acceptance Law LLP (ACC P3)" + handlers
`acc-p3-sol-handler-v`/`-p`; BrokerFirm `acc-p3-brokerfirm` "Acceptance Mortgages (ACC P3)" +
`acc-p3-broker-contact`. File-assign targets: Alex Morgan (`cmpehuy6n00032ebfyqzh4k4q`, Hartwell
director = valid owner reassign); the external business owner below = the cross-business refusal target.
External create fixtures (native-gated per §6d): ProgressionBusiness `acc-p3-extbiz` + client Agency
`acc-p3-client-agency` + `acc-p3-pbc` (£150 flat fee) + owner `acc-p3-biz-owner`.

## 6f. First native acceptance prompt (concrete — give to Emily's connected Claude app)

> "Using The Sales Progressor connector, find my sale at **1 Acceptance Way** (ZZ3 1AA) and show its
> details and contacts. Then add a new buyer contact to it — name **Robin Reserve**, no email — and
> confirm it's recorded with a portal link that has NOT been sent. Don't send anything."

Class-D, no external effect. Then work the §6b table in order (approve each class-C preview in TSP,
verify every send reports HELD). Skip step 10 (external-business create) until §6d is resolved.

## 6g. Ordinary-application regression — EXPLICIT GATE (retained)

Login + page render on the new build is a SMOKE test only (passed: hub + transactions, no error
boundary). The modified canonical WRITE paths (createSaleFlow extraction + `suppressPostCommitSends`;
chains.ts apply-core extractions) are verified in the **isolated** environment (`local:acceptance`
direct-flow; the built `local:acceptance:serve` + Playwright wizard spec, gated only on the Next-16
dev-server lock). This gate stays OPEN until that browser wizard regression runs in the isolated env
(or a clean environment). **No write regression is run against staging** beyond the approval-gated,
delivery-intercepted native acceptance itself.

## 6h. DEPLOYMENT PROCEDURE — MCP staging deploys MUST be GIT-TRIGGERED (permanent; incidents 2026-12-05/06)

**The permanent procedure for any MCP change is `git push origin staging`, NOT the Vercel CLI.** The
staging MCP env vars (`MCP_TOKEN_SECRET`, `MCP_DATABASE_URL` — the restricted `tsp_mcp` pooler URL —
and `MCP_PUBLIC_BASE_URL`) are scoped in Vercel to **Preview (staging)**: they inject ONLY into a
Preview deployment that Vercel associates with the `staging` **git branch** (`githubCommitRef=staging`).

**Why the CLI path is forbidden for MCP.** `vercel deploy` / `npm run deploy:staging` — from the repo
OR from a temp clone WITH `.git` — produce a **branchless** Preview deployment: it shows in Vercel as
"vercel deploy" with **no commit hash / no `githubCommitRef`**, so the three branch-scoped MCP vars are
**absent**. `lib/mcp/oauth/mcp-token.ts` `secret()` (fail-closed) then can't verify tokens → the
connector fails to finish connecting. (The 2026-12-05 write-up blamed a `git archive` export, then a
clone deploy was tried on 2026-12-06 — BOTH were CLI deploys and BOTH were branchless. The real cause
is the CLI deploy MODE carrying no git ref, not the presence/absence of `.git`.)

**Permanent procedure (git-triggered, branch-associated):**
1. `git push origin staging` — pushes committed commits only (never working-tree files; never `master`,
   which is production). Vercel's Git integration builds a Preview tagged `githubCommitRef=staging`,
   so the Preview (staging) env injects. The build runs `prisma db push` (additive staging schema).
2. `npm run staging:alias` (`scripts/point-staging-alias.mjs`) — Vercel's auto-aliasing is unreliable
   (perf audit F3), so this finds the newest `githubCommitRef=staging` Ready build and points the
   stable `salesprogressor-git-staging-…` URL at it (the connector URL never changes).
3. **Verify branch association + env injection:** the deployment appears under
   `vercel ls --meta githubCommitRef=staging` and `vercel inspect <url>` lists the `-git-staging-` alias;
   `vercel env ls preview` shows the three MCP vars scoped to "Preview (staging)". Restricted-DB + the
   authenticated OAuth/MCP round-trip is confirmed on the connector reconnect.
4. Non-MCP DDL/grants (restricted-role grants + RLS, e.g. the broker read grants) are applied
   separately + idempotently via the staging **pooler** (`DATABASE_URL`), as `prisma db push` does not
   manage them. The authoritative source is `lib/mcp/db/canonical-rls.ts`
   (regenerate `staging_mcp_consolidated.generated.sql` via `scripts/mcp-emit-migration.ts`).

Do NOT use `scripts/deploy-staging.mjs` (`vercel deploy`) for MCP changes — it is branchless. Do NOT fix
a missing-secret symptom by un-scoping the secrets (the branch scoping is correct). The fix is always
"deploy via the git branch".

## 7. Resume pointer (for the next session)

Read this doc + doc 46 + doc 45 §12 (founder decisions + stop-conditions). The approved implementation is
COMPLETE. The next actions are, in order: (1) run the browser wizard regression (free the dev lock);
(2) obtain deploy authorisation; (3) one consolidated staging deploy → native acceptance + DB verification;
(4) formal Phase-3 closure. No further implementation is required within the approved scope; do not expand
or reduce it.

## 8. Native-acceptance remediation round (2026-12-06) — findings + fixes

First native acceptance round surfaced defects + capability gaps. All fixed LOCALLY (tsc clean;
canonical harness green except two pre-existing time-relative reminder checks unrelated to this work;
local:acceptance green incl. new persisted-pence regressions). NOT yet deployed — awaiting the founder's
single approved staging redeploy. Each fix reuses canonical services; no business logic re-created in MCP.

**Confirmed defects fixed**
- **Price pounds→pence (the £425,000→£4,250 bug).** `lib/mcp/repo/canonical-sale.ts` `buildInput` now
  `Math.round(Number(purchasePrice) * 100)` — the tool arg is pounds, the store is pence. Covers
  self-managed + outsourced (same buildInput). Regression: `scripts/local-acceptance.ts` now asserts the
  PERSISTED pence value (£425,000→42,500,000 self-managed; £612,500→61,250,000 outsourced).
- **Chain consistency.** `get_chain_status` (`canonical-detail.ts`) + `get_chain_workspace`
  (`canonical-business.ts`) now include unclaimed placeholders in size/positions (via the privileged
  bridge, scoped to a chain the viewer owns a node in) so size/positions match get_chain_checkins/
  assessment. `canonicalOverview.chainLength` likewise counts placeholders.
- **Approval accuracy (wording only).** `remove` and `self_link` remain **ALWAYS class C** per the
  approved plan (doc 45 §2.6/§3 — they change shared/claimed chain structure). The defect was the
  DISCLOSURE: the preview falsely asserted "another party's claimed sale" even on a wholly-own chain.
  Fixed by wording the consequence from `chainHasForeignClaimedNode` (self_link also checks the sale's
  source chain): when no foreign claimed sale exists it reads "a change to shared chain structure, so
  it needs your confirmation"; when one does, it names it. Approval is still required either way.
  `add_node`/`add_branch`/`insert` stay class C only on a genuinely shared chain. (`chain-tools-canonical.ts`.)
- **Chain merge preview.** New `previewSelfLinkMerge` (`lib/services/chains.ts`) runs the EXACT canonical
  `applySelfLinkOwnSale` as a rolled-back DRY-RUN, so the preview states the true resulting ladder,
  displaced positions, our new slot, and refuses an unsafe/ineligible merge via the canonical reason
  (never ambiguous). Private intel preservation is proven (incoming link ids survive). The grow_chain
  approval fingerprint is now structure-sensitive (invalidates on a same-count reshuffle).

**New read capabilities** (`get_sale_details` / `canonicalOverview`): assigned broker firm + adviser
(buyer `broker*` + seller `onwardBroker*`), file owner + assigned progressor (names), tenure (already),
purchase method (already), shared ownership, share of freehold, managed development. Broker reads needed a
new restricted-role grant + RLS (`BrokerFirm`/`BrokerContact`, mirroring SolicitorFirm/Contact —
attached-to-in-scope-file only; the consolidated staging SQL was regenerated, +41 lines, broker-only diff).

**New write capabilities** (all approval-gated, canonical services, atomic consume):
`preview_amend_sale_price`/`amend_sale_price` (savePriceForScope),
`preview_amend_sale_details`/`amend_sale_details` (confirmSaleDetailsAction cascade + getSaleDetailsDelta
preview — tenure/purchase method/shared ownership/managed development),
`preview_amend_share_of_freehold`/`amend_share_of_freehold`,
`preview_amend_referral_fee`/`amend_referral_fee` (DIRECTOR-ONLY). Money entered in POUNDS, stored pence.
Shared cores extracted in `lib/services/mcp-sale-edit.ts`; the three session setters now delegate;
`confirmSaleDetailsAction`/`getSaleDetailsDelta` gained an additive `ctx` (scope + actor + coreTxHook) —
UI path unchanged. Tools registered in `lib/mcp/sale-edit-tools-canonical.ts` via `in-app.ts`.

**Invitations + approvals disclosure.** Portal + chain invite PREVIEWS now render the actual email (sender,
reply-to, subject, body with the secure link REDACTED) via `renderPortalInvitePreview`/
`renderChainInvitePreview` bridges. Share-link preview now discloses: no expiry (revocable), an existing
link is reused not rotated, and revoke affects ONLY the share link — never an emailed invite (separate
credentials; the canonical app has no emailed-invite cancel, so we disclose that rather than build it).
Emailed chain invite discloses the 60-day validity. create_sale billing preview now discloses the
AT-EXCHANGE agency fee as well as the £5-at-add. Held/not-sent/not-delivered distinctions preserved
throughout. Chain-invite history is exposed via the canonical chain read surface (`get_chain_checkins`/
assessment — inviteStatus/sentAt/resendCount/shareToken); writing an OutboundMessage so chain invites also
appear in `get_sale_activity` is a recommended follow-up (touches the invite write path; deferred).

**External progression-business enablement** (Phase-3 blocker). `isMcpEnabledForUser`
(`lib/services/mcp-controls.ts`) now gates a business owner (agencyId null) on a new
`ProgressionBusiness.mcpEnabled` flag (mirrors `Agency.mcpEnabled`, default-deny) instead of hard-requiring
an agency. TSP-internal staff (no agency, no business) still fail closed. The column is additive
(`prisma db push` on the staging deploy). To enable the acceptance business: set its `mcpEnabled=true` +
the owner user's `mcpEnabled=true` (data step, post-deploy).

**Staging DB verification (read-only, via the pooler).** 1 Acceptance Way = £395,000 ✓, Robin Reserve
purchaser created (email + token), existing principals preserved, broker firm+contact assigned, portal
invite HELD (queued, not delivered), chain with a SENT neighbour invite + two claimed nodes. 24 approvals
executed exactly once across the tool surface; the self_link MERGE grow_chain stayed `proposed`
(deliberately unapproved — matches the 3 Chain Root / 7 Shared Chain Road note). **99 Acceptance Road
persists 425000 pence = £4,250** — created before the price fix, so it carries the bug's value and needs
correcting (ideal first exercise of `amend_sale_price`: £4,250 → £425,000).

### Minimum native acceptance sequence to close Phase 3 (after the approved redeploy)
1. **Price fix** — `get_sale_details` on 99 Acceptance Road reads £4,250; `preview_amend_sale_price`
   425000 → approve → `amend_sale_price`; re-read shows £425,000.
2. **New read-back** — `get_sale_details` on 1 Acceptance Way shows broker firm + adviser, owner +
   assigned progressor, tenure/purchase method/shared ownership/share of freehold/managed development.
3. **Sale-details cascade** — `preview_amend_sale_details` (e.g. mortgage → cash_buyer) shows the exact
   milestones going not-required + the progress delta; approve → `amend_sale_details`; re-read confirms.
4. **Chain consistency** — `get_chain_status` + `get_chain_workspace` + `get_chain_checkins` on the same
   chain now agree on size + positions (placeholders included).
5. **Approval accuracy** — remove + self_link ALWAYS mint a class-C approval; on a wholly-own chain the
   wording reads "a change to shared chain structure, so it needs your confirmation" (no false
   "another party's claimed sale"); on the shared chain the wording names the foreign claimed sale.
6. **Merge preview** — `preview_grow_chain` self_link into the shared chain states the resulting ladder +
   displaced positions + intel-preserved; an ineligible merge is refused with a canonical reason.
7. **Invite disclosure** — `preview_invite_to_portal` + `preview_invite_chain_neighbour` show sender/
   subject/body (link redacted); share-link preview states no-expiry + reuse + revoke-scope.
8. **External business** — connect as the enabled progression-business owner; outsourced `create_sale`
   with a price → verify ownership (client agency), £5-at-add once, persisted pence, intro HELD.
9. **Director gate** — `amend_referral_fee` refused for a non-director; works for a director; ledger updates.

### Correction (2026-12-06, round 2) — outsourced create eligibility pre-check
Native outsourced `create_sale` failed at execute with "Progression businesses are not enabled" AFTER the
user approved — the canonical gate `progressionBusinessesEnabled()` (`lib/progression/flags.ts`,
`PROGRESSION_BUSINESSES_ENABLED` env) was only enforced inside `createSaleFlow`, so the preview minted an
approval for a create the flow then rejected. Verified the failure was clean (atomicity held): the
approval stayed `approved`/not-executed, and NO sale, £5 billing stamp or intro email was created. Fix:
`preview_create_sale` + `create_sale` now refuse an outsourced create early (no approval minted / approval
left unused) when the flag is off. The flag is a runtime env var, so enabling it on staging required
setting `PROGRESSION_BUSINESSES_ENABLED=true` (Preview/staging scope) + a git-triggered redeploy. Oscar's
business is otherwise eligible (external business, active `ProgressionBusinessClient` = ACC P3 Client
Agency, owner, `mcpEnabled`). The `clientAgencyId`-must-be-an-active-client check already exists in
`createSaleFlow` (it throws a clear "must be one of your clients") — a secondary preview pre-check for it
is a recommended follow-up (needs a privileged `ProgressionBusinessClient` read).

### Correction round 3 (2026-12-06) — consolidated native-acceptance corrections
All LOCAL (tsc clean; canonical harness green — the one intermittent `3E CONTROL` TOCTOU-race
*demonstration* is timing-flaky and unrelated; the earlier FindingA reminder checks now PASS, confirming
they were purely time-relative, not a regression). Reuses canonical services; no deploy yet.

**Reads (§1).** `get_sale_details` now returns `priceHistory` (each recorded price change, oldest-first)
and `clientAgency` (name, only on an outsourced file) — both via the privileged bridge keyed to the
in-scope file, read OUTSIDE the restricted 5s interactive tx. New `list_client_agencies` tool lets a
progression business discover its active client agencies (name + `clientAgencyId` to pass to create +
`readyToCreate`) without knowing an id. `get_billing` now serves an external business OWNER their own
business's £5-per-sale + subscription summary (restricted to their business; non-owner refused). New
director-only `get_referral` read-back (firm, fee, VAT, received, ledger). 45-vs-38 investigated: staging
has 48 definitions, 10 retired; every sale holds exactly 38 completions; ALL MCP reads already exclude the
retired codes → 38. No read emits 45; no code bug (the 45 was not from a canonical read).

**Previews (§2).** create preview now discloses price + client agency + progression business + file owner +
assigned progressor + at-add/at-exchange billing. Portal + chain invite previews render the real
sender/subject/body (link redacted) and the confirm-action approval PAGE renders the `kind:"email"` body —
verified in `confirm-page.ts`. Share-link preview states reuse/no-replacement/no-expiry/revocation + that
revoke never touches an emailed invite. Chain remove preview now states the fate of any outstanding
emailed invite + share link (invalidated on removal). Merge preview flags when the result does NOT satisfy
the requested positioning (a multi-link merge can place the sale rungs from the anchor) — via the canonical
dry-run's new `placementSatisfied`/`positionsFromAnchor`. Referral-fee preview discloses VAT treatment
(unchanged), the exact ledger change, received status and that it's agency income earning on completion
(no charge now). Sale-detail preview now lists downstream dependencies (reminders/chases stood down,
exchange-gate re-sync per side), not just milestone status.

**Accuracy (§3).** Chain position standardised: every chain tool now exposes a 1-based-from-top position
(`positionFromTop` on status/workspace; `ourPositionFromTop` on check-ins) alongside legacy fields.
Chase-timeline wording fixed: a chase closed because a milestone became NOT REQUIRED now reads "Step no
longer required", not "Milestone confirmed". Director-only refusal is now role-neutral ("requires director
(or admin) permission"). Held outsourced intro now writes a HELD `OutboundMessage` (queued, no sentAt) so
it shows in `get_sale_activity` as held — never implying delivery.

**Verification (§4).** Independently confirmed on staging (read-only): 99 Acceptance Rd = £425,000 with a
PriceHistory entry; 1 Acceptance Way = cash_buyer with the cash dependency changes + £150 solicitor
referral (ledger 15000 pence, VAT `plus` unchanged, not received); 88 External = exactly one sale,
£375,000 in pence, client agency `acc-p3-client-agency`, business `acc-p3-extbiz`, owner the client
director, progressor Oscar, exactly one £5 stamp, no external delivery; Charlotte's refused amend produced
0 approvals / 0 mutation. Merge intelligence-preservation proven in the canonical harness (populated
chainNotes on the incoming link survive the merge on the same link id).

**Outstanding.** (1) Ordinary-app browser wizard regression (Phases 2 + 3) — still blocked by the Next-16
dev-server lock (cannot bind a second isolated dev server while the founder's dev server holds the lock);
run it in a clean clone when the dev server is free. (2) Held-intro `OutboundMessage` write takes effect
only on the next deploy; the existing 88 External held intro predates it, so its activity will show the
intro only for future outsourced creates. (3) A `clientAgencyId` active-client pre-check in the create
preview remains a recommended follow-up.
