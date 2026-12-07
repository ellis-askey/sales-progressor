---
name: project_pricing_migration
description: "Pricing migration (self-progress free, first outsourced file free) — COMPLETE + LIVE ON PROD 2026-08-31 (Phases 1-6 done, atomic cutover shipped app + marketing)"
metadata: 
  node_type: memory
  type: project
  originSessionId: d1a1a654-18e2-4b9d-abec-f299ce4eabae
---

Major commercial migration: self-progress becomes genuinely FREE (no trial), outsourced stays £250/£300/£350, first outsourced file per agency free. Uptake strategy.

**Docs (source of truth):**
- Plan/decisions: `docs/PRICING_MODEL_MIGRATION_AUDIT.md` (30 sections + decision register §28; positioning §28.2).
- Build log: `docs/PRICING_MIGRATION_BUILDLOG.md` — EVERY change gets an entry.
- Artifacts: plan page + pricing-directions (Option A "Balanced pair" chosen).

**All decisions LOCKED** (see §28.0/28.2): D1 self free by service-type (not agency feeTier); D2 free-self off-invoice; D3 first-outsourced-free = first to EXCHANGE, new agencies only (F grandfathered); D4 explicit discount line; D5 consumed at exchange, one-and-done; D6 add freeReason; D7 price-version stamp; D8 card only when outsourcing again; D9 forgive pre-launch self files; D11 keep+split trial metric; D13 don't block self on failed outsourced payment (+D13a debt-ceiling deferred). Pricing page = Option A, "Free" + "Talk to us"→/contact (conversation-first, no self-serve line), calculator kept+rescoped.

**TWO STANDING PROCESS RULES (Ellis, 2026-08-31 — do not forget):**
1. Record EVERY single change in `docs/PRICING_MIGRATION_BUILDLOG.md`.
2. At the END OF EVERY FULL PHASE, give Ellis a LOCAL link (seed data if needed) to verify the change in the running app, and tell him exactly what to look at / for. Increments log as we go; the link lands at the phase boundary. See [[feedback_explain_first]].

**STATUS: COMPLETE + LIVE ON PROD (2026-08-31).** Phase 6 atomic cutover shipped both halves in one window: app merged `staging→master` (isolated git worktree so the shared working dir / 2nd tab was untouched) → Vercel prod GREEN → `migrate deploy` applied BOTH migrations to prod DB (free_reason + terms_v5); marketing site `vercel --prod` → live at www.thesalesprogressor.co.uk. Verified live: www/pricing shows "Free to self-progress"/"First sale on us", zero £59; portal/billing-terms shows v5 "Free sales". Terms v5 active on staging+prod (directors re-acknowledge). One manual follow-up in ELLIS_MANUAL_TODO: Google Search Console re-crawl of /pricing + homepage to clear the old £59 rich result. NOTE: on staging, data-bearing migrations don't auto-run (Vercel uses `db push` on Preview) — v5 terms row was hand-inserted to staging DB; prod uses `migrate deploy` so it ran automatically.

**Build progress (all shipped):**
- **Phase 1 (billing engine) DONE + verified.** self=£0 by type; freeReason+pricingVersion+firstOutsourcedFree migration (20260831000000, applied to staging DB via Vercel); first-outsourced-free at exchange nets to £0 as a "first file free" line in accrual + running-total (NOT a CreditNote — that was a bug the screenshot caught, £600→£300); 14-day trial removed from create-time stamp. 11-test fee.test.ts.
- **Phase 2 (trial UI) DONE + verified.** New-sale gate removed (self never blocked); card nudge/modal/banner reframed trial→outsourcing; billing hub "Self-progress Free"+no trial column; signup copy.
- **Phase 3 (Command Centre) DONE (Ellis verifies CC himself — no superadmin login on my side).** 3A wrong £59/trial copy fixed; 3B/3C `getFreeModelSignals` + "Free model" section on /command/retention (free→outsourced conversion + first-file giveaway cost).
- **Phase 4 (app copy + Terms v5) DONE.** Sidebar £59→Free (+ firstOutsourcedFree "Free (first file on us)" label — plumbed through SidebarPanel + [id] page in a follow-up); retention emails de-trialed; /terms + /legal "free trial" removed; /outsource first-file-free. Terms v5 = new versioned TermsVersion `2026-08-payments-v5` (migration + static preview + legacy override in sync), NOT in-place.
- **Phase 5 (marketing site, ../marketing-site, non-git, Vercel CLI) DONE.** `lib/pricing.ts` SELF_PRICE 59→0 / display "Free"; pricing page + homepage + JSON-LD (self Offer price "0") + FAQ (+new "Is there a trial?") + llms.txt + about/terms/blog; calculator rescoped ("Avg fee per sale"); /test/homepage-v2,-v3 deleted; CTAs split (self "Start free"→signup, outsourced "Talk to us"→/contact). Screens in marketing-site/phase5-screens/.
- **Phase 6 (atomic cutover) DONE — see STATUS above.**

**VERIFICATION SETUP (reuse each phase):** seeded staging agency `pricing-verify@thesalesprogressor.test` / `PricingVerify2026!` (director; `scripts/seed-pricing-verification.ts`, staging-guarded). Screenshot workflow: `pricing-shoot.mjs` (git-ignored, project root) drives Playwright login → captures every changed agent-facing surface into `pricing-migration-screens/` (git-ignored). Re-seed + re-shoot after any visual change. To restore the Prisma engine (Windows DLL lock) the dev server on :3001 must be bounced first. Staging-first for migrations (Law 3). Guard [[feedback_shared_repo_two_tabs]].
