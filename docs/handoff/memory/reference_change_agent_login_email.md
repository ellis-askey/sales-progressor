---
name: reference_change_agent_login_email
description: "How to change an agent's login email in prod, and why login-email domain governs the automated-email \"from\" address"
metadata: 
  node_type: memory
  type: reference
  originSessionId: 935e697e-05c4-4398-a237-a2a4a2ab5f64
---

Changing an agent's login email (first done for Danny Bailey EXP, 2026-09-07: `danny.bailey@exp.uk.com` → `danny@dannybaileyproperty.co.uk`).

**The change is one field:** `User.email` (store lowercase — `authorize()` in [[lib/auth.ts]] looks up by `credentials.email.toLowerCase().trim()`). Password lives on the same row and is untouched. Files/permissions are keyed by `User.id`, so they follow automatically.

**Force a clean re-login** by also doing `sessionVersion: { increment: 1 }` — the JWT callback invalidates any token minted before the bump, so the stale session (which still carries the old email) is ended and the agent must sign in with the new address.

**Pre-flight checks (read-only) before changing:**
- Target email is free (`User.email` is `@unique`).
- How they log in: no linked rows in `Account` table = password-only (simplest). SSO (Google/Azure) rows complicate it.
- Mailbox is real/monitored: a `UserVerifiedEmail` row with status `verified` for that address proves they can receive there.

**Why login email matters for sender identity:** automated client emails resolve via `resolveAgencySenderForTransaction` in [[reference_agency_sender_policy]] ([[lib/email/agency-sender.ts]]). Once `Agency.quoteSenderEmail` is set (e.g. `updates@<domain>`), the sender is the acting agent's OWN login email **only if its domain matches the verified domain**; otherwise it falls back to the agency `updates@` address. So to send from `danny@dannybaileyproperty.co.uk` (not `updates@...`), his login email had to be on `dannybaileyproperty.co.uk`.

**How:** no self-serve UI — done via a one-off node script reading prod `DATABASE_URL` from `.env.production` (local `.env` = staging). Snapshot old value for rollback, delete the temp script after. Related: [[project_agency_email_control]].
