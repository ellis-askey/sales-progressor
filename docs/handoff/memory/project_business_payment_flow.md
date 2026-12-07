---
name: project_business_payment_flow
description: "External sales-prog business billing — model, decisions, and the pre-prod audit blockers being worked through in batches"
metadata: 
  node_type: memory
  type: project
  originSessionId: 105c1be6-a5d1-4ac9-bf8b-854f2d258c4c
---

External progression-business billing (£59/mo base + £39/mo per extra member + £5/sale) went LIVE on prod with real Stripe keys 2026-10-09 (founder did Stripe live-mode setup: live keys, 2 prices, webhook). See [[project_business_billing_golive]] for the earlier go-live.

**Confirmed model + decisions (2026-10-09):**
- **Charging = Model A (keep as-is):** base pro-rata charged on card-add (Stripe `createPreview` gives the EXACT figure, not our estimate); then £59 + that month's £5 sales billed together on the next 1st (sales ride the next invoice). Weekends OK — Stripe charges on the exact date.
- **Card gate:** any sale by anyone (owner/teammate) bills the business's (owner's) card. Owner with no card → add-card modal. Teammate with no card → block, no form: "Your business needs a payment card on file before you can add sales. Please ask [owner] to set one up."
- **Cancellation:** NO bare remove-card. "Update card" always available; "Cancel plan" is the only off-switch → bills 100% of accrued £5s on the live card immediately, then cancels base at period-end. Failed final charge → normal dunning.
- **Dunning:** mirror the agency model (7-day grace → block new sales; files in progress keep running). Artifact approved. payment-block.ts is the agency template (ok/warning/blocked).
- **Billing-page display:** "This month" must stop showing flat £59 — show the real pro-rata charged + sales-billed-on-1st timing (the £59-vs-£43.11 confusion).

**The add-a-card modal** is `components/progression/AddCardGateModal.tsx` (self-contained portal, theme-aware, enter/exit anim, iOS scroll-lock, Stripe-exact "Due today"). Rendered at the ROOT of NewSaleFlow (not inside the submit block — that was the "modal never appears" bug). `getBusinessFirstChargePreview` in business-stripe.ts (Stripe createPreview, falls back to computeFirstChargeEstimate).

**Pre-prod audit (2026-10-09) — 7 BLOCKERS, working in batches:**
1. 3-D Secure from the add-sale modal loses the sale (returnUrl hardcoded to /agent/settings/billing). 4242 test hid it.
2. Teammate invite before a card creates a fake "live" incomplete subscription (root: billingActive = "subscription exists" not "has a card"). Fix: syncBusinessSubscription must NOT create a sub without a default payment method.
3. No cancel/stop-billing path anywhere (build Cancel plan per decision above).
4. Stripe-cancelled subscription never noticed — no webhook for customer.subscription.deleted → stale stripeSubscriptionId keeps billingActive true, £5s stranded.
5. Failed business card does nothing — ProgressionBusiness.paymentFailedAt/newFileCreationBlockedAt are dead flags (nothing reads them; wire the dunning).
6. Director handover (switchServiceTypeAction, transactions.ts ~1659) tags the business but never stamps businessPerSaleChargedAt and skips the card gate → free live sale.
7. Non-3DS "card saved but plan didn't start" has no working retry (only the 3DS/justReturned path has one).

**Rough-edge + polish batch — DONE on staging 2026-10-09, 4 commits NOT pushed** (after the 7 blockers, also unpushed):
- Items 1 (getDefaultCard-null re-shows form) + 2 (3DS-failed silent) were already defended by the blocker batch (getDefaultCard catches→null + `active` prop on BusinessPaymentMethod; authFailed message wired) — verified, no new code.
- cancelTeamInviteAction (hard-deletes a pending invite so email frees + drops £39 seat; accepted members still Remove/deactivate); seat-sync failures now return a non-fatal `warning` on ActionResult → warning toast on /agent/team (invite/remove/cancel).
- CardCaptureForm (shared w/ agency billing): Try-again on SetupIntent fetch fail; Save disabled until PaymentElement onReady, stays disabled + reload on onLoadError; spinners + fade on loading/save.
- BusinessCardCapture + BusinessPaymentMethod: cross-fade state swaps (BccStyles/BpmStyles, reduced-motion aware).
- Gate modal RESUME: NewSaleFlow keeps pendingResume {memo+File | manual | submit}; AddCardGateModal gains onSaved → billingSatisfied flips gate off locally → replays the action. Modal focus-trap + initial focus + restore-on-close added.
- Billing "this month": live plan now shows TWO timed groups (Subscription "taken on the 1st" + "Sales added this month" on next-month invoice), no false combined total; first-month pro-rata keeps its single "Due when you add a card".
**Second re-audit (2026-10-09) — 1 defect fixed + 2 gaps fixed (all staging, NOT pushed):**
- Verified solid: business dunning IS wired through the webhook (matches by stripeCustomerId when the invoice isn't an agency Invoice row); subscription.deleted clears stripeSubscriptionId; director handover gates on billingActive + not-blocked and stamps the £5.
- Defect (introduced by cancel-invite work): cancelTeamInviteAction delete was unguarded → wrapped try/catch, falls back to deactivate.
- Gap 2 FIXED: after Cancel plan the page read "live"; now reads cancel schedule live from Stripe (getBusinessPlanSchedule) → "Your plan ends on <date>" + "Keep my plan" reactivate (reactivateBusinessSubscription/reactivateBusinessPlanAction).
- Gap 1 FIXED: 3-DS card-add from the add-sale modal returned to BILLING; now BusinessCardCapture/AddCardGateModal take returnPath, new-sale gate passes /agent/transactions/new, NewSaleFlow handles ?saved=1 return (starts sub, clears gate, toast). Residual: dropped-memo File can't survive the bank redirect (re-drop needed); inline non-3DS save still resumes exactly.

Unpushed commits on staging: 7-blocker batch + test-mock repair + 4 rough-edge/polish + delete-guard + 2 gap fixes. Awaiting founder "push". Live Stripe end-to-end on staging still not run (needs a real test card driven through the UI).
