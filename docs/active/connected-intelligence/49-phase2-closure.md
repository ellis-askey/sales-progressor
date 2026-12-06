# Phase 2 — closure & acceptance record

**Functionally accepted and closed (2026-12-06), subject to the documented limitations — principally the mandatory ordinary-app (HTTP/UI) running-application regression (doc 41 §8.5), which was never safely runnable and remains outstanding.** Deployed to **staging only** (Phase-2 commits are ancestors of the current staging HEAD `cc7ad7f7` / deployment `salesprogressor-g0l93czp2`). No production change and no new production-release authorisation. This record is authoritative for what Phase 2 (doc-29 Part 8: *Daily operational functionality*) shipped and how it was verified.

> Written retrospectively (2026-12-06). Phase 2 was implemented, natively acceptance-tested and independently DB-verified earlier; it never received a formal closure doc analogous to 34/39/48. This closes that governance gap. **Phase 3's acceptance does not close Phase 2's verification requirements** — the assessment below is on Phase 2's own evidence.

> Numbering: doc-29 Part 8 (Phase 2 = Daily operational functionality), consistent with docs 41/42/43/48.

Verification classes: **(a)** native EXECUTED + read-back · **(b)** native EXECUTED + independent DB-verified · **(c)** PREVIEW-only accepted (approval minted, not executed) · **(d)** integration / canonical-harness verified · **(e)** implemented, not verified at the stated level.

---

## 1. Scope reconciliation (every planned capability accounted for)

Reconciled against `41-phase2-plan.md` (scope + §8.5 regression gate), `42-phase2-batch2a-baseline.md`, `43-phase2-implementation-report.md`. Net surface: **7 new write variants across 3 families + 1 extension + 1 Acceptance-A read** (`get_automation_state`); authoritative registered-tool count **56** (48 at Phase-1 close + 7 + 1). Record-vs-send split throughout: internal record = **class D** (no approval), external send / client-relied-upon change = **class C** (bound single-use approval, server re-validate, staging intercept → reported *held*).

### Batch 2A — Chase + task
| Capability (tool / action) | Tier | Status |
|---|---|---|
| `manage_chase` record / snooze / wake / escalate / hold_lane / pause+resume (file, party, contact) | D | **(b)** — Acceptance A (14 Vendor Lane, Emily): chase counts/timestamps, escalation state+attribution, 14 `McpIntegrationAudit` rows, all `sentAt` null (no delivery), no cross-tenant write, no milestone advanced; 19/19 then 11/11 DB checks. Pause/resume symmetry + blast-radius isolation **(d)** in harness. |
| `manage_chase chase_now` | C | **(b)/(d)** — class-C approval machinery (unapproved/approved/replay/stale) harness-verified; external send held under intercept. |
| `manage_task` assign / reassign / reopen | D | **(b)/(d)** — Acceptance A + assignee-eligibility proofs (same-agency active permitted; cross-agency / deactivated / non-teammate refused). |

### Batch 2B — Enquiry
| Capability | Tier | Status |
|---|---|---|
| `manage_enquiry` log_movement / touch / record_chase / set_expected / pack_hold | D | **(b)** — closure native run (staging `abe75d77`): movement/hold DB-verified; no external delivery. |
| `manage_enquiry chase_now` | C | **(b)** — closure "Chase" fixture: new enquiry-chase `status:queued`, `sentAt` NULL, `internetMessageId` NULL (held — validates the delivery-honesty fix end-to-end); SolicitorChaseState hold; no duplicates. (Acceptance B had left this approval `proposed`/unexecuted; closure run executed it.) |
| `manage_enquiry raise` (PM14) / `satisfy` (PM20→VM21) | C | **(b)** — closure "Rise" fixture: PM14+VM10 complete (counterpart same instant), PM20+VM21 complete, PM21 available, tracker opened then closed, 0 external delivery. |

### Batch 2C — Checkpoint (all class C)
| Capability | Status |
|---|---|
| `manage_checkpoint` create / confirm / nudge / archive | **(b)** — closure "Court" fixture: C1 confirmed, C2 confirmed + nudged (`lastNudgedAt`), C3 created then archived; 0 outstanding blocking checkpoints; VM18/PM25 correctly still locked by milestone prereqs; all 7 checkpoint approvals `executed`; no external delivery. Gate lock/unlock co-commits atomically in the restricted tx. |

### Explicitly deferred out of Phase 2 (recorded in roadmap doc 29 Part 8)
Task **removal** (no native soft-delete — `ManualTaskStatus`={open,done}; hard-delete never exposed; needs a schema change); chase **edit-next-send / skip / reset** + **batch variants** (snooze-all / mark-all / advance-many); checkpoint **un-confirm**; enquiry **set-outstanding-note**; **WhatsApp possible-promise** promote/dismiss; optional `release_lane`. Phase 3 items (sale creation, contact/solicitor edits, file-owner assign, chain structure) and Phase 4 items (milestone reverse/undo, booking, file status/relist/withdraw) explicitly out of scope.

**Reconciliation result: no planned Phase-2 capability is unaccounted for** — every family is native-verified (a/b), harness-verified (d), or explicitly deferred.

---

## 2. Final acceptance position (evidence established)

- **Automated harness** (`mcp:canonical-verify`, embedded-postgres, real schema + RLS + restricted role): **206 pass / 0 fail**. Covers every write variant — restricted-role permit-in-scope / refuse-cross-tenant / refuse-no-context; idempotency; pause/resume symmetry + isolation; assignee eligibility; enquiry court-flip + echo-held; class-C machinery (unapproved/approved/replay/stale); exchange-gate write grants. Negative privilege proofs executed: no DELETE on `FOR ALL` grants; `OutboundMessage` INSERT-only; `Contact` UPDATE column-limited (name refused); teammate RLS exposes rows not columns (password SELECT refused). Phase-1 10,504-file scale sweep still passes. Companion suites `mcp:corr-action-verify` + `mcp:persist-verify` all pass.
- **Native acceptance (executed, three passes).** Acceptance A (chase/task, DB-verified 19/19 + 11/11); Acceptance B (enquiry internal ops, 8/8 — two sends left `proposed`/unexecuted at that point); **Closure run (staging `abe75d77`)** — rise/chase/court fixtures all executed and independently DB-verified (read-only, staging `etidawkbqctarmsdjoxp`); no approvals left pending; zero external delivery across all three.
- **Jest / type.** Full `jest` 1981 pass (15 pre-existing failures reproduce at baseline, unrelated); `mcp:confirm-jest` 51/54 (3 pre-existing); `response-accuracy.test.ts` 18 pass; `tsc --noEmit` clean throughout.
- **Preview-only / native-only by design.** The class-C *approved-execute* step (actual intercepted enquiry send, confirmed checkpoint gate open/hold + bell/nudge push) is native-only — the handlers import server-only/app-client modules the node harness cannot run; the shared approval machinery + write grants ARE automated. The PM20/VM21 enquiry-loop preview consequence + enquiry-chase approval-page completeness are code-verified; full automated coverage needs a complete enquiry-chase fixture (flagged, not silently skipped).
- **Permissions / isolation / safeguards.** Restricted-role grants are SELECT + INSERT/UPDATE, **never DELETE**, column-minimised, parent-tx-visible `WITH CHECK`; cross-tenant / cross-agency / no-context all refused; delivery intercepted on staging and reported held (never "delivered"); class-C approvals bind recipient/CC/sender/court + payload hash in `stateVersion` and refuse on drift.

Distinguish execution from preview: the three native passes above are **executions** with DB read-back; the HTTP/UI layer was **not** exercised (§4).

---

## 3. Outstanding limitations register (Phase 2)

Each: **impact · evidence · release-blocker? · when to address.**

1. **Ordinary-app (HTTP/UI) running-application regression — NOT RUN (the mandatory §8.5 gate).** Phase 2 did behaviour-preserving extract-service-from-action refactors; doc 41 §8.5 requires an ordinary-UI regression proving the shipped app path is unchanged, and doc 43 calls it "a gating item for phase closure." It "could NOT be safely exercised in this session" (no safe local app+DB — local `.env` points at the staging pooler; the ordinary app's email/push is not behind the MCP intercept, so driving UI write-flows against staging risks real sends/mutation). *Impact:* the UI-surface regression for the refactored chase/enquiry/checkpoint/task paths is unverified. *Mitigation on record:* the I-1B `db = prisma` injectable contract means the UI path calls the same canonical services byte-identically; 206 harness + 1981 jest + tsc all pass; extractions are delegation-only. *Blocker:* **not for functional acceptance** (canonical logic verified at integration + native level); **yes for production readiness** — carried as an open gate. *Address:* run on a safe running candidate (the reusable isolated harness built in Phase 3, `scripts/e2e-isolated.mjs` / `local-acceptance-serve.ts`, now makes this feasible without the dev-server lock).
2. **Native re-spot-check of the closure response-accuracy corrections — not independently recorded.** Phase 2's closure response-accuracy corrections (`lib/mcp/response-accuracy.ts`, confirm_milestone + manage_checkpoint wording) are deployed (ancestors of `cc7ad7f7`) and unit-covered (`response-accuracy.test.ts` 18 pass), but a targeted native re-spot-check of the corrected wording post-deploy is not separately logged. *Blocker:* **No.** *Address:* fold into the next native pass.
3. **Counterpart completions carry no direct `approvalRef` FK.** VM10/VM21 complete via `completeMilestone` reflection; attributable by same-actor + same-transaction + same-instant + `AUTO_COUNTERPART_OF`, not a foreign key. *Impact:* minor attribution indirection. *Blocker:* **No.** *Address:* reported, not redesigned.
4. **Enquiry chase send has no durable-queue crash recovery mid-send.** This is **canonical parity** with the UI manual solicitor chase (solicitor recipients don't fit the client-contact queue); a queue is new infra (out of scope). Double-send / false-advance are prevented by the single-use approval. *Blocker:* **No.**
5. **Historical-data reconciliation — PROPOSED, NOT executed** (separate authorisation): stale PM20 `locked` rows where PM14 complete (root-caused to 2026-08-18 fixture seeding, not a defect); 10 retired-code `ReminderRule` rows to archive (0 active logs); 1,180 historical retired `MilestoneCompletion` rows to PRESERVE (inert, weight 0). *Blocker:* **No** (data hygiene, not correctness).
6. **PM14-confirmation lacks a fixture** (PM14 already complete on every Enquiry Court sale) and **PM2 reminder never regenerates on staging** (Vercel cron runs prod-only; `get_sale_tasks.awaitingChaseRegeneration` reports it accurately). *Blocker:* **No** — environmental / fixture gaps.
7. **Deferred functionality** (per §1) — task removal, chase edit/skip/reset + batch, checkpoint un-confirm, enquiry outstanding-note, WhatsApp possible-promise, release_lane, per-task unassign. *Blocker:* **No** — explicit plan decisions.
8. **Prepared-not-applied staging RLS at report time.** `staging_mcp_consolidated.generated.sql` (solicitor-discovery + the Phase-2 grants) was idempotent-prepared; it has since been applied as part of the deployed chain. *Blocker:* **No** (reconciled).

**Release-blocker summary:** none blocks *functional* acceptance; the **§8.5 UI running-app regression is a genuine mandatory gate that remains unmet** and is carried explicitly as an open production-readiness condition (not passed by assertion). Cross-phase production-release gates (security/GDPR/approval-migration) are inherited — §5.

---

## 4. Deployment & testing position

- **Build / correction commits (on `staging`, now deployed as ancestors of `cc7ad7f7`).** `acec2710` chase/task injectable refactor · `f49bf2ac` manage_chase + manage_task · `033e5314` task-assign eligibility + privilege proofs · `e35964a1` enquiry tracker injectable · `eabd1bde` manage_enquiry · `067c1548` sendEnquiryChase extract · `9bb82c4a` enquiry chase send (C) · `176bc10d` checkpoints injectable · `3ee5e772` manage_checkpoint (C) · `f2184b51` report (doc 43) · `3f6cd8f6` pre-deployment hardening · `35322158` solicitor-discovery RLS + reader · `06af3a1d` regression · `d7f56672` relist/reset `RETIRED_ENQUIRY_CODES` filter · closure response-accuracy corrections. Cross-session `ddbd2f1c` (solicitor CC variation) preserved.
- **Deployment references.** Native runs referenced intermediate staging builds `17bc26c6`, `4f0c7ef1`, `abe75d77` (closure); the `EnquiryRaiseChase` grant + the consolidated RLS were applied. The whole Phase-2 chain is now served by the current staging deployment (`cc7ad7f7` / `salesprogressor-g0l93czp2`). MCP stayed **dark-by-default**, `mcpDeliveryMode` forced **intercept** on non-prod; **no schema change and no new env var** anywhere in Phase 2.
- **Native acceptance:** three executed passes + independent DB verification (§2). **Automated/integration:** 206 harness + companion suites + 1981 jest + tsc clean. **Ordinary-app browser/UI regression:** **NOT run** (§3 #1) — no claim of a green UI regression or exhaustive coverage.
- **Environmental limitations:** staging always intercepts delivery (production-live send unverifiable there); node harness cannot run tool handlers end-to-end (class-C execute is native-only); staging DB read-only via the session pooler; staging cron is prod-only (PM2 regen).

**No claim of exhaustive regression coverage or a green UI suite is made.**

---

## 5. Formal sign-off & release boundaries

**Decision (2026-12-06): Phase 2 is accepted and closed *functionally*, subject to §3 — explicitly the unmet §8.5 UI running-application regression.**

- **Implementation completion — DONE** (7 write variants + extension + the read; no open implementation blocker).
- **Functional acceptance — GRANTED (this record), subject to §3.** Granted on the strength of 206 harness checks + three executed native passes with independent DB verification; the one mandatory gate not satisfied (§8.5 UI regression) is identified explicitly rather than passed by assertion.
- **Verification coverage — SUBSTANTIAL at the service/native layer; INCOMPLETE at the HTTP/UI layer** (§8.5 regression outstanding; a native re-spot-check of the corrected wording pending).
- **Staging deployment — DONE** (Phase-2 chain served by `cc7ad7f7` / `g0l93czp2`), delivery intercepted.
- **Production release authorisation — NOT GRANTED.** Does not waive any security/privacy/compliance gate. Inherited open production-release gates (carried from doc 34 §8 + `SECURITY-FINDINGS.md`): the access-scope-coverage finding, GDPR/DP gate, connection-bound-approval production migration + token-refresh-retry hardening, non-prod email-interception backlog. **Phase 2-specific production precondition:** complete the §8.5 UI running-application regression.

**Operational notes (recorded, not actioned here):** no Phase-2-specific test credentials/fixtures requiring cleanup beyond the shared MCP staging fixtures already noted in doc 48 §5; the historical-data reconciliation in §3 #5 remains proposed/unexecuted pending separate authorisation.

---

## 6. Carried forward

- To **Phase 3** (now functionally closed, doc 48): file-ownership / progressor assignment, contact/solicitor edits, sale creation, chain structure — all delivered in Phase 3.
- To **production readiness** (Phase 6 / release gate): the §8.5 UI running-application regression for the Phase-2 refactored paths; the inherited security/GDPR/approval-migration gates.
- The reusable isolated testing infrastructure built during Phase 3 (`scripts/e2e-isolated.mjs`, `local-acceptance-serve.ts`) is the recommended vehicle for the outstanding §8.5 regression.

---

*Phase/roadmap status: `29-mcp-capability-roadmap.md` Part 8. Predecessor records: `41-phase2-plan.md`, `42-phase2-batch2a-baseline.md`, `43-phase2-implementation-report.md`. Security gates: `SECURITY-FINDINGS.md`.*
