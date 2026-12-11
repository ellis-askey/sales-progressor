> Active UI instructions and CI scope are indexed in [Design-system authority](design-system/INDEX.md). The original rationale below is retained for historical context where it predates the current laws.

# Laws — rationale, history & enforcement status

Companion to the operative Laws in [`../CLAUDE.md`](../CLAUDE.md). The root file
states each Law's **rule, key exceptions and enforcement tag** (that is the
binding, always-loaded text). This file preserves the **why, the history, and
the current real enforcement status** — read it when you need the reasoning
behind a Law or want to know what actually runs. It is retrieved, not
auto-loaded.

**Enforcement reality (measured 2026-12-05), read this first — it corrects
older claims in prior governance text:**

- **CI** (`.github/workflows/ci.yml`) runs on every push/PR to `master`/`staging`:
  `tsc --noEmit` + the full `jest` suite (which includes the Law 7 access-scope
  coverage test and tenant-isolation suites). CI does **not** run ESLint or
  Playwright.
- **Pre-commit** (`scripts/hooks/pre-commit`) IS version-controlled and
  installed at `.git/hooks/pre-commit`. (The earlier "hooks are not
  version-controlled / a fresh clone may have none" statement is **false** as of
  this date — `scripts/hooks/install.sh` copies the tracked hook in.) It runs 6
  checks on **staged** files. Checks 4 (naive-name-split) and 5 (focus-ring)
  hard-block always. Checks 1–3 and 6 are **warn-only**; their comment says they
  flip to blocking on 2026-07-15, but that flip never happened — they still
  require `PHASE5_ENFORCE=1`, which is unset. So in practice four of the six
  checks warn and do not block.
- **ESLint custom rules** (`eslint-rules/`, wired in `.eslintrc.js`):
  `no-naive-name-split` (error), `no-admin-audit-mutation` (error, append-only
  AdminAuditLog guard — undocumented in the Laws until now), and
  `no-command-import-outside` (**warn**). ESLint is **not** in CI, so these only
  bite on staged files via the pre-commit AST check (name-split) or when run
  manually. Tree-wide counts as of this date: `no-command-import-outside` 312
  hits across 187 files (established architecture — see Law 8),
  `no-naive-name-split` 8 (6 in `/dev`, 1 false positive on a date label, 1
  genuine in `components/arc/chat-thread/chat-thread.tsx`).

---

## Law 1 — Source-of-truth first

**Why:** writing code against a documented system without reading the spec is how
the code and the spec silently diverge. Citing the section in the commit proves
the spec was read and gives the next reader a trail.

## Law 2 — Verify before claiming done

**Why / history:** the "stage every file before commit" clause exists because on
2026-05-21, during the docs reorg, `git mv` moves landed in one commit while the
content edits (sed sweeps, AGENTS.md updates) were left unstaged — the worst
possible state for a revert, needing a follow-up fix commit. `git add -u` or
explicit paths before every commit prevents the half-state.

## Law 3 — Migrations to staging first

**Why:** staging (`etidawkbqctarmsdjoxp`) is the blast-radius test for schema
changes before production (`gmkfustgwipgihpmpjpr`). Applying to both at once
removes the safety gap. CI asserts no unapplied prod migration is newer than the
latest staging-applied one.

## Law 4 — Look before you create

**Why:** duplication is the root of most drift. Two components that do the same
thing diverge the moment one is edited. Extend the existing one.

## Law 5 — One concern per PR

**Why:** "while I'm here I'll also fix…" is how scope creep and un-reviewable
diffs happen. A temptation filed in `docs/POLISH_TBD.md` is not lost; a smuggled
change is.

## Law 6 — Push back when scope drifts

**Why:** silently reconciling a contradiction buries a decision the founder
should make. Surfacing it is cheaper than unwinding a wrong guess.

## Law 7 — Multi-tenant safety

**History:** the access-scope helper (`lib/security/access-scope.ts`) shipped as
Package D (2026-05-03) and has evolved — external-business `business` scope
(2026-09-30), founder `platform` scope (2026-10-19). It now returns five shapes
(`agency`, `business`, `assigned`, `all`, `platform`).

**Why the ad-hoc-inline ban:** `where: { id, agencyId: session.user.agencyId }`
used as an ownership guard silently returns nothing for internal staff, whose
`agencyId` is `null`. That both breaks internal-staff features and, worse, can
read as "not found" rather than "not permitted". The helper encodes the correct
model for all five scopes in one place.

**Enforcement status & the known gap:** the jest access-scope coverage test (in
CI) asserts every *list* endpoint goes through the helper. The pre-commit grep
for *new* ad-hoc `findFirst({ where: { …, agencyId } })` patterns described in
older text was **never implemented**. A tree scan on 2026-12-05 found ~90
`agencyId: session.user.agencyId` sites; the large majority are legitimate
(writing the agency's own id onto a new row, or agency-only settings lists where
session-agency filtering IS the access model). A blanket rule would be mostly
false positives — see the audit's SAFEGUARD-1 note for the narrow, dangerous
subset (single-resource ownership guards on internal-staff-reachable routes)
that is the real target. Building any such rule requires separate approval.

**Command exception:** `/app/command/*` uses `commandDb` — a full-access Prisma
client with **no** database-level isolation (no RLS, no superadmin DB context).
Its safety is the app-layer superadmin guard on every Command Centre route, not
the client. Hence `commandDb` imports are confined to `lib/command/**`,
`app/command/**`, `app/api/command/**`.

## Law 8 — Command Centre isolation

**Enforcement status (important divergence):** the ESLint rule
`no-command-import-outside` exists but runs at **warn**, and a tree scan found
**312 violations across 187 files** (103 in `components/`, 67 in `app/`, 17 in
`lib/`), concentrated in agency-facing server actions (`app/actions/agency-*`,
`brand*`) and components. This is not accidental leakage at that scale — it
indicates the real module boundary differs from the documented one. The rule
**cannot be flipped to error** without a founder decision on whether to redraw
the boundary (amend the Law) or treat it as debt to repay. Do not "fix" the 187
files unilaterally; surface the discrepancy.

## Law 9 — Brand consistency

**Why:** three logged-in visual surfaces (agent app, internal dashboard, Command
Centre) with deliberately different token sets. Mixing them is a visible brand
defect. The single canonical surface/brand table lives in `CLAUDE.md`
("Surfaces") and PRODUCT_TRUTH §4/§8.

## Law 10 — Show raw evidence when stakes are high

**History:** added because two earlier sessions made confident architectural
claims (roles, schema) that turned out wrong. For high-stakes questions, quote
file content verbatim and show real query output before interpreting.

## Law 11 — Ask when unclear

**Why:** a fabricated decision buried in a commit is far more expensive to undo
than a 30-second pause to ask. Offer 2–3 options with trade-offs.

## Law 12 — Definition of Done

Full checklist: [`DEFINITION_OF_DONE.md`](DEFINITION_OF_DONE.md). Covers
hover/focus/active/disabled states, voice pass, canonical modal pattern, token
sync, and loading/empty/error/first-time states.

## Law 13 — Never half-build

**Why:** the half-built dashed-box "coming soon" pattern is the single biggest
reason features feel less complete than they should. The rule: every element
either works against live data OR against a typed mock service in
`lib/services/` returning production-shaped data, marked `// lands: <phase/date>`.
The seam is always real; only the data source may be deferred. Forbidden
patterns the (unbuilt) grep would target: `onClick={() => {}}`,
`onClick={() => undefined}`, `// TODO: wire up`, `// TODO: implement`, `disabled`
paired with `title="Coming soon"`.

## Law 14 — Reuse and register shared UI contracts

**2026-11-02 amendment (founder-approved), full text:** the closed catalogue
governs the **current production** system. Work in `components/liquid/**` and
`app/dev/**` is the **forward Liquid Glass** system, catalogued in
`docs/reference/design-system/INVENTORY.md` instead of the closed catalog.
Approved components are the default, not a creative ceiling — a genuinely better
component enters the laboratory (`/dev/design-system`), is verified, and is
promoted on founder review. The pre-commit hook excludes `components/liquid/**`.
This governs visuals only; it never licenses changes to functionality, logic,
permissions, workflows or data.

**Enforcement status:** held by code review against the catalog. The pre-commit
hook that would check new `components/<domain>/` files against the catalog's
"to-extract" list is **not implemented**.

## Law 15 — Scripts must justify

**History:** the `scripts/` directory grew to 155 files, mostly one-off
band-aids never cleaned up — "the basement where bugs hide". Target post-Phase-4:
≤15 files (currently ~111 active + ~144 archived; see the audit's Phase 3
inventory before acting — do not archive to hit a number). Enforcement: the
pre-commit Check 3 fails (warn-only) if a new `scripts/` file lacks a
`SCRIPTS_REGISTRY.md` entry.

## Law 16 — No bulk rewrites

**Why:** reversibility per file is a feature. A `sed` sweep or codemod is, by
Law 5, many concerns at once and un-reviewable. Exception: a single IDE
rename-symbol scoped to one symbol, visually reviewed before commit.

## Law 17 — Behavioural baseline before remediation

**Why:** you cannot detect a regression you never measured. Before any BUILD_PLAN
Phase 3 surface remediation, capture every route/action/handler/side-effect and
desktop+mobile screenshots, and ensure an E2E happy-path test exists (write it
first if not). Re-capture after; unexplained diffs are regressions.

## Law 18 — Rendered and behavioural regression

The current CI scope includes the database-free Canonical browser pilot. See [runnable checks](../app/dev/canonical/automated-checks.ts). The following rationale predates that pilot.

**Enforcement reality:** of the three layers, only layer 3 (multi-tenant jest
suite) plus `tsc` actually run in CI. Layers 1–2 (Playwright visual +
behavioural) need a running app + DB and are **run manually** — specs exist in
`e2e/gallery-*.spec.ts` and `e2e/surface-*.spec.ts`. Merges are not auto-blocked
on a visual diff; visual changes are gated by Law 2 (screenshot evidence) plus a
manual spec run.

## Law 19 — Grandfather generously

**Why:** forced migrations break things. When a bespoke pattern can't move to a
canonical primitive without behavioural risk, mark it `outlier-grandfathered` in
the catalog + file a POLISH_TBD `decision: deferred`. "Can't safely migrate" is a
valid final answer. This is the safety valve against the rewrite trap.

## Law 20 — No hard-coded demo data

**Why:** seeded names/agencies/addresses leaking into user-facing copy is a
professionalism and data-hygiene failure. Use interpolation (`{address}`,
`{name}`, `{firstName}`). Whitelisted dirs: `scripts/seed-*`, `__tests__/`,
`e2e/`. The grep sweep is **not implemented** (separate approval needed).

## Law 21 — Voice gate on user-facing strings

**Enforcement:** only the em-dash rule is grepped (pre-commit Check 2,
warn-only). The rest of the voice rules (no exclamation marks, no system
self-references, "sale" not "round", no titles, no status enums/codes, "remove"
not "delete", no hedging) are held by code review. Full rules:
[`reference/VOICE.md`](reference/VOICE.md).

## Law 22 — One canonical component library

**Why:** the app and `/dev/canonical` need one maintained implementation and one
set of governing rules. Align is retained for historical records. Temporary development prototypes
outside the established references must have a logged purpose and deletion trigger, and be
removed once their idea ships or is dropped. See CLAUDE.md for the governing wording.

## Migration & override

**Amendment process:** PR titled `laws: amend Law X — <reason>`, body explains
old/new wording and the cost of each, founder sign-off in the thread, merge to
master. **Single-PR override** (genuine emergencies): commit message includes
`LAWS-OVERRIDE: <law-number> <reason>`, logged in `docs/LAW_OVERRIDES.md`,
reviewed at the next quarterly review. >2 overrides of one Law in a quarter
triggers review of the Law itself.

**Pre-commit mode:** soft checks warn and let the commit proceed by default; they
block only under `PHASE5_ENFORCE=1`. The naive-name-split and focus-ring checks
always block. Flipping the soft checks to block by default is a pending decision.
