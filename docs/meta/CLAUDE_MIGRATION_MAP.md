# CLAUDE.md compression — migration map (2026-12-05)

Deterministic mapping of every substantive element of the pre-compression
`CLAUDE.md` (49,263 B) to its home in the new structure. One-time migration
artifact. **Rule applied: every *operative* instruction (rules, exceptions,
boundaries, pointers) stays in the always-loaded `CLAUDE.md`. Only *rationale,
history and enforcement-mechanics narrative* moved to retrieved docs.** Nothing
was deleted.

Homes: **ROOT** = `CLAUDE.md` · **LR** = `docs/LAWS_REFERENCE.md` ·
**CL** = `docs/meta/CLAUDE_CHANGELOG.md`.

| Original element | Operative content → home | Rationale/history → home | Lost/weakened? |
|---|---|---|---|
| Top changelog (7 dated entries) | — | CL (verbatim narrative) | No — history, fully preserved |
| "Current product facts" banner | ROOT (banner kept) | — | No |
| Project overview | ROOT (condensed; facts already point to PRODUCT_TRUTH) | — | No |
| Role architecture / critical distinction | ROOT "Multi-tenancy" (the agencyId=null principle kept verbatim-equivalent) + pointer to PRODUCT_TRUTH §3 | LR Law 7 (Package D history, five-shape evolution) | No |
| Access-scope helper paragraph | ROOT Law 7 (all 5 helpers named) | LR Law 7 (why ad-hoc breaks) | No |
| Surfaces table (6 rows) | ROOT "Surfaces" (single consolidated table) | — | No — **de-duplicated** with Law 9's table (was 2 copies) |
| Tech stack list | Pointer to PRODUCT_TRUTH §7 (was already "PRODUCT_TRUTH wins") | — | No — removed stale duplicate (predated Next 16/Stripe/OpenAI) |
| File structure tree | Removed from ROOT | — | **Weakened slightly** — see note 1 below |
| Source-of-truth table | ROOT (kept, condensed rows) | — | No |
| Laws 1–22 (rule text) | ROOT (terse rule + exceptions + `[enforced]` tag each) | LR (per-Law why/history/real status) | No — operative rule preserved per Law; see note 2 |
| Law enforcement boilerplate ("Outstanding enforcement gap… separate approval", ×6) | Condensed into each `[enforced: …]` tag + consolidated in LR | LR (accurate per-Law status) | No — **corrected**, was partly stale |
| Migration & override mechanism | ROOT (amendment + override one-liner) | LR "Migration & override" (full) | No |
| Hard rules (8 absolutes) | ROOT (kept verbatim) | — | No |
| UI preservation (stance + 8 points) | ROOT (kept, condensed prose) | — | No |
| Forward-UI carve-out + protected foundations | ROOT (kept) | — | No |
| Quality bar (5 points) + latitude | ROOT (kept, condensed) | — | No |
| Connected services table | Pointer to PRODUCT_TRUTH §7 + manual-TODO rule kept | — | No — removed duplicate status table |
| How to respond / communication style | ROOT (kept, condensed) | — | No |
| Anti-drift discipline (9 items) | ROOT "Anti-drift" line (folded, no re-explanation) | — | No — removed restatement of Laws it duplicated |
| "When this file changes" | ROOT (final paragraph) | — | No |

## Notes on the two items marked as a change

1. **File-structure tree removed from ROOT.** It is a navigational aid, not an
   instruction, and drifts constantly. The authoritative structure is the
   filesystem itself (fast to `Glob`), and the key boundaries it conveyed
   (command isolation, boardwalk isolation, shells) are stated operatively in
   Laws 8/9 and "Surfaces". If a static tree is still wanted, it belongs in
   `docs/CONVENTIONS.md`, not the always-loaded root. **Action for founder:
   confirm removal, or I will relocate the tree to CONVENTIONS.md.**

2. **Laws compressed to rule + exceptions + enforcement tag.** The binding text
   is unchanged in meaning; every exception that was operative (Law 7 command
   exception, Law 14 Liquid Glass amendment + grandfather, Law 16 IDE-rename
   exception, Law 19, Law 20 whitelisted dirs, Law 22 throwaway rule) is retained
   inline. What moved to LR is the *why* and the *dated incidents* (e.g. the
   2026-05-21 staging lesson is kept inline in Law 2 because it is operative;
   its full story is in LR). No exception or dependency was dropped.

## Net effect

- `CLAUDE.md`: 49,263 B (~12,315 tok) → 21,981 B (~5,495 tok). −55%.
- New retrieved docs: LAWS_REFERENCE 12,354 B, CLAUDE_CHANGELOG 3,169 B,
  this map 1 file. These load only when opened.
- Corrections folded in: hooks ARE version-controlled; warn-only flip never
  happened; Law 8 rule is warn with 312 violations; Law 18 CI reality.
