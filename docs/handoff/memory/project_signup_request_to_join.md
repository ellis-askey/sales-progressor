---
name: project_signup_request_to_join
description: Deferred build — request-to-join-agency flow covering ALL signup entry points; plan in full after the pre-launch solicitor/relist fixes land
metadata: 
  node_type: memory
  type: project
  originSessionId: 15e85ebc-bda9-4763-b6ca-cf108b5e708e
---

Audit Fix 8 / P1-8 (signup fragmentation). Today every new account mints a BRAND-NEW agency; the only join path is a director invite, which a self-signing colleague won't know to ask for. This caused a real issue with **Siobhan at Akeman Resi** (she created her own account instead of joining the existing agency).

**Decision: build Option 2** — a "request to join" flow. SPEC signed off + BUILT 2026-09-13 (docs/active/signup-request-to-join/SPEC.md). Decisions: D1 instant/reveal-on-match (no email verification), D2 director chooses role at approval defaulted to requester's pick, D3 name the agency, D4 no-director→email support@thesalesprogressor.co.uk, D5 7-day expiry.

**BUILT, UNCOMMITTED (2026-09-13):** AgencyJoinRequest model + migration 20260913140000; lib/auth/signup-destination.ts (resolveSignupDestination, gated by SIGNUP_JOIN_REQUESTS_ENABLED default off); lib/services/agency-join-requests.ts (create/approve/reject/expire + director notify + support fallback); intercept at /api/register (instant) + /signup/complete (OAuth); /signup/pending page; director approve/reject on /agent/account/team (JoinRequestsPlain + app/actions/join-requests.ts); expire-join-requests cron. 11 jest tests pass; my files tsc-clean.

**SHIPPED to prod DARK 2026-09-13** (commit 5210b9fc on master+staging). Prod migrate deploy applied 20260913140000 cleanly. Flag `SIGNUP_JOIN_REQUESTS_ENABLED` is UNSET in Vercel → feature dormant; flip to `true` in Vercel prod to activate. Pending page was polished (register-bg + card animation). Leftover: throwaway "Hartwell Demo (Fix 8)" agency + director@hartwelldemo.co.uk seeded on STAGING DB only (harmless). See [[project_invite_to_move]] for the sibling after-the-fact fix.

Agreed scope when we plan it:
- Must intercept EVERY entry point, not just `/register`: email registration, Microsoft/Outlook OAuth first-login, and any re-login where no agency is attached. The common chokepoint is "the moment an account would otherwise get a new agency".
- On a same-domain match against an existing **verified** agency domain: hold the account **pending**, notify that agency's **director(s)** to approve/invite.
- NO information disclosure: the signer-up always sees a neutral "we'll be in touch" response — never a signal confirming whether a domain is a TSP customer (no enumeration oracle). Do NOT auto-merge by domain.
- Because it touches auth + a new pending-state (schema) + a director approval surface + notifications, it is a real feature → write a SPEC first (Law 1), get Ellis sign-off, then build. Not a patch.

Related: the pre-launch fix pass is on the `staging` branch (unpushed). See [[project_overview]].
