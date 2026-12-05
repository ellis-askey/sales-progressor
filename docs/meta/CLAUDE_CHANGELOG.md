# CLAUDE.md changelog

The dated evolution of the project governance file. Moved out of `CLAUDE.md`
itself (2026-12-05) so the always-loaded root stays lean. This is history —
read it to understand *why* a Law or stance exists; the operative rules live in
[`../../CLAUDE.md`](../../CLAUDE.md) and their rationale in
[`../LAWS_REFERENCE.md`](../LAWS_REFERENCE.md).

Newest first.

## 2026-12-05 — Instruction & context optimisation (audit-led)

Founder-approved AI-instruction/usage audit implemented. Headline changes:

- The unrelated client-email voice-audit matrix that sat at `Downloads/CLAUDE.md`
  (an ancestor directory, so it auto-loaded into every session, ~15.5K est.
  tokens) was relocated to `Downloads/CLIENT_EMAIL_MATRIX.md`. Contents
  unchanged (byte-identical); it simply no longer auto-loads.
- `CLAUDE.md` compressed from ~49 KB to a lean operative root. Per-Law rationale,
  history and enforcement mechanics moved to [`../LAWS_REFERENCE.md`](../LAWS_REFERENCE.md);
  this changelog narrative moved here.
- Memory index split: durable preferences/process/reference stay in
  `memory/MEMORY.md` (auto-loaded); transient project/arc status moved to
  `memory/PROJECTS.md` (retrieved on demand).
- Corrected stale statements: pre-commit hooks ARE now version-controlled
  (`scripts/hooks/pre-commit`) and installed; the "not version-controlled"
  claim was false. The warn-only flip-date (2026-07-15) passed without the
  flip actually happening — checks 1–3/6 remain warn-only pending `PHASE5_ENFORCE=1`.

Nothing operative was removed — see [`CLAUDE_MIGRATION_MAP.md`](CLAUDE_MIGRATION_MAP.md)
for the instruction-by-instruction mapping.

## 2026-12-03 — Law 22 added (One canonical component library)

`components/ui/` + the `/dev/components` workspace are the single source for UI
components; new `/dev/*` pages are throwaway-only and logged for deletion. Reins
in the prototype sprawl the old "full autonomy on /dev" latitude allowed.
Founder-approved.

## 2026-11-07 — Quality bar for new and approved UI

Added "The quality bar for new and approved UI" to the UI-preservation section,
founder-approved — target is Apple-grade clarity: clean through craft not
emptiness, discoverable, light+dark as peers, compose-before-assemble,
reject-the-mediocre-first-attempt. Plus a per-zone latitude rule (full autonomy
on `/dev`, build-then-react on forward Liquid Glass, ask-first only to change a
shipped page's appearance) to end the every-change-waits-on-approval bottleneck.
Visual system stays Liquid Glass; this is the execution bar it must clear.

## 2026-11-02 — TSP Liquid Glass forward design system

Established the forward design system — `docs/reference/design-system/`, showroom
`/dev/design-system`, kit `components/liquid/`. Law 14 amended by founder approval
to make it the forward authority while the production catalogue governs
un-migrated pages; UI-preservation rescoped.

## 2026-11-01 — Product-facts authority moved to PRODUCT_TRUTH

Product-facts authority moved to [`../PRODUCT_TRUTH.md`](../PRODUCT_TRUTH.md);
Phase 0 of the discipline migration complete — see [`../BUILD_PLAN.md`](../BUILD_PLAN.md).
