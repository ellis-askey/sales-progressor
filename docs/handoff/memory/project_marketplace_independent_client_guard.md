---
name: project_marketplace_independent_client_guard
description: "Marketplace guard so a progression business can't edit an independent (connected) client agency's brand or roster; staging committed, unpushed"
metadata: 
  node_type: memory
  type: project
  originSessionId: 93e0670c-4dfa-4584-b08f-447b936ca447
---

Foundation for the marketplace ([[project_progressor_network]]): a progression business's **Clients workspace** was built on the V1 invariant that every client agency was **provisioned by the business** (new to platform), which made it safe to expose/manage the agency's brand + full roster. The connect/network paths broke that by linking **pre-existing independent agencies** (e.g. Boardwalk via [[project_boardwalk_mbw_onboarding]]). Founder call (2026-11-29): a prog company must NOT change an independent agency's logo/brand, and the People tab should show **only the people she has sales with + all directors**, read-only.

**Signal:** `ProgressionBusinessClient.provisionedByBusiness` (Boolean, default false = independent/locked). Set `true` ONLY on the invite/provision path (`createDirectorWithAgency`); self-connecting agencies stay false. **Backfill is EXPLICIT, not heuristic** — the connection-request heuristic misclassified Boardwalk (onboarded directly, no request, source null → looked provisioned). Verified against prod read-only + founder-confirmed (2026-11-30): every existing link → true (all were invited), then LOCK `Boardwalk Property Co` + `Knights Residential` by name (Knights = real agency shared across both MbW + KTC, so both its links lock). All other MbW/KTC clients stay managed. **Lesson: don't trust a data heuristic for who-can-edit-whose-account; verify against real data before push.**

**Guard:** `assertOwnerOfClient(session, agencyId, { requireProvisioned: true })` — the shared write chokepoint. Applied to the logo route + all 9 roster actions. Brand studio → read-only brand card when independent; People trimmed (directors + agentUser/originalAgentUser on this business's files) + read-only. Her own per-client sign-off + sender identity stay editable. Provisioned clients fully unchanged.

**Why:** the code already had a SECURITY INVARIANT comment in `getClientAgencyDetail`/`addClientAgency` prescribing exactly this guard "if the rule is ever relaxed" — it had been relaxed without the guard.

**Status: LIVE PROD + verified (2026-11-30).** Pushed `staging→master` (`36e99822`). Prod state confirmed read-only: INDEPENDENT/locked = Boardwalk + Knights (both MbW & KTC links); MANAGED = all other MbW/KTC clients. **Migration gotcha:** the first migration `20261129130000` was already applied on prod with the broken heuristic (Boardwalk left managed); an applied migration can't be amended (checksum + never re-runs), so a prior in-place edit (`76295a68`) was restored to the prod-matching original and a **separate corrective migration `20261130120000_lock_independent_client_agencies`** (idempotent UPDATE locking Boardwalk+Knights by name) did the fix at deploy. Original multi-tenant code — build env can't reach Supabase direct (5432) and pgbouncer pooler won't take the DDL; applies at push via `migrate deploy`. tsc clean, **not runtime-verified**. Pending: apply to staging before testing there; verify Boardwalk→independent, Matt Vann/Knights/Lyss→provisioned (read-only, prod). See docs/active/ELLIS_MANUAL_TODO.md.

Built same session as [[project_business_persale_charge_date_control]].
