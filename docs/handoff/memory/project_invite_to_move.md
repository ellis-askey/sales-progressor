---
name: project_invite_to_move
description: "Invite-to-move — a director can invite a colleague who already made their own account; on consent, empty accidental agency auto-moves, data-heavy goes to support. Shipped dark 2026-09-13."
metadata: 
  node_type: memory
  type: project
  originSessionId: 15e85ebc-bda9-4763-b6ca-cf108b5e708e
---

The "after-the-fact" half of the duplicate-agency fix (sibling of [[project_signup_request_to_join]], which only catches signups on a *verified* domain). Solves: today the negotiator/director invite HARD-STOPS on an email that already has an account (app/actions/invite-negotiator.ts) — i.e. it refuses the exact person you need to rescue (the colleague who made their own agency). This is the Siobhan-at-Akeman case.

**Design (founder-approved 2026-09-13, D1 = recommendation):** director invites by email; if it already has an account and flag on, send a "move" invite instead of blocking. Person must ACCEPT signed in as that email (consent stays with them). Safety gate: auto-move ONLY when their current agency is **solo (only member) AND zero sales** → move the user + soft-archive the emptied shell (Agency.archivedAt). Anything with real sales or other staff → **move nothing**, queue an AgencyMoveRequest + email support@thesalesprogressor.co.uk for a hand-checked move. Uniform "invitation sent" to the director (no account-exists disclosure).

**SHIPPED to prod DARK 2026-09-13** (commit 5210b9fc). Migration 20260913150000_agency_move_request applied to prod cleanly.

> **CORRECTION (2026-11-01):** the original "Flag `MOVE_INVITES_ENABLED` UNSET → dormant" is outdated — a `vercel env ls production` check (2026-11-01) shows the flag **is present in production** (added ~48d ago), value encrypted/unverified. It may be set to `false` (still dormant) or `true`; not confirmed. See `docs/PRODUCT_TRUTH.md` §6. This resolves the index-vs-body contradiction the audit flagged.

Files: schema AgencyMoveRequest + Agency.archivedAt/archivedReason; lib/auth/move-invites.ts; lib/services/agency-moves.ts (evaluateMoveSafety + acceptMoveInvite auto/support branches); app/actions/invite-negotiator.ts (existing-account branch); lib/email/move-invitation.ts; self-contained confirm route app/move-invite/[token]/ + app/actions/accept-move-invite.ts. Tests __tests__/moves/agency-moves.test.ts (9). Spec docs/active/invite-to-move/SPEC.md.

**v1 limitation:** invited person must sign in then RE-OPEN the invite link (shared login form has no callbackUrl return; deliberately not modified). After an auto-move the person is signed out to /login to reload their new agency (session/JWT still cached the old agency). Both are future-polish items. Scoped to the NEGOTIATOR invite path only (director→colleague as negotiator); director-move is future.
