---
name: project_spb_agent_side_audit
description: "Audit of the estate-agent side after external Sales Progression Businesses; findings + Ellis's intended-vs-bug reframe + remediation progress"
metadata: 
  node_type: memory
  type: project
  originSessionId: 9354e7ab-9271-4c10-89ae-6d09eb3800a2
---

Comprehensive read-only audit (2026-10-15) of the estate-agent experience after external SPBs shipped ([[project_multi_progressor]], [[project_command_centre_businesses]]). Ran 6 parallel sub-audits. Core engine is sound: per-file `progressionBusinessId` access boundary, exchange billing ring-fence (`billing-trigger.ts:72` isTspBusiness branch — external files never trigger TSP agency billing), per-progressor email sender/reply-to/brand/copy-override. Historical P0 ownership holes already remediated.

**Headline defect (CONFIRMED): connection handshake = cross-tenant admin.** `respondToConnectionRequest` (`lib/services/progression-clients.ts:220`) links a PRE-EXISTING independently-owned agency; `getClientAgencyDetail` (`:668`) + `assertOwnerOfClient` (`:827`) gate only on link existence. Violated the file's own V1 SECURITY INVARIANT (`:295-305`). SPB owner could take the director seat, remove staff, inject accounts, overwrite branding.

**Ellis's reframe (important — most of CRIT-1 is INTENDED):** SPB + agency "work closely, half one company half not." INTENDED, keep: see staff roster, add colleagues, set agency logo/branding (but agency's own choice overrides the SPB's). BUGS to block: SPB making itself director / demoting the real owner; kicking out / deactivating the agency's staff.

**Decisions locked (2026-10-15):**
- Account-takeover fix uses the ACTIVATED-ACCOUNT rule (if target has a password, the SPB can't reassign the director seat or remove them), NOT a schema provenance column — consistent with existing self-protection on renameClientAgencyAction.
- Take-back of a sale from a progression company: NO self-service button built. Agent sends it back from THEIR side, it can't be "taken". Fee is off-platform (agent pays SPB directly) so TSP doesn't police a charge. Ellis thinks the hero control exists — it half does (SwitchServiceTypeModal has the copy but it's admin-only + admin can't load external files, so a director currently CANNOT send an external file back). OPEN DECISION: enable director-initiated handback (small perm change + must clear progressionBusinessId) vs keep admin/manual.
- No "mixed" agencies: an agency uses ONE outsourcing destination — TSP-team OR external — not both (self-progress always allowed alongside; multiple EXTERNAL companies together still fine, e.g. Knights+Jo+Annalise). If mixing ever attempted: block + email ellis@thesalesprogressor.co.uk. (Replaces fixing the mislabelled service-split donut.)
- Disconnecting an SPB leaving its in-flight files accessible = FINE as-is (let them finish).
- Billing logic untouched — migrated files correctly charge £5 at exchange onto next 1st; only an inaccurate internal comment to fix.

**LIVE ON PROD 2026-10-16** — all 12 SPB commits fast-forwarded to master as part of a whole-staging merge (37 commits total, incl. the settings/emails/chasing/portal/terms arcs + 2 migrations: terms_v6_rephrase, business_portal_defaults). Ellis confirmed the full-branch scope. master @ b4b99b02. NB: Ellis asserted "all verified"; I did NOT click-test the handback control / no-mix alert email / progressor filter in a running app — unverified visually at merge time.

**The 12 SPB commits (tsc clean each):**
1. `1707ab19` account-takeover lockdown — makeClientMainContactAction + removeClientPersonAction gate on activated password (`app/actions/progression-clients.ts`).
2. `345795cd` weekly-update agency opt-out no longer silences external-SPB files (`lib/services/client-weekly-update.ts`).
3. `f7294e48` + **CORRECTED by `f3dbc4cb`** handback — the SPB OWNER (not the agent — agents can't take files back) hands a file they run back to the agency (outsourced -> self_managed) from the file hero. Gated: role=sales_progressor + progressionBusinessRole=owner; business access scope guarantees it's their own external file. Clears progressionBusinessId + outsourcedAt (agency regains it; keeps businessPerSaleChargedAt). TSP-managed take-back stays admin-only. `switchServiceTypeAction` + PropertyHero (canProgressorHandBack) + layout (isBusinessOwnerOfFile) + SwitchServiceTypeModal (owner-perspective copy "Hand back to agency").
4. `2acab052` rebuild chaseRuleSnapshot on handover (exported buildChaseRuleSnapshot; `app/actions/transactions.ts`).
5. `1d1fe49a` no-mixing rule — new `lib/progression/outsourcing-mix.ts` (wouldMixOutsourcing + alertOutsourcingMix email to ellis@); enforced in create + handover. Rule: an agency's outsourced sales all TSP OR all external, never both; self-progress always fine; multiple externals together fine.
6. `8672fd8e` per-row "Handled by {business}" label on All Files (`lib/services/transactions.ts` list include + `TransactionRowView`).
7. `1ca8db7e` "Progressor" filter section on All Files, shown at 2+ external companies (`segments.ts` + `FilesWorkspace`).
8. `ce997df0` billing comment wording fix only (no logic change).
9. `8201f668` connect-handshake hardening — uniform no-match response (enumeration) + 30-day request expiry (`lib/services/progression-clients.ts`).

**#2 branding precedence: VERIFIED already correct** (`lib/email/agency-sender.ts:174` agency.emailTheme ?? business.emailTheme ?? default; logo always agency's) — no change.

Also: `70a4bafb` re-handover billing FIXED — per-(business,sale) Stripe idempotency key + handover resets businessPerSaleInvoicedAt, so a 2nd company taking a handed-back sale is charged its own £5 (rule: each company that runs the sale pays its own £5). `df3e7f49` added `__tests__/progression/outsourcing-mix.test.ts` (6 cases, passing).

**STILL open caveats:** nothing driven in a running app yet — handback control (SPB-owner file view), no-mix alert email, and the All Files progressor filter are unverified visually (recommend a staging click-through). Action-level tests (handback access-clear, handover £5 stamp) not added — they need a server-action harness; only the pure-function no-mix guard is unit-tested. 12 commits total on staging, UNPUSHED. See [[feedback_no_auto_push]] [[feedback_sales_prog_commit_sweep]].
