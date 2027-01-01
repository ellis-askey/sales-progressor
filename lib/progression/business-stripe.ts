// Stripe wiring for business->TSP billing (Arc B4). LIVE IN PRODUCTION as of
// 2026-11-01 — it is taking real money (confirmed via the live Stripe dashboard,
// acct_1UNqo0FJibD43diI). Every entry point here is gated by
// progressionBillingCollectEnabled() in its CALLER, and the functions no-op if
// Stripe isn't configured or the subscription prices aren't set — but in prod the
// collect flag is ON and the prices + live keys exist, so charges happen for real.
//
// Model: a Stripe subscription (base price £59 qty 1 + seat price £39 qty = extra
// members) handles the recurring charge; the £5 per-sale charges are pushed as
// one-off pending invoice items that ride the subscription's next invoice.
//
// Go-live done (founder): two recurring Stripe Prices (£59/mo, £39/mo) created,
// STRIPE_PRICE_BUSINESS_BASE / STRIPE_PRICE_BUSINESS_SEAT + PROGRESSION_BILLING_COLLECT=true
// set in production against LIVE Stripe keys. Real subscriptions, prorated first
// invoices, per-sale items and the failed-payment webhook path have all run in prod.

import { prisma } from "@/lib/prisma";
import { getStripeClient, isStripeConfigured } from "@/lib/stripe";
import { getBusinessBillingSummary, BUSINESS_PER_SALE_PENCE, computeFirstChargeEstimate, type BusinessFirstChargePreview } from "./business-billing";
import { billingMonthRange } from "@/lib/billing/period";

/** Error thrown when a sale is created for an external business that has no
 *  billing set up (no card on file) while collection is live. The action layer
 *  catches this and tells the UI to open the add-a-card prompt. */
export class BillingSetupRequiredError extends Error {
  constructor() {
    super("Add a payment card to start adding sales.");
    this.name = "BillingSetupRequiredError";
  }
}

/** Whether an external business has billing set up (a card on file + active plan).
 *  A subscription only exists after a card was captured (syncBusinessSubscription
 *  promotes the card then creates it), so its presence is our "card on file"
 *  signal. Used by the add-sale / bring-in-a-sale gate once collection is live. */
export async function businessBillingActive(businessId: string, db: import("@prisma/client").Prisma.TransactionClient = prisma): Promise<boolean> {
  const business = await db.progressionBusiness.findUnique({
    where: { id: businessId },
    select: { stripeSubscriptionId: true },
  });
  return !!business?.stripeSubscriptionId;
}

function basePriceId(): string | undefined { return process.env.STRIPE_PRICE_BUSINESS_BASE; }
function seatPriceId(): string | undefined { return process.env.STRIPE_PRICE_BUSINESS_SEAT; }

/** The EXACT "Due today" the business will be charged the moment they add a card,
 *  straight from Stripe's own proration preview — so the modal figure matches the
 *  charge to the penny (Stripe, not us, decides the clock-change hour + rounding).
 *  Previews the same subscription syncBusinessSubscription creates (base + seats,
 *  billing_cycle_anchor on the 1st, create_prorations). Falls back to our own
 *  by-second estimate if Stripe isn't configured, the prices aren't set, or the
 *  preview errors. The date/label fields always come from the estimate. */
export async function getBusinessFirstChargePreview(businessId: string, now: Date = new Date()): Promise<BusinessFirstChargePreview> {
  const estimate = await computeFirstChargeEstimate(businessId, now);
  const base = basePriceId();
  const seat = seatPriceId();
  if (!isStripeConfigured() || !base || !seat) return estimate;

  try {
    const customerId = await ensureStripeCustomerForBusiness(businessId);
    if (!customerId) return estimate;

    const memberCount = await prisma.user.count({ where: { progressionBusinessId: businessId, deactivatedAt: null } });
    const extraMembers = Math.max(0, memberCount - 1);
    const items: { price: string; quantity: number }[] = [{ price: base, quantity: 1 }];
    if (extraMembers > 0) items.push({ price: seat, quantity: extraMembers });

    const cycleAnchor = Math.floor(billingMonthRange(now).end.getTime() / 1000);
    const stripe = getStripeClient();
    const inv = await stripe.invoices.createPreview({
      customer: customerId,
      subscription_details: {
        items,
        billing_cycle_anchor: cycleAnchor,
        proration_behavior: "create_prorations",
      },
    });
    // amount_due is the pence total Stripe would charge for this first (prorated)
    // invoice — exactly what lands on the card.
    if (typeof inv.amount_due === "number") return { ...estimate, dueTodayPence: inv.amount_due };
  } catch (err) {
    console.error(`[business-billing] exact proration preview failed for ${businessId}:`, err);
  }
  return estimate;
}

/** Create (or reuse) the business's Stripe customer. Returns null if Stripe is
 *  unconfigured or the business is missing. Mirrors the agency setup-intent path. */
export async function ensureStripeCustomerForBusiness(businessId: string): Promise<string | null> {
  if (!isStripeConfigured()) return null;
  const business = await prisma.progressionBusiness.findUnique({
    where: { id: businessId },
    select: { name: true, stripeCustomerId: true },
  });
  if (!business) return null;

  const stripe = getStripeClient();

  // Reuse the stored customer only if it STILL exists in Stripe. If it was
  // deleted (e.g. during testing), self-heal by creating a fresh one rather than
  // failing every call with "No such customer".
  if (business.stripeCustomerId) {
    try {
      const existing = await stripe.customers.retrieve(business.stripeCustomerId);
      if (!("deleted" in existing && existing.deleted)) return business.stripeCustomerId;
    } catch {
      // not found / deleted — fall through to create a fresh customer
    }
  }

  const customer = await stripe.customers.create({
    name: business.name,
    metadata: { progressionBusinessId: businessId },
  });
  await prisma.progressionBusiness.update({ where: { id: businessId }, data: { stripeCustomerId: customer.id } });
  return customer.id;
}

/** Create or update the business's subscription so its seat quantity matches the
 *  current active member count (£59 base + £39 per extra member). No-op until the
 *  prices are configured. Call after a card is captured and when the team changes. */
export async function syncBusinessSubscription(businessId: string): Promise<boolean> {
  if (!isStripeConfigured()) return false;
  const base = basePriceId();
  const seat = seatPriceId();
  if (!base || !seat) return false; // prices not set up yet — stays dark

  const customerId = await ensureStripeCustomerForBusiness(businessId);
  if (!customerId) return false;

  const { extraMembers } = await getBusinessBillingSummary(businessId);
  const stripe = getStripeClient();

  // The card captured via SetupIntent is attached to the customer but is NOT its
  // default. A charge_automatically subscription has nothing to charge without a
  // default payment method, so promote the customer's most recent card to the
  // default before creating the subscription. (Without this, the first invoice
  // can't be paid and the subscription never completes.)
  const customer = await stripe.customers.retrieve(customerId);
  const existingDefault = "deleted" in customer ? null : customer.invoice_settings?.default_payment_method;
  let hasCard = !!existingDefault;
  if (!existingDefault) {
    const pms = await stripe.paymentMethods.list({ customer: customerId, type: "card", limit: 1 });
    if (pms.data[0]) {
      await stripe.customers.update(customerId, {
        invoice_settings: { default_payment_method: pms.data[0].id },
      });
      hasCard = true;
    }
  }

  const business = await prisma.progressionBusiness.findUnique({
    where: { id: businessId },
    select: { stripeSubscriptionId: true },
  });

  // Resolve the subscription id safely. Never create a second subscription: if our
  // record is missing but Stripe already has a live one for this customer (our DB
  // lost the id, or a concurrent run just created it), adopt that one instead.
  let subscriptionId = business?.stripeSubscriptionId ?? null;
  if (!subscriptionId) {
    const existing = await stripe.subscriptions.list({ customer: customerId, status: "all", limit: 10 });
    const live = existing.data.find((s) => s.status !== "canceled" && s.status !== "incomplete_expired");
    if (live) {
      if (live.status === "incomplete") return false;
      subscriptionId = live.id;
      await prisma.progressionBusiness.update({ where: { id: businessId }, data: { stripeSubscriptionId: live.id } });
    }
  }

  if (!subscriptionId) {
    // Never CREATE a subscription without a card on file. A team-invite / cron sync
    // can call this before any card exists; creating a charge_automatically sub then
    // yields an *incomplete* subscription that reads as "billing active" with nothing
    // to charge (the fake-live-plan bug). Only the card-save flow, where a card was
    // just attached, gets past here to create. Seat reconciles on an EXISTING sub
    // still run below.
    if (!hasCard) return false;
    const items: { price: string; quantity: number }[] = [{ price: base, quantity: 1 }];
    if (extraMembers > 0) items.push({ price: seat, quantity: extraMembers });
    // Bill on the 1st of each month, pro-rata for the partial first month: anchor
    // the cycle to midnight on the 1st of next month (London) so Stripe charges the
    // prorated remainder of this month on the first invoice now, then the full £59
    // on the 1st each month thereafter.
    const cycleAnchor = Math.floor(billingMonthRange(new Date()).end.getTime() / 1000);
    // Stable idempotency key so a double-click, or the daily cron overlapping the
    // card-save, can't create two subscriptions (and double-charge the £59).
    const sub = await stripe.subscriptions.create(
      {
        customer: customerId,
        items,
        collection_method: "charge_automatically",
        billing_cycle_anchor: cycleAnchor,
        proration_behavior: "create_prorations",
        metadata: { progressionBusinessId: businessId },
      },
      { idempotencyKey: `business-sub-create-${businessId}` },
    );
    if (sub.status !== "active" && sub.status !== "trialing") return false;
    await prisma.progressionBusiness.update({ where: { id: businessId }, data: { stripeSubscriptionId: sub.id } });
    return true;
  }

  // Existing (or just-adopted) subscription — reconcile the seat line to the
  // current headcount.
  const sub = await stripe.subscriptions.retrieve(subscriptionId);
  if (["incomplete","incomplete_expired","canceled"].includes(sub.status)) return false;
  const seatItem = sub.items.data.find((i) => i.price.id === seat);
  if (extraMembers > 0) {
    if (seatItem) await stripe.subscriptionItems.update(seatItem.id, { quantity: extraMembers });
    else await stripe.subscriptionItems.create({ subscription: sub.id, price: seat, quantity: extraMembers });
  } else if (seatItem) {
    await stripe.subscriptionItems.del(seatItem.id);
  }
  return true;
}

/** Settle any OPEN (unpaid, finalised) invoices for the business on the spot, using
 *  the card that's now the default — so an owner who updates their card while a
 *  payment is overdue clears the arrears immediately, instead of waiting for Stripe's
 *  next Smart Retry (which can be days away). Call AFTER syncBusinessSubscription,
 *  which promotes the just-added card to the customer's default payment method.
 *
 *  Pays ALL open invoices, not just the newest: leaving an older straggler open would
 *  keep the business in arrears and defeat the point. A decline (or 3-D Secure needed
 *  on the off-session charge) is swallowed — the invoice simply drops back into
 *  Stripe's normal retry schedule, and the card save never fails because of it.
 *
 *  No-op (returns {0,0}) when Stripe isn't configured, there's no customer, or there
 *  are no open invoices — so it's invisible on a healthy first-time card save. */
export async function settleOpenBusinessInvoices(businessId: string): Promise<{ paid: number; failed: number }> {
  if (!isStripeConfigured()) return { paid: 0, failed: 0 };
  const business = await prisma.progressionBusiness.findUnique({
    where: { id: businessId },
    select: { stripeCustomerId: true },
  });
  if (!business?.stripeCustomerId) return { paid: 0, failed: 0 };

  const stripe = getStripeClient();
  // Only `open` invoices are both finalised and unpaid. `draft` isn't chargeable yet;
  // `paid` / `void` / `uncollectible` are done. The status filter also self-dedupes a
  // double-click: an invoice paid by the first call is no longer `open` on the second.
  const open = await stripe.invoices.list({ customer: business.stripeCustomerId, status: "open", limit: 100 });
  let paid = 0;
  let failed = 0;
  for (const inv of open.data) {
    if (!inv.id) continue;
    try {
      const result = await stripe.invoices.pay(inv.id); // charges the customer's default PM (the new card)
      if (result.status === "paid") paid++;
      else failed++;
    } catch {
      // Decline / authentication_required — leave it to Stripe's Smart Retries and the
      // hosted-invoice email. Never fail the card save on an arrears charge.
      failed++;
    }
  }
  return { paid, failed };
}

/** Cancel a business's plan. Collects any accrued £5 per-sale charges IMMEDIATELY
 *  on the card still on file (so cancellation can't be used to dodge them), then
 *  cancels the £59 base at period-end — they keep the month they've already paid
 *  for, and aren't charged again. If the final per-sale charge declines, Stripe's
 *  own dunning takes over that invoice. The customer.subscription.deleted webhook
 *  clears our stripeSubscriptionId when the period ends. */
export async function cancelBusinessSubscription(businessId: string): Promise<{ ok: true } | { ok: false; error: string }> {
  if (!isStripeConfigured()) return { ok: false, error: "Billing isn't set up." };
  const business = await prisma.progressionBusiness.findUnique({
    where: { id: businessId },
    select: { stripeCustomerId: true, stripeSubscriptionId: true },
  });
  if (!business?.stripeSubscriptionId) return { ok: false, error: "There's no active plan to cancel." };
  const stripe = getStripeClient();

  // 0. Settle up for every BROUGHT-IN sale still on the books. A migrated sale is
  //    normally charged the £5 only if it reaches exchange — a kindness, so there's no
  //    big bill up front. But on cancellation the business is leaving, so we stamp the
  //    £5 now for every in-progress migrated sale too, so it's collected in the final
  //    invoice below (step 1) alongside the normally-added ones, rather than escaping
  //    when the sale exchanges after the subscription is gone (founder decision).
  await prisma.propertyTransaction.updateMany({
    where: {
      progressionBusinessId: businessId,
      isMigrated: true,
      isDemo: false,
      businessPerSaleChargedAt: null,
      status: { in: ["active", "on_hold"] },
    },
    data: { businessPerSaleChargedAt: new Date() },
  });

  // 1. Collect accrued £5 per-sale charges now, while the card is on file.
  try {
    const pushed = await pushPendingPerSaleItems(businessId);
    if (pushed > 0 && business.stripeCustomerId) {
      const inv = await stripe.invoices.create({ customer: business.stripeCustomerId, collection_method: "charge_automatically" });
      if (inv.id) {
        await stripe.invoices.finalizeInvoice(inv.id);
        await stripe.invoices.pay(inv.id).catch(() => {}); // a decline drops into normal dunning
      }
    }
  } catch (err) {
    console.error(`[business-billing] final per-sale invoice failed for ${businessId}:`, err);
  }

  // 2. Cancel the base at period-end — keep access to the paid month, no next charge.
  await stripe.subscriptions.update(business.stripeSubscriptionId, { cancel_at_period_end: true });
  return { ok: true };
}

/** Whether the business's plan is scheduled to end (cancel-at-period-end), and when.
 *  Read live from Stripe so it can never drift from a stored flag. Returns null if
 *  there's no subscription / Stripe isn't configured / the read blips — the caller
 *  then just shows the normal "live" state rather than erroring. */
export async function getBusinessPlanSchedule(
  businessId: string,
): Promise<{ cancelAtPeriodEnd: boolean; endsAt: Date | null } | null> {
  if (!isStripeConfigured()) return null;
  const business = await prisma.progressionBusiness.findUnique({
    where: { id: businessId },
    select: { stripeSubscriptionId: true },
  });
  if (!business?.stripeSubscriptionId) return null;
  try {
    const stripe = getStripeClient();
    const sub = await stripe.subscriptions.retrieve(business.stripeSubscriptionId);
    const cancelAtPeriodEnd = sub.cancel_at_period_end === true;
    // cancel_at is the instant Stripe will end it (set when cancel_at_period_end is on).
    const endsAt = sub.cancel_at ? new Date(sub.cancel_at * 1000) : null;
    return { cancelAtPeriodEnd, endsAt };
  } catch (err) {
    console.error(`[business-billing] plan schedule read failed for ${businessId}:`, err);
    return null;
  }
}

/** The part-month charge actually taken when the business added its card (the
 *  subscription's FIRST invoice — the pro-rata for the rest of the sign-up month).
 *  Read live from Stripe. Returns the amount + the date it was charged, or null if
 *  there's no subscription / Stripe isn't configured / the read blips. The caller
 *  decides whether to surface it (only meaningful during the month it covered). */
export async function getBusinessSignupCharge(
  businessId: string,
): Promise<{ amountPence: number; chargedAt: Date } | null> {
  if (!isStripeConfigured()) return null;
  const business = await prisma.progressionBusiness.findUnique({
    where: { id: businessId },
    select: { stripeSubscriptionId: true },
  });
  if (!business?.stripeSubscriptionId) return null;
  try {
    const stripe = getStripeClient();
    // The pro-rata charge is the subscription's FIRST invoice. Stripe lists newest
    // first, so the oldest is the last item; a just-signed-up business has only 1-2.
    const invoices = await stripe.invoices.list({ subscription: business.stripeSubscriptionId, limit: 100 });
    const first = invoices.data[invoices.data.length - 1];
    if (!first) return null;
    const amountPence = typeof first.amount_paid === "number" ? first.amount_paid : (first.total ?? 0);
    return { amountPence, chargedAt: new Date(first.created * 1000) };
  } catch (err) {
    console.error(`[business-billing] sign-up charge read failed for ${businessId}:`, err);
    return null;
  }
}

/** Undo a scheduled cancellation — the owner changes their mind before period-end.
 *  Clears cancel_at_period_end so the plan keeps running and billing on the 1st. */
export async function reactivateBusinessSubscription(
  businessId: string,
): Promise<{ ok: true } | { ok: false; error: string }> {
  if (!isStripeConfigured()) return { ok: false, error: "Billing isn't set up." };
  const business = await prisma.progressionBusiness.findUnique({
    where: { id: businessId },
    select: { stripeSubscriptionId: true },
  });
  if (!business?.stripeSubscriptionId) return { ok: false, error: "There's no plan to reactivate." };
  await getStripeClient().subscriptions.update(business.stripeSubscriptionId, { cancel_at_period_end: false });
  return { ok: true };
}

/** Push any accrued-but-unsent £5 per-sale charges to Stripe as pending invoice
 *  items (they ride the next subscription invoice). Idempotent via
 *  businessPerSaleInvoicedAt. Returns how many were pushed. Intended for a daily
 *  cron once collection is live. */
export async function pushPendingPerSaleItems(businessId: string): Promise<number> {
  if (!isStripeConfigured()) return 0;
  const business = await prisma.progressionBusiness.findUnique({
    where: { id: businessId },
    select: { stripeCustomerId: true, stripeSubscriptionId: true },
  });
  // Require BOTH a customer and a subscription: a pending invoice item only ever
  // gets collected by riding the next subscription invoice. Pushing with no
  // subscription would strand the item in Stripe while we still marked the sale
  // invoiced, silently losing the £5. No subscription yet means leave them for the
  // next run.
  if (!business?.stripeCustomerId || !business?.stripeSubscriptionId) return 0;

  const sales = await prisma.propertyTransaction.findMany({
    where: { progressionBusinessId: businessId, businessPerSaleChargedAt: { not: null }, businessPerSaleInvoicedAt: null },
    select: { id: true, propertyAddress: true },
  });
  if (sales.length === 0) return 0;

  const stripe = getStripeClient();
  let pushed = 0;
  for (const s of sales) {
    // Idempotency key per (business, sale): a retry after a half-done run returns
    // the same item instead of charging a second £5. Scoping it to the business
    // (not just the sale) means that if a sale is handed back and later taken on by
    // a DIFFERENT company, that company is charged its own £5 rather than being
    // blocked by the first company's key (the re-handover resets
    // businessPerSaleInvoicedAt so the sale is re-picked under the new business).
    await stripe.invoiceItems.create(
      {
        customer: business.stripeCustomerId,
        amount: BUSINESS_PER_SALE_PENCE,
        currency: "gbp",
        description: `Sale added: ${s.propertyAddress}`,
        metadata: { progressionBusinessId: businessId, transactionId: s.id },
      },
      { idempotencyKey: `business-persale-${businessId}-${s.id}` },
    );
    await prisma.propertyTransaction.update({ where: { id: s.id }, data: { businessPerSaleInvoicedAt: new Date() } });
    pushed++;
  }
  return pushed;
}

/** Daily cron body (C1): for every business with a card on file, reconcile its
 *  subscription seat count and push any accrued £5 per-sale items. Each is
 *  per-business isolated so one failure doesn't abort the pass. No-ops if Stripe
 *  isn't configured. The cron route gates this on the collection switch. */
export async function runBusinessBillingCron(): Promise<{ businesses: number; subscriptionsSynced: number; perSalePushed: number; failures: number }> {
  if (!isStripeConfigured()) return { businesses: 0, subscriptionsSynced: 0, perSalePushed: 0, failures: 0 };
  const businesses = await prisma.progressionBusiness.findMany({
    where: { stripeCustomerId: { not: null } },
    select: { id: true },
  });
  let subscriptionsSynced = 0;
  let perSalePushed = 0;
  let failures = 0;
  for (const b of businesses) {
    try { if(await syncBusinessSubscription(b.id)) subscriptionsSynced++; }
    catch (err) { failures++; console.error(`[business-billing] subscription sync failed for ${b.id}:`, err); }
    try { perSalePushed += await pushPendingPerSaleItems(b.id); }
    catch (err) { failures++; console.error(`[business-billing] per-sale push failed for ${b.id}:`, err); }
  }
  return { businesses: businesses.length, subscriptionsSynced, perSalePushed, failures };
}
