# 13 — Batch 7: feature verification, Support M4, consolidated candidate (2026-12-13)

Authorisation: "Batch 6 Review and Batch 7 Authorisation" (founder, 2026-12-13).
Batch 6 accepted (direction, release strategy, recorded evidence); staging
candidate `906a53de` preserved untouched for the founder spot-check; production
NOT authorised. Boundary honoured: no commits/pushes, no deployments, no
staging changes, no shared-env migrations, no live Graph, no sends, no real
notifications, no policy changes.

---

## §2.1 — Support M3: true background preparation (correction)

The founder's requirement — a draft must be waiting WITHOUT any admin page
visit — exposed that Batch 6B's preparation ran only on admin fetch/poll.
Corrected: new cron `/api/cron/support-drafts` (every 2 minutes; CRON_SECRET
bearer check first; AI master switch respected; `runJob("support-drafts")`)
drives `sweepSupportDraftsDue()` — bounded (50, oldest-first), only
open/waiting_tsp conversations whose latest message is customer-authored; all
debounce/freshness/claim/cap rules stay inside the service; honest
`{scanned, prepared, skippedFresh, failed}` counts. Registered in vercel.json
+ CRON_INFO ("Support reply drafts"); the registry derives entries from
vercel.json by design, so no registry code change. For browser verification a
deterministic test generator is swapped in ONLY when
`SUPPORT_DRAFT_TEST_GENERATOR === "true"` (embeds an 8-char hash of the latest
customer message so draft↔message correspondence is assertable), with a hard
guard ignoring the flag entirely on Vercel production; the isolated harness
sets it plus a 2-second debounce. Unit suite now 36/36.

## §2.2 — Growth inbox: actual email content + honest reply lifecycle (corrections)

**Content.** Chosen mechanism (simplest + safest, reusing existing Graph
infrastructure): on-demand retrieval with per-message caching — NOT mailbox
mirroring. `GraphMailClient.getMessageContent` (live:
`GET /users/{mailbox}/messages/{id}?$select=body,uniqueBody`, immutable ids,
refusal guard; prefers uniqueBody = the new content without quoted history).
`getLedgerMessageContent` fetches once, sanitises SERVER-SIDE before caching
(`bodyText`/`bodyHtmlSanitised`/`bodyFetchedAt` added to the still-unapplied
`20261213200000_growth_inbox_replies` migration), and returns honest
`{available:false}` states when no client/content exists. Sanitisation reuses
the house `xss` allowlist pattern (lib/email/sanitize-signature.ts) with a
stricter policy: scripts/styles/iframes/forms/handlers stripped; REMOTE IMAGES
replaced by an "External image blocked" placeholder (no remote loads, ever);
links hardened (`target=_blank rel="noopener noreferrer nofollow"`) and show
their real host; quoted history collapsed behind a toggle. Rendering uses the
EmailDetailDrawer sandboxed-iframe pattern as defence in depth. The AI
suggestion now uses the ACTUAL text inside explicit `<<<EMAIL_CONTENT>>>`
untrusted-data delimiters — instructions within it are never followed, nothing
outside the given context may be disclosed, no action beyond drafting this one
reply — and the result is labelled with its basis (`full_content` vs
`subjects_only`, never pretending to have read an unavailable message).

**Reply lifecycle.** `respondedAt`-at-claim-time is gone. The atomic claim is
`respondedByEmailId` (set-if-null); `respondedAt` now means PROVIDER
ACCEPTANCE only — stamped on sendDraft success, or by
reconciliation/controlled-resolution when an uncertain reply is later
confirmed sent (narrow hooks added; confirmed-never-sent releases the claim so
the message becomes answerable again). Seven derived states
(`deriveReplyState`, unit-tested): awaiting_response · failed (retry
available; attempt findable via a ledger marker) · response_submitting ·
provider_accepted ("sent, awaiting mailbox confirmation") · mailbox_confirmed ·
uncertain (do-not-retry; existing resolution controls) · responded_unverified
(claim held, record missing — verify in mailbox). Inbox lists split into
outstanding (awaiting + failed) / settling (submitting, uncertain, unverified)
/ responded-with-caveat-labels. The uncertain-send safeguards and
reconciliation architecture are unchanged; ambiguous replies are never blindly
retried. Unit suite rewritten: 44/44 (+ the 4B/5 dispatch suites updated for
the new client method, green).

## §3 — Support M4 (implemented, LOCAL ONLY)

Migration `20261213230000_support_messenger_m4` (additive:
`SupportConversation.kind` + `SupportAttachment`) — applied nowhere.
Attachments reuse the transaction-documents direct-upload pipeline (same
private bucket; 25MB/file, 3 files/message, pdf/jpeg/png/doc/docx; client
validation mirrored server-side) under org-scoped `support/<org>/` prefixes
with a pre-write prefix/traversal refusal; serving goes through a
membership-re-checking route minting fresh 120-second signed URLs per request —
no public URLs, identical 404 for missing vs foreign (cross-tenant protection
unit-tested at send + serve). `scanStatus` deliberately omitted: no scanning
pipeline exists anywhere in the codebase (the old `MessageAttachment.scanStatus`
is schema-only) — recorded rather than half-built. Kind
(question/bug/suggestion) chosen by the customer (bug prompts
what-happened/expected), reclassifiable by the admin, filterable via chips
inside the one inbox — NO new navigation. Suggestions also create a Feedback
row matching the existing submission shape (linked both ways via
linkedFeedbackIds; the FeedbackWidget and its route are untouched). Incident
linking writes ONLY the linkedExceptionIds array plus a TSP-only system note
(exception codes never reach customers); resolving a conversation touches ONLY
Support tables (tested) — operational exceptions, Sentry issues and feedback
keep separate ownership. Office hours: Mon–Fri 09:00–17:30 Europe/London,
bank-holiday/closure aware via the existing calendar, one honest line, no SLA
promises. Previous conversations visible in both UIs. M2 push dedupe + M3
draft invalidation ride unchanged on attachment messages. 37 new unit tests;
support suites 133/133 green.

## §4 — Consolidated release candidate (Batch 7C)

- Worktree `c:\Users\ellis\Downloads\Sales Prog App\bos-7c`, branch
  `release/business-os-7c`, base `origin/staging@b4135a13` (which contains the
  preserved 906a53de release + 3 subsequent MCP/docs commits — fast-forward
  lineage confirmed). **No commits made (not authorised this batch)** — the
  worktree holds the exact candidate files; the commit plan is §4.3 below.
- Contents beyond staging: M3 (incl. the background cron), Growth replies
  (incl. content + lifecycle corrections), Daily Operations, Support M4, the
  four e2e specs + harness wiring, and the reconstructed mixed files (schema =
  staging schema + 5 BOS hunks, +79/-0 — MCP billing block intact, zero
  enquiry claim markers; harness script = staging version + the M3 e2e block
  only, the Enquiries arc's uncommitted audit blocks excluded; founder TODO
  minus the Enquiries section).
- M4 readiness separation (founder instruction): M4 passed its unit + static
  verification and its e2e spec runs in the same harness pass — it is INCLUDED
  in this candidate. If the founder prefers to release without it, the
  separation line is exact: drop migration 20261213230000 + the §3 file set
  (listed in the commit plan) — nothing else depends on it.

### §4.1 Migrations in the candidate (new beyond staging DB state)

In order: `20261213190000_support_messenger_m3` →
`20261213200000_growth_inbox_replies` → `20261213230000_support_messenger_m4`.
All additive (1 table + 1 unique FK index; 5 nullable columns; 1 table + 1
defaulted column). Staging application (when separately authorised): same
controlled verbatim per-file transactional SQL + bookkeeping as Batch 6A
(staging's migrate-deploy path remains unusable — history stale by design
there). A staging rollback artefact will mirror
`artifacts/staging-rollback-batch6a.sql`.

### §4.2 Production migration-history assessment (read-only, performed)

Production (`gmkfustgwipgihpmpjpr`, guarded pooler, SELECT-only):
`_prisma_migrations` is LIVE and CURRENT — 404 applied rows, newest
`20261212154910_bank_holidays` (2026-12-12); 7 historical unfinished rows ALL
properly marked rolled_back (they do not block deploys); zero BOS objects,
zero enquiry claim markers, zero MCP billing objects. **Conclusion: unlike
staging, production can and should use `prisma migrate deploy`.** The deploy
set at production release = exactly the migration directories present in the
production code tree at that commit — which is why the cherry-pick manifest
below controls them explicitly.

### §4.3 Production cherry-pick + release manifest (PROPOSED — separate approval)

Repository conventions honoured: master is promoted by cherry-picking non-MCP
work (never a blind staging→master push); the MCP arc's commits and its
`20261213170000_billing_adjustment_request` migration are EXCLUDED (their own
production path owns them); the Enquiries arc's work is excluded (ships with
its own cutover).

1. Freeze point: the 7 Batch-6A commits already on staging
   (`e6f4e190…906a53de`) + the Batch-7C commits (to be created on
   `release/business-os-7c` at staging-release time, same grouping:
   schema+migrations · M3+cron · growth-replies · daily-ops · M4 · docs).
2. Production branch: `release/business-os-prod` from `origin/master`;
   cherry-pick the BOS commits IN ORDER (6A's seven, then 7C's). Expected
   conflicts: none on new files; `prisma/schema.prisma` may need the same
   filtered-hunk technique against master's schema (master lacks both the MCP
   block and FG changes — the BOS hunks are self-contained, so a clean apply
   is likely; verify with `git apply --check` first).
3. Verify the production candidate exactly as 6A/7C were verified (tsc,
   production build, full jest baseline-identity, browser suite in the
   worktree).
4. DB: `npx prisma migrate deploy` against production (guarded URL,
   connection_limit=1) — applies exactly the seven BOS migration directories
   (130000, 150000, 170000_support_m1, 180000, 190000, 200000, 230000) because
   they are the only pending ones in that tree. Inspect
   `prisma migrate status` output first; abort on anything unexpected.
5. Push the branch to master per the repo's promotion flow
   (`git push origin release/business-os-prod:master` — the webhook-flake
   fallback re-push procedure applies); verify the production deployment SHA
   via `/api/healthz`; run the unauthenticated battery (gates, manifest, SW,
   privacy unchanged, dispatch blocked); founder signed-in spot-check.
6. Rollback: revert commits (code); migrations are additive — inverse-DDL
   artefact to be generated for the seven, as for staging.
7. Only after production verification: Better Stack `?depth=db` monitor.

### §4.4 Verification of the 7C candidate — §V below.

## §V — Verification evidence (Batch 7, 2026-12-13)

**Candidate (worktree `bos-7c`, base `origin/staging@b4135a13`, 56-entry
all-BOS delta, NO commits — per the authorisation):**
- TypeScript: plain `tsc --noEmit` **exit 0** in the worktree; the main tree's
  bypass-config tsc also exit 0 after all agent work.
- Production build: `next build` **exit 0** (same placeholder-admin-keys note
  as 6A; Vercel environments hold real values).
- Jest (full, worktree): 219 suites / **2,554 tests — 2,530 passed, 24 failed
  in EXACTLY the 11 documented baseline suites** (identity-preserved; +149 new
  passing tests vs the 6A candidate).
- Feature unit suites inside that run: M3 36/36 · growth-replies 44/44 ·
  daily-ops 21/21 · M4 37/37 (+ the updated 4B/5 dispatch suites green).
- **Authenticated browser (the exact candidate): 50/50** across ten spec
  files — Support M1 4 · Support drafts (M3) 6 · Support M4 6 · Daily Ops 3 ·
  Growth replies 3 · Growth inbox 2 · Monitoring 3 · Research 3 · agent smoke
  12 · admin smoke 8. Four initial failures were ALL test-side defects, fixed
  and re-run green with zero app-code changes: (1) the unauthenticated-cron
  probe expected the route's 401 but the EDGE middleware 307s bearer-less
  /api/cron/* to login first — the spec now asserts the redirect without
  following it (the protection is two-layered and real); (2+3) two strict-mode
  selector collisions (sidebar Support link; duplicate accessible name on the
  kind picker); (4) an over-specified stale-reason assertion (a draft already
  stale from a TSP reply stays stale with its first reason — set-once by
  design; the spec now accepts either reason and keeps asserting the rebuild
  pins to the newest message).
- §2.1 browser-proven highlights: the draft was prepared by the CRON with no
  admin page visit (and the honest counts identity held); the raw draft text
  provably never reached the customer (edited text only); exactly one draft
  per burst; regeneration; mobile. §2.2: hostile HTML rendered as real text
  with no script execution, blocked remote images, hardened host-labelled
  links, collapsible quoted history; failed = retry-available vs uncertain =
  do-not-retry rendered distinctly with the resolution controls. §2.3: the
  band composed seeded authoritative records exactly, +1 call reflected on
  reload with no second record, honest weekend/campaigns-off/not-configured
  states, correct links, mobile clean.
- M4 browser-proven: kind picker + bug flow + honest attachment-failure path
  (real bucket absent in the harness by design), admin chips/filter/reply,
  suggestion→feedback linkage visible in the one stream, mobile. The
  real-bucket attachment happy path remains a one-off manual staging check.
- Production migration history: assessed read-only (§4.2) — deploy-viable.

**Status discipline:** M3 / Growth replies / Daily Ops / M4 are now
**Implemented + locally browser-verified**; nothing is staging-deployed or
externally verified from this batch; staging still serves `906a53de`
untouched; production untouched.
