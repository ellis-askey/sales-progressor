# 32 — Phase 0 consolidated native-acceptance programme

**Purpose:** one acceptance programme for the whole of Phase 0, run once the releases are complete — so the
founder performs ONE native pass, not one per interim release. Built progressively. This version covers
**Release 1 (evidence & audit integrity)** and **Release 2 so-far (attribution + identity/env + approval
discovery)**; the R2 remainder, R3 (approval page) and R4 (auth/session) append their sections as they land.

Throughout implementation we continue: automated functional + negative-path tests, authenticated tool-schema
verification, and independent staging persistence checks. This doc separates **(A) already verified
independently** (no founder action needed) from **(B) requires native user testing**.

## A — Already verified independently (automated + persistence; no native action needed)
- Durable, uniform `confirm_milestone` audit (§14): a new evidenced confirm writes `McpIntegrationAudit`
  (attempted→completed) whose `correlationId` equals the `CorrespondenceAction.auditCorrelationId` — automated +
  verifiable by the independent DB check.
- Evidence chronology **strictly-older** guard: `mcp:corr-action-verify` scenario 3b (older blocked + surfaced;
  newer applies; correction still appends) ALL PASS.
- Append-only + dedup + atomicity + cross-tenant + RLS fail-closed: the full `mcp:corr-action-verify` matrix PASS.
- Chain evidence attribution now names the solicitor/sender (automated: the attribution line asserts the sender,
  not the agency).
- Read-tool regressions: `mcp:canonical-verify` ALL PASS.

## B — Requires native user testing (as Emily, on the stable staging endpoint, after reconnecting to pick up the 34-tool surface)
1. **Evidence read-back** — `get_evidence_log` on 47 Apsley Road shows the PM6 confirmation attributed to the
   lender-valuation email with a FULL received timestamp; on the showcase chain sale it shows the chain-step trail.
2. **Identity + environment** — `get_connection_info` reports "connected as Emily Chen … agency scope …
   environment preview … MCP email delivery: intercepted".
3. **Scoped approval discovery** — after approving (but not executing) a preview link, start a NEW chat and call
   `list_pending_approvals`; it lists that approval as `approved`, ready to execute.
4. **Chain attribution** — an evidence-backed `set_chain_progress` writes an activity line reading "received
   confirmation from \<solicitor/sender\> …", NOT "from \<estate agency\>".
5. **Delivery honesty / chase reporting** — a `confirm_milestone` reports client notifications as "INTERCEPTED …
   nothing sent", and the chase as "cancelled (N sent, history kept)".

## Controlled staging fixtures (item 5) — design; seed only at the consolidated run, never altering existing acceptance evidence
A dedicated, clearly-labelled fixture sale (new, isolated — not 47 Apsley Road or the showcase chain, so existing
acceptance evidence is untouched) with inbound test emails crafted for each scenario:

| # | Scenario | Fixture | Status |
|---|---|---|---|
| 1 | **Older contradictory evidence** | email A (received day 3, "step done") already applied; email B (received day 1, "step not done") arrives late | Seedable now — the strictly-older guard blocks B + surfaces the conflict. |
| 2 | **Newer contradictory evidence** | email A (day 1, done) applied; email C (day 3, not done) | Seedable now — C applies as an append-only correction; both rows preserved. |
| 3 | **Explicit correction** | email C states it supersedes A | Partial now (applies as a new append-only row); the explicit `supersedesKey` link + "correction wins regardless of time" is **SCHEMA-gated** (doc 31, pending approval). |
| 4 | **Replay after an intervening manual correction** | evidence set done; a human manually un-sets; the evidence is re-presented | **SCHEMA-gated** (controlled reapplication, doc 31) — until then the interim guard + append-only history apply. |
| 5 | **New evidenced milestone confirm with resolvable durable audit** | confirm an available milestone citing an inbound email; assert the `McpIntegrationAudit` row resolves the `CorrespondenceAction.auditCorrelationId` | Seedable now (§14 is shipped). Needs a safe available milestone + a supporting inbound email. |
| 6 | **Consumed-approval replay after a milestone reversal** | confirm (approval consumed) → reverse the milestone → re-submit the SAME consumed approval → must refuse | **Needs milestone-reverse tooling** (Phase 4) to set up natively; the consumed-approval one-time guard is already enforced by `consumeAndExecute` (automated). |

**Fixture discipline:** fixtures are a NEW labelled sale + new inbound emails; **no existing acceptance evidence
or historical record is modified** to create them (per the founder's instruction). Scenarios 3, 4 (and the full
form of 6) are gated on the schema approval / Phase-4 reverse tooling and will be added when those land.

## Consolidated remediation — independent DB verification + progress (2026-11-30)

**Independent DB verification (read-only) of the 10 native scenarios — native observations CONFIRMED:**
1 Evidence Walk 0/9 (0 marks/0 decisions); 2 Decision Row 6/9 (14 decisions, expected sequences incl. held
conflict_unresolved on searches_ordered/received + enquiries_satisfied, evidence→undone corrections on
enquiries_raised + buyer_signed_returned, manual→done on contracts_issued); 3 Dedup Lane 1/9 with searches_ordered
wrongly still confirmed; 16 evidence rows; all 16 chain correlationIds have attempted+completed McpIntegrationAudit
rows (chain path audits correctly — the §14 dangle was milestone-only); 0 unintended outbound; dedup no-op left
created==updated (no freshness mutation).

EC references below follow the original consolidated-finding groups exactly: **§2 read-back = EC-01, EC-04,
EC-08, EC-11, EC-16**; **§3 conflict visibility = EC-02, EC-09, EC-14**; **§4 attribution & activity = EC-05,
EC-06, EC-07, EC-10**; **§5 response accuracy = EC-03, EC-12, EC-13**; **§6 controlled reapplication = EC-15**.

**Root causes (established from the records):**
- **§6 / EC-15 (blocker):** `recordChainEvidenceAtomic` conflates evidence-dedup with decision-dedup — resubmitting
  the same correction email for the same action rolls the whole tx back (incl. the resolving decision); 3 Dedup
  Lane has exactly one executed `…:undone` row and NO seq3 resolving decision.
- **§4 attribution (EC-05/06/07 group):** manual confirm fell back to the stub agency as the information source;
  evidence-backed corrections used the bare manual un-tick line, dropping the source.
- **§4 activity + inbound direction (EC-10 group):** chain-step changes live in `ChainLinkEntry` only (no
  sale-activity mirror), and inbound sender/recipient labelling — to be reconciled against native TSP behaviour.
- **§2/§3 enabler:** blocked/held attempts recorded no decision → not discoverable in the read-back / conflict
  surfaces.

**Remediated + verified (this slice; `mcp:corr-action-verify` ALL PASS):**
- **§4 attribution (EC-05/06/07):** manual confirm now reads "{who} confirmed that …" (no agency substituted as
  source); an evidence-backed correction reads "{who} recorded a correction from {source}: … is no longer
  confirmed."
- **§2/§3 enabler:** held contradictions AND manual-blocked attempts are now recorded as `conflict_unresolved`
  ANNOTATIONS (discoverable) that NEVER become authoritative — `readCurrentDecision` returns the latest APPLIED
  decision (evidence/manual/reapplication), so manual-protection + the cross-check are preserved. Negative-path
  coverage asserts the authoritative decision is unchanged by an annotation.

**§6 / EC-15 controlled reapplication — the release blocker (committed `4b206af9`, deployed):** evidence-dedup and
decision-dedup are now SEPARATE responsibilities. A held correction is resolved through the existing human-approval
architecture — `preview_chain_resolution` mints a one-time approval BOUND to the exact actor/scope, node, step,
correction + superseded email, and current + proposed position; the user approves independently in TSP (a non-`tsp_mcp`
path, DB-trigger-protected); `confirm_chain_resolution` revalidates inside the tx (stale/cross-tenant/substitution/
unauthorised all refused), appends a `reapplication` decision citing the correction + approvalRef, toggles the mark,
and does NOT write a new evidence row or drop the evidence reference. Replay-safe (`consumeApprovalOnTx` → "already
applied", no duplicate decision/evidence). The original held decision is preserved; the resolving decision is appended.
3 Dedup Lane is untouched until the combined native run. Verified: `mcp:corr-action-verify` EC-15 block ALL PASS.

**§2 authoritative read-back + §3 conflict visibility (EC-01/04/08/11/16 + EC-02/09/14) — committed `a8226ea6`,
deploying:** `get_chain_checkins` now carries, per node, a `decisionLog` (the current authoritative position + its
basis, and the full per-step decision trail — evidence-recorded / manual / held-contradiction / authorised-resolution,
oldest-first) and an `unresolvedConflicts` list (each held contradiction with its held position, the position the
correction would establish, the recorded reason, and the opaque correction/superseded handles `preview_chain_resolution`
takes back). Read on the app client via the SAME sanctioned bridge the private chain read already uses, scoped to the
agency's OWN sideKey derived SERVER-side from the authenticated actor (`noteSideKey(viewerOf(actor))`); the restricted
`tsp_mcp` role stays fail-closed on the decision log for chain targets (no RLS weakening). Authority is never taken
from a conflict annotation. Kept DISTINCT from the existing shared-status `conflict` field (EC-14: concepts not
conflated). Verified: `mcp:corr-action-verify` read-back block — a fresh read discovers the held EC-15 conflict with no
prior context, reconstructs original → held correction in order, and after resolution shows no outstanding conflict +
the corrected position via authorised resolution (ALL PASS; `mcp:canonical-verify` read-path regression green).

**Batch 2 native blocker — confirm-action HTTP 500 on chain-resolution approvals (fixed, commit `d18dfa95`, deployed + verified over real HTTP):** the approval page 500'd for a `resolve_chain_conflict` approval. Root cause (confirmed read-only against staging: approval `54edfd16` was `proposed`/unconsumed, bound to the right actor, `display` with `has_rows=false`): `preview_chain_resolution` stored a bespoke `display` without a `rows[]` array, but the shared confirm page renders every approval via `display.rows.map(...)` → `undefined.map` → SSR throw → 500 (after the session check, so the bound user saw 500 while a session-less browser saw a redirect). Milestone + email approvals were unaffected. Fix: the chain resolution now builds the canonical `{propertyAddress, heading, rows[], body}`; `reviewPage` hardened to render a graceful notice for any missing/non-array `rows` or null display; `kind` union widened. Verified beyond build/tests: (a) the real minted approval rendered through the exact confirm-page functions for the pending review page + every terminal state (harness); (b) real HTTP against staging — invalid→404 page, approved/rejected/executed/expired→200 outcome pages, pending→302 login, **none 500**; (c) real **authenticated** HTTP render (disposable user + minted NextAuth session, never the tester's) — the review page returns 200 and the old broken shape now renders gracefully. No resolution approved/executed; 3 Dedup Lane untouched; the tester's expired approval now renders the graceful "expired" page.

**Still outstanding (next slices, root-caused, not yet built):** §5 response accuracy + chronology (EC-03, EC-12,
EC-13 — incl. the held-conflict "older than the current position" phrasing, which compares the email received-at to
the decision recording timestamp rather than to the superseded evidence); §4 remaining (EC-10 — sale-activity parity
for chain-step changes + inbound sender/recipient direction); and the remaining canonical decision paths (chain
readiness, milestone confirm/reverse/not-required, portal, automated). Separately tracked in doc 29 Part 11 (NOT lost
in this exercise): R3 approval-page redesign and R4 authentication / session / refresh-token / revocation / scoped
approval discovery.

## What this programme will cover at full Phase-0 completion
R2 remainder (property search, current-state duplicate responses, human-readable outputs, permission
terminology, chain representation), R3 (approval-page states: pending/approved/rejected/expired/executed/
identity-mismatch; bound-evidence display; canonical look), R4 (session invalidation, refresh-token retry,
revocation, scoped approval discovery under a new session). Each appends an A/B entry here as it ships.
