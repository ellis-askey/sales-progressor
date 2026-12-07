---
name: project_chase_count_and_agent_email_log
description: "Chase-count inflation fix + Command Centre agent-email log — 6 commits on staging (unpushed); PR2 correction script + prod push pending founder signal"
metadata:
  node_type: memory
  type: project
  originSessionId: e5cb85e0-9804-4f38-bc09-9e2ef16a95a5
---

Built 2026-08-17 from `docs/active/chase-count-fix-and-agent-email-log-brief.md`. All on the `staging` branch, committed NOT pushed (awaiting Ellis's push signal). Order = the brief's PR1-5.

- **PR1 (9b1868b)** chase-count guard: `chaseAlreadyAppliedToday` in `lib/email/client-chase-digest.ts` caps the automated digest tail to one `applyChaseToTask` per task per UK day (it runs once per contact, so N contacts inflated count + compounded nextDueDate). Manual paths untouched. Jest test `lib/email/__tests__/client-chase-digest-guard.test.ts`.
- **PR2 (09cc44f)** one-shot data correction — **APPLIED to prod 2026-08-17: 7 tasks corrected, verified (Walnut Tree Barn 6->2, re-run found nothing left). Script deleted per Law 15 (commit b431743).** Done, nothing more to do here.
- **PR3 (5e98f8a)** `AgentEmailLog` model + migration `20260817160000_agent_email_log` (applied to staging via db push; NOT prod) + `lib/email/agent-log.ts` `sendAgentEmail` wrapper (sendEmail + best-effort log; password_reset redacted, body NULL). Wired hand-rolled into 12 agent-facing senders (weekly_brief, morning_digest, retention, welcome, claim_welcome, team_invite x2, team_accepted x2, portal_message [agent send only], domain_auth, verified_email, chain_invite, password_reset). Client-facing senders left on sendEmail.
- **PR4 (49b5703)** CC surface `/command/agent-emails` (server component querying commandDb, matching the Messages/outbound pattern — deliberately NO `/api/command/agent-emails` route, would be dead surface). Taxonomy `lib/command/agent-emails.ts`; expanding-row detail `AgentEmailRow` (sandboxed iframe + text fallback + redacted note); recipient search `AgentEmailFilters` (agency filtering via existing sidebar scope, no dupe picker); sidebar nav item under System. Log starts at ship date, no backfill.
- **PR5 (804c85f)** weekly brief `lib/services/agent-weekly-brief.ts`: on `serviceType==="outsourced"` files, excludes the two internal chase signals from needsAttention AND (founder decision) suppresses the AI "Proactive alerts" section — agencies see client-visible progress only (approaching-exchange + on-track). Subject grammar fixed ("1 file needs attention"). Self-managed unchanged.

**Separately:** prod blocker `5c3a644` (drop `export type` re-export from `app/actions/survey-booking.ts` "use server" file — Turbopack mis-compiled it into a runtime ReferenceError that killed the whole `/agent/transactions/[id]` page-actions bundle, breaking EVERY milestone confirm + note-save on prod). Cherry-picked to master as `2a5a078` and **pushed to prod 2026-08-17** (only prod push so far). NOTE: staging still has the original `5c3a644`, so a later staging->master won't be a clean fast-forward (identical content, no conflict).

Open founder items: PR2 prod run on his signal; whole arc push on his signal. After this: back to Batch 4 client settings ([[project_portal_customise_arc]]).
