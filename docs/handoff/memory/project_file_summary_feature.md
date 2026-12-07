---
name: project_file_summary_feature
description: "AI \"File Summary\" speech-bubble popover in the property-file hero; LIVE PROD (dfe30ae3 + migration fb03aa57)"
metadata: 
  node_type: memory
  type: project
  originSessionId: 4ee1519d-d6f7-4c61-b0d6-c20ed6d47340
---

AI **File Summary**: speech-bubble icon in the property-file hero → compact glass popover with a 2-3 paragraph prose summary of where the sale stands. **LIVE PROD (2026-11-05):** code `dfe30ae3`, migration `fb03aa57` (`20261105120000_add_file_summary`). The FileSummary table was applied to staging (hand-run via node `$executeRawUnsafe`, since the prisma CLI `db execute` hung) and to prod via the build's `migrate deploy` (recorded + finished on prod). Migration SQL was generated clean via schema-to-schema diff (`migrate diff --from-schema-datamodel <old> --to-schema-datamodel`), NOT from-prod-url — the prod diff is noisy (wants to drop the `outbound_body_search_idx` trigram indexes; never `db push` prod). See [[reference_deploy_db_architecture]].

**Locked decisions (Ellis approved):** facts-only generation (no note/email/task-title/sticky *wording* ever sent to the model — only step states, chase counts, dates, party-by-role, activity *counts*; street-line address only). This keeps it at/below what the live chase writer already sends. Haiku 4.5. Dedicated `FileSummary` cache table (1:1). macOS scale-from-origin popover animation.

**Files (all new unless noted):**
- `prisma/schema.prisma` — new `FileSummary` model + `fileSummary FileSummary?` relation on PropertyTransaction
- `lib/services/file-summary.ts` — facts-only context assembly + `generateFileSummary` + `getCachedFileSummary`; written on success only (failed refresh keeps last good)
- `app/actions/file-summary.ts` — `getFileSummaryAction` (cache read) + `refreshFileSummaryAction` (generate); both gated via `getAccessScope` + `scopeOwnershipWhere`
- `components/transaction/FileSummaryButton.tsx` + `file-summary.css` — trigger + panel (copy + refresh + "Updated X ago" + stale nudge)
- `components/ui/Popover.tsx` — MODIFIED, additive `anim?: "dropdown" | "scale"` prop (default preserves behaviour)
- `components/transaction/PropertyHero.tsx` + `HeroSmallControls.tsx` — MODIFIED, button placed left of StickyAddButton (desktop/tablet) and left of the kebab (mobile)

Evolved from the ellis-only prototype `app/actions/transaction-summary.ts` (that prototype still exists, outputs JSON; the new path outputs prose). Activity read passes the file's own agencyId so business-private items are excluded from counts → one cache safe for all viewers. v1 trade-off: business-private notes don't feed the summary.

**Before it runs / commits:**
- Migration must be created + applied **staging DB first** (Law 3). Until then the button errors on generate.
- **Icon entanglement handled at commit:** `PropertyHero.tsx` + `HeroSmallControls.tsx` were de-entangled back to `@phosphor-icons/react/dist/ssr` (both committed + working tree now on phosphor). When the held-back icon migration resumes, re-migrate these two to the barrel with the rest — see [[feedback_icon_work_commit_isolation]].

See [[reference_live_email_copy]], [[project_dpia_programme]] (note it as a processing activity — now same *kind* of data we already send, not a new category).
