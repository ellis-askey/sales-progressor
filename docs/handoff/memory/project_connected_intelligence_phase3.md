---
name: project_connected_intelligence_phase3
description: TSP MCP Phase 3 (transaction & relationship writes) — FUNCTIONALLY CLOSED 2026-12-06; status-of-record is doc 48
metadata: 
  node_type: memory
  type: project
  originSessionId: a28fc69d-2be0-4096-b157-e4435fafdcf5
---

Phase 3 = structural MCP writes (create sales, contacts, professionals, file assignment, chain structure, invitations). **FUNCTIONALLY ACCEPTED + CLOSED 2026-12-06.** Status-of-record: `docs/active/connected-intelligence/48-phase3-closure.md` (supersedes doc 47; roadmap note in doc 29 Part 8). Closure commit `4d333f7a` (docs only, local). Plan: doc 45. Running record: doc 46. Deployment-readiness predecessor: doc 47.

**Deployed to STAGING ONLY** (branch `staging` HEAD `cc7ad7f7` / deployment `salesprogressor-g0l93czp2`; delivery intercepted, billing dark). Functional acceptance is **NOT production authorisation** and waives no security/release gate (`SECURITY-FINDINGS.md`). `PROGRESSION_BUSINESSES_ENABLED=true` set in staging Preview scope only.

Deployed Phase-3 commit chain (origin/staging): `ef134a13` (remediation) · `9b4ac4c5` (always-Class-C remove+self_link) · `36ecd0bd` (eligibility gate in create preview) · `d7f62f2b` (round-3 corrections) · `fd41f2c7` (retired-codes + outsourced active-client pre-check + share-link disclosure) · `cc7ad7f7` (surface full preview consequences in the MCP response — `lib/mcp/preview-disclosure.ts` pure helpers + `preview-disclosure.test.ts` 16/16).

Verification: 281 canonical-harness checks pass; `local:acceptance` green; tsc clean. First NATIVE round executed 24 approvals with DB read-back (contact, broker, portal-invite-held, chain email-invite, self-managed + outsourced create [88 External = £375k, Oscar, one £5 stamp, no delivery], referral director-gate refusal). Reusable isolated browser harness built (`scripts/e2e-isolated.mjs`, `e2e-fixtures.ts`, `playwright.isolated.config.ts`, `local-acceptance-serve.ts` build/start converted to coexist with dev server). One browser run: 28 pass / 7 fail / 93 skip — the 7 are outdated-test/fixture/internal-gate, **NOT MCP regressions** (keep as ordinary-app test debt, separate from Phase 3).

Open (non-blocking, native re-acceptance outstanding; doc 48 §3): portal redaction wording PARTIAL (shared `emailPreview.redaction` says "one-time generated when sent" — right for chain, misleading for the reusable portal token); share_link mint/removal/self_link-MERGE/`amend_share_of_freehold`/`list_client_agencies`/`get_billing`/`get_referral` implemented but not natively executed; amend preview names milestone deltas but doesn't enumerate actual ReminderLog rows; browser new-sale wizard submission blocked by first-run `SelfManagedWelcomeModal` in the seed; file-detail todos/activity browser coverage incomplete; held outsourced-intro `OutboundMessage` applies to future creates only (88 External predates it).

Operational cleanup OUTSTANDING (recorded, not done): Oscar Owner (ACC P3) staging password = `password` (weak, staging-only — rotate); `acc-p3-*` synthetic fixtures + `ProgressionBusiness.mcpEnabled` grant on staging; minted-unconsumed preview approvals (self_link MERGE left `proposed`).

**Phase 4** (doc 29 Part 8 = Complex & consequential actions): milestone reverse/undo/not-required, exchange-reconciliation, booking changes, exchange+completion beyond plain path, file status/relist/withdraw/resume — each behind consequence-preview + bound approval. Inherits Phase 3's class-C preview→approve→execute machinery + privileged-bridge spine. **Relist execution deferred from 3E into Phase 4.** Per-phase review gate: Phase 4 doesn't start until this closure is accepted. **Phase 2 now formally closed too** — doc 49 (commit `0746398d`); functionally accepted subject to the still-unmet mandatory §8.5 ordinary-app running-app regression (its one explicit open gate). Doc 48 was corrected (commit `0746398d`) to the final native evidence: share-link mint+revoke EXECUTED natively; get_referral/price-history/list_client_agencies/get_billing/chain-positions native reads verified; four disclosure previews natively re-run post-cc7ad7f7; 88 External file-owner=Clara Client vs progressor=Oscar (business-owner is a distinct role); clientAgencyId active-client pre-check was implemented in fd41f2c7 (not outstanding).

Watch the [[feedback_shared_repo_two_tabs]] hazard. Related: [[project_connected_intelligence_phase1]], [[reference_icon_catalogue_uncommitted_dep]].
