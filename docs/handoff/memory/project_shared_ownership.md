---
name: project_shared_ownership
description: "Shared-ownership option + a sidebar Property card for niche tenure flags, and a Housing Association professional row"
metadata: 
  node_type: memory
  type: project
  originSessionId: eb37710d-bdf3-4ff2-b174-8d04a865a2ef
---

Progressors asked for a shared-ownership option. Plan approved by Ellis via artifact (https://claude.ai/code/artifact/30361cdc-e108-43f4-adc0-b244e8853438, 2026-10-19). Built PR1 + PR2 straight through, 2026-10-19. **Committed to STAGING, NOT pushed to prod** — Ellis to stress-test on local first. Commits: `7f216ccb` (PR1), `65f8b64a` (PR2), `72cd44bc` (migration).

**The core idea**: shared ownership is always a lease with a housing-association pack, so it keeps the management-pack steps (VM8/VM9/PM12) live on ANY tenure — exactly like `hasManagementPack` (managed freehold) does on a freehold. So SO reuses the managed-freehold wiring.

**PR1 — toggle + Property card**:
- Schema: `isSharedOwnership Boolean @default(false)` on PropertyTransaction.
- `lib/milestone-auto-nr.ts` `computeAutoNrCodes` gained a 4th arg `isSharedOwnership` — `tenure==="freehold" && !hasManagementPack && !isSharedOwnership` gates the freehold pack-step NR. The 4th arg defaults false so all existing callers are unaffected; only `getSaleDetailsDelta` + `confirmSaleDetailsAction` (the cascade) pass it.
- `confirmSaleDetailsAction`/`getSaleDetailsDelta` (app/actions/transactions.ts) thread `newIsSharedOwnership`; SO ↔ share-of-freehold are MUTUALLY EXCLUSIVE (turning one on clears the other in the action's data — milestone-safe because share-of-freehold is leasehold-only where pack steps are live regardless).
- NEW `components/transaction/PropertyFlagsCard.tsx` — sidebar right-column card (glassId `sidebar-property`) with 3 toggles: Shared ownership (all tenures), Managed development (freehold only), Share of freehold (leasehold only). Turning a pack-driving flag OFF on a freehold shows a confirm Modal first (reverses pack steps). Wired in AgentFileSidebar → SidebarPanel (SidebarTransaction type) → layout.tsx. Uses `useAgentToast` (NOT sonner).
- Hero (`HeroSaleFields.tsx`): tenure picker reduced to Freehold/Leasehold (removed the "share" option); managed-dev chip/add-link REMOVED; share + managed-dev now live only on the card. `currentTenureChoice` ignores share; tenure change keeps share on leasehold / clears on freehold. Dead managed-dev code (toggleMgmtPack, mgmt state, MGMT styles, saveHasManagementPackAction import) cleaned out. The hero tenure TEXT still shows "Share of freehold" as a read label.

**PR2 — Housing Association professional (decision A = lightweight)**:
- Schema: `housingAssociationName/ContactName/Email/Phone` (all String?) on PropertyTransaction. No firm directory / referral / chase machinery (A, not the full solicitor Firm+Contact mirror).
- `saveHousingAssociationAction` (transactions.ts) — scoped, logged, blank clears, email validated.
- NEW `components/transaction/HousingAssociationSection.tsx` — a professional row (section + GlassCard `overview-housing-association`) rendered in OverviewPanel's Professionals node ONLY when `transaction.isSharedOwnership`. Shows the association + contact with mailto/tel, or an "Add the housing association" prompt; edit via a small Modal (4 fields). Mirrors the broker/solicitor section shell.

**DB / migrations gotcha**: the local `.env` DIRECT_URL (staging direct, port 5432) is **IPv6-only and unreachable** from this environment, so `prisma migrate dev`/`db push` can't run here. Added the 5 columns to STAGING via raw `ALTER TABLE ... ADD COLUMN IF NOT EXISTS` through the POOLER (6543), then `prisma generate`. Hand-authored migration file `prisma/migrations/20261019120000_shared_ownership_and_housing_association/migration.sql` (idempotent IF NOT EXISTS) so prod's `migrate deploy` applies them. Local dev = staging DB (etidawkbqctarmsdjoxp), so columns are live for Ellis's local testing now.

**DEFERRED (tracked follow-up, per plan decision 1)**: the pack/management milestone emails still say "your freeholder or managing agent" — for shared ownership that should read "housing association". v1 reuses the existing leasehold copy; the noun-swap is a follow-up.

**Two-tab hazard during this build**: 3 tabs were committing concurrently; my PR1 commit got bounced twice by the git index.lock (another tab mid-commit reset my staged index). Work was never lost (working tree intact). Lesson: commit atomically with `git commit <paths>` (not separate add+commit) to shrink the collision window; for a NEW untracked file, `git add` it first then `git commit <paths>`.

Related: [[reference_deploy_db_architecture]], [[reference_elevra_db_ipv6]], [[feedback_sales_prog_commit_sweep]], [[feedback_shared_repo_two_tabs]].
