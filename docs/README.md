# Sales Progressor — docs index

Where to find what. If you can't find something here, check git log — older arcs may have been folded into `done/<arc>/`.

---

## Bootstrap

- [`../CLAUDE.md`](../CLAUDE.md) — every session reads this first. Role architecture, multi-tenancy model, hard rules.
- [`PRODUCT_TRUTH.md`](PRODUCT_TRUTH.md) — the single authoritative source for current product facts (pricing, roles, access scopes, business types, surfaces, stack, flags, launch stage). Read first for any factual question.
- [`../README.md`](../README.md) — GitHub front page.

---

## Canonical specs (top of `docs/`)

Long-life specs that ongoing work refers to. Don't move these — they're referenced by CLAUDE.md and (in some cases) by code.

- [`MILESTONES_SPEC_v1.md`](MILESTONES_SPEC_v1.md) — canonical milestone engine state machine.
- [`MILESTONES_WEIGHTS_v1.md`](MILESTONES_WEIGHTS_v1.md) — weights + blocksExchange gating.
- [`VISUAL_DIRECTION.md`](VISUAL_DIRECTION.md) — agent app aesthetic direction (Apple-like, warm cream + coral, glass).
- [`ANIMATION_STANDARDS.md`](ANIMATION_STANDARDS.md) — small reference; the larger version lives in [`polish-pass/ANIMATION_STANDARDS.md`](polish-pass/ANIMATION_STANDARDS.md) and is code-referenced.
- [`MANUAL_TASKS.md`](MANUAL_TASKS.md) — Supabase RLS / credentials setup. Code-referenced by `lib/prisma-rls.ts`.
- [`POST_LAUNCH_FIXES.md`](POST_LAUNCH_FIXES.md) — bug log. Code-referenced by `app/agent/polish/analytics/page.tsx`.
- [`test-accounts.md`](test-accounts.md) — test account seed data.

---

## `active/` — open plans + ongoing ops

Anything currently being built, or a checklist that gets ticked off over time.

- [`active/business-os/`](active/business-os/) — **TSP Business Operating System** (software-first from Jan 2027). Three-document project record: [`00-MASTER-SPEC.md`](active/business-os/00-MASTER-SPEC.md) (authoritative requirements + decision register), [`01-EXISTING-STATE-AUDIT.md`](active/business-os/01-EXISTING-STATE-AUDIT.md) (evidence-based audit + gap analysis), [`02-TRACEABILITY-REGISTER.md`](active/business-os/02-TRACEABILITY-REGISTER.md) (living implementation/verification/acceptance tracker), [`03-PHASE0-DISCOVERY.md`](active/business-os/03-PHASE0-DISCOVERY.md) (Phase 0: Outlook-first outreach architecture, Dot feasibility, prod counts, compliance), [`04-BATCH1-CRON-SENTRY.md`](active/business-os/04-BATCH1-CRON-SENTRY.md) (Batch 1: cron truth, Sentry read, exceptions feed v1), [`05-BATCH2-RESET-MAILBOX.md`](active/business-os/05-BATCH2-RESET-MAILBOX.md) (Batch 2: Option D architecture decision, guarded prospect reset, outreach-mailbox foundations, dispatch-safeguard spec), [`06-BATCH3-RESEARCH-RECONCILIATION.md`](active/business-os/06-BATCH3-RESEARCH-RECONCILIATION.md) (Batch 3: Dot research intake, production reset plan + checksum, Microsoft RBAC/immutable-id findings, Growth re-sequencing), [`07-SUPPORT-MESSENGER-DESIGN.md`](active/business-os/07-SUPPORT-MESSENGER-DESIGN.md) (support messenger design), [`08-BATCH4-DISPATCH-MONITORING-SUPPORT.md`](active/business-os/08-BATCH4-DISPATCH-MONITORING-SUPPORT.md) (Batch 4: production reset EXECUTED, Better Stack/Sentry-read monitoring, Option-D Graph dispatch + Growth inbox, Support M1), [`09-BATCH5-CORRECTIONS-RELEASE-M2.md`](active/business-os/09-BATCH5-CORRECTIONS-RELEASE-M2.md) (Batch 5: G01 accepted, dispatch correctness corrections, release-candidate manifest + staging-first procedure, Support M2, M3 + Daily Operations proposals), [`10-COMPLIANCE-OUTREACH.md`](active/business-os/10-COMPLIANCE-OUTREACH.md) (outreach compliance pack: policy audit, LIA draft, proposed privacy wording, manual TPS/CTPS procedure — drafts, nothing published), [`11-OUTLOOK-ACTIVATION-RUNBOOK.md`](active/business-os/11-OUTLOOK-ACTIVATION-RUNBOOK.md) (prepared Graph/Outlook activation procedure incl. Sent-Items reconciliation verification — not executed), [`12-BATCH6-RELEASE-M3-REPLIES-DAILYOPS.md`](active/business-os/12-BATCH6-RELEASE-M3-REPLIES-DAILYOPS.md) (Batch 6: first staging release `906a53de`, Support M3, Growth inbox replies, Daily Operations), [`13-BATCH7-VERIFICATION-M4-CANDIDATE.md`](active/business-os/13-BATCH7-VERIFICATION-M4-CANDIDATE.md) (Batch 7: browser verification of the local features, Support M4, consolidated 7C candidate + production cherry-pick manifest). Evolves `active/admin-workspace/` and the CC business-ops slice.
- [`active/ELLIS_MANUAL_TODO.md`](active/ELLIS_MANUAL_TODO.md) — founder ops checklist (env vars, DPAs, decisions, blockers).
- [`active/TODO.md`](active/TODO.md) — technical debt + future-sprint items.
- [`active/portal-document-sharing-spec.md`](active/portal-document-sharing-spec.md) — Documents tab on portal — upload, categorise, notify.
- [`active/drawers-modals/`](active/drawers-modals/) — drawer/modal standardisation audit.
  - [`audit.md`](active/drawers-modals/audit.md) — every drawer + modal in the agent app.
  - Locked design system relocated to [`reference/MODAL_DRAWER_SYSTEM.md`](reference/MODAL_DRAWER_SYSTEM.md) (2026-06-07).

---

## `done/` — shipped work, by feature/arc

Historical record of completed arcs. Each folder holds all docs from that arc together (spec → audit → completion report).

- [`done/claim-polish-arc.md`](done/claim-polish-arc.md) — claim flow polish + bg + chain-add toast (shipped 2026-05-21).
- [`done/milestone-engine-v5-diagnosis.md`](done/milestone-engine-v5-diagnosis.md) — milestone engine v5 audit + 12 fixes.
- [`done/toast-system-build-log.md`](done/toast-system-build-log.md) — `useAgentToast` build log.
- [`done/copy-audit-overlays.md`](done/copy-audit-overlays.md) — overlay voice/phrasing audit (2026-05-19).
- [`done/hub-analytics-audit.md`](done/hub-analytics-audit.md) — Hub + Analytics Phase 0 audit.
- [`done/agent-pages-audit.md`](done/agent-pages-audit.md) — Work Queue / To-Do / Solicitors Phase 0 audit.
- [`done/email-arc/`](done/email-arc/) — chain notification email arc.
- [`done/new-sale-flow-v2/`](done/new-sale-flow-v2/) — new sale creation flow v2 (spec + 2 redesign plans + build plan + completion report).
- [`done/dashboard-rebuild/`](done/dashboard-rebuild/) — internal-staff dashboard rebuild (discovery + walkthrough + arc-completion).
- [`done/role-coverage/`](done/role-coverage/) — role-coverage arc (10 per-page audits + completion report + 3 ROLE_*.md prereq audits).
- [`done/withdrawal-cascade/`](done/withdrawal-cascade/) — withdrawal cascade fixes (stages 1+2).
- [`done/refresh-reports/`](done/refresh-reports/) — page-refresh shipped reports (analytics, completions, reminders, my-files).
- [`done/mobile-stages/`](done/mobile-stages/) — mobile responsive arc (3 stages + audit + screenshots/).
- [`done/retention-emails/`](done/retention-emails/) — retention email system (phase 0 + implementation).
- [`done/package-d/`](done/package-d/) — outsourced workflow build (shipped 2026-05-03; the access-scope helper at `lib/security/access-scope.ts`).
  - [`scope.md`](done/package-d/scope.md) — build spec.
  - [`outsourced-workflow-audit.md`](done/package-d/outsourced-workflow-audit.md) — current-state audit.

---

## `reference/` — always-live guides

Background docs that inform decisions but aren't themselves changing.

- [`reference/MARKETING_GROUNDING_SNAPSHOT.md`](reference/MARKETING_GROUNDING_SNAPSHOT.md) — **dated marketing-grounding snapshot** (not the authority; some facts are stale). For current product facts use [`PRODUCT_TRUTH.md`](PRODUCT_TRUTH.md) at the top of `docs/`.
- [`reference/MARKETING_BRIEF.md`](reference/MARKETING_BRIEF.md) — marketing site brief.
- [`reference/DATA_PROCESSING_OVERVIEW.md`](reference/DATA_PROCESSING_OVERVIEW.md) — personal-data inventory.
- [`reference/AGENT_SECURITY.md`](reference/AGENT_SECURITY.md) — agency data isolation rules.
- [`reference/OPEN_QUESTIONS.md`](reference/OPEN_QUESTIONS.md) — design decisions log.
- [`reference/DESIGN_REVIEW.md`](reference/DESIGN_REVIEW.md) — Apple HIG audit (historical).
- [`reference/FUTURE_FEATURES.md`](reference/FUTURE_FEATURES.md) — aspirational only; not source of truth.
- [`reference/milestone-list.md`](reference/milestone-list.md) — milestone enumeration.

---

## Topic folders (unchanged — heavy inter-doc cross-references, sometimes code-coupled)

- [`admin/`](admin/) — Command Centre product spec (ADMIN_01–10 + discovery prompt).
- [`audits/`](audits/) — standalone investigation reports (chain-system, overlays, claim-flow proposals).
- [`chain-feature/`](chain-feature/) — 10-part chain reference series (overview → claim-flow → stability guarantees).
- [`chase-generation/`](chase-generation/) — Chase AI corpus (VOICE_CORPUS, MILESTONE_GLOSSARY, CHANGELOG). `MILESTONE_GLOSSARY.md` is parsed at runtime by `lib/chase/milestone-glossary.ts`.
- [`help/`](help/) — help system + raw discovery notes.
- [`milestone-email-matrix/`](milestone-email-matrix/) — milestone × email-template matrix index.
- [`polish-pass/`](polish-pass/) — page-by-page polish workflow + inventory. Several files code-referenced.

---

## `meta/` — housekeeping

Build-time prompts, legacy archive, changelog entries. Low-traffic.

- `meta/cc-prompt-*.md` — retired Claude Code build prompts.
- `meta/product-strategy-notes.md` — historical strategy thinking.
- `meta/cleanup-2026-05-07.md` — earlier cleanup record.
- `meta/pre-launch-checklist.md`, `meta/style-claude-code-prompt.md`, `meta/copy-of-jonos-claude-md.md` — archived references.
