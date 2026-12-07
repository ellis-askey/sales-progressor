---
name: project_survey_confirm_and_email
description: "Survey step (PM9) richer confirm + \"email the surveyor\" feature — critiques"
metadata: 
  node_type: memory
  type: project
  originSessionId: a313e174-14e4-4746-8ea0-5807bf8f16e8
---

Survey step (PM9) overhaul from founder critiques #211 (email the surveyor) + #212 (richer confirm + rename). Built 2026-10-06 across 4 phases, all committed to **staging, NOT pushed**:

- **Phase 1** (`8e6547dc`) — capture survey level (Level 2/3) + surveyor email on confirm (inline panel + `SurveyBookingModal`). New `PropertyTransaction.surveyLevel` (SurveyLevel enum) + `bookedSurveyorEmail`. Shown on completed row.
- **Phase 2** (`c6e36cd9`) — `ProviderFirm.listed` flag (default true). Quote picker (`/quote/[token]` page + submit) requires `listed`. Command Centre editor "Offer on referrals" toggle + list "Off referrals" badge.
- **Phase 3** (`942f4199`) — THE HEADLINE. "Email the surveyor": quick access pick (seller/keys/buyer/other) → opens composer pre-filled (To surveyor, Cc buyer, access line from the file). Reuses `ComposeEmailModal` via new `prefill` prop. New `buildSurveyorEmailDraft` action + `SurveyEmailModal.tsx` launcher. Auto-opens after a PM9 confirm with a surveyor email; also a button on the done row.
- **Phase 4** (`40743e19`) — rename def.name → "Buyer has booked their private survey" (personalisation renders "{names} has/have booked their private survey"). seed.ts + data migration. Client portal label left as "Book your survey".

3 staging-applied migrations reach prod on push: `20261006120000_survey_level_and_surveyor_email`, `20261006130000_provider_firm_listed`, `20261006140000_survey_step_rename`.

**DEFERRED (remaining piece of #211):** nothing yet CREATES an unlisted `ProviderFirm` from a file — the surveyor is stored as free-text name+email on the Transaction, which the email uses. "Keep the surveyor in the same data type (ProviderFirm), off referrals" (Phase 2 built the `listed` infra) still needs: on confirm/email, upsert an unlisted surveyor firm + offer a pick of saved ones. Watch Law 8 (agent writing to the provider directory, which is `commandDb`/superadmin today).

Decisions locked with founder: survey levels = 2 & 3 only; access = quick pick (seller default, includes seller name+phone); reuse composer; email optional-but-prominent. See [[feedback_sales_prog_commit_sweep]], [[reference_deploy_db_architecture]].

**ALL OF THE ABOVE + BELOW LIVE IN PROD 2026-10-13** (master `3a19e174`, deploy Ready, all migrations applied — incl. a BOM hotfix on the phone migration: PowerShell `Set-Content -Encoding utf8` writes a BOM that Postgres rejects; always use the Write tool for migration SQL).

**2026-10-13 additions (`ff03ee04` + `2a2bdd53`):**
- **Saved-surveyors dropdown scoping** — founder rule: a firm shows for an agency/progression business only if it has featured on one of THEIR sales (typed in on a PM9 confirm → `bookedSurveyorEmail` match, or quote-flow booked → `QuoteRequest.bookedAt`); TSP internal sees the full directory. Deliberately NO ownership column on `ProviderFirm` — visibility is DERIVED from booking history at read time in `app/actions/file-surveyors.ts`, so history counts from day one and one firm row serves everyone. A see-own business member still gets the whole business's surveyor history (business-level memory).
- **Surveyor phone** (critique) — `PropertyTransaction.bookedSurveyorPhone` (migration `20261013120000`, staging db-pushed; prod on push). Captured on both PM9 confirm surfaces (phone LEFT of email, one row, stacked on mobile), shown in done-row details, stored on the firm's `phone` (+ backfilled onto a saved firm missing one), filled by a saved-surveyor pick.
- **Level 2/3 picker** (critique) — selected option fills with the solid coral gradient `linear-gradient(180deg,#FF6F4E,#F04E2C)` + `0 2px 0 #C63E20` shadow — the LogUpdateModal option-chip treatment, which is Ellis's "nice solid gradient style" for selected options.
- All "(optional)" labels removed from the survey confirm surfaces (founder: "remove optional from everything").
- Both prod critiques marked resolved (per [[feedback_tick_critique_when_done]]). Staging direct DB URL is unreachable locally — `db push` needs `DIRECT_URL` pointed at the session pooler (port 5432).
