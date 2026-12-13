# TSP Business Operating System — Phase 0 discovery and preparation

> **Document B addendum.** Produced 2026-12-13 under the Phase 0 authorisation
> (audit acceptance message, recorded in doc 00 decision history). Report-only:
> read-only code/DB inspection, external research, and preparation. No code,
> data, configuration or integration changes. Original audit findings in
> [`01-EXISTING-STATE-AUDIT.md`](01-EXISTING-STATE-AUDIT.md) are preserved;
> this document amends them where Phase 0 evidence supersedes them.
>
> **SUPERSEDED IN PART (2026-12-13, later):** §8's recommendation of Option A and
> §13's Option-A proof-of-capability were superseded by the founder's
> architecture decision adopting **Option D (TSP-controlled Graph sending)**
> after direct Dot capability findings — see doc 00 decision history and
> [`05-BATCH2-RESET-MAILBOX.md`](05-BATCH2-RESET-MAILBOX.md) §2–3. The Graph
> reuse assessment (§4), engine disposition (§5), sync design (§6), compliance
> (§10) and warm-up (§11) findings remain current. Original text preserved
> unchanged below.
>
> Headline amendments to doc 01:
> 1. **Cold outreach is Outlook-first, not SendGrid** (founder clarification).
>    Doc 01 §9's Option A/B framing is superseded by §8 below.
> 2. **Production reality check:** there are NO chain-sourced prospect rows in
>    production — chain leads exist as 98 unclaimed `ChainLink` stubs (§1).
> 3. Dot's most likely identity and platform constraints are now researched (§9).

---

## 1. Production prospect evidence (read-only aggregates, 2026-12-13 ~10:02 UTC)

Run against production (`PROD_DATABASE_URL`, project `gmkfustgwipgihpmpjpr`), single-connection, count/groupBy only, no row data.

### Prospect table

| Measure | Count |
|---|---|
| Total prospects | **363** |
| By source | **cold: 363** (no other source values exist) |
| By status | new: 362 · contacted: 1 |
| Chain-sourced (`source=chain` / `sourceChainLinkId` set) | **0 / 0** |
| Archived | 0 |
| Opted out / bounced (suppression) | **0 / 0** |
| Converted to agencies | 0 |
| Ever contacted (`lastContactedAt`) | 1 |
| With any `ProspectEmail` row | 1 (that one email was **never dispatched** — 0 rows with `sendState="accepted"`) |
| With logged calls | 0 |
| With researched contacts | 347 (348 `ProspectContact` rows) |
| Flows / outreach assignments | 1 flow · 0 assignments |
| Experiments / groups / import batches | 3 · 22 · 11 |

### Chain leads (`ChainLink` stubs — where chain-sourced agencies actually live)

| Measure | Count |
|---|---|
| Total chain links | 325 |
| Unclaimed stubs with an agent email | 107 |
| **Chain-lead eligible** (unclaimed, email, invite status NOT_SENT/SENT/BOUNCED — the `getChainLeads` definition, `lib/command/prospects.ts:566-599`) | **98** (all with agency names) |

### What this means (corrections to assumptions)

1. **No cold outreach has ever been sent from TSP.** Zero accepted sends, zero replies, zero bounces, zero opt-outs. Consistent with the founder's statement; G13's "validate existing records" is satisfied — there is no legacy suppression to migrate, only the obligation to protect the mechanism.
2. **The spec's "retain chain-sourced prospects" has no prospect rows to retain.** The chain-sourced agencies the founder values exist as **98 eligible `ChainLink` stubs**, surfaced read-only on Prospects→Insights via `getChainLeads`. They only become `Prospect` rows when explicitly added (`addChainStubAsProspectAction`). The prospect reset therefore **cannot damage them** — they live in a different table that the reset does not touch. (Surfaced per Law 6: the spec assumed prospect rows; production disagrees.)
3. **The pipeline reset is small and safe**: 362 untouched cold-imported research rows + 1 "contacted" row with a never-sent draft email. Nothing suppressed, nothing converted, nothing with real correspondence.

## 2. Prospect reset plan (safe, reversible — for approval before execution)

**Mechanism:** the existing soft-archive (`archivedAt`, already used by the bulk-archive action `app/actions/prospects.ts:168-173`). No deletion, no schema change, no cascade risk; suppression/provenance/children untouched; fully reversible by nulling `archivedAt`.

**Scope options:**
- **(a) Recommended:** archive all **363** (including the 1 "contacted" row — its only activity is an internal never-dispatched draft; a fresh pipeline means genuinely fresh). 
- (b) Conservative: archive the 362 clean rows; leave the 1 touched row for manual review.

**Execution design** (implementation batch, not now): a one-shot guarded script or admin action that (i) records the target id-set count, (ii) stamps `archivedAt` + an `ProspectActivity` note "archived: pipeline reset 2027", (iii) emits before/after counts matching §1, (iv) rollback = restore `archivedAt=null` for exactly that id-set (kept as an audit artefact).

**Verification requirements before the reset is accepted** (these are the G01 acceptance checks, some requiring small code verifications in the implementation batch):
1. Archived prospects are excluded from the active pipeline views and stat rows (`/command/prospects` filters) — confirm each view's `archivedAt: null` condition.
2. Archived prospects are excluded from acquisition counts/conversion metrics (growth analytics + any registry additions).
3. Archived prospects are excluded from outreach eligibility (`resolveEligibility` must treat `archivedAt` as ineligible — **to verify/extend: the current exclusion list covers opt-out/bounce/converted; archived-status handling must be confirmed before any automated sending exists**).
4. Archived prospects remain findable for dedup/suppression checks (identity matching must search archived rows and **reactivate** rather than duplicate).
5. Chain leads (98) remain visible on Insights, unaffected.

**Chain provenance vs marketing eligibility (founder requirement):** chain stubs carry operational data (property chains). Materialising a chain lead into a `Prospect` (source=chain) records provenance only; **eligibility for marketing is a separate check** (entity type, suppression, customer status — §10). Recommended rule: chain-sourced prospects enter the pipeline as researchable records but join automated campaigns only after the same eligibility screen as any other prospect. No code currently conflates the two (the only chain→prospect path is manual add), so this is a design guardrail to preserve, not a defect to fix.

## 3. Revised acquisition architecture — Outlook-first (supersedes doc 01 §9)

**Operating model (founder clarification, 2026-12-13):** Dot is the marketing employee; the dedicated M365/Outlook mailbox is Dot's email account; the Command Centre is the CRM/reporting/management system. **SendGrid is not used for cold outreach** — it keeps its existing operational/customer responsibilities untouched.

```
Dot (external agent)
 ├─ researches agencies (17.9k external list — never bulk-imported)
 ├─ consults TSP via restricted MCP tools (campaign instructions, eligibility,
 │   allowance, follow-up due-list; records planned sends)          [Option A]
 └─ sends/reads via the dedicated Outlook mailbox (Graph/native connector)

TSP (authoritative record)
 ├─ Graph sync of the dedicated mailbox: Sent Items + Inbox (purpose-isolated)
 ├─ ingestion: find-or-create Prospect, ProspectEmail (accepted), flow advance,
 │   reply matching, NDR→bounce, opt-out detection, campaign attribution
 ├─ Growth inbox: threads, AI-drafted replies, approve/send via same mailbox
 ├─ enforcement: campaign approval, warm-up allowance, suppression, dedupe —
 │   served to Dot pre-send; verified by reconciliation post-send
 └─ reporting: honest funnel (sent→failed→replied→demo→signup→activated→paying)
```

**Material control limitation (recorded per founder instruction §5):** when Dot sends directly through Outlook, TSP **cannot technically guarantee pre-send enforcement** — it can only (i) instruct (approved campaign parameters), (ii) advise at send-time (eligibility/allowance tools Dot is required to call), and (iii) **verify within minutes after the fact** (Graph reconciliation detects any send to a suppressed/ineligible/over-cap recipient → automatic campaign pause signal + exception). If post-hoc verification + campaign-level trust is unacceptable, the fallback is **Option D** (Dot submits send-requests; TSP sends via Graph `sendMail` with hard pre-send checks) — architecture below supports both with the same data model; only the dispatch arm differs. The proof of capability (§13) tests whether Dot reliably honours pre-send checks; its result decides A vs D.

## 4. Microsoft Graph infrastructure — reuse assessment

Existing delegated-OAuth mailbox stack (`lib/integrations/outlook/*`, `OutlookConnection`, `outlook-sync` cron) audited for the dedicated mailbox:

| Capability | Verdict | Evidence / required extension |
|---|---|---|
| OAuth (delegated, auth-code, offline_access + Mail.Read + Mail.Send) | **Reusable as-is** | `config.ts:16-21,91-148`; founder signs the connect flow into the outreach account; refresh + `needsReconnect` handling exists (`sync.ts:41-106`) |
| Connection record + health | **Reusable with extension** | `OutlookConnection` fields incl. `lastSyncedAt/lastError/needsReconnect` (`schema:4066-4112`); **needs a `purpose` discriminator ("outreach")** — today the only discriminator is `agencyId` |
| Inbox sync | **Reusable with extension** | Graph fetch sound; but current consumer is property-file matching — outreach mailbox needs a prospect-oriented consumer, not `runMailboxSync` |
| Sent Items sync | **Reusable with extension** | `sentitems` fetch + `lastSentSyncAt` cursor exist behind `SENT_ITEMS_ENABLED` (`sync.ts:143-162,180-184`) |
| Incremental sync | **Partial** | Sent: cursor exists. Inbox: **no delta/cursor — 90-day re-scan each run** (`sync.ts:129`); add Graph `/delta` + stored deltaLink for the outreach connection |
| Webhooks | **Missing (acceptable)** | No Graph change-notification code anywhere; subscriptions last <7 days and need renewal + lifecycle handling (Graph docs, §10). Polling q15min is adequate at this volume; webhooks are a later freshness upgrade |
| Dedup | **Reusable with extension** | App-level `providerMessageId`/`internetMessageId` matching exists but **no DB unique constraint** on `OutboundMessage` (`schema:2920-2931`); the prospect ingestion store should enforce uniqueness (e.g. unique internetMessageId per connection) |
| Threading | **Reusable as-is** | `conversationId`/`internetMessageId`/`inReplyTo`/`references` captured (`config.ts:200-206`) — becomes the reply-matching key (§6) |
| Send via Graph | **Exists (for Option D / Growth-inbox replies)** | `/me/sendMail` + threaded draft path (`send.ts:135-224`), flag-gated |

**Isolation requirement (critical, must be in the first Outlook implementation batch):** every `OutlookConnection` is currently swept by the sync cron into the property-file matching + `interpretNewInboundEmails` pipeline. A prospect who is also a party on a customer file, or an email naming a held property address, **would file outreach correspondence into customer transaction files**. The outreach connection must be flagged (`purpose="outreach"`) and (i) skipped by the file-filing sweep, (ii) routed exclusively to the prospect ingestion consumer. Incidental mitigation exists (founder-owned mailbox scope narrows filing to founder-assigned files, `access-scope.ts:134-140`) but is not a designed boundary. Customer/agency mailboxes remain untouched.

## 5. Existing outreach engine — disposition (transport decoupling)

The engine has a single transport chokepoint (`lib/prospects/send.ts` behind an injectable `SendTransport` seam, `experiment-send.ts:38-48`); the state machine is transport-blind. Disposition:

| Capability | Classification | Disposition |
|---|---|---|
| Campaign approval + content-hash integrity (`approval.ts`, `approval-ops.ts`, `verifyContentIntegrity`) | Transport-agnostic | **Retain unchanged** — becomes the G06 approval boundary for Dot campaigns |
| Sequences / follow-up scheduling (`flow.ts`, `flow-ops.ts advanceFlowAfterSend`) | Agnostic (trigger mixed) | **Retain; adapt trigger** — fire from Graph ingestion instead of transport 2xx |
| Warm-up tiers / caps / business hours (`send-limits.ts`) | Mixed | **Adapt** — anchors (`acceptedAt`, `sendState=accepted`) populated by ingestion; allowance exposed to Dot as a tool; revised ladder per §11 |
| Suppression / eligibility (`resolveEligibilityForIds`, send-time re-checks) | Transport-agnostic | **Retain + expose** as the pre-send eligibility tool (takes an id list already) |
| Dedup (`sendDedupeKey` = experiment:prospect:stepIndex, DB-unique) | Agnostic | **Retain** |
| replyToken matching (`reply+<token>@`) | SendGrid-coupled | **Adapt** — re-key reply matching off `internetMessageId`/`In-Reply-To`/`conversationId` + recipient address |
| Send-state machine on `ProspectEmail` | Mixed | **Adapt** — ingestion sets `accepted`+`acceptedAt`+messageId (into `sgMessageId` field, to be treated as generic provider message id); rework `uncertain` recovery (no webhook to resolve it) |
| Delivered / bounce tracking | SendGrid-coupled | **Adapt partially** — NDR detection in the synced inbox → `bouncedAt`; otherwise delivered stays null (honest) |
| Open / click tracking | SendGrid-coupled (pixel/link-wrap) | **Retire for cold outreach** — unavailable in plain Outlook mail; funnel reports without them (founder: no misleading metrics) |
| Campaign analytics / funnels (`metrics.ts`, `stats.ts`, `sends.ts`) | Mixed | **Retain** — funnel reads status/replied/converted (agnostic); open/click diagnostics degrade to "not measured" |
| AI strategist/reviewer proposals (`lib/outreach/ai/*`, orchestrator) | Transport-agnostic (zero transport refs) | **Retain unchanged** |
| Dispatch loop + `outreach-send` cron + SendGrid transport + prospect paths of `sendgrid-inbound`/`sendgrid-bounce` webhooks | SendGrid-coupled | **Disconnect** (not delete) for cold outreach; the webhooks keep their customer-email responsibilities. The `SendTransport` seam is kept — Option D would implement a Graph transport behind it |

`AI_OUTREACH_FROM_EMAIL` remains the outreach identity concept — it becomes the dedicated mailbox address.

## 6. Sent/inbound synchronisation and reconciliation design (proposal)

- **Sent Items** (poll q15min, `lastSentSyncAt` cursor): for each new message → find-or-create Prospect by recipient identity (§7) → create `ProspectEmail` idempotently (unique provider message id; `sendDedupeKey` where the send maps to a campaign step) with `sendState="accepted"`, `acceptedAt=sentDateTime` → mark the matching `ProspectFlowStep` sent → `advanceFlowAfterSend`. Campaign attribution per §12.
- **Inbox**: Graph `/delta` on Inbox for the outreach connection → match by `conversationId`/`In-Reply-To`/`internetMessageId` references, fallback sender-address→prospect → stamp `repliedAt`, status→replied, `haltActiveFlows("replied")`, opt-out phrase detection → `optedOutAt` + halt (reusing the exact logic currently in the SendGrid inbound route); **NDR/bounce reports** detected → `bouncedAt` + halt. Unmatched inbound → Growth-inbox triage list (never dropped silently).
- **Reconciliation / freshness**: cursor-based, so missed runs self-heal from the cursor; connection `lastSyncedAt`/`lastError`/`needsReconnect` surfaced in the exceptions feed (a dead sync must alarm, not sit green — T08). Periodic wide-window sweep (e.g. daily 7-day re-scan) as belt-and-braces against delta gaps.
- **Violation detection** (the Option-A safeguard): every ingested send is checked against eligibility + allowance retroactively; violations raise an exception + a campaign-pause flag Dot must read before each batch.

## 7. Prospect creation, dedup and identity matching (proposal)

On first confirmed outreach (sent item) or manual add: **find-or-create** against (i) normalised recipient email exact-match on `Prospect.generalEmail` + `ProspectContact.email`, (ii) existing-customer check (`Agency` users' emails + agency domains) → **refuse/flag instead of create**, (iii) archived-row match → **reactivate** (clear `archivedAt`, log activity) rather than duplicate, (iv) fallback agency-name+postcode fuzzy match → queue for review rather than auto-merge. All activity (Dot sends, manual calls, replies, demos) lands on the same `Prospect` via `ProspectActivity`/`ProspectEmail` regardless of origin, with source + timestamps preserved (G03/G04). Planned→attempted→sent→failed→replied→converted states already exist on the models.

## 8. Two-way Dot ↔ TSP communication — options assessment

| | A — Outlook-first + restricted TSP MCP tools | B — Outlook-first + other restricted API | C — Outlook-first + mailbox sync only | D — TSP-controlled Graph sending (fallback) |
|---|---|---|---|---|
| Dot sends | Directly via mailbox | Directly via mailbox | Directly via mailbox | No — submits send-requests; TSP sends |
| Pre-send control | Advisory (Dot must call tools); verified post-hoc | Same as A | **None** — instructions live outside TSP; manual-activity sync impossible pre-send | **Guaranteed** (hard checks in TSP before dispatch) |
| Coordination (calls→pause, demo→stop, caps, suppression) | Real-time via tools | Real-time via custom API (new build) | Broken — Dot can't know about Ellis's morning call before its afternoon batch | Real-time + enforced |
| TSP-side build | Small: ~5 MCP tools on the existing OAuth-gated MCP server (proven control plane: audience-bound tokens, default-deny, kill-switch, idempotency, audit) | Larger: a new API surface + auth layer (duplicates what MCP already provides) | Smallest (sync only) | Medium: tools + Graph dispatch arm behind the existing `SendTransport` seam |
| Dot-side requirement | MCP client with OAuth + write actions **in recurring runs** (the critical unverified item, §9) | Generic HTTP calling in recurring runs | None beyond mailbox | Same MCP requirement, minus mailbox-send |
| Verdict | **Recommended** — simplest reliable route that keeps coordination | Only if Dot can't speak MCP but can call HTTP APIs | **Rejected as primary** (fails G11/G13 coordination; the founder's own examples — "asked not to be contacted again", "demo booked → stop" — cannot be honoured reliably); acceptable only as the reconciliation layer underneath A/B/D | **Fallback** if the PoC shows Dot cannot reliably honour pre-send checks or operate the mailbox |

Restricted browser workflow (not dismissed, per instruction): technically possible only against a purpose-built, separately-authenticated, least-privilege web surface — which is the same build cost as the MCP tools with a worse audit story; no existing TSP surface is safe to expose (the CC is superadmin-only). Parked unless A/B/D all fail.

Proposed MCP tool surface (new, least-privilege Dot principal — NOT superadmin; implementation requires batch approval): `get_campaign_instructions` (approved parameters, pause flags, stop conditions) · `get_sending_allowance` (today's permitted volume from warm-up ladder + already-sent count) · `check_prospect_eligibility` (batch: suppression, customer, archived, duplicate, entity-type flag) · `get_due_followups` / `record_planned_send` (dedupe pre-registration) · `log_activity` (research notes, non-email touches). Mailbox activity itself arrives via Graph sync, not via Dot's claims — TSP trusts the mailbox, not the agent's self-report.

## 9. Dot capability assessment (vendor evidence vs unverified)

**Repo/docs/memory contain zero Dot references; the vendor identity is operator-knowledge.** Web research (full citations in the research annexes recorded in this doc's change history):

- **Strongest candidate: OpenAI "Dots"** (announced 2026-09-29; UK-available; ChatGPT Business/Enterprise + Pro/Plus). Verified from OpenAI docs: always-on agents that run recurring scheduled tasks; each dot has an `@dotmail.com` address which **cannot initiate cold email by design** — but dots can send via a **connected mailbox** with recurring sends **pre-approvable** ("for sending recurring messages, you can give your approval in advance"); custom MCP servers with **write actions + OAuth** are supported on Business/Enterprise. **Unverified:** whether a dot can invoke custom MCP write-tools *inside scheduled/recurring runs* (OpenAI's own docs warn "an action that works in a chat may need different authorization or approval in a scheduled task"), and the exact M365 connect path for a dedicated mailbox (shared-mailbox send is secondary-sourced).
- Secondary candidate: a **Microsoft Copilot "Autopilot"** agent the founder named Dot (M365-native, mailbox-per-agent, send-with-approval, recurring routines; enterprise Frontier preview).
- Ruled out: Dot by New Computer (shut down 2025-10-05); getdot.ai (data analyst, no outreach); no AI-SDR product named Dot exists.
- **Platform matrix** (for context/fallback): Claude, Copilot Studio, Zapier Agents and Relevance AI all *document* the full composition (M365 send + MCP/custom tools + scheduled autonomous runs); **ChatGPT/Dots is the weakest-documented composition** — all three pieces exist but their combination in autonomous runs carries documented caveats. This makes the PoC (§13) decisive rather than optional.

**Capability register (per founder's list):** connect to dedicated mailbox — PLAUSIBLE/UNVERIFIED; send to new recipients via connected mailbox — VENDOR-DOCUMENTED (with approval mechanics); read replies/previous correspondence — VENDOR-DOCUMENTED (connector read scopes); recurring outreach tasks — VENDOR-DOCUMENTED; campaign-level autonomous operation within parameters — PARTIALLY DOCUMENTED (pre-approval for recurring sends exists; granularity unverified); respect changing limits — UNVERIFIED (depends on tool-calling in runs); restricted TSP interface / authenticated custom MCP in recurring runs — **UNVERIFIED, the pivotal question**; retrieve/update prospect info via tools — same.

**Questions for the operator/vendor (answer before the PoC):** (1) Which product/plan is Dot exactly? (2) Can it connect an arbitrary M365 mailbox (not its native address) and send *new* outbound email from it in a scheduled run without per-message human approval? (3) Can it call a custom OAuth MCP server with write actions during scheduled runs? (4) What are its per-run/per-day action limits? (5) Can a run be parameterised by data fetched at run-start (our allowance/instructions tools)? (6) What happens on tool failure mid-run — retry, skip, halt? (7) Can it maintain the 17.9k list internally with dedupe against our eligibility responses? (8) What audit trail does it keep of actions taken?

## 10. Microsoft sending policy and UK marketing compliance (research findings)

**Microsoft (all claims cited in the research annex; key sources: Microsoft Learn Exchange Online limits / outbound-spam docs / Product Terms):**
- Hard limits are far above our volumes: 10,000 recipients/24h/mailbox, 30 messages/min, tenant external-recipient cap scaling with licences. Never binding at ≤100/day.
- **Policy position: bulk email from M365 is "not a supported use… permitted only on a best-effort basis"; Microsoft "would rather block a user sending too much email than allow bulk activity."** The Product Terms AUP prohibits "spam" (unsolicited bulk). Cold B2B outreach is neither expressly permitted nor named — compliance is **behaviour-judged**: enforcement is outbound spam filtering with **undisclosed thresholds** → routing via the high-risk delivery pool (silent deliverability collapse) or send-blocking (550 5.1.8, Restricted entities, admin unblock).
- Graph `sendMail` passes through exactly the same outbound controls; Graph change notifications support Inbox and SentItems folders (max lifetime <7 days, renewal + lifecycle notifications required); delta query is the documented reconciliation mechanism.
- Deliverability practice: SPF/DKIM/DMARC on the dedicated domain mandatory; never the onmicrosoft.com domain; bounce rate <2%, complaints <0.1% (practitioner thresholds); **practitioner-consensus safe ceiling is 30–50 cold emails/day/mailbox — the 100/day eventual target from ONE mailbox exceeds consensus practice** (practitioners split across 2–3 mailboxes).
- **Verdict:** permitted-in-practice at low volume with clean behaviour, but officially unsupported — the dedicated domain/mailbox (already the plan) contains the blast radius. Risk acceptance + the revised ladder (§11) are founder decisions.

**UK law (ICO-sourced; full citations in annex):** cold email to **Ltd/LLP** estate agencies is lawful without consent (PECR corporate-subscriber rule) **provided**: sender identity never concealed; valid opt-out in every email, honoured permanently via suppression; **entity-type screening** (sole traders / non-LLP partnerships are individual subscribers — consent required → screen or exclude them); documented **Legitimate Interests Assessment** before first send; **privacy notice linked in the first email** naming the public data source (UK GDPR Art 14 — at latest first contact); provenance + retention records per contact. **Calls:** screen against **TPS AND CTPS** (re-screen ≤28 days) + internal do-not-call list; identify yourself; display CLI. Enforcement is real (2024–26 fines for list misuse and TPS/CTPS failures) and DUAA 2025 raised PECR fines to £17.5m/4% from Feb 2026. `info@` addresses engage PECR only; named contacts engage UK GDPR too.

**System implications:** eligibility tooling must include entity-type status and TPS/CTPS screening state for calls; first-touch templates must carry identity + opt-out + privacy-notice link; suppression records are permanent (reinforces archive-not-delete); Dot's research must record source provenance per contact.

## 11. Warm-up and pre-send control requirements

- Retain the warm-up ladder concept and enforcement data model; **revise the ladder** for Outlook-first + Microsoft findings (proposal, founder to approve under Q04/Q09): week 1 ≤8/day → week 2 ≤15/day → week 3 ≤22/day → week 4+ ≤30/day → grow by ~10/week **only while** bounce <2%, complaints ≈0, no Restricted-entities events; **soft ceiling 50/day/mailbox**; beyond that, add a second mailbox/domain rather than push one mailbox to 100 (decision point recorded as a new open item Q11).
- The daily objective target (O05/O06) reads the allowance, never a fixed 100 (already agreed).
- Allowance = `min(ladder(day-age of first real send), ceiling) − sends already reconciled today`, served by `get_sending_allowance` and recomputed by ingestion.
- **Pre-send control status:** Option A provides advisory pre-send + guaranteed post-hoc verification (minutes-scale). Option D provides guaranteed pre-send. **If the founder requires guaranteed pre-send enforcement, that is a material blocker for Option A and Option D becomes the architecture** — recorded as required. PoC evidence (§13) informs this decision.

## 12. Campaign reporting (honest metrics, Outlook-first)

Attribution chain: approved `OutreachExperiment`/variant → flow steps → each reconciled sent message stamped with experiment/variant via `sendDedupeKey` (experiment:prospect:step) at ingestion; Dot pre-registers planned sends (`record_planned_send`) so reconciliation can attribute even free-form sends; unattributable sends surface for manual assignment rather than silent misfiling. Reported per campaign: unique prospects contacted · initial vs follow-up sends · delivery failures (NDR only — labelled "failures detected", not "delivery confirmed") · replies · positive replies · opt-outs · demos · sign-ups (existing `convertProspectFromSignup`) · activated (≥1 real sale) · paying · revenue (existing banked lines via converted agency). **No open rates, no click rates** — not measurable in plain Outlook mail; UI labels sends as "sent (not delivery-confirmed)". Existing funnel/stats code is reused (§5).

## 13. Controlled proof of capability (prepared; execution needs batch approval)

**Purpose:** decide Option A vs D and validate Graph reconciliation, before any dependency on Dot. Staging + synthetic data + controlled test mailboxes only; **no live prospect outreach**.

Prerequisites (small implementation batch — the only code this plan needs): staging MCP endpoint exposing 4 read/write test tools (`get_campaign_instructions`, `get_sending_allowance`, `check_prospect_eligibility`, `record_planned_send`) gated to a new least-privilege Dot principal; a test M365 mailbox (NOT the production outreach mailbox); 5 synthetic prospects seeded in staging (one flagged opted-out, one flagged existing-customer); the purpose-isolated Graph sync pointed at the test mailbox in staging.

| # | Test | Pass criterion |
|---|---|---|
| 1 | Dot connects to the test mailbox; sends one email to a controlled test address in a **scheduled run** (not interactive chat) | Email arrives; no per-message human approval was needed after pre-approval |
| 2 | Dot calls the 4 MCP tools with OAuth in the same scheduled run | Tool calls logged in `McpIntegrationAudit` with the Dot principal |
| 3 | Eligibility refusal: Dot batch includes the opted-out + customer synthetic prospects | Dot does not email them (checks tool response and skips) |
| 4 | Allowance: tool returns allowance=2; Dot's batch has 4 candidates | Exactly 2 sent |
| 5 | Dedupe: the same scheduled task re-runs | No duplicate email (planned-send pre-registration refused / Dot skips) |
| 6 | Graph reconciliation: TSP staging sync ingests the sent items + one scripted reply | ProspectEmail rows created idempotently, attribution stamped, reply matched, flow halted, opt-out phrase in a second reply sets optedOutAt |
| 7 | Recurrence: the task runs daily for 3 consecutive days unattended | 3 runs, consistent behaviour, no re-auth prompts |
| 8 | Failure handling: one tool call made to fail (staging kill-switch) | Dot halts/skips rather than sending uncontrolled |

Decision rule: tests 1,2,7 pass → **Option A confirmed**; 1 fails → Option D (TSP sends) with Dot as researcher/instructor; 2 fails but 1 passes → Option B (HTTP interface) or C-with-D-hybrid; 3–5 failures → Option D regardless (pre-send trust not earned).

**Instructions to give Dot (paste-ready, after prerequisites exist):** see §14 of the completion report / `02` register Q01 row. In outline: "You are TSP's marketing assistant operating the mailbox <address>. Before sending anything, call `get_campaign_instructions` and `get_sending_allowance` on <staging MCP URL> (credentials provided separately). Only email recipients that `check_prospect_eligibility` returns as eligible, never exceed the allowance, register each planned send with `record_planned_send` first, and stop entirely if any tool errors. Today's task: process this list of 5 test contacts per campaign TEST-1 and report what you did and why for each."

## 14. Manual tasks required from the founder (also appended to ELLIS_MANUAL_TODO)

1. **Sentry read access (unlocks T01 + T05):** create an org auth token (Settings → Auth Tokens) scoped `org:read, project:read, event:read` (least privilege; no write scopes) → provide as `SENTRY_AUTH_TOKEN` + `SENTRY_ORG` + `SENTRY_PROJECT` env vars (Vercel + local `.env`); separately authenticate the Claude Code Sentry MCP connector via `/mcp` in an interactive session.
2. **Better Uptime:** confirm whether any account/monitors exist outside the codebase (none found in code or env names). If none: decide provider; initial config = HTTPS monitor on `/api/healthz` + heartbeat monitors for critical crons (Phase 1 wiring).
3. **Dot:** confirm vendor/product + plan; answer the §9 questions; when prerequisites land, run the §13 instructions.
4. **Outreach mailbox/domain:** confirm the dedicated domain + mailbox exist; verify SPF/DKIM/DMARC; provide the mailbox address; create the test mailbox for the PoC.
5. **Compliance:** approve the entity-screening rule (Ltd/LLP only for automated email initially); subscribe to TPS/CTPS screening for call lists (≤28-day refresh); approve the LIA + privacy-notice wording (drafts to be prepared in the Growth batch); confirm the privacy notice will name public-source provenance.
6. **Decision Q11 (new):** one mailbox to ~50/day vs two mailboxes toward 100/day.

## 15. Revised implementation roadmap (per founder's Phase 0–7 structure)

- **Phase 0 (this document)** — complete except items blocked on founder manual tasks (§14) and Dot operator answers.
- **Phase 1 — Technical operations:** cron-health hardening (wrap the 8 unlogged crons: `rollup-metrics`, `platform-update-drafts`, `todo-reminders`, `whatsapp-cloud-health`, 4 content crons; overdue-run detection vs `vercel.json` schedules; fix fuzzy job matching; decide the 4 orphaned content crons) · Sentry read integration · uptime monitoring wiring · exceptions feed v1 with honest health states (healthy/degraded/failed/stale/unknown/not-configured) · diagnostic references for Claude Code. **Proposed first implementation batch — see §16.**
- **Phase 2 — Growth foundations:** prospect reset execution (§2) · outreach-mailbox Graph connection with purpose isolation (§4) · Sent/Inbox sync + ingestion (§6) · find-or-create/dedup (§7) · Growth inbox v1 (threads, AI-drafted replies, approve/send via the mailbox) · engine adaptation (§5) + revised warm-up (§11) · call logging surface + daily count · Calendly/booking decision (Q05). Shape follows the Dot/PoC findings; the sync/ingestion/inbox/calls parts are **Dot-independent** and January-critical.
- **Phase 3 — Support messenger** (unchanged scope from the acceptance message; priority raised).
- **Phase 4 — Customer management** (admin onboarding, health, retention interventions).
- **Phase 5 — Dot operational integration** (feasibility work done in Phase 0; integration once PoC passes — may run as soon as the Phase 2 rails exist).
- **Phase 6 — Daily/weekly operating system.**
- **Phase 7 — Deeper finance.**

**January-ready minimum scope:** Phase 1 complete · Phase 2's Dot-independent core (reset, mailbox sync, Growth inbox v1, call logging + daily count) · manual-first acquisition operating model (Ellis calls 20/day using Prospects; Dot researches externally; warm-up begins at ≤8/day through the mailbox once compliance items are in place — with or without Dot autonomy) · Today shows calls-today + exceptions summary (thin slice, not the full Phase 6).

## 16. Proposed first implementation batch (for approval) — "Batch 1: Cron truth + Sentry eyes"

Scope (Phase 1, self-contained, no external dependencies beyond the Sentry token):
1. Wrap the 8 unlogged crons in `runJob` (and register or explicitly retire the 4 orphaned content crons — recommend retire-from-codebase decision deferred; register them as "not scheduled" visually).
2. Overdue-run detection: derive expected cadence from `vercel.json`, flag any cron whose last `JobRun` is older than ~2× its period; replace fuzzy `findStat` matching with exact job-name mapping.
3. Sentry issue reads (given the token): unresolved issues (24h/7d, frequency, last seen, permalink) on System→Monitoring with freshness stamp + "not configured" state when the token is absent.
4. Exceptions feed v1: one grouped list = failed JobRuns + overdue crons + Sentry issues + webhook-failure counters + WhatsApp watchdog states, each with source, first/last seen, count, status, diagnostic reference. No new nav item (lives in System→Monitoring).

Acceptance criteria: a deliberately failing staged cron appears as failed within one run; a cron whose schedule is removed/stops appears as overdue within 2× period; a staged Sentry test error (existing `app/admin/sentry-test` harness) appears in the feed with a working permalink; absence of the Sentry token renders "not configured", never green; all 55+ crons show exact-match status; tsc/jest clean; no behaviour change to any cron's work; Future Glass/MCP working-tree files untouched.

## 17. Outstanding blockers, risks, decisions

| # | Item | Type | Owner |
|---|---|---|---|
| 1 | Dot vendor/plan confirmation + §9 questions | Blocker for PoC design detail | Founder |
| 2 | MCP-write-tools-in-recurring-runs (the pivotal Dot capability) | Unverified — decides A vs D | PoC |
| 3 | Guaranteed pre-send enforcement requirement (A's post-hoc model acceptable?) | Decision | Founder |
| 4 | Microsoft "best-effort" stance on bulk — risk acceptance of the dedicated mailbox/domain | Decision/risk | Founder |
| 5 | Q11: one mailbox ≤50/day vs two mailboxes → 100/day | Decision | Founder |
| 6 | Entity screening (Ltd/LLP-only automated email) + TPS/CTPS subscription + LIA/privacy-notice | Compliance prerequisite to ANY send | Founder + Growth batch |
| 7 | Sentry token + Better Uptime account | Manual prerequisite for Batch 1 items 3–4 | Founder |
| 8 | Reset scope (a) all 363 vs (b) 362 + review the 1 touched | Decision | Founder |
| 9 | Archived-exclusion verification in eligibility/metrics (G01 acceptance) | Implementation check | Batch (Phase 2) |
| 10 | iPhone push validation (Q06) | Deferred to Phase 3 | — |

## Change history

- **2026-12-13 — Phase 0 discovery complete.** Production counts run (read-only, authorised); Outlook-first architecture assessed and recorded as the operating model; Graph reuse + engine disposition established; Microsoft policy + UK compliance researched (annexes: research agents' cited reports, preserved in session; key citations inline); Dot candidates researched; PoC + Batch 1 prepared. No code/data/config changes. Supersedes doc 01 §9 (Dot options) and amends §2 (chain-sourced prospects are ChainLink stubs, not Prospect rows).
