# Future Glass Hub — Universal Cutover Acceptance Audit (findings register)

**Date:** 2026-12-21 · **Scope:** Hub (`/agent/hub`) only · **Type:** report-only (no corrections, no flag changes, no deploy) · **Question:** *can we replace the current Hub with the Future Glass Hub for every eligible user, without losing functionality, introducing regressions or compromising the wider application?*

Companion readable report: `HUB_FG_CUTOVER_AUDIT_2026-12-21.html` (same folder; also published as an Artifact). Evidence artifacts + logs under the session scratchpad `evidence/`.

---

## Release recommendation — **CONDITIONAL GO**

FG Hub is at or above functional parity with the current Hub for established accounts, calls the same services with the same tenant scoping, preserves every consequential action and its confirmation, and can be made universal via a safe, reversible, Hub-only mechanism that does **not** expose developer tooling. It is **not** unconditional: a few issues become material specifically because the audience widens from one founder account to everybody. **No P0** (no security, data-integrity, or unauthorised-access failures).

**Gate before cutover (resolve or explicitly accept):** F1 (first-run absent), F2 (accent ignored), F3 (shell-island trade-off), F4 (weather enforced-type breach + CI blind spot).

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
