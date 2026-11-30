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

## What this programme will cover at full Phase-0 completion
R2 remainder (property search, current-state duplicate responses, human-readable outputs, permission
terminology, chain representation), R3 (approval-page states: pending/approved/rejected/expired/executed/
identity-mismatch; bound-evidence display; canonical look), R4 (session invalidation, refresh-token retry,
revocation, scoped approval discovery under a new session). Each appends an A/B entry here as it ships.
