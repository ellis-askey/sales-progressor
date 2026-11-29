# 09 — Approval & audit architecture

**Deliverable 7.** How TSP independently verifies approval of sensitive actions (never trusting an AI's "the user approved this"), and the integration audit log. Reuses the existing `AdminAuditLog` + step-up HMAC patterns.

---

## 1. The problem

Claude's per-tool "Needs approval" control (Team/Enterprise) is useful org-side, but **an AI asserting approval is not proof** — a compromised or mistaken model could claim approval that never happened. For higher-risk actions TSP must **independently verify** approval, bound to the exact action.

---

## 2. Approval tiers (which actions need what)

| Action class | Examples | Approval requirement |
|---|---|---|
| **Read** | all `get_*` | none (within scope) |
| **Low-risk write** | `add_sale_note`, `create_task` | none — attributable + auditable + reversible-in-spirit; preview optional |
| **Milestone transition (routine)** | confirm PM13/searches | **preview acknowledgement** — the user is shown the side-effect summary and confirms |
| **Significant transition** | exchange VM19/PM26, completion VM20/PM27 | **TSP-verifiable confirmation** — independently bound; never from a forecast |
| **External communication** | `send_email` | **TSP-verifiable approval** bound to exact payload + recipient + sender |
| **External invite** | `invite_chain_agent` | **TSP-verifiable approval** bound to link + recipient |
| **Deletion / sensitive docs** | — | **blocked** initially |

---

## 3. TSP-verifiable approval token (bound, one-time, expiring)

A sensitive tool call is a **two-step** flow: `propose` → (approval) → `execute`.

1. **`propose`** (or the tool's dry-run): TSP computes the exact effect and mints an **approval token** — a signed record binding **{ actor (verified userId), tenant/agency, saleRef, action, exact payload hash, recipients, state/version, expiry, nonce (one-time) }**. The hash covers the precise bytes that will be acted on (the email subject+body, the milestone+date, the invite target).
2. **Approval surface**: the token is approved either by
   - **(preferred fallback) a secure authenticated TSP confirmation link** — the user clicks through to portal.thesalesprogressor.co.uk (already logged in) and confirms the exact action; **or**
   - Claude's per-tool approval **plus** the TSP token (defence in depth) — but the TSP token is the thing that authorises execution, not the AI's claim.
3. **`execute`**: the tool presents the approval token. TSP **re-validates** at execution time: signature, not-expired, nonce-unused (one-time → mark consumed), **payload hash still matches** the current request, **actor still permitted**, **state/version unchanged** (e.g. recipients/settings not altered since propose — if material, invalidate and require re-approval), **permissions re-checked live**. Only then does the canonical operation run. Replay (reused nonce) → reject + audit.

**Why this defeats the attacks:** the AI cannot forge the signature; a replayed token fails the one-time nonce; a tampered payload fails the hash; a stale approval fails the version check; a privilege change fails the live re-check. "The user approved this" is irrelevant — only a valid, bound, unconsumed TSP token authorises execution.

**Reuse:** the Command-Centre **step-up HMAC** cookie pattern (`middleware.ts` HMAC verify, time-boxed, `crypto.subtle`) and the demo/launch-token HMAC (`timingSafeEqual`) are existing, working precedents for signed, bound, expiring tokens. The approval token is the same family, scoped to a single action.

---

## 4. Integration audit log (separate from property activity)

Property activity (`OutboundMessage` internal notes, the `getAuditLog` aggregator) is **tenant-visible, free-text, mutable** — unsuitable as a tamper-evident record. The MCP integration audit is a **privileged, append-only, outcome-bearing** record, in the same family as `AdminAuditLog`. Keep them **separate** (the codebase already diverts privileged actions out of the agency feed into `adminAuditLog`).

**Proposed `McpAuditLog`** (append-only; modelled on `AdminAuditLog` + the history-table inputs-snapshot discipline):

```
model McpAuditLog {
  id, occurredAt,
  correlationId,                 // request id (NEW infra — none exists today)
  actorUserId, agencyId,         // server-derived, never client-supplied
  integration,                   // "claude" | provider id — the verified connection
  tool, toolVersion,
  inputsRedacted  Json,          // minimised/redacted inputs
  authzOutcome,                  // "allowed" | "denied:scope" | "denied:privilege" | "denied:revoked" | ...
  approvalRef?,                  // the consumed approval token id, if required
  beforeValue? Json, afterValue? Json,
  recipients? Json,              // structured, for sends/invites
  executionResult,               // "ok" | "failed:<code>" | "unknown"
  reconciliationResult?,         // for sends: delivered/bounced/unknown (from the webhook)
  ipHint?, tokenId?
}
```

Fields the playbook requires, mapped: actor ✓, agency ✓, verified integration ✓ (new column), action/record ✓ (`tool`+`afterValue`), authz outcome ✓ (new enum), timestamp ✓, request id ✓ (new `correlationId` + new gateway infra to generate it), before/after ✓, approval ✓ (`approvalRef`), recipients ✓ (structured), execution/reconciliation result ✓ (new; `JobRun`-style pattern exists to copy).

**Append-only enforcement:** reuse the `AdminAuditLog` ESLint no-mutation rule, **and** (unlike today, where the DB `REVOKE` is only specified) apply the DB-level `REVOKE UPDATE, DELETE` for genuine tamper-evidence. This is one of the few places the audit genuinely needs the DB guarantee.

**What is audited:** every tool call (reads included — "who read what"), denied attempts, before/after on writes, outbound recipients + results, approvals consumed, and suspicious/abusive patterns. **Scope + redact** PII in `inputsRedacted`; set a **retention limit** (avoid unnecessary copies of personal data). Keep ordinary property activity readable and separate.

**Honest limit (playbook):** TSP can only audit requests that reach TSP — not Claude's full chat, nor a separate Outlook connector's actions.

---

## 5. Agency + individual controls surface (Phase 07)

A new **agency integration settings** area (reuse existing settings UI patterns): connection status; allowed tool families (read / notes+tasks / comms / invites); sensitive docs blocked by default; **immediate revocation / disable** (bumps the revocation counter → next call fails closed); and a per-integration **audit view** (reusing the Command-Centre `AuditView` pattern, scoped + redacted). Individual staff permissions apply underneath; TSP enforces the stricter of the two (doc 04 §7).

---

## 6. What exists vs what must be built

| Piece | Exists | Build | If not built |
|---|---|---|---|
| Signed, bound, expiring token | step-up HMAC, demo/launch tokens | the per-action approval token (propose/execute) | AI assertion becomes the only "approval" — unacceptable for sends/exchange |
| Append-only audit store | `AdminAuditLog` + ESLint rule | `McpAuditLog` + the integration/outcome fields + **applied** DB REVOKE | no tamper-evident integration record |
| Correlation ids | none | gateway-generated request id | cannot trace a tool call across gateway↔TSP↔webhook |
| Revocation (immediate) | `sessionVersion` (fail-open) | fail-closed MCP revocation check | revoked access lingers |
| Agency controls + audit view | settings + `AuditView` patterns | the MCP settings + scoped audit surface | directors can't govern or revoke the integration |
