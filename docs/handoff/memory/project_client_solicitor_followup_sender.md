---
name: project_client_solicitor_followup_sender
description: "Client → solicitor follow-up sender — BUILT + on staging 2026-08-18 (commit 821c21d8); proactive notifications DEFERRED to a post-build phase"
metadata: 
  node_type: memory
  type: project
  originSessionId: e5cb85e0-9804-4f38-bc09-9e2ef16a95a5
---

**LIVE ON PROD 2026-08-18** (staging→master merge `931b17a3`; Vercel deploy GREEN, `20260818210000_followup_sender` migration applied, FollowupTap table + followupNudgesDisabled column verified on prod DB). Feature is DEFAULT-ON (no `FOLLOWUP_SENDER_ENABLED` env set), so every buyer/seller on an active file with a conveyancer email sees it. Kill switches: env `FOLLOWUP_SENDER_ENABLED=false` (global, needs redeploy) or `PropertyTransaction.followupNudgesDisabled=true` (per file). Built across staging first (commit `821c21d8`). Files: `lib/portal/step-responsibility.ts`, `lib/portal/followup-copy.ts`, `lib/portal/followup-state.ts` (resolver `getFollowupNudge`), `components/portal/PortalFollowupButton.tsx` (pill + compose sheet + mailto), wired into `PortalTeamCard` + `app/portal/[token]/page.tsx`. Tap log `FollowupTap` + `app/api/portal/[token]/followup-tap/route.ts`. CC view `app/command/(protected)/followup-usage/page.tsx`. Global off via env `FOLLOWUP_SENDER_ENABLED=false`; per-file `PropertyTransaction.followupNudgesDisabled`. Staging via `db push` (shadow-DB blocks migrate dev here); migration `20260818210000_followup_sender` for prod. Demo seed (untracked): `scripts/seed-followup-demo.ts`.

Evolution of the shipped "Email your conveyancer" button: a smart status that knows when a live step is with the client's OWN solicitor, a proactive nudge, and a pre-filled follow-up email in the client's voice (mailto, agency CC'd, they hit send in their own mail app — never server-side). Full spec: `docs/active/client-solicitor-followup-sender-SPEC.md`. Logged in `docs/active/portal-feature-ledger.md`.

Key locked decisions: four states (calm "with your solicitor" / "worth a check-in" 2 working days before the step's reminder fires / "running behind" once genuinely overdue / "waiting on the other side"); which steps light up = per-step responsibility map from the milestone glossary + the enquiry tracker's whose-court; copy is PRE-SET TEMPLATES not live-AI (first-touch vs "following up" gated on a real filed sent copy so it fails safe, never claims an email that wasn't sent); recording reuses the Outlook inbox sync (CC'd copy auto-files to the file, internal only); a Command Centre opened-vs-sent usage view; no-solicitor-email shows a prompt that opens the solicitor menu-drawer section in edit state.

**MUST REMEMBER (Ellis, 2026-08-18): proactive notifications are DEFERRED to a post-build phase** — push/email to the client when a step becomes nudge-able, rather than passive in-portal only. He wants it "set up properly after we've built" because it's big; don't lose this. It's Phase 2 in the spec.

**Build gate:** write + founder-approve the full copy deck (every step, both sides, subject + first-touch + following-up + running-behind, client voice) BEFORE any code. Related: [[project_enquiries_rework]] (the whose-court tracker this leans on), [[reference_portal_feature_ledger]].
