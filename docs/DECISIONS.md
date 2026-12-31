# Decisions Log — Sales Progressor

A running log of decisions made once and re-applied across arcs. Append new entries at the bottom; never edit historical entries (annotate with a follow-up entry if a decision is superseded).

**Format:** `YYYY-MM-DD · arc · decision · why · source`

**Read this when:** a recurring question comes up ("how do we handle X again?"). If the decision is here, follow it. If not, decide and append.

---

## 2026-06-07 · standards · Em-dashes banned in prose. Replace with comma / colon / full stop.

**Why:** prose was reading as over-styled; em-dashes were doing decorative rather than structural work.
**Scope:** body copy in emails, modals, banners, toasts. **Excluded:** email subject lines (em-dash is the established subject-line separator pattern).
**Source:** commit `8ad3501` (Option B ban). Voice pass at commits `e009f47`, `3a56a04`, `1c517e7` was the run-up.

## 2026-06-07 · standards · Voice rules formalised in [VOICE.md](reference/VOICE.md).

**Why:** rules previously lived as inline code comments in `chainNotifications.ts` and various modals. Not discoverable by a future session.
**Source:** this docs pass. See [VOICE.md](reference/VOICE.md).

---

## 2026-06-05 · chain arc · Modal z-index escalation rule.

**Why:** AddBrokerModal opened over the relist modal was occluded. Sentry-driven fix.
**Decision:** default 50, escalated 1500 above page-level overlays, deep 2000 only when stacking modals.
**Source:** commit `5a7cfa0`. See [DESIGN_TOKENS.md](reference/DESIGN_TOKENS.md#z-index--modal-escalation-rule-locked).

## 2026-06-05 · chain arc · Chain code: position 0 = TOP of chain. UPWARD walks toward LOWER position numbers.

**Why:** `findNearestClaimedLink` used `UPWARD: gt: fromPosition` which inverted intent; cascade walked the wrong direction. Bug surfaced in F2 walkthrough.
**Decision:** position 0 is the top; UPWARD walks to lower positions. `displayChainPosition` comment now matches code.
**Source:** commit `404029c`. Reinforced in code comments.

## 2026-06-05 · chain arc · Re-seeds must wipe their previous output before rebuilding.

**Why:** orphan fixture chains piled up between runs, polluting walkthroughs.
**Decision:** every fixture seed runs `purgeFixtureChains()` (or equivalent) before insert.
**Source:** chain arc commit `404029c`. Pattern documented in [CONVENTIONS.md](CONVENTIONS.md#how-to-add-a-new-fixture--seed-script).

## 2026-06-05 · email arc · `CHAIN_EMAIL_BCC` env var on staging only, never on prod.

**Why:** test BCCs leaking into prod email would be a data-disclosure incident.
**Decision:** env var set on staging Vercel deploy only. Prod must never have it.
**Source:** chain arc commit `ed10aec`. Tracked in [`ELLIS_MANUAL_TODO.md`](active/ELLIS_MANUAL_TODO.md) as a per-deploy verification.

## 2026-06-05 · UI · Modal scroll pattern: header + footer sticky, body `flex:1 overflow-y-auto`.

**Why:** RelistFileModal had a multi-stage form whose footer scrolled off-screen. Confusing.
**Decision:** every modal taller than viewport pins header + footer and scrolls the body.
**Source:** commit `ed10aec`. See [COMPONENT_LIBRARY.md → Modals](reference/COMPONENT_LIBRARY.md#modals).

## 2026-06-05 · UI · Hub card chrome: 3px coral left border + `agent-coral-bg-tint` background for hub action cards.

**Why:** consistent visual signal that these cards require agent action.
**Decision:** any new hub-page action card uses this chrome.
**Source:** [`NewBuyersToAcknowledgeView.tsx`](../components/hub/NewBuyersToAcknowledgeView.tsx), replicated in [`ChainSetupPendingView.tsx`](../components/hub/ChainSetupPendingView.tsx).

---

## 2026-06-04 · terminology · "round" → "sale" in user-facing strings.

**Why:** "round" reads as betting/sports language to non-internal readers. "Sale" is the established UK estate-agency noun.
**Scope:** UI strings only. Internal data model (`Round` table, `RoundStatus` enum) unchanged.
**Source:** 2026-06-04 terminology sweep. Comment in [`NewBuyersToAcknowledgeView.tsx:94`](../components/hub/NewBuyersToAcknowledgeView.tsx).

## 2026-06-04 · security · No prod credentials in repo, transcript, or chat.

**Why:** post-incident discipline (`docs/active/incident-2026-06-04-credential-exposure.md`).
**Decision:** prod DATABASE_URL never pasted into chat. Staging-only access for any AI session.
**Source:** incident response.

---

## 2026-05-28 · client-chase B7 · Locked-copy convention.

**Why:** voice-passed strings were being subtly re-worded on subsequent edits, undoing the sweep.
**Decision:** strings tagged `// LOCKED` or `// voice-passed verbatim` must not be paraphrased. New meaning requires a new voice pass.
**Source:** enforced via code comments. Documented in [VOICE.md](reference/VOICE.md#locked-copy-convention).

---

## 2026-05-15 · server actions · Structured-return-not-throw for user-actionable failures.

**Why:** Next.js wraps Server Action throws in a generic digest in prod, stripping structured payloads. Error messages disappeared.
**Decision:** for user-actionable failures, return a discriminated result (`{ ok: false, code, message }`); only throw for unexpected.
**Source:** milestone prereq fix commit `5d0941d`.

---

## (Recurring, pre-2026-05) · process · Dry-run → review → apply → re-dry-run zero for retro / data-fix scripts.

**Why:** prevents accidental writes to prod data. Re-dry-run zero confirms the fix landed.
**Decision:** every retro script supports both modes; dry-run is the default.
**Source:** Section 2 backfill, retro-pass-3-stranded-relists, Hiranya stamping all followed this pattern.

## (Recurring, pre-2026-05) · process · Staging migration first, then master commit.

**Why:** CLAUDE.md Law 3. Production never gets a migration that hasn't run on staging.
**Decision:** `npx prisma migrate deploy` on staging → verify → merge to master → migration runs on prod via deploy pipeline.
**Source:** CLAUDE.md and every migration commit since launch.

## (Recurring, pre-2026-05) · process · Backfill + write-path in lockstep.

**Why:** write-path changing without backfill leaves half-populated rows; backfill landing without write-path locks future rows in the old shape.
**Decision:** ship together in one PR.
**Source:** commit `0636564 feat(buyer-round): OutboundMessage rule refined — write path + backfill in lockstep`.

## (Recurring) · debugging · Sentry-first / show raw evidence.

**Why:** "I think it's X" wastes time when X is checkable in 30 seconds.
**Decision:** for architectural/security/schema questions, quote the file or paste the Sentry trace. Save interpretation for after evidence is on screen.
**Source:** CLAUDE.md Law 10. Enforced verbally every Sentry handover.

## 2026-09-16 · responsive · Shell tiers + container-query rule locked; account shell stays on its own breakpoint.

**Why:** the responsive programme (audit `docs/audits/RESPONSIVE_AUDIT_2026-09-16.md`, Phases 1–4) established that viewport breakpoints lie about available width wherever a sidebar/rail is present.
**Decision:** (1) Shell tiers: <768 overlay nav, 768–1023 icon rail (agent) / drawer (Command Centre), 1024–1279 full nav no secondary columns, ≥1280 full composition. (2) Components nested in columns use container queries with content-derived thresholds — see DESIGN_TOKENS.md "Responsive breakpoints". (3) AccountShell keeps its own 260px/≤860 drawer breakpoint — it works, and aligning it to the main shell risks regressions for zero user-visible gain. (4) Legacy 639/640, 767/768, 1023/1024 off-by-one pairs are grandfathered; normalise only when editing the rule anyway.
**Source:** responsive programme commits `495d7343`, `64d41698`, `0857051b` + Phase 4.

## 2026-09-17 · visual · Hover wash retired app-wide — "lift bubble" is the hover treatment.

**Why:** the universal hover was a watered-down accent tint (10% coral, re-tinted per theme) that Ellis had always disliked; it read as a stain rather than an interaction.
**Decision:** hovers brighten to near-white and rise on a soft shadow ("lift bubble", option C from the /test/hover-options comparison). `--agent-hover-tint` = white 0.72 (strong 0.92) in every light theme, faint white in dark; new `--agent-hover-lift` shadow on `:root`. Rows + menu items get background AND lift; small buttons/chips get background only. `-warning` stays semantic amber. Hardcoded coral hovers get swept to the token when touched.
**Source:** Ellis pick 2026-09-17; values in DESIGN_TOKENS.md § Hover / interactive tints.

## 2026-09-17 · visual · Hover is two-tier (lift / shade); tinted resting rows de-washed.

**Why:** follow-up to the lift-bubble decision the same day — the white bubble exposed that (a) small controls look wrong lifting, (b) several hub rows set washed-coral resting backgrounds inline, which both read as the hated wash and beat the hover rule entirely.
**Decision:** rows + menus lift (`.agent-hover-row`); small controls (icon buttons, chevron dropdown triggers, chips, pills, ghost buttons, chart cursors) take a neutral shade (`.agent-hover-ctl`, `--agent-hover-shade`). Tone-tinted resting row backgrounds removed (AttentionCard, HubListCard, AttentionListView, BookingsToConfirmCard) — the left accent bar, icon chip and pill carry urgency. Ghost buttons hover shade, keeping coral border/text. Data-viz coral (forecast bars, donut) stays — it's data, not a wash.
**Source:** Ellis, 2026-09-17 ("lift hover on most rows and a little shaded where appropriate").

## 2026-09-18 · hub · Gone quiet clears when either side breaks the silence; agent-initiated only.

**Why:** the card is a "give them a human touch" to-do, but rows only cleared when the client re-engaged — us contacting them changed nothing, so a handled file kept nagging.
**Decision:** a row hides for 14 days (the manual-dismiss window) when, within the last 14 days, (a) the team contacted a client on the file — compose, drawer chase, logged call/text, outbound WhatsApp, portal chat — or (b) a client sent anything inbound, including WhatsApps the portal-visit detector can't see. Automated sends (`isAutomated: true`: engine chases, milestone emails, weekly updates) and passive in_app chase echoes do NOT count. Solicitor-only touches don't count — the touch must involve a vendor/purchaser contact. If the client still hasn't re-engaged after the window, the row resurfaces. Implemented as a query-time filter in `getGoneQuietFiles` (the nightly detector's flag semantics are untouched).
**Source:** Ellis, 2026-09-18 ("agree with A"; "includes inbound whatsapps from them and also outbound from us").

## 2026-10-20 · reminders · Chase timings count WORKING days (weekends + E&W bank holidays excluded).

**Why:** grace/repeat counted calendar days, so chases landed due on Saturdays (critique #281) and a timing of "3 days" silently included weekends. Step 2 rolled weekend landings to Monday; step 3 makes the unit honest.
**Decision:** `ReminderRule.graceDays` / `repeatEveryDays` (and the agency/business override + per-file snapshot copies) count working days, computed via the canonical calendar in `lib/emails/working-hours.ts` (also now used by the chase-timeline predictions, which previously ignored bank holidays). Stored values were converted ONCE via `lib/reminders/working-day-conversion.ts` (0–3 unchanged; 4+ scaled by 5/7: 5→4, 7→5, 10→7, 12→9, 14→10, 21→15, 28→20) so real-world pacing stayed the same. The 14-day silence backstops stay CALENDAR days (silence is real elapsed time). Snooze quick gaps count working days (Thursday "In 2 days" wakes Monday). Every surface that shows these numbers says "working days". Reminder + client-chase crons run Mon–Fri.
**Source:** Ellis, 2026-10-20 (approved the conversion table and all four sub-decisions; "no guessing… slowly and methodically").

---

*Append new entries at the bottom. Don't edit historical entries — supersede them with a follow-up.*

## 2026-12-27 · Professional welcome integration for local review

Ellis approved the welcome, independent workspace administration, the first exchange offer, the first-sale Hub return and film replay in Help. A user can pause setup without authorising messages. The actual sale still goes through New sale and a final check. Keep the visual rollback independent of billing and never reprice an existing transaction. See [product scope](PRODUCT_TRUTH.md) and [review steps](design-system/WELCOME_JOURNEY.md). Release remains subject to owner review.

2026-12-28 · Welcome · Allow a personal example from TSP during initial setup. Bind it to the original sign-up address or a verified current account address. Keep normal sender checks and delivery limits. Users can review the actual message before committing to automation. See [Welcome examples](../app/actions/welcome-examples.ts).

2026-12-30 · Connected assistants · Ellis approved separate optional access for Personal settings, Business administration and Support. Require new consent for additional access, signed-in approval per sensitive change and current account permissions. Keep credentials and payment details in TSP. A timestamp used to stop retries must never count a withheld email as sent. See [professional workflows](active/connected-intelligence/62-professional-workflows.md) and [consent](../lib/mcp/oauth/permissions.ts).

2026-12-30 · Personal notifications · Ellis approved keeping phone choices unchanged when saving email settings. Preserve each channel independently, including simultaneous switch changes. Use the same [save operation](../lib/agent/notification-prefs.ts) in TSP and after a signed-in assistant approval. Keep existing choices in place.

2026-12-30 · Professional directory · Ellis approved checking new solicitor and broker choices in TSP and connected assistants to prevent a future chase going to the wrong person. Hide marked demo options on real files, show both names in approval and recheck the firm relationship when saving. Leave existing records alone. See [local evidence](active/connected-intelligence/62-professional-workflows.md#sale-outcome-checks).

2026-12-31 · Client invoice records · Ellis approved keeping void invoices out of payment changes in TSP, Claude and ChatGPT. Only an owner may record or correct payment. Verify the same invoice and amount on fresh approval. No money moves. Remove the billing promise from the completion reminder because exchange may already have been billed. Leave recipients, timing and invoicing unchanged. See [ledger review](active/connected-intelligence/62-professional-workflows.md#client-invoice-ledger).

2026-12-31 · Personal to-dos · Apply the agreed optional personal permission and fresh approval rule to a person’s own unlinked tasks. Ask again for consent before sharing this new category. Keep other authors, assigned work, file reviews, requests and possible promises out of the personal list. Follow the [existing task rules](../app/actions/manual-tasks.ts) and [recorded scope](active/connected-intelligence/62-professional-workflows.md#personal-to-dos).
