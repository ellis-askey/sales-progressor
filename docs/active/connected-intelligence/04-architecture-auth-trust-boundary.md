# 04 — Architecture, authentication & the trust boundary

**Deliverables 1 + 2.** How authenticated MCP requests securely reach TSP's services, and the complete trust boundary between the OAuth authorisation server, the MCP gateway, and the TSP application. Everything here is **proposed design for review** — not approved for build.

Non-negotiables honoured throughout: server-derived identity/agency/permissions; no client-supplied ids; no shared admin credentials; no token passthrough; no fabricated browser sessions; **founder/superadmin/platform/privileged scope unreachable via MCP**; existing TSP functionality unaffected; one canonical implementation per action.

---

## 1. The three components and the trust boundary

```
                            ┌─────────────────────────────────────────────┐
   Claude (Anthropic cloud) │  TRUST BOUNDARY — nothing inside is trusted  │
   ───────────────────────► │  until TSP has verified it server-side       │
   Bearer <access token>    └─────────────────────────────────────────────┘
        │
        │ HTTPS (Streamable HTTP, MCP 2025-06-18)   [A] Transport + token presence
        ▼
   ┌──────────────────────────────────────────────────────────────┐
   │  MCP GATEWAY  (stateless; NO direct DB connection)            │
   │  • OAuth 2.1 Resource Server: validate token (sig, iss, aud,  │  [B] Identity gate
   │    exp, scope, revocation) — RFC 9728 / 8414 / 8707           │
   │  • Resolve server-side: userId → role, agencyId,              │
   │    progressionBusinessId, canViewAllFiles  (NEVER from Claude)│  [C] Scope derivation
   │  • Reject privileged scope (all/platform/superadmin/hybrid)   │  [D] Privilege floor
   │  • Rate limit (user / agency / global); audit every call      │  [E] Abuse + audit
   │  • Map tool → ONE canonical TSP operation                     │
   └───────────────────────────────┬──────────────────────────────┘
                                    │ signed internal call (mint a scoped
                                    │ server context — NOT a browser session)
                                    ▼
   ┌──────────────────────────────────────────────────────────────┐
   │  TSP APPLICATION (existing Next.js app on Vercel)            │
   │  • Canonical operations (lib/services/* + *Canonical cores)  │  [F] Business rules
   │  • getAccessScope(ctx) → scopeOwnershipWhere / scope*Where    │  [G] Tenant isolation
   │  • Prisma → Supabase (unchanged pooled client)               │
   │  • (future) MCP-restricted DB role = defence-in-depth (doc 05)│  [H] DB backstop
   └──────────────────────────────────────────────────────────────┘
```

**Trust boundary statement.** Everything to the left of the gateway is untrusted: Claude's chat, the user's typed intent, any ids or agency names the model emits, and the *content of ingested emails/documents* (treated as data, never instructions). Trust begins only at **[B]**, where the gateway cryptographically validates the OAuth token, and is *fully established* only at **[C]**, where identity → tenant scope is derived **server-side from TSP's own records keyed by the token's verified subject**. The gateway never accepts an `agencyId`, `userId`, `role`, or scope from the request body.

**Where each playbook guarantee is enforced:**
- "TSP decides the scope, never the AI" → **[C]**.
- "Founder/privileged scope unreachable" → **[D]** (and again at [G], defence in depth).
- "No token passthrough / confused-deputy" → **[B]**: the gateway validates the token's audience is *itself*; it never forwards Claude's token to TSP. The internal gateway→TSP call uses a *separate* mechanism (§4).
- "No generic SQL / canonical only" → **[F]**.
- "Defence in depth" → **[H]** (doc 05, Option B/C).

---

## 2. How an authenticated request reaches TSP's services (request lifecycle)

1. **Claude → Gateway** with `Authorization: Bearer <access-token>` over HTTPS (never in the query string). First unauthenticated call gets `401 + WWW-Authenticate` pointing at the Protected Resource Metadata (RFC 9728), which triggers the OAuth dance (§3).
2. **Gateway validates the token** [B]: signature against the AS's JWKS; `iss` = our AS; **`aud` = this gateway's canonical URI** (RFC 8707 — reject otherwise, no passthrough); `exp`/`nbf`; `scope` covers the requested tool; and a **revocation check** (§5). Fail → `401`/`403`, audited.
3. **Gateway derives scope** [C]: from the verified `sub` (a TSP user id or an opaque linkage id), it loads the **current** `User` row → `role`, `agencyId`, `progressionBusinessId`, `progressionBusinessRole`, `canViewAllFiles`, `deactivatedAt`, `sessionVersion`. This is the single source of identity. If the user is deactivated or role/agency changed, it is reflected **now** (§6), not from a cached token claim.
4. **Privilege floor** [D]: if the derived scope resolves to `all`, `platform`, or the hybrid-admin/superadmin allowlist, the gateway **refuses** (`403`, audited) — MCP can never operate at privileged scope, by construction, regardless of what the token or the user is. (A director/negotiator/progressor/business-member proceeds.)
5. **Rate-limit + pre-audit** [E]: per-user / per-agency / global limiter; write an audit "request received" row with a correlation id.
6. **Tool → canonical operation** [F]: the gateway calls the one canonical TSP function for that tool (doc 06), passing a **minted server-side scope context** (§4), never a browser session.
7. **TSP enforces tenant isolation** [G]: the canonical op runs `getAccessScope(ctx)` + `scopeOwnershipWhere`/`scope*Where` exactly as the UI does. (Future: the MCP-restricted DB role [H] adds the backstop.)
8. **Result** returns bounded, minimised data (doc 07); the gateway writes the audit outcome with the execution result.

---

## 3. OAuth authorisation-server options

The MCP server is an OAuth 2.1 **resource server**; it needs an **authorization server** to issue tokens. Three options, compared against "compatible with our existing NextAuth login" and "individual user authentication + account linking":

| Option | What it is | Pros | Cons | Fit |
|---|---|---|---|---|
| **A. TSP-hosted AS** (extend the Next app with OAuth 2.1 AS endpoints: `/.well-known/oauth-authorization-server`, `/authorize`, `/token`, `/register` DCR, JWKS) | We issue our own tokens, authenticating the user via the **existing NextAuth session** at `/authorize` (the user is already logged into portal.thesalesprogressor.co.uk) | Full control of claims, audience, expiry, revocation; **account linking is implicit** (the `/authorize` step runs as the logged-in TSP user); no third-party dependency; provider-independent | We build + maintain AS endpoints (DCR, PKCE, consent, JWKS rotation) | **Recommended** — reuses the login we already have; the user consents while logged into TSP |
| **B. Managed AS** (Auth0 / WorkOS / Stytch / Supabase Auth as the OAuth AS in front of TSP) | A third party issues tokens; TSP maps the external subject → TSP user | Less AS code; battle-tested OAuth | New vendor + cost + DPA; still need subject→TSP-user linking; another identity store to keep in sync with role/agency changes | Fallback if AS maintenance is unwanted |
| **C. Claude Enterprise Managed Auth** (org-level, no per-user consent) | Anthropic-side managed connection for Team/Enterprise | Smoothest pilot UX | Beta; org-level (not per-user) — weakens "individual authenticated identity"; still needs TSP to map the connection to a specific user/agency | Consider only for a tightly-scoped managed pilot, paired with A/B for identity |

**Recommendation: Option A (TSP-hosted AS), because the hard part — authenticating the individual and knowing their agency/role — is something TSP already does** via NextAuth. The `/authorize` endpoint simply requires an active TSP session (the user logs in as normal), then issues a short-lived access token whose `sub` is that TSP user, `aud` is the gateway, and `scope` is the agreed tool set. Account linking is therefore not a separate problem: the OAuth grant *is* performed as the authenticated TSP user. This keeps us provider-independent (any MCP client speaking OAuth 2.1 works) and avoids a second identity store drifting out of sync with role/agency changes.

**Business-workspace verification / managed-pilot alternative.** Per the playbook, desktop-first does not prove a business account. We do **not** rely on the client proving workspace identity. Instead, for the Boardwalk pilot: (i) the AS issues tokens only to users whose TSP account the founder has explicitly enabled for MCP (an allowlist/flag on `User` or agency), and (ii) Claude Team/Enterprise admin controls gate the connector org-side. This is the "safe managed-pilot alternative" — eligibility is enforced by TSP, not inferred from the workspace.

---

## 4. The internal gateway → TSP call (no token passthrough, no fabricated session)

The gateway must call TSP's canonical operations **without** forwarding Claude's token and **without** fabricating a NextAuth browser session. Design:

- The gateway and TSP share a **signed internal trust** (mTLS or a short-lived internal JWT signed with a gateway key TSP verifies — the same category as the existing `CRON_SECRET`/webhook-secret trust, hardened). The gateway asserts *only* the **verified `sub` + derived scope**, which TSP **re-derives and re-validates** server-side (it does not trust the gateway's scope claim blindly — it re-loads the user and re-checks the privilege floor [D] and revocation).
- TSP exposes the canonical operations to the gateway as a small set of **authenticated internal endpoints** (or, if the gateway is co-located in the Next app, direct function calls behind the same guard). Either way the operation builds an **`AccessContext`** — a server-only struct `{ userId, role, agencyId, progressionBusinessId, canViewAllFiles }` — and feeds it to `getAccessScope`. This is **not** a `Session` cookie and is **never** derived from request-supplied fields.
- Because identity is re-derived at TSP from the DB on every call, **role/agency/deactivation changes take effect immediately** (§6) regardless of what the access token claimed.

This cleanly satisfies "no token passthrough, no shared admin credentials, no fabricated sessions": the Claude token dies at the gateway; the gateway→TSP hop carries only a re-verifiable assertion of a non-privileged TSP user id.

---

## 5. Token lifecycle: audience, issuer, expiry, scopes, refresh, revocation

- **Issuer (`iss`)**: our AS only. TSP rejects any other issuer.
- **Audience (`aud`)**: the gateway's canonical URI (RFC 8707). The gateway **MUST** reject tokens not minted for it — this is the core confused-deputy defence.
- **Expiry**: short-lived access tokens (e.g. 5–15 min). **Refresh tokens** rotated on use (OAuth 2.1 public-client rule), bound to the user + client, revocable.
- **Scopes**: coarse, tool-family-level (e.g. `sales:read`, `notes:write`, `email:send`) — the token's scope gates which *tools* may be called; the *tenant* scope is always re-derived server-side (never a token claim). A privileged scope simply does not exist in the AS's scope vocabulary.
- **Revocation (fail-closed, immediate)**: because the gateway/TSP re-load the user every call, bumping `User.sessionVersion` / setting `deactivatedAt` / changing role or agency **invalidates MCP access on the very next call** — closing the Phase-01 gap where stateless-JWT revocation was next-request-only and *fail-open*. For MCP we add an explicit revocation store/check and **fail closed on any inability to verify** identity or permissions (deny, audit, surface). A per-user "disconnect MCP" control bumps a counter the AS checks.

---

## 6. Immediate enforcement of account / role / agency changes

Because **[C]/[F] re-derive identity from the live `User` row on every call** (not from token claims), a director demoted to viewer, a user moved between agencies, a deactivated account, or a flipped `canViewAllFiles` is honoured on the next tool call with no token refresh needed. The access token conveys *authentication* and *tool scope*; it never conveys *tenant authority* — that is always live. Fail-closed: if the user row can't be loaded or the permission check can't run, deny.

---

## 7. Permissions: agency-wide + individual (stricter-of-two)

Per the playbook, TSP enforces the **stricter** of the agency's integration policy and the individual's permissions:
- **Agency-wide integration settings** (new, small): whether MCP is enabled for the agency; which tool families are allowed; whether sends/invites are permitted; sensitive docs blocked by default; a kill switch. Stored on `Agency` / `ProgressionBusiness`.
- **Individual permissions**: the user's existing `role` + `canViewAllFiles` + assignment already bound what they can see/do; MCP inherits these unchanged via `getAccessScope`.
- The gateway computes `effective = intersect(agencyPolicy, individualPermissions, tokenScope)` and denies anything outside it. Directors and hands-on progressors both benefit (the playbook's intent) because both resolve to real, non-privileged scopes.

---

## 8. Threat defences at the boundary (summary; full model in doc 11)

- **Token theft** → short expiry, refresh rotation, revocation store, audience binding; tokens never in URLs/logs.
- **Replay** → PKCE on the authz code; one-time refresh; sensitive *actions* additionally require TSP-verifiable one-time approval (doc 09).
- **Confused deputy** → strict `aud` validation; no passthrough; the gateway→TSP hop re-derives identity.
- **Privilege escalation** → the privilege floor [D] + re-check at TSP [G]; `all`/`platform`/superadmin/hybrid are structurally unreachable; the AS has no privileged scope to issue.
- **Prompt injection via ingested content** → tool inputs are typed and narrow; ingested email/doc text is returned as *data*, never executed; no tool takes a free-form "do X" instruction that bypasses the typed contract.
- **Cross-tenant** → [G] app-layer scope on every query + [H] optional DB backstop (doc 05).

---

## 9. What exists vs what must be built (and the cost of not doing it)

| Capability | Exists today | Needs building | If not built |
|---|---|---|---|
| Individual authentication | NextAuth (credentials/Google/Azure/TOTP) | AS `/authorize` reusing the session | No way to mint a user-bound token → can't identify the caller |
| Identity → tenant scope | `getAccessScope` + helpers (reuse as-is) | `AccessContext` struct + gateway/TSP re-derivation | Would have to trust client-supplied ids (forbidden) |
| Machine token | none (only CRON_SECRET/webhook secrets) | OAuth 2.1 AS + resource-server validation | No secure programmatic entry at all |
| Immediate revocation | `sessionVersion`, but next-request + fail-open | revocation store + fail-closed check | Deactivated/role-changed users keep MCP access briefly — unacceptable for machine tokens |
| Privilege floor | app-layer scope only | explicit gateway reject of privileged scope | Founder/platform data reachable via MCP — violates a hard requirement |
| DB backstop | none (RLS dormant/obsolete) | MCP-restricted role (doc 05, Option B/C) | One unscoped tool query = silent cross-tenant leak |
| Rate limiting | code exists, **off** (Upstash unprovisioned) | enable for the MCP surface (per-user/agency/global) | Abuse / runaway cost / DoS on the shared DB |

**Nothing here requires rebuilding existing TSP functionality** — the identity, scope, and business layers are reused. The net-new is the AS + resource-server validation + the `AccessContext` seam + the privilege floor + MCP rate-limiting + (recommended) the restricted DB role.
