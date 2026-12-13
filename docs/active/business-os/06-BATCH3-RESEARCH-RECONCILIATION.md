# Batch 3 — Research intake (3A), Batch 2 reconciliation, dispatch groundwork

> Business OS batches 3A (implementation) + the Batch 2 reconciliation items +
> Microsoft findings, authorised 2026-12-13. Companion: the support-messenger
> DESIGN is [`07-SUPPORT-MESSENGER-DESIGN.md`](07-SUPPORT-MESSENGER-DESIGN.md)
> (Batch 3B — no implementation). No production writes, no shared-env
> migrations, no mailbox connections, no sends, no dispatch, nothing
> committed/pushed/deployed.

## 1. Batch 2 reconciliation

### 1.1 Production reset plan (§2.1) — CAPTURED, awaiting your checksum approval
Read-only run of the real `planPipelineReset` against production, 2026-12-13
12:29 UTC. Full artefact (incl. all 363 recorded identifiers):
[`artifacts/reset-plan-2026-12-13.json`](artifacts/reset-plan-2026-12-13.json).
- Environment: production project `gmkfustgwipgihpmpjpr`, via the guarded read-only mechanism.
- Affected records: **363** (statuses: 362 `new`, 1 `contacted`).
- Criteria: `archivedAt IS NULL ∧ convertedAgencyId IS NULL ∧ source≠'chain' ∧ sourceChainLinkId IS NULL`.
- **Checksum: `f97cd512161eca6c0b1a4691e565cce10b6c6cc57cbf7ed832f5681c0bfc1452`** (sha256 over the sorted id set — execution refuses any altered set).
- Drafts: 1 prospect with 1 never-dispatched email row. Flows: **1 active flow** (will be halted; its id + its pending steps are recorded in the execution output). Campaign dependencies: 0 outreach assignments.
- Chain protection: 0 chain-sourced prospect rows in scope; **98 eligible ChainLink leads confirmed untouched** (different table, counted in the plan). Converted customers: 0 in scope (criteria-excluded; currently none exist).
- Suppression: 0 suppressed rows (flags preserved by archive regardless).
- Recently active: 0; already archived: 0 — **no drift from the approved baseline**.
- Expected post-execution: active pipeline 0, archived 363, zero active flows/queued steps on archived rows (verified by `verifyPipelineReset` + a counts re-run presented after execution).
- Audit records: one `ProspectActivity` "archived: January 2027 pipeline reset" per row, carrying the plan checksum + stamp.
- Rollback: §1.2. Execution remains gated on your approval of exactly this plan + checksum.

### 1.2 Rollback guarantees — exact state-change inventory (§2.2)
The reset changes exactly four things (now codified in
`lib/command/prospect-pipeline-reset.ts` as the state-change inventory):
1. `Prospect.archivedAt` null→stamp — **rollback restores** (stamp-matched only; later legitimate changes never overwritten).
2. `ProspectFlow` active→halted("archived", completedAt=stamp) — **rollback does NOT restore** (outreach never auto-restarts). Recoverable manually: `haltedFlowIds` are now recorded in the execution output; only status/haltedReason/completedAt changed.
3. `ProspectFlowStep` scheduled|queued→skipped(skippedAt=stamp) — **not restored**; recoverable from the recorded `skippedStepIds` (a step with `queuedAt` set was queued, else scheduled; `scheduledFor` is retained).
4. `ProspectActivity` append-only audit rows — never deleted; rollback appends a counter-entry.
Rollback is therefore **explicitly partial restoration by design** — it restores pipeline membership, not outreach scheduling — and is documented as such everywhere it's described. Concurrent-modification guards verified by integration test: checksum tamper refused; a row modified after planning is skipped (`modified_since_plan`); re-execution idempotent; conversion-after-archive leaves rollback's stamp-match untouched (restored 3 of 4, 1 left, proven).

### 1.3 Microsoft authentication (§3.1) — corrected recommendation
Research (Microsoft Learn, cited in the session record): **Application Access
Policies are replaced by Application RBAC** ("Don't create new App Access
Policies"); RBAC grants are **independent of Entra grants and union with them**
— so a mailbox-scoped app must hold **NO tenant-wide Mail.\* grants in Entra at
all**, only EXO role assignments (`New-ServicePrincipal` → `New-ManagementScope`
/ `-RecipientGroupScope` → `New-ManagementRoleAssignment -App … -Role
"Application Mail.ReadWrite" / "Application Mail.Send" -CustomResourceScope …`).
Negative test = `Test-ServicePrincipalAuthorization -Identity <app> -Resource
<otherMailbox>` → expect `InScope: False` on every row (the previously-named
"Test-ServiceAccessRight" does not exist), PLUS a live negative Graph call as
end-to-end proof (the cmdlet checks RBAC only, not Entra leftovers).
**Delegated findings:** confidential-client refresh tokens rotate on every use,
max-age *until-revoked*, 90-day **inactivity** window only (a 15-min cron never
approaches it); a password change does NOT revoke confidential-client tokens —
only explicit session revocation / M365-admin-center reset does; Conditional
Access sign-in-frequency policies would break unattended use (exclude the
outreach account or go app+RBAC).
**Recommendation matrix:** START delegated (zero tenant changes, strong
isolation by sign-in, viable unattended); SWITCH to app+RBAC (no client secret
in the mailbox's user context, no CA entanglement, cleanest least-privilege)
when dispatch goes live if any delegated fragility is observed. Both paths
documented in ELLIS_MANUAL_TODO (corrected — the AAP instruction is superseded).

### 1.4 Immutable message identity (§3.2) — ADOPTED for the dispatch spec
Findings (Microsoft Learn, cited): default Graph ids CHANGE when a message
moves folders (exactly Drafts→Sent Items); `Prefer: IdType="ImmutableId"` is
per-request, supported on message create/GET/delta/subscriptions; delta tokens
are compatible with both id formats (no resync to switch);
`translateExchangeIds` (`restId` ↔ `restImmutableEntryId`, ≤1000/call, app
permission User.Read.All — flagged) migrates stored ids. Immutable ids survive
intra-mailbox moves; they break on archive-mailbox moves and PST export/reimport
(irrelevant to a dedicated outreach mailbox, but the mailbox must not have an
archive policy — added to the operational requirements). **The documented
draft-first pattern is adopted for dispatch:** create draft with the Prefer
header (201 + immutable id) → send draft (202) → GET the SAME id = the Sent
Items copy, with the documented timing caveat (copy appears only after the send
completes → reconcile-with-retry, which our `unknown` state already models).
Direct `sendMail` returns 202 with NO id — unusable for reliable reconciliation.
Permissions: draft-first needs Mail.ReadWrite + Mail.Send (vs Mail.Send alone)
— accepted, and already implied by sync needing Mail.Read. The 2B ingestion
must therefore sync with the Prefer header from the first live connection
(cursor/id storage already accommodates it; no code change needed now —
recorded as a dispatch-batch requirement).

### 1.5 Synchronisation correctness (§3.3) — guarantees stated, corrections made
Reviewed against the founder's hazard list. Actual guarantees now:
- **Concurrent workers / cursor regression:** `advanceCursors` is now a
  CONDITIONAL update (expected-cursor guard) — a stale/overlapping worker
  matches zero rows and can never move a cursor backwards; its page was still
  ingested idempotently (unit-tested both ways).
- **Partial pages / crash windows:** contract codified — ingest page THEN
  advance; replay after a crash is a no-op via the (connectionId,
  providerMessageId) unique.
- **Delta invalidation (410):** clear link, re-baseline a bounded window —
  documented recovery, never a silent full-history replay.
- **Duplicate identities / delayed responses:** DB-unique + skipDuplicates.
- **Moves/deletions:** ledger rows retained (it's a reconciliation ledger, not a mirror).
- **Inbox rules moving replies:** HONEST LIMITATION — an Inbox-only delta can
  miss rule-moved replies. Mitigation now: the outreach mailbox must have NO
  move rules (operational requirement, ELLIS_MANUAL_TODO); later: conversation
  lookups at dispatch / all-folder delta. Never assumed away.
- **Unmatched opt-outs:** unmatched is a surfaced triage state (never dropped);
  opt-out detection runs on classified replies AND the §3.4 pre-dispatch gate
  fails closed on stale sync.
- **§3.4 freshness:** explicit numbers proposed for the dispatch spec — a
  dispatch batch must (1) trigger an inbox delta sync, (2) verify
  `lastInboxSyncAt` ≤ **5 minutes** old at authorisation, (3) re-verify
  eligibility per recipient inside the batch, (4) abort mid-batch if a sync
  error flag appears. A batch is capped so it completes well inside the
  freshness window. The reply-vs-send race is NOT claimed eliminated — the
  residual window is the seconds between the pre-batch sync and each send.

## 2. Batch 3A — research intake (implemented, locally verified)

### 2.1 Research lifecycle and data ownership (§4.1 — approach + why)
**Chosen: a dedicated staging pair** `ResearchImportBatch` + `ResearchContact`
(additive migration `20261213150000_research_intake`, prepared, NOT applied to
shared envs). Why not the alternatives: *import-to-archived* misuses archive
semantics (researched ≠ archived — your correction); *a new ProspectStatus*
would force `status != researched` filters through every pipeline
view/count/metric (the exact class of leak Batch 2A just closed); a separate
staging table keeps `Prospect` = the pipeline, untouched, with **zero changes
to existing queries**. Not a second CRM: research rows are never worked — on
first confirmed outreach or manual promotion they become (or attach to) a
Prospect, which remains the single authoritative relationship record; the
research row just points at it (`promotedProspectId`) and keeps provenance.
Lifecycle: `researched → promoted | excluded`; eligibility `eligible |
ineligible | unknown` with reasons, recomputable, and **unknown is never
upgraded without evidence**.

### 2.2 What was built
- `lib/command/research-intake.ts` — hand-rolled RFC-4180 CSV parsing (no new
  deps), normalisation (entity types, emails, postcodes), **branch-aware
  identity** (email, else name+branch+postcode — same-brand branches never
  collapse), screening (in-file dups → first row wins; existing-universe dups →
  excluded-for-audit; existing customers → hard-excluded incl. converted
  prospects; suppressed matches → permanently ineligible, suppression never
  cleared; PECR entity rules: verified ltd/llp eligible, sole trader/
  partnership ineligible (individual subscribers), unknown/unverified →
  unknown), preview (counts + row errors, zero writes), **idempotent commit**
  (sha256 content-hash batch key + (batchId,rowIndex) skipDuplicates → retries
  and resumed partial imports can never duplicate), 500-row chunked inserts
  (no giant transaction, no request blocking), `promoteResearchContact`
  (customer → refuse; suppressed → refuse, never reactivated; clean archived
  match → reuse + reactivate; else create a Prospect carrying full provenance +
  primary contact + audit activity), `getResearchOverview`.
- `app/api/command/research-import/route.ts` — superadmin-gated; GET template /
  POST preview / POST commit; 15MB cap; API route (not a server action) because
  research files exceed the server-action body ceiling.
- Prospects workspace → new **Research** view (`?view=research` — no new
  navigation): universe stat strip, template download, file → validation
  preview (valid/invalid/dupes/customers/archived/suppressed/eligibility
  counts + row-level errors) → explicit confirm → result + import history.
  States: first-use/empty, busy, error, already-imported notice.
- **Import format for Dot:** the downloadable CSV template (17 documented
  columns: agency/branch/legal name, entity_type, website, email, contact
  name/role, phone, address/town/postcode, source name/url, research_date,
  eligibility_evidence, verification_status) — only `agency_name` is required;
  everything else optional-but-provenance-preserved. The header row is the
  format contract (test-pinned).

### 2.3 Verification (§4.7, evidence)
- **15 unit tests** (`__tests__/command/batch3a-research-intake.test.ts`):
  parser shapes, template↔contract integrity, row errors, CRLF-stable hashing,
  entity normalisation, branch identity, every screening rule incl.
  unknown-stays-unknown and suppression permanence.
- **9/9 isolated-DB integration tests**
  (`npm run mcp:confirm-jest -- "__tests__/mcp/research-intake.int.test.ts"`):
  preview classifies all classes with zero writes; commit stores 6 of 8 rows
  (1 invalid, 1 in-file dup) with provenance verbatim; **active pipeline
  summary identical before/after**; exact-file re-import = no-op; same-content
  different-file → excluded duplicates; promotion: eligible→new prospect w/
  provenance+contact (idempotent re-promote), archived match→REUSED +
  reactivated (no duplicate), suppressed match→REFUSED (archive + opt-out
  untouched), customer match→REFUSED; manual prospect creation unaffected;
  **20,000-row import: full pipeline (parse+screen+insert) in seconds, well
  under bounds; idempotent re-run; zero prospects created at scale**.
- **Authenticated UI (isolated harness, hybrid-superadmin, desktop + 390px
  mobile)** — `e2e/isolated-cc-research.spec.ts`: template link, upload →
  preview with row errors, the "no prospects/campaigns/emails" notice, explicit
  confirm → success + history, pipeline Total unchanged, research absent from
  the All-prospects list, repeat-import safety notice, mobile no-horizontal-
  scroll. Result recorded in the completion report.
- No campaign activation / scheduling / email paths exist anywhere in the
  intake (structurally — the module imports no send or flow code).

## 3. Revised Growth sequencing (§6)
Replies must be handleable before meaningful live outreach, so **G2 and G3 are
re-ordered into three gates**:
1. **G2a — Dispatch engine + inbox-minimum (one batch):** Graph draft-first
   dispatch per the safeguard spec (doc 05 §3 + §1.4/§1.5 here) PLUS the
   minimum reply surface: reply/NDR/opt-out classification visible, opt-out
   processing live, unmatched triage list. **Gate: no live sending authorised
   until the inbox-minimum passes verification.**
2. **G2b — Compliant pilot:** your separate authorisation of first live sends
   (compliance pack done, warm-up ladder from 8/day, single mailbox).
3. **G3 — Growth inbox full experience:** threads, AI-drafted interested-party
   replies (reusing the messenger's draft-approve machinery from 3B/M3),
   follow-up scheduling, demo booking hooks; then **G4** campaign comparison
   reporting on real events.
Campaign preparation (audience building from eligible research) slots into G2a
using the already-screened `ResearchContact` rows + promotion-at-dispatch.

## Change history
- 2026-12-13 — Batch 3A implemented + Batch 2 items reconciled; Microsoft
  findings adopted into the dispatch spec; e2e/tsc results in the completion
  report. Production, staging and external systems untouched.
