# Ellis — Manual TODO

**This file tracks every manual task that requires Ellis (the founder) personally — things Claude Code cannot do. Tasks are added by CC during builds whenever a manual step is needed. Tasks get struck through as completed (don't delete; we want a record of what's been done).**

**Maintenance rule:** When CC ships a PR that requires founder action, CC must add the action to this file. When Ellis completes a task, strike it through with `~~` markdown but leave it visible.

Last updated: 2026-12-31

## 30 December 2026 • Claude and ChatGPT

- [x] ~~Choose the file access rule.~~ Apply TSP’s stricter file permissions across the MCP. Only release contents following approval for the specific document. Keep credentials and payment details in TSP.
- [x] ~~Decide whether a replacement buyer can be proposed.~~ Require a fresh approval for each replacement.
- [x] ~~Choose connection permissions.~~ Separate opt-ins for personal settings, business administration and support. Require fresh approval for sensitive changes.
- [x] ~~Decide how to report withheld emails.~~ Exclude them from sends. Preserve opt-outs and pauses.
- [x] ~~Choose how email and phone alerts should be saved.~~ Keep phone choices unchanged when saving email settings.
- [x] ~~Confirm the bell, CRM, progression request and sending address rules.~~ Use the seven [recorded decisions](connected-intelligence/62-professional-workflows.md#decisions-already-given) without repeating these questions.
- [x] ~~Choose how to protect directory selections, completion emails and cancelled invoices.~~ Check new selections only, remove the billing promise and preserve void history.
- [ ] Review legacy broker entries for missing demo labels before releasing the new directory checks. No older rows were reclassified.
- [ ] After independent review and staging approval, test both connections against the [live workflow checklist](connected-intelligence/62-professional-workflows.md). Check the private Help proposals in Command before publication.
## Appointments · before any supervised external checks

- [ ] Approve dedicated test hosts, consent and a test-only redirect for each provider separately. Start with Outlook calendar access and Teams, then Google Calendar and Meet, then Zoom. Keep mailbox consent independent. No credentials in chat or in the repository.
- [ ] Name approved test recipients, sender identities and test files for the agency and independent progression team. Agree which external messages, replies, bounces, calendar updates and cancellations can be exercised.
- [ ] After supervised checks, review the migration, rollback evidence and Help drafts separately from the pilot decision. No shared database change, publication or rollout is authorised by the local exercise.
Last updated: 2026-12-14

---

## Completions restricted cutover — ACTIVATED + LIVE in production (2026-12-14)

Future Glass is now the sole Completions appearance for exactly `ellis@thesalesprogressor.co.uk`
+ `ellis+boardwalk@thesalesprogressor.co.uk` (the Current/Future Glass switch is removed for them;
everyone else keeps Current). `COMPLETIONS_FG_CUTOVER="true"` is set in Vercel **Production** +
**Preview (staging)**. **Rollback:** unset / set `COMPLETIONS_FG_CUTOVER="false"` in Vercel — reverts
the PRESENTATION only (the FG and Current Completions share the same services + server actions
`completeFileAction` / `saveCompletionDateAction` / `saveAgentFeeAction`, so persistence + permissions
are unchanged by the flag). Independent of `HUB_` / `REMINDERS_` / `ENQUIRIES_` / `SHELL_FG_CUTOVER`.
Code-only — **no migration, no schema change** (verified: schema identical to the prior prod baseline).

- **This release consolidated ALL outstanding committed Future Glass work onto prod, not just
  Completions** (you asked for everything committed to ship together). Production commit
  `1a7c8250` (`portal.thesalesprogressor.co.uk` healthz confirms it) combines, by 3-way merge
  **on top of** the prior prod `605e4b4e` with **zero regression** (0 prod files deleted):
  - the Completions restricted FG cutover (gate + page/loading wiring);
  - the Hub / Reminders / Enquiries polish + Canonical coverage, shared navigation + date-picker
    changes and signed-in test coverage (the `1de59078` work);
  - prod's existing BOS, shell cutover, concurrent models and **claim-first chasing reliability** —
    the merge preserved BOTH that reliability code and the new enquiries presentation (verified they
    coexist in `EnquiriesTriageList`).
- Deployed the git-triggered way (push `origin/staging` → green build → alias → push `origin/master`),
  **not** `vercel deploy`. Staging built green, prod built green (`zejgba2w5`), healthz = `1a7c8250`,
  routes healthy. The master build needed the known empty-commit re-push to fire.

**No manual step required from you.**

Wider-release obligations (tracked, NOT blocking this restricted cutover): signed-in per-role render
+ live-mutation round-trips in FG Completions, physical assistive-technology / touch evidence,
true-composite glass contrast, and rendered application-to-Canonical pixel parity.

---

## Reminders restricted cutover — ACTIVATED this release (2026-12-13)

Released this session following Hub's process. The cutover code (the `REMINDERS_FG_CUTOVER`
mechanism + the verified refinements and backend corrections A–E) is committed and promoted to
staging then production by **cherry-pick** — so the unrelated working-tree workstreams
(prospects / outreach / MCP / command / Outlook) and their DB migration never ship with it —
and **`REMINDERS_FG_CUTOVER="true"` is set in the Vercel staging + production envs by Claude**
(authenticated as ellis-askey). This makes Future Glass the sole Reminders appearance for
exactly `ellis@thesalesprogressor.co.uk` + `ellis+boardwalk@thesalesprogressor.co.uk` and
removes the Current/Future Glass switch for them; every other user keeps Current. **Rollback:**
unset or set `REMINDERS_FG_CUTOVER="false"` in Vercel. Independent of Hub (`HUB_FG_CUTOVER`),
so Hub's completed cutover is unaffected. No migration (backend A–E are code-only).

**No manual step required from you.**

Wider-release obligations (tracked separately, NOT blocking this restricted cutover): first-use /
onboarding parity, physical screen-reader / assistive-technology verification, rendered pixel
parity, the coral `.rem-fix` affordance contrast decision, and the lost-chase-log-response
concurrency test.

---

## Enquiries restricted cutover — ACTIVATED + LIVE in production (2026-12-14)

Future Glass is now the sole Enquiries appearance for exactly `ellis@thesalesprogressor.co.uk`
+ `ellis+boardwalk@thesalesprogressor.co.uk` (switch removed for them; everyone else keeps
Current). `ENQUIRIES_FG_CUTOVER="true"` is set in Vercel **Production** + **Preview (staging)**.
**Rollback:** unset / set `ENQUIRIES_FG_CUTOVER="false"` in Vercel — reverts the PRESENTATION only
(the shared chasing-reliability backend applies to both appearances and is not reverted by the
flag). Independent of `HUB_FG_CUTOVER` / `REMINDERS_FG_CUTOVER`, so those cutovers are unaffected.

- Production promoted by isolated worktree commit `d128774e` pushed `origin/master`
  (fast-forward `beb34dd9..d128774e`) — **only** the approved Enquiries + shared RatioMeter/avatar/
  SplitButton changes; the concurrent workstreams (outreach / support / research / growth / MCP) and
  their 6 migrations are **NOT** on production (verified: 0 concurrent migrations, 0 concurrent tables
  on prod). The claim-marker migration `20261213141500_enquiry_claim_markers` applied to **staging**
  (guarded direct ALTER) then **production** (Vercel `migrate deploy` of the single pending migration;
  prod now at 405 migrations, claim columns 2/2). Prod healthz = `d128774e`, routes healthy.

**No routine manual step required from you.** Two genuine follow-ups below.

### Staging incident + recovery (2026-12-13 → resolved 2026-12-14)
The staging deploy build auto-ran `prisma db push --accept-data-loss`, which syncs staging to the
DEPLOYED code's schema. An isolated Enquiries candidate (subset schema) therefore DROPPED 8 staging
tables. **Recovered:** redeploying the reconciled combined working tree restored the 7 concurrent
tables (they were empty — no data lost). The 8th, `BillingAdjustmentRequest` (2 staging rows), is an
**orphan/defunct** table — not in `schema.prisma` anywhere and absent on production — so it was not
and should not be recreated; its 2 rows were test data for a non-feature.
- [ ] **(Optional, low value) `BillingAdjustmentRequest` 2 staging rows** — recoverable only via a
      Supabase point-in-time restore of staging (dashboard; no `SUPABASE_ACCESS_TOKEN` locally).
      **Not recommended** — orphan defunct test data. Reported for completeness.

### Deployment safeguards applied (UNCOMMITTED — need committing to persist)
To prevent a repeat, two deploy-script changes are live on staging via the working-tree deploy but
are **uncommitted** (kept out of the isolated prod Enquiries commit on purpose):
- `scripts/vercel-db-deploy.mjs` — removed `--accept-data-loss` from the preview/staging push, so a
  destructive schema diff now FAILS the build instead of silently dropping tables/data.
- `scripts/deploy-staging.mjs` — added `--archive=tgz` so `vercel deploy` uploads a single archive
  (avoids Vercel's 15000-file / 10mb upload caps when the local tree carries node_modules/builds).
- [ ] **Commit both safeguards** alongside the combined workstream promotion so they survive future
      deploys (they are not on `origin/master` yet — production is unaffected because prod uses
      `migrate deploy`, not `db push`, so `--accept-data-loss` never applied there).

### Wider-release obligations (tracked, NOT blocking this restricted cutover)
Rendered application-to-Canonical PIXEL parity; physical assistive-technology / touch evidence +
true-composite glass contrast; the live background-refresh selection-recovery data cue; first-use /
onboarding parity; and the deferred cross-surface Future Glass avatar sweep (recorded in
`docs/POLISH_TBD.md`).

---


## Future Glass application-shell cutover — pending production deploy (2026-12-14)

Independent `SHELL_FG_CUTOVER` gate (defaults OFF) makes the Future Glass navigation shell (top +
left nav) the sole shell app-wide for exactly `ellis@thesalesprogressor.co.uk` +
`ellis+boardwalk@thesalesprogressor.co.uk`, independent of each page's content cutover — pages
awaiting cutover keep their Current content inside the Future Glass shell. Everyone else keeps
Current. Also corrects the Hub Operational-checks all-clear to the canonical positive-empty
treatment (filled CheckCircle in a green tile) at compact proportions.

- `SHELL_FG_CUTOVER="true"` is set in Vercel **Production** + **Preview (staging)** by CC.
- **Rollback:** unset / `"false"` `SHELL_FG_CUTOVER` — reverts only the shell for the two
  identities; the Hub, Reminders and Enquiries cutovers and everyone else's Current are unaffected.
- Code-only (no migration). Isolated worktree commit `49e09f7a` + this docs commit.
- **No manual step required from you** beyond the already-set env var.

---
## Future Glass Hub weather — WeatherAPI live locally; production setup pending (2026-12-07)

The Hub weather column (current conditions + 3-day forecast) is **fully wired and
live with genuine data locally**. Provider: **WeatherAPI.com** (free plan, 100k
calls/mo, commercial use permitted, server-side key — never exposed to the client,
no client component imports the adapter). Weather never blocks the Hub; graceful
states for not-configured / no-location / provider error.

Done locally (no action needed):
- ~~`WEATHERAPI_KEY` added to the local gitignored `.env`~~ (you'll rotate it).
- ~~`Agency.weatherPostcode` column (additive, nullable) applied to the **staging**
  DB (the one local dev uses) via a targeted `ALTER TABLE … ADD COLUMN IF NOT
  EXISTS`; Prisma client regenerated.~~
- ~~Location resolver reads `agency.weatherPostcode`; the director "Weather location"
  field is live in Account > Profile; `WEATHER_DEFAULT_POSTCODE` removed.~~

Production setup still required (held until you authorise):
- [ ] **Apply the column to PRODUCTION**: `prisma db push` (or a migration) to add
      `Agency.weatherPostcode` (nullable) to the prod DB **before** deploying the code
      (the resolver + action select/write the column). Do NOT deploy the code ahead
      of the column.
- [ ] **Set `WEATHERAPI_KEY`** in each deployed environment: `vercel env add
      WEATHERAPI_KEY` (production + preview). Use the **rotated** key, not the local
      one. Without it the column shows a graceful "Weather coming soon" state.
- [ ] **Each agency sets its postcode** in Account > Profile → Weather location
      (director-only). No office postcode is stored in the schema, so there is no
      default — unset agencies see "Set weather location".
- [ ] Note: independent progressor businesses (no `agencyId`) have no weather
      location field yet — they'd need an equivalent column on `ProgressionBusiness`.
      Flagged, not built.
- [ ] Commercial: WeatherAPI free tier permits commercial use at 100k/mo; the adapter
      caches 30 min per location (shared by normalised postcode), so call volume is
      tiny. No paid plan committed.

---

## "Connected to TSP" — apply the migration (2026-12-04)

The "Send to us" (hand a sale to TSP's own team) relationship is now a real
per-agency setting — `Agency.connectedToTsp` — toggled in the Command Centre
(agency → Settings tab → "Connected to TSP"). This REPLACES the old hardcoded
agency-name list / env var. The gate is enforced on the SERVER on BOTH the new-sale
create path AND the file-page handover path (the audit found handover let any agency
reach TSP), and the new-sale form + handover pill read the same flag so UI and server
never disagree. External-progressor agencies keep using their own marketplace
connection; this flag is TSP-only.

Migration `20261204160000_agency_connected_to_tsp` (additive, NOT NULL default
false) also **backfills** the flag to true for the 5 legacy agencies by name at
apply-time (Meldone, Oplah, Akeman, VIA, Danny Bailey). After that the flag is the
source of truth and renames don't matter.

- [ ] **Staging:** `prisma db push` (or `migrate deploy`), then confirm the right
      agencies show "Connected to TSP" on in the Command Centre (staging has only
      Akeman of the five).
- [ ] **Prod:** `prisma migrate deploy` (migration FILE already committed — do NOT
      hand-apply). Then verify the 5 legacy agencies are toggled on, and that the
      ~8 `progressor_managed` EXTERNAL-progressor agencies (Fearn Malone, Knights,
      Hopcroft, Naked., Matt Vann, Joshua Burn, Lyss, Hopcroft…) are correctly OFF.
- [ ] Deploy the code WITH/after the migration (the code selects the new column).
      No new env vars.

---

## Per-client inbound mailbox — apply the migration (2026-12-01)

New feature: a progression business can connect the mailbox an agency gave them
(e.g. `jo@fearnmalone.co.uk`) **for reading** on that client's Branding tab, so
buyer/seller replies get auto-filed on the matching sale — the read-side companion
to the sender set-up that was already there. It reuses the existing Outlook/IMAP
connection machinery; a per-client connection is tagged with the client `agencyId`
and its auto-filing is narrowed to that one agency (business ∩ agency, Law 7).

Schema change (additive, nullable — safe): `agencyId` added to `OutlookConnection`
and `ImapConnection`, migration `20261201120000_add_inbound_mailbox_agency`.

- [ ] **Staging:** `prisma db push` (or `migrate deploy`), smoke-test on a client page.
- [ ] **Prod:** `prisma migrate deploy` (migration FILE already committed — do NOT
      hand-apply). No new env vars: Outlook (`MICROSOFT_*`) and IMAP are already set.
- [ ] Not pushed yet — awaiting founder go-ahead. Flag-gated by
      `progressionBusinessesEnabled()` (existing flag), so it only shows for business owners.

---

## Moved 4 in-house Boardwalk files to Moves By Wright (2026-11-30)

Completing the 20-sale Boardwalk→MbW batch (16 were already with MbW). These 4 were
live, progressed in-house by Laura/Ruby; founder-approved to outsource them to Annalise
in their current state. Direct prod update (transactional, verified), mirroring the 16
— NOT the app's outsource button (which would have stamped the £5 immediately).

Per file: tagged to Moves By Wright, serviceType=outsourced, progressedBy=progressor,
outsourcedAt=now, **unassigned** (lands in Annalise's needs-assigning hub to claim),
isMigrated=true (so the £5 bills at exchange, folding into the deferred-to-Jan batch),
chaseRuleSnapshot copied from an existing MbW→Boardwalk file, CM (agentUserId) untouched,
no £5 stamped. Laura/Ruby no longer see these 4 (by design).

- 206 Butlers Walk BS5 8DA (CM Ester) · 9 The Beeches BS4 4ES (CM Holly) · 1 Green Oak
  Crescent BS5 6FB (CM Ester) · 40 Charlton Road BS15 1HB (CM Charlie Jackson).
- [ ] Minor tidy-up (optional): stray half-created DRAFT duplicates of Green Oak Crescent
  and Charlton Road exist (left untouched — not live).

---

## Professional MCP review for 4 January 2027

The [live workflow checklist](connected-intelligence/62-professional-workflows.md) includes the failed file comparison, implementation gaps, review branches and separate Claude and ChatGPT exercises. Staging remains on hold.

- [x] ~~Decide whether to apply the professional file page’s ownership, assignment, firm and draft restrictions to every MCP operation and enforce business membership on assignments.~~ See the approved rule under 30 December above.
- [x] ~~Decide whether a replacement buyer should remain in TSP or use a separate, single-use approval after the previous buyer’s records have been isolated.~~ See the approved rule under 30 December above.
- [ ] Recheck the approved [file alert privacy fix](connected-intelligence/62-professional-workflows.md#updates-across-files) with a former assignee in both TSP screens on staging. The local test hid all 13 alerts and preserved them for restored access. No further decision is needed on this fix.
- [ ] Before staging, check [Support read receipts](connected-intelligence/62-professional-workflows.md#shared-support-read-receipts) and the 6 am UK reminder boundary on the integrated build. Separately investigate the internal Command prospect reset skipping untouched rows when clocks differ.
- [ ] Review the stacked feature branches independently. Require a passing file comparison and an integrated permissions review before approving staging. Verify private Help evidence against the exact build. Only the owner publishes.
- [ ] After deployment approval and staged checks, use synthetic professional accounts and intercepted delivery. Record the outcome for each native client in the checklist before considering a separate production decision.

## Prod schema drift from MCP work — agent demo + bell broken (2026-11-30)

The agent-demo launcher showed "the demo is warming up" and the agent bell was
erroring. Root cause: the MCP work added `mcpEnabled` (Agency, User, SystemSetting),
`SystemSetting.mcpDeliveryMode`, and the `McpOAuthClient` / `McpOAuthGrant` tables to
the Prisma schema and `db push`-ed them to **staging only** — no migration file — so
prod's `migrate deploy` never created them. The wholesale `staging→master` push then
shipped the code that expects them, so full-row User/Agency/SystemSetting queries
failed ("column User.mcpEnabled does not exist").

- [x] **Hotfixed prod (2026-11-30):** added the 4 missing columns directly via SQL
  (additive, idempotent) — demo + bell restored, no redeploy needed. Migration
  `20261130130000_add_mcp_enabled_columns` committed (staging, `8aca0049`); it no-ops
  on the next deploy (IF NOT EXISTS) and keeps history clean.
- [ ] **MCP workstream: migrate the two OAuth tables to prod** — `McpOAuthClient` and
  `McpOAuthGrant` are still missing on prod (drifted). They're OAuth/RLS-sensitive and
  MCP is dark on prod, so they were deliberately left out of the hotfix. Add them with
  a proper migration **including any RLS** (see lib/mcp/db/canonical-rls.ts) before MCP
  goes live on prod.
- [ ] **Process fix:** MCP (and all) schema changes need a **migration file**, not a
  staging-only `db push` — otherwise prod drifts the moment code ships. Consider a
  pre-push `prisma migrate diff` check so additive drift can't reach prod silently.

---

## Marketplace guard for independent client agencies (2026-11-29)

Shipped to the `staging` branch (commit `f2eebff0`), NOT yet pushed to prod. A progression
business can no longer edit an independent (connected, not self-provisioned) client agency's own
brand or manage its roster. New column `ProgressionBusinessClient.provisionedByBusiness` +
migration `20261129130000_add_provisioned_by_business` (adds the column + backfills existing links).

The migration could **not** be applied from the build environment (the Supabase direct connection
on port 5432 is unreachable here, and the pgbouncer pooler won't take the DDL). So:

- [ ] **Apply the migration to staging before testing on staging.** The new code SELECTs the new
  column, so the staging app will error on the Clients workspace until the column exists. Either
  run `prisma migrate deploy` against staging, or `prisma db push` from a machine that can reach
  the staging DB directly. (Note: `db push` adds the column but does NOT run the backfill, so on
  staging every client will read as "independent" until the backfill SQL is also run — fine for
  staging testing, where the real clients don't exist.)
- [ ] **Prod applies at push via `migrate deploy`** (the migration file includes the backfill). After
  pushing, confirm the Vercel build ran the migration.
- [x] **Classification verified against prod (read-only, 2026-11-30) and confirmed by founder.** The
  auto-heuristic misclassified Boardwalk as managed, so the backfill is now explicit: every existing
  link starts MANAGED, then **Boardwalk Property Co** and **Knights Residential** are LOCKED
  (independent — brand + roster read-only, People trimmed). Knights is a real agency shared across both
  progression businesses, so both its links lock. All other MbW/KTC clients (Matt Vann, Lyss, Joshua
  Burn, Naked, Fearn Malone, Hopcroft, Katrina Barnes) stay managed. Forward: self-connecting agencies
  default to locked; only invited clients are managed.
- [ ] **Local only:** a `prisma generate` was run with `--no-engine` here (the engine DLL was locked
  by a running dev server). Restart the dev server and run `npx prisma generate` to restore the
  engine-bearing client for local runs. Deploys regenerate fresh, so this does not affect staging/prod.

---

## MCP (Connected Intelligence) — STAGING acceptance test (2026-11-29)

MCP is live + verified on **staging only** (no production change); delivery is forced **intercept**
and `EMAIL_SANDBOX_MODE=true`, so staging cannot send any real client comms.

**Designated acceptance-test identity: `emily@hartwellpartners.co.uk` (Emily Chen, director, Hartwell
& Partners).** This is the sole enabled MCP account for ALL remaining staging acceptance testing.

**Identity realignment (2026-11-29) — DONE:** the earlier handover had mistakenly pointed the
Claude-desktop *connection* at `ellis+boardwalk@thesalesprogressor.co.uk`. Now corrected:
- [x] **Emily enabled for MCP** — `User.mcpEnabled = true` for `emily@hartwellpartners.co.uk`
  (verified: director, Hartwell & Partners, active; agency + global already on; delivery `intercept`).
- [x] **`ellis+boardwalk` disabled for MCP** (`mcpEnabled = false`) and its live MCP connection(s)
  **revoked** (all 5 grants now revoked). **Emily is the SOLE enabled MCP user.**
- [ ] **YOU: reconnect Claude desktop authenticating AS Emily** (`emily@hartwellpartners.co.uk` /
  `password`), and sign into the approval page as Emily too, so the tool-calling identity and the
  approval identity match (an approval can only be confirmed by the same user that proposed it).

**Separation:** `ellis+boardwalk@thesalesprogressor.co.uk` is only a STAGING test director in Hartwell
& Partners. It is unrelated to the future **production Boardwalk pilot** (Boardwalk Property Co), which
stays entirely separate.

**Connector URL / login:** connector `https://salesprogressor-git-staging-ellis-askeys-projects.vercel.app/api/mcp`;
both staging test logins (`emily@…`, `ellis+boardwalk@…`) are currently `password` (email + password;
no TOTP).

**Note:** the permanent staging connector alias is manually pinned to the verified deployment. If a
later staging code change needs deploying for MCP, I'll re-point + re-verify it deliberately.

---

## Boardwalk → Moves by Wright onboarding (2026-11-29)

Connecting **Boardwalk Property Co** as a client of **Moves By Wright** (Annalise) at
**£250 flat/sale**, importing 20 in-progress sales silently (stamped to MbW, awaiting her
assignment, chases held) for Monday. Plan in chat; build on staging in progress.

**Your manual steps:**
- [ ] **Confirm `annalise@boardwalkpropertyco.com` is a real mailbox** Boardwalk have created and Annalise can access. We'll send client emails *as* that address (it's deliverable on their authenticated domain); but replies route there, so it must be a live inbox or replies bounce. Boardwalk's existing verified address is `updates@boardwalkpropertyco.com` — if the `annalise@` box can't be ready, we fall back to that.
- [ ] **Confirm how Moves by Wright is billed** (auto-collect vs manual invoice). `PROGRESSION_BILLING_COLLECT` pulled **blank** from prod Vercel — if collection is genuinely off, the deferred **£100** (20 × £5) will *show* on MbW's January bill but won't auto-charge. (`PROGRESSION_BUSINESSES_ENABLED` also pulled blank, yet the feature is clearly live — MbW has 27 files — so likely the values are hidden from `vercel env pull`, not actually off. Worth a glance in the dashboard.)
- [ ] Hand over the 20-sale CSV when requested.

---

## MCP productionisation — Gate 0 + Phase 1 (2026-11-29)

**Gate-0 live checks (read-only, authorised) — results on file:** staging migration role
`postgres` is `BYPASSRLS` + `CREATEROLE` + owns the target tables (so the Slice-5 role/RLS
migration is feasible and inert for the app role); RLS is currently OFF on all target tables
with no existing policies; the slice-3 dedup unique index is present. Prod pilot account
`ellis+boardwalk@thesalesprogressor.co.uk` = **director @ "Boardwalk Property Co"** (70 active
sales), `canViewAllFiles=true`, active, non-privileged → agency scope (allowed under ADR-019).

**Staging test account created (the one authorised staging write):**
- Email: `ellis+boardwalk@thesalesprogressor.co.uk` (staging) — director @ **Hartwell & Partners** (118 active test sales), `canViewAllFiles=true`.
- **Password: NOT stored here** (removed 2026-11-29 — no plaintext credentials in source-controlled files). The initial password was generated locally and is no longer recorded anywhere in the repo.
- **Secure rotation procedure (do this yourself; no Claude staging write without approval):** set a fresh password from the staging Supabase SQL editor, which hashes it in the query so no plaintext is stored or transmitted through a file:
  ```sql
  -- staging project etidawkbqctarmsdjoxp, SQL editor
  update "User"
  set password = crypt('<your-new-password>', gen_salt('bf', 10)),
      "sessionVersion" = "sessionVersion" + 1   -- invalidates any existing session/MCP token
  where lower(email) = lower('ellis+boardwalk@thesalesprogressor.co.uk');
  ```
  (`pgcrypto` is available on Supabase; `crypt(..., gen_salt('bf',10))` produces a bcrypt hash the app's login accepts. Bumping `sessionVersion` is the revocation lever.) Alternatively use the normal "forgot password" flow on staging. Keep the chosen password in your own password manager, never in the repo.
- It is inert until MCP serves on staging (Phase 3/4). You can already use it to sanity-check staging login.

**Your manual steps (later phases, NOT yet):**
- [ ] Phase 3/4: set `EMAIL_SANDBOX_MODE=true` on the **staging** Vercel env before MCP serves there (hard email interception), and confirm VAPID keys are **unset** on staging (stops web-push to real contacts). Both are preconditions the plan will re-verify at the delivery boundary.
- [ ] Phase 3: provision the `tsp_mcp` DB-role password as a Vercel env secret (never committed) + an `MCP_DATABASE_URL` for the restricted client (pooler flags + `connection_limit=1`).
- [ ] No action required for Phase 1 (dev-only; nothing shipped to staging/prod beyond the test account above).

Full plan + ADRs: `docs/active/connected-intelligence/22-productionisation-plan.md`, `03-adr-register.md` (ADR-016…024).

---

## Progression invoice suite — prod migration (2026-11-27)

**What shipped (staging only):** the full client-invoice suite for external sales-progression businesses (critique 2026-11-25), in three commits — Phase 1 (design a branded invoice: template/colour/logo/typeface/fields/message, on Settings → Business), Phase 2 (Send invoice → emails the client agency's director the branded PDF + a tracked ledger at Settings → Invoices with paid/overdue/mark-paid), Phase 3 (schedule: auto-issue monthly on the 1st + a day-before-completion reminder). **Click-to-pay is deliberately excluded** — it needs the payment-processor decision (Stripe Connect vs the progressor's own pay link); the pay button stays an illustrative mock until you decide.

**Your manual steps:**
1. **Production database migration (the gate).** Three *additive, nullable* schema changes are applied to **staging** (via `db push`, since direct-host migrate is IPv6-blocked here) but **NOT production**:
   - `ProgressionBusiness.invoiceDesign` (Json) + `invoiceLogoPath` (String?)
   - new `ClientInvoice` table
   - `ProgressionBusiness.invoiceAutoMonthly` + `invoiceRemindDayBefore` (Boolean, default false)
   All additive/nullable, so existing rows are unchanged. Apply to prod **with your go** — either a prod `db push` (matches how staging was done) or a generated migration via `migrate deploy` (team convention). The code must not ship to prod before this runs, or the new selects/writes will error.
2. **Feature flag:** this is all gated by `PROGRESSION_BUSINESSES_ENABLED` (already the switch for the external-SP product). No new env var. The two new crons authenticate with the existing `CRON_SECRET`.
3. **Logo storage:** reuses the existing public `agency-logos` bucket (path prefix `biz-`), so **no new bucket** to create.

**Not done by design:** nothing is pushed to prod / deployed — `staging` branch holds 3 commits (`29630bb4` Phase 1, then Phase 2, `8d74394e` Phase 3) that are **not pushed**. Click-to-pay pending your payment-path decision.

---

## Agent demo — prod image assets (2026-11-24)

**What shipped:** the interactive agent demo (an external sales-progression business sends an agent a live example of the real file). A business owner gets their link at Progression settings → Client portal → "Show an agent the experience". Each agent who opens it gets their own sealed-off, isolated sandbox (no real data, nothing sends). See `docs/active/agent-demo/SPEC.md`.

**Your manual steps:**
1. **Upload the demo images to PROD image storage** (same assets the onboarding demo / portal preview use): the house photo at `demo/house.png` and the demo agent avatar at `demo-agent.png` in the public avatars bucket. Without these the demo file shows broken images on prod. (They already exist on staging if the onboarding demo works there.)
2. **Optional env var:** `AGENT_DEMO_SECRET` signs the per-business launch link. If unset it falls back to `NEXTAUTH_SECRET` (fine). Set a dedicated one only if you want to rotate demo links independently of sessions.

**Not yet built (flagged in the SPEC):** colour/logo branding of the demo per business (only the business NAME brands it today — needs a brand-colour field on the progression business). And the end-to-end flow still wants a live smoke test.

---

## Connect your CRM — logos, prod migration, dev restart (2026-11-14)

**What shipped:** the agent "Connect your CRM" page (Account → Connect your CRM, directors + negotiators) + the Command Centre demand view (Command Centre → CRM requests). It's honest demand-capture (two-way CRM sync isn't built): "Request" saves a `CrmConnectionRequest` row; the Command Centre ranks demand. Critique #289.

**Your manual steps:**
1. ~~**Logos.** Drop the CRM logos into `public/crm-logos/`.~~ **Done (2026-11-14):** 9 logos applied (Reapit, Alto, Jupix, Street, Expert Agent, Rex, Apex27, Loop, GNB). CRMs without a logo are now **hidden** from the page (founder decision). Two follow-ups if you want them shown:
   - **Dezrez** — the file you sent (`dezrez.htm`) was a saved webpage, not an image. Send a real logo (PNG/SVG) and I'll add + unhide it.
   - **Gnomen, AgentPro, Openview, Vault EA, Acquaint, 10ninety, MRI** — hidden (no logo supplied). Send logos to include any of them. (Agents can still request an unlisted CRM via the search box's "Request it anyway".)
2. **Production database migration.** The new `CrmConnectionRequest` table is already applied to **staging**. For **production**, the migration `prisma/migrations/20261114170000_add_crm_connection_request/` applies on the next prod deploy's `prisma migrate deploy` (the standard prod path — no hand-apply).
3. **Local dev restart.** The staging table exists, but the running local dev server holds the pre-change Prisma client in memory (Windows locked the engine during `prisma generate`, so the regenerated client is on disk but not loaded). **Restart the dev server** to exercise the page locally.

**Notes:**
- Agents only: gated to `director` / `negotiator` with an `agencyId`. Counts are real (anonymous aggregate) with "Be the first to ask" before any; no seeded/fake numbers.
- Logos are the only thing standing between this and finished.

---

## Platform Updates — add the read-only GitHub token (2026-11-12)

**Why:** Phase 3 auto-drafts Platform Updates from each production release. To read *what changed* in a release it calls the GitHub API (read-only). Without the token the automation simply does nothing (safe) — it starts working the moment the token is set. This is a NEW third-party integration (GitHub API), flagged here for your sign-off.

**What to do (one-time, ~2 minutes):**
1. GitHub → **Settings → Developer settings → Personal access tokens → Fine-grained tokens → Generate new token**.
2. **Resource owner:** your account (`ellis-askey`). **Repository access:** *Only select repositories* → `sales-progressor`.
3. **Permissions:** Repository permissions → **Contents: Read-only**. Nothing else. (No write, no org, no other repos.)
4. **Expiration:** your call (e.g. 1 year — set a reminder to rotate).
5. Generate, copy the token.
6. Vercel → the Sales Progressor project → **Settings → Environment Variables** → add `GITHUB_TOKEN` = the token, scoped to **Production** only. Redeploy (or it's picked up on the next prod deploy).

**Notes:**
- Read-only + single-repo + contents-only is the least privilege that works.
- The automation only runs on **production** and only creates **Hidden** drafts — it never publishes. You review them in **Command Centre → Platform updates**.
- Until the token is set, releases are left for it to catch up on once configured (nothing is lost, nothing is drafted).

**Your calls:**
- [ ] Approve adding the GitHub read token (you already approved the approach).
- [ ] Create the token + add `GITHUB_TOKEN` to Vercel Production.

---

## Voice typing — confirm the sub-processor wording (2026-11-10)

**Why:** the new voice-typing feature (dictation mic in the email composers, LIVE PROD) routes the agent's spoken audio to the **browser's** built-in speech service for transcription (Chrome/Edge → Google, Safari → Apple). Audio never touches our servers and isn't stored by us, but it's a sub-processor flow worth a founder sign-off. CC has already drafted the entries in your voice.

**Done by CC (review + sign off):**
- Expanded the **Google** row in `app/privacy/page.tsx` (fuller prose: voice typing, browser-determined provider, audio not stored).
- Expanded the **Google** row in `app/legal/dpa/page.tsx` (terse style).
- Added a line to `docs/compliance/dpia/final-audit/DATA-PROCESSING-INVENTORY.md`.

**Your calls:**
1. **Safari / Apple:** the privacy prose says "other browsers use their own provider" and the DPIA names Apple for Safari. Apple is **not** a separately listed sub-processor. If Safari dictation is a realistic path for your users, decide whether to add an Apple row; if not (your users are Chrome), the current wording is accurate for how it's used.
2. Confirm you're happy with the Google-row placement vs. a standalone "voice typing" row.

---

## Raise the Supabase pooler's max client connections (2026-11-10, URGENT follow-up)

**Why:** a prod incident on 2026-11-10 took the app down app-wide (portal, hub, comms, command all 500'd) with `FATAL: (EMAXCONN) max client connections reached, limit: 200`. The pooler's **client-connection ceiling is 200**, and `instances x connection_limit` blew past it under deploy churn + the 15-min mailbox cron + traffic. Hot-fix (commit `81e45aef`) cut `connection_limit` from 10 to **3** in `lib/prisma.ts`, which throttles the per-instance footprint but makes the agent file-shell's parallel queries a little slower.

**Action:** in the **Supabase dashboard → Database → Connection pooling**, raise the pooler's **max client connections** well above 200 (e.g. 500+; check the compute add-on tier allows it). Once raised, we can restore `connection_limit` toward 10 in `lib/prisma.ts` to get the file-shell speed back.

**Until then:** leave `connection_limit=3`. If EMAXCONN recurs before the ceiling is raised, it can go lower (2) as an emergency throttle.

---

## WhatsApp media durability — redeploy the bridge (2026-11-09)

The WhatsApp media fix (commit `fe8a159b`, critique #287) is **bridge code** — it does not reach prod via a Vercel deploy. The bridge runs separately on Railway, so it needs a **redeploy** to take effect, plus one new volume path.

**Why:** inbound WhatsApp media (photos / voice notes / documents) was fire-and-forget — a single failed download or a single failed POST during an endpoint wobble lost the file for good (prod showed whole outage windows, e.g. 18–22 Oct, where every text landed but nearly all media died). The fix gives media the same disk-backed retry queue the text already has, retries the Baileys download, and keeps media queued until the message is ingested.

**Actions:**
1. **Redeploy the `whatsapp-bridge` service on Railway** (deploy the current branch once this reaches it). The one-line endpoint change (`attached` field) ships with the normal Vercel deploy; the bridge is the part that needs the manual redeploy.
2. **Add two queue dirs on the persistent volume.** Set `MEDIA_QUEUE_DIR=/data/media-queue` and `DOWNLOAD_QUEUE_DIR=/data/download-queue` (alongside the existing `AUTH_DIR=/data/auth` and `QUEUE_DIR=/data/queue`). They default to `./…`, but without the volume a redeploy would wipe anything still waiting to retry. (`MEDIA_QUEUE_DIR` = media whose upload failed; `DOWNLOAD_QUEUE_DIR` = media whose download from WhatsApp failed and is being re-fetched.)

**Note on the past gaps:** this fixes forward only. Media already dropped (mediaUrl null, pre-fix) is gone — WhatsApp expires media after ~2 weeks, so the old misses can't be back-fetched. No data migration will recover them.

---

## Boardwalk "Migrate Sale" — go-live steps (2026-11-01)

New self-service **Migrate Sale** feature, built on the `staging` branch, **ships fully dark**. Three things are needed to turn it on and make it work:

1. **Set the agency allowlist env var.** The feature is gated to agencies listed in `MIGRATE_SALE_AGENCY_IDS` (comma-separated DB agency ids; empty/unset = off for everyone). Once Boardwalk Property Co's agency row exists, add its **database id** to this env var in Vercel (staging first, then production). No code change or redeploy of logic is needed — the nav entry, the page, and the server action all read this one list. Until it's set, nothing is exposed.

2. **Apply the migration to PRODUCTION before the code reaches prod.** Migration `20261101120000_boardwalk_migration_fields` adds three nullable columns to `PropertyTransaction` (`migratedAt`, `migrationIdempotencyKey`, `migrationFinalizedAt`) + one unique index. **Applied to STAGING** (via the pooler) and verified. It is additive and idempotent (`IF NOT EXISTS`). **Action:** when promoting to prod, run `prisma migrate deploy` against prod (or paste the SQL from that migration's `migration.sql` into the prod Supabase SQL editor) **before** deploying the code. The file-page query selects all scalar columns, so code-before-columns would error. DB first, code second.

3. **Local dev only — restart the dev server + `npx prisma generate`.** The build couldn't refresh the Prisma query engine (`EPERM` — the running dev server holds the `.dll`). The generated **types** are current (tsc is clean), but the **runtime engine** won't know the three new columns until it's regenerated. Stop the local dev server, run `npx prisma generate`, restart. **Vercel builds regenerate the client automatically, so preview/production deploys are unaffected.**

**Not yet runtime-tested end to end.** Because of the engine lock above I could not drive a live import against the app during the build. Verified: `tsc` clean project-wide; 37 unit tests pass (incl. 7 new covering the migrated chase-anchor flooring); the staging DDL is applied; and the silent-import path provably contains no email/push/invite/chase calls. Worth a manual staging run once the env var + regen are in place: import a sale with several historical milestones, confirm (a) the file opens at the right stage with the real historical dates, (b) no client/solicitor emails or chases fire, (c) importing the same memo twice doesn't create a duplicate, (d) after you clear the client-emails pause on the file, normal weekly updates + forward chases resume (dated from import, not retrospectively).

---

## Apply the reactivation migration to PRODUCTION before this ships to prod (2026-10-31)

The "reactivate a withdrawn file" feature (#10 from the recent-work review) added two columns to `PropertyTransaction`: `withdrawnAt` and `chainReconnectPending` (migration `20261031120000_transaction_reactivation`). **It has been applied to STAGING** (via the pooler) and verified, but **not to production.** The file-page query selects all scalar columns, so if this code reaches prod before the columns exist, every file page will error.

**Action:** when promoting to prod, apply the migration to the prod DB first (`prisma migrate deploy` against prod, or run the two `ALTER TABLE` statements from `prisma/migrations/20261031120000_transaction_reactivation/migration.sql` in the prod Supabase SQL editor), THEN deploy the code. Order matters: DB first, code second.

**Also — not yet runtime-tested.** The reactivation path (withdraw a file, then set it back to Active) typechecks and the migration is applied on staging, but I could not drive the flow end to end (no running app during the build). Worth a manual staging test: withdraw a file that has live reminders/chases + is in a chain, wait, set it back to Active, and confirm the reminders/chases come back with sensible (not overdue) dates and the "reconnect the chain" prompt appears.

---

## Finish domain authentication for Akeman Residential (2026-10-26)

Akeman sends client emails from `ellis@akeman-residential.co.uk` as a **single-sender-verified** address only — their **domain** auth is incomplete (`VerifiedDomain` row for `akeman-residential.co.uk` is `status: pending`, not `verified`). Consequence: mail is DKIM-signed as `sendgrid.net`, not their own domain, so recipients' clients are more likely to block the logo image and treat it as a less-trusted sender (weaker inbox placement).

**Action:** add the CNAME records SendGrid provides for `akeman-residential.co.uk` (SendGrid → Sender Authentication → Authenticate Your Domain) to the domain's DNS, then verify. Once SendGrid shows it verified, the nightly stamp flips the `VerifiedDomain` row to `verified`. This reduces image-blocking for their clients and improves deliverability. DNS change is on the agency's side (or Ellis on their behalf) — nothing to deploy.

---

## WhatsApp read-only launch — SIGNED OFF, pending rehearsal (2026-10-19)

**Code sign-off given 2026-10-19.** Everything below is built, typechecked, and unit-tested (98 tests green), sitting on staging UNPUSHED across seven commits: capture-first pivot (ffb63243), bridge health watchdog + honest status (bbc74b6a), reading-room parked (b61f18ec), business-member connections card (de516c4b), loosened group naming (0f79056a), scoped recent-history backfill (436da9a2), plus the pivot's test fixes. The one thing that has NOT happened: a human doing the business-member flow end to end. That rehearsal is the launch gate.

**Launch sequence (in order, ~20 min):**

1. Say "push" → staging deploys. Check BOTH deploys: Vercel (app) and Railway → Deployments (the bridge backfill + honest-status changes only apply once Railway rebuilds from its tracked branch — confirm which branch that is while there).
2. **Rehearse once as a business member:** test business-member login → Settings → Connections → link a WhatsApp via QR → name a group `Sale of {address on their book} Progression` (deliberately exercising the loosened rules) → send a message → confirm it appears read-only on that file's WhatsApp tab, and on NO file outside their book.
3. Command Centre → WhatsApp → press **"Convert a batch"** until zero remaining (files the recovered history into the per-file conversation views).
4. Promote to prod. The watchdog email (to ellisaskey@googlemail.com, env already set) starts on the first 07:00/15:00 run after the prod deploy.

**Crib sheet for announcing it to agencies / progression companies:**
- Link once: Settings → Connections → WhatsApp → tick consent → scan the QR (like WhatsApp Web). Nothing changes on the phone.
- Group names must START with `Sale of` or `Purchase of` (singular — "Sales of" fails), then the address as it appears on the file. Extra words after the address are fine ("Sale of 5 James Drive Progression"); common street abbreviations are fine ("5 James Dr").
- The sale must exist on TSP before the chatting matters: a misnamed group or a missing file means those messages are dropped (recent history is picked up at link time, but don't lean on it).
- Groups only — one-to-one chats are never read. Read-only — they reply from their own phone/WhatsApp Desktop.
- Honest caveat to pass on: unofficial linked-device connection, small risk to the number, occasional re-scan possible.

---

## WhatsApp pivot — Railway volume check for agent/business connections (2026-10-18)

The capture-first pivot is built: every captured message now files into proper conversation threads, the WhatsApp tab + reading-room inbox are open to all roles, and agents AND progression-business members can link their own WhatsApp via QR (business capture is scoped to their own files). One infrastructure check only you can do:

1. ~~**Railway → the whatsapp-bridge service → confirm a Volume is attached** and the `AUTH_DIR` env var points inside it.~~ **Done 2026-10-19** during the outage rescue: `sales-progressor-volume` attached, `AUTH_DIR` + `QUEUE_DIR` set on it, and the internal session survived the trial-expiry outage on disk (WhatsApp unlinked it server-side, which no volume can prevent).
2. ~~Quick proof: pair a test connection (any phone), redeploy the Railway service, confirm it comes back without re-scanning.~~ Superseded by the launch rehearsal above.
3. After the next prod deploy, press **"Convert a batch"** on Command Centre → WhatsApp (repeat until it reports zero remaining) — this files all previously-captured history into the new conversation views. (Also step 3 of the launch sequence above.)

The Meta/Cloud setup checklist below is now OPTIONAL (parked plan — only needed if we ever want sending/automation).

---

## WhatsApp Cloud API — Phase 1 external setup (2026-10-12)

The code side of Phase 1 (docs/active/whatsapp-rebuild/REBUILD_PLAN.md §G P1) is built: official webhook endpoint, send client, encrypted number registry, idempotent event store, and a founder-only test card on Command Centre → WhatsApp. It is DARK until you do the Meta-side setup. The Baileys bridge is completely untouched and keeps running.

**Database first:** run `npm run db:push` once before testing on local/staging (adds `WhatsAppBusinessNumber` + `WhatsAppCloudEvent` — additive). Production applies migration `20261012210000_whatsapp_cloud_phase1` automatically on the next prod deploy.

**Meta setup, in order (roughly 1–2 hours of clicking, then waiting):**
1. **Business portfolio + verification** — business.facebook.com → Settings → Business verification. Submit TSP's company details (Companies House record, proof of address). Verification is not needed to start messaging, but start it NOW: it gates the 2,000-message tier, the 20-number cap, Tech Provider later, and the OBA badge for groups. Also enable two-step verification on the portfolio.
2. **New phone number** — buy a dedicated mobile number (or voice-capable landline with no IVR). Do NOT use +447508862929 for anything here.
3. **Meta app** — developers.facebook.com → Create App → type Business → add the WhatsApp product, attached to the TSP portfolio.
4. **Register the number** — App Dashboard → WhatsApp → API Setup → add the new number, verify by SMS/voice, set display name "The Sales Progressor". Note the **Phone number ID** and **WABA ID** shown there.
5. **Permanent token** — Business Settings → System users → create an admin system user → Generate token for the app with `whatsapp_business_messaging`, `whatsapp_business_management`, `business_management`, expiry **never**. Copy it once.
6. **App secret** — App Dashboard → App settings → Basic → App secret.
7. **Env vars** — set in Vercel (prod + staging, different verify tokens fine) and `.env.local`:
   `WHATSAPP_CLOUD_ACCESS_TOKEN`, `WHATSAPP_CLOUD_PHONE_NUMBER_ID`, `WHATSAPP_CLOUD_WABA_ID`, `WHATSAPP_CLOUD_APP_SECRET`, `WHATSAPP_CLOUD_VERIFY_TOKEN` (any string you make up — `openssl rand -hex 16`).
8. **Webhook** — App Dashboard → WhatsApp → Configuration → Callback URL: `https://portal.thesalesprogressor.co.uk/api/webhooks/whatsapp`, Verify token: the value from step 7 → Verify and save (the endpoint answers the handshake once the env vars are deployed — so deploy step 7 first). Then under Webhook fields, **subscribe to `messages`**.
9. **Payment method** — WhatsApp Manager → Billing: add a card (per-message billing; without it, delivery stops after tiny free tiers).
10. **Prove it** — Command Centre → WhatsApp → "Official Cloud API" card: type your own mobile, Send test message, and watch sent → delivered → read light up from Meta's real webhooks. Then WhatsApp-reply to that message from your phone and the card's "Events in 24h" message count should tick up. That's Phase 1's exit test passed.
11. **Diarise for later (not blocking):** after the number is 30 days old + portfolio verified + display name approved → submit the free **Official Business Account** request in WhatsApp Manager (this is the groups gate for Phase 6). And submit the first utility template drafts when Phase 5 approaches.

---

## Fix Vercel's stuck staging URL — dashboard check (perf audit F3, 2026-10-12)

The staging link (`salesprogressor-git-staging-….vercel.app`) does not follow new builds: staging deployments go Ready, correctly tagged with the staging branch, but Vercel never repoints the URL (confirmed by controlled test 2026-10-12 — a Ready staging build sat 20+ minutes while the URL kept serving the manually-set one). This is why staging silently served weeks-old code for most of September/October. The cause is in dashboard-only settings the CLI can't read.

**Interim workaround (already in place):** after any staging push, run `npm run staging:alias` — it waits for the newest staging build to go Ready and repoints the URL. CC runs it automatically when it pushes.

**What to check in the dashboard (5 minutes):**
1. Vercel → `salesprogressor` project → **Settings → Git**: confirm the connected repo is `ellis-askey/sales-progressor` and there's no "Ignored Build Step" or branch filter that would stop staging previews being treated normally.
2. **Settings → Domains**: look for an entry like `salesprogressor-git-staging-…vercel.app`. If it's listed as a custom domain pinned to a specific deployment/branch in an unusual way, remove it — the git-branch URL should be automatic, not a managed domain entry.
3. There's also an old sibling project (`full`) connected to the same repo (visible in the alias list). If it still has git integration enabled, consider disconnecting it — two projects watching one repo is a classic source of weird preview behaviour.
4. After any change: push anything to staging and see whether the URL repoints on its own (no `npm run staging:alias`). If it does, tell CC — the workaround script then gets deleted per its registry entry.

---

## Apply the `sharedWithContactIds` column to staging (Log an update · Phase 6c, 2026-10-11)

Phase 6c ("Who sees this" sharing control) adds one additive column — `OutboundMessage.sharedWithContactIds` (`TEXT[] default '{}'`). The schema + a prod migration are committed, but my sandbox can't reach the staging DB directly (`db.etidawkbqctarmsdjoxp.supabase.co:5432` is IPv6-only / unreachable from the sandbox, same pattern as the Elevra DB), so I couldn't run the staging push myself.

**Before testing Phase 6c on local :3001** (your local uses the staging DB), apply the column once:

1. In the repo: `npm run db:push` (runs `prisma db push` against `DATABASE_URL`, which points at staging). It's additive — adds the column, no data change.
2. That's it for staging + local. **Production** gets it automatically on the next prod deploy — Vercel runs `migrate deploy`, which applies the committed migration `20261010234900_outbound_message_shared_with_contact_ids`.

If `db push` warns about anything beyond adding this column, stop and tell me (it shouldn't — the only schema delta is the new column).

---

## Apply the ChainNodeStepMark table to staging (Confirm progress on check-ins, critique #235, 2026-10-11)

The Chains → Check-ins "Confirm progress" pills store marks in a new table, `ChainNodeStepMark` (one row per link + side + step). Schema + prod migration (`20261011210000_chain_node_step_marks`) are committed, but the staging DB is IPv6-only from my sandbox so I couldn't push it myself — same situation as the Phase 6c column above:

1. **Before testing the pills on local :3001**: run `npm run db:push` once (additive — one new table, no data change).
2. **Production** applies the committed migration automatically on the next prod deploy via `migrate deploy`. Nothing else to do.

If this lands in the same `db push` as the Phase 6c one above, one run covers both.

---

## Refresh the local EPC_API_KEY (sold-for game prototype, 2026-10-10)

**Prod is fine — Ellis confirmed EPC lookups working live on prod, 2026-10-11.** Only the copy of `EPC_API_KEY` in local `.env.local` returns 403 Forbidden from the register, so EPC enrichment (floor area + band on `/dev/sold-for` cards, and the Property Intel card's EPC lookup) is dark in **local dev only**. Optional, the fields hide gracefully:

1. Copy the working token from the Vercel production env var (or grab a fresh one from the EPC register's "my account" page).
2. Replace `EPC_API_KEY` in `.env.local` with it (used verbatim, not base64-encoded).

---

## Turn on Speed Insights in Vercel (perf audit Track 1, 2026-10-10)

The agent app now mounts Vercel's real-user speed monitoring (`<SpeedInsights/>` in `app/agent/layout.tsx`), so every real session reports Core Web Vitals per route.

1. **No dashboard toggle needed** (verified 2026-10-11: the Speed Insights tab shows a "Get Started" page — Vercel activates automatically on first data; its steps 1 and 2, package + component, are already done in commit `56b866d8` on staging).
2. **The only remaining step is deploying that commit to production** via the normal staging → master flow. Within minutes of the first real page view, the Get Started screen becomes the charts.
3. Free tier (10k data points/month) is plenty at current usage; no card needed. After a few days the dashboard shows which routes are slowest for real users — the ongoing scoreboard the perf audit's fixes get judged against.

Also pre-wired (nothing to do yet): PostHog web-vitals capture is enabled in the PostHog init config, but stays dormant until `NEXT_PUBLIC_POSTHOG_KEY` is set (the existing "pending DPA + key" item).

---

## Client "mailbox" sending path — set the sender postal address + live-test (2026-10-10)

New guided **Sending address** card (client workspace Branding tab + business Emails tab) now offers a no-DNS **single-sender** method: the progressor enters a mailbox the agency gave them (e.g. `you@theiragency.co.uk`), SendGrid emails it a verification link, and once clicked we send that client's emails from it. This is brand-new plumbing to SendGrid's Single Sender Verification API — it **must be live-tested before onboarding** (it can't be verified from code):

1. **Set the SendGrid sender postal address in Vercel production** (SendGrid requires a physical address on every single sender, CAN-SPAM). Add: `SENDGRID_SENDER_ADDRESS`, `SENDGRID_SENDER_CITY`, `SENDGRID_SENDER_COUNTRY`, and optionally `SENDGRID_SENDER_ZIP` — set these to The Sales Progressor's real registered address. Until set, the code falls back to placeholder values ("The Sales Progressor / London / United Kingdom") which SendGrid will accept but which aren't your real registered address.
2. **Live-test the full cycle once** on staging or prod: open a client's Branding tab → Sending address → "I have an email address for this agency" → enter a real test mailbox you control on a non-personal domain → confirm SendGrid's verification email arrives → click the link → hit "Check verification" → confirm it flips to the green "You're all set" state and that a subsequent client email actually sends from that address. (The nightly `check-domains` cron also flips the verified flag, so even without clicking "Check" it should verify within a day.)
3. **No migration.** This reuses existing columns (`Agency.quoteSenderEmail/quoteSenderVerified`, `ProgressionBusiness.senderEmail/senderDomain/senderVerified`). Nothing to apply.
4. **Note:** the domain (DNS) method was already working and is unchanged. Only the mailbox method is new.

---

## Enable reply-capture for connected-mailbox agents (eXp etc.) (2026-10-07)

Replies to the per-file emails we send for a **connected-mailbox agent** (e.g. Danny on eXp UK / Zoho) can't be captured by reading their inbox — the provider throttles our IMAP reads. Reply-capture fixes this: those emails set Reply-To to `reply+<token>@<REPLY_CAPTURE_DOMAIN>`, a reply hits the existing SendGrid Inbound Parse webhook, and we file it onto the file **and** forward it to the agent's own inbox. It ships **DARK** — nothing changes until the env var below is set.

1. **Set `REPLY_CAPTURE_DOMAIN` in Vercel production.** Easiest: reuse the already-live inbound host — `REPLY_CAPTURE_DOMAIN=reply.salesprogressorapp.co.uk` (its MX already points at `mx.sendgrid.net` and it's already an Inbound Parse host pointing at `/api/webhooks/sendgrid-inbound`). The moment it's set, connected-mailbox agents' replies start being captured. Unset = feature off (Reply-To stays the agent's own address, exactly as today).
2. **(Optional, cleaner) Use a dedicated operational subdomain** — e.g. `reply.thesalesprogressor.co.uk` — to keep operational replies off the outreach domain. Requires: add an MX record for that subdomain → `mx.sendgrid.net`; add it as a SendGrid Inbound Parse host pointing at `…/api/webhooks/sendgrid-inbound`; then set `REPLY_CAPTURE_DOMAIN` to it. Don't point the env at a subdomain whose MX/Inbound Parse isn't live yet, or replies would bounce.
3. **Migration** `20261007160000_transaction_reply_token` adds `PropertyTransaction.replyToken` — applies to prod on the next `migrate deploy` (staging via db push). Verify the Vercel build is green after the staging→master push.

---

## ~~Apply the `feeModel` column to staging (progression fee engine, 2026-10-01)~~ DONE 2026-10-01

~~The client fee engine adds a `feeModel JSONB` column to `ProgressionBusinessClient`.~~

**Done by CC 2026-10-01.** `prisma db push` couldn't reach the **direct** connection (`db.etidawkbqctarmsdjoxp…:5432`, the known Supabase direct-connection issue), so the column was applied through the reachable **pooler** via `$executeRawUnsafe('ALTER TABLE "ProgressionBusinessClient" ADD COLUMN IF NOT EXISTS "feeModel" JSONB')`, verified present, and the `:3001` dev server was restarted to load the regenerated client. **Prod** still gets it from the committed migration `prisma/migrations/20261001090000_progression_client_fee_model` on the next `migrate deploy` — just verify the Vercel build is green after the staging→master push.

---

## Enable spam-complaint events + confirm outreach opt-out (AI Outreach Phase 1, 2026-09-27)

Phase 1 made cold outreach safe and lawful to send: every outreach email now carries an **unsubscribe link + one-click List-Unsubscribe header**, replies saying "unsubscribe/stop" auto-suppress, spam complaints auto-suppress, and addresses at dead domains are checked and skipped before sending. Two manual steps make the complaint half fully live, plus two optional niceties:

1. **Enable the `spamreport` event in SendGrid** (required for auto-suppression on complaints). SendGrid → Settings → Mail Settings → **Event Webhook** → edit the existing webhook (URL `…/api/webhooks/sendgrid-bounce`) → tick **Spam Reports** (ideally also **Unsubscribes** / **Group Unsubscribes**) alongside the existing delivered/deferred/bounce/blocked/dropped → Save. Until this is ticked, a spam complaint never reaches us and won't suppress the prospect.
2. **Confirm `UNSUBSCRIBE_SECRET` is set in Vercel production.** The outreach unsubscribe link reuses the same signed-token secret as the existing user/contact unsubscribe links, so if those already work in prod this is already set — just confirm. If missing, the unsubscribe links won't verify.
3. **(Optional) Set `OUTREACH_POSTAL_ADDRESS` in Vercel** to add a postal-address line to the email footer (CAN-SPAM / PECR good practice). Without it, the unsubscribe line still shows; the address line is simply omitted.
4. **(Optional, later) Paid email verifier** (ZeroBounce / NeverBounce) for mailbox-level verification. Phase 1 verifies the domain can receive mail (kills dead-domain guesses) but can't confirm a specific inbox exists. A paid verifier closes that gap and slots into `lib/prospects/email-verify.ts`. Not needed to start sending; revisit if bounce rate stays high.

---

## ~~Create the `critique-screenshots` Supabase bucket~~ — NO LONGER NEEDED (auto-created 2026-09-22)

The Critique tool now **creates the `critique-screenshots` bucket automatically** on first use (`ensureCritiqueBucket` in `lib/command/critique-storage.ts`, private), so there's no manual bucket step. If you already created it by hand, that's fine — the auto-create is idempotent and leaves an existing bucket alone. Screenshots now upload straight from the browser to storage via a signed URL, so large desktop shots no longer hit the serverless body limit.

*Still requires the `20260922130000_add_critique_notes` migration to be applied — prod applies via Vercel `migrate deploy` on deploy.*

---

## ~~Add ORS_API_KEY for driving routes on the Chain → Map view (2026-09-20)~~ — DONE (Ellis added the key 2026-09-20)

The Chain → **Map** view draws each household's move between chain properties. With a key it shows the **actual driving route** (road-shaped line) + **distance + drive time** from OpenRouteService (free tier, ~2,000 routes/day, no card). Without it, it falls back to an honest straight-line figure — nothing breaks.

**Setup (done):** openrouteservice.org → sign up (free) → dashboard → "Basic Key" (the Directions V2 quota is 2000/day). Added to Vercel as **`ORS_API_KEY`** (server-side, **not** `NEXT_PUBLIC_` — it's called from the server, so it stays private). Routes are cached in the `PostcodeRoute` table (keyed by postcode pair), so opening a chain never re-bills a route. DPA: only postcode-centroid lat/lng is sent to ORS, no client PII.

*Requires the `PostcodeRoute` migration (`20260920140000_add_postcode_route`) to be deployed — applies via Vercel `migrate deploy` on the next deploy (staging first).*

---

## Add NEXT_PUBLIC_GOOGLE_MAPS_API_KEY for Street View on the All Files → Map tab (2026-09-19) — optional; Map works without it

The new **Map** tab (All Files → Map) plots your sales, heat-shades postcode districts, and shows market share from Land Registry — all with **no key** (map tiles via Carto's free GL styles, geocoding via postcodes.io, market data via HM Land Registry). Only **Street View** (click a sale pin → see the property) needs Google. It's feature-flagged: with no key, the pin modal just shows "Open file" and a note; nothing breaks.

**To turn Street View on:**
1. Google Cloud Console → create/enable **Maps Embed API** (Street View mode) on a billing-enabled project.
2. Create an API key, and **restrict it**: HTTP referrers = `portal.thesalesprogressor.co.uk/*` (+ localhost for dev), API = Maps Embed API only.
3. Vercel → Sales Progressor → Settings → Environment Variables → add `NEXT_PUBLIC_GOOGLE_MAPS_API_KEY` = the key, scope **Production** (and add to local `.env` for dev). It's a `NEXT_PUBLIC_` var (embedded client-side, which is expected for the Maps Embed API — the referrer restriction is what secures it).
4. **Redeploy** (env change needs a new deployment). The "Street View" panel then appears on the pin modal.

Notes: Maps Embed API is free for Street View at low volume but **requires a billing account on file**. DPA — Google Maps Platform data processing terms apply; the only data sent to Google is the property's approximate lat/lng (postcode centroid), no client PII. A tile-provider upgrade (MapTiler/Carto with a key) is **not** required — the free Carto basemap is production-fine with attribution (already shown on the map).

---

## Sent-Items capture (Complete Email History, Phase 2) — LIVE (flag ON in prod, confirmed by Ellis 2026-09-17)

`SENT_ITEMS_ENABLED=true` is set in the Vercel env and Sent-Items ingestion is **live in production**. It captures emails you send **directly from Outlook/Gmail/IMAP mail apps** onto the right property file. TSP's own SendGrid sends never enter your Sent folder; mailbox-SMTP sends (2026-09-17) DO land there but are deduped by Message-ID, so nothing files twice.

First Sent sync fetches the **last 30 days** (separate 200-message budget), then moves forward incrementally via `lastSentSyncAt`. Zero-candidate (personal/unrelated) sent mail is dropped entirely — never stored.

---

## Add OPENAI_API_KEY to Vercel production (2026-09-14) — blocks AI Outreach "Generate a proposal"

The AI Outreach engine is live in prod, but clicking **Generate a proposal** fails with "reviewer: openai is not configured: set OPENAI_API_KEY". The OpenAI adversarial reviewer runs server-side and reads prod env, where the key was never added (it's only in local `.env`).

**To do:**
1. Vercel → Sales Progressor project → Settings → Environment Variables.
2. Add `OPENAI_API_KEY` = the `sk-proj-…` value from local `.env`, scope **Production** (and Preview if wanted).
3. **Redeploy production** (env changes need a new deployment — Deployments → current Production → ⋯ → Redeploy, or push a commit).
4. Reload `/command/ai-outreach` → Generate a proposal.

Not needed: `OPENAI_REVIEWER_MODEL` / `OPENAI_REASONING_EFFORT` — code defaults to `gpt-5.5` / `high` already. `AI_OUTREACH_FROM_EMAIL` already set in prod.

---

## Check chain exchange/completion logic with a real multi-agent chain (2026-09-14)

Reminder (raised during the chain far-side work): once you have a **live chain with two or more agents claimed** (real files linked, not shadow trackers), sanity-check how **exchange and completion** behave across the chain:
- Does one agent completing exchange/completion **alert** the others?
- Do they have to be done **in order**, or can they be marked independently?
- Does the cascade land the "exchanged"/"completed" state on the right neighbours?

Can't be verified properly until such a chain exists in real use. Flag anything odd and we'll adjust the cascade rules.

---

## Gmail one-click — start Google verification NOW (2026-09-15, runs in parallel with the IMAP build)

Gmail's one-click "Sign in with Google" needs the `gmail.readonly` scope, which Google treats as a **restricted scope**. Using it with external agents requires Google's OAuth **app verification + a paid annual third-party CASA security assessment** (typically weeks-to-months, and costs money). This runs in the background; the IMAP connector I'm building makes Gmail work immediately in the meantime, so this is not blocking — but the sooner you start, the sooner the nicer one-click path can land.

Steps to start now (Google Cloud Console, on the company Google account):
1. Create/select a Google Cloud **project** (e.g. "Sales Progressor").
2. **Enable the Gmail API** (APIs & Services → Library → Gmail API → Enable).
3. **OAuth consent screen**: User type **External**; app name "Sales Progressor"; support email; app logo; app homepage `https://thesalesprogressor.co.uk`; **privacy policy URL** `https://portal.thesalesprogressor.co.uk/privacy`; authorized domain `thesalesprogressor.co.uk`.
4. Add scope: `https://www.googleapis.com/auth/gmail.readonly` (restricted).
5. Add yourself as a **test user** (lets us test before verification passes).
6. **Credentials → Create OAuth client ID → Web application.** Authorized redirect URI: `https://portal.thesalesprogressor.co.uk/api/integrations/gmail/callback` (I'll confirm/adjust the exact path when I build the Gmail phase). Save the Client ID + Secret for later (env vars `GMAIL_OAUTH_CLIENT_ID` / `GMAIL_OAUTH_CLIENT_SECRET`, TBC).
7. **Submit for verification** and expect Google to require: a demo video, scope justification, and a **CASA assessment** via an approved assessor. Our Privacy Policy must state that use of Google user data complies with the **Google API Services User Data Policy, including the Limited Use requirements** (I'll make sure the policy wording is right before submission).

Note: none of this is needed for Outlook (already live) or the IMAP connector (Gmail via app-password, no Google review).

---

## WhatsApp GO-LIVE runbook (2026-09-15) — code is done + pushed, this is pure ops

Make WhatsApp 100% live (all code is on master + prod; only config/deploy remains):

Shared secret (same value in Railway + Vercel): `c260e401170fad40bae934eaa49329ced7d90bb723318b0857409b0fa8a68bc6`

1. **Railway** → deploy this repo, **Root Directory `whatsapp-bridge`**. Add a **Volume at `/data`**. Variables:
   - `PWA_INGEST_URL=https://portal.thesalesprogressor.co.uk/api/integrations/whatsapp/ingest`
   - `WHATSAPP_BRIDGE_SECRET=<shared secret>`
   - `AUTH_DIR=/data/auth`, `QUEUE_DIR=/data/queue`
   - `NPM_CONFIG_PRODUCTION=false` (gotcha-guard: bridge runs via `tsx`, a devDependency; without this Railway skips it and boot fails)
   - Leave `BRIDGE_CONTROL_SECRET` UNSET (falls back to the bridge secret; the app only knows `WHATSAPP_BRIDGE_SECRET`).
   - Generate a public domain; verify `<url>/health` returns `{"status":"ok"}`.
2. **Vercel prod** → add `WHATSAPP_BRIDGE_URL=<railway domain, no trailing slash/path>` + `WHATSAPP_BRIDGE_SECRET=<shared secret>` → **redeploy**.
3. **Command Centre → Agencies → WhatsApp** → toggle the agency's capture on.
4. Agent: **Account → Connections → WhatsApp** → consent → Show QR → scan (Linked Devices).
5. Verify: message in a "Sale of {address}" group matching a live file → appears on that file's Activity tab.

Optional: internal WhatsApp Business number links via `<railway url>/pair?key=<secret>` (idle until scanned).

---

## WhatsApp agent-facing Phase 2 — Railway persistent volume required (2026-09-14)

The bridge now supports many WhatsApp connections at once (the internal number + one per agency). Each connection's login is stored on disk under `AUTH_DIR`, with per-connection watermarks under `QUEUE_DIR`. For connections to survive a redeploy/restart, **those directories must live on a Railway persistent volume** — otherwise every agency (and the internal number) would have to re-scan a QR after each deploy.

**Policy wording — DONE 2026-09-14 (live on prod, commit 2d070643):** WhatsApp is now disclosed in the Privacy Policy (new "Connected WhatsApp" subsection + lawful-basis row + Railway sub-processor + Anthropic promise-processing sentence; v1.2), Terms (§4 + §5; v1.2), and DPA (Schedule A + Railway in Schedule B; v1.1). A formal legal-review pass is still advisable before wide rollout, and the `docs/policies/*.md` review mirrors are pre-v1.1 stale and want a separate full re-sync (internal only, not user-facing).

**To do at deploy of the new bridge:**
1. In Railway, attach a **persistent volume** to the bridge service (e.g. mounted at `/data`).
2. Set `AUTH_DIR=/data/auth` and `QUEUE_DIR=/data/queue` (any paths on the mounted volume) in the bridge env.
3. Redeploy the bridge with the multi-connection code. The internal number keeps its existing auth location (the `AUTH_DIR` root), so it should resume **without** a re-scan — verify it reconnects on boot and still captures a test group message.
4. Nothing new is needed on the PWA/Vercel side for Phase 2.

This is still an **internal-only** capability until Phase 3 ships the agent connect screen (which will drive per-agency pairing via the new `/connections/:id/*` bridge endpoints). No agency can pair yet — Phase 2 is the plumbing.

### WhatsApp agent-facing — privacy/DPA before agencies can link (Phase 3, 2026-09-14)

The agent connect screen is now built (Account → Connections → WhatsApp, director/negotiator only). Once the bridge is deployed with a Railway volume, agencies could start linking their own WhatsApp, which is a **new customer-facing data flow**. Before that goes live in production:
1. Add a WhatsApp line to the **Privacy Policy** (we link an agent's WhatsApp as a device and read only their property group chats; unofficial connection; can disconnect any time). The in-app consent screen captures affirmative consent (`consentAcceptedAt`), but the policy should describe it too.
2. Confirm the **DPA** covers this processing.
3. The screen only shows a real connect option when the bridge is configured/reachable; until then it reads "WhatsApp linking isn't switched on yet", so shipping the code to prod is safe ahead of the bridge going live.

---

## Two signup/join features shipped DARK — flip when ready (2026-09-13)

Both features are deployed but gated OFF by default, so live behaviour is unchanged until you switch them on in the Vercel **production** environment.

1. **Request-to-join (Fix 8)** — a colleague who signs up with a work email matching your agency's *verified* domain is held pending your approval instead of minting a duplicate agency. Turn on with `SIGNUP_JOIN_REQUESTS_ENABLED=true`. Directors approve at `/agent/account/team`. Note: only catches agencies that have **verified their email domain** (see the spec for the coverage boundary).
2. **Invite-to-move** — a director can invite a colleague who *already made their own account*; on the colleague's consent, an empty accidental agency is auto-moved, and anything with real sales is flagged to `support@thesalesprogressor.co.uk` for a hand-checked move. Turn on with `MOVE_INVITES_ENABLED=true`. Spec: `docs/active/invite-to-move/SPEC.md`.

**Leftover test data in STAGING only:** a throwaway "Hartwell Demo (Fix 8)" agency + `director@hartwelldemo.co.uk` + a "Sam" signup were seeded on the **staging** DB to walk the flow. Harmless (staging only, not production), but can be deleted whenever. The `AgencyJoinRequest` table was hand-applied + recorded on staging so the deploy skips it cleanly.

---

## Automated Stripe billing is switched OFF (2026-09-12)

Automated monthly invoice issuance (the `issue-invoices` cron, the only thing that charges a customer via Stripe) is now gated behind an env flag and defaults to OFF, because billing is being done manually for now. The issuance logic — including the crash-safe idempotency + per-invoice-isolation fix — is intact and ready; it just doesn't run.

**To turn automated billing back on (when ready):** set `BILLING_AUTO_ISSUE_ENABLED=true` in the Vercel production environment. Until then no customer is charged automatically; draft ("building") invoices still accrue as a record but are never collected.

---

## Progression businesses — shipping DARK, in phases (2026-09-30)

We're generalising our internal progression operation so external progression businesses (first pilot: Sarah) can run their own bounded version, while TSP stays the platform operator. The external-facing surfaces are gated OFF by default behind `PROGRESSION_BUSINESSES_ENABLED`.

- **Flag:** `PROGRESSION_BUSINESSES_ENABLED=true` (Vercel production, when we're ready to onboard the first external progression business). It gates ONLY the new entry points (business onboarding, client management, create-sale-for-client). The security boundary, identity resolver and notes rules are always on and data-driven, so nothing external is reachable until an external business actually exists.
- **Phase 1 (schema foundation) — no visible change.** Adds the `ProgressionBusiness` model and a nullable `progressionBusinessId` on transactions/users. A null `progressionBusinessId` means TSP — existing files are NOT backfilled.
- **Manual step for STAGING:** after the schema syncs (`prisma db push`), run `npm run db:seed` (or `npx ts-node scripts/seed-progression-tsp.ts`) so the TSP `ProgressionBusiness` row exists. Production gets that row automatically from the Phase 1 migration — no manual step there.

### Phase 2–5 shipped to staging (2026-10-03) — prod deploy checklist
The full external-progressor programme (Clients CRM, business settings, two-tier sender identity + verification, invited-agent + client-facing de-TSP'ing, isolation hardening) is on `staging`, behind the flag. Before flipping the flag ON in prod:
1. **Two new prod migrations apply on the next `migrate deploy`** (both additive, applied to STAGING only so far via the pooler):
   - `20261003100000_progression_business_sender_verified` (adds `senderVerified`/`senderVerifiedAt`)
   - `20261003140000_verified_domain_business_owner` (nullable `VerifiedDomain.agencyId` + polymorphic `progressionBusinessId`)
   **Verify the Vercel build is green after the staging→master push.**
2. **Confirm the TSP `ProgressionBusiness` row exists in prod** (the identity resolver `getTspBusiness()` throws platform-wide if absent — it should already be there from the Phase 1 foundation migration; just confirm).
3. **`check-domains` cron must be live** (it stamps `senderVerified`, the gate the sender identity depends on) — already registered in `vercel.json` (`0 2 * * *`).
4. **No new env vars / integrations** — reuses the existing SendGrid account + `CRON_SECRET`/`NEXTAUTH_*`.
- **Note (not a kill-switch):** turning the flag OFF *after* a pilot business is onboarded does NOT hide that business's already-created data (the isolation layer stays on by design); it only re-blocks the gated entry points (onboarding, client mgmt, settings, new-sale). The flag is a clean pre-launch gate, a partial post-onboarding rollback.

#### Production test round (critique from the test logins)
To critique the external-progressor surfaces live from the test accounts:
1. **Deploy the code to prod** (staging → master) and set `PROGRESSION_BUSINESSES_ENABLED=true` on prod, so signup account-type + Clients/Team pages work.
2. **Sign up the two test accounts** on prod: the external business with `ellisaskey+testprog@googlemail.com`, then add a client agency with `ellisaskey+testclient@googlemail.com`.
3. **Critique button** now appears for both (they're on a temporary allowlist in `lib/security/hybrid-emails.ts` → `CRITIQUE_TESTER_EMAILS`). Notes land in the same place as your superadmin critiques (Command Centre → Critique). It only grants critique capture, nothing else in the command centre.
4. **CLEANUP after the test:** remove the two emails from `CRITIQUE_TESTER_EMAILS` (and optionally delete the test accounts/business — note the RESTRICT FKs, so offboard their files/users first).

### Business billing (#3) — ✅ LIVE IN PRODUCTION (confirmed 2026-11-01)
**This is no longer dark. It is live and taking real money.** Confirmed 2026-11-01 via the production Stripe dashboard (`acct_1UNqo0FJibD43diI`, **live mode**): external businesses are charged on the £59 base / £39 extra member / £5-per-sale subscription model. Nov 1 2026 run showed real GBP charges — £5 and £249 succeeded, £149 **failed** for Moves By Wright (its card `•••• 9122` declined; it's now in the dunning/grace window per `business-dunning.ts`).

Go-live is **done** — recorded here for history:
1. ✅ Two recurring Stripe Prices created (£59 base, £39 seat).
2. ✅ `STRIPE_PRICE_BUSINESS_BASE`, `STRIPE_PRICE_BUSINESS_SEAT`, `PROGRESSION_BILLING_COLLECT=true`, `PROGRESSION_BUSINESSES_ENABLED=true` all set in prod (live Stripe keys + webhook).
3. ✅ Run against Stripe in production — real subscriptions created, prorated first invoices charged, per-sale items and the failed-payment webhook path all exercised.

**Open follow-up:** a failed renewal (Moves By Wright, Nov 1) is now in real-money dunning — keep an eye on the grace→blocked transition and whether the card gets updated.
- **Part B (business invoices its own client agencies):** separate, off-Stripe (the business collects from its agencies outside the platform) — see the billing page / Clients workspace.

---

## Content — connect a publishing platform + schedule the reminder cron (2026-09-11)

The Content area (Command Centre → Content) is built through Phase 6. Two optional setup steps unlock the last bits:

**Publishing (Phase 6).** Nothing publishes on its own yet. To publish and truly schedule to LinkedIn / Instagram / Facebook, connect one of:
- A broker (simplest): set `AYRSHARE_API_KEY`. Covers all three networks.
- Or per-network: `LINKEDIN_ACCESS_TOKEN`, and `META_ACCESS_TOKEN` (Meta Graph covers Instagram + Facebook).

Each needs a developer app + OAuth; note the DPA implications. Until one is set, the Calendar shows "Publishing: not connected" and posting stays manual (mark as posted).

**Schedule reminder (Phase 5).** `GET /api/cron/content-schedule-reminder` (guarded by `CRON_SECRET`) emails a digest of posts due today. Optional env `CONTENT_REMINDER_TO` sets the recipient (defaults to `inbox@thesalesprogressor.co.uk`). Register it in `vercel.json` crons (daily) when ready, mindful of the Vercel Hobby daily-cron limit, or run it on demand.

No code changes needed for either; both are wiring/accounts on your side.

## Reviews-due surface — deploy + one small test follow-up (2026-09-09)

The "Reviews due" section on `/agent/to-do` shipped (files on hold with a return
date, incl. chain-collapse waits, plus hand-typed reviews). Two things to be
aware of, neither urgent:

- **Prod migration on next deploy.** A new column `ManualTask.isReview` was added.
  It is applied to **staging** already. When you next deploy to production,
  Vercel's `prisma migrate deploy` will add it there too (the migration uses
  `ADD COLUMN IF NOT EXISTS`, so it is safe even though staging was hand-applied).
  Just confirm the Vercel build goes green after the deploy.
- **Behaviour change to expect:** any file currently **on hold with a return
  date** no longer appears in the hub's "Needs your attention" — it now shows in
  "Reviews due" on `/agent/to-do` (with a compact "Reviews due" pointer on the
  hub). This is the intended move.
- **Low-priority test tidy:** the hub e2e check `hub-expired-holds-extender`
  (`e2e/surface-agent-hub-migration.spec.ts`) now always self-skips (holds no
  longer render on the hub). It doesn't fail CI. When convenient, relocate that
  assertion to the Reviews section on `/agent/to-do`.

## Content inbox — schedule the refresh cron (2026-09-09)

The Content & Personal Brand area (Command Centre → Content) ships with an inbox
that surfaces things worth talking about. It refreshes **on demand** today (the
"Refresh" button on `/command/content/inbox`), which is enough to use it.

To make it refresh automatically, register the cron once you're ready:
- Route already exists: `GET /api/cron/content-inbox` (guarded by `CRON_SECRET`).
- Add an entry to `vercel.json` `crons` (e.g. daily `0 5 * * *`). Note: the
  account is on the **Vercel Hobby** plan (daily-cron limit), so keep it to once
  a day, or point an external scheduler at the route with the `CRON_SECRET`.
- The existing `content-topics` cron is also unscheduled; scheduling it first
  gives the inbox more activity-derived candidates to enrich.

No new third-party service or secret is required for this. Optional only.

## Prospect outreach — set up the new sending domain `salesprogressorapp.co.uk` (2026-09-09)

Prospect outreach is moving off your main domain onto the new domain you bought (`salesprogressorapp.co.uk`). This firewalls your main mail reputation: if cold outreach ever gets marked as spam, it can't drag down your client/solicitor mail. Emails will send from **`ellis@salesprogressorapp.co.uk`**. Replies come back through a smart address on the same isolated domain (`reply.salesprogressorapp.co.uk`) so the flow can auto-detect replies. Reply routing is kept entirely off the operational `thesalesprogressor.co.uk` domain. Nothing sends from the new domain until you finish these steps AND we flip the env var.

- [ ] **Authenticate the domain in SendGrid.** SendGrid → Settings → Sender Authentication → **Authenticate Your Domain** → enter `salesprogressorapp.co.uk`. It generates ~3 CNAME records.
- [ ] **Add those CNAME records in GoDaddy.** GoDaddy → your `salesprogressorapp.co.uk` domain → DNS → add each CNAME exactly as SendGrid shows (name + value). Then back in SendGrid click **Verify**. DNS usually validates within minutes; can take up to ~48h.
- [ ] **Tell me when it's verified** and I'll set `PROSPECT_FROM_EMAIL=ellis@salesprogressorapp.co.uk` in Vercel (production). That one env var flips every prospect email over — no code change, no deploy risk. To undo, just remove the var.
- [ ] **Make `ellis@salesprogressorapp.co.uk` a real or forwarded mailbox you can read.** Replies come back through the smart address, but a bounce or the occasional "reply to sender" can hit the from-address directly; without a mailbox there, those vanish.
- [ ] **Recommended for deliverability — add a DMARC record.** In GoDaddy DNS add a TXT record: host `_dmarc`, value `v=DMARC1; p=none; rua=mailto:ellis@salesprogressorapp.co.uk`. Start at `p=none` (monitor only); tighten later.
- [ ] **Depends on the reply setup being live.** Reply auto-detection (which stops the flow when a prospect replies) relies on SendGrid Inbound Parse for `reply.salesprogressorapp.co.uk` — the unchecked item in the "email + reply tracking setup (2026-08-29)" section below. If that isn't done yet, replies still land in your inbox but won't auto-stop the flow.
- The **`.com`** you also bought needs nothing now. Keep it as a protective backup; we can point it at the marketing site later if you want.

## AI Outreach growth engine — add OpenAI (new third-party integration) (2026-09-13)

The AI outreach engine (Command Centre) uses TWO models with different jobs: Claude Opus is the strategist (uses the existing `ANTHROPIC_API_KEY`), and **OpenAI** is the adversarial reviewer that critiques the strategist. OpenAI is a **new third-party integration**, so it needs setup:

- [ ] **Create an OpenAI API key** at https://platform.openai.com (API keys) and **enable billing** on the account (the key must have credit/quota).
- [ ] **Add `OPENAI_API_KEY` to the LOCAL `.env` now** so the build/testing can run the reviewer. Server-side only; it is never exposed client-side.
- [ ] **Later (only when we deploy):** add `OPENAI_API_KEY` to Vercel **staging** and **production** env. Not needed until we deploy the engine.
- [ ] **Optional model overrides:** `OPENAI_REVIEWER_MODEL` (default `gpt-4.1`) and `OUTREACH_STRATEGIST_MODEL` (default `claude-opus-4-8`). **Confirm the exact OpenAI reviewer model** you want — the default is a placeholder.
- [ ] **UK GDPR / DPA note:** the reviewer receives *aggregated* outreach performance context and the *generated campaign copy* (which can contain a prospect first name / agency name). OpenAI's API does not train on API data by default, but if your privacy policy or a DPA needs a line about a US sub-processor for outreach analysis, add it. No prospect email is ever sent to or by OpenAI — it only critiques text internally.
- Nothing about this sends email or contacts a prospect. The reviewer's output is internal analysis only.

---

## Survey quote requests — set up `quotes@thesalesprogressor.co.uk` (2026-09-08)

Survey-quote requests to surveyor firms now send from Sales Progressor addresses (never the agency's outsourced address). On **self-managed** files they send from **`quotes@thesalesprogressor.co.uk`** and CC the file's agent; on **outsourced** files from the assigned progressor's own `@thesalesprogressor.co.uk` address. Reply-to is always the requesting client, so the surveyor quotes them directly.

- [ ] Make `quotes@thesalesprogressor.co.uk` a real or forwarded mailbox you monitor. Sending works without it (our domain is authenticated), but a stray reply or bounce sent straight to `quotes@` would otherwise vanish.

---

## Email signature — create the `signatures` storage bucket (2026-09-07)

The new "Signature image" option (Profile → Email signature) uploads/imports the agent's signature image to a public Supabase Storage bucket named **`signatures`**.

- [x] **Staging** — bucket created programmatically (public) on 2026-09-07.
- [x] ~~**Production** — create a public `signatures` bucket.~~ DONE 2026-09-08 — created programmatically via the prod service key (public=true), verified present alongside `avatars` / `agency-logos`.

---

## Prospects — automated research engine (2026-08-30)

The "Research" button on a prospect researches the agency from the web (Claude + web search), cross-checks sources, and fills gaps with per-field verification states. For it to run:

- [ ] **Enable web search on the Anthropic account.** The engine uses Claude's `web_search` tool, which is usage-billed and may need enabling on your Anthropic org. If research errors with a tool/permission message, that's this. (Uses the existing `ANTHROPIC_API_KEY`.)
- [ ] **Companies House API key — OPTIONAL, add later.** Not required: the engine already reads Companies House's public site via web search. A free developer key (developer.company-information.service.gov.uk — doesn't require you to be incorporated) would make company/director matching more reliable and enable a deterministic clean-up sweep. When you have it, we set an env var and can re-run research to backfill; it never overwrites anything you've Confirmed.
- [ ] Model override (optional): defaults to Sonnet (`claude-sonnet-5`); set env `PROSPECT_RESEARCH_MODEL` to change it.
- Note: research is fill-blanks-only and never overwrites a Confirmed field, so re-running (or a later Companies-House sweep) is safe.

## Prospects — daily follow-up reminder + outreach subdomain (2026-08-29)

- **Daily reminder is live** (cron `prospect-followup-digest`, 07:30 weekdays). It emails you when prospect follow-ups are due to be actioned, and stays silent on empty days. Uses the existing `CRON_SECRET` (no new setup). Change the recipient with env `PROSPECT_DIGEST_TO` if you ever want it somewhere other than ellis@thesalesprogressor.co.uk.
- **Protecting your main domain (superseded — now handled by the dedicated `salesprogressorapp.co.uk` domain above):** cold outreach is being isolated onto `salesprogressorapp.co.uk` (send from `ellis@salesprogressorapp.co.uk`, replies via `reply.salesprogressorapp.co.uk`) so it can never affect your operational `thesalesprogressor.co.uk` mail reputation. Note that the reply subdomain only *receives* replies — it has nothing to do with sending reputation; the sending protection comes from authenticating `salesprogressorapp.co.uk` in SendGrid. See the `salesprogressorapp.co.uk` setup section above.

## Prospects — email + reply tracking setup (2026-08-29)

Phase 3 of the Command Centre → Prospects feature can send outreach from you and track opens/clicks/replies. The code is live but needs these one-time setup steps before sends and reply-capture work. Until they're done, sending still works if the sender is verified, but replies won't be captured and the signature image won't render.

- [ ] **Send me your signature image** so I can place it at `public/prospect-signature.png` (served at `https://portal.thesalesprogressor.co.uk/prospect-signature.png`, which the email footer references). That's the "last bit" I'll implement once you send it. (Or set env `PROSPECT_SIGNATURE_URL` to a hosted image.)
- [ ] **Confirm `ellis@thesalesprogressor.co.uk` is a verified SendGrid sender** (you said it's set up — just confirming it can send via the API).
- [ ] **Enable "click" on the SendGrid Event Webhook** (the one at `/api/webhooks/sendgrid-bounce`). "Opened" was added for client chase; add **Clicked** too so prospect click-tracking lands. Delivered/bounce already on.
- [ ] **Set up SendGrid Inbound Parse for replies** (on the isolated outreach domain `salesprogressorapp.co.uk`):
  - Add an MX record: host `reply` on `salesprogressorapp.co.uk` (→ `reply.salesprogressorapp.co.uk`) → `mx.sendgrid.net` (priority 10).
  - SendGrid → Settings → Inbound Parse → Add Host & URL: host `reply.salesprogressorapp.co.uk`, destination URL `https://portal.thesalesprogressor.co.uk/api/webhooks/sendgrid-inbound` (raw MIME unchecked).
  - Set env `PROSPECT_INBOUND_DOMAIN=reply.salesprogressorapp.co.uk` in Vercel. Replies route to `reply+<token>@<that domain>` and get matched to the prospect automatically.
- [ ] **Privacy note (your call):** outreach emails carry an open/click tracking pixel + link rewriting. It's B2B and scoped to prospect outreach, but if your privacy policy needs a line, add it.
- Migration `20260829210000_prospect_email` (the ProspectEmail table) applies via `prisma migrate deploy`, staging-first.
- Staging note: prospect sends respect `EMAIL_SANDBOX_MODE` — on staging they validate but don't actually deliver, so you can test the flow safely.

## Chasing hub — client-email open-tracking (SendGrid) (2026-08-29)

Phase 3 of the Chasing hub adds open-tracking for **client chase** emails only, so the Client tab can show an (approximate) open rate. The code is harmless until you enable two things in SendGrid — until then it just receives no open events and the Client tab shows 0% opened.

- [ ] **Enable the "open" event on the Event Webhook.** SendGrid → Settings → Mail Settings → Event Webhook (the one already pointed at `/api/webhooks/sendgrid-bounce`). Add **Opened** to the enabled events (currently only delivered/deferred/bounce/blocked/dropped are on). Leave the signed-webhook verification on.
- [ ] **Confirm Open Tracking isn't force-disabled at the account level.** SendGrid → Settings → Tracking → Open Tracking. The code enables it per-send for client chase, but an account-level "off" can override it. Leave click-tracking alone.
- [ ] **Privacy note (your call):** this embeds a tracking pixel in client chase emails. It's scoped to chase emails only, but if your privacy policy / DPA needs a line about email open-tracking, add it. Nothing else in the platform tracks opens.
- Migration `20260829150000_outbound_queue_opened_at` (adds `openedAt`) applies automatically via `prisma migrate deploy`. Staging first (Law 3), then prod.

## Command Centre Briefing — signal lifecycle migration + test-agency exclusion (2026-08-28)

The Briefing-page rework adds a Prisma migration (`20260828180000_signal_living_lifecycle`) that turns signals into living rows and collapses the accumulated duplicates. It applies automatically via `prisma migrate deploy` on deploy.
- [ ] Deploy to **staging** first and confirm the migration ran (Vercel build GREEN) and the Briefing feed collapses to a handful. Law 3: staging before prod.
- [ ] Then promote to prod (merge staging to master) and confirm the prod deploy is GREEN.
- [ ] Run the test-agency exclusion so "EXP - DB" stops tripping the silent-agency alarm. From your own shell against each env:
  - `APPLY=1 npx tsx scripts/flag-test-agencies-internal.ts` (dry-run first without `APPLY=1`). Run against staging, then prod. Add more names via `NAMES="EXP - DB,Other Test"` if there are other test agencies.
  - Delete the script once done (registered as one-shot in SCRIPTS_REGISTRY).

## Command Centre Files — property-photo backfill (2026-08-28)

The Files review made the "photos to add" queue storage-aware, but existing files whose image is in storage yet whose DB `photoStoragePath` is null need repairing so the photo shows again everywhere (portal, agent app, chain drawer).
- [ ] Run the backfill on **staging** first (dry-run, then apply), then **prod**. From your own shell:
  - `npx tsx scripts/backfill-property-photos.ts` (dry-run — shows what it would fix)
  - `APPLY=1 npx tsx scripts/backfill-property-photos.ts` (writes)
  - Delete the script once run on both envs (registered one-shot).
- [ ] ROOT CAUSE (for when we review the agent file page): the agent-app photo upload (`/api/agent/upload-property-photo`) uploads to storage but relies on a separate `setPropertyPhotoAction` call to persist `photoStoragePath`; if that second step is missed, drift recurs. Fix = have the upload route persist the field in the same request (like the Command Centre route already does).

## Demo showcase file — prod house image (2026-08-27)

The "Add a demo" showcase file points every demo at two shared storage objects in the `transaction-documents` bucket. Both are uploaded to **staging**. Before the demo feature goes to prod, upload the same two to **prod** Supabase (one-off; the app reads them via signed URL). Until then, demo files on prod fall back to the gradient hero and have no MOS.
- ~~Upload `Images/House.png` to prod `transaction-documents` at path `demo/house.png`.~~ Done by CC 2026-08-27.
- ~~Upload `Images/memorandum_of_sale_14_beaumont_rise.pdf` to prod `transaction-documents` at path `demo/mos.pdf`.~~ Done by CC 2026-08-27.
- ~~Upload `Images/Agent.png` to prod `avatars` bucket at path `demo-agent.png` (the made-up demo agent Charlotte Hayes's photo).~~ Done by CC 2026-08-27.
- Note: the `demo-cleanup` cron runs automatically from `vercel.json` on the existing `CRON_SECRET`; no manual step.

## Free-agency launch — Phase 5: agency logo bucket (2026-08-26)

The agency-logo feature (directors upload their logo, shown in client emails) needs a **public** Supabase Storage bucket named exactly **`agency-logos`** on **staging AND prod** (same as `provider-logos`/`whatsapp-media`). Without it, uploads fail.
- [ ] Create a **public-read** bucket `agency-logos` on staging Supabase.
- [ ] Create the same on prod Supabase (before prod launch).
- Note: it must be public-read so email clients can fetch the logo via a permanent URL (signed URLs expire before an email is opened).

## Free-agency launch — Phase 0 (2026-08-26)

**Rate limiting (Phase 0.3) — highest-leverage pre-launch action.** The throttles for AI, email, invites, login and signup are fully built and already wired at every endpoint; they are simply switched OFF (no-op) until Upstash is provisioned. Do this before opening free signups.
- [ ] Create a free Upstash Redis database (upstash.com), EU region.
- [ ] In Vercel (prod AND staging) set three vars: `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN` (from the Upstash dashboard), and `RATE_LIMIT_ENABLED=true`.
- [ ] Redeploy. Verify: >5 failed logins in 15 min gets blocked; >30 AI chase generations in an hour gets throttled.
- Note: image generation (Replicate) is separately gated behind a still-pending API token, so it is not an open cost surface yet. `checkPortalLimit` exists but is not wired to any endpoint (client-portal token abuse is low risk) — say if you want it applied.

**Migration (Phase 0.2).** The `client_type_free` migration adds the free tier; it applies automatically on the next staging then prod deploy (Vercel runs `prisma migrate deploy`). Verify both builds go green.

**How to set an agency free (Phase 0.2).** Command Centre → Agencies → pick the agency → Fee type → **Free** → Save. That zeroes the fee on all their files (existing open ones included) and stops any card nag.

---

## Outsource landing page — leads inbox + cold-email campaign (2026-08-26, shipped to prod)

The public "hand us a file" page is live at **portal.thesalesprogressor.co.uk/outsource** (no auth, whitelisted in middleware). A submission emails the lead to your internal inbox (the agent's address set as Reply-To) and sends the agent a confirmation. Email-only V1 — no DB model / tracking dashboard yet.

- [ ] **Confirm `support@thesalesprogressor.co.uk` is monitored** — that's where new leads land by default. To send them elsewhere, set **`OUTSOURCE_LEADS_INBOX`** in Vercel (prod) to a different address. Code default: [app/outsource/actions.ts](../../app/outsource/actions.ts) → `OUTSOURCE_LEADS_INBOX ?? "support@thesalesprogressor.co.uk"`.
- [ ] **(Optional) Nicer public URL** — the page lives under the portal subdomain. If you want a cleaner marketing URL, point a marketing-domain path at it.

**Cold-email campaign (run in parallel, external — NOT on thesalesprogressor.co.uk):**
- [ ] Buy 2–3 secondary domains (e.g. getsalesprogressor.com, trysalesprogressor.co.uk). Never send cold mail from the main domain — it protects the transactional mail (weekly briefs, client updates) that actually matters.
- [ ] 2–3 Google Workspace inboxes per domain (~£5/inbox/mo).
- [ ] A cold-email tool — Smartlead or Instantly (~£30–40/mo).
- [ ] Connect the inboxes + run warm-up for ~2–3 weeks before sending a single cold email.
- [ ] Have your agent-email list ready (the large pool you mentioned).
- [ ] Let the tool set SPF/DKIM/DMARC on the new domains (follow its guide).
- [ ] Every email points recipients at **/outsource**.
- [ ] **Cold outreach email copy** — CC to draft (pending your go-ahead).

---

## WhatsApp integration — new service, secret, DPA (2026-08-22, phased build in progress)

Building automatic capture of your WhatsApp Business group/DM messages onto the right property file, via an **unofficial linked-device bridge** (Baileys). You accepted the ban-risk (passive listener only, V1) and chose **Railway** to host the bridge. Full plan: [docs/WHATSAPP_INTEGRATION.md](../WHATSAPP_INTEGRATION.md). Phase 2 (schema + ingest endpoint) is committed on `staging` (NOT pushed). Nothing connects to WhatsApp yet.

- [ ] **Set `WHATSAPP_BRIDGE_SECRET`** in Vercel (staging + prod) once the bridge exists. Generate with `openssl rand -hex 32`; the SAME value goes on the Railway bridge. Until it's set the ingest endpoint returns 503 (safe default).
- [ ] **Create the Railway account + service** (Phase 3) — ~$5/mo, always-on, persistent volume for the WhatsApp session. I'll provide the bridge code + deploy steps.
- [ ] **DPA / privacy note (blocker for go-live, not for build).** This ingests clients' WhatsApp messages into the platform — new personal-data processing. Confirm your privacy policy / DPA covers WhatsApp message capture before real client data flows in, same as the PostHog DPA step.
- [ ] **Ban-risk awareness (accepted).** Unofficial linked-device bridge on your live number; small but real risk of a WhatsApp ban. Kept minimal by staying passive (no automated sending). Recorded here so the decision is on the record.

**V2 build (sender names / needs-assigning / media) — manual steps for when it's pushed:**
- [ ] **Set `WHATSAPP_BRIDGE_URL`** in Vercel (prod + staging) to the Railway URL (`https://sales-progressor-production.up.railway.app`). Without it the Command Centre WhatsApp page can't show connection status / QR.
- [x] **Create the `whatsapp-media` Supabase storage bucket** — DONE 2026-09-14 on **both** prod (`gmkfustgwipgihpmpjpr`) and staging (`etidawkbqctarmsdjoxp`), private, 25 MB limit. (Staging via the Storage API; prod via a one-shot insert into `storage.buckets` over the `PROD_DATABASE_URL` pooler.) This was the cause of voice notes/images showing only as `[voice]`/`[image]` with no file. New media captured from now on will attach; older placeholders won't backfill.
- [ ] **Agent mobiles:** John Desimone (Via Properties) still needed; add via the agent's account when you have it. Gemma, Jack, Danny already set.

---

## Bigger document uploads — prod storage cap (2026-08-21, optional)

Document uploads (portal + agent) now go **straight to Supabase storage** instead of through our server, so large PDFs (surveys, TA6/TA10/TA13, searches) no longer fail at the old ~4.5 MB limit. The new ceiling is **25 MB**. On staging I set an explicit 25 MB cap on the `transaction-documents` bucket. Prod works already (the bucket has no explicit cap, so it falls back to Supabase's 50 MB default) — this step is **optional hardening** so oversized uploads get rejected cleanly at exactly 25 MB, matching staging.

- [ ] **(Optional) Set the prod bucket cap.** Supabase (prod project `gmkfustgwipgihpmpjpr`) → Storage → `transaction-documents` bucket → settings → set the file size limit to **25 MB**. Without this, uploads up to 50 MB are accepted on prod; with it, the limit matches what the app advertises.

---

## Mortgage broker card — FCA check + go-live steps (2026-08-21)

The buyer-portal mortgage broker card is built and committed on `staging` (NOT pushed). It shows mortgage buyers one broker (the agent's own, or the TSP default on outsourced files) and lets them request a call back. Spec: [docs/active/mortgage-broker-card-SPEC.md](mortgage-broker-card-SPEC.md).

- [ ] **FCA / regulatory review before go-live (blocker for launch, not for build).** Recommending a mortgage broker and taking a referral fee is a regulated financial promotion in a way the surveyor referral is not. Confirm the arrangement is compliant (introducer/appointed-representative status of the TSP default broker), and agree the **disclosure wording** that must appear on the card and request drawer (e.g. any referral-fee disclosure). The code deliberately ships **no** regulatory copy and **no** "whole of market" claim until you've signed this off — add the agreed disclosure text then.
- [ ] **Add your default broker as a provider.** Command Centre → Providers → Add firm → Kind = **Mortgage broker**, tick **TSP default broker**, fill in name + email (the address call-back requests are sent to). This is what the card resolves to on outsourced files with no agency broker.
- [ ] **Confirm the call-back email sender is verified.** TSP-source requests email the broker **from `updates@thesalesprogressor.co.uk`**, reply-to the buyer, CC `updates@thesalesprogressor.co.uk`. That address is already the platform sender, so no new setup — just be aware you'll be CC'd on every TSP broker request.
- [ ] **Marking business won.** For the broker to appear in a buyer's portal "team", a TSP broker request must be marked **won** in Command Centre → Providers → Quotes. An agent's own broker appears once "Referred the buyer to this broker" is ticked on the file.

---

## Microsoft Outlook integration — env vars + redirect URI (2026-08-15)

Phase 1 (connect a mailbox only) is built and committed on `staging` (NOT pushed yet). It will not work until the four env vars are added. New third-party integration → recorded here per the hard rule.

- [ ] **Add the four env vars in Vercel** (Project → Settings → Environment Variables), Production (and Preview if you want to test on a preview URL):
  - `MICROSOFT_CLIENT_ID`
  - `MICROSOFT_CLIENT_SECRET`
  - `MICROSOFT_TENANT_ID`
  - `MICROSOFT_REDIRECT_URI`
- [ ] **Add the same four to `.env.local`** for local testing.
- [ ] **CHECK THE REDIRECT URI DOMAIN.** You registered `https://thesalesprogressor.co.uk/api/integrations/outlook/callback` in Entra, but the app (Command Centre + API routes) serves from **`portal.thesalesprogressor.co.uk`**. The callback route only exists where the Next app runs. Unless the apex domain also routes to the same Vercel app, this will fail with a redirect-uri mismatch. Fix by either: (a) register `https://portal.thesalesprogressor.co.uk/api/integrations/outlook/callback` in Entra and set `MICROSOFT_REDIRECT_URI` to that, or (b) confirm the apex serves the app. The value in `MICROSOFT_REDIRECT_URI` must EXACTLY match the Entra registration.
- [ ] No new secret needed for token encryption: it reuses `ADMIN_TOTP_ENCRYPTION_KEY` (already set).
- [ ] **DPA / privacy — now live in phase 2:** the "Sync now" button reads recent Inbox messages and logs matched ones onto the property file (subject + a short body preview stored as an inbound message, visible to everyone with file access, not clients). This is customer mailbox content at rest, so it needs a privacy-notice + DPA review before wider rollout. Currently manual (button-triggered) and only on your own connected mailbox.

---

## Solicitor confirmation emails — how to go live (2026-08-09)

The feature is on production but **OFF**. The on/off switch is now **in the app**, not an env var: go to **Settings → Automation** (as a director) → "Solicitor confirmation emails" → toggle it on and Save. No Vercel changes needed.

- [ ] When ready (after you've reviewed/updated the files), turn the switch on there. From the next weekday 09:00 (UK ~10:00), solicitors with a step overdue by 5 working days get one email per file+side. **Heads-up: ~48 real firms are currently "due", so the first morning is a real send to real solicitors.** Consider a dry-run first (ask me to simulate + send you samples), or turn it on for a quiet period and watch.
- [ ] The schedule numbers (5 working days / repeat 7 / stop after 2) are editable on that same screen.

### Prod migration timeout — investigated, NO action needed

The first prod deploy failed once because a single stuck database connection was holding a lock at the exact moment the migration ran, and the 120s safety timeout killed it. It rolled back cleanly and I re-applied it safely. **This was a one-off fluke, not a systemic problem** — your past deploys worked fine and future ones will too. Specifically: do **NOT** change the `DIRECT_URL` database setting (the "direct" address is often unreachable from Vercel and could break deploys). No change required. (If it ever recurs, it's the same stuck-connection situation and is easily cleared.)

Notes:
- Sends use each agency's verified sender (falls back to `ellis@thesalesprogressor.co.uk`). No new SendGrid setup needed.
- Staging caveat: Vercel **staging** deploys use `prisma db push --accept-data-loss`, so deploying the `staging` branch (which doesn't have the solicitor schema) would DROP the solicitor tables/columns on the staging DB. Merge solicitor-confirm into `staging` before/if you deploy staging.

---

## Provider-quotes v1 — `provider-logos` Supabase bucket ✅ DONE 2026-08-10

Public-read bucket for firm logos on both projects (staging `etidawkbqctarmsdjoxp` + prod `gmkfustgwipgihpmpjpr`), 500KB limit, image mime types only. Created programmatically as part of the merge-to-master run.

---

## SendGrid Event Webhook — completed 2026-05-29

The auto-emails delivery-status surface now reads from the SendGrid Event Webhook. Configured against the existing `Sales Progressor` webhook (no new endpoint added).

### What was done

- ~~Enable Signed Event Webhook on the existing SendGrid webhook (`https://portal.thesalesprogressor.co.uk/api/webhooks/sendgrid-bounce`)~~ ✓ 2026-05-29
- ~~Tick deliverability events: Delivered, Deferred (Bounced + Dropped already on)~~ ✓ 2026-05-29
- ~~Copy verification public key into Vercel env vars as `SENDGRID_WEBHOOK_PUBLIC_KEY` (Production + Preview, marked Sensitive)~~ ✓ 2026-05-29

### Open follow-up — promote env var to production runtime

When the next production deploy goes out (any push to `master`), the production runtime will start verifying webhook signatures against `SENDGRID_WEBHOOK_PUBLIC_KEY`. **No action needed if you only ever changed it via Vercel UI** — Vercel injects it on the next build. If you used the Vercel CLI to set it locally, run `vercel env pull .env.production` afterwards to sync.

### How to test end-to-end

After production has the env var + new code:
1. SendGrid dashboard → Mail Settings → Event Webhook → Edit → **Test Your Integration** button at the bottom
2. Should return 200 from `/api/webhooks/sendgrid-bounce`
3. Send a real test email to a gmail address (use `/agent/transactions/<id>` to confirm a milestone manually). Within 30s the auto-emails card on that file should show `Delivered HH:MM` on the row, no chip
4. Send a test to a fake address (e.g. `nonsense@thissubdomainwillneverexist.invalid`). Within a minute it should show `bounced` chip + reason on hover

---

## Client-chase arc — flag flip + manual re-subscribe ops

The client-chase cron (`/api/cron/client-chase`, daily 08:30 UTC) is registered and tsc-clean but **flag-gated to a no-op** until you explicitly enable it.

### Step 1 — enable the flag once you've walked it on staging

Set `CLIENT_CHASE_ENABLED=true` in the Vercel environment for **staging first**, walk through the next morning's cron output (route logs + `ClientChaseState` DB rows + drained `OutboundEmailQueue` rows), then enable on production. Until the flag is `"true"`, the cron route returns `{ ok: true, skipped: "flag_disabled" }` and nothing is enqueued.

### Step 2 — manual re-subscribe path (no UI for v1)

If a contact unsubscribes and then asks their agent to re-enable update reminders, **the agent has no UI for this** — it's a manual DB op handled by you:

```sql
UPDATE "Contact" SET "unsubscribedAt" = NULL WHERE id = '<contact-id>';
```

Volume should be near-zero pre-launch. If/when manual ops becomes a regular task, build the UI then. The copy on the unsubscribe page and the respond-page opt-out banner correctly tells contacts to "tell your agent" — works whether the flip is DB or a future toggle.

### Step 3 — escalation review (no SLA, sanity check only)

When the cron escalates a `ClientChaseState` row (chase-count cap of 2 OR 14 days of silence, whichever fires first), `status` flips to `"escalated"`. Spot-check `SELECT * FROM "ClientChaseState" WHERE status = 'escalated'` periodically — disproportionately many escalations might mean cadence is too aggressive for real-world response patterns. Pre-launch with ~5 users this is mostly a sanity check.

---

## Medians-ready email — manual swap when it arrives

A new daily cron `/api/cron/medians-ready-check` watches the platform's accumulated completion data. The moment ≥50 distinct transactions have at least one non-reconciled completed milestone, the cron sends a one-shot email (`MEDIANS_READY`) to every superadmin with a per-milestone comparison table: current hardcoded value vs computed median vs sample size, tagged as **Ready** (≥30 samples), **Low sample** (10–29), or **Insufficient** (<10).

**The email will NOT re-fire.** A `SystemNotification` row keyed `medians_ready` is written after enqueueing, and subsequent cron runs short-circuit on its presence. To re-test (staging only), delete the row directly.

### When the email arrives, do this:

1. **Read the per-milestone table.** Decide which rows to action (the body suggests two paths: action only the ≥30 rows, OR wait until 100 transactions for higher per-row confidence).
2. **Edit [lib/services/fees.ts:77](lib/services/fees.ts#L77)** — replace the hardcoded `MILESTONE_DURATION_MEDIANS` values with the computed medians for the codes you're confident about. Leave the others on hardcoded values.
3. **Edit [lib/services/milestone-staleness.ts](lib/services/milestone-staleness.ts)** — flip `export const MEDIANS_READY = false;` to `true`. This re-activates platform-wide:
   - The slowness badge (Change 3 of the visibility pass): per-milestone "X days slower than typical" pills.
   - The predicted-exchange band (Change 2 of the visibility pass): "Around mid June" / "~mid Jun" on sidebar, portal, and chain LinkCards.
4. **Commit + deploy as a single PR**, e.g. `"fees: swap MILESTONE_DURATION_MEDIANS for learned values; MEDIANS_READY=true"`.
5. **Verify** that the slowness badges + exchange bands now render on real files. The staleness badge (Change 5) was always on — it doesn't depend on the flag.

### If you want to skip the email and use this signal yourself before it fires:

Query the DB directly: `SELECT COUNT(DISTINCT "transactionId") FROM "MilestoneCompletion" WHERE state = 'complete' AND "reconciledAtClaim" = false;`. When that hits 50 in production, the cron will fire on the next 09:00 UTC run.

### Staging steps (run before merging Change 6 to production)

```bash
# Migration already applied to staging by CC on 2026-05-21.
# Verify the table exists:
DATABASE_URL="<staging-direct-url>" psql -c '\d "SystemNotification"'

# To force-fire the cron on staging without waiting for 50 real transactions:
# (a) Lower TRANSACTION_THRESHOLD in app/api/cron/medians-ready-check/route.ts to your current count.
# (b) Hit the route with the staging CRON_SECRET:
curl -H "Authorization: Bearer <STAGING_CRON_SECRET>" https://<staging-deploy>.vercel.app/api/cron/medians-ready-check

# Confirm the OutboundEmailQueue got the row, then either wait for the daily
# drain (09:00 UTC) or run it manually:
curl -H "Authorization: Bearer <STAGING_CRON_SECRET>" https://<staging-deploy>.vercel.app/api/cron/drain-outbound-email

# Confirm the SystemNotification row was written:
DATABASE_URL="<staging-direct-url>" psql -c 'SELECT * FROM "SystemNotification";'

# Reset for re-test:
DATABASE_URL="<staging-direct-url>" psql -c 'DELETE FROM "SystemNotification" WHERE key = '\''medians_ready'\'';'
DATABASE_URL="<staging-direct-url>" psql -c 'DELETE FROM "OutboundEmailQueue" WHERE "emailType" = '\''MEDIANS_READY'\'';'

# Confirm EMAIL_SANDBOX_MODE=true on staging so sandbox-mode is on for the
# test send (no real email goes out — SendGrid validates but doesn't deliver).
```

### Production migration

Once staging walk is approved:

```bash
DATABASE_URL="<production-direct-url>" npx prisma migrate deploy
```

Then deploy the Change 6 code via `vercel --prod` from the visibility-pass arc's final approved commit.

---

## Founder Brief / Weekly Review — internal-account exclusion

Migration: `prisma/migrations/20260521150000_add_is_internal_flag/migration.sql`

Adds `isInternal Boolean default false` to `Agency` and `User`. The migration backfills:
- Every user with `role IN ('admin', 'sales_progressor', 'superadmin')` → `isInternal = true`
- The `Zero Progressor` agency → `isInternal = true`
- Every user under an internal agency → `isInternal = true`

After this lands, the metric rollup ([lib/services/metrics-rollup.ts](lib/services/metrics-rollup.ts)) and every signal detector under [lib/services/signals/detectors/](lib/services/signals/detectors/) skip internal activity, so the Founder Brief and Weekly Review only reflect real customer agencies.

### Staging steps (run first)

```bash
# Apply migration to staging
DATABASE_URL="<staging-direct-url>" npx prisma migrate deploy

# Verify backfill landed correctly
DATABASE_URL="<staging-direct-url>" psql -c 'SELECT email, role, "isInternal" FROM "User" ORDER BY email;'
DATABASE_URL="<staging-direct-url>" psql -c 'SELECT name, "isInternal" FROM "Agency" ORDER BY name;'
```

Then manually trigger the crons against staging:
- `POST /api/cron/rollup-metrics` with `Authorization: Bearer <CRON_SECRET>`
- `POST /api/cron/signals` (same header)
- `POST /api/cron/weekly-review` (same header) — eyeball the email; numbers should reflect the 4 real customer agencies only.

### Production steps (after staging looks clean)

1. **Delete Natalie Mills first.** She and any associated agency/transactions should be removed entirely, not flagged. Run in the Supabase SQL editor against project `gmkfustgwipgihpmpjpr`:

   ```sql
   -- Preview what's tied to her
   SELECT id, email, "agencyId", role FROM "User" WHERE email = 'ellisaskey+natalie@googlemail.com';

   -- For the agencyId returned above, check what else is in that agency
   SELECT COUNT(*) FROM "PropertyTransaction" WHERE "agencyId" = '<her-agency-id>';
   SELECT COUNT(*) FROM "User" WHERE "agencyId" = '<her-agency-id>';
   ```

   If the agency only contains Natalie and no real-customer data:
   ```sql
   DELETE FROM "Agency" WHERE id = '<her-agency-id>';
   -- Prisma cascade rules on User/Agency will clean up dependent rows.
   ```
   Otherwise delete just her User row.

2. **Deploy the migration to production.** Same `prisma migrate deploy` command, but with the production DATABASE_URL.

3. **Wipe historical rollup + signal data** so the next nightly cron starts from a clean slate (those rows reference the "51 sales in a week" test-data era). In the Supabase SQL editor:

   ```sql
   TRUNCATE "Signal", "DailyMetric" RESTART IDENTITY;
   ```

4. The 02:00 UTC `/api/cron/rollup-metrics` and 03:00 UTC `/api/cron/signals` jobs will rebuild from real customer activity only. Monday's Weekly Review should then reflect the genuine 4-customer baseline.

### Rollback plan

The migration is additive (one new column on two tables). If the brief starts hiding real activity (i.e. someone is wrongly flagged as internal), reverse with:
```sql
UPDATE "User" SET "isInternal" = false WHERE email = '<wrongly-flagged-email>';
```

---

## 🚨 BLOCKER — Email Arc production launch gate

**`drain-outbound-email` cron MUST run at least hourly before the Email Arc goes live in production. Currently set to daily (`0 9 * * *`) as a temporary workaround for Vercel Hobby plan's daily-cron limitation. Daily drain delays exchange/completion/celebration emails by up to 23 hours from the milestone event, defeating the operational purpose of the arc.**

Decision required before any production deploy of the Email Arc. Options:

- **(a) Upgrade Vercel to Pro (~$20/mo)** — revert both crons in `vercel.json` to `0 * * * *`. Cleanest, native solution. **Recommended.**
- **(b) External hourly cron service** (cron-job.org, EasyCron, or a GitHub Actions scheduled workflow) hitting `https://portal.thesalesprogressor.co.uk/api/cron/drain-outbound-email` with `Authorization: Bearer <CRON_SECRET>` once per hour. Free but adds an external dependency to a critical email pipeline.
- **(c) Accept daily latency** — NOT recommended. A vendor exchanging contracts at 10am Monday wouldn't get their chain mates notified until 9am Tuesday. The arc's "operational visibility" promise is broken.

This is a hard gate on the Email Arc going live in production, not a soft optimization. Withdrawal emails are unaffected (they fire synchronously at withdrawal time — the queue is only a fallback for them). Decline notifications are unaffected (also synchronous). Only exchange / completion / celebration emails are degraded by daily drain — and those are the most consequential of the six email types.

---

## Email Arc — schema migration (apply before Commit 2 deploys)

Migration file: `prisma/migrations/20260520000001_email_arc_schema/migration.sql`

Adds four things: `User.emailUnsubscribedAt`, `ChainLink.inviteUnsubscribedAt`, `PropertyChain.celebrationSentAt`, and the new `OutboundEmailQueue` table. All additive, no data loss risk.

```bash
# Set DATABASE_URL to STAGING direct connection URL (not pooler)
DATABASE_URL="postgres://postgres:..." npx prisma migrate deploy
```

Verify on staging:
- [ ] `User` table has `emailUnsubscribedAt` column (nullable, no default)
- [ ] `ChainLink` table has `inviteUnsubscribedAt` column (nullable, no default)
- [ ] `PropertyChain` table has `celebrationSentAt` column (nullable, no default)
- [ ] `OutboundEmailQueue` table exists with correct columns and indexes
- [ ] No errors in Supabase SQL editor after running

Once verified on staging, apply to production:
```bash
# Set DATABASE_URL to PRODUCTION direct connection URL
DATABASE_URL="postgres://postgres:..." npx prisma migrate deploy
```

---

## Email Arc — manual setup required before Stage 2 deploys

These must be in place before Stage 2 (implementation) starts. Stage 2 references the SendGrid group ID and DNS records.

- [ ] **SendGrid unsubscribe group** — log in to SendGrid → Email API → Unsubscribe Groups → Create Group. Name it "Sales Progressor chain emails". Copy the numeric Group ID and add it here: `SENDGRID_UNSUBSCRIBE_GROUP_ID=______`. Stage 2 needs this value as an env var.
- [ ] **Authenticated sending domain (`mail.thesalesprogressor.co.uk`)** — in SendGrid: Settings → Sender Authentication → Authenticate a Domain → enter `mail.thesalesprogressor.co.uk`. SendGrid generates three CNAME records. Add all three at your DNS registrar.
- [ ] **SPF record** — add `include:sendgrid.net` to the SPF record on `mail.thesalesprogressor.co.uk` (SendGrid's domain auth wizard generates the exact record).
- [ ] **DMARC record** — add a TXT record to `_dmarc.thesalesprogressor.co.uk`: `v=DMARC1; p=none; rua=mailto:dmarc@thesalesprogressor.co.uk`. Also ensure `dmarc@thesalesprogressor.co.uk` routes to a monitored inbox (can be the same as `support@` initially). After 4 weeks of clean reports, escalate to `p=quarantine`.
- [ ] **`UNSUBSCRIBE_SECRET` env var** — generate a random 32-byte secret (`openssl rand -base64 32`) and add as `UNSUBSCRIBE_SECRET` in Vercel production + staging + local `.env`. Stage 2 needs this for token signing.
- [ ] **DNS propagation check** — after adding records, verify with `dig TXT _dmarc.thesalesprogressor.co.uk` and SendGrid's built-in domain verification. Do not deploy Stage 2 before SendGrid confirms domain authentication is active.

---

## Partners page & broker feature — two database migrations required

Apply **both** migrations in order (staging first, then production). Both are additive and non-breaking.

---

### Migration 1 of 2 — broker models

Migration file: `prisma/migrations/20260510000001_broker_models/migration.sql`

Adds: `BrokerFirm`, `BrokerContact`, `AgencyPreferredBroker` tables; four broker columns on `PropertyTransaction`.

```bash
# Set DATABASE_URL to the STAGING direct connection URL (not pooler)
DATABASE_URL="postgres://postgres:..." npx prisma migrate deploy
```

Verify on staging:
- [ ] `/agent/partners` loads without errors
- [ ] Director can add a preferred broker (full card: firm, contact, phone, email, website)
- [ ] New sale form Stage 2 "Solicitors & Broker" shows broker picker pre-filled from preference
- [ ] `brokerFirmId` column visible in Supabase table editor on `PropertyTransaction`

---

### Migration 2 of 2 — broker website + referral flag

Migration file: `prisma/migrations/20260510000002_broker_website_referral/migration.sql`

Adds: `website TEXT` on `BrokerFirm`; `purchaserBrokerReferral BOOLEAN DEFAULT FALSE` on `PropertyTransaction`.

```bash
# Same DATABASE_URL as above (still STAGING)
DATABASE_URL="postgres://postgres:..." npx prisma migrate deploy
```

Verify on staging (after both migrations applied):
- [ ] `/agent/partners` broker card shows website link when set
- [ ] New sale form — select Mortgage + pick a broker → "Purchaser referred to [broker name]?" checkbox appears
- [ ] Submit a mortgage transaction with the checkbox ticked → property file sidebar shows "Purchaser referred to broker" badge

### Production

Once both verified on staging:

```bash
# Set DATABASE_URL to the PRODUCTION direct connection URL
DATABASE_URL="postgres://postgres:..." npx prisma migrate deploy
```

---

## New sale flow v2 — staged rollout playbook (Phase E complete)

**Phase E is shipped. Mobile polish is done. The flow is production-ready behind the feature flag. Read this section before flipping the flag.**

### Staging rollout (do this first)

- [ ] **Enable on staging** — in Vercel dashboard → salesprogressor project → Settings → Environment Variables → staging environment: add `NEXT_PUBLIC_NEW_SALE_V2=true`. Redeploy staging (or trigger a redeployment from the Deployments tab).
- [ ] **Smoke test on staging** — run the full checklist below before touching production.

### Smoke test checklist (staging, then production)

Run these after each flag flip:

1. **MOS upload flow** — drop a real MOS PDF onto the hero zone. Confirm extraction runs (spinner shows), form fills with address/price/solicitors/contacts. Confirm no console errors.
2. **Submit from extracted path** — fill in Purchase Type (not on MOS), click "Create transaction". Confirm redirect to `/agent/transactions/[id]?mosConfirmed=1`. Confirm VM2 and PM2 are marked complete in the milestones panel.
3. **Submit from manual path** — click "Prefer to fill in manually", complete Stage 1, click Continue, fill in contacts and details, click "Create transaction". Confirm redirect with `?newFile=1`. Confirm milestones initialised (no VM2/PM2 auto-confirm).
4. **Outsourced validation** — in manual mode, select "Send to progressor", submit without contacts. Confirm error appears on the Vendors section. Fix and resubmit.
5. **Duplicate address** — create a transaction, then try to create another with the exact same address. Confirm the duplicate modal appears with "View existing file" and "Create anyway". Test both paths.
6. **Draft round-trip** — start filling in the form (manual path), click "Save draft", navigate away. Return to `/agent/transactions/new-v2`. Confirm draft appears in the panel. Load it. Confirm form pre-populated and advanced to Stage 2 if Stage 1 was complete.
7. **Draft auto-save on MOS** — upload a MOS. Confirm a draft appears in the panel immediately after extraction (before you fill in anything else). Navigate away and return — draft still there.
8. **Mobile contacts layout** — resize browser to 375px. Confirm Vendors and Purchasers stack vertically (not side by side). Confirm pill pickers, text inputs all legible.
9. **HEIC guard** — if you have an iPhone HEIC photo handy, try dropping it on the hero zone. Confirm the inline error "iPhone photos need to be saved as JPEG…" appears and the upload does not proceed.
10. **Old form still works** — visit `/agent/transactions/new` (old URL, no flag). Confirm it still loads and a transaction can be submitted normally.

### Production rollout

- [ ] **Enable on production** — add `NEXT_PUBLIC_NEW_SALE_V2=true` to Vercel production environment variables. Redeploy. Run smoke test checklist items 1–5 against production immediately after.

### Rollback procedure

If anything is wrong after flag flip: remove `NEXT_PUBLIC_NEW_SALE_V2` from the environment (or set it to `false`). No code deploy needed. The sidebar button reverts to the old form. Old form is untouched and fully functional.

### Burn-in period

Wait 4–6 weeks of zero production issues before the old form deletion PR. The deletion PR removes `/agent/transactions/new`, `NewTransactionForm.tsx`, the old route, and the feature flag itself.

---

---

## Schema migration needed — chain invite status

- [ ] **Add `NO_EMAIL` to `InviteStatus` enum** — `lib/services/chains.ts` line 305 has a tautology (`"NOT_SENT" : "NOT_SENT"`) because `NO_EMAIL` doesn't exist in the Prisma enum. To fix properly: add `NO_EMAIL` to the `InviteStatus` enum in `prisma/schema.prisma`, create a migration (`npx prisma migrate dev --name add_no_email_invite_status`), apply to staging first, verify, then apply to production. Then update line 305 of `chains.ts` to `stub.stubAgentEmail ? "NOT_SENT" : "NO_EMAIL"`. The chain invite UI can then distinguish "has email, invite pending" from "no email provided."

---

## Quick wins (under 10 minutes each)

- [ ] **EPC API credentials** — EPC data shows "currently unavailable" on all property files because `EPC_API_EMAIL` and `EPC_API_KEY` are not set. Register a free account at https://epc.opendatacommunities.org/ → then go to Settings → API access to get your email and key. Add both as Vercel environment variables (Production + Preview), redeploy. Also add to local `.env` for dev. Once set, the EPC section on every property file will start showing the certificate data, rating badge, and a direct "View on GOV.UK" link to the actual certificate.
- [ ] **TOTP activation** — visit `/command/setup-2fa`, scan QR with authenticator app, enter code. Without this, `/command/*` is unreachable.
- [ ] **Replicate signup + API token** — sign up at replicate.com, create an API token, add `REPLICATE_API_TOKEN` to Vercel production env vars. Unblocks AI image generation in `/command/content`.
- [ ] **Verify the test email actually arrived** — check `inbox@thesalesprogressor.co.uk` for the SendGrid-delivered batch email from 2026-05-03 08:11 UTC. SendGrid says delivered; confirm it actually reached the inbox.

---

## Negotiator invitation flow — run before deploying (2026-05-07)

**New migrations to apply in Supabase SQL editor (staging first, then production).**

- [ ] **Run migration SQL — two blocks, same session**

  Open Supabase SQL editor (`gmkfustgwipgihpmpjpr` for production, `etidawkbqctarmsdjoxp` for staging).
  Run the contents of `prisma/migrations/20260507000001_negotiator_invitation/migration.sql` verbatim.
  It contains: (1) `ALTER TABLE "Account" ADD COLUMN IF NOT EXISTS "ext_expires_in" INTEGER;` and (2) the full `NegotiatorInvitation` table creation with indexes and foreign keys.
  Both are idempotent (`IF NOT EXISTS`). Apply to staging first; verify no errors; then apply to production.

- [ ] **Add Google OAuth credentials to Vercel production environment**
  - Go to [console.cloud.google.com](https://console.cloud.google.com) → create OAuth 2.0 client ID (Web application)
  - Authorised redirect URI: `https://portal.thesalesprogressor.co.uk/api/auth/callback/google`
  - Copy `Client ID` and `Client Secret`
  - Add to Vercel production env: `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`
  - Add same values to staging env (use a separate OAuth client or the same one with staging redirect added)

- [ ] **Add Microsoft/Azure AD OAuth credentials to Vercel production environment**
  - Go to [portal.azure.com](https://portal.azure.com) → Azure Active Directory → App registrations → New registration
  - Redirect URI: `https://portal.thesalesprogressor.co.uk/api/auth/callback/azure-ad`
  - After creating: Certificates & secrets → New client secret
  - Copy Application (client) ID, client secret value, and Directory (tenant) ID (or use `common` for multi-tenant)
  - Add to Vercel production env: `AZURE_AD_CLIENT_ID`, `AZURE_AD_CLIENT_SECRET`, `AZURE_AD_TENANT_ID`

---

## Account signups + DPAs (~30 minutes total)

- [ ] **PostHog (EU instance)**
  - Sign up at `eu.posthog.com`
  - Create project named `salesprogressor`
  - **Sign DPA in Settings → Project → Compliance** (this is the legal requirement)
  - Copy Project API Key (starts `phc_`)
  - Add to Vercel production env: `NEXT_PUBLIC_POSTHOG_KEY`, `POSTHOG_API_KEY`, `POSTHOG_PROJECT_ID`

- [ ] **Upstash Redis (free tier)**
  - Sign up at upstash.com
  - Create database in eu-west-1 region
  - Copy REST URL and token
  - Add to Vercel production env: `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN`
  - Optional: set `RATE_LIMIT_ENABLED=true` to activate (default: disabled)

- [ ] **Vercel deploy webhook**
  - Vercel project → Settings → Webhooks (or Deploy Hooks for newer projects)
  - Add webhook to `https://portal.thesalesprogressor.co.uk/api/webhooks/vercel-deploy`
  - Event: "Deployment Succeeded"
  - Copy signing secret → add to Vercel production env as `VERCEL_WEBHOOK_SECRET`
  - Unblocks the Health tab's deployments section in `/command`

- [ ] **SendGrid verified sender**
  - Confirm `updates@thesalesprogressor.co.uk` is verified
  - Confirm `inbox@thesalesprogressor.co.uk` forwards correctly to your inbox
  - Verify the daily content batch email actually reaches you

---

## Legal — DPAs to sign (1–2 hours, can be batched)

- [ ] **Anthropic** — sign DPA via Anthropic console, request zero-data-retention agreement for the API account if available
- [ ] **SendGrid (Twilio)** — sign DPA via SendGrid account / Twilio legal records
- [ ] **Vercel** — sign DPA via account settings
- [ ] **Supabase** — sign DPA via Supabase dashboard (Settings → Compliance)
- [ ] **PostHog** — done as part of PostHog signup above
- [ ] **Replicate** — confirm if DPA available; depends on data sent (image prompts only, no PII expected)
- [ ] **Upstash** — confirm DPA available; rate-limit counters only, no PII

---

## Email gaps to address (product decisions)

- [ ] **No instant welcome email** — `activation_day_1` fires at 09:00 UTC the day *after* signup. Someone who signs up at 10am hears nothing until the next morning. Decide: add an immediate trigger on account creation, or accept the delay?

- [ ] **Morning digest excludes negotiators** — role filter is `["admin", "sales_progressor", "director"]`. Negotiators only get the Monday brief. Decide: should negotiators get the daily morning digest too?

- [ ] **No onboarding email sequence** — one activation email, one stuck-day-3 nudge, then silence until 30 days. No "here's how to get the most out of the platform" flow. Decide: worth building a day 3/7/14 sequence, or is the in-app checklist enough?

- [ ] **`send_to_us_drop_21d` is outsourced-tier only** — self-managed users who go quiet for 21 days get nothing until the `quiet_30d` email. Decide: should self-managed users get their own 21-day check-in?

---

## Decisions and reviews (1–2 hours, founder thinking time)

- [ ] **Voice samples — write in your actual voice**
  - Currently filled with ChatGPT-generated placeholder text
  - Visit `/command/content/voice` and rewrite all 6 question answers
  - Spend 60–90 minutes; write like you'd tell a friend over a pint, not polished prose
  - The quality of every drafter output for the next year depends on this

- [ ] **Post one drafted-edited LinkedIn post manually**
  - Generate a draft, edit heavily, post manually to LinkedIn
  - This is the experiment that tells us whether the bottleneck is voice/topic/distribution/something else
  - Don't expect engagement — just do it once to see how it feels

- [ ] **Privacy / cookie / terms pages — legal review**
  - PR 55 produced factual content with `<!-- LEGAL REVIEW REQUIRED -->` markers
  - Send `app/privacy/page.tsx`, `app/cookie-policy/page.tsx`, `app/terms/page.tsx` to a UK tech lawyer
  - Budget: £500–2000
  - The markers tell the lawyer which sections specifically need their input

- [ ] **Confirm "Talk to us" email destination** for the trial paywall (Package A1)
  - When trial ends and user hits paywall, the modal CTA opens an email link
  - Decided 2026-05-25: use `support@thesalesprogressor.co.uk` (matches the
    address users see in privacy / cookie / terms pages for data + GDPR
    requests; `hello@` was a placeholder, not a real inbox).

- [ ] **Confirm welcome + warning email copy** before Package A1's trial emails go live
  - Welcome email (sent on signup)
  - Day 7 warning ("How's your trial going?")
  - Day 12 warning ("Your trial ends in 2 days")
  - Day 14 warning ("Your trial ends tonight")
  - CC will produce drafts; Ellis reviews and approves before they go live

- [ ] **Test the full Package A1 trial flow manually** when shipped
  - Sign up with a fresh email
  - Walk through the trial (or fast-forward via superadmin trial-end action)
  - Confirm paywall behaviour
  - Convert to paying via superadmin
  - Confirm paywall disappears

- [ ] **List your first 50 target estate agencies**
  - Real, named, specific (not "estate agencies in Manchester" — actual names)
  - Mix of sizes (10–50 sales/year, 50–200, 200+) so you can learn which segment converts
  - Source: Google Maps + Rightmove + your own judgement
  - When the outreach CRM ships, these become your initial prospect list

---

## Payments — Stripe account + pricing disclosure copy (PR 6 blockers)

The payments build plan (`docs/active/payments-build-plan.md`) is mid-rollout — PRs 1–5 shipped (schema, trial stamp, exchange snapshot, reversal handler, accrual cron + director-facing running total). PR 6 is **Stripe Elements card capture + the pricing-acknowledgement gate** and needs two things from you before it can ship.

### Step 1 — Stripe account + API keys (test mode only for PR 6)

PR 6 captures cards but does not charge — test-mode keys are sufficient. Live-mode keys come in PR 7 (real charging + failed-payment block).

1. **Create a Stripe account at https://stripe.com** if one doesn't already exist for The Sales Progressor. Use the company email; complete the basic business profile (you can finish "Activate your account" — the live-mode bits — later when PR 7 needs them).
2. In the Stripe dashboard, **toggle to "Test mode"** (top right).
3. From **Developers → API keys**, copy:
   - **Publishable key** (starts `pk_test_...`)
   - **Secret key** (starts `sk_test_...`)
4. Add to **Vercel → Settings → Environment Variables** for the **staging** environment:
   - `STRIPE_PUBLISHABLE_KEY` = the `pk_test_...` value
   - `STRIPE_SECRET_KEY` = the `sk_test_...` value
5. Repeat for **production** (same test-mode keys for now — we are NOT charging in production until PR 7. CC will swap to live-mode keys as part of PR 7 once you've activated the Stripe account properly).
6. Tell CC when done — PR 6's `lib/stripe.ts` initialiser will read these on next deploy.

### Step 2 — Pricing disclosure copy (the legal-weight screen)

PR 6 builds the acknowledgement gate that records "the director agreed to v1 of the terms" before card capture is allowed. The actual disclosure text is **not invented by CC** — it's a design/voice deliverable from you, since this is the one screen with legal weight in the whole flow.

The gate is built to read whatever's in the `TermsVersion` table. PR 6 ships the table empty; until you supply real copy and insert a row, the card-capture form is blocked behind a clear "Payment setup is not yet available — pricing disclosure pending" message. **No placeholder wording will be seeded.**

1. Draft the disclosure copy. It needs to cover:
   - What we charge (£59 in-house per exchange; £250/£300/£350 outsourced by exchange-confirmed sale price)
   - When we charge (monthly, on exchange — never before, never on fall-through)
   - The 14-day free trial (first 14 days of files are free-on-exchange forever)
   - Failed-payment behaviour (existing files keep running; new file creation blocks after ~7 days of failed payment until the card is updated)
   - The director-only billing scope (negotiators don't see prices)
   - VAT status (not VAT-registered today; the disclosure should note this and that pricing is inclusive)
2. Send CC the final text + the version tag you want recorded (suggested `"2026-05-payments-v1"`, bump when terms change).
3. CC will insert it as a single row into `TermsVersion`. After insert, the gate becomes operational with no code change required.

Until both steps are done, PR 6 is shippable as code but the card form will refuse to render — by design.

### Step 3 — PR 7 deliverables: webhook secret + endpoint registration + live keys for prod

PR 7 (real charging + failed-payment block) needs three things from you before it can flip to live in production. None of these are needed for staging — the staging deploy works against test-mode keys and there's no real charging on staging.

**3a — Register the Stripe webhook endpoint.**
- Go to Stripe Dashboard → **Developers → Webhooks → Add endpoint**.
- Do this twice: once in **Test mode** (for the staging deploy), once in **Live mode** (for production). They produce different signing secrets.
- Endpoint URL:
  - Staging test-mode: `https://salesprogressor-git-staging-ellis-askeys-projects.vercel.app/api/webhooks/stripe`
  - Production live-mode: `https://portal.thesalesprogressor.co.uk/api/webhooks/stripe`
- Events to send: `invoice.payment_succeeded`, `invoice.payment_failed`. (Add more later if PR 7+ extends to other event types.)
- After saving each endpoint, Stripe shows a **signing secret** (starts `whsec_...`).
- Add to Vercel env:
  - `STRIPE_WEBHOOK_SECRET` on **staging** = the test-mode whsec
  - `STRIPE_WEBHOOK_SECRET` on **production** = the live-mode whsec
- Tell CC when both are set.

**3b — Swap production STRIPE_*_KEY env vars from test-mode to live-mode keys.**

This is the moment real charging becomes possible on production — only do it when you're ready for that and have completed Stripe account activation.
- In Stripe Dashboard, toggle to **Live mode**.
- From Developers → API keys, copy the **Live** publishable key (`pk_live_...`) and secret key (`sk_live_...`).
- In Vercel **production** env, replace:
  - `STRIPE_PUBLISHABLE_KEY` → the live `pk_live_...`
  - `STRIPE_SECRET_KEY` → the live `sk_live_...`
- Staging stays on test-mode keys. Do NOT put live keys in the staging environment — staging should never charge real cards.
- After swap, the first real exchange in a new billing month on production will charge real money on the 1st of the following month. The accrual cron is already scheduled; PR 7 adds the issuance cron that does the actual Stripe charge.

**3c — Insert the 2026-05-payments-v1 TermsVersion row on production.**

This is the "PR 6 goes live" moment. CC will provide a small one-shot script with the same hard prod guard (validates project ID) as the staging insert. Only run it after Steps 1–3a above are done, and you've walked the full staging arc clean.

Once all three steps complete, PR 6 + PR 7 are both fully live in production.

---

## Future, deferred, not urgent

- [x] ~~Settings polish pass — consider tabbed layout once card count crosses ~8.~~ **Done (2026-05-25)** — superseded by the Account-area arc that consolidated /agent/settings into /agent/account/{billing,profile,team,notifications}. Tabbed layout via left nav, not glass cards. Settings retired via 301 redirect.
- [ ] External penetration test or security review (pre-launch, requires human security firm)
- [ ] Engage with industry communities (Property Industry Eye, The Negotiator, Propertymark LinkedIn groups) — 30 min/day
- [ ] ~~Decide on Vercel Pro upgrade ($20/mo) when you want sub-hourly cron granularity (`/api/cron/metrics-5min` is built but unwired pending this)~~ **Resolved (2026-05-25)** — route deleted; few exchanges a month doesn't justify 5-minute intra-day metrics rollups. Nightly `/api/cron/rollup-metrics` remains the only metrics aggregator.
- [ ] Decide whether to enable strict RLS in Supabase (currently bypass policies in place; full activation = future sprint per `docs/active/TODO.md`)

---

## Known issues

- **Stale session FK violations on transaction creation** — If a user's session JWT contains an `agencyId` that no longer exists in the database (e.g. agency was deleted, or test data rotated), creating a new transaction triggers a `PropertyTransaction_agencyId_fkey` foreign key violation and shows the "Something went wrong" error boundary. Workaround: sign out and back in. Long-term fix: validate `session.user.agencyId` against the Agency table on session refresh, force re-auth if invalid. *(Discovered 2026-05-05 on local dev — production unaffected.)*

---

## How this file works

- Every time CC builds something requiring founder action, CC adds the task here with enough detail that Ellis can do it without asking for clarification
- Tasks include: where to go (URL or location), what to do, why it matters, what env var to set or what action to take afterwards
- When Ellis completes a task, strike through with `~~` markdown — keep visible for record
- When a category becomes empty, leave the heading; new tasks of that category may arrive later
- This file replaces ad-hoc "manual task appendices" surfaced at end of build runs

## Google re-crawl after pricing flip (added 2026-08-31)

The pricing migration went live on prod 2026-08-31 (self-progress now free; JSON-LD `Offer` self price is now `"0"`; FAQ + /pricing copy rewritten). Google will keep showing the old **£59** rich result until it re-crawls.

**Action:** in Google Search Console, request re-indexing of `https://www.thesalesprogressor.co.uk/pricing` and the homepage. Optionally resubmit the sitemap.

## Restore local Prisma client after security-schema change (added 2026-09-01)

The `20260901160000_account_security` migration added `User.totpBackupCodes` + `User.sessionVersion`. Regenerating the Prisma client locally failed with EPERM because the `:3001` dev server holds the query-engine DLL, so it was regenerated with `--no-engine` (types only). The runtime client is therefore engine-less until a full regenerate.

**Action:** stop the `:3001` dev server, then run `npx prisma generate` (restores the engine-equipped client). Otherwise a dev-server restart hits P6001 on DB calls. Staging/prod are unaffected — the Vercel build runs a full `prisma generate` + `migrate deploy`.

## Email AI read — env flag EMAIL_AI_READ_ENABLED (added 2026-09-16)

Email ingestion v2 Phase D reads each new inbound email with Claude Haiku and stores a summary + suggested milestone/chain-step confirms or to-dos on the message (suggest-only). It is gated behind `EMAIL_AI_READ_ENABLED` and ships **dark** (flag absent = off), so no per-email spend happens yet.

**Action:** leave it OFF until the accept/dismiss UI (Phase D3) is live and the prompt is tuned on real emails. To switch on later, set `EMAIL_AI_READ_ENABLED=true` in Vercel (staging first). Cost ~US$0.0035/email on Haiku 4.5; only runs on matched, non-auto-reply inbound emails.

## PendingInboundEmail migration + engine restore (added 2026-09-16)

Email ingestion v2 Phase E2 added a `PendingInboundEmail` table (migration `20260916140000_pending_inbound_email`) for the agent-side "Needs filing" tray. It applies automatically on the next Vercel deploy (`prisma migrate deploy`) — staging first. Local `prisma generate` hit EPERM (the `:3001` dev server holds the query-engine DLL), so it was regenerated with `--no-engine` (types only).

**Action:** stop the `:3001` dev server, then run `npx prisma generate` (restores the engine-equipped client) before relying on a local dev-server restart. Staging/prod unaffected — the Vercel build runs a full generate + migrate deploy.

## Manual data retention — 7-year transaction purge (added 2026-10-27)

Our Privacy Policy and DPA (Schedule A) commit to deleting/anonymising transaction, contact, communication and document data **7 years after a sale completes**. The automated retention cron (`app/api/cron/data-retention`) currently anonymises inactive **staff User accounts only** — it does NOT purge completed transactions, contacts, comms logs, or Supabase Storage documents. Decision (2026-10-27): this will be done **manually**, not built, for now.

**Action (recurring, long-horizon):** periodically review completed sales and remove/anonymise any whose `completionDate` is more than 7 years ago, including their Contacts, OutboundMessage logs, and uploaded documents in Supabase Storage. First real candidates arrive ~2032-2033 (pre-launch has no live completions before then), but set a standing annual calendar reminder now so the policy commitment is honoured. If volume grows, revisit building an automated purge instead.

## Manual erasure-on-request for client records (added 2026-10-27)

Decision (DPIA, 2026-10-27): the privacy policy's promise to anonymise a client's records on an erasure request is kept as written, but is **not built** — so, like the 7-year purge, erasure requests are handled **manually** until the Command Centre anonymisation tool ships. When a buyer/seller/solicitor (via their agency as controller) requests erasure, manually anonymise the Contact (name/email/phone), their OutboundMessage content, and remove their uploaded documents from Supabase Storage. Tracked in docs/compliance/dpia/GDPR-ACTION-PLAN.md (Medium: build contact/document anonymisation tool).

## SendGrid inbound-parse secret — SENDGRID_INBOUND_SECRET (added 2026-10-27)

The inbound-email webhook (`app/api/webhooks/sendgrid-inbound`) now enforces a shared secret passed as a `?k=...` query param, because SendGrid Inbound Parse does not sign its requests. The check is skipped while the env var is unset (so live inbound mail isn't interrupted), and enforced once it's set.

**Action:** (1) set `SENDGRID_INBOUND_SECRET` to a long random value in Vercel (staging first). (2) In SendGrid → Settings → Inbound Parse, append `?k=<that value>` to the POST URL for each configured host. Once both are done the endpoint rejects any unsigned request. Rotating = change both places.

## HaveIBeenPwned password check — new outbound integration (added 2026-10-27)

The shared password validator (`lib/auth/password-policy.ts`) now rejects passwords found in known breaches, checked against the HaveIBeenPwned range API using k-anonymity (only the first 5 chars of the SHA-1 hash leave the server; never the password or full hash). No API key or account is required for the range endpoint. The call is fail-open (a HIBP outage never blocks sign-ups; the length rule still applies). Minimum length raised to 10.

**Action:** none required to run (no key). Surfaced here per the "new third-party integration" rule. If you later want the authenticated HIBP API for other features, that needs a key. Also note: client-side sign-up/reset forms still display an "at least 8 characters" hint in a few places (cosmetic) — align them to 10 in a follow-up so the hint matches the server rule.

## Boardwalk proposal microsite (`/proposal/boardwalk`) — go-live steps

Built 2026-11-25. The experience works today on the built-in password `2027`
(validated server-side via a resilient fallback), but three manual steps light
up the rest:

1. **Apply the migration (staging first, Law 3).** `20261124000000_add_proposal_microsite`
   creates five isolated `Proposal*` tables (additive only — touches nothing
   existing). Until applied, invitation links, access analytics and password
   rotation are dormant; the gate still works. Run `npm run db:migrate:staging`,
   verify, then production.
2. **Drop the original PDF** at `private/proposal/beyond-sales-progression.pdf`
   (outside `/public`). Enables the gated "Download the original PDF" button.
   See `private/proposal/README.md`.
3. **Grab the invitation links** from the Command Centre → System → **Boardwalk
   proposal** (`/command/proposal`). It seeds Nick / Jack / Ellis links on first
   open (post-migration); copy each and send. Password stays `2027` — rotate or
   revoke from that page. Your own "Ellis (review)" link is excluded from the
   headline engagement metrics.

Note: the standard TSP cookie-consent bar currently also shows on the proposal
(it's the shared app banner). Say the word if you'd like it suppressed on this
surface only.

## Business OS Phase 0 — manual tasks (2026-12-13; full detail in docs/active/business-os/03-PHASE0-DISCOVERY.md §14)

1. **Sentry read access (unlocks the exceptions feed + Claude Code diagnostics).**
   In Sentry: Settings → Auth Tokens → create an org token with read-only scopes
   (`org:read`, `project:read`, `event:read` — no write scopes). Provide as env
   vars `SENTRY_AUTH_TOKEN`, `SENTRY_ORG`, `SENTRY_PROJECT` (Vercel prod +
   staging + local .env). Separately, in an interactive Claude Code session run
   `/mcp` and authenticate the Sentry connector.
2. **Better Uptime:** no trace in code or env — confirm whether an account
   exists at all. If not and you want uptime monitoring: create one, add an
   HTTPS monitor on `/api/healthz`, and say the word so Phase 1 can wire
   heartbeat monitors for the critical crons.
3. **Dot:** confirm which product/plan Dot actually is (research points to
   OpenAI "Dots" on ChatGPT Business — doc 03 §9), and answer the 8 capability
   questions in doc 03 §9 (the pivotal one: can it call a custom OAuth MCP
   server with WRITE actions inside a scheduled/recurring run?).
4. **Outreach mailbox/domain:** confirm the dedicated cold-outreach domain +
   M365 mailbox exist; verify SPF/DKIM/DMARC on that domain; provide the
   mailbox address; create one extra TEST mailbox for the proof of capability.
5. **Marketing compliance (before ANY cold send):** approve Ltd/LLP-only entity
   screening for automated email; subscribe to TPS + CTPS screening for call
   lists (re-screen ≤28 days); approve the LIA + privacy-notice wording when
   drafted (the notice must name the public data source, linked in first-touch
   emails).
6. **Decision Q11:** one outreach mailbox capped ~50/day vs a second
   mailbox/domain to reach the eventual 100/day (practitioner consensus says
   don't push one M365 mailbox to 100).
7. **Decisions from the Phase 0 report:** Batch 1 approval (doc 03 §16), reset
   scope (archive all 363 vs 362 + review the 1 touched), and whether
   guaranteed pre-send enforcement is required (decides Dot architecture A vs D).

## Business OS Batch 2 — manual tasks update (2026-12-13; detail in docs/active/business-os/05-BATCH2-RESET-MAILBOX.md)

**Change to an earlier item:** Dot configuration is NO LONGER a January
prerequisite (Option D decision — TSP sends via Graph; Dot is optional later).
Item 3 of the Phase 0 list above becomes optional/deferred.

Still required (carried forward): Sentry read token + env vars; Claude Code
Sentry `/mcp` authentication; Better Uptime confirmation; compliance pack
(entity screening, TPS/CTPS subscription, LIA + privacy notice) before ANY send.

New for the Outlook-first dispatch path:
1. **Dedicated outreach mailbox + domain:** confirm they exist; verify
   SPF/DKIM/DMARC on the outreach domain; provide the mailbox address.
2. **Microsoft Graph authentication (when the dispatch batch is authorised):**
   Recommended start = the EXISTING delegated flow — you sign the normal
   Outlook connect flow into the outreach account once (needs
   MICROSOFT_CLIENT_ID/SECRET/TENANT_ID app to allow that account; no tenant
   permission changes). If unattended refresh proves unreliable, the
   app-identity alternative requires: an app registration with APPLICATION
   permissions Mail.Read + Mail.Send, admin consent, AND an Exchange
   ApplicationAccessPolicy restricting the app to ONLY the outreach mailbox
   (`New-ApplicationAccessPolicy -AppId <appId> -PolicyScopeGroupId
   <outreach-mailbox> -AccessRight RestrictAccess`) — without that policy the
   app could read/send as every mailbox in the tenant. Do nothing yet; decide
   at the dispatch batch.
3. **Controlled test mailbox:** one extra M365 mailbox for dispatch-batch
   testing (never the real outreach mailbox, never real prospects).
4. **Prospect reset production run:** when ready, approve the execution
   procedure in doc 05 §4 (plan output → your approval → guarded one-shot →
   verification evidence). Nothing runs without that approval.

## Business OS Batch 3 — corrections + new manual tasks (2026-12-13)

**CORRECTION to the Batch 2 Graph item:** Application Access Policies are
LEGACY ("don't create new ones" — Microsoft). If/when the app-identity route is
chosen, use **Application RBAC** instead, and grant NOTHING tenant-wide in
Entra (RBAC unions with Entra grants — an Entra-level Mail.Send would defeat
the scoping):
  New-ServicePrincipal -AppId <appId> -ObjectId <spObjectId>
  New-ManagementScope -Name "TSP outreach mailbox" -RecipientRestrictionFilter "Alias -eq '<outreachAlias>'"
  New-ManagementRoleAssignment -App <spObjectId> -Role "Application Mail.ReadWrite" -CustomResourceScope "TSP outreach mailbox"
  New-ManagementRoleAssignment -App <spObjectId> -Role "Application Mail.Send" -CustomResourceScope "TSP outreach mailbox"
  # Negative test (expect InScope: False for every row):
  Test-ServicePrincipalAuthorization -Identity <spObjectId> -Resource <anyOtherMailbox>
Recommended start remains the DELEGATED flow (sign the outreach account into
the existing connect flow once) — do nothing until the dispatch batch is
authorised. If delegated is used: exclude the outreach account from any
Conditional Access sign-in-frequency policy (it breaks unattended refresh).

**Operational requirements for the outreach mailbox (before any dispatch):**
- NO inbox rules that move messages out of the Inbox (rule-moved replies can
  evade the Inbox delta sync).
- NO archive policy on the mailbox (archive moves break immutable message ids).

**Blocks local development: nothing.** Blocking external verification only:
Sentry token + /mcp auth · Better Uptime confirmation · outreach mailbox/domain
+ DNS auth + test mailbox · compliance pack (entity screening sign-off,
TPS/CTPS, LIA + privacy notice) · physical iPhone install+push test (messenger
M2) · authorised deploy for migrations + production job observation.
Blocking eventual activation only: production reset execution approval
(doc 06 §1.1 plan + checksum) · G2b live-pilot authorisation.

## Business OS Batch 4 — status update (2026-12-13)

**COMPLETED BY YOU (recorded; TSP-side verification status in brackets):**
- Sentry read integration + SENTRY_READ_TOKEN in Vercel [client rewired to it;
  live read verified only on deployment — token is production-only]
- Sentry MCP authenticated in Claude Code [usable from any NEW session; this
  working session predates the auth — first new session should do a read-only
  issue list as the verification]
- Better Stack account, 2 monitors, read-only BETTERSTACK_API_TOKEN (prod-only)
  [integration built + mock-verified; live read happens on deployment]
- Outreach domain in M365 (GoDaddy DNS — Cloudflare reference corrected),
  shared mailbox hello@salesprogressorapp.co.uk with Full Access + Send As,
  Sent-Items copies ON, MX/SPF/Autodiscover/verification records [recorded;
  NOT yet functionally verified]

**STILL OPEN (yours):**
1. DKIM: wait for Defender to recognise the two CNAMEs, then ENABLE DKIM for
   salesprogressorapp.co.uk (Defender → Email authentication). Until enabled,
   the mailbox is not send-ready.
2. Shared-mailbox smoke test: send/receive one normal email by hand from
   hello@ via Outlook (proves the mailbox itself works).
3. Controlled test recipient inbox (any external mailbox you control) for the
   dispatch activation tests.
4. Better Stack: confirm you received a test notification; APPROVE adding one
   more monitor on https://portal.thesalesprogressor.co.uk/api/healthz?depth=db
   (expects HTTP 200) — this one distinguishes app-up from database-ready.
   Not configured yet (needs your approval).
5. Graph auth at ACTIVATION (not now): sign the connect flow in ONCE with your
   member account using the outreach variant we'll add then — it must request
   Mail.ReadWrite.Shared + Mail.Send.Shared (shared-mailbox scopes; the normal
   agent connect stays narrow). Set OUTREACH_MAILBOX_ADDRESS=
   hello@salesprogressorapp.co.uk in Vercel. OUTREACH_DISPATCH_ENABLED stays
   UNSET (kill-switch off) until you explicitly authorise the pilot.
6. Compliance pack unchanged: TPS/CTPS, LIA, privacy notice, provider
   suitability + isolation review BEFORE any live outreach.

Dot research handoff: template downloadable at Command Centre → Prospects →
Research (header contract in doc 08 §6). Large files split automatically.

## Batch 5 — Support M2 (installable support workspace + admin push)

Code is complete but push stays INERT until these are done (full detail +
acceptance script: doc 07 §16):

1. ~~npm install web-push~~ — ALREADY SATISFIED: `web-push` ^3.6.7 is already
   in package.json (the agent/portal push in lib/services/push.ts uses it).
   No install needed.
2. VAPID keys: agent push already requires `VAPID_PUBLIC_KEY`,
   `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` — VERIFY they exist in Vercel
   production AND preview (`vercel env ls production`). If generating fresh:
   `npx web-push generate-vapid-keys`, and set
   `VAPID_SUBJECT=mailto:ellis@thesalesprogressor.co.uk`.
3. ADD `NEXT_PUBLIC_VAPID_PUBLIC_KEY` (same value as `VAPID_PUBLIC_KEY`) to
   Vercel production AND preview — the support push API serves it to the
   client for the subscribe call.
4. Apply migration `20261213180000_support_messenger_m2` staging-first, then
   production via `migrate deploy` (Law 3) — NOT applied anywhere yet.
5. iPhone acceptance: run the numbered physical-device script in doc 07 §16
   (iOS ≥ 16.4; Add to Home Screen is REQUIRED for iOS web push; includes
   teardown). Record results in the batch record.

## Batch 7 — next release candidate ready for your approval (2026-12-13)

Everything from Batch 6's local features is now browser-verified and sitting
in a clean candidate worktree (`..\bos-7c`, based on current staging) together
with Support M4. Evidence: doc 13 §V. Your items:

1. **Release approval:** say go and I commit the 7C candidate (grouping in doc
   13 §4.3), push to staging, apply the three new additive migrations the same
   controlled way as Batch 6A, and verify. M4 can be dropped from the
   candidate cleanly if you'd rather hold it (separation line in doc 13 §4).
2. **Production decision (separate):** the production migration history is
   CLEAN (unlike staging) — `migrate deploy` works there. The exact cherry-pick
   procedure honouring the master/MCP conventions is doc 13 §4.3; it needs
   your go after the staging spot-checks.
3. **One manual staging pass for M4 attachments** (after the 7C staging
   release): send a support message with a small PNG attached and confirm it
   renders inline — the isolated harness can't test the real storage bucket.

## Batch 6 — staging is LIVE with the Business OS (2026-12-13)

Staging now serves candidate `906a53de`
(https://salesprogressor-git-staging-ellis-askeys-projects.vercel.app). Your
items:

1. **10-minute signed-in staging spot-check** (I can't — staging passwords are
   only in your password manager, by design): sign in as superadmin →
   /command/system?tab=monitoring (exceptions feed renders; Better Stack
   honestly "not configured" on staging), /command/prospects → Research tab
   (download template; optionally preview the synthetic example CSV — commit
   nothing), /command/growth → Inbox tab (empty states + "off (kill-switch)"
   chips), /command/support (workspace renders; "Push not configured" expected
   until item 2). Then as a Hartwell director → /agent/support "Message us" →
   send a test message → see it appear in /command/support and reply. Tell me
   the outcome; that closes the staging-verified status for these surfaces.
2. **iPhone PWA + push on staging:** add VAPID env to staging per the Batch 5
   M2 items below, then run the iPhone script (doc 07 §16 / doc 12 §11-A).
3. **Production release decision:** staging evidence is in doc 12 §V. Say go
   and I prepare the production promotion proposal (separate approval — note
   it must handle master's cherry-pick convention and the MCP-exclusion rule;
   production remains untouched until then).
4. **healthz monitor:** the `?depth=db` endpoint is NOW LIVE on staging
   (verified 200). Configure the Better Stack monitor only when you decide —
   the production endpoint arrives with the production release.

## Batch 5 — remaining founder items (full detail: docs/active/business-os/09 + 10 + 11)

1. **Privacy policy (legal clock running):** review + approve the proposed
   wording in doc 10 §C (new §12 "Marketing our own service to estate
   agencies" + the §3 "no marketing" sentence amendment), ideally with the
   solicitor. UK GDPR Article 14 expects the transparency information to be in
   place within ONE MONTH of each research batch being collected — research is
   already underway, so this is the one compliance item with a deadline.
   Publishing is NOT done by Claude without your explicit approval.
2. **LIA sign-off:** read doc 10 §B (one page of substance); if you agree,
   say so and the sign-off date gets recorded. Review annually or on any scope
   change (consumer data / individual subscribers / bought lists would
   invalidate it).
3. **TPS/CTPS manual procedure:** doc 10 §D is your pre-call-session checklist
   (CTPS lookup, 28-day validity, record in prospect notes). No software will
   be built for this (your decision, recorded).
4. **Release approval:** doc 09 §4.3 (what ships) + §4.5 (staging-first
   procedure) await your separate go-ahead. Note the schema entanglement rule
   in §4.3 — the concurrent enquiries migration ships with any schema commit.
5. **Better Stack healthz monitor:** still approved-in-principle only — tell
   me when to configure `?depth=db` monitoring and it becomes a 5-minute task.
6. **Outlook activation:** doc 11 Phases A–E in order, each gated on you;
   Phase A (Entra delegated scopes Mail.ReadWrite.Shared + Mail.Send.Shared +
   admin consent) is the first ~15-minute manual step when you choose to start.
