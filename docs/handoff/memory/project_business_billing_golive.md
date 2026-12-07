---
name: project_business_billing_golive
description: "External sales-progression billing is LIVE in prod and taking real money — CONFIRMED 2026-11-01 via live Stripe dashboard (real GBP subscription charges). Flags on, live keys. NOT dark — never say it is."
metadata: 
  node_type: memory
  type: project
  originSessionId: a313e174-14e4-4746-8ea0-5807bf8f16e8
---

> **CONFIRMED LIVE (2026-11-01):** the founder showed the production Stripe dashboard (`acct_1UNqo0FJibD43diI`, **live mode**) with real GBP subscription charges to external businesses — Sales Proggos, josaunders2202, Moves By Wright — on the £59/£39/£5 model (Nov 1 2026: £5 and £249 succeeded, £149 failed for Moves By Wright). This **supersedes** the earlier "value unverified" hedge: `PROGRESSION_BUSINESSES_ENABLED` and `PROGRESSION_BILLING_COLLECT` are **both ON**, the Stripe keys are **LIVE** (not test/4242), and the "STILL TO VERIFY — never run against Stripe" caveat below is **RESOLVED** (it has run, successfully, in production). PRODUCT_TRUTH §1/§6/§9/§10 and ELLIS_MANUAL_TODO updated to match. **Never describe this path as dark or unverified again.**

**External sales-progression billing is LIVE on production** as of 2026-10-07 (master @ `a6bcb16c`). Not dark any more.

What shipped (all committed + pushed this session):
- **Card gate** — once `PROGRESSION_BILLING_COLLECT` is on, an external business must have a card on file (proxied by an active Stripe subscription) before it can add OR bring in a sale. Enforced server-side in `createTransaction` (throws `BillingSetupRequiredError`); `businessBillingActive()` helper in `lib/progression/business-stripe.ts`.
- **Pro-rata + 1st-of-month** — the £59 subscription anchors its billing cycle to the 1st of next month (London) with `proration_behavior: create_prorations`, so no charge at card-save; first invoice dated the 1st.
- **£5-at-exchange for brought-in (migrated) sales** — normal sales still accrue £5 at add; migrated ones accrue at exchange (`maybeStampExchange`).
- **Bring-in-a-sale (migration)** — `migrateSaleAction` + `getMigrationWindow` (48h from first migration, derived from earliest migrated sale's createdAt, no schema field). Screens: `AddCardGateModal`, `BringInSaleDrawer` (reuses `ReconcileMilestonePicker` + `app/claim/styles/claim-flow.css`), `BusinessSalesActions`, wired into `app/agent/clients/[agencyId]/page.tsx`.
- Audit hardening: no duplicate subscription (adopt-existing + idempotency key), no duplicate/lost £5 (per-sale idempotency key + requires a subscription before pushing), team-change gated behind the collect flag.

Decisions locked: **NO free first £5 sale** (every sale is £5 from the first — founder, 2026-10-07). The £5 shows on the business's "This month" bill in Settings **instantly** at add (counted via `businessPerSaleChargedAt` month window in `business-billing.ts`); the money is collected on the 1st via the daily 05:00 cron pushing invoice items onto the subscription invoice.

Prod DB state: wiped the external-SP side to a **clean slate** 2026-10-07 — deleted 2 test businesses (Sales Prognosis TA, Nat'S Progressors) + 4 test users (Nigel Clark, Natalie Mills, Tim Mills, Reggie Carter, all `ellisaskey+…`). **KEPT** "The Sales Progressor" (`progression_business_tsp`, no members). Prod DB = `PROD_DATABASE_URL` in .env (ref gmkfustgwipgihpmpjpr); the default `DATABASE_URL` is STAGING — always target prod explicitly for prod ops.

Env (founder-set in Vercel): `PROGRESSION_BUSINESSES_ENABLED=true`, `PROGRESSION_BILLING_COLLECT=true`, Stripe keys + prices (`STRIPE_PRICE_BUSINESS_BASE` £59, `STRIPE_PRICE_BUSINESS_SEAT` £39) + webhook secret. Note: whether these are TEST or LIVE Stripe keys determines real-money vs 4242-only; no `STRIPE_SECRET_KEY` in local .env so I can't call Stripe from here.

**STILL TO VERIFY (never run against Stripe before):** first real signup is the test — card-save must create a subscription with NO immediate charge (first invoice dated the 1st), the webhook (`invoice.paid`/`invoice.payment_failed`) must fire in the same mode as the keys, and the pro-rata/anchor behaviour must match. See [[reminders_reliability_audit]] style caveat. Remaining audit items (recommended/optional) still open: see the billing-settings audit artifact.
