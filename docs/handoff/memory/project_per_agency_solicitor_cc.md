---
name: project_per_agency_solicitor_cc
description: "Fix 1 per-agency solicitor CC — foundation shipped (staging branch), send-site wiring + migration-apply still pending"
metadata: 
  node_type: memory
  type: project
  originSessionId: 15e85ebc-bda9-4763-b6ca-cf108b5e708e
---

Per-agency solicitor assistant/CC email (audit Fix 1). Solves the shared-directory cross-agency issue: an agency's CC edit must never change another agency's (or the solicitor's) CC.

**Agreed rule (Ellis, 2026-09-13):** the solicitor's OWN value (set in their `/s/` portal → `SolicitorContact.secondaryEmail`) is **gospel** — used for every agency, always, cannot be overridden. Otherwise each agency's own private override. Otherwise none. Keeping the gospel current is on the solicitor.

**Part 1 — SHIPPED to `staging` branch (commit c0c4bbc3), UNPUSHED:** new `SolicitorContactAgencyOverride` table (@@unique agencyId+solicitorContactId) + migration `20260913120000_per_agency_solicitor_cc_override` + resolver `lib/services/solicitor-cc.ts` (resolveSolicitorCc / getSolicitorCcForEditing / setAgencySolicitorCc, gospel→agency→none) + 9 unit tests. DORMANT seam: nothing reads/writes it yet, behaviour unchanged.

**Part 2 — SHIPPED to `staging` branch (commit b835bfb0), UNPUSHED:** every solicitor-CC SEND now resolves via `solicitorCcForAgency`/`resolveSolicitorCc` (gospel→agency override→none): solicitor-confirm chase, enquiries chase + raise-chase, exchange-day/send, portal email-your-conveyancer mailto, followup-state. WRITES: solicitor-handlers PATCH (agency EDIT) + both solicitor-firms create routes now write the caller agency's override (never the shared row); require agencyId; 409 if solicitor gospel is set. GET /solicitor-firms/[id]/handlers returns the EFFECTIVE per-agency CC. Solicitor `/s/` portal write unchanged (gospel). Resolver catches P2021 so it's safe before the migration lands. 15 tests. NOTE: replaced the old sync `email.ts:solicitorCc` at the 4 send sites; `email.ts:solicitorCc` + `chase-recipients.ts` sync helpers still exist for any legacy/display use.

**Picker read-only polish — DONE (commit 2127a80f):** GET /solicitor-firms/[id]/handlers returns `ccEditable` per handler (via getSolicitorCcForEditing); SolicitorPicker renders the CC read-only ("Set by the solicitor, so it can't be changed here") when gospel is set, editable agency-override box otherwise. Fix 1 is now feature-complete on the `staging` branch (unpushed); only the migration-apply-on-deploy remains.

**BLOCKER — migration cannot be applied from Ellis's local machine:** Prisma migrate needs the DIRECT Postgres host (`db.<ref>.supabase.co:5432`) which is unreachable from his box; only the pooler (used by the app) is reachable. So `migrate dev/deploy/resolve` fail locally with P1001. The migration FILE is committed and applies via the normal deploy flow (Vercel build runs `prisma migrate deploy`, which reaches the direct host). Verify Part 2 send paths end-to-end only AFTER the table exists on staging.

Related: [[project_signup_request_to_join]] (Fix 8, also deferred). The broader pre-launch fix pass lives on the `staging` branch, unpushed.
