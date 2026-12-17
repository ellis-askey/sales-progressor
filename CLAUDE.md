# CLAUDE.md — Sales Progressor

**Persistent context for every Claude Code session in this repo. Read before
acting; re-read at the start of any non-trivial task.**

This file is the lean operative root: the Laws, the approval boundaries, the
multi-tenancy principle, and the index to everything else. It deliberately holds
**rules**, not their history. Rationale, per-Law history and the real
enforcement status live in [`docs/LAWS_REFERENCE.md`](docs/LAWS_REFERENCE.md);
the dated evolution of this file in
[`docs/meta/CLAUDE_CHANGELOG.md`](docs/meta/CLAUDE_CHANGELOG.md).

> **Current product facts live in [`docs/PRODUCT_TRUTH.md`](docs/PRODUCT_TRUTH.md)
> — read it first for any factual question** (pricing, roles, permissions,
> access scopes, business types, surfaces, tech stack, feature flags, launch
> stage), each with a code anchor. Where any inline text here disagrees with
> PRODUCT_TRUTH or the code, **PRODUCT_TRUTH and the code win** — surface the
> contradiction (Law 6), don't rely on older inline text.

---

## Project overview

Sales Progressor is a UK estate agency sales-progression SaaS. It manages
residential property transactions from offer-accepted through exchange to
completion — replacing manual chasing and spreadsheets with structured
milestones, automated reminders, and live visibility for every party.

The primary customer is an estate agency (self-managed or outsourced to a
progression team). The platform is also generalised so independent external
sales-progression businesses can run bounded books, with TSP as platform
operator. Three business types: estate agency, TSP internal, external
progression business. Pricing/tiers/launch stage: PRODUCT_TRUTH §1–2, §9.

---

## Multi-tenancy — the one principle you must never forget

**Customer agency users have `agencyId` set. Internal staff (`sales_progressor`,
`admin`, `superadmin`) have `agencyId = null`.** This is the core model. Agency
data is scoped by `agencyId`; internal staff live outside that scope and reach
transactions via `assignedUserId` (sales_progressor) or cross-agency admin views.

Because internal staff have `agencyId = null`, **ad-hoc inline
`where: { …, agencyId: session.user.agencyId }` ownership guards silently
break for them** — that is why Law 7 requires the access-scope helper. Full
model: PRODUCT_TRUTH §3 + [`lib/security/access-scope.ts`](lib/security/access-scope.ts)
(`getAccessScope` returns five shapes: `agency`, `business`, `assigned`, `all`,
`platform`).

---

## Surfaces (do not mix their shells or tokens)

| Surface | URL | Roles | Shell / brand |
|---|---|---|---|
| Marketing site | `thesalesprogressor.co.uk` | Public | Dark navy + coral, glass cards |
| Agent app | `/agent/*` | `director`, `negotiator` (and internal staff, by visibility mode) | `AgentShell` — iridescent WebGL AppBackground + coral `#FF6B4A` + frosted glass |
| Internal staff | run inside `/agent/*`; `/dashboard` & `/admin` redirect in; file view is `/agent/transactions/[id]` | `admin`, `sales_progressor`, `superadmin` | `AgentShell` light look; `AppShell` is **legacy** (only `app/admin/migrate`) |
| Command Centre | `/command/*` | `superadmin` only | Utilitarian dark, hairline borders, blue accent, no glass; layout inline in `app/command/(protected)/layout.tsx` |
| Buyer/seller portal | `/portal/[token]` | Token visitors | Light, clean, mobile-first |
| Boardwalk suite | `/boardwalk/*`, `/f/[publicId]` | `FormTenantUser` (separate session system, NOT NextAuth) | Boardwalk brand; scoped `.bw-scope` tokens |

Details and the per-surface token sets: PRODUCT_TRUTH §4, §8. `AgentShell` vs
`AppShell` — never mix imports. Command Centre components (`components/command/`)
do not import outside `/command`.

---

## Source-of-truth documents

Read the relevant doc BEFORE writing code on its topic. If a doc and the code
contradict, **surface it — do not silently pick one or change either** without
founder approval.

| Topic | Source of truth |
|---|---|
| **Current product facts** (pricing, roles, scopes, business types, surfaces, stack, flags, launch stage) | [`docs/PRODUCT_TRUTH.md`](docs/PRODUCT_TRUTH.md) — **read first** |
| **Laws — rationale, history, real enforcement status** | [`docs/LAWS_REFERENCE.md`](docs/LAWS_REFERENCE.md) |
| **UI work** | [Authoritative design-system index](docs/design-system/INDEX.md) · Future Glass rules, discovery and acceptance. Follow its workflow before UI work. For Future Glass design and critique, read the [TSP product design skill](.agents/skills/tsp-product-design/SKILL.md). Establish the user’s decision before choosing controls and apply the [product design review](docs/design-system/INDEX.md#product-design-review) before handoff. |
| **Canonical design-system programme** (consolidating the shipped app into one eventual law) | [`docs/design-system/`](docs/design-system/README.md) — HQ `/dev/canonical`. Recommend-don't-decide; no prod migration without sign-off |
| **Component Acceptance Standard** (the permanent definition of done for ANY component/card/composition/page) | `/dev/canonical?view=acceptance` + [`acceptance.ts`](app/dev/components/align/acceptance.ts) (checklist, references the rules — don't duplicate) + [`acceptance-registry.ts`](app/dev/components/align/acceptance-registry.ts) (historical baseline). The [canonical rule index](app/dev/canonical/rules.ts) covers all eleven disciplines |
| Discipline-migration roadmap | [`docs/BUILD_PLAN.md`](docs/BUILD_PLAN.md) |
| Deferred polish backlog | [`docs/POLISH_TBD.md`](docs/POLISH_TBD.md) |
| Current and legacy component references | [`docs/reference/COMPONENT_LIBRARY_CATALOG.md`](docs/reference/COMPONENT_LIBRARY_CATALOG.md) · [`COMPONENT_LIBRARY.md`](docs/reference/COMPONENT_LIBRARY.md) |
| Agent-app internals (glass Lab, portal theme gotcha, z-index, empty states, popups) — read before `/agent/*` work; append new reusable patterns here | [`docs/reference/AGENT_APP_INTERNALS.md`](docs/reference/AGENT_APP_INTERNALS.md) |
| Current baseline tokens | [`docs/reference/DESIGN_TOKENS.md`](docs/reference/DESIGN_TOKENS.md) + [`design/tokens.ts`](design/tokens.ts) |
| Any modal or drawer | [`docs/reference/MODAL_DRAWER_INDEX.md`](docs/reference/MODAL_DRAWER_INDEX.md) → [`MODAL_DRAWER_SYSTEM.md`](docs/reference/MODAL_DRAWER_SYSTEM.md) |
| Any user-facing string | [`docs/reference/VOICE.md`](docs/reference/VOICE.md) |
| Any animation / transition | [`docs/reference/MOTION_GUIDE.md`](docs/reference/MOTION_GUIDE.md) |
| Any hover/focus/active/disabled state | [`docs/reference/HOVER_STATES.md`](docs/reference/HOVER_STATES.md) |
| Before committing / declaring done | [`docs/DEFINITION_OF_DONE.md`](docs/DEFINITION_OF_DONE.md) |
| **How to deliver a completed run** (commit + push to the feature branch + report; NO merge/deploy without explicit approval; external GitHub review happens on the branch first) | [`docs/DEVELOPMENT_WORKFLOW.md`](docs/DEVELOPMENT_WORKFLOW.md) — **standing instruction, 2026-12-13** |
| How to add a screen / primitive / modal / email / migration | [`docs/CONVENTIONS.md`](docs/CONVENTIONS.md) |
| Recurring decisions log (z-index, terminology, env-var conventions) | [`docs/DECISIONS.md`](docs/DECISIONS.md) |
| **Auth / permissions / tenant isolation / ownership checks** (any query touching agency data, any client-supplied ID) | Law 7 + [`lib/security/access-scope.ts`](lib/security/access-scope.ts) + [`docs/reference/AGENT_SECURITY.md`](docs/reference/AGENT_SECURITY.md) |
| **Business / commercial rules** (pricing, who-charges-whom, billing triggers, the locked business rules) | [`docs/PRODUCT_TRUTH.md`](docs/PRODUCT_TRUTH.md) §1–2,§9 + memory `business_rules`, `three_billing_flows` |
| **Client-facing comms** (milestone emails, portal copy, chase) | [`docs/reference/VOICE.md`](docs/reference/VOICE.md) + memory `client_email_streams`. Rendered copy audit matrix (every milestone email across the transaction-type matrix): [`docs/reference/CLIENT_EMAIL_MATRIX.md`](docs/reference/CLIENT_EMAIL_MATRIX.md); the live copy itself is in [`lib/portal-copy.ts`](lib/portal-copy.ts) + [`lib/services/milestone-copy-overrides.ts`](lib/services/milestone-copy-overrides.ts) |
| Milestone engine state machine / weights | `docs/MILESTONES_SPEC_v1.md` · `docs/MILESTONES_WEIGHTS_v1.md` |
| Command Centre product spec | `docs/admin/ADMIN_01_SPEC.md` (+ ADMIN_02–10) |
| Visual design, **un-migrated production pages only** (new UI → Forward UI row) | `docs/VISUAL_DIRECTION.md` |
| Active work / manual ops / tech debt / bugs / test accounts | `docs/active/` · `docs/active/ELLIS_MANUAL_TODO.md` · `docs/active/TODO.md` · `docs/POST_LAUNCH_FIXES.md` · `docs/test-accounts.md` |

---

# Laws

The 22 binding laws. Each states its rule, key exceptions, and how it is
enforced (`[enforced: …]`). **The rationale, history and the *actual* current
enforcement status for every Law are in
[`docs/LAWS_REFERENCE.md`](docs/LAWS_REFERENCE.md) — read it before relying on an
enforcement claim**, because several "enforcement" mechanisms are warn-only,
not-yet-built, or diverged from the code (notably Laws 7, 8, 18, 21).

Laws apply to every session — Claude Code, humans, tooling. If a law needs to
change, amend it via the process in LAWS_REFERENCE → Migration & override
(PR `laws: amend Law X`, founder sign-off). Single-PR emergency override:
`LAWS-OVERRIDE: <n> <reason>` in the commit, logged in `docs/LAW_OVERRIDES.md`.

**Law 1 — Source-of-truth first.** Read the relevant spec before writing code on
a documented system; cite the section in the commit. No spec → surface it and
ask before coding. `[enforced: PR description cites spec, or "no spec — confirmed with founder on <date>"]`

**Law 2 — Verify before claiming done.** `npx tsc --noEmit` clean before commit;
relevant tests pass; never claim "done/shipped" without evidence (PR URL, paths,
test output, screenshots); visual changes need a screenshot. **Stage every file
before commit** (`git add -u` or explicit paths) — never rely on `git mv`
auto-staging. `[enforced: pre-commit tsc; CI tsc+jest]`

**Law 3 — Migrations to staging first.** Apply DB migrations to staging Supabase,
verify, then production — never both at once. Filenames `YYYYMMDDHHMMSS_name`.
`[enforced: CI asserts no prod migration newer than latest staging-applied]`

**Law 4 — Look before you create.** Search before creating a file; extend an
existing component/helper/service rather than duplicate. No new
`components/<domain>/` file for a pattern already in `components/ui/`.
`[enforced: code review + PR checkbox]`

**Law 5 — One concern per PR.** "While I'm here I'll also fix…" is a violation —
file it in `docs/POLISH_TBD.md`. `[enforced: code review]`

**Law 6 — Push back when scope drifts.** If a request contradicts a spec, leaves
the active package, mixes concerns, or hits an unstated edge case, say so in
plain English. Surface contradictions; don't reconcile silently. `[enforced: self-discipline]`

**Law 7 — Multi-tenant safety (non-negotiable).** Every agency-data query filters
by session-derived `agencyId`; verify resource ownership before acting on
client-supplied IDs. Use [`lib/security/access-scope.ts`](lib/security/access-scope.ts):
`scopeTransactionWhere` (lists), `scopeOwnershipWhere` (single-tx guards),
`scopeChaseTaskWhere` / `scopeReminderLogWhere`, `canReadTransaction`. **Never**
write ad-hoc inline `findFirst({ where: { id, agencyId } })` — it breaks for
internal staff (`agencyId = null`). A query with no clear access model is a
tenant-isolation hole. Only exception: `/app/command/*`, which uses `commandDb`
(full-access, no DB isolation; safety is the app-layer superadmin guard) — keep
`commandDb` imports confined to `lib/command/**`, `app/command/**`,
`app/api/command/**`. `[enforced: jest access-scope coverage test in CI for lists; the new-ad-hoc-pattern grep is NOT built — see LAWS_REFERENCE]`

**Law 8 — Command Centre isolation.** Code under `/lib/command/` & `/app/command/`
is superadmin-only. Don't import command internals into agent/dashboard code, or
agent/dashboard business logic into command (genuinely shared utils like
`lib/email.ts`, `lib/prisma.ts` are fine). `[enforced: eslint no-command-import-outside — currently WARN with 312 pre-existing violations; do NOT flip to error without a founder architectural decision — see LAWS_REFERENCE]`

**Law 9 — Brand consistency.** Three logged-in surfaces (agent app, internal
dashboard, Command Centre) with distinct token sets — never mix them. Canonical
table: "Surfaces" above + PRODUCT_TRUTH §4/§8. `[enforced: code review; components/layout/ is the gate]`

**Law 10 — Show raw evidence when stakes are high.** For architecture / role /
schema / anything with compounding cost: quote file content verbatim, run the
real query, show raw output. Interpret after the evidence is on screen.
`[enforced: self-discipline]`

**Law 11 — Ask when unclear.** Undocumented decision needed → pause, state it in
plain English, offer 2–3 options with pros/cons, wait. Don't guess or bury a
fabricated decision in a commit. `[enforced: self-discipline]`

**Law 12 — Definition of Done.** Check every commit/component against
[`docs/DEFINITION_OF_DONE.md`](docs/DEFINITION_OF_DONE.md): hover/focus/active/
disabled states; voice pass; canonical modal pattern; CSS-token change → update
[`design/tokens.ts`](design/tokens.ts); loading/empty/error/first-time states.
`[enforced: PR DoD checklist + code review]`

**Law 13 — Never half-build.** No dead controls, no-op links, `disabled`
"coming soon" placeholders, or dashed-border boxes. Every element works against
live data OR a typed mock service in [`lib/services/`](lib/services/) returning
production-shaped data, marked `// lands: <phase/date>`. The seam is always real.
`[enforced: code review; forbidden-pattern grep NOT built — list in LAWS_REFERENCE]`

**Law 14 — Reuse and register shared UI contracts.** Follow the [design-system index](docs/design-system/INDEX.md). Follow its definition of done for every UI change. Align edited hand-rolled UI in the same change. Reuse the approved source and variant. Register reusable components, interaction contracts and meaningful application cards. Ordinary semantic markup and unique composition structure may stay local. Document unsuitable candidates before proposing additions. Preserve Current and authorised exceptions.

**Law 15 — Scripts must justify.** Every new `scripts/` file needs a
[`docs/SCRIPTS_REGISTRY.md`](docs/SCRIPTS_REGISTRY.md) entry (purpose, lifetime,
author, date, deletion criteria) and must pass "could this be a feature/admin
action/npm script/test instead?" One-shot → deletion ticket at commit time.
`[enforced: pre-commit Check 3, warn-only]`

**Law 16 — No bulk rewrites.** No find/replace across files, `sed` sweeps,
codemods, or regex mass-renames. Hand-roll one consumer per PR. Exception: a
single IDE rename-symbol scoped to one symbol, visually reviewed. `[enforced: self-discipline + Law 5]`

**Law 17 — Behavioural baseline before remediation.** Before any BUILD_PLAN
Phase-3 surface remediation, capture the baseline (routes, actions, handlers,
side-effects, desktop+mobile screenshots) and ensure an E2E happy-path test
exists (write it first if not). Re-capture after; unexplained diffs are
regressions. `[enforced: Phase-3 PR template requires baseline link]`

**Law 18 — Rendered and behavioural regression.** CI runs TypeScript, Jest, safeguard lint and the focused database-free Canonical browser pilot. The [design-system index](docs/design-system/INDEX.md) identifies runnable checks and manual obligations. Expand coverage on reconciled Future Glass surfaces. Signed-in parity, visual comparison and assistive-technology evidence require the applicable independent verification.

**Law 19 — Grandfather generously.** If a bespoke pattern can't migrate to a
canonical primitive without behavioural risk, mark it `outlier-grandfathered` in
the catalog + file a POLISH_TBD `decision: deferred`, and move on. "Can't safely
migrate" is a valid final answer. Reviewed quarterly. `[enforced: self-discipline]`

**Law 20 — No hard-coded demo data.** No seeded customer/agency names or demo
addresses in user-facing copy (outside `scripts/seed-*`, `__tests__/`, `e2e/`).
Use interpolation: `{address}`, `{name}`, `{firstName}`. `[enforced: code review; grep NOT built]`

**Law 21 — Voice gate on user-facing strings.** Pass
[`docs/reference/VOICE.md`](docs/reference/VOICE.md): no em-dashes in prose; no
exclamation marks in client copy; no system self-references ("the system/the
platform/automatically" → "we'll"); no hedging; "sale" not "round"; no titles
(Mr./Mrs.) in rendered names; no technical codes/enums surfaced; "remove" not
"delete". `[enforced: pre-commit em-dash grep (warn-only); rest code review]`

**Law 22 — One canonical component library.** Start with the [authoritative design-system index](docs/design-system/INDEX.md). Use `/dev/canonical` for rendered review and register the same implementations that the app renders. Generic design skills, including Impeccable, are advisory and must follow this project's authority and approval workflow. Do not create parallel governing DESIGN.md or PRODUCT.md files. The established shared code remains authoritative. Keep Align for historical specimens and approval evidence. New development prototypes outside these established references must have a logged purpose and deletion trigger, like Law 15. Remove them once the idea ships or is dropped. `[enforced: code review, registry tests and scoped pull-request reconciliation check]`

---

**Canonical registration.** Register reusable components and variants in shared
library categories. Register actual application cards and panels in the relevant
page composition section. Keep full-workspace previews in dedicated development
review routes. When independent presentation would require a production
refactor, record the boundary before proposing the extraction.

# Hard rules — absolute (no override mechanism)

- Never commit `.env` or any file containing secrets.
- Never auto-publish to social platforms without per-post user confirmation.
- Never delete user data without explicit confirmation; default to anonymisation.
- Never add a third-party integration without surfacing it in
  [`docs/active/ELLIS_MANUAL_TODO.md`](docs/active/ELLIS_MANUAL_TODO.md) (env
  vars, signup, DPA).
- Never bypass the multi-tenancy model (Law 7).
- Never mark something "done" unverified (Law 2).
- Never invent brand colours, fonts, or logo assets — extract from the codebase
  or pause and ask.
- Never ship migrations to production without staging verification first (Law 3).

---

# UI preservation — production UI is the primary visual reference

Default stance: **preserve, don't standardise.** The shipped production UI is the
result of months of deliberate decisions and is the primary visual reference for
un-migrated pages. The design docs support un-migrated pages; they are not
permission to replace a working design. A screen is not "wrong" merely because it
predates them or uses a legacy class. This stance amends no Law.

1. Preserve existing visual treatments unless the founder requests a change; in
   doubt, match what ships.
2. Legacy / non-canonical is not a reason to migrate. Bespoke modals,
   `agent-glass` cards, hand-rolled buttons stay as-is unless migration is
   explicitly approved.
3. **No global visual changes without explicit, specific approval** — no app-wide
   change to buttons/cards/modals/drawers/type/spacing/colour/shadow/radius/
   motion, no migration or redesign, without founder sign-off on that change
   (a sweep also violates Law 16).
4. New in-place tweaks to un-migrated pages follow the nearest shipping pattern.
   **New pages and approved Future Glass redesigns follow the
   [authoritative Future Glass design system](docs/design-system/INDEX.md)**.
5. Scoped changes stay scoped — don't re-token or "tidy" adjacent code (Law 5).
6. Flag visual-regression risk before implementing — name what would change first.
7. Impeccable is advisory on shipped production UI — a quality check, not a
   redesign trigger. A craft-floor rule conflicting with a deliberate brand
   decision (e.g. the coral card accent) is an intentional exception.
8. Preserve behaviour — application logic is not changed as part of visual work
   unless separately approved.

**Forward-UI carve-out (2026-11-02, founder-approved).** This stance protects the
functionality of *everything* and the appearance of *un-migrated production
pages*. It does **not** constrain the forward visual language: new UI and
approved redesigns follow the [authoritative design-system index](docs/design-system/INDEX.md). A production page's appearance
changes only when individually approved for migration. **Protected foundations**
(no regression without sign-off): the `/dev/updates-glass` prototype, the
slab-lens material (`components/liquid/LiquidLens.tsx`), the spring physics
(`components/liquid/lib/spring.ts`), and the TSP coral accent.

**Quality bar for new & approved UI (2026-11-07, founder-approved)** — target is
Apple-grade clarity (first-party macOS/iOS craft, not generic SaaS). Governs
`/dev` prototypes, new surfaces, approved redesigns; raises execution standard,
does not relax preservation of shipped pages, never licenses logic/permissions/
data changes:
1. Clean through craft, not emptiness. "Too generic / too safe" is a defect, like
   "too busy". Answer timidity with more considered type/space/material/
   hierarchy/motion, not minimalism.
2. Discoverable — affordances obvious; nothing important hidden behind a hover.
3. Light and dark are both first-class — design and verify both as peers; a
   single-theme surface is a justified exception, not a default.
4. Compose before you assemble — decide the whole-screen composition before
   choosing controls.
5. Reject the mediocre first attempt — for substantial UI, explore 2–3 rendered
   directions and discard the weak ones before refining.

**Latitude:** `/dev` prototypes — full autonomy, but throwaway + logged (Law 22).
Approved Future Glass design scope — build-then-react (take the ambitious version to a rendered
state across both themes, then review). Shipped un-migrated pages — ask first
only before changing *appearance*; functionality/logic/permissions/data stay
protected everywhere, always.

**Component Acceptance Standard — mandatory for ALL UI work (2026-12-07, founder-approved).**
The permanent definition of done is presented at `/dev/canonical?view=acceptance`
([`acceptance.ts`](app/dev/components/align/acceptance.ts) +
[`acceptance-registry.ts`](app/dev/components/align/acceptance-registry.ts)); it
**references** the rules in [`standards.ts`](app/dev/components/align/standards.ts)
— never copy rule values into other files. Every UI session must:
(1) consult the applicable Canonical design rules; (2) identify + reuse existing
approved canonical components (don't hand-roll a substitute that exists); (3)
investigate all applicable functional + visual states; (4) implement; (5) verify
**recursive** canonical compliance (a parent isn't signed off while any dependency
is unapproved/unverified, barring a documented exception); (6) complete the
applicable acceptance checks; (7) record **genuine** verification results +
evidence kind (tsc alone proves none of visual/responsive/interaction/a11y/
functional/canonical — don't claim browser/interaction testing not performed);
(8) update the approved library + coverage/registry records; (9) report unresolved
failures + limitations honestly; (10) request **visual approval** or **final
sign-off** only when appropriate — **never approve on the founder's behalf**, and
keep the lifecycle stages distinct (visually approved ≠ signed off). When a rule is
wrong, amend it centrally (LAWS/standards) + invalidate only the affected
verifications — never a silent local exception. Enforce via shared code, tokens,
the `<Compliant>` checker + lint wherever reliable; everything else is manual and
must be recorded as such. Applies to all subsequent UI work, not just Future Glass.

Before final acceptance of every redesigned Future Glass page, walk its reusable
UI dependency tree, verify each canonical implementation and variant, and link
existing registrations before adding any missing entries. Reconcile the rules
and acceptance checklist. Register complete cards independently in their page-specific
Canonical composition section using the application renderers with safe fixtures or
data adapters. Do not bulk-import historical specimens or register a full page as a substitute. Compare rendered application and specimen states at
matching widths and themes. Track the dependencies, evidence and any open
verification, including live mutations and assistive technology. A visual
approval does not close a functional or accessibility check. Record page and specimen
evidence in [the Canonical acceptance ledger](app/dev/canonical/acceptance-ledger.ts).
Keep historical Align approval, Canonical registration, functional acceptance and
release readiness separate. Close only requirements supported by recorded evidence.
Record exact accepted exceptions and preserve previous approvals on the original revision.

---

## Future Glass presentation coexistence

While Future Glass is under account-gated review, keep the Current presentation as the legacy implementation. Future Glass may use separate strings, components and feedback. Both modes use the same operational services and security rules. Record the corresponding presentations in the acceptance registry. After the founder approves the wider release, make Future Glass the default in a controlled migration with rollback and retire the superseded presentation and gate as a separate step.

## Connected services

Integration list and live/pending status: PRODUCT_TRUTH §7 (Supabase, Anthropic
Claude, SendGrid, Vercel, Land Registry, EPC, Replicate, PostHog, Upstash,
Stripe, OpenAI). When adding an integration, surface setup steps in
[`docs/active/ELLIS_MANUAL_TODO.md`](docs/active/ELLIS_MANUAL_TODO.md).

---

## How to respond

For every PR or significant change: **What I did** (plain English) · **Files
changed** (one line each) · **Tests run** (`tsc`, test commands, migration
verification) · **What you need to do** (manual steps — also add to
`docs/active/ELLIS_MANUAL_TODO.md`) · **Risks** (honest, not reassurance) ·
**Next step** (one action).

Routine read-only operations: keep the response minimal. Multi-PR autonomous
runs: one line per PR; full checkpoint only at hard pauses.

**Communication style:** plain English over jargon; specific over vague
("added agencyId check on `app/api/chains/route.ts:42`" beats "added auth");
honest over reassuring; direct over hedged; brief by default, detailed when
stakes are high (production data, security, billing).

**Anti-drift:** re-read this file and the active package scope on any non-trivial
task; quote the relevant Law in commit messages; file temptations as POLISH_TBD
(Law 5); surface contradictions, don't reconcile (Law 6); hard pauses are
mandatory; show raw evidence (Law 10); check the canonical discovery index before
creating UI (Law 14); respect the grandfather rule (Law 19).

If you change architecture, file structure, the role model, or the Laws, propose
an update to this file in the same PR (Laws via the amendment process). A stale
CLAUDE.md is worse than none.

### Future Glass operational feedback

Use the shared top-navigation feedback for applicable saves, updates, creations and confirmations. Verify acknowledgement and pending state, success after the authoritative result, actionable errors, reduced motion and a single accessible announcement. Verify the same experience when an action comes from a drawer or nested modal, using the shared shell and overlay integration. Record the outcome in Component Acceptance.
