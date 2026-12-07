---
name: reference_production_stripe_account
description: Which of the two Stripe accounts holds real TSP revenue (and which is the decoy)
metadata: 
  node_type: memory
  type: reference
  originSessionId: a8e07f5a-006e-4e9d-aae1-1075ea243328
---

Production Stripe (real money — business→TSP subscriptions + £5/sale) lives in the **"TSP"** account, `acct_1UNqo0FJibD43diI`. This is the account the production app's live `STRIPE_SECRET_KEY` charges into, and it holds the real paying progression businesses (Moves by Wright, Charterhouse Sales Progression, etc.). Documented in code at [lib/progression/business-stripe.ts:3](lib/progression/business-stripe.ts#L3).

There is a SECOND, separate Stripe account — **"The Sales Progressor"**, `acct_1T2t4eFWJ4kmJL5V` — which is NOT where the money is (only demo-ish customers: EXP-DB, Oplah, Akeman, Meldone; £0 volume). Ellis's Stripe login lands on this one by default and its account-member list shows only itself, so the real account is reached via the org/account switcher, not the "accounts you're a member of" list. Caused real "am I in the wrong account?" confusion on 2026-12-02.

Rule of thumb: real revenue = org "TSP" = `...D43diI`. Both are Live mode; this is an account split, not a test/live-mode issue.
