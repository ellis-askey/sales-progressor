# Phase 3 — closure & acceptance record

**Functionally accepted and closed (2026-12-06). Deployed to staging only (branch `staging`, HEAD `cc7ad7f7`, deployment `salesprogressor-g0l93czp2`). No production change and no new production-release authorisation. This record is authoritative for what Phase 3 (doc-29 Part 8: *Transaction & relationship management*) shipped, how it was verified, and what remains open.**

> Numbering note: this closure uses the **doc-29 Part 8** phase numbering (the series 34/39/45/46/47 all do), **not** the frozen `01-roadmap.md` master numbering. Phase 3 here = Transaction & relationship management.

Functional acceptance is the founder's decision to accept Phase 3's delivered capability subject to the documented limitations below. It is **not** a claim of exhaustive verification, **not** a green browser suite, and **not** production-release authorisation (see §5).

---

## 1. Scope reconciliation (every planned capability accounted for)

Reconciled against `45-phase3-plan.md` (Batches 3A–3E + acceptance bar), `46-phase3-implementation-report.md`, and `47-phase3-deployment-readiness.md` (correction rounds 1–3 + native verification). Nothing in the original plan is dropped for not appearing in a final acceptance session.

Verification classes:
- **(a)** native EXECUTED + read-back verified · **(b)** native EXECUTED + independent DB-verified · **(c)** PREVIEW-only accepted (bound approval minted, not executed) · **(d)** integration / canonical-harness / isolated-running-app verified (not native) · **(e)** implemented but not yet verified at the stated level.

### Batch 3A — Contacts & professional assignment
| Capability (tool) | Class tier | Status |
|---|---|---|
| `manage_contact` create/edit/reissue_portal_link | D/C/C | **(b)** — Robin Reserve purchaser created on 1 Acceptance Way; email+token persisted, existing principals preserved. Canonical reuse (`createContact`/`updateContactAction`/`reissuePortalTokenAction`). |
| `assign_solicitor` | C | **(b)/(d)** — handler-required invariant + referral native-verified (£150 referral ledger on 1 Acceptance Way); guard coverage in canonical harness. |
| `assign_broker` | C | **(b)** — broker firm + contact assigned on 1 Acceptance Way, DB-verified; progressor fee-write guard in harness. |

### Batch 3B — Invitations (all Class C, external comms)
| Capability | Status |
|---|---|
| `invite_to_portal` (invite/resend) | **(b)** — portal invite recorded HELD (queued, no `sentAt`), DB-verified; read-back honesty (held ≠ accepted ≠ delivered). |
| `invite_chain_neighbour` email_invite/resend | **(b)** — chain carrying a SENT neighbour invite + two claimed nodes, DB-verified. |
| `invite_chain_neighbour` share_link / revoke_share | **(d)** — canonical-harness verified; the share_link mint/revoke variant was **not individually executed in the native run** (native covered the email invite). |

### Batch 3C — Chain structure & growth
| Capability | Class | Status |
|---|---|---|
| `manage_chain_structure` edit_stub / move / remove | D/C | **(b)** writes among the 24 native approvals; move LOCKED-once-claimed proven **(d)** in harness. `remove` + `self_link` are always Class C (restored 9b4ac4c5). |
| `grow_chain` create / add_node / add_branch / insert | D/C | **(b)/(d)** — add_node/insert among native approvals; standalone `create` harness-only **(d)**. |
| `grow_chain self_link` + MERGE | C | **(c)/(d)** — the self_link MERGE was deliberately left `proposed`/UNAPPROVED in the native run; merge intel-preservation proven **(d)** in harness only. Native execution outstanding. |

### Batch 3D — File assignment
| Capability | Status |
|---|---|
| `assign_file` owner / progressor / unassign | **(b)/(d)** — among native approvals (push HELD); cross-business + director-only + owner-reassign-non-director refusals proven in harness. |

### Batch 3E — Sale creation (highest risk)
| Capability | Status |
|---|---|
| `preview_create_sale` → `create_sale` (self-managed) | **(b)** — 99 Acceptance Rd created on staging; initially carried the pounds→pence defect (corrected — see §3), then DB-verified £425,000 with a PriceHistory entry. |
| `create_sale` outsourced / external-business | **(b)** — after the round-1/2 fixes + `PROGRESSION_BUSINESSES_ENABLED=true` + redeploy: 88 External = exactly one sale, £375,000 (pence), client agency `acc-p3-client-agency`, business `acc-p3-extbiz`, owner Oscar, exactly one £5 stamp, no external delivery. |
| Duplicate prevention | **(b)** — native duplicate preview → decision → create; override binds the specific `duplicateId`; TOCTOU race closed by advisory lock `3e8abb84`. |
| Mandatory readiness / billing / field-validation previews | **(b)/(c)** — billing stamp native-verified (one £5); readiness + field validation preview-verified. |
| Relist (add buyer round) | **Deferred → Phase 4** — preview may report `relistable:true`; never relists. |
| MOS ingestion | **Partial/deferred** — structured-fields path only; stored-MOS-PDF + VM2/PM2 auto-confirm deferred (needs a binary channel); never represents a memorandum as stored. |

### Round-1 / round-3 additions (amendments + reads)
| Capability | Status |
|---|---|
| `amend_sale_price` (C) | **(b)** — 99 Acceptance Rd £425,000 + PriceHistory, DB-verified. |
| `amend_sale_details` cascade (C) | **(b)** — 1 Acceptance Way = cash_buyer with the cash dependency changes, DB-verified. |
| `amend_share_of_freehold` (C) | **(e)/(d)** — implemented + harness; native execution not run. |
| `amend_referral_fee` (director-only, C) | **(b)** — £150 referral ledger (15000 pence, VAT `plus`, not received) verified; Charlotte's non-director amend produced **0 approvals / 0 mutation** (native director-gate refusal). |
| `get_sale_details` enrichments (priceHistory, clientAgency, broker firm+adviser, owner+progressor, tenure, purchase method, shared ownership, share of freehold, managed dev) | **(a)/(b)** — DB-verified reads. |
| `list_client_agencies`, `get_billing` (external owner), `get_referral` (director-only read) | **(e)** — implemented + harness; native execution not run. The `get_referral` read-refusal wording was corrected this session (cc7ad7f7). |
| Chain-read placeholder consistency (`get_chain_status`/`get_chain_workspace`) | **(d)** — canonical-harness verified. |

### Preview-disclosure corrections this session (`cc7ad7f7`, deployed `g0l93czp2`)
Six native-response omissions addressed; **unit-verified (`preview-disclosure.test.ts`, 16/16) and deployed, but NOT re-verified via native acceptance** — see §3 for the residual portal-wording caveat.

**Reconciliation result: no planned Phase-3 capability is unaccounted for.** Every 3A–3E family plus the round-1/3 additions is classified above as native-verified (a/b), integration-verified (d), implemented-not-fully-verified (e), preview-only (c), or explicitly deferred.

---

## 2. Final acceptance position (evidence established)

Distinguishing **actual execution evidence** from **preview-only** acceptance. Execution evidence below is from the native run (24 approvals executed exactly once) + independent read-only staging DB verification; preview-only items are marked.

- **Permissions.** Agency director, negotiator and external progression-business owner all exercised. Director-only: `amend_referral_fee` (Charlotte refused → 0 approvals/0 mutation, native), owner-reassign. Negotiator/non-director refusals proven (harness). External-business owner (Oscar, `agencyId = null`) enabled via the new `ProgressionBusiness.mcpEnabled` flag (§6d finding) and natively exercised (88 External).
- **Tenant isolation / cross-scope refusals.** Native scope test: only the test agency's sales visible, cross-tenant invisible. `requireActorStubManage`: own-agency stub permitted, claimed node refused, another agency's stub refused. Cross-business file-assign refused. All re-gated inside the privileged bridge from the actor, never from tool args.
- **Canonical service reuse.** Behaviour-preserving extract-service-from-action throughout (`createSaleFlow`, chain-structure services, contact/solicitor/broker/file-assign services); the ordinary UI delegates to the same services. No parallel MCP logic.
- **Contact / solicitor / broker / file ownership management.** Native-executed + DB-verified (3A table).
- **Portal invitations & credential management.** Invite + resend recorded HELD; delivery never misrepresented. Credential handling is the residual caveat in §3 (portal token is reusable, not one-time).
- **Chain creation / modification / linking / merging.** Structure writes + email invite native-verified; move-lock, merge intel-preservation and standalone create harness-verified; **self_link MERGE execution preview-only (not executed natively).**
- **Sale creation / duplicate prevention / mandatory-field validation.** Native-executed + DB-verified (3E table); duplicate TOCTOU closed by advisory lock.
- **Price / tenure / purchase-method / referral amendments.** Price + details + referral native-verified; share-of-freehold implemented, native execution outstanding.
- **External progression-business client-agency eligibility / ownership / assignment / billing.** Native-verified on 88 External: client-agency link, ownership, £5-at-add stamped exactly once, billing dark (a DB record, not a Stripe call — no real charge).
- **Human approval / binding / communication safeguards.** 24 approvals executed exactly once; payloadHash + stateVersion (incl. chain fingerprint) revalidated at execute; single-use, connection-bound; class-C write co-commits with the approval consume in one transaction (crash rolls both back); human approval never overrides a canonical permission restriction. All external sends HELD on staging (`VERCEL_ENV=preview` forces interception); production-live send never verified anywhere (relies on identical canonical transports).
- **Native execution vs read-back vs DB verification.** A first native round executed 24 approvals with DB read-back (contact, broker, portal-invite-held, chain, self-managed create, outsourced create, referral director-gate). Independent read-only DB verification confirmed the persisted outcomes and response accuracy together (§1 quotes).

---

## 3. Outstanding limitations register (Phase 3)

Each item: **impact · evidence · release-blocker? · recommended point to address.** Security/data-integrity/billing/approval-safety concerns are assessed on their merits, not deferred for closure convenience. Security gates themselves are in `SECURITY-FINDINGS.md` (referenced, not restated).

1. **Portal invitation redaction wording — PARTIALLY addressed.** `cc7ad7f7` added the correct reuse disclosure to the portal consequence ("the SAME secure portal link … reused, never replaced or rotated"), but the shared `emailPreview.redaction` string ("the real one-time link is generated only when the invite is actually sent") is accurate for chain invites (fresh token minted at send) and **still misleading for the portal reusable token**. *Impact:* disclosure clarity on portal resend; the consequence and the redaction field read inconsistently. *Evidence:* `lib/mcp/preview-disclosure.ts` (`emailPreviewPayload` shared by portal + chain). *Blocker:* **No** — no security/data/billing/approval effect. *Address:* next MCP preview-wording pass (make the redaction note credential-kind-aware) + native re-acceptance.
2. **Chain share-link reuse not disclosed in the final native preview tested.** The reuse disclosure exists in code (fd41f2c7 consequence + cc7ad7f7 expiry disambiguation), but the native run exercised the **email invite**, not the share_link variant, so the reuse wording was never seen in a native preview. *Impact:* unverified native disclosure. *Evidence:* §1 3B; `chain-tools-canonical.ts`. *Blocker:* **No.** *Address:* native re-acceptance (mint a share_link preview).
3. **Chain removal preview — share-link credential fate.** Now disclosed by `chainRemovalConsequence` (both credential kinds invalidated + positions repacked + no notification), deployed + unit-tested; **native execution of a remove on a node holding a share link not run.** *Impact:* unverified native disclosure. *Evidence:* `preview-disclosure.test.ts`. *Blocker:* **No.** *Address:* native re-acceptance.
4. **Exact downstream milestone dependency changes in the amend preview — PARTIALLY addressed.** `amendDownstreamDisclosure` now names the becoming-not-required / reactivated steps (from the canonical `getSaleDetailsDelta`), but the preview still **describes the reminder/chase cascade from milestone names rather than querying the actual `ReminderLog` rows** that will be stood down. *Impact:* the exact active reminders/chases affected are not enumerated. *Evidence:* `getSaleDetailsDelta` returns milestone deltas only (no reminder rows). *Blocker:* **No** — the named dependencies are canonical and accurate. *Address:* optional enrichment (reuse the `confirmSaleDetailsAction` active-reminder query) in a later pass.
5. **Ordinary-app browser-level new-sale wizard submission — UNVERIFIED.** Integration-level `createSaleFlow` IS verified (`local:acceptance`), but the browser end-to-end submission is not. *Impact:* no browser confirmation of the wizard submit path. *Evidence:* this session's wizard harness reached the wizard page with an interactive control; the automated click was blocked by the first-run `SelfManagedWelcomeModal` overlay (`app/agent/layout.tsx:211`) in the fresh seed (the earlier Next-16 dev-server lock was separately resolved by the build/start harness conversion). *Blocker:* **No** for functional acceptance (logic verified at integration level); recommended before production UI sign-off. *Address:* pre-dismiss the welcome modal in the harness seed, then run the dedicated wizard spec.
6. **Native execution verification of the held introduction-email activity record — OUTSTANDING.** Round 3 made the held outsourced intro write a HELD `OutboundMessage` so it surfaces in `get_sale_activity`; this takes effect only for **future** outsourced creates (the existing 88 External intro predates it). *Impact:* the held-intro activity record is unverified by native execution. *Evidence:* doc 47 §8 "Outstanding (2)". Delivery safety already honoured (held, not sent). *Blocker:* **No.** *Address:* verify on the next native outsourced create.
7. **`grow_chain self_link` MERGE — native execution outstanding.** Left `proposed`/unapproved by design in the native run; merge intel-preservation proven only in harness. *Blocker:* **No.** *Address:* native re-acceptance.
8. **`amend_share_of_freehold`, `list_client_agencies`, `get_billing` (external owner), `get_referral` — native execution outstanding** (implemented + harness only). *Blocker:* **No.** *Address:* the minimum native re-acceptance sequence.
9. **`clientAgencyId` active-client preview pre-check — recommended follow-up.** The outsourced create preview takes `clientAgencyId` caller-supplied; the must-be-an-active-client check exists in `createSaleFlow` (execute-time, clear refusal) but not as a preview pre-check. *Impact:* a preview may mint an approval for a create the flow then refuses. *Blocker:* **No** (atomicity holds — refused create mints no sale/charge/email). *Address:* Phase 4 or a follow-up (needs a privileged `ProgressionBusinessClient` read).
10. **Bounded-by-design gaps (not defects).** MOS structured-fields-only; document upload / agent delete / share deferred (Class B / product gap); new solicitor/broker FIRM directory creation deferred (assign existing only); chain-invite `OutboundMessage` for `get_sale_activity` deferred; partial-setup recovery is MANUAL (`recoverSaleSetupAction`), never claimed automatic. *Blocker:* **No** — explicit plan decisions.

**Defects found and corrected during Phase 3** (recorded for the trail, not open): pounds→pence `create_sale` defect (£425,000→£4,250; fixed; the one pre-fix staging file was corrected); false "another party's claimed sale" disclosure on wholly-own chains (wording, fixed 9b4ac4c5); outsourced-create approved-then-rejected eligibility bug (fixed round 2 — preview now refuses early). TOCTOU duplicate-create race closed by advisory lock `3e8abb84` (no schema change, empirically proven).

**Release-blocker summary: none of the above blocks *functional* acceptance.** None is an unmitigated security, data-integrity, billing or approval-safety concern (approval binding, single-use, atomic co-commit, billing-dark, and delivery-held were all verified). The open *production-release* gates are separate — §5.

---

## 4. Deployment & testing position

- **Correction / implementation commits (deployed to staging).** `ef134a13` (native-acceptance remediation: price pence, chain consistency/merge, read/write caps, invite disclosure, external enablement) · `9b4ac4c5` (restore always-Class-C for remove + self_link) · `36ecd0bd` (progression-businesses eligibility gate surfaced in create preview) · `d7f62f2b` (round-3 consolidated corrections) · `fd41f2c7` (sale-details retired-code exclusion; outsourced active-client pre-check; share-link replacement disclosure) · `2179f965` (docs: permanent git-triggered deploy procedure) · **`cc7ad7f7`** (this session: surface full preview consequences in the MCP response, not just the approval display). Earlier local implementation commits are catalogued in doc 46 / doc 47 §table.
- **Staging deployment references.** Stable URL `salesprogressor-git-staging-ellis-askeys-projects.vercel.app` → deployment `salesprogressor-g0l93czp2` (`cc7ad7f7`, Ready); prior `salesprogressor-t8spyni0t` (`fd41f2c7`). MCP endpoint live (`GET /api/mcp` → 405 POST-only; unauth `POST` → 401 OAuth-gated; `/api/healthz` → 200). Deploy via the git-triggered procedure (doc 47 §6h): `git push origin staging` → Vercel Preview tagged `githubCommitRef=staging` (MCP env injects; build runs additive `prisma db push`) → `npm run staging:alias`. **`vercel deploy` (branchless) must not be used** — MCP vars don't inject. `PROGRESSION_BUSINESSES_ENABLED=true` set in Preview/staging scope (staging only).
- **Native Claude acceptance outcomes.** First native round: 24 approvals executed exactly once with DB read-back (contact, broker, portal-invite-held, chain, self-managed + outsourced create, referral director-gate refusal). The round-1/2/3 corrections + `cc7ad7f7` are deployed but the **full minimum native re-acceptance sequence has not been exhaustively re-run** against the latest build (items 2,3,6,7,8 above).
- **Automated / integration outcomes.** Canonical-integration harness: **281 checks, all passed**; `local:acceptance` green; `tsc --noEmit` clean (tree-wide). This session's `preview-disclosure.test.ts`: **16/16**. Excluded/explained: two pre-existing time-relative reminder checks (now passing — purely time-relative, not a regression) and one flaky `3E CONTROL` TOCTOU-race *demonstration* (timing-flaky, unrelated).
- **Browser regression results (ordinary-app, isolated harness — kept SEPARATE from Phase-3 MCP acceptance).** One clean run of the reusable isolated harness: **28 passed · 7 failed · 93 skipped**. The 7 failures were each traced to outdated-test / fixture / internal-only-route-gate causes (chain-tab `/agent` 404; `new-v2-cutover` obsolete route + unseeded account; `/agent/polish/*` internal-only gate vs a negotiator login; hub `/new` vs `/new-v2`; a file-detail `waitUntil:"load"` timeout) — **none is a Phase-3 MCP regression**. This is ordinary-app browser test debt, recorded here only to be explicit that the browser suite is **not** fully green and coverage is incomplete (notably the new-sale wizard submission and the file-detail todos/activity tabs). Do not read it as exhaustive regression coverage.
- **Reusable isolated testing infrastructure created this phase.** `scripts/e2e-isolated.mjs` (embedded-Postgres + isolated build to `.next-e2e` + separate port + canonical seed/fixtures + external creds blanked + zombie-port hardening), `scripts/e2e-fixtures.ts`, `playwright.isolated.config.ts`, and `scripts/local-acceptance-serve.ts` (dedicated new-sale wizard harness converted to isolated build/start so it coexists with a running dev server). These are ongoing capabilities (registered in `docs/SCRIPTS_REGISTRY.md`).
- **Environmental limitations affecting verification.** Staging always intercepts delivery (`VERCEL_ENV=preview`), so production-live SendGrid send is never verifiable there; the node harness cannot run tool handlers end-to-end (handler-level end-to-end is native-only); staging DB reached read-only via the session pooler (direct host IPv6-only); the browser wizard submission is additionally gated by the first-run welcome modal in the fresh seed. Billing is dark on staging (DB stamp, no Stripe call).

**No claim of exhaustive regression coverage or a fully green browser suite is made.**

---

## 5. Formal sign-off & release boundaries

**Decision (founder, 2026-12-06): Phase 3 is accepted and closed *functionally*, subject to the limitations in §3.**

These are distinct and must not be conflated:

- **Implementation completion — DONE.** All Batch 3A–3E families + round-1/3 additions implemented; no open implementation blocker (TOCTOU closed).
- **Functional acceptance — GRANTED (this record), subject to §3.**
- **Verification coverage — PARTIAL.** Integration/harness verification is strong (281 checks, local:acceptance, tsc). Native acceptance covered a 24-approval core with DB read-back; a minimum native re-acceptance sequence remains for items 2,3,6,7,8. Browser coverage is incomplete and not green.
- **Staging deployment — DONE** (`cc7ad7f7` / `g0l93czp2`), delivery intercepted, billing dark.
- **Production release authorisation — NOT GRANTED.** Phase-3 functional acceptance does **not** authorise any production deployment, nor waive existing security, privacy, compliance or release gates.

**Remaining production release gates (open — carried from doc 34 §8 / addendum D and `SECURITY-FINDINGS.md`; reference, not restated):** the access-scope-coverage finding (`app/actions/request-survey-recommendation.ts`) marked *must be resolved or documented-as-assessed before MCP production promotion*; the GDPR/data-protection gate; the connection-bound-approval production migration + token-refresh-retry (DPoP/mTLS) hardening; the non-production email-interception backlog. All previously established architectural decisions and operational safeguards are preserved.

**Operational cleanup required (RECORDED, not performed here):**
- Oscar Owner (ACC P3) staging login password set to `password` — weak, staging-only; rotate or clear before any wider use.
- `acc-p3-*` synthetic fixtures on staging (sales, agencies, chain, external business, directory rows) — remove when Phase-3 verification no longer needs them.
- `ProgressionBusiness.mcpEnabled` on `acc-p3-extbiz` and any MCP grants minted for acceptance — review/revoke.
- Any minted-but-unconsumed approvals from preview-only tests (e.g. the self_link MERGE left `proposed`) — allow to expire / clear.
- `PROGRESSION_BUSINESSES_ENABLED=true` is set in staging Preview scope only (intentional; not production).
- Local-only artifacts: `.next-e2e` / `.next-acceptance-serve` build dirs (gitignored) and the scratchpad password script — local, no action needed.

---

## 6. Carried forward to Phase 4 (no scope expansion)

Phase 4 (doc-29 Part 8 — *Complex & consequential actions*) scope is unchanged: milestone reverse/undo/not-required; exchange-reconciliation sweep; booking changes; exchange + completion confirmation beyond the plain milestone path; file status / relist / withdraw / resume — each behind a consequence preview (`getAddressConsequencesAction`/`getUndoImpact`/`getExchangeReconciliationList` patterns) + a bound approval.

Dependencies Phase 4 inherits from Phase 3 (recorded, not new scope):
- The class-C **preview → approve → execute** machinery (payloadHash + stateVersion revalidation, single-use connection-bound grant, atomic co-commit) — Phase 4 promotes Part-5 class-B items onto exactly this pattern.
- The canonical-reuse + privileged-app-client-bridge spine (`createSaleFlow`, chain services, `assign_*`).
- **Relist execution** was explicitly deferred from Batch 3E into Phase 4 (preview reports `relistable` only today).
- The per-phase review gate means Phase 4 does not begin until this closure is accepted.

Governance carry-forward: **Phase 2 formal closure remains outstanding** (doc 47 §6) — there is no `phase2-closure` doc analogous to 34/39/48. Recorded here so Phase 3's closure does not obscure it; resolving it is a separate governance action, not part of this exercise.

---

*Supersedes `47-phase3-deployment-readiness.md` as the Phase-3 status-of-record. Security findings: `SECURITY-FINDINGS.md`. Phase/roadmap status: `29-mcp-capability-roadmap.md` Part 8.*
