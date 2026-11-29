# 25 — Connected Intelligence forward roadmap

**Status:** ROADMAP ONLY — recorded 2026-11-29 at founder instruction. No customer-facing UI,
directory-specific infrastructure, new domains/DNS, or production promotion has begun. Provider
requirements below were verified against official docs (see §7) on 2026-11-29; re-verify before
any architectural commitment, as both programmes are evolving.

Target: a polished, finished product demonstration for **Nick and Jack on 11 December 2026**.

---

## 1. Permanent branded production URLs

Move the connector + authorization server off the Vercel preview alias onto a stable, branded,
CA-TLS HTTPS endpoint — the natural home is a subdomain of `portal.thesalesprogressor.co.uk`
(e.g. `portal.thesalesprogressor.co.uk/api/mcp` with `.well-known/*` at that host, or a dedicated
`connect.`/`mcp.` subdomain). The `resource` audience must equal the exact connector URL, and the
Claude listing slug is permanent — so the hostname is a one-time decision; nail it before any
submission. **No new domain/DNS/CORS/hosting changes yet** — this records the requirement only.

## 2. Connected Intelligence customer settings + onboarding

A first-run, in-product onboarding so a customer can understand and connect Claude themselves
(what it is, what it can see/do, the `sales:read` scope, how to add the connector in Claude
desktop), plus a settings surface to enable/disable their own connection — replacing the
hand-held script.

## 3. Customer-facing connection management + revocation

An agent-app view of the customer's active connection(s) — what's connected, when last used, and
a self-serve disconnect/revoke mirroring the Command-Centre revoke, scoped to the customer's own
connection.

## 4. Canonical authentication + approval experience

Promote the OAuth authorize/consent screen and the `/confirm-action` approval pages from functional
to canonical, branded, accessible surfaces (they are deliberately minimal today). These are the
moments the customer sees Claude asking for access / confirming an action. Includes success,
rejection, expiry and error states (below).

## 5. A complete canonical UI pass + responsive light/dark

Authorisation, approval, success, rejection, expiry and error pages, all responsive, with light and
dark as first-class peers (per the CLAUDE.md quality bar) — not a naive inversion. Follows the
forward TSP Liquid Glass system. **No implementation yet.**

## 6. Provider-specific compatibility testing

Before listing, test the live connector end-to-end against BOTH Claude (desktop + web connectors)
and ChatGPT (Apps SDK), since their transports/auth differ (see §7). Includes a conformance pass on
the `.well-known` flow, PKCE, DCR/CIMD, refresh, and the per-tool annotations each requires.

## 7. Official directory submission — requirements + collateral (verified 2026-11-29)

Both directories accept a remote **Streamable-HTTP + OAuth** MCP server. We already implement the
shared core; the net-new items are mostly ChatGPT-side.

**Already compliant (both):** remote Streamable HTTP over HTTPS; the 401 +
`WWW-Authenticate: resource_metadata` flow; RFC 9728 protected-resource + RFC 8414 AS metadata;
**PKCE S256 enforced**; DCR (RFC 7591); strict RFC 8707 audience binding; refresh rotation + replay
detection; public-client (`token_endpoint_auth_methods_supported: ["none"]`).

**MANDATORY, net-new before listing:**
- **Claude:** per-tool `title` + accurate `readOnlyHint`/`destructiveHint` on EVERY exposed tool
  (the portal blocks submission otherwise); a privacy-policy URL + listing collateral (name,
  description, categories, support contact, icon); allow Anthropic egress `160.79.104.0/21` to BOTH
  the MCP endpoint and the AS (a WAF in front of the IdP breaks the flow); register redirect URI
  `https://claude.ai/api/mcp/auth_callback` + loopback.
- **ChatGPT:** **OpenAI-managed mTLS** (validate the client cert chain + leaf SAN
  `mtls.prod.connectors.openai.com`) — scope this to the OpenAI connection path so it never blocks
  Claude; the plain-text domain-verification file at `/.well-known/openai-apps-challenge`; per-tool
  `readOnlyHint`/`destructiveHint`/`openWorldHint` matching real behaviour; a verified OpenAI org;
  and collateral: website + support + privacy + terms pages, 5 positive / 3 negative test cases, a
  demo video, a reviewer test account.

**RECOMMENDED (not mandatory):**
- **CIMD** client registration in addition to DCR (Anthropic warns DCR spawns a client per
  connection at directory scale; OpenAI *prefers* CIMD) — advertise `client_id_metadata_document_supported`.
- Advertise `offline_access` in `scopes_supported` for Claude's standard refresh path (we issue
  refresh tokens regardless).

**Single provider-independent backend:** build to OAuth 2.1 (satisfies both), expose DCR **and**
CIMD, register both providers' redirect URIs, set all three tool-annotation hints + title on every
tool, host the OpenAI challenge file, and make mTLS validation conditional on the OpenAI path. No
irreconcilable conflict; the one real trap is GLOBAL mTLS enforcement (would lock out Claude).

## 8. Boardwalk authentication + data-plane integration

The deferred Phase 7: extend the realm/issuer seam (already built) so an external progression
business (e.g. Boardwalk) can connect under its own realm, and wire its data plane through the same
restricted-role + RLS model. Design exists in the productionisation plan; not started.

## 9. Production security + release gates

Before any production promotion (Phase 6): the full prod migration set applied staging-first then
prod via `migrate deploy` — the roles + canonical RLS/grants/triggers/view + the OAuth tables
migration + **this change's `20261129120000_mcp_persistence_tables` migration** (the OAuth tables
and the MCP roles/canonical-RLS are NOT yet in prod migration history — all MCP DB state is
staging-only today); secret configuration on prod (`MCP_TOKEN_SECRET`, `MCP_DATABASE_URL`,
delivery policy); kill-switch + revocation + rollback drill; and the production send policy
decision (staging stays intercept throughout). These are acceptance conditions for Phase 6.

## 10. Vercel staging alias — investigation (read-only; no infra change)

**Observed:** the `-git-staging-` alias was pinned to a deployment ~45 days old and did NOT
auto-advance to the two staging-branch builds pushed this session (they built Ready but the branch
alias stayed put). Manually re-pointing it works and sticks. This matches the Vercel Git-integration
/ webhook aliasing flakiness already seen on this project (the master + Cadence webhook notes).
**Recommendation (no action taken):** do not rely on the auto git-branch alias for a stable
connector URL — give the connector a dedicated stable alias / custom domain (which §1 does anyway).
Introducing a new domain/DNS/deployment-infra is explicitly **deferred** pending approval; for now
the alias is manually pinned to the verified build and re-pointed on each staging code deploy.
