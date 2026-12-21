# Future Glass Hub — Universal Cutover Acceptance Audit (findings register)

**Date:** 2026-12-21 · **Scope:** Hub (`/agent/hub`) only · **Type:** report-only (no corrections, no flag changes, no deploy) · **Question:** *can we replace the current Hub with the Future Glass Hub for every eligible user, without losing functionality, introducing regressions or compromising the wider application?*

Companion readable report: `HUB_FG_CUTOVER_AUDIT_2026-12-21.html` (same folder; also published as an Artifact). Evidence artifacts + logs under the session scratchpad `evidence/`.

---

## Release recommendation — **CONDITIONAL GO**

FG Hub is at or above functional parity with the current Hub for established accounts, calls the same services with the same tenant scoping, preserves every consequential action and its confirmation, and can be made universal via a safe, reversible, Hub-only mechanism that does **not** expose developer tooling. It is **not** unconditional: a few issues become material specifically because the audience widens from one founder account to everybody. **No P0** (no security, data-integrity, or unauthorised-access failures).

**Gate before cutover (resolve or explicitly accept):** F1 (first-run absent), F2 (accent ignored), F3 (shell-island trade-off), F4 (weather enforced-type breach + CI blind spot).

> **UPDATE 2026-12-21 (post-audit corrections round).** The founder authorised corrections (not the production cutover) and clarified the scope: the Future Glass **shell AND Hub** are to become universal together (nav, sidebar, top bar, feedback island, Hub). Work was done in an isolated git worktree on branch `fix/fg-hub-cutover-corrections` (off review tip `0051419b`), insulated from the concurrent-session branch churn that corrupted the original pilot. See **"Post-audit corrections & verification"** below. Net position now: **CONDITIONAL GO** for the universal shell+Hub cutover — F2/F4/F5/F9 corrected + verified; F7/F8/F10 need no change; F1 is an accepted deferral; the one remaining condition is a signed-in verification pass on a quiesced checkout plus founder sign-off to flip the (disabled-by-default) flag.

---

## Post-audit corrections & verification (2026-12-21)

**Isolation (§1):** dedicated worktree + shared `node_modules`, branch `fix/fg-hub-cutover-corrections`. No merge/push/deploy. Diff: 10 code files (95 insertions / 71 deletions, most deletions = F9 dead CSS) + this register.

### 1 — Approved corrections completed
| Finding | Change | Files | Verified |
|---|---|---|---|
| **F2** accent | Shared root cause, no per-component overrides: (a) `agreedAgentColourVars` no longer pins the brand family or `--agent-attention` (skips `kind==="brand"` + attention) so the Hub inherits the account accent; (b) brand engine now **derives** `--agent-coral-ink` + `--agent-attention` from the accent (AA-dark light / lightened dark) + re-emits on portals. Neutral ink primary button + semantics preserved. | `app/dev/components/align/standards.ts`, `lib/agent/brand-theme.ts` | **Browser:** accent scan under a blue accent → residual-coral **22 → 0 both themes**; `--agent-coral-deep/-ink/attention` all blue, `--agent-btn-bg` ink unchanged |
| **F4** weather type | `.wxs-now` → sentence case (no `text-transform`), weight 600, 11px. Closed the CI blind spot: added a loaded-weather ("ok") fixture state + a pilot test asserting the badge type, both themes. | `app/dev/components/align/hub/weather-switcher.css`, `e2e/canonical.fixture.tsx`, `e2e/canonical.fixture.spec.ts` | **Browser:** new pilot test passes (light+dark) |
| **F5** radii | `.hw-btn` 9px → `--agent-radius-md`; `.hw-pempty-ic` + `.hw-wx-note-ic` 13px → `--agent-radius-lg`. Calendar-leaf `.hw-cal-face` retained unchanged. | `components/futureglass/hub.css` | Pilot green; 0 tsc errors in changed files |
| **F9** dead code / stale ref | Removed 3 confirmed-orphaned CSS blocks (`.hw-weather*` dashed placeholder, `.hw-wx-current…fc*`, `--wx-*` tokens + `.hw-wx-ic` + hero keyframes) — **grep-confirmed zero `.tsx` consumers**; kept live `.hw-wx-col`/`.hw-wx-attr`/`.hw-wx-note*`. Fixed discovery `consumer` → `HubWorkspaceLive.tsx`. | `components/futureglass/hub.css`, `app/dev/canonical/discovery.ts` | Focused weather pilot green after removal |

### 2 — Accepted / deferred (no change)
- **F1** first-run — accepted deferral (handled separately); not a blocker.
- **F3** shell island — **resolved by the clarified scope**: the FG shell now goes universal, so the integrated feedback island IS present (no longer a Hub-only trade-off).
- **F6** client portfolio — accepted improvement; counts reconcile.
- **F7** snooze reason — investigated; **no change** (see §3).

### 3 — Evidence for judgement items (no change made)
- **F7** — the exchange-overdue snooze reason was **never** accepted by the action, persisted, or surfaced in **either** Current or FG: `snoozeExchangeReminderAction` (`app/actions/transactions.ts`) has no reason parameter; FG's `reason: undefined` faithfully mirrors `ExchangeOverdueActions.tsx`. Nothing lost; a reason box would be a dead field. (Ordinary reminders, which DO persist a reason to `ReminderLog.statusReason` + an Activity note, still pass it through in FG — correctly asymmetric.)
- **F8 spacing** — the flagged "even 4/8/16/20 rhythm" **is the shipped `--agent-space-*` token scale** (`app/agent/styles/themes.css:192-207`); `SPACING_STEPS` (3/6/11/13/22/28/36) is an **unshipped** proposal with **zero `var(--agent-space-*)` consumers** anywhere. Spacing is a by-eye discipline (no enforced rule). The Hub already lands on semantic steps where it matters (row 11, split/empty 22, vitals 28). Only genuinely off-scale non-load-bearing value: `.hw-card-head` 18px horizontal (cosmetic). **Recommendation: no sweep** — record the token-scale-vs-SPACING_STEPS contradiction in the ledger. (Not changed.)
- **F9 weights** — report only: `540` ×4 live (`.hw-prop-l1`, `.hw-req-line`, `.hw-menu-t`, `.hw-btn` → 500); `550` (`.hw-diary-confirm`); `560` live (`.hw-quiet[data-strong]` → 600, `.hw-wx-note-t` → 600, `.hub-devctl-title`); `580` (`.hw-cal-day` → 600). The dead-rule `560`s were removed with F9. Clear 540→500 swaps recommended; `[data-strong]`/`.hw-cal-day`/`.hw-diary-confirm` left for your decision. **Not changed pending review.**
- **F10 motion** — report only, reduced-motion preserved. (1) `filter: blur(5px)` in the `hw-reveal` keyframe (`components/futureglass/hub.css`), on reveal elements + weather note + WeatherDaySwitcher. (2) `animate={{ height }}` overflow panel (`app/dev/components/align/hub/rows.tsx:166-167`). Both **reduced-motion-safe** (disabled / duration→0); no demonstrated perf regression (theoretical: blur = GPU raster, height = reflow). Easing inconsistency is a "later" discipline. **No blanket change.**

### 4 — Shell + Hub cutover mechanism (§3, disabled by default)
`lib/agent/experimental-appearance.ts`: new `FG_CORE_UNIVERSAL = process.env.FG_CORE_UNIVERSAL === "true"` (defaults **OFF**) + new `coreUniversal` field set in **all three** return objects of `getExperimentalAppearanceState` (before the authorised/impersonation early-returns → identity-independent). `app/agent/layout.tsx`: shell = `FutureGlassShell` when `shellFgCutover || enabled || coreUniversal`. `app/agent/hub/hub-view.tsx`: `fgMode = hubFgCutover || enabled || coreUniversal`.
- **Universal shell + Hub** for everyone when the flag is on (nav, sidebar, top bar, feedback island, Hub content).
- **Dev tooling stays restricted** — the FloatingDock / appearance switch gate on `appearance.authorized`, which `coreUniversal` never grants; and `enabled` stays false, so **no other page's content changes** and the per-surface allowlist cutovers (reminders/enquiries/completions/shell/hub) are untouched.
- **Impersonation-safe** — identity-independent, so a superadmin viewing-as a user sees the same FG core (no Current/FG mismatch).
- **Legacy pages** render their Current content inside the FG shell (the shell renders `children`; content-agnostic).
- **Acceptance coverage (DB-free, review branch):** `canonical.navigation-visibility.spec.ts` — expanded/collapsed/mobile nav scope, dark mobile drawer touch, desktop rail preview — **all pass**. Signed-in shell audit (`surface-shell-canonical-audit.spec.ts`, `SHELL_CANONICAL_AUDIT`) requires the signed-in harness, which is unsuited to this environment (hangs) — **needs a browser pass on a quiesced checkout**.

**Rollback (verified behaviour, correcting the earlier audit's claim):** these flags are read at **module load** and baked into the Vercel deployment, so clearing the env var does **NOT** hot-revert a running deployment. Precise procedure: **(1) reliable, no-rebuild — Vercel "Instant Rollback": promote the previous deployment** (built before the flag was enabled); **(2) forward — set `FG_CORE_UNIVERSAL=false` (or remove it) and redeploy** (takes effect only on the next build). Keep the legacy shell + Hub in place as the rollback target. No DB migration, no data change, no security change.

**Shell acceptance coverage (DB-free + source) — open items:**
- **G1 (closed):** the `coreUniversal` invariant now has jest guards in `__tests__/security/experimental-appearance.test.ts` — present + identity-independent in the deny branch, and (flag on) a non-allowlisted user gets `coreUniversal` with `authorized:false, enabled:false` (FG core universal, no dev tooling). **23/23 pass.**
- **G2 (new finding — founder decision; PRE-EXISTING, not introduced here):** `components/layout/FutureGlassShell.tsx:84` hardcodes `isFounderDock=true`, so `useIsFounder()` is true for EVERY user, exposing founder-only **UX** affordances (a glass "Design Lab" drawer, `LogUpdateModal.tsx:157`; a files-table preview/select, `TransactionRowView.tsx:905` / `TransactionTable.tsx:207`) whose comments claim "ellis@ only". These are cosmetic/dev UX, **not** data/permission leaks, and already ship via `AgentShellExperimental` (LIVE-all) — so not a regression from `coreUniversal`. Decide before the universal cutover: regate on real founder identity, or update the stale invariants. (Outside the authorised correction scope — surfaced, not changed.)
- **G3:** universality depends on `usesExperimentalShell()` staying LIVE-all (`lib/agent/experimental-shell.ts:21-23`); `coreUniversal` is only consulted in that branch. A future re-gate would silently de-universalise with no test catching it — maintainer note.
- **G4:** the signed-in shell regression (`surface-shell-canonical-audit.spec.ts`, `SHELL_CANONICAL_AUDIT`) is not in CI and needs the signed-in harness (hangs here) — the signed-in shell assertions are **not independently verified** in this environment. DB-free nav mechanics (`canonical.navigation-visibility.spec.ts`) pass.
- **G5:** un-migrated pages render their legacy `.agent-page-header` h1 beside the shell breadcrumb (cosmetic double-heading at scale) — acceptable; polish item.

### 5 — Verification results (honest evidence tiers)
- **Typecheck (automated):** `npx tsc --noEmit` (raised heap; default heap OOM-crashes on this project — my first "exit 0" readings were crashes, now corrected). Result: **0 errors in every changed file.** The branch carries **30 PRE-EXISTING** errors in unrelated files (`lib/services/portal.ts` ×16, `lib/email/milestone-digest-drain.ts` ×6, `lib/services/mcp-confirm/client-notification.ts` ×4, `lib/services/milestone-confirm-notify.ts` ×2, +2) — this is a `wip` checkpoint branch; none of those modules import the changed code, so they predate and are unrelated to these corrections.
- **DB-free browser (automated):** F2 accent scan 22→0 both themes (computed styles). Full Canonical pilot — **41 passed, 2 failed**; both failures are the **pre-existing** `Date field` placeholder test (light+dark) that **also fails on the unchanged branch** → not a regression, unrelated to these changes. Focused weather pilot after F9 — green. Nav-visibility — 3/3 pass.
- **Not independently verified (disclosed, not passed):** signed-in full-page/shell matrix (isolated signed-in harness hangs in this environment); automated WCAG/axe + physical AT (no tooling, installing out of scope); performance profiling; the universal flip end-to-end (disabled by default, not enabled).

### 6 — Remaining genuine blockers
- **F1 first-run** — accepted deferral (you confirmed must not block). No other blocker among corrected items.
- **Pre-existing `DateField` placeholder pilot failure** — not introduced here; triage separately (low risk — focus/timing in headless).
- The universal cutover itself remains **gated on explicit founder approval** (flag disabled by default; needs the signed-in verification pass).

### 7 — Final recommendation
**CONDITIONAL GO** for the universal Future Glass **shell + Hub** cutover, conditioned on: (a) the F1 first-run deferral (accepted); (b) a signed-in verification pass on a quiesced checkout (the one evidence tier this environment can't provide); (c) founder sign-off to set `FG_CORE_UNIVERSAL=true`. F2/F4/F5/F9 are corrected and verified; F7/F8/F10 need no change; the mechanism is reversible and dev-tooling-safe.

---

## Final acceptance round (2026-12-21 · part 2)

### G2 — founder-dock exposure CORRECTED
`FutureGlassShell.tsx:84` and `AgentShellExperimental.tsx:92` hardcoded `isFounderDock = true`, exposing founder-only affordances (Design Lab in `LogUpdateModal`, files-table preview in `TransactionRowView`/`TransactionTable`, ComposeEmailButton, the floating note/email dock mode) to **every** user once the experimental/FG shell is live-for-all. **Fix (reuses the existing mechanism, no new system, dock not redesigned):** both shells now compute `isFounderDock = (session.user.email ?? "").toLowerCase().trim() === "ellis@thesalesprogressor.co.uk"` — identical to the legacy `AgentShell.tsx:330` and the documented re-gate line. This drives the `FounderProvider` context, so Design Lab + preview + compose gate on the real founder.
- **Ordinary users:** `useIsFounder()` is now `false` → **no Design Lab, no preview, no founder-only UX**. They keep the dock + note/email (as standard modals).
- **Founder (ellis@):** retains all founder functionality.
- **Universal activation does not grant it:** `isFounderDock` is independent of `FG_CORE_UNIVERSAL`/`coreUniversal` (computed from the email only), so flipping the flag never grants founder tooling. ✓
- **Impersonation:** matches the legacy shell exactly (reads the effective `session.user.email`); the sensitive appearance/dev gates (`authorized`, `/dev`) remain on the RAW identity and are unchanged. ✓
- **Verified:** tsc — 0 errors in both shells. **Consequence to note:** this reverts the 2026-11-13 "floating dock released to ALL users" for ordinary users (they get standard note/email modals again, as on the legacy shell); founder behaviour is unchanged. If you intended to KEEP the floating-dock release for everyone while gating *only* Design Lab/preview, that requires splitting the overloaded `useIsFounder()` context — say the word and I'll do that targeted split instead.

### Baseline — the 30 tsc errors + 2 DateField failures (report only; both pre-existing + non-blocking)
- **30 tsc errors = a stale shared Prisma client, not real.** The review branch added `Agency.stepConfirmEmailsEnabled` (`schema.prisma:127` + migration `20261221103000`, commit `d1adcf95`); the junctioned `node_modules/.prisma/client` predates it (0 occurrences), so one unknown sub-select poisons the enclosing Prisma `select` type and **cascades** to 30 errors (e.g. `portal.ts` uses the field **once** at `:2629` yet yields 16). Schema + code + migration are **mutually consistent on the branch**. The feature/field/code **do not exist on master or staging**. **CI runs `prisma generate` before `tsc`** (`ci.yml`), so these errors **do not occur in CI or the Vercel build** — zero deploy/cutover risk. (I deliberately did not run `prisma generate` to avoid mutating the shared client.)
- **2 DateField pilot failures = environment-specific, off production.** The DB-free fixture renders `DateField` without the `.agent-input` sizing CSS, so the placeholder-overlay visibility assertion depends on headless-chromium/font metrics. The component is **unchanged across branches and ships/works on prod**. The canonical pilot is **absent from master CI entirely**; it exists in staging CI (couldn't confirm staging's pass/fail from here). Not cutover-introduced. **Practical functionality affected: none** in either case.

### Integrated-candidate status (ancestry established — do NOT blind-merge)
- Branch `fix/fg-hub-cutover-corrections` = review tip `0051419b` + the audit commits. **review = master + 12 FG commits**; **staging has diverged** (shared base `7f392745`; staging is +48 commits). `0051419b` is **not contained in any** release/consolidate branch (`consolidate/staging-all`, `release-staging-all`, `release/fg-clients-completions-dec16`, …) — the FG work is **not integrated anywhere yet**.
- **Dependency:** the corrections modify FG-only files (`FutureGlassShell`, Hub FG components, `experimental-appearance`) that exist **only on the review lineage**. They **cannot be cherry-picked onto staging alone**. Integration = landing the review FG lineage (those 12 commits, incl. the step-confirm-emails feature) onto staging **as a unit**, resolving conflicts against staging's 48 — a **founder-controlled merge**, not an automatic one. **No merge performed.** Recommended: confirm the intended integration target (the review branch itself, or a dedicated release branch) before merging; my corrections ride along with that lineage.

### Flag verification (both states)
- **Logic (automated, jest):** flag **off** → `coreUniversal:false` present in the deny branch; flag **on** → a non-allowlisted user gets `coreUniversal:true` with `authorized:false, enabled:false` (FG core universal, **no** dev tooling). 23/23 pass.
- **Rendered signed-in (both states):** NOT automatable here — see harness note. The DB-free pilot can't exercise the flag (no server); the signed-in isolated harness **hangs** in this environment. → **manual checklist below.**

### Signed-in harness — why it hangs (not re-attempted)
The **DB-free** canonical pilot runs fine (41/43). The **signed-in** isolated harness (`scripts/e2e-isolated.mjs` + `surface-hub-canonical-acceptance.spec.ts`) builds + boots the app on :3100 but produces **no per-test output** — the hang is in the signed-in run, most consistent with the first spec's **in-process `require("@/lib/prisma")` + service call against embedded Postgres on Windows**, and/or the NextAuth credentials `login()` under blanked external services. Per instruction, I did **not** re-attempt blindly. Properly fixing it is harness maintenance (add per-test timeouts + step logging to isolate the stall, or run the signed-in specs against real staging), separate from finishing this cutover. The manual checklist substitutes.

### Rollback — precise procedure, impact, Vercel sequence
These flags are read at **module load** and baked into each Vercel deployment; changing the env var does **not** hot-revert a running deployment.
- **Forward enable:** set `FG_CORE_UNIVERSAL=true` in Vercel (Production) → **redeploy** (promote a new build) for it to take effect.
- **Rollback option 1 — flag off (surgical; preserves other work):** set `FG_CORE_UNIVERSAL=false` (or remove it) → **redeploy**. This reverts ONLY the universal shell+Hub; all other changes in the current deployment are preserved. Takes a build (~minutes).
- **Rollback option 2 — Vercel Instant Rollback (fast; blunt):** promote the **previous** deployment (the one built before the flag was enabled). No rebuild, near-instant — **but it reverts EVERYTHING deployed since**, not just the flag. Use only if option 1 is too slow and nothing else shipped in between. **Impact on unrelated changes:** option 1 none; option 2 reverts any unrelated work deployed after the flag-enable.
- Keep the legacy shell + Hub in place as the rollback target. No DB migration, no data change, no security change on flip either way.

### Manual signed-in verification checklist (run on staging, flag toggled)
Flag **ON** (`FG_CORE_UNIVERSAL=true`), signed in as an **ordinary agency user** (non-allowlisted, e.g. a Hartwell director): (1) `/agent/hub` shows the Future Glass Hub + FG shell (rail, top bar, feedback island); (2) pick a **non-default accent** in appearance settings → Hub charts/dots/links/Chase actions follow the accent in **light and dark** (no residual coral); (3) **no** Design Lab, **no** files-table preview, **no** experimental-appearance switch / FloatingDock anywhere; (4) navigation + active-route states correct; (5) a **legacy page** (e.g. a transaction file, settings) renders its Current content inside the FG shell without error; (6) an **existing FG page** (Reminders/Enquiries/Completions) is unchanged (still its own cutover state); (7) every Hub action (chase, assign, confirm booking, diary confirm/set-date, filing) completes and refreshes. Signed in as **ellis@**: Design Lab + preview + floating dock still present; appearance switch behaves as today. **View-as:** superadmin viewing-as an ordinary user sees the ordinary FG experience (no dev tooling). Flag **OFF**: ordinary users see today's experience (allowlist-only FG); allowlisted accounts unchanged.

### Remaining genuine blockers
- **F1 first-run** — accepted deferral (non-blocking).
- **Signed-in rendered verification** — must be done on staging (manual checklist) before enabling; the environment here can't automate it.
- **Integration merge** — founder-controlled (review FG lineage → staging); not a blind merge.
- Pre-existing items (30 stale-client tsc errors; 2 env-specific DateField failures) — **non-blocking**, off production CI; triage separately.
- **G2 dock consequence** — confirm you accept reverting the 2026-11-13 dock-for-all for ordinary users (or request the context split).

**Recommendation unchanged: CONDITIONAL GO** — code corrections (F2/F4/F5/F9/G2) done + type/jest/DB-free-pilot verified; flag disabled by default; the outstanding conditions are the staging manual pass, the founder integration merge, and sign-off to flip the flag.

---

## Findings register

Severity: **P0** security/data/access/catastrophic · **P1** material regression / blocker · **P2** important · **P3** refinement. "Gate" = resolve or explicitly accept before cutover.

| ID | Sev | Gate | Title | Evidence | Class |
|---|---|---|---|---|---|
| **F1** | P1 | ✅ | First-run / empty-state / `EmailSetupPrompt` absent in FG | `hub-view.tsx:402-422` — `{!fgMode && (BodyGate … EmailSetupPrompt)}` | Regression (functional) |
| **F2** | P1 | ✅ | Hub ignores the user's configured accent (pinned agreed palette), inconsistently | `standards.ts:78-85` + `manifest.ts:47-51,102`; inline on `LowerWorkspace.tsx:397,403` & `HubWorkspaceLive.tsx:246`; browser scan 22 residual-coral both themes | Needs-founder-judgement |
| **F3** | P2 | ✅ | Shell-feedback "island" absent under Hub-only cutover | `shell-feedback.tsx:61-62,113` (no-op default → graceful) | Intentional trade-off |
| **F4** | P2 | ✅ | Weather "NOW" badge breaches 3 enforced type rules; CI blind | `weather-switcher.css:96` (700+uppercase+10px); pilot renders only no-location/error | Enforced-rule breach |
| **F5** | P2 | | Off-scale radii (enforced surface-radius) | `hub.css:166,291` (13px), `:155` (9px), `:347` (13px calendar) | Breach / grandfather candidate |
| **F6** | P3 | | Client-portfolio different service — reconciles | `hub-client-portfolio.ts:11` vs `hub.ts:2725`; same `activeClientPortfolioWhere` filter | Equivalent (counts) / Improvement (fees) |
| **F7** | P3 | | Minor menu/field losses | reviews drop "Open the file"; snooze reason dropped on `xovr-` rows; needs-filing via drawer | Equivalent / minor |
| **F8** | P3 | | Spacing rhythm diverges from agreed scale | even 4/8/16/20 vs 3/6/11/13/22/28/36 (manual-deferred) | Reconcile later |
| **F9** | P3 | | Off-token weights + dead weather CSS | 540/560/580; stale `discovery.ts:1711`; ~70 dead lines incl. dashed placeholder (no consumer) | Housekeeping |
| **F10** | P3 | | Motion easing/property consistency | reduced-motion handled; blur + height animations (rm-safe) | Polish (later discipline) |

### F1 — first-run / onboarding absent · P1 · Gate
In FG mode the entire legacy body (`BodyGate` → onboarding/empty-state hero + "add your first sale/client" CTA) and the director/business `EmailSetupPrompt` are skipped (`hub-view.tsx:402-422`; comment "Reassembled progressively as each is migrated"). A brand-new/empty account sees empty operational cards with no guided onboarding or sender nudge. Acceptable for the founder-only restricted cutover; material for universal. **Fix:** port onboarding/empty-state + `EmailSetupPrompt` into the FG body (gate on files/sender status) or explicitly accept + schedule.

### F2 — Hub ignores the user accent · P1 · Gate (your call)
`applyAgreedTokens(theme)` emits the coral family + `--agent-attention` + ink `--agent-btn-bg` as **static hex via an inline style** on `.lw` and `.hub-op-workspace`. Inline custom properties on the wrapper beat the brand engine's `:root`/`[data-theme="custom"]` `<style>`, so the configured accent never reaches the Hub. **Browser-confirmed (DB-free, both themes):** under a blue accent (`:root --agent-coral-deep = #2563eb`) the live wrapper leaves **22** elements at coral `rgb(255,107,74)` (token proof: wrapper `--agent-coral-deep: #FF6B4A`, `--agent-attention: #C0371B`/`#FF9276`, `--agent-btn-bg: #2D1810`), while the same components **in isolation show 0** and follow blue. Residual coral = pipeline dial/bars, forecast fill, sparkline stroke, service-split donut, weekly bars, client share bar (screens `pipeline-light-coral.png` ≡ `pipeline-light-blue.png`). **Inconsistency:** 3 selectors via `--hw-account-accent` (`hub.css:78-79,482-487`) DO follow the accent. **Decide:** exempt the Hub (document + fix the 3 inconsistent selectors) or respect the accent (exclude `--agent-coral*` + `--agent-attention` from `agreedAgentColourVars`). One shared root cause fixes the whole Hub.

### F3–F10
See the HTML report for the per-finding detail; all file:line anchors are in the table above.

---

## Current vs Future Glass — differences register

| Difference | Class | For the user |
|---|---|---|
| Attention 5 cards → 4-tab card | Improvement | Same rows/actions/services, less scrolling |
| Exchange-dates-passed → Reminders tab | Equivalent | Same source + actions |
| Surveys/Enquiries → tabs | Equivalent | Same services/action-holders |
| Triage 5 cards → "Operational checks" strip | Improvement | Same services + dedup, collapsible |
| Pipeline-at-a-glance + health → one band | Improvement | Same stats/links; dial on narrow cards |
| Weather column | Improvement (additive) | New; no Current equivalent |
| Activity 5 → 6 rows | Improvement (trivial) | One more row |
| Modals → inline panels (confirm/date) | Equivalent | Same fields/gates/actions; fewer interruptions |
| Client-portfolio fees owner-gated + honest | Improvement | Members no fee totals; unpriced ≠ £0 |
| Needs-filing one-tap → review drawer | Needs-judgement | One extra step, arguably safer |
| "Open the file" item dropped (reviews) | Equivalent (minor) | File reachable via row link |
| **First-run onboarding / email-setup** | **Regression (F1)** | New/empty accounts lose onboarding + nudges |
| **Accent not respected on Hub** | **Regression / intentional? (F2)** | Custom-accent users get a coral Hub (mixed) |
| FG shell island absent (Hub-only) | Trade-off (F3) | Inline + toast feedback remain |

---

## Acceptance register (by dimension)

| Dimension | Status | Basis |
|---|---|---|
| Functional parity | Pass (1 regression: F1) | Same services/actions/gates; diary fully equivalent |
| Data accuracy | Pass | Identical services+scope; client-portfolio filter matches (F6); reconciliation encoded in committed isolated specs |
| Permissions / tenant isolation | Pass | Same access scope; restricted-cutover spec proves Current-for-others + dev-switch-removed; universal flag keeps `authorized` false |
| Visual consistency | Issues | No live/specimen fork. F4, F5, F8, F9 |
| Colour / appearance | Issue | F2 (browser-confirmed) |
| Responsive | **Partial — not certified** | Pilot asserts no-overflow + recomposition 320–2560px both themes and many checks passed, but the run was not clean green and ran against mid-branch-switch versions (see limitation). Re-verify on a quiesced tree |
| Operational states | Pass (1 gap: F1) | Per-card empty/loading/error/retry asserted in pilot; page-level first-use = F1 |
| Interaction / motion | **Partial — not certified** | Pilot drives keyboard/touch/focus-return/failure-retain; reduced-motion handled in source, but several diary/attention tests failed/hung against the switched tree. Re-verify on a quiesced tree; F10 polish |
| Accessibility | Partial / not fully verified | Structural roles/names/keyboard/reduced-motion pass; no automated WCAG/axe or physical AT in-env; gradient contrast unverified |
| Performance | Not verified | No profiling harness; no console/hydration errors; no new polling |
| Security | Pass | Reuses services+scope; no dev-tooling exposure under proposed mechanism; production build, no fixture leak |
| **Overall** | **Conditional** | Gate on F1, F2, F3, F4 |

---

## Proposed Hub-only cutover & rollback

**Chokepoint (proven):** `fgMode = hubFgCutover || enabled` (`hub-view.tsx:313`). For ordinary users both are false — `getExperimentalAppearanceState` returns early at the `authorized` gate (`experimental-appearance.ts:236`) before `HUB_FG_CUTOVER` is read (`:255`). So the existing flag is allowlist-only.

**Proposed mechanism (design only):** add un-gated `HUB_FG_UNIVERSAL = process.env.HUB_FG_UNIVERSAL === "true"` (default off); add `hubFgUniversal` to `ExperimentalAppearanceState`, set in **all three** return objects (before the `authorized`/impersonation early-returns); read it in `fgMode`. `authorized`/`enabled` stay false for ordinary users → every dev-dock gate (all `authorized`-keyed) stays hidden, no other page changes, impersonation dissolves. One line in `hub-view.tsx` + one constant/field/three return-additions in `experimental-appearance.ts`.

**Rollback:** (1) instant — set `HUB_FG_UNIVERSAL=false` in Vercel (read per-render; reverts next request); (2) secondary — `HUB_FG_CUTOVER=false` returns the allowlist Hub to the opt-in switch; (3) full revert — two files, no migration, no data/security change. Keep the legacy Hub as the rollback target.

**Verify after enabling:** ordinary agency user sees FG Hub + no dock anywhere + other pages Current; allowlisted account unchanged; view-as matches target; every Hub mutation completes + refreshes; new-account first-run (after F1); `tsc` clean + experimental-appearance tests pass.

---

## Unverified areas & limitations (do not read as passed)

- **AUDIT-INTEGRITY CAVEAT — the repository was switched between branches by a concurrent session during this audit.** `git reflog` shows the working tree moved `review/future-glass-enquiries-reminders → …stage2 → review → …stage3` (with resets); it is currently on `chore/whatsapp-retire-stage3`, not the review branch this Hub work lives on. The DB-free component pilot therefore ran against inconsistent, mid-switch versions (one FG fixture failed to compile — missing `useRailDrawer`/`RailBackdrop` export), so its pass/fail is **not a reliable regression signal** and is **not certified**. It also deleted an earlier scratch copy of this register and removed the disposable audit spec/config. The **core gates stand** because their files (`hub-view.tsx`, `experimental-appearance.ts`, `standards.ts`, `brand-theme.ts`, `LowerWorkspace.tsx`, `HubWorkspaceLive.tsx`, `hub.ts`) are **byte-identical across these branches** (unchanged mtime through the switches) and F2 was browser-confirmed before the switch. Diary/attention/Hub-CSS P2–P3 findings (F4, F5, F7–F10) were read on the review branch and should be re-confirmed on a quiesced checkout. **Run the pre-cutover verification pass on a quiesced review-branch checkout with no concurrent sessions.**

- **Automated WCAG / axe / contrast + physical screen-reader** — no a11y tooling installed (installing out of scope). Accessibility is structural-only; AT evidence remains open (consistent with the existing ledger).
- **Full-page signed-in browser matrix** — the isolated harness built the production app (7.6 min) and booted it on :3100, but the signed-in run (`surface-hub-canonical-acceptance` + `surface-hub-client-portfolio`) **hung** after the app became ready and was stopped. Its assertions (FG-sole-for-authorised + Current-for-everyone-else + dev-switch-removed; 14-width×2-theme no-overflow + 150/200% zoom; forecast/portfolio data reconciliation) are **specified in the committed spec files** (read and relied on as the project's acceptance definition) and corroborated by the DB-free pilot + source. Treated as **not independently re-verified in this run**, not as passed. The universal flip itself is unverified by construction (report-only, no code change).
- **Performance profiling** and **rendered-app ↔ specimen pixel parity** — not performed; no regression observed.
- **F2 under more accents** — browser-confirmed for blue (both themes); green/purple screenshots captured but not scanned (mechanism is accent-independent).

---

## Recommended correction plan (by root cause)

1. **Audience-widening (do first):** F1 (restore onboarding/empty-state + `EmailSetupPrompt` in the FG body); F2 (decide accent policy — one shared root cause fixes the whole Hub).
2. **Enforced-rule / canonical hygiene:** F4 (weather badge + add ok-weather to the pilot fixture → closes the Law-18 blind spot); F5 (snap radii / grandfather calendar); F9 (delete dead CSS + fix stale discovery pointer).
3. **Deferrable polish:** F7, F8, F10, F9 (weights).
4. **Cutover:** implement `HUB_FG_UNIVERSAL` + decide the F3 shell-island trade-off.

**Regression verification after fixes:** re-run the Canonical pilot (workers=1) + the signed-in HUB audit; re-run the accent scan and confirm 0 residual coral under a non-coral accent (if F2 resolved toward respecting the accent); add the ok-weather pilot composition; render a new-account first-run in FG.

---

## Evidence index

- **Accent scan (DB-free, both themes):** `accent-scan-{light,dark}-live.json` (22 residual-coral each), `accent-scan-{light,dark}-isolated.json` (0 each); token proof in `accent-evidence.log`.
- **Accent screenshots:** `pipeline-{light,dark}-coral.png`, `pipeline-light-{blue,green,purple}.png` (coral ≡ blue), diary/forecast/clients/service-split per accent.
- **Canonical pilot (DB-free component matrix, clean workers=1):** `canonical-pilot-clean.log` — result recorded in the HTML report.
- **Disposable audit harness (delete after):** `e2e/zz-audit-accent-evidence.spec.ts`, `playwright.audit-evidence.config.ts`.
