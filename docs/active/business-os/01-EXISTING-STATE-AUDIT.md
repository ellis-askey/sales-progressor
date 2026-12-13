# TSP Business Operating System — Existing-state audit and gap analysis

> **Document B of the project record.** Evidence-based audit of the current
> Command Centre and supporting infrastructure against every requirement in
> [`00-MASTER-SPEC.md`](00-MASTER-SPEC.md). Produced 2026-12-13 (discovery audit,
> report-only). Register of statuses lives in
> [`02-TRACEABILITY-REGISTER.md`](02-TRACEABILITY-REGISTER.md).
>
> **ACCEPTED as baseline 2026-12-13, with amendments** (doc 00 decision history).
> Preserved as written; where Phase 0 evidence supersedes it, the superseding
> finding lives in [`03-PHASE0-DISCOVERY.md`](03-PHASE0-DISCOVERY.md) — notably:
> cold outreach is **Outlook-first, not SendGrid** (supersedes §9's option
> framing and the G05/G08 SendGrid readings), and the chain-sourced records to
> retain are **98 ChainLink stubs, not Prospect rows** (amends §2's G01 premise).
>
> **Method.** Eight parallel read-only code audits over the actual codebase
> (routes, components, services, Prisma schema, crons, webhooks, env-var names,
> docs), cross-checked against `docs/active/admin-workspace/00-AUDIT-AND-ARCHITECTURE.md`
> (the prior 65-page CC audit) and the shipped 8-section consolidation. No code,
> data, navigation or configuration was changed. No secrets inspected or recorded.
>
> **Status vocabulary** (used throughout): **OPERATIONAL** = demonstrably wired
> end-to-end in code (not runtime-proven unless stated); **UNVERIFIED** = exists
> but live behaviour cannot be confirmed statically (gates, env, external state);
> **PARTIAL** = some of the requirement exists; **MISSING** = no implementation.
> Nothing below is marked implemented/accepted for this project — see register.

---

## 1. Command Centre — current information architecture

**Auth model.** Outer gate `app/command/layout.tsx:16-19` (`getServerSession` + `hasSuperAdminPowers`, else redirect); protected layout `app/command/(protected)/layout.tsx:33-62` re-asserts, computes hybrid-superadmin (Ellis — skips TOTP/step-up), records `command.page_view` audit. `commandDb` (`lib/command/prisma.ts:11-15`) is a plain full-access PrismaClient — isolation is app-layer only. `businessDb` (`lib/command/business-db.ts`) = `commandDb` in deployed envs; `BUSINESS_DATABASE_URL` override is local-dev only.

**Live nav** (`components/command/workspace-nav.ts:49-180`) — 9 sections:

| Section | Items (routes) | State |
|---|---|---|
| Today | `/command/overview` (Today) · `/command/insights` (Briefing) | OPERATIONAL |
| Customers | `/command/agencies` · `/command/businesses` · `/command/trials/boardwalk` | OPERATIONAL |
| TSP | `/command/tsp-outsourced` (book being wound down) | OPERATIONAL (read) |
| Money | `/command/money` (Revenue·Quotes·Firms) · `/command/costs` · `/command/forecasting` | OPERATIONAL |
| Strategy | `/command/roadmap` · `/command/objectives` | OPERATIONAL |
| Operations | `/command/operations` (Files·Attention·Messaging·Email·Requests) | OPERATIONAL |
| Growth | `/command/growth` (Trends·Acquisition·Activation·Engagement·Retention·Experiments) · `/command/prospects` · `/command/ai-outreach` | OPERATIONAL |
| Content | `/command/content` (6 tabs) | OPERATIONAL |
| Platform | `/command/platform` (Emails·Updates·Chasing·Engine) | OPERATIONAL |
| System | `/command/system` (Monitoring·Updates·Critique·Settings) · `/command/pages` · `/command/proposal` · `/command/admin/demo` | OPERATIONAL |

Key detail pages: Agency File `/command/agency/[agencyId]` (6 tabs — the customer-convergence point); `/command/businesses/[id]` (5 read-only tabs); `/command/trials/[slug]` (8 tabs); revenue/provider detail routes; `/command/settings/connections` (Outlook). Legacy routes are served by six 302 redirect sets in `next.config.ts:86-113` (`lib/{content,growth,money,operations,platform,system}-redirects.ts`).

**Anomalies found:**
- `/command/mcp` — a real, operational MCP control panel (kill-switch, enablement, OAuth grants, approvals, audit, failed effects) that is **absent from nav and global search**; reachable only by URL. (`app/command/(protected)/mcp/page.tsx:13-35`)
- `/command/friction`, `/command/automations` — STUBS (placeholder copy, deliberately hidden from nav per admin-workspace decision).
- 26 API handlers under `app/api/command/` (not individually audited this pass).
- Nav comment still says "eight-section" at `workspace-nav.ts:34`; there are 9 sections (TSP + Strategy splits post-date the comment). Cosmetic.

**Conclusion:** the Command Centre is already consolidated and almost entirely functional — the spec's "more capable without larger" principle is achievable by upgrading existing workspaces. Only one genuinely new workspace is justified by workflow (Support — §11).

---

## 2. Area 1 — Growth and acquisition

### What exists (largely OPERATIONAL — this area is far more built than the spec assumes)

**Prospect CRM.** `Prospect` model `prisma/schema.prisma:6333-6397` with children `ProspectGroup/ImportBatch/ImportItem/Contact/Activity/Email/Flow/FlowStep`. Management UI `/command/prospects` (All/Pipeline/Follow-ups/Insights/Import views, search, status/source/data-gap filters, drawer). Actions in `app/actions/prospects.ts`: create/update, status + bulk, bulk archive (soft, `archivedAt`), notes, contacts CRUD, **call logging** (`logProspectCallAction:243-269` → `ProspectActivity type="call_logged"` with `metadata.callOutcome`, stamps `lastContactedAt`), schedule/complete follow-up, mark lost + revisit, AI draft + send, convert/unlink, AI research import.

**Provenance (G01-critical).** Chain-sourced prospects are unambiguously distinguishable: only `addChainStubAsProspectAction` (`app/actions/prospects.ts:482-494`) sets `source:"chain"` + `sourceChainLinkId`, de-duped on `sourceChainLinkId`. AI-imported rows are hard-coded `source:"cold"`, `sourceChainLinkId:null` (`lib/prospects/import-core.ts:172-176`). Manual adds carry operator-chosen source. Enum `ProspectSource`: cold, google, linkedin, referral, chain, solicitor, existing_contact, inbound, other.

**Deletion dependencies (G01/Q03) — the critical findings:**
1. **Suppression lives on the prospect row** (`optedOutAt`, `bouncedAt` at `schema.prisma:6374-6375`). Hard-deleting a suppressed prospect destroys the opt-out record; a later re-import could lawfully-problematically re-contact an opted-out agency. Any cleanup must extract/preserve suppression state first, or archive instead of delete.
2. Hard delete cascades to `ProspectEmail/Activity/Flow/FlowStep/OutreachAssignment/Contacts` — all send history, reply history and experiment attribution are lost.
3. `Agency.prospect` relation is `SetNull` on `convertedAgencyId` — converted customers keep a `signupSource` string but lose the durable acquisition link (breaks G14 retroactively).
4. **No hard-delete exists in the product today** — the shipped mechanism is soft `archivedAt` (bulk action, `prospects.ts:168-173`). The simplest safe "fresh pipeline" is bulk-archive of non-chain, non-converted, non-suppressed rows — zero data loss, filterable views, reversible. Recommend archive-first; hard deletion (if still wanted) as a separately-approved follow-up with suppression extraction + dry-run counts on **production** (read-only counts need founder go-ahead; local env points at staging).

**Outreach engine (G05–G08).** `/command/ai-outreach` + `lib/outreach/` is a complete campaign system: `OutreachExperiment` (control vs AI-challenger variants, strategist = Claude Opus, adversarial reviewer = GPT, human approval + content-hash integrity, `OutreachLaunch` audit), fixed 3-step sequences (`ProspectFlow`/`FlowStep`, `lib/prospects/flow.ts`), **send transport = SendGrid** (`lib/prospects/send.ts:80`), dedicated outreach identity via `AI_OUTREACH_FROM_EMAIL`/`AI_OUTREACH_FROM_NAME` (hard-blocks if unset, `lib/outreach/send-limits.ts:35-42`), reply domain `reply.salesprogressorapp.co.uk`.
- **Warm-up exists and is enforced in the send path**: `OUTREACH_WARMUP_TIERS` (8/15/22/steady-30 per day by sending age, `send-limits.ts:21-33`), applied in `processExperimentSends` (`lib/outreach/launch.ts:522-527`), age anchored to first accepted send; business-hours gate 08:00–19:00 London; cron `outreach-send` every 20 min on weekdays, 5 per run. **Whether warm-up has ever run live is UNVERIFIED** — `ELLIS_MANUAL_TODO.md:932` still lists warm-up as an open manual step. G08's "determine whether existing warm-up actually works" = code yes, live no evidence.
- **Replies (G09 partial):** SendGrid Inbound Parse webhook `app/api/webhooks/sendgrid-inbound/route.ts` matches `reply+<token>@` to `ProspectEmail.replyToken`, stamps `repliedAt`, detects opt-out phrasing → `optedOutAt` + halts flows, else status→replied. **There is no inbox UI** — replies change state but conversation threads are not readable/answerable anywhere, and there is no AI-drafted-reply surface. This is the main G09 gap.
- **Performance (G07):** `ProspectEmail` tracks delivered/opened/clicked/bounced/replied + `sgMessageId` + send-state lifecycle with `sendDedupeKey @unique`; funnels in `lib/outreach/metrics.ts`, `sends.ts`, `stats.ts`; the AI-outreach overview demotes opens to "diagnostics, not success metrics" — matches the spec's stance.
- **Pause-on-human-touch (G11):** reply/opt-out already halts flows (`haltActiveFlows`). Manual-call → pause-automation linkage does NOT exist (calls log activity but don't touch flows) — gap.

**Attribution (G14).** `convertProspectFromSignup` (`lib/prospects/signup-convert.ts`) exact-email-matches registrants to prospects, stamps conversion, sets `Agency.signupSource="prospect:outreach"`. Agency carries signupSource/Medium/Campaign/Referrer/LandingPage. `/command/growth` Acquisition tab + `lib/command/growth-analytics.ts` give a DB-authoritative signup→activated→exchange→revenue funnel. Known historical weakness: attribution columns under-populated at signup (forensic audit), remediation logged as done in `GROWTH_ANALYTICS_IMPLEMENTATION.md`.

**Demo booking (G12).** Calendly embed on the **marketing site repo** (`components/demo/CalendlyBooking.tsx` there; evidence via `docs/GROWTH_ANALYTICS_FORENSIC_AUDIT.md:46-47`). No booking/calendar code in this repo; no TSP record of bookings/cancellations (no reconciliation). `docs/active/agent-demo/SPEC.md` is an unrelated product-demo sandbox spec (no code). Compliance flag from the forensic audit: Calendly loads pre-consent and is undisclosed in the cookie policy.

**Dot.** Zero references in code, docs, or session memory. Every `Dot` hit is a UI dot. Dot is entirely external — see §9.

### Gaps (Area 1)
- Prospect **inbox** (G09): reply threads + AI-drafted responses + approve/send — MISSING (state transitions exist; UI/threading/AI-draft do not).
- 20-calls/day accountability (G10): logging exists; daily target/count surface MISSING (data exists in `ProspectActivity` to verify automatically — good O03 fit).
- Dot integration (G02, G05, G06, G11): MISSING by definition; TSP-side enforcement rails exist (see §9).
- Demo booking reconciliation into TSP (G12): MISSING (Calendly external, unsynced).
- Eligibility/suppression pre-checks exist per-send (dedupe keys, suppressed exclusion counts on launch); a **central suppression list across User/Contact/Prospect** does not (see §8).

---

## 3. Area 2 — Customer service

### What exists
- **Native chat schema + staff UI (S01 foundation):** `Conversation/Message/MessageAttachment/MessageReceipt` (`schema.prisma:1809-1912`) with attachments + virus-scan status enum, receipts, soft-delete, `clientMsgId` idempotency. **Designed for staff↔transaction-clients** (sides buyer|seller, participants staff|client, conversation keyed to `transactionId`) — NOT agency↔TSP. Dark-gated fail-closed (`lib/agency-features/messages.ts:40-78`): staff pilot = Ellis only; client allowlist env empty. UNVERIFIED live.
- **WhatsApp:** V1 Baileys capture bridge (passive, files chats onto property files; superseded) + V2 Meta Cloud API (`lib/integrations/whatsapp-cloud/` — real send path, 24h window enforcement, ledger, webhook HMAC, watchdog cron). Direction: staff↔clients, not agency↔TSP support.
- **Feedback (S05):** `FeedbackSubmission` (`schema.prisma:4666-4692`, categories bug/suggestion/question, screenshot upload, `status @default("new")`, agencyId/userId FKs) via widget mounted in the agent shell; emails `inbox@thesalesprogressor.co.uk`. **No admin triage surface exists** — the only reads are usage-metric counts; `status` is never flipped anywhere. Records preserved; workflow MISSING.
- **Notifications:** agent bell (polls `/api/agent/notifications`), SP bell, portal bell; `Notification` model + `lib/services/notifications.ts`.
- **Push + PWA (S02 foundation):** web-push with VAPID (`lib/services/push.ts` — `pushToUser`/`pushToContact`, stale-sub pruning, returns `{delivered:0}` if VAPID env unset); `AgentPushSubscription`/`PortalPushSubscription`; service worker `public/sw.js` (push + notificationclick + app badge); `public/manifest.json` (start_url `/agent/hub`, standalone); iOS/Android install prompts (`components/agent/AgentInstallPrompt.tsx`). **The Command Centre has no manifest/install prompt and no push subscription path** — the admin-messenger-on-iPhone requirement starts from the agent-app patterns, not from zero.
- **Real-time:** none. No SSE/WebSocket/Supabase-realtime anywhere; the house pattern is `setInterval` polling (bells, AutoRefresh, CloudConversation). Messaging code comments anticipate "later real-time subscription auth" — not built.
- **AI (S03):** `lib/anthropic.ts` (master-switch-gated) with ~15 call sites (chase voice, narratives, briefs, problem detection, outreach, content…). **None drafts replies in any chat thread** — the review/edit/send drafting loop exists as a pattern in outreach (AI draft → human approve) but not for support.
- **Context for support (S06):** the Agency File already aggregates team/last-login, sales health, billing, deliverability, settings — strong base; no support history on it (§5).
- **Help content (S08):** `docs/help/` content exists in-repo; **no route renders it to customers**; no in-app help centre. Closest: onboarding checklist component, what's-new changelog.

### Gaps (Area 2)
Unified agent/progressor↔TSP support messenger (new conversation scope — the existing schema is transaction+side-keyed); conversation workflow states (unread/open/resolved); admin messenger surface + CC/installable-admin PWA + admin push subscription; AI reply drafting wired to conversations with account context; feedback triage workflow + linkage to conversations; support hours/SLA (S07 — nothing exists); customer-facing help centre (S08 — content exists, rendering doesn't).

---

## 4. Area 3 — Technical operations

Per-provider: integrated / collected / surfaced / missing.

| Provider | Integrated | Collected | Surfaced in CC | Missing |
|---|---|---|---|---|
| **Sentry** | Yes — client/server/edge configs + `instrumentation.ts`; cron failures captured (`lib/cron/run-job.ts:46-58`) | Errors, traces (10%), error replays; `sendDefaultPii:false` | **Nothing** — zero Sentry reads in-app | Read access entirely (no `SENTRY_AUTH_TOKEN`, no API calls); any in-CC error visibility (T01) |
| **Vercel** | Inbound deploy webhook only (`app/api/webhooks/vercel-deploy`, HMAC; **accepts all if secret unset** `:30`) | `Deployment` rows (succeeded/ready) | Last-10 deployments in StatusView | Vercel API (usage/costs/log access); T06 infra-spend signals |
| **Supabase** | Postgres via Prisma; Storage via service-role key | — | — | Any DB health probe beyond `SELECT 1` warm-up in `runJob`; no surfaced DB-health tile |
| **Better Uptime** | **Nothing** — no uptime/status-page integration of any kind | — | — | Entire capability; nothing external pings `/api/healthz` |
| **SendGrid** | Send + domain auth + **event webhook** (ECDSA-verified; skip-if-unset) + inbound parse | delivered/deferred/bounce/blocked/open/spam on `OutboundEmailQueue`/`OutboundMessage`/`ProspectEmail`; hard-bounce→suppression | StatusView "Client email delivery — last 24h" (`lib/services/send-failures.ts`) + daily-brief footer — **the best existing ops surface** | Aggregate deliverability/reputation trends; outreach-mailbox-specific health |
| **Microsoft Graph** | Azure AD login; per-user Outlook mailbox OAuth (`OutlookConnection` with tokens), `outlook-sync` cron q15min; send flag-gated `OUTLOOK_SEND_ENABLED` | Mailbox sync + inbound interpretation | Connection status via API route only (not CC) | Central mailbox concept; sync-failure visibility in CC |
| **WhatsApp** | Cloud API webhook (HMAC) + Baileys bridge; **dedicated watchdog cron** (bridge silent/token expiry/failed sends → email `WHATSAPP_ALERT_EMAIL` + status on CC card) | Threads, events (dedup keys), ledger | Operations→Messaging card with red status | Watchdog itself writes no `JobRun` — invisible if it stops |
| **Stripe** | Webhook (sig-verified, 503 if secret unset) + billing crons | Invoice paid/failed, sub deleted; dunning flags | Payment-failure alerts on agency file; `check-failed-payments` cron | Webhook processing-failure visibility (500 + console only); payout reconciliation (§6) |
| **MCP** | Full OAuth-gated remote server (`app/api/mcp`, audience-bound tokens, default-deny enablement, kill-switch, idempotency keys) | Grants, approvals, integration audit, failed effects | `/command/mcp` panel — **orphaned from nav** | Nav/search entry; MCP health in any feed |
| **Internal crons** | **55 jobs in `vercel.json`** (region dub1), `CRON_SECRET`-gated, mostly wrapped in `runJob()` → `JobRun` rows | jobName/started/finished/success/rows/error | StatusView: per-cron last status/run + next-run computation + failed-run banner + recent 50 | See below |

**Cron monitoring gaps (T03/T08 evidence):**
- **8 crons write no `JobRun`** (not `runJob`-wrapped): `rollup-metrics`, `platform-update-drafts`, `todo-reminders`, `whatsapp-cloud-health`, `content-batch/inbox/schedule-reminder/topics` — they render perpetually "not logged"; failure is invisible.
- 4 content crons have route files but are **absent from `vercel.json`** (orphans — never scheduled).
- **No overdue-run detection**: StatusView shows last-run timestamps but nothing flags a cron that silently stops firing (the WhatsApp watchdog is the only such check, and only for WhatsApp). This violates T08's "never show green because data failed to arrive" — a dead cron just goes quiet.
- Job↔cron matching in StatusView is fuzzy substring (`findStat`) — mismatch risk.

**Alerting:** no `notifyAdmin`/consolidated alert helper exists. Channels are piecemeal: daily founder brief (send-failures footer), WhatsApp watchdog email, Sentry (outbound only), scattered in-app notifications. The `Signal` table + `/api/cron/signals` detectors (03:00) are **business** signals (incl. a cost-drift detector for AI spend/PostHog budget — the only T06-adjacent code), not an infra exceptions feed. **T03's single exceptions feed is MISSING; its strongest seed is StatusView + Signal plumbing.**

**Claude Code diagnostic access (T05): currently none.** Sentry DSN is write-only; no auth token; no Vercel API token; no log-query scripts. A Sentry MCP server is configured for Claude Code sessions but **unauthenticated** (needs interactive `/mcp` auth or a scoped `SENTRY_AUTH_TOKEN` + org/project slugs). This is the single cheapest T05 unlock and also feeds T01.

---

## 5. Area 4 — Customer management

### What exists
- **Agency File** `/command/agency/[agencyId]` — 6 tabs (Overview stats + setup-readiness; People with last-login + View-As; Sales & files health; Billing panel; Comms & deliverability incl. bounce/unsubscribe reachability; Settings incl. automation toggles, acquisition "Where they came from", GDPR controls). Payment-failure/blocked alerts always visible. OPERATIONAL.
- **Business workspace** `/command/businesses/[id]` — 5 read-only tabs; Overview has friction signals + an **activity feed** (agency file has none); Team vitals show `lastActiveAt` + actions/week.
- **Creation paths:** self-service signup OPERATIONAL (`app/api/register/route.ts` → `createDirectorWithAgency`, atomic, writes attribution, **no billing side-effects at creation** — Stripe fields null until first sale); progression-business-provisions-client path exists (`clientLink` branch). **Admin-created agency: MISSING — no `agency.create` under `app/command/*`.**
- **Invitations:** `DirectorInvitation`/`NegotiatorInvitation` with 7-day expiry, token validation (not_found/expired/accepted/cancelled), and a **set-your-own-password accept flow** (`app/actions/accept-invitation-password.ts` — bcrypt-12, attaches to existing agency). Password reset via `VerificationToken` with expiry. **C05 verdict: the invite→own-password mechanics and the agency-provisioning function both exist; what's missing is (i) a superadmin provisioning UI/action, (ii) an invitation that provisions/attaches to a *new* preconfigured agency rather than requiring an inviter inside it.** Duplicate-prevention and no-billing-at-creation already hold.
- **Onboarding/activation (C04):** founder-facing setup-readiness scorecard (6 signals → ready/setting_up/broken/not_started, `lib/command/agency-readiness.ts`); **"activated" already defined in analytics** = ≥1 real (non-demo/test/migrated) transaction (`lib/command/growth-analytics.ts:196`). No customer-facing onboarding checklist (agent-side `OnboardingChecklist` component exists in the app shell — audit note: founder-facing milestones exist; customer-facing journey is thin).
- **Usage/activity (C02 inputs):** `Event` (~17 types) + `FeatureEvent` unified stream + per-feature tables; feature-usage league in Growth→Engagement; `lastLoginAt`; business `lastActiveAt`. PostHog wired but dormant (keys unset; all reads short-circuit null).
- **Retention analytics:** Growth→Retention tab — returning-user rate, 2nd/5th/10th-sale funnels, sign-in gap percentiles, and **`driftUsers`** (active 1-2 months ago, quiet 30d+, toned at 40/50d, shows last winback email). Business-level `getBusinessFriction`.
- **Proactive intervention (C03 precedent):** retention email system OPERATIONAL (`lib/services/retention.ts` — priority ladder activation_day_1 → … → last_touch_60d, event-fired celebrations, claim-before-send dedup `RetentionEmailLog`, kill switches + opt-outs). These are **automated**, not review-and-send drafts; C03's human-approved intervention queue is missing but has both ingredients (triggers + AI drafting pattern).

### Gaps (Area 4)
- Composite, transparent customer-health profile (C02): inputs exist (usage, drift, readiness, support-when-built, failures); no composition/thresholds/surface.
- Support history on the customer record (C06): `FeedbackSubmission.agencyId` exists but is surfaced nowhere; no conversations; acquisition link exists (signupSource + Prospect.convertedAgencyId).
- Admin-assisted onboarding (C05): see above — UI + provisioning-invitation concept.
- Agency-file activity feed (business workspace has one; agency doesn't).

---

## 6. Area 5 — Finance and commercial intelligence

### What exists (strongest area overall)
- **Stripe OPERATIONAL, live money.** Webhook sig-verified; events: invoice paid → mark + clear dunning; payment_failed → `paymentFailedAt`; sub deleted → clear. Subscription sync (base £59 + £39 seats, anchor 1st, idempotency keys, adopts existing sub, never creates without card). Agency invoice issuance with deterministic idempotency keys. Crons: `business-billing` daily (ON in prod via `PROGRESSION_BILLING_COLLECT`), `issue-invoices` monthly (**OFF — `BILLING_AUTO_ISSUE_ENABLED` unset; agency billing is manual**), `accrue-invoices` daily (draft lines only), `check-failed-payments` daily (7-day block), `business-client-invoices` monthly (off-Stripe PDFs).
- **Billing model.** `Invoice` (@@unique agency+month, status building/issued/paid/failed/void) + `InvoiceLine` (kind, amount/vat/total pence, transactionId) + `CreditNote` (credit-only). **Authoritative revenue = frozen `InvoiceLine.totalPence` on issued/paid/failed invoices** (`metrics/registry.ts:55`, `revenue.ts:468,547`). Per-exchange fee single-sourced in `lib/billing/fee.ts:132` (self-managed £0; bands £250/£300/£350; per-agency `legacyOutsourcedFeePence` override; VAT-aware). Per-sale £5 via `businessPerSaleChargedAt`/`InvoicedAt` stamps + pending invoice items. Referral commissions live on `QuoteRequest` (referralFeePence/collected) — no dedicated ledger; plus `Referral` model for solicitor/broker referrals.
- **Pricing records (F03).** Agency: `feeTier` + override — point-in-time, accrual re-reads live (mid-month flips honoured; **no effective-dating**). Business→client rate cards: `ProgressionBusinessClient.feeModel` JSON (flat/tiered/percent/tenure) computed in `lib/progression/client-fees.ts`; off-Stripe PDF invoices. Expenses DO have effective-dating (`ExpensePriceEntry`).
- **Revenue analytics.** `/command/money` Revenue tab: banked (frozen lines) vs pipeline (phase-aware prediction) vs trial value; buckets this/next/after/at-risk; by service-type/tier/mode; failed/blocked; referral stream. Per-agency drill (`getAgencyRevenueDetail`). **Headline does not isolate paid from issued/failed** — F01's paid/invoiced split is partial.
- **Metric registry** (`lib/command/metrics/registry.ts`, 19 live metrics): revenue_banked, subscription_revenue, total_revenue, customer_concentration, exchanges, completions, active_properties, properties_added, active_agencies, new_agencies, active_businesses, fall_through_rate, avg_exchange_days, cost_total, cost_infrastructure, cost_marketing, operating_profit, cost_per_exchange, cost_per_active_property.
- **Forecasting** `/command/forecasting` OPERATIONAL: pure engine (`lib/command/forecasting/engine.ts`) — revenue from scenario assumptions × real pricing constants; committed costs (from Costs) vs scenario additions separated (no double-count); break-even/cash outputs. **Not auto-driven by active sales/expected exchanges** — F02 partially met (pipeline prediction exists separately in revenue.ts; the two aren't joined).
- **Costs** `/command/costs` OPERATIONAL: `Expense` + effective-dated `ExpensePriceEntry` + actual `ExpensePayment` vs estimated, budgets, renewals, recurring projection. **Provider auto-population is scaffold-only** (`autoKey`/`source=auto` fields + migration exist; zero API calls; all writes hardcode manual).
- **VAT (F05 partial):** agency-side VAT handled end-to-end (registration date, rate bps, ex-VAT splits, `InvoiceLine.vatPence`); expense-side `VatTreatment` enum. No VAT return/period view; no accounting definitions beyond operating_profit.

### Gaps (Area 5)
- **Capium (F06): zero code/evidence anywhere.** Feasibility requires external verification (provider docs/accountant) — flagged Q08, not assumable.
- **Stripe payout/charge reconciliation (F03): MISSING** — webhook updates statuses, but nothing compares Stripe charges/payouts to internal invoice lines or detects under/over-collection.
- **Unusual-spend detection (F04/T06): PARTIAL** — `lib/services/signals/detectors/cost-drift.ts` covers AI generation spend (week-over-week ≥20%) + PostHog event budget only; nothing watches the Expense workspace or provider bills.
- Provider cost auto-pull (Vercel/Supabase/Stripe fees/SendGrid/Anthropic) — scaffolded, unbuilt.
- net profit (true, after VAT/tax distinctions) and estimates-vs-filed separation (F05) — accountant input required.

---

## 7. Area 6 — Daily and weekly operating system

### What exists
- **Objectives** `/command/objectives` OPERATIONAL but shaped differently from O-requirements: single arbitrary start→target window per objective (no daily/weekly periods), baseline/target/current, auto mode resolves a registry metric **for the calendar/billing month only** and **only on manual refresh — no cron touches any BOS code**; `ObjectiveProgress` append-only history; status derived (on_track/at_risk/behind); `paceNeeded()` display-only.
- **Roadmap** OPERATIONAL (initiatives, subtasks/milestones, dependencies cycle-guarded, metric-linked or qualitative progress, health rollup).
- **Today** `/command/overview` OPERATIONAL: needs-you (approvals, payment issues), 7d-vs-prior tiles, money-30d, stuck transactions, signal health, 60s auto-refresh, London day-keys. **Insights** = AI daily brief (Haiku, 06:00 cron) + weekly review (Opus, Mon 07:00) + Signal ack/snooze/resolve queue.
- Rollup plumbing: `rollup-metrics` cron (02:00) → `DailyMetric`/`WeeklyCohort`; `signals` cron (03:00) → `Signal`.

### Gaps (Area 6) — the least-built area, as the spec expects
- Daily/weekly objective periods, carry-forward, structured miss-reasons, target redistribution (O01/O04/O05): MISSING (grep-confirmed).
- Routine/checklist/accountability mechanics (O02): MISSING — no checklist/streak model anywhere in CC.
- **Founder task/reminder system: MISSING** — `TodoTask` et al are customer-facing; CC has only roadmap subtasks (no reminders/queue).
- **O06 metric coverage:** covered — sales added, exchanges, recurring+total revenue; partial — operating_profit (not net), active_agencies (proxy for activated), active_businesses (point-in-time, not acquired-in-period); **missing — registrations, demos, retention metric, outreach sends, calls**. Note: outreach sends and calls have authoritative source data already (`ProspectEmail.acceptedAt`, `ProspectActivity type=call_logged`) — registry additions, not new capture. Registrations likewise (`Agency.signupAt`). Demos have **no source data** (Calendly unsynced) — blocked on G12.
- **MetricSnapshot is a dead model** — defined, never read/written; `resolveMetric` claims to snapshot but doesn't. All metrics recompute live; no history for O04 historical reporting.
- BOS has no scheduled jobs at all; timezone handling exists for display and billing months; no objective-period boundary logic.

---

## 8. Data ownership and interconnection map

**Clients:** `prisma` (`DATABASE_URL`) owns all platform data; `commandDb` = same DB, separate full-access client for CC; `businessDb` = the 15 business-ops tables (verified **zero FKs into platform tables** — links are string `metricKey`/`autoKey` only; cleanly separable domain).

**Authoritative records per capability (to be enforced by this project):**

| Information | Authoritative record | Reaches CC via | Notes |
|---|---|---|---|
| Prospect relationship + all outreach/calls/replies | `Prospect` + children | `lib/command/prospects`, `lib/outreach/*` | One relationship per agency; dedupe on `sourceChainLinkId`, `sendDedupeKey`, `@@unique(experimentId,prospectId)` |
| Outreach send truth | `ProspectEmail` send-state + SendGrid events | metrics/sends services | "sent" ≠ delivered; states already modelled (G04 fit) |
| Campaign definition/approval | `OutreachExperiment` + `OutreachLaunch` | ai-outreach page | content-hash integrity + approval snapshot = G06 approval boundary |
| Customer identity | `Agency` / `ProgressionBusiness` (+ `Prospect.convertedAgencyId` link) | agency file / businesses | acquisition origin = signupSource* + prospect link |
| Support/feedback | `FeedbackSubmission` (+ future conversation entity) | — (gap) | agencyId FK already present |
| Billing/revenue | `Invoice`+`InvoiceLine` (frozen), Stripe IDs | money workspace + registry | never recompute banked history |
| Costs | `Expense`+`ExpensePriceEntry`+`ExpensePayment` | costs workspace | effective-dated; auto-pull pending |
| Metrics | `lib/command/metrics/registry.ts` (single source) | objectives/roadmap/forecasting | extend here, never fork; wire MetricSnapshot for history |
| Job health | `JobRun` (+ gaps above) | StatusView | close the 8 unlogged crons |
| Admin actions | `AdminAuditLog` (partial coverage) | System→audit | extend to new write surfaces |

**Fragmentation risks the project must not worsen (and should consolidate where touched):**
- **Opt-out/suppression state is spread across ≥8 models** (`User.emailUnsubscribedAt`/`retentionEmailOptOut`, `Contact.unsubscribedAt`/`emailsPausedAt`, `Prospect.optedOutAt`/`bouncedAt`, `ProspectFlow.haltedReason`, `ClientChaseState.status`, transaction-level suppress flags, `OutboundEmailQueue.bouncedAt`, agency kill-switches). G13 compliance checks must consult the union; G01 cleanup must not destroy any of it. A read-side unified suppression check is a candidate shared service.
- **No canonical contact-email store** — 15+ models carry email addresses. Identity matching for G03 (Dot/manual dedupe) should standardise on normalised email + agency-name matching in one helper.
- Pricing figures exist in several places by design (frozen lines vs live config) — the distinction (config vs frozen fact) is sound; document, don't "fix".
- External IDs are well-kept: Stripe (4 models), SendGrid (`sgMessageId`, `replyToken`, webhook state), Graph (`OutlookConnection.microsoftUserId`, `providerMessageId`), WhatsApp (wamid/waId/dedupKey), RFC Message-IDs. PostHog persists nothing in-DB.

**Connected-workflow readiness (spec §6 examples):** chat→Sentry-incident→resolution linkage requires three new joins (conversation entity, incident record, resolution status) — none exist; all three are Phase-scoped below. Dot→prospect→call→demo→customer→revenue: every hop except demo already has a modelled join (prospect activity → convertedAgencyId → Agency → InvoiceLine).

---

## 9. Dot integration — feasibility assessment

**Evidence base.** Dot has **no footprint** in the repo, docs, or project memory; its supported capabilities (MCP client? HTTP APIs? mailbox access? browser automation?) are **entirely unverified**. Everything below assesses the TSP side (verifiable, cited) and states Dot-side assumptions explicitly as hypotheses, per the spec's instruction.

### Option A — Dot uses an authorised TSP interface; TSP enforces rules and sends
**TSP-side feasibility: HIGH — most enforcement already exists.**
- Authenticated external-agent interface pattern is **proven in production**: the MCP remote server (`app/api/mcp/route.ts`) has OAuth 2.0 + RFC-8707 audience-bound tokens, default-deny per-user enablement, global kill-switch, approvals, idempotency keys, and a full integration audit trail — exactly the control plane an outreach automation needs. Current tools are sales-progression domain; **outreach tools would be new** (e.g. `find_or_create_prospect`, `queue_campaign_email`, `log_research`, `get_campaign_state`) but mount on existing rails.
- Campaign-level approval boundary already modelled: `OutreachExperiment` approval + content-hash + `OutreachLaunch`; sends pass warm-up caps, business hours, suppression, dedupe keys **before** dispatch (`send-limits.ts`, `launch.ts:522-527`); replies/opt-outs ingest via webhook. TSP remains the authoritative record; message IDs, correlation, retries, failure states all modelled on `ProspectEmail`.
- Dot-side hypothesis to verify: Dot can call an HTTP/MCP endpoint with a provided credential and respect structured responses.
- Residual work: tool surface + per-tool guardrails, a Dot-scoped principal (least-privilege, NOT superadmin), rate limits, and visibility (sends/replies already surface in ai-outreach).

### Option B — Dot sends via the dedicated mailbox; TSP reconciles
**TSP-side feasibility: MEDIUM; control guarantees: LOW.**
- Ingredients exist: Graph mailbox OAuth + 15-min sync (`OutlookConnection`, `outlook-sync`) could sync a dedicated outreach mailbox; `PendingInboundEmail` models inbound; Message-ID correlation fields exist.
- But: current outreach transport is SendGrid, not the mailbox — delivery/open events, reply tokens and suppression enforcement all assume SendGrid. Mailbox sending bypasses **pre-send** warm-up caps, suppression, dedupe and campaign approval (reconciliation is after the fact — the spec itself notes this); open tracking is unavailable; correlation depends on Dot's subject/address discipline; duplicate prevention becomes heuristic. Failure recovery and "who may this address be contacted by" checks cannot be guaranteed.
- Verdict: acceptable only as a **reporting** fallback, not as the control path.

### Option C — Restricted browser workflow
**REJECT unless A and B both fail.** No supported browser-automation surface exists; the only web UI with outreach controls is the Command Centre, which is superadmin-only — handing Dot a CC session violates least-privilege categorically (spec: "no administrator access for outreach automation"). Unauditable, brittle, credential-risky.

### Recommendation
**Option A, with a controlled proof of capability before any dependency** (and before building the full tool surface):
1. Confirm with Dot's operator/documentation what protocols it actually supports (MCP? plain HTTPS+Bearer? webhooks?). *Blocking question — nothing proceeds without it (Q01).*
2. Staging-only proof: expose 2–3 read/write outreach tools on the existing MCP server gated to a new least-privilege Dot principal, against seeded prospects; verify auth, idempotent create (duplicate submission → same record), suppression refusal (opted-out prospect → hard reject), campaign-cap refusal, and audit rows. No production data, no live email.
3. Manual-first interim (January-safe): Dot researches externally; Ellis adds/contacts via the existing Prospects workspace; the 17,900 list stays external (G02 already agrees). This de-risks the January start from Dot's integration timeline entirely.
4. Operating model fit: campaign-level approval maps 1:1 onto the existing `OutreachExperiment` approve-then-launch flow; interested replies land in the (to-be-built) Growth inbox with AI-prepared drafts (G09), which is required regardless of Dot.

---

## 10. Requirement-by-requirement gap analysis

Columns: Current state & evidence · Status · Recommendation · Placement (existing workspace unless stated) · Key dependencies/risks · Verification approach. Authoritative data owner per §8. Full requirement text: doc 00.

### Growth (G)

| ID | Current state (evidence) | Status | Rec. | Placement | Dependencies / risks | Verification |
|---|---|---|---|---|---|---|
| G01 | Soft-archive exists; chain provenance = `source:"chain"`+`sourceChainLinkId` (`prospects.ts:482-494`); suppression on-row; cascades destroy history; no hard-delete in product | Partial | Upgrade (archive-first cleanup) | Prospects | Suppression preservation; prod dry-run counts need go-ahead; rollback plan | Prod counts by source/status pre/post; opted-out rows provably retained |
| G02 | External by design; no import of the 17.9k list exists (correct) | Operational (as agreed) | Retain | — | Dot list hygiene is external | Pipeline contains only contacted/manual records |
| G03 | `createProspectAction`; dedupe on chain-link only; email-exact match at signup-convert | Partial | Upgrade (identity matching on create: email/name/postcode) | Prospects | No canonical email store (§8) | Duplicate submission → same record test |
| G04 | `ProspectActivity`+`ProspectEmail` states planned/attempted/sent/failed/replied modelled; calls logged; demos absent | Partial | Upgrade | Prospects drawer timeline | G12 for demo events | Timeline shows every touch with source+timestamp |
| G05 | SendGrid engine + dedicated sender identity (`AI_OUTREACH_FROM_EMAIL`), hard-block if unset; mailbox itself not in repo | Operational (code) / Unverified (live) | Retain + verify live config | AI Outreach | Env state in Vercel; sender reputation | Test-send path exists (`TestSend`); verify prod env vars |
| G06 | `OutreachExperiment` approval+content-hash+launch audit | Operational | Retain (extend to Dot-originated flows) | AI Outreach | — | Attempt to send outside approved campaign → refused |
| G07 | Full funnel on `ProspectEmail` + metrics libs; opens demoted to diagnostics | Operational | Retain; add registration/activation join to campaign | AI Outreach / Growth | G14 join | Campaign compare view shows denominators |
| G08 | Warm-up tiers enforced in send loop (`launch.ts:522-527`); never proven live; MANUAL_TODO says not yet run | Unverified (live) | Verify then retain | AI Outreach | First accepted send anchors age | Staging send-loop test + prod cap observation |
| G09 | Reply webhook flips state/halts flows; **no inbox UI, no AI drafts, no threads** | Partial (backend) / Missing (UI) | Introduce (Growth inbox) | NEW tab/view under Growth or Prospects | AI drafting pattern exists (outreach); thread storage design | Reply → appears in inbox → AI draft → edited send recorded |
| G10 | `logProspectCallAction` + outcomes + follow-ups; no daily target/count | Partial | Upgrade (daily count surface → O-layer) | Prospects (+ Today) | O03 auto-verification | 20 logged calls reflected automatically on Today |
| G11 | Reply/opt-out auto-halts flows; manual call does NOT pause automation | Partial | Upgrade | Outreach engine | Define pause rules | Call logged → scheduled flow step skipped/deferred |
| G12 | Calendly on marketing site; zero TSP record; compliance flag (pre-consent load) | Missing (in TSP) | Introduce (sync or in-house) — decision Q05 | Prospects/Growth | Provider decision; webhook availability | Booking/cancellation visible on prospect timeline |
| G13 | Per-send dedupe + suppressed exclusions at launch; suppression fragmented across models | Partial | Upgrade (unified eligibility check) | lib (shared service) | §8 fragmentation | Opted-out/customer/bounced → provably excluded pre-send |
| G14 | `convertProspectFromSignup` + signupSource + growth funnel | Operational | Retain (add campaign-level join) | Growth | attribution hygiene | Customer record shows acquisition chain |

### Customer service (S)

| ID | Current state (evidence) | Status | Rec. | Placement | Dependencies / risks | Verification |
|---|---|---|---|---|---|---|
| S01 | `Conversation/Message/...` schema + staff UI exist but transaction+buyer/seller-scoped, dark-gated, clients off | Partial (wrong scope) | Upgrade/extend schema with an agency/business-scoped conversation type; reuse attachments/receipts/scan patterns | Agent app (customer side) + Support workspace (admin side) | Schema decision: extend vs parallel scope — must not duplicate (spec); realtime = polling initially | Agent sends → admin sees; states transition |
| S02 | Agent PWA+push complete (manifest/sw/VAPID/subs); CC has none | Partial (pattern exists) | Introduce (admin messenger surface, installable, admin push subscription) | NEW: Support workspace (see §11) | iOS push on installed PWA to validate on device (Q06) | Install on iPhone; push received; deep link opens conversation |
| S03 | 15 AI call sites incl. draft-approve patterns; none on chat | Missing (for chat) | Introduce (reuse `lib/anthropic` + outreach draft-approve pattern) | Support workspace | Help content (S08); context assembly (S06); AI data boundaries | Draft cites only approved content; edit-then-send recorded |
| S04 | Receipts/unread + attachments + scan status modelled; no open/resolved workflow | Partial | Upgrade (conversation status enum + filters) | Support workspace | S01 | State machine tests |
| S05 | `FeedbackSubmission` capture live (bug/suggestion/question, screenshots, agencyId); zero triage UI; status never flipped | Partial | Upgrade (triage view; link to conversations; keep records) | Support workspace (merge, don't new-page) | S01 linkage | Existing rows preserved; status transitions audited |
| S06 | Agency File aggregates team/billing/deliverability/health | Operational (base) | Retain + surface beside conversations (redacted, least-privilege) | Support workspace side panel | Redaction rules | No secrets/PII beyond need shown |
| S07 | Nothing exists | Missing | Introduce (config + out-of-hours copy) — detail to agree | Support settings | Founder decision (Q09) | Out-of-hours message shown |
| S08 | `docs/help/` content exists; nothing rendered in-product | Partial (content) / Missing (surface) | Upgrade (render existing content before writing new) | Agent app help + AI retrieval source | Content review | AI answers cite help articles |

### Technical operations (T)

| ID | Current state (evidence) | Status | Rec. | Placement | Dependencies / risks | Verification |
|---|---|---|---|---|---|---|
| T01 | Sentry write-only (3 configs + cron capture); zero in-app reads | Missing (read side) | Introduce (Sentry API read: issues/frequency/affected users) | System→Monitoring | Scoped `SENTRY_AUTH_TOKEN` (manual step, ELLIS_MANUAL_TODO); API rate limits | Known staged error appears in feed with link |
| T02 | Per-provider table §4: SendGrid/Stripe/WhatsApp/deploys partial; Vercel-API/Supabase-probe/BetterUptime none | Partial | Upgrade per provider, where supported (Q07) | System→Monitoring | Provider API availability/cost | Each tile shows real + fresh data or honest "unknown" |
| T03 | No consolidated feed; seeds = StatusView + Signal + send-failures | Missing | Introduce (exceptions feed: JobRun failures, Sentry, webhook failures, watchdogs, spend) | System→Monitoring (upgrade, not new page) | T01/T02; grouping design | Each failure class produces exactly one grouped exception |
| T04 | JobRun has error text; Sentry has IDs; no unified incident record | Missing | Introduce (lightweight incident/exception record w/ stable ID, refs, status) | with T03 | T03 | Resolution history retained |
| T05 | No Sentry token/MCP auth, no Vercel API, no log scripts; CC data via superadmin session only | Missing | Introduce (authorise Sentry MCP/token for Claude Code; read-only) | External config + docs | Founder creates token (manual) | Claude Code reads a real incident unaided |
| T06 | cost-drift detector = AI spend + PostHog budget only | Partial | Upgrade (watch Expense workspace + provider usage when F04 auto-pull lands) | Signals → feed + Costs | F04 | Injected cost jump → signal fires |
| T07 | No conversation/incident links | Missing | Introduce (links on conversation⇄exception⇄feedback) | Support + Monitoring | S01, T04 | Linked records navigate both ways |
| T08 | 8 crons unlogged; 4 orphan content crons; no overdue-run detection; fuzzy job matching | Partial (negative finding) | Upgrade (wrap 8 crons in `runJob`; overdue detection vs `vercel.json` schedule; fix matching) | StatusView | Low risk, high value — **quick win** | Stopped cron → flagged within one period |

### Customer management (C)

| ID | Current state (evidence) | Status | Rec. | Placement | Dependencies / risks | Verification |
|---|---|---|---|---|---|---|
| C01 | Agency File (6 tabs) + Business workspace (5 tabs) operational | Operational | Retain + upgrade in place (no parallel CRM) | Agency File / Businesses | — | — |
| C02 | Inputs exist (usage events, drift, readiness, sign-in gaps); no composed profile/thresholds | Partial | Introduce (health panel composing existing signals; transparent evidence per spec) | Agency File Overview + Agencies roster + Today | Threshold decisions (Q09) | Each health state traceable to its evidence |
| C03 | Retention emails automated (ladder, dedup, kill switches); no review-first queue | Partial | Upgrade (draft-for-review intervention queue reusing triggers + AI) | Agency File + Today | C02 | Draft → edit → send → logged on customer record |
| C04 | Self-serve signup + attribution operational; activation defined (≥1 real tx); readiness scorecard | Operational | Retain (surface milestones on file) | Agency File | — | Signup still works post-changes (regression) |
| C05 | Provisioning fn + set-own-password invite exist separately; no admin UI; invitations require in-agency inviter | Partial | Introduce (superadmin provision + activation-invite action; reuse both mechanisms) | Agencies roster or Agency File action | Duplicate-prevention (email/domain match vs join-requests); no billing at creation (already true); expiry/ownership validation (exists) | Admin creates → customer sets password → no dup/billing side-effect |
| C06 | Acquisition link + billing on file; support/incident history absent | Partial | Upgrade (support history tab/panel once S-area lands) | Agency File | S01/S05/T04 | One customer record shows full journey |
| C07 | No training-booking code exists | Confirmed excluded | — | — | — | — |

### Finance (F)

| ID | Current state (evidence) | Status | Rec. | Placement | Dependencies / risks | Verification |
|---|---|---|---|---|---|---|
| F01 | Banked(frozen)/pipeline/trial distinctions; paid not isolated from issued/failed in headline | Partial | Upgrade (paid vs invoiced split; earned definition w/ accountant) | Money→Revenue | F05 definitions | Figures tie to Stripe + invoice statuses |
| F02 | Forecast engine scenario-driven; phase-aware exchange prediction exists separately (`revenue.ts`) | Partial | Upgrade (feed pipeline prediction into forecast baseline; keep uncertainty) | Forecasting | Fall-through metric exists | Forecast vs actuals report |
| F03 | Idempotent Stripe flows; fees single-sourced; rate cards JSON; **no payout reconciliation**; agency fees not effective-dated | Partial | Introduce (reconciliation report Stripe⇄invoices); consider effective-dating only if founder wants historical accuracy | Money (new tab/view, not page) | Stripe API read scope | Monthly: zero unexplained variance |
| F04 | Costs workspace live; auto-pull scaffold only; anomaly detection not on expenses | Partial | Upgrade (provider billing auto-pull per scaffold; expense anomaly → T06 feed) | Costs | Provider APIs (Q07); manual fallback stays | Auto rows appear with `source=auto`; spend jump → signal |
| F05 | Agency VAT end-to-end; expense VatTreatment; no returns view/definitions | Partial | Upgrade (VAT visibility; accountant-validated definitions; estimates vs filed labelled) | Money/Costs | Accountant input (Q08) | Accountant sign-off on definitions |
| F06 | Zero Capium code; no API evidence | Missing (unverified externally) | Investigate first (Q08) — no build until supported interface evidenced | — | External evidence | Written capability confirmation |
| F07 | Metric registry + shared panels already single-source; businessDb island | Operational (principle) | Retain (enforce: new finance views read registry/billing, never duplicate) | — | — | Code review guard |

### Daily/weekly operating system (O)

| ID | Current state (evidence) | Status | Rec. | Placement | Dependencies / risks | Verification |
|---|---|---|---|---|---|---|
| O01 | Objectives = arbitrary windows only; no daily/weekly concept | Partial | Upgrade (period model on Objectives; Mon–Fri routine config) | Objectives + Today | Build LAST per spec §7 | Daily objectives appear each working day |
| O02 | Today shows needs-you/signals; no routine checklist | Partial | Upgrade (Today becomes the routine layer linking to each workspace) | Today | All areas' data reliable first | Each routine item deep-links to live source |
| O03 | Auto metric resolution exists (monthly, manual refresh); calls/sends/replies/registrations have authoritative events today | Partial | Upgrade (event-verified objectives; scheduled refresh; **wire MetricSnapshot**) | Objectives/registry | Registry extensions (O06) | Objective completes without manual tick |
| O04 | ObjectiveProgress history only; no carry-forward/reasons/daily reports | Missing | Introduce | Objectives | O01 | Miss requires reason; history immutable |
| O05 | paceNeeded display-only; no redistribution | Missing | Introduce (recalc respecting warm-up caps — never raise outreach beyond `warmupDailyCap`) | Objectives | G08 caps as hard ceiling | Shortfall → redistributed plan ≤ caps |
| O06 | 19 metrics; missing registrations/demos/retention/outreach-sends/calls; partial profit/activated/acquired | Partial | Upgrade registry (+5 metrics; sources exist except demos → G12) | metric registry | G12 for demos | Each metric resolves from authoritative event |
| O07 | Signals link to sources; objectives don't | Partial | Upgrade (deep links objective⇄workspace) | Objectives/Today | O01 | Click-through from every objective |
| O08 | Deferred by spec; current access model unchanged | Confirmed deferred | — | — | — | — |

---

## 11. Proposed Command Centre information architecture (for approval — Q10)

Principle: **zero new nav sections; one genuinely new workspace (Support); everything else upgrades in place.** No navigation changes were made during this audit.

| Existing | Verdict | Changes proposed |
|---|---|---|
| Today (overview + insights) | **Retain → upgrade (last)** | Becomes the daily routine/accountability layer (O01–O07): routine checklist linking into workspaces, daily targets (calls/sends) auto-verified, exceptions summary. Insights/briefing absorbs weekly review rhythm. |
| Customers (agencies, businesses, trials, Agency File) | **Retain → upgrade** | Agency File gains Health panel (C02), intervention queue surface (C03), Support-history panel (C06). Agencies roster gains admin provisioning + activation-invite action (C05) and health column. No new pages. |
| TSP (outsourced book) | **Retain** (winding down) | Untouched. |
| Money / Costs / Forecasting | **Retain → upgrade** | Money: paid-vs-invoiced split (F01), reconciliation view (F03). Costs: provider auto-pull (F04). Forecasting: pipeline-fed baseline (F02). VAT visibility (F05). No new pages. |
| Strategy (roadmap, objectives) | **Retain → upgrade** | Objectives gains periods/carry-forward/reasons/redistribution (O01, O04, O05) + registry metrics (O06) + MetricSnapshot history. |
| Operations | **Retain** | Unchanged (sales-ops domain). WhatsApp/messaging views stay (client-comms, distinct from Support). |
| Growth (growth, prospects, ai-outreach) | **Retain → upgrade** | Prospects: pipeline reset views, identity matching, daily-calls surface. AI Outreach: Dot integration, campaign compare (G07). **Growth inbox** (G09) added as a tab/view within Growth or Prospects — not a new nav item. Demo bookings (G12) surface on prospect timeline. |
| Content | **Retain** | Untouched. |
| Platform | **Retain** | Untouched. |
| System | **Retain → upgrade** | Monitoring becomes the **operational exceptions feed** (T01–T04, T08): Sentry reads, cron overdue detection, webhook failures, grouped incidents. MCP page gets a nav/search entry (fix orphan). Friction/Automations stubs: propose **retire routes** (subject to approval; functionality never existed). |
| **NEW: Support** | **Introduce** (justified workflow: a messenger is operationally distinct — mobile-first, real-time-ish, interrupt-driven) | Unified customer-support messenger (S01–S07): conversations + states, AI-drafted replies, account context panel, feedback triage merged in (S05 — removes the need for any separate feedback page), installable/push for iPhone (S02). |

Retirements proposed (explicit approval required, per spec): `/command/friction` + `/command/automations` stub routes (no functionality exists to lose); V1 WhatsApp Baileys bridge **only after** V2 parity confirmed (separate decision); no prospect data deleted (archive-first per §2).

---

## 12. Recommended implementation phases

Deviation from spec §9 explained: integrations/exceptions feed and growth-pipeline hygiene are promoted (January launch-critical, low risk, high reuse); the daily OS stays last per spec §7. Every phase requires separate approval → implementation → verification → acceptance in doc 02.

**Phase 0 — Decisions & access (no code).** Dot capability confirmation (Q01); Sentry auth token / MCP auth for Claude Code + the T01 read key (manual, ELLIS_MANUAL_TODO); production read-only prospect dry-run counts (go-ahead needed); provider API feasibility pass (Q07: Vercel/Supabase/Better Uptime/Capium evidence); targets & definitions sign-off (Q09).

**Phase 1 — Operational foundations (January-critical).**
1a. Cron health hardening (T08): wrap 8 unlogged crons, overdue-run detection, fix fuzzy matching, decide 4 orphan content crons. Small, self-contained.
1b. Exceptions feed v1 (T01, T03, T04): Sentry issue reads + JobRun failures + webhook/watchdog events into System→Monitoring, grouped with stable IDs. T05 unlock alongside (token).
1c. Growth pipeline reset (G01, G03): archive-first cleanup with suppression preservation + identity matching on create; prod counts first.
1d. Growth inbox v1 (G09, G10 surface): reply threads + AI-drafted responses (reuse outreach draft-approve pattern) + daily-call count. Works without Dot.
Acceptance: founder runs a morning check entirely in CC; a stopped cron and a staged error both surface within one cycle; pipeline contains only genuine prospects; a reply can be answered with an edited AI draft.

**Phase 2 — Admin-assisted onboarding + customer health v1 (C05, C02, C03, C06 partial).** Provision+activation-invite action; health panel composing existing signals; intervention drafts. Acceptance: demo→provision→invite→customer sets password→no duplicate/billing side-effects; health states carry evidence.

**Phase 3 — Support messenger (S01–S06, T07).** Schema extension (agency-scoped conversations), admin Support workspace, installable admin PWA + push (validate on your iPhone — Q06), AI reply drafting with account context, feedback triage merge (S05), exception linkage (T07). Largest single build; after Phase 1 so context/exceptions exist to link.

**Phase 4 — Dot integration (G02, G05–G08, G11, G13), gated on Phase 0 proof.** Outreach MCP tool surface + Dot principal; campaign-level approval mapping; eligibility service (G13); manual-call→pause rules (G11); live warm-up verification (G08). Parallelisable with Phase 3 once proof passes. Demo booking sync (G12) decided via Q05 here.

**Phase 5 — Finance deepening (F01–F05).** Reconciliation view, paid/invoiced split, pipeline-fed forecasting, provider cost auto-pull + expense anomaly→feed (T06), VAT visibility. Capium (F06) only if Q08 evidence arrives.

**Phase 6 — Daily/weekly operating system (O01–O07).** Periods, carry-forward, miss reasons, redistribution (capped by warm-up), registry +5 metrics, MetricSnapshot wiring, Today routine layer. Last, per spec, when the event sources above are reliable.

**Parallelism:** 1a/1b/1c/1d are independent; Phase 4 parallel to 3; Phase 5 largely independent after Phase 0.

---

## 13. Risks and outstanding decisions

1. **Dot is a black box** — no verifiable capabilities anywhere. Mitigated by Option-A proof + manual-first January (§9). *Decision: Q01.*
2. **Prospect cleanup is the only destructive ask** — suppression/attribution destruction risk documented §2; archive-first recommended. *Decision: Q03 (also: archive vs hard-delete).*
3. **Warm-up never proven live** (G08) — verify before any volume commitment; daily targets must read `warmupDailyCap`, never a fixed 100.
4. **Monitoring additions can silently rot** (T08's own trap) — every new integration tile must carry freshness + "unknown" states; green-by-default is forbidden.
5. **Support messenger scope creep** — S01 schema decision (extend vs parallel conversation scope) needs design care to avoid duplicating the transaction-messaging system; buyers/sellers stay excluded.
6. **iOS push on installed PWA** — supported since iOS 16.4 but delivery UX must be validated on the actual device early in Phase 3 (Q06).
7. **Hybrid-superadmin skips step-up** (prior admin-workspace finding) — new financial/destructive actions (provisioning, cleanup, sends) should consider step-up; employee delegation stays deferred (O08) without weakening anything.
8. **Capium/Better Uptime/Vercel-API feasibility unestablished** — external evidence before commitments (Q07, Q08).
9. **PostHog dormant** — several health/usage ambitions assume it; either fund keys+DPA or scope to DB-authoritative signals (which are substantial).
10. **Metric definitions** (activation, health thresholds, SLAs, targets) are founder decisions, not code facts (Q09).

## 14. Immediate next steps

1. Founder reviews this audit + register; approves/amends the IA (§11) and phase plan (§12) — Q10.
2. Answer Q01 (what can Dot actually do — vendor evidence) and Q03 (archive-first vs delete; approve prod read-only counts).
3. Create the Sentry read token / authenticate the Sentry MCP (unlocks T01+T05; manual step logged in ELLIS_MANUAL_TODO).
4. On approval, Phase 1a (cron hardening) starts — smallest, safest, immediately useful.
