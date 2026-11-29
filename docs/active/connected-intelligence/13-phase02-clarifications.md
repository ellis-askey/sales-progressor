# 13 — Phase 02 clarifications & recorded provisional decisions

Answers the founder's follow-up questions (2026-11-28) on items 2–5, and records the provisional decisions. **All design; nothing approved for build.** Primary Phase-02 gate output remains [`PB-security-investigation.md`](PB-security-investigation.md) (do that first).

---

## Item 2 — Demonstrating genuine DB-level isolation for the MCP restricted role

You correctly identified the crux: a restricted role gives **zero** isolation if MCP-path queries silently run on the **privileged global Prisma connection**. Today there is one global `prisma` singleton (privileged `DATABASE_URL` role) that the canonical services import directly. So the hard design question is **how every DB query on the MCP path is bound to the restricted role end-to-end.**

### 2.1 The fallback risk, stated plainly
If an MCP tool calls a canonical service and that service does `import { prisma } from "@/lib/prisma"`, the query runs as the **privileged** role — the restricted role is bypassed and isolation is fictional. **A single service reaching for the global singleton defeats the entire backstop.** This must be made structurally impossible, not merely intended.

### 2.2 How the restricted role is actually used (the binding)
Two enforced mechanisms, together:

1. **Injected client, never the global import, on the MCP path.** Many canonical cores already accept an optional client (e.g. `completeMilestone(input, tx?)`). The design rule: **every MCP-reachable canonical operation takes an explicit `db` (Prisma client) argument**, and the MCP gateway passes an **MCP-bound Prisma client** constructed with the **restricted role's own connection string** (the `datasources` override pattern already used in `lib/prisma.ts`). The UI path keeps passing the privileged client, unchanged.
2. **Mechanical enforcement (so a human can't regress it):**
   - An **ESLint boundary rule**: modules on the MCP-reachable path **may not** `import { prisma }` / `commandDb` — they must use the injected `db`. (Same category as the existing Law-8 commandDb import rule.)
   - A **negative integration test** that is the actual proof: run each MCP tool as Agency-A against an Agency-B resource **with the restricted role**, and assert the database itself returns zero rows / permission-denied — not merely that the app-layer guard returned empty. If the query ever succeeds (because it fell back to the privileged client), the test fails. **This test is the demonstration** — isolation is proven by DB refusal under the restricted role, not by code reading.

### 2.3 The tension with "reuse canonical services", and how it resolves
There is a real tension: the rich canonical services are written against the privileged client. Resolution, staged by risk:
- **Reads (the first pilot surface):** either (a) the read services take the injected restricted client, or (b) **Option C** (doc 05) — the restricted role has **no table grants at all**, only `EXECUTE` on a small set of scope-safe `SECURITY DEFINER` functions / views. With (b), even a mistaken global-`prisma` import can't help an attacker, because the restricted role physically cannot `SELECT` a table. (b) is the stronger guarantee and composes with "no generic SQL". Cost: the read tools call those functions rather than the full Prisma services — acceptable for reads, whose shapes are simple.
- **Writes:** writes run through the privileged client's canonical cores (they must, to fire all side effects) **but gated by the app-layer scope + the TSP-verifiable approval** (doc 09). The restricted role is a **read backstop**; writes rely on the app-layer + approval model, which is appropriate because writes are already preview+approve+audit. We do **not** claim DB-level isolation for writes in the first pilot; we claim it for reads (where mass-exfiltration risk lives) and document the write posture honestly.

### 2.4 The other factors you named
- **Permissive policies:** the `USING(true)` policies must **not** apply to the restricted role's tables — either the restricted role uses deny-by-default policies keyed to a transaction-local GUC, or (Option C) has no table grants at all. The existing permissive policies stay on the app role's path untouched.
- **Role inheritance:** the restricted role **must not be a member of** any broader role (not `authenticated`, not `postgres`); `NOINHERIT`; minimal explicit grants only. Verified by the §3-C/E checks in P-B before trusting it.
- **Transaction-scoped identity:** if RLS-with-GUC is used (not the functions approach), set context with the **transaction-local** `set_config(..., TRUE)` inside `$transaction` — the existing safe pattern (`lib/prisma-rls.ts`), which does **not** leak across pgbouncer transaction-mode clients. No session-level `SET`.
- **Pooled connections:** the restricted role needs its **own** pooled connection (separate client/URL). It adds to the 200-client ceiling but MCP is low-volume.
- **Background jobs / webhooks / crons:** stay on the **privileged** role — they are **not** MCP and must not be constrained by MCP policies.
- **Shared chains:** the restricted role's policies/functions **must** permit the legitimate cross-agency shared-chain reads (the obsolete dormant policies do **not** — a reason not to reuse them). This is explicitly designed into the function/policy set and covered by the shared-chain isolation tests (doc 11 §3-A).

### 2.5 Connection / cost at current / 10× / 100×
Separate, bounded, low-volume restricted-role pool (MCP steady-state is ~1 req/sec at 100 staff):

| Tier | Staff | Restricted-role connections (bounded) | Incremental infra |
|---|---|---|---|
| Pilot | 10 | ~2–3 | none beyond the connection budget |
| 10× | 100 | ~4–8 | none |
| 100× | 1,000 | ~10–20 (capped by rate limits + gateway concurrency) | must sit within the (pending) raised pooler ceiling |

No new service, no new vendor — a second connection string + a small pool. The only dependency is that the pooler ceiling raise (already pending, independent) lands before the live pilot scales. **Cost is the connection budget, not new spend.**

**Honest bottom line:** the restricted role is genuine isolation **only** with 2.2's injection + ESLint boundary + the DB-refusal integration test; Option C (no table grants, functions only) makes it robust even against a coding mistake and is the recommended shape for the read surface. This is provable, and the proof is the negative test, not an assertion.

---

## Item 3 — Authentication: corrected recommendation (use maintained libraries, don't hand-roll)

You are right that **NextAuth login ≠ a complete OAuth 2.1 authorisation server**, and that we should not build bespoke security. Corrected recommendation:

### 3.1 Spec has moved — verify at build
The MCP authorization spec advanced to **revision 2026-07-28**, which **deprecates Dynamic Client Registration (DCR) in favour of Client ID Metadata Documents (CIMD)**; client registration order is now **pre-registered → CIMD → DCR → manual**. (Phase-01 referenced the 2025-06-18 spec — this is exactly the "re-verify at implementation time" caveat.) Confirm the then-current revision when building.

### 3.2 Recommended shape: a maintained AS that **federates** user auth to our existing login
- **Do not** hand-roll token issuance / JWKS / DCR / CIMD. Use a **maintained OAuth 2.1 AS**:
  - **Self-hosted, no vendor data:** `workers-oauth-provider` (Cloudflare's official OAuth provider library — a natural fit if the gateway is a Worker, doc 10) or **Ory Hydra** (mature self-hosted OAuth2/OIDC). Maintenance = we run/upgrade it; no third-party processes customer identity.
  - **Managed, purpose-built for MCP:** **Stytch Connected Apps** or **Scalekit** (both explicitly target MCP OAuth with CIMD/DCR), or Auth0/WorkOS. Maintenance = vendor; **requires a DPA + subprocessor assessment** (feeds the privacy gate).
- **User authentication is delegated to the existing NextAuth login.** The AS's "authenticate the user" step redirects to `portal.thesalesprogressor.co.uk`, the user logs in as normal, and the AS issues a token whose subject is that TSP user. We reuse our login; we do **not** reimplement it or the OAuth crypto.
- **Resource-server side:** use the MCP SDK's maintained token-verification helpers (audience/issuer/expiry/scope validation per doc 04), not bespoke JWT code.

### 3.3 What this gives / costs / implies
- **Compatibility:** provider-independent (any OAuth 2.1 MCP client); reuses our login; honours CIMD ordering.
- **Maintenance responsibility:** self-hosted (Workers-provider/Hydra) = our ops, no vendor data; managed = vendor maintains OAuth, we maintain the NextAuth federation + resource-server glue + a DPA.
- **Security implications:** no hand-rolled security; token audience-binding + no-passthrough still enforced by us at the gateway (doc 04). The AS choice does **not** change the privilege-floor or server-side scope derivation.
- **Before requesting build approval:** confirm the specific AS (Workers-provider vs Hydra vs managed) against then-current MCP spec + Claude connector support, and — if managed — the DPA. This is a Phase-02→03 decision, not approved now.

**Provisional decision:** TSP-federated OAuth using a **maintained AS library/service** (lead candidate: `workers-oauth-provider` if the gateway is a Cloudflare Worker; Ory Hydra or a managed MCP-OAuth vendor as alternatives), **not** a bespoke AS on top of NextAuth. ADR-002 updated.

---

## Item 4 — Milestone & communication semantics

### 4.1 The backfill push-guard (what the ADR-007 change actually is)
- **What it is:** `sendMilestoneConfirmationNotifications` (the canonical helper) **suppresses the client push notification when the milestone is a backfill** — i.e. its recorded event date is in the **past** (a migrated or retrospectively-entered milestone). The inline `after()` copy in `confirmMilestoneAction` **lacks** this guard (per the Phase-02 trace, `lib/services/milestone-confirm-notify.ts:99-110` — exact lines to confirm at build).
- **Who it affects:** recipients (buyer/seller) of a milestone confirmed with a **past** date — overwhelmingly the **migration / backfill** scenario (e.g. Boardwalk **Migrate Sale** importing a sale's historical milestones), or a progressor recording a step that happened days ago.
- **Why it's necessary:** a backfilled, already-past milestone should **not** fire a real-time "your searches are back / congratulations" **push** as if it just happened — that is confusing and wrong for a historical event. The helper already handles this correctly; the inline UI copy does not, so confirming a past-dated milestone through the Steps tab today can push a stale alert.
- **Scope of the change:** adopting the helper makes the **UI confirm path gain the push suppression for past-dated milestones only.** It is effectively a **bug fix**, not a new behaviour. **It does not change anything for normal, current-dated confirms**, and it does not alter emails (the existing staleness gate already governs backfill emails). The full notification matrix is unchanged.
- **Ask:** approve unifying both paths onto `sendMilestoneConfirmationNotifications` (so UI + MCP share one implementation), accepting this single, correct push-suppression delta on past-dated confirms.

### 4.2 Acceptance vs sending vs delivery vs failure vs unknown (precise definitions)
| State | Definition | Source |
|---|---|---|
| **Accepted** | the provider API returned 2xx for the send request | SendGrid 202 / Graph 202 — **not** delivered |
| **Sent (dispatched)** | we recorded the send was handed to the provider | `OutboundEmailQueue.sentAt` set |
| **Delivered** | the recipient's mail server accepted the message | **SendGrid webhook `delivered` only** |
| **Failed** | bounce / blocked / dropped / transport error | SendGrid webhook or a caught send error |
| **Unknown** | accepted, but no delivery signal — notably **every Graph send** (202, no id, no delivery webhook), or a SendGrid send whose webhook hasn't arrived | absence of a delivery/failure event |

**Key constraint you raised:** Graph **cannot** provide delivery evidence. So the design must never *require* delivery evidence to **send** a communication — only, at most, to **optimise** it.

### 4.3 The short-notification rule is fail-safe (cannot wrongly suppress)

> **Superseded 2026-11-28 by [`15-provider-independent-coverage.md`](15-provider-independent-coverage.md).** The founder correctly rejected the SendGrid-only delivery bar (it would make Boardwalk's Graph sends always fall back to full). The short rule now triggers on **confirmed sending** — provider-independent, via the existing Outlook Sent-Items ingestion (Graph/SMTP) or the SendGrid webhook — not on delivery. A Graph 202 alone is still "accepted", never "sent-confirmed". The fail-safe default-to-full principle below is unchanged.
- **The FULL template is the default and is always the fallback.** A milestone email is **only ever downgraded to SHORT on positive evidence** that the recipient already received the bespoke MCP update — i.e. `MilestoneCommCoverage.deliveredAt` is set (SendGrid `delivered`). 
- Therefore:
  - **Unknown delivery → stays FULL.** A bespoke MCP send via **Graph** (always "unknown") → coverage is **not** marked delivered → the milestone email is sent **FULL**. No wrongful suppression; the cost is only that Graph-delivered bespoke updates also get the full milestone email (belt-and-braces — safe).
  - **Confirmed delivered (SendGrid) + settings permit → SHORT** for that recipient only.
  - **Failed/bounced → FULL** (and the next touch too).
- **This never requires delivery evidence our transport can't provide to DELIVER the update** — full is sent regardless; delivery evidence is required *only to shorten*. The rule is biased toward **over-communicating** (full), never under-communicating. Existing non-MCP users never have bespoke coverage, so they **always** get full — zero change for them.
- Short is thus a **SendGrid-path optimisation**; Graph/unknown always get full. This is the conservative, correct reading of the playbook's "never send the same update twice" — "never send twice" yields to "never fail to inform" whenever delivery is unproven.

**Provisional decisions recorded:** ADR-007 provisionally approved pending your nod on §4.1; the short-rule's **require-delivered-to-shorten, default-full** semantics are the committed interpretation (doc 08 updated to make "positive delivery evidence = SendGrid `delivered`" explicit).

---

## Item 5 — Tool scope (recorded)
- `create_task` initially = agent-app **`ManualTask`** only (not Boardwalk To Do).
- `prepare_email` = **load relevant context** for Claude to draft bespoke communications (no TSP-side drafting; no Law-8 Command-Centre drafting import).
- Broader functionality deferred to later packages.

---

## Status of provisional decisions (for the ADR register)
| ADR | Decision | New status |
|---|---|---|
| ADR-002 | OAuth: **maintained AS federating to NextAuth** (not bespoke) | PROVISIONAL-AGREED (verify AS choice + spec revision at build) |
| ADR-005 | MCP-only restricted role over full-RLS | PROVISIONAL-AGREED; **isolation to be proven by the DB-refusal test (2.2)**; Option C favoured for reads |
| ADR-007 | Unify milestone notifications | PROVISIONAL-AGREED pending the §4.1 push-guard nod |
| Tool scope | `create_task`=ManualTask; `prepare_email`=context-load | AGREED |
| P-B | security investigation | **AUTHORISED (read-only); awaiting live-check results** |
