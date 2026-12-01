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

## Combined evidence-lifecycle native acceptance — COMPLETE (functionally passed + independently DB-verified, 2026-11-30)

All eight steps passed natively across four batches (Batch 1 fresh-conversation discovery/reconstruction; Batch 2 controlled resolution of 3 Dedup Lane's held searches-ordered correction after the `d18dfa95` approval-page fix, approval `0e665ce6` independently approved in TSP + executed once; Batch 3 replay → safely skipped, "already applied"; Batch 4 a second fresh conversation reconstructed the corrected position + excluded 3 Dedup Lane from outstanding contradictions).

**Independent read-only DB verification (ALL PASS)** against the persisted staging records:
- 1 Evidence Walk (`chrono-test-anchor-link`): 0/9, unchanged. 2 Decision Row (`chrono-test-node`): 6/9, 10 chase-log entries, 3 unresolved conflicts (enquiries_satisfied, searches_ordered, searches_received). 3 Dedup Lane (`chrono-test-node2`): 0/9, searches_ordered no mark, 0 unresolved conflicts, exactly 2 chase-log entries.
- 3 Dedup Lane searches_ordered decision history = EXACTLY 3: seq1 evidence→done (`chrono-s10-order`, 16:55:13), seq2 conflict_unresolved held (`chrono-s10-correct`, 16:55:20), seq3 reapplication→undone (19:22:12) binding approval `0e665ce6` + `prevDecisionId` = seq2's id + the correction ref. Timestamps strictly increasing.
- Approval `0e665ce6`: `executed`, confirmed 19:21:53 / executed 19:22:12, action `resolve_chain_conflict`, actor = Emily, `confirmed_by` == bound actor, `state_version` == the held seq2 decision id it superseded. All decisions carry actor = Emily + `agency:cmpehuy…ns1k` sideKey + an audit correlation id.
- Replay changed nothing: exactly 1 reapplication, correction's `:undone` evidence row still single, `executed_at` == seq3 `createdAt` (single execution), no milestone changes, no outbound comms.

Subject to this verification, the combined evidence lifecycle is **functionally complete**.

## Consolidated native observations (retained inside Phase 0 remediation; NOT a new project)

1. Historical evidence ledger rows describe held/blocked mutations with `status='executed'` — that means the evidence-RECORDING op executed, never that the business mutation succeeded. Outcome must be read from the DECISION, not the ledger status. *(Slice B — accurate outcome interpretation; preserve history.)*
2. The blocked contracts-issued reversal on 2 Decision Row — **classified (raw-evidence):** the step has only `seq1 manual→done`; a CorrespondenceAction `contracts_issued:undone` (`chrono-s6-sol`, status `executed`) exists but **no `conflict_unresolved` decision**. The live code DOES record blocked-manual attempts as annotations (harness-proven), so this is a **fixture/historical representation limitation, not a live defect**. No historical decision fabricated.
3. Chain attention summaries should surface unresolved evidence contradictions, kept DISTINCT from the shared-status `conflict` field. *(Slice B.)*
4. A progressor needs a sanctioned way to resolve a contradiction by RETAINING the current authoritative position (not only applying a reversal), within the existing approval safeguards. *(Slice C.)*
5. **DONE (`59b3b0e7`)** — a contradicting email is not called a "correction" / described as superseding before that relationship is validated.
6. **DONE (`59b3b0e7`)** — chronology wording: the held-contradiction message no longer ranks by date; received/event/recorded times are distinct and none ranks authority.
7. **DONE (`59b3b0e7`)** — read-back exposes full-precision decision (recorded) + received + event timestamps, and chase-log recordedAt (was day-level).
8. **DONE (`59b3b0e7`)** — `confirm_chain_resolution` returns a consistent, self-describing current-state payload for BOTH success and replay (position + N-of-9 steps with an explicit meaning + `alreadyApplied`).
9. Expose the independently-approved nature + correspondence relationship of a resolution through authoritative history. *(Slice B/C.)*
10. R3 approval page: show both original + correcting correspondence (subjects, received dates, source identities) + evidence inspection; distinguish approval from execution; identify staging. *(R3.)*
11. **DONE (`59b3b0e7`)** — distinguish absence of recorded supporting evidence from absence of any legitimate information (e.g. a phone call) in the surfaced wording.
12. Distinguish correspondence-backed decisions a progressor explicitly requested from genuinely automated actions. *(carried into the canonical-path slices.)*
13. Distinguish shared connected-chain structure from agency-private placeholder chain intel in read-back. *(Slice B.)*
14. Synthetic future correspondence dates are a known fixture limitation — future fixtures use realistic PAST dates; existing acceptance history unaltered.

**§5 response + chronology accuracy (EC-03/12/13) — DONE, committed `59b3b0e7`:** de-ranked the held-contradiction wording (no date-based authority; distinct received/event/recorded times); read-back now exposes full-precision distinct timestamps; `confirm_chain_resolution` gives a consistent self-describing payload for success + replay; contradictions are not pre-labelled "corrections". Verified: `mcp:corr-action-verify` + `mcp:canonical-verify` ALL PASS; tsc clean.

**Slice B read-back honesty refinements (obs #1/#3/#9/#13) — DONE, committed `2df0302c`:** `get_evidence_log` now describes what each email ASSERTED (not "Confirmed …", which implied success) and glosses `status='executed'` as "evidence recorded — NOT proof the step/milestone changed; authoritative outcome in get_chain_checkins decisionLog / get_sale_milestones" (obs #1); `get_chain_assessment` gains a distinct `unresolvedContradictions` list, separate from `atRisk` and the shared-status `conflict` (obs #3); each decisionLog trail entry exposes `approved` + the grounding `correspondenceRef` (obs #9); the read-back note distinguishes SHARED chain structure from agency-PRIVATE intelligence (obs #13). Verified: `mcp:corr-action-verify` + `mcp:canonical-verify` ALL PASS; tsc clean.

**Slice C retain-current-position resolution (obs #4) — DONE, committed `2e236643`:** `preview_retain_position` + `confirm_retain_position` let a progressor resolve a held contradiction by KEEPING the current position and dismissing the contradicting email, within the SAME approval architecture (bound one-time approval `retain_chain_position`, independent human approval, in-tx revalidation, replay-safe via `consumeApprovalOnTx`). NO canonical mutation — the mark is untouched; an approval-gated `manual` affirmation decision (decidedState = retained state, citing the dismissed correction + approvalRef) clears the held conflict. Reuses the existing `manual` basisKind → NO schema migration. Read-back labels it "a person's independently-approved decision to KEEP the current position, dismissing a contradiction". MCP surface 37 → 39 tools. Verified: `mcp:corr-action-verify` Slice C block (preview refuses a non-held email; pre-approval refused; retention keeps the mark + appends the affirmation; conflict cleared; replay no-op) + `mcp:canonical-verify` ALL PASS; tsc clean.

**§4 EC-10 inbound direction/attribution + chain-history-vs-activity — DONE, committed `3fe539ed`:** native-behaviour investigation first (per direction): chain STEP changes (`toggleChainStepSvc`) write chain history and are deliberately NOT mirrored to the sale activity feed, while chain NOTES (`addChainEntrySvc`) additionally mirror an `internal_note`; both the UI (`app/actions/chain-intel.ts`) and MCP share these services, so the split is native + intentional — no activity mirror added (would be duplicate records). Inbound `from` is correct: the feed convention (`lib/integrations/mail/ingest.ts:158-162`) stores the external sender in `recipientEmail` for inbound. Changes are clarity-only: the correspondence reads now carry explicit `direction:"inbound"` + `to:"your agency"` + notes stating `from` is the EXTERNAL sender; the chain read-back note states step changes live in chain history (not the activity feed) while notes mirror, so a step change absent from `get_sale_activity` is expected. No behavioural change, no new records, no schema. Verified: both suites ALL PASS; tsc clean.

**NEXT — remaining canonical decision paths (chain readiness, milestone confirm/reverse/not-required, portal, automated; obs #12). Investigation + design (not yet built):** chain readiness (`setChainExchangeReadySvc`) records NO decision today; the milestone engine (`lib/services/milestones.ts`, ~2,300 lines, many `MilestoneCompletion` write points) is a PRODUCT-WIDE core system shared by MCP + portal + automated + UI and records no decisions. To make the decision log complete (so read-back + the canonical cross-check are accurate even for non-MCP changes) without a parallel engine, the design is: (a) a milestone positionKey scheme — scopeKey `agency:<id>:<side>`, positionFamily `milestone:<CODE>`, state confirmed/reversed/not_required; (b) decision co-records at the THREE singular chokepoints `completeMilestone` / `reverseMilestone` / `markNotRequired` (the bulk/cascade/`confirmMilestoneCore` variants all funnel through these; each already takes the `tx` + a `confirmer`), atomic within the existing tx and gated by `decisionsActive(tx)` so it's inert pre-migration + product-wide safe; the `basis` is derived from the `confirmer`/`confirmedByPortal`/absence-of-user to distinguish correspondence-backed-requested (evidence) vs manual (a person) vs portal vs automated (obs #12 — automated actions must not read as progressor-requested; the MCP evidence path passes an explicit evidence flag); (c) chain readiness records a `chain_ready` decision in `setChainExchangeReadySvc`. Because these chokepoints fire for EVERY milestone transition across the whole product, the slice is built with milestone-engine regression care + a positive/negative harness before deploy. This hooks shared non-MCP core code, so it is the largest, most invasive slice and will be built with its own focused design + regression care; it stays within the staging-only authorisation (no schema migration needed — reuses the existing decision table + basisKinds). This is the "do not treat the private chain-step implementation as sufficient coverage" item.

**Canonical milestone decision-paths (obs #12) — DONE, committed across `5a3e00d1`…`e6a1def3`, deploying:** every milestone AUTHORITY mutation (complete / reverse / not-required, incl. bulk / cascade / undo / reconciliation) across all three subsystems — `lib/services/milestones.ts`, `lib/services/portal.ts`, `app/actions/transactions.ts`, **and `app/actions/milestones.ts`** (the latter caught by the enforcement guard, not the manual audit) — now routes through ONE canonical mechanism `lib/services/milestone-transition.ts` (`applyMilestoneTransition`), which performs the authoritative write + atomically co-records the decision. Behaviour preserved exactly (race guards via conditional updateMany + `changed`; create P2002 propagation; no-op suppression via priorState; interactive-tx atomicity for base-client callers). Four-way mechanism (manual / portal / solicitor+advisor / automated) + evidence basis encoded WITHOUT a schema change: basisKind `evidence` ONLY with a VALIDATED correspondence key (never inferred from the actor — the MCP confirm threads its validated source), else `manual`; actor/mechanism via `actorUserId` (real user | `portal` | `automated:<trigger>`), the real initiating user preserved in `reason` for automated cascades. Structural enforcement: `scripts/check-milestone-authority-writes.mjs` (`npm run check:milestone-authority-writes`) fails CI on any authority write outside the mechanism (2 layers: authority-state-in-direct-write incl. dynamic/bulk/upsert + raw SQL; + undocumented-write-site file check), with documented exceptions (housekeeping/setup allow-list + demo/migration/seed `AUTHORITY_EXEMPT` + historical SQL migrations) — GREEN, 16 write-site files. Cost validated against the implementation (verify harness): 3 real transitions ⇒ exactly 3 decisions (1 INSERT each; feature gate evaluated once per bulk, no per-row query); no-op reconfirm adds none — matching the negligible estimate. Regression: both MCP harnesses + 428 jest pass (3 pre-existing failures confirmed to predate the refactor — `no-privileged-fallback` reflects the approved chain-resolution app-client usage + 2 unrelated progression tests); `tsc` clean; `insertDecision` 1-statement optimisation leaves the chain decision path unregressed. Staging-only; no schema migration, no infra, no new recurring cost.

**Still outstanding (remaining slices, in order):** (1) ~~the canonical decision-paths slice~~ **(done above)**; (2) R3 approval-page redesign (obs #10 — show both original + correcting correspondence, subjects, received dates, source identities, evidence inspection; distinguish approval from execution; identify staging); (3) R4 authentication / session / refresh-token / revocation / scoped approval discovery; (4) outstanding canonical / security / non-MCP regression acceptance. The MCP privacy + data-protection pre-production release gate (doc 25 §9a) remains retained.

**Shipped this session (all staging, both verify suites + tsc green):** Slice A `e671b4b9` (EC-03/12/13 + obs #5/#6/#7/#8/#11); Slice B `2df0302c` (obs #1/#3/#9/#13); Slice C `2e236643` (obs #4, surface 37→39 tools); EC-10 `3fe539ed` (obs #10-adjacent direction clarity). Observations resolved 11/14; classified #2, #14; queued #10→R3, #12→canonical-paths slice.

## What this programme will cover at full Phase-0 completion
R2 remainder (property search, current-state duplicate responses, human-readable outputs, permission
terminology, chain representation), R3 (approval-page states: pending/approved/rejected/expired/executed/
identity-mismatch; bound-evidence display; canonical look), R4 (session invalidation, refresh-token retry,
revocation, scoped approval discovery under a new session). Each appends an A/B entry here as it ships.

---

## COMBINED NATIVE ACCEPTANCE SEQUENCE (prepared 2026-12-01 — ready for the founder to run)

Everything below is **live on the stable staging alias** (`salesprogressor-git-staging-…vercel.app`, healthz `e9020f9a`). Reconnect the staging connector as **Emily (Hartwell Partners)** to pick up the current **39-tool** surface before starting. Each batch says what to do natively and what I will independently DB-verify afterwards. **I do not approve/execute your approvals; I do not alter the 3 Dedup Lane fixture.** If an approval expires, generate a fresh one through Claude.

**Independently pre-verified (no native action needed), so you can trust the foundations:** the milestone decision mechanism (execution-tested on the real schema + cost-validated: 1 INSERT/transition, no-op suppression, evidence/manual/portal/automated basis); the structural enforcement guard (repo-wide, green); R3 approval-page render (live-HTTP: staging banner + both-email evidence + approve-vs-execute); R4 (refresh **rotation + replay-revocation** against production flow.ts; cross-session discovery; 401 + WWW-Authenticate; revocation/suspension → 403 — all execution/live-verified).

### Batch 1 — milestone decision history (NEW this release)
> **Remediated 2026-12-01** after the first Batch-1 run on **22 Elm Grove / VM2** hit a functional blocker (a legitimate reconfirmation after a reversal was refused as a false "duplicate"). Full fix + reconciliation: **[doc 33](33-batch1-idempotency-aba-remediation.md)**. The fixture is preserved untouched; the stranded second approval (`f6f3eaed…`) is now treated as **stale** by design — generate a **fresh** approval on retest. The retest must demonstrate the confirm → reverse → **new** confirm executing cleanly, leaving **exactly three** authoritative decisions, then a duplicate-of-the-executed-approval refusal.

To ask Claude for the log, pass `includeDecisionHistory:true` to `get_sale_milestones` (optionally `milestoneCode`).
In a fresh conversation: confirm a milestone on one of your sales (e.g. a straightforward step), then **reverse** it, then confirm it again (a **new** approval each time). Ask Claude to show the decision history for that milestone.
- **Expect:** a confirm → "confirmed (manual, by you)"; the reverse → "reversed"; the reconfirm → "confirmed" again — a clean 3-entry sequence, each with its actor/mechanism and precise timestamps; a *reconfirm with no change* adds nothing; re-using an already-executed approval is refused; an approval minted before an intervening confirm/reverse is refused as **stale** with a re-preview prompt.
- **If you confirm a step citing an inbound email** (correspondenceRef): the decision reads **evidence-backed** (not "manual"), naming the email.
- *I verify afterwards:* the exact `EvidencePositionDecision` rows (positionKey `agency:<id>:<side>`+`milestone:<code>`, basisKind, actor, approvalRef on the MCP-confirmed rows, no duplicate on the no-op), and that no unintended notifications/comms fired.

### Batch 2 — chain conflict resolution + retain-position (Slice C)
On **3 Dedup Lane** (held searches-ordered contradiction): discover it in a fresh conversation, then either **apply** the correction (preview_chain_resolution → you approve in TSP → confirm_chain_resolution) **or**, on a *different* held conflict, **keep the current position** (preview_retain_position → approve → confirm_retain_position).
- **Expect:** apply → position flips, evidence not duplicated, replay says "already applied"; retain → position **unchanged**, the contradiction dismissed, read-back labels it "a person's independently-approved decision to KEEP the current position".
- *I verify afterwards:* the decision sequence (reapplication vs manual-affirmation), approval executed+consumed, no duplication on replay.

### Batch 3 — R3 approval page (what you see when you approve)
When you open any approval link above, confirm the page shows: a **STAGING** banner; an **Evidence** block naming the correspondence (for a chain resolution, BOTH the original and the correction with sender/subject/received date); and explicit wording that you are **approving** and Claude **executes** afterwards (separate steps).

### Batch 4 — R4 cross-session discovery + revocation
Open a **brand-new conversation** (new session) and ask Claude what approvals are pending — it should **discover** the one you left un-approved (scoped to you, across conversations). Optionally, disconnect/reconnect the connector and confirm access still resolves to your own sales only.

### Batch 5 — read-back honesty spot-checks (Slices A/B, EC-10)
Ask Claude to read a sale's evidence log and correspondence. Confirm it: describes an email as *"asserts …"* not *"confirmed …"*, and flags a recorded-but-held action as evidence-recorded-not-applied; distinguishes a chain-step change (chain history) from the sale activity feed; labels inbound email direction (from = external sender, to = your agency).

**After your run, I will:** independently DB-verify every expected persisted state (decision rows, approval consumption, no duplicates/side-effects), reconcile any discrepancy, and report at the checkpoint. **Retained:** the MCP privacy & data-protection pre-production release gate (doc 25 §9a) — Phase 0 does not ship to production until that gate is cleared.

---

## Batch 1 (milestone decision history) — COMPLETE + independently DB-verified (2026-12-01)

Native retest on **22 Elm Grove, Westbourne / VM2** (deployment `e3955de2`), after the idempotency + authority-version remediation ([doc 33](33-batch1-idempotency-aba-remediation.md)). The legitimate reconfirmation succeeded; the exact replay was safely refused. **All eleven independent DB checks PASS** (read-only; fixture not modified):

1. **Three authoritative decisions, contiguous seq 1→2→3**, positions `confirmed → reversed → confirmed`, actor = Emily Chen (`cmpehuy7s0005…`) on all three, basis `manual`, no correspondence; timestamps 08:30:33.148 / 08:32:28.818 / 09:50:27.841. ✓
2. **Third decision carries the approval** `c98a5d5f-…`. seq1/seq2 carry none (seq1 was a pre-remediation MCP confirm before approvalRef threading; seq2 a manual UI reversal) — *absence is not proof no approval occurred* (see read-surface note 2 below). ✓
3. **New approval bound to the correct PRE-execution authority version**: `state_version = "available@2"` (status available at authority seq 2, before the third confirm). ✓
4. **New approval consumed exactly once**: `c98a5d5f` status `executed`, executed 09:50:27, with exactly one matching idempotency key. ✓
5. **Original + stranded approvals preserved appropriately**: `d0370b50` `executed`; `f6f3eaed` still `approved`, `executed_at=null` — never executed, never reused. ✓
6. **Per-approval idempotency records**: exactly two — `confirm:<sale>:VM2` (old format, from the original first confirm) and `confirm:<sale>:VM2:c98a5d5f-…` (new format). None for the stranded approval or the replay. ✓
7. **No additional decision / consumption / downstream effect from the replay**: seq still 3; no new idempotency key; no new audit. The native replay returned *"cannot be confirmed (complete)"* — refused at the confirmability **status pre-check**, ahead of the audited execution path (hence no audit row for it). ✓
8. **Reminders + chases**: both VM2 reminders `completed` (08:30 + 09:50); all three VM2 chases `cancelled` (incl. the pre-existing 11-08 one); all historical rows preserved. ✓
9. **Notification effect records** (`McpConfirmationEffect`): each successful confirmation created its OWN effect set under its confirmation_key. The second confirmation's `client_notification` was **created** (not reused, not suppressed) under the new per-approval key. **Both** `client_notification` effects are `status=held`, `last_error="delivery intercepted (MCP delivery mode = intercept)"`; `cc_events` effects `done`. ✓
10. **No genuine external delivery**: both notifications `held`/intercepted; **zero** `OutboundEmailQueue` rows for the sale; **zero** outbound `OutboundMessage` sends since the retest. ✓
11. **Durable audit**: original confirm (`attempted`→`completed`, 08:30), the original stranded reconfirm (`attempted`→`failed "duplicate request… already executed"`, 08:34 — the pre-remediation blocker, preserved), the successful reconfirm (`attempted`→`completed`, 09:50). ✓

**Replay protection — isolated automated tests** (`scripts/mcp-corr-action-verify.ts`, embedded-postgres, not the native fixture): (2b) a **consumed** approval is refused **after a subsequent reversal** when the milestone is available again — by the **consumed-approval guard** (`"already used (replay)"`), NOT the status guard; (4) an **unconsumed** approval becomes **stale** after intervening `available → confirmed → reversed → available`, refused with a fresh-preview prompt. Both PASS alongside the existing suite.

### Remaining observations — classified (no wider TSP remediation)

**Functional blockers: none.** The sole functional blocker (idempotency/ABA) is fixed and verified above.

**Read-surface refinements (candidate future MCP work, not blockers):**
1. *Preview says "no email address" while execution says "opted out / paused."* Preview (`buildConsequences`) and the executor (`resolveClientNotificationPlan`) compute suppression from the same inputs but with a different reason **precedence**; the outcome (suppressed, nothing sent) is identical. Wording-only — share one reason helper. (Also in [doc 33](33-batch1-idempotency-aba-remediation.md) §4.1.)
2. *Historical approval references absent from pre-remediation decision rows.* Confirmed: seq1/seq2 record no approvalRef because they predate approvalRef-threading. **Absence must never be read as proof that no approval occurred.** Not backfilled (would fabricate attribution).
3. *Historical approval discovery is limited.* `list_pending_approvals` surfaces only live (pending/approved) approvals; executed/old approvals aren't discoverable through MCP. Read-surface only.
4. *Held notifications aren't independently inspectable by native Claude, and generation vs delivery can't be distinguished from correspondence history alone.* The held notification lives in `McpConfirmationEffect` (`status=held`) — correctly recorded server-side, but not exposed to any MCP read tool, and `get_sale_activity` shows sends, not held effects. Interception is working; it is simply not visible to the model. Candidate read-surface addition.
5. *Portal state reported but not independently inspected.* The confirm response states the step shows complete on the portal; no MCP read inspects the actual portal-timeline row. Read-surface only.

**Existing canonical behaviour (working as designed):**
6. *Ordinary activity history loses a reversed confirmation entry, while the authoritative decision history preserves it.* Verified: the decision log holds all three transitions; the activity feed reflects current completions (identical to the app timeline). The new `includeDecisionHistory` read is the authoritative surface — this is the intended division, not a defect.

**Model behaviour (positive):**
7. Native Claude correctly identified that its replay test exercised the status guard rather than the consumed-approval guard — an accurate self-bounding. The isolated test (2b above) closes that gap deterministically.

**Batch 1 result: PASS.** Fixture preserved exactly. Batches 2–5 and all release gates (privacy/DP; the two pre-existing security-suite items) remain open.

---

## Approval confirm-page visual pass — COMPLETE (2026-12-01)

A focused, visual-only pass over the MCP approval web page (`lib/mcp/http/confirm-page.ts`, shared by the standalone dev-harness path and the in-app `app/confirm-action/*` route). No approval semantics, execution, auth, expiry, notification, DB or security logic changed.

- **Canonical auth styling reused** (from `app/login`): the photo background + `auth-bg-fade` (820ms), card entrance (`auth-enter`, 560ms `cubic-bezier(.22,1,.36,1)`, translateY 16px), card geometry (`border-radius:18px`, `border 1px rgba(23,23,30,.06)`, the exact two-layer shadow), `PageTitle` heading type, coral primary button (#FF6B4A / hover #E55B3D, 48px, radius 10px), and `prefers-reduced-motion` handling. Removed the coral accent strip and the bespoke card.
- **Light + dark are peers** (`prefers-color-scheme`): dark is a composed dark surface, not a naive inversion.
- **Minimal branding**: no logo/wordmark on the card; the requested action is the primary heading; identity is a discreet "Signed in as …" line (trust/security retained). The staging indicator is a small outline pill.
- **Content & hierarchy**: action/property/consequences immediately legible; all prior approval info + security controls preserved; **email** approvals use canonical communication presentation (sender header + message + signature, From not duplicated); **evidence-backed** approvals keep both emails inspectable (role/sender/subject/received); expiry shows a live countdown (compact presentation of the canonical countdown, implemented inline — see native/countdown note below); approve + reject stay clear and accessible.
- **All states unified** (pending / approved / executed / rejected / expired / invalid / auth-required / identity-mismatch / error), terminal states minimal, provider-independent wording ("Action approved", "Return to your conversation to continue.") that never implies execution for an approve-only outcome.
- **Approval-link presentation**: the three canonical preview tools (`preview_milestone_confirmation`, `preview_chain_resolution` / `preview_retain_position`, `preview_email`) now return a descriptive Markdown link `[Open for approval](url)` with guidance to present the link rather than the raw URL.

**Verification:** `npm run mcp:confirm-page-verify` — 41 isolated regression assertions PASS (synthetic fixtures, never 22 Elm Grove) + 22 Playwright screenshots across desktop / mobile / narrow-embedded widths in light AND dark. `tsc` clean.

**Native AI button-rendering limitation (reported):** MCP tool results are Markdown-rendered text; there is no native "button" affordance for a client to render without **MCP Apps** (explicitly out of scope). So the preferred "Open for approval" affordance is delivered as a descriptive Markdown link, which the client renders as a clickable link. No MCP Apps / provider-specific architecture / new dependencies were introduced. The in-app auth-required path still redirects to the real canonical `/login`; the standalone harness login now matches the same visual system. The canonical React `<Countdown>` component can't be mounted in this dependency-free server-rendered page (it needs React hydration + motion/react — new deps, out of scope), so expiry uses a faithful inline equivalent of its compact presentation.

---

## Batch 2 (chain retain-position) — COMPLETE + independently DB-verified (2026-12-01)

Native retest on the `[CHRONOLOGY TEST]` chain, **2 Decision Row / Searches ordered** (deployment `e3955de2`/`8b33ee48`), approval `c466c95c-8d12-4e83-97e5-4cec0fc64890`: the approved retention kept the confirmed position and dismissed the 6 Dec contradiction. **All 13 independent DB checks PASS** (read-only; fixtures not modified). **No functional or security blockers.**

1. **Approval bound correctly** — action `retain_chain_position`, agency Hartwell, sale `chrono-test-sale`, `state_version = d7822df9…` (the authoritative original-confirmation decision id = `current.id`), display scoped to "2 Decision Row / Searches ordered", current position "confirmed", dismisses the 6 Dec email. ✓
2. **Independently approved + consumed once** — `confirmed_at 10:41:50`, `executed_at 10:42:05`, exactly one idempotency key `retain:chrono-test-node:searches_ordered:chrono-s2-delay:c466c95c…`. ✓
3. **Searches ordered remains confirmed** (mark present; latest decision `done`). ✓
4. **6 of 9 confirmed** on Decision Row (contracts_issued, dcp_issued, enquiries_satisfied, searches_ordered, searches_received, seller_signed_returned). ✓
5. **Exactly three history entries** for Searches ordered: seq1 `done/evidence` (orig confirmation, cites `chrono-s2-order` 10 Dec), seq2 `done/conflict_unresolved` (held contradiction, cites `chrono-s2-delay` 6 Dec), seq3 `done/manual` (approved retention). ✓
6. **Retention attribution correct** — actor Emily (`cmpehuy7s0005…`), `approvalRef c466c95c`, `basisCorrespondenceKey chrono-s2-delay` (the dismissed contradiction), `reason "affirmed the current position; the contradicting email from …"`, `prevDecisionId d7822df9` (the authoritative original confirmation it affirms). ✓
7. **Exactly two unresolved conflicts remain** — `searches_received` + `enquiries_satisfied` (searches_ordered now resolved). ✓
8. **Evidence unchanged** — 16 `CorrespondenceAction` + 16 inbound emails. ✓
9. **11 chain history entries** on Decision Row, incl. the single retention entry at 10:42:06 ("Emily Chen reviewed a contradicting email from Teston Law (solicitor) and kept the position"). ✓
10. **Freshness NOT reset (canonical-consistent)** — `lastChainCheckAt` and `lastAgentChasedAt` are unchanged (null; a retain is neither a check-in nor a chase), and `ChainLink.updatedAt` was **not** bumped by the retain. The displayed "last updated" derives from the new decision/entry (10:42, 1 Dec) — legitimate. The retain correctly does not reset check-in or chase freshness. ✓
11. **Dedup Lane intact** — 0/9 marks, its prior resolution preserved (searches_ordered: evidence → conflict_unresolved → reapplication/undone), exactly 2 chain entries. **Evidence Walk unchanged** (0 marks / 0 entries / 0 decisions). ✓
12. **No downstream** — 0 confirmation effects, 0 outbound-queue rows, 0 outbound sends, 0 milestone completions on the chrono sale; no shared-chain / milestone / reminder mutations. ✓
13. **Durable audit** reflects the original execution (`confirm_retain_position` attempted→completed at 10:42) plus a distinct replay audit (below). ✓

### Replay (deliberate, same approval + identical parameters)
Response: *"That resolution was already applied earlier, so nothing changed."* `alreadyApplied:true`, `mutatedPosition:false`. **Verified no mutation:** decisions still 3 (no seq4), chain entries still 11, idempotency keys still 1, the retention decision/entry timestamps unchanged (10:42:05 / 10:42:06), 16 evidence records unchanged, 0 downstream. The replay wrote only an observability audit row (10:44 attempted→completed with the "already applied" summary) — not a fixture mutation.

**Replay path validation (code-verified, `confirm_retain_position`):** before the consume, the handler re-resolves actor **identity** (`chainActor`), re-checks node **edit scope** = **tenant + target** (`resolveChainNodeEditScope` → `sideKey`), re-validates the cited **evidence** is an inbound email in scope (`loadEvidenceSource`), and re-derives the **approval binding** (`payloadHash` + `stateVersion = current.id`). `consumeApprovalOnTx` then returns `{replay:true}` on the already-`executed` status (ahead of the binding re-check, which is moot since nothing is applied). A replay with a different identity / tenant / target / evidence is rejected before the already-applied result.

## Batch 3 — native approval-presentation findings (classified; NOT implemented this pass)

Inspected against the actual stored approval `display` and the `preview_retain_position` builder ([lib/mcp/chain-tools-canonical.ts](../../../lib/mcp/chain-tools-canonical.ts) L469–485). New visual direction accepted; these are the outstanding retain-page items.

**Substantive defect (confirmed; not a security/functional blocker):**
- **Supporting email omitted.** The retain approval `evidence[]` includes only the contradiction being dismissed (`corr`); the **supporting** email that established the kept position is not shown. The data is available (`current.basisCorrespondenceKey`, loaded at L462) — the fix is to load that source and add it (e.g. role "Supporting (kept)") so the approver sees **both sides** of the contradiction. (The apply path, `preview_chain_resolution`, already shows both — this gap is specific to retain.)

**Wording / content refinements (not defects):**
- `bodyLabel "What happens on approval"` → "What happens when executed".
- Prefer "Resolve the contradiction" over "dismiss / remove the contradicting email" framing (rows "Decision"/"Dismisses" + body).
- Render `receivedAt` as a canonical UK human-readable date (e.g. "6 December 2026"), not the raw ISO `2026-12-06` — applies to the display builders and the confirm-page evidence/`received` rendering.
- Reduce repetition between heading, the "Contradicting email from"/"Dismisses" rows, the body and the evidence item (the contradiction is stated ~4 times).
- Have the preview explicitly state that a chain-history entry **will be added** and that check-in / chase **freshness timestamps remain unchanged**.

**Batch 2 result: PASS**, fixtures preserved exactly. No implementation, architecture or deployment performed this pass. Batch 4, Batch 5 and the security / data-protection release gates remain open.

---

## Batch 4 (auth + connection lifecycle) — COMPLETE + independently DB/code-verified (2026-12-01)

Native run as Emily (emily@hartwellpartners.co.uk) on **22 Elm Rise, Berkhamsted / VM2**, approval `0c092d3f-03d2-48ee-890d-65aa64aa1589` (deployment `8b33ee48`). Sequence: approval minted ~11:15 → discovered in a fresh conversation → independently approved 11:17:25 → **Emily's MCP connection revoked via the admin panel 11:18:05** → execute + read both refused (sign-in-required) → reconnected 11:19:03 → read succeeded; approval remained approved, unexecuted. **No functional or security blockers.**

**Independent verification — all PASS (read-only):**
- **Revocation genuine server-side** — `revokeAllForUser` set `McpOAuthGrant.revokedAt = 2026-12-01 11:18:05` on **all seven** of Emily's then-active connections (connection-specific `revokedAt`, not a `sessionVersion` bump; `User.sessionVersion` unchanged at 2).
- **Revoked connection + credentials cannot regain access** — the revoked grants stay `revokedAt`-set; `exchangeRefreshToken` refuses a revoked connection (`lib/mcp/oauth/db-store.ts:150` `if (g.revokedAt) throw "connection revoked"`), and the per-request route check refuses the access token (`app/api/mcp/route.ts:42-44`).
- **Reconnection = a new connection, not reactivation** — a distinct new grant `cmx4ltkkc0…` was created 11:19:03 with `revokedAt = null`; the revoked rows were never cleared.
- **Refused requests did NOT reach authorised business operations** — the revoked-grant check at `route.ts:42` returns **before** `handleMcpRequest`; `McpIntegrationAudit` for this sale has **zero** confirm_milestone rows (the refused execute never entered the business path), and the read likewise.
- **Exact HTTP/OAuth responses (code-verified):** a revoked connection → **HTTP 401** + `WWW-Authenticate: Bearer resource_metadata="<base>/.well-known/oauth-protected-resource"` + JSON-RPC `-32001 "this MCP connection has been revoked"` — a standards-compliant "re-authenticate" challenge (RFC 9728 protected-resource discovery). This is the "sign-in-required" response the native run saw for both the execute and the read.
- **Original approval approved but never consumed/executed** — `status=approved`, `confirmed_at 11:17:25`, **`executed_at = null`**, `state_version "available@0"`.
- **No idempotency execution record** — 0 keys for `confirm:<sale>:VM2:*`.
- **No milestone completion / authoritative decision** — 0 `MilestoneCompletion` VM2 rows, 0 `EvidencePositionDecision` for VM2.
- **All 14 reminders/chases unchanged** — 7 reminders + 7 chases.
- **No downstream** — 0 confirmation effects, 0 outbound-queue rows, 0 outbound sends.
- **Audit records correct** — revocation durably recorded as `grant.revokedAt`; no spurious execution audit (the refusal happened at the auth layer); per-request 401s are transport-layer (not written to the business audit, by design).

### Approval lifecycle finding — approvals are USER-bound, not connection-bound

**Established behaviour.** `McpApproval` is keyed on `actorUserId` (the user), with no `grantId`/connection column (`prisma/schema.prisma` model `McpApproval`); `list_pending_approvals` discovers by `actorUserId`. So an outstanding approval survives connection revocation and is discoverable + executable through any **new** connection for the **same user** — exactly the Batch-4 observation.

**Implications by event:**
- **Ordinary connection revocation** (admin `revokeConnection`/`revokeAllForUser`, or refresh-replay detection): kills the connection (401), but the user-bound approval survives; after reconnection the same user can discover + execute it.
- **Emergency suspension** (`isMcpSuspended`, global flag): all MCP returns 503 while suspended; the approval survives and is executable once un-suspended (if unexpired). A pause, not an invalidation.
- **User deactivation** (`User.deactivatedAt`): `resolveMcpIdentity`/`isMcpEnabledForUser` refuse (403), and the user can't sign in to the confirm page; the approval row persists but is unexecutable while deactivated.
- **Agency access removal** (user's `agencyId` changes): scope is re-resolved per request; `consumeAndExecute`'s agency/sale binding + restricted-role RLS refuse execution of an out-of-scope sale even if the approval row persists.
- **Subsequent reauthentication** (same user): a new grant re-enables discovery + execution of the still-valid approval (the Batch-4 behaviour).

**Security assessment (not a blocker).** Execution still requires: a live connection, the **bound actor**, the **unchanged sale authority state** (`stateVersion`), an **unexpired** approval, and a **current-permission** re-check at execute (scope + RLS). A revoked connection cannot itself execute. The current behaviour is safe — the gap is a **policy** one versus the founder's preference, not a vulnerability.

**Recommended policy (founder's preference; NOT implemented).** Bind approvals to the originating **connection (`grantId`)**: on explicit admin revocation (and replay-detection revocation) expire/reject that grant's outstanding approvals, so a reconnection requires **fresh approval**; because **refresh rotation keeps the same `grantId`** (only `refreshHash`/`refreshGen` change), legitimate outstanding approvals survive ordinary token refresh. This matches "admin revocation invalidates outstanding approvals; refresh does not" precisely. Deferred to a scoped change (needs a `grantId` column on `McpApproval` + a revocation-time sweep).

### Additional native findings (consolidated with the Batch 3 presentation refinements)

Read-surface / wording refinements (none are defects or blockers):
6. **`get_connection_info` omits the agency display name and user role** — it reports scope but not the agency's name or the caller's role, so the model inferred the agency from the email domain. Add agency name + role.
7. **Environment reads "preview"** (raw `VERCEL_ENV`) rather than a friendly "Staging". Map non-production to "Staging" in `get_connection_info` (mirrors the confirm-page staging pill).
8. **Cross-conversation discovery is thin** — `list_pending_approvals` returns `{ref, action, saleId, status, createdAt, expiresAt}` but **not** the milestone/step, the material consequences, or a recoverable approval link, so the model guessed the milestone wrong. Expose a short display summary + the approval URL.
9. **Approval vs execution deadlines aren't distinguished** — the pending window (`APPROVAL_PENDING_TTL_S` = 15m) and the post-approval execution window (`APPROVAL_EXECUTION_TTL_S` = 5m) are separate; preview/status wording should name both.
10. **Interception wording** should state that a held notification was **not sent** (held/intercepted), never implying delivery.

### Remaining authentication acceptance — what's verified, how

- **401 vs 403 (reconciled, code-verified, `app/api/mcp/route.ts` + `lib/mcp/http/server.ts:156`):** **401** (+ `WWW-Authenticate` resource_metadata) = missing / invalid / expired token **or revoked connection** → re-authenticate. **403** = authenticated but forbidden (audience mismatch; MCP not enabled for the account — deactivation / agency-removal / per-user disable; identity `McpIdentityError` on the express path). **503** = emergency suspension. Internally consistent and OAuth-compliant (a revoked/invalid credential is a 401, not a 403).
- **WWW-Authenticate:** advertised on every 401 as `Bearer resource_metadata="…/.well-known/oauth-protected-resource"` (RFC 9728). Verified in code + earlier live.
- **Refresh rotation + replay:** `exchangeRefreshToken` rotates `refreshHash` + `refreshGen`; an older gen/hash = replay → the whole connection is revoked (`lib/mcp/oauth/db-store.ts:151-154`). Verified by `mcp:auth-verify` (direct flow test) + earlier live (`400 invalid_grant` on replay).
- **Demonstrated natively (Batch 4):** connection revocation → 401 sign-in-required for execute + read; no business reach; reconnection = new connection; approval approved-but-unexecuted survives; cross-conversation discovery.
- **Verified by automated tests:** refresh rotation + replay-revocation, 401/`WWW-Authenticate` semantics, cross-session discovery (`mcp:auth-verify`); approval replay + idempotency exactly-once (`mcp:persist-verify`, `mcp:corr-action-verify`).
- **Not yet verified (noted, not blockers):** a legitimate **refresh retry after a lost response** is currently treated as replay → connection revoked (strict, no grace window) — not natively tested; the **403** paths for mid-session **deactivation** / **agency-removal** and the **503** emergency-suspension path were not exercised in Batch 4 (only connection revocation was).

**Batch 4 result: PASS.** Fixtures preserved exactly; no implementation, architecture or deployment performed. Batch 5, the connection-bound-approval policy change, and the security / data-protection release gates remain open.

---

## FINAL native acceptance + independent verification — Phase 0 COMPLETE (2026-12-01)

Connection-bound approvals, native run as Emily Chen (director, Hartwell & Partners) on **22 Elm Rise, Berkhamsted / VM2**, staging `3f8b4a05`. Original approval `0bdccd1b-…`, replacement `8a82e5a4-…`. **All independent DB checks PASS** (read-only). **Phase 0 staging foundation acceptance is COMPLETE.**

- **Distinct grants** — original approval bound to grant `cmx4ltkkc0…`, replacement to `cmx4pljr60…` (different connections). ✓
- **Original grant remains revoked** — `revokedAt 13:03:17`; replacement grant active (`revokedAt NULL`). ✓
- **Original expired by REVOCATION, not timeout** — stored `status='expired'` (set by the revocation sweep; grant-bound so not the legacy sweep; not rejected), at the 13:03:17 revoke — ~14 minutes before its pending window (13:17:30) would have lapsed. *Nuance (honest):* the original's `confirmed_at` is NULL — the sweep reached it from `proposed` ~47s after creation, i.e. the persisted record shows it was never actually confirmed before revocation; this is stronger than "approved-then-expired" and changes no guarantee. ✓
- **Original never consumed/executed** — `executed_at NULL`, no idempotency key, status `expired`. ✓
- **Pre-approval execution refusal caused no business mutation** — audit shows `13:07:04 attempted→failed "awaiting independent user confirmation"`; only ONE idempotency key, ONE decision and ONE completion exist (all from the 13:08:23 success), so the refused pre-approval attempt mutated nothing. ✓
- **Replacement consumed exactly once** — `status=executed`, `confirmed_at 13:07:44`, `executed_at 13:08:23`; one idempotency key `confirm:<sale>:VM2:8a82e5a4…`. ✓
- **Exactly one completion + one authoritative decision** — `MilestoneCompletion VM2 = complete` (13:08:23, by Emily); `EvidencePositionDecision` seq1 `confirmed/manual`, actor Emily, `approvalRef = 8a82e5a4…`. Sale-wide totals: 1 decision, 1 idempotency key (no duplicate execution). ✓
- **Durable audit correct** — six `confirm_milestone` rows: `13:05:29 failed "approval is expired"` (revoked original), `13:07:04 failed "awaiting confirmation"` (pre-approval replacement), `13:08:23 attempted→completed "confirmed VM2"` (success); no execution audit for the original. ✓
- **Reminder + chase** — VM2 reminder `completed` (13:08), chase `cancelled` (13:08); history preserved. ✓
- **Effects persisted correctly** — the replacement confirmation's `McpConfirmationEffect`: `cc_events = done`, `client_notification = held` ("delivery intercepted"). The buyer notification was **generated and held, not sent**; there is correctly **no** `OutboundEmailQueue`/`OutboundMessage` row (the held effect is the record, not a communication — this distinction is intended, not a defect). ✓
- **No outbound delivery / unrelated mutation / duplicate** — 0 queue, 0 outbound, 1 decision + 1 key total, no other sale changes. ✓

**Ordinary refresh preserving approvals** remains **automated-verified** (`mcp:persist-verify`) and is NOT claimed to have been independently exercised through native Claude.

### Phase 0 status: COMPLETE (staging foundation acceptance) — distinct from production release authorisation

All five native acceptance batches + the connection-bound-approval final pass are complete and independently DB-verified on staging (`3f8b4a05`). This certifies the **staging MCP foundation**; it is **NOT** production release authorisation. The following release gates remain explicitly OPEN and must be cleared before any production enablement:
1. **External-AI data protection / GDPR / customer authorisation** — contractual, processing, retention, transfer requirements. **No live Boardwalk access authorised.**
2. **Wider Law 7 access-scope** finding (`request-survey-recommendation.ts`, non-MCP portal-token boundary).
3. **Non-production ordinary-email interception** backlog (`docs/active/TODO.md`).
4. **Production connection-bound-approval migration** (staging done; prod is a separate authored `migrate deploy` gate).
5. **Proof-of-possession (DPoP/mTLS) refresh-retry** — deferred; strict replay protection retained in the meantime.

Preserved (not built in Phase 0): the professional-intelligence observations (§7), the historical-data limitations, and the synthetic-fixture findings (§2).
