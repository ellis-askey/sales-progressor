# AGENTS.md — Sales Progressor

The maintained instructions for this repo live in two files. Read both before
taking any action, and re-read at the start of any new task:

- **[CLAUDE.md](CLAUDE.md)** — governs development procedures and approval
  requirements (the Laws, process, conventions, and how work is proposed and
  signed off).
- **[docs/PRODUCT_TRUTH.md](docs/PRODUCT_TRUTH.md)** — the maintained reference
  for current product facts (pricing, roles, access scopes, business types,
  surfaces, tech stack, feature flags, launch stage).

## How to treat these documents

- `CLAUDE.md` is authoritative for **how** you work here: development procedure
  and approval requirements.
- `docs/PRODUCT_TRUTH.md` is the maintained reference for **what** the product
  is.
- **Neither document automatically overrides verified application behaviour.**
  Documentation can lag the code, and the code can diverge from intent; a
  document being out of date does not by itself make the code wrong, and vice
  versa.
- If documentation, code, and observed behaviour disagree, **do not silently
  pick a side and do not change either side.** Investigate the discrepancy and
  present it to the founder for a decision before changing anything.
- **No application logic or behaviour may be changed without the founder's
  explicit approval.** Explain any proposed change, and obtain approval, before
  implementing it.

## UI audits and design-system work

Start UI work at the [authoritative design-system index](docs/design-system/INDEX.md) and follow its complete workflow and definition of done. Align an edited hand-rolled control in the same change and record its Canonical entry or owning composition before handing off. Use [Canonical](/dev/canonical) for rendered review.
For Future Glass design and critique, use the [TSP product design skill](.agents/skills/tsp-product-design/SKILL.md). Start with the user’s task and finish with the [product design review](docs/design-system/INDEX.md#product-design-review).
Follow the UI audit and evidence workflow in CLAUDE.md. Historical Align approvals remain available
as evidence for their recorded revisions. Register each reusable component once and each complete
card in its page-specific section, with safe fixtures and matching application renderers.

## Why this file is a thin pointer

A previous standalone AGENTS.md (2026-05-23) drifted materially from the
codebase — pricing, the role/scope model, surfaces, AI models, and the
governance model were all out of date — and maintaining it as a parallel copy
guaranteed that drift. The complete original is preserved for history at
[docs/meta/AGENTS_2026-05.md](docs/meta/AGENTS_2026-05.md). Keeping one
maintained source avoids the recurrence.

## One hard-won lesson (kept here because it bit us)

Stage everything before you commit. Run `git add -u` (or explicit paths) before
EVERY commit — never rely on `git mv` auto-staging to also catch content edits
made in the same session. The half-state where moves are committed but content
edits are not is the worst case for a revert. Burned by this on 2026-05-21
during the docs reorg (the moves landed in `7351ef0`; the sed sweeps and
AGENTS.md updates were left unstaged, needing a follow-up `6721aa7`). See
CLAUDE.md Law 2.

## Professional Help Centre impact
Run npm run help:impact before handoff. Run npm run help:impact -- --propose locally for working-tree label suggestions in Command. Only unambiguous single-line label changes are candidates. Inspect unsupported changes manually. For every changed workflow, label, navigation destination, account, permission, feature gate, validation, error and automation, check both linked guides and unmatched paths. Include a Help impact line in the pull request. Record a reason for no impact. Investigate unresolved cases before release.
For new, changed or retired guidance, list stable guide IDs and affected string keys. Record the current and proposed words, evidence, roles, release and reason in a private Command draft or an explicit retirement proposal. Update registry dependencies and reader restrictions with the feature. Never copy old articles or automatically approve or publish. Verify with eligible and restricted signed-in accounts. A matching fingerprint alone cannot verify meaning.
Before release, review Command for missing or changed evidence, and withdraw stale instructions before incompatible changes. Only the owner approves and separately publishes against the matching build. Recheck on rollback. Monthly, inspect missed searches and low ratings, review the 90-day check queue and sample unchanged workflows for drift.

### Recording a Help review
Run npm run help:impact after changes. Each monitored file stays pending until explicitly reviewed, even across further commits. Never blanket-refresh lib/command/help/reviewed.json. Use npm run help:impact -- --review <guide-id|none|retire> "specific reason" <file ...> for related paths only. Follow with npm run help:impact -- --gate. Use forward slashes. Include reviewed.json and decisions.jsonl with the change. The initial file inventory is a comparison point, not certification of the existing product.
For new behaviour, register the guide, its audience, linked files and permanent keys first. Prepare a private draft in Command. If a feature is removed, withdraw its guidance and retain history. Record none only after verifying no change to instructions. Never place customer examples, data or credentials in the review log. A review acknowledgement never publishes or updates the separate per-guide evidence.
The weekly staging check rotates through the catalogue every quarter. The owner checks the listed sample and overdue items in Command against real account behaviour. Use --propose for simple wording, time limits, validation and route suggestions. Unclear changes always require direct review.
