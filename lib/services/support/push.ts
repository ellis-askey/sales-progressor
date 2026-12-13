// lib/services/support/push.ts
// Support messenger (Business OS Batch 5, M2) — admin web-push dispatch.
//
// Pushes a notification to the TSP admin's registered devices when a CUSTOMER
// sends a support message (doc 07 §8 admin side). Deliberately parallel to
// lib/services/push.ts (portal/agent push) rather than extending it: support
// subscriptions live in their own table (SupportPushSubscription), are pruned
// by disabling (not deleting), and the payload rules differ — ids and the org
// name only, NEVER message content (doc 07 §9).
//
// Like service.ts, this module is authorisation-AGNOSTIC: it has no auth
// imports and trusts its caller. Authorisation lives at the action/route
// layer (the superadmin-gated /api/command/support/push route for
// registration; the customer send actions for dispatch).
//
// The actual web-push transport is injected as a typed WebPushSender seam so
// the dispatch logic is fully testable without the dependency, network or
// keys. createLiveWebPushSender() builds the real one from the "web-push"
// package + VAPID env vars, degrading to null (never crashing) when either
// is absent.

import { prisma } from "@/lib/prisma";

/** Transport seam: deliver one payload to one push endpoint.
 *  `gone: true` means the endpoint no longer exists (HTTP 404/410) and the
 *  subscription should be pruned. */
export type WebPushSender = (
  subscription: { endpoint: string; keys: { p256dh: string; auth: string } },
  payload: string,
) => Promise<{ ok: true } | { ok: false; gone: boolean; error: string }>;

/** Builds the live sender, or null when push is not configured here:
 *  requires VAPID_PUBLIC_KEY + VAPID_PRIVATE_KEY + VAPID_SUBJECT and an
 *  importable "web-push" package. Never throws — a missing dependency or
 *  missing keys mean "push is off", not an error. */
export async function createLiveWebPushSender(): Promise<WebPushSender | null> {
  const publicKey = process.env.VAPID_PUBLIC_KEY;
  const privateKey = process.env.VAPID_PRIVATE_KEY;
  const subject = process.env.VAPID_SUBJECT;
  if (!publicKey || !privateKey || !subject) return null;

  let webpush: typeof import("web-push");
  try {
    const mod = await import("web-push");
    // CJS/ESM interop: webpack/turbopack may expose the module directly or
    // under .default depending on how the chunk was built.
    webpush = (mod as { default?: typeof import("web-push") }).default ?? mod;
  } catch {
    // Optional dependency not installed — degrade gracefully (doc 07 §12:
    // push activates only once keys + package are present).
    return null;
  }

  return async (subscription, payload) => {
    try {
      webpush.setVapidDetails(subject, publicKey, privateKey);
      await webpush.sendNotification(subscription, payload);
      return { ok: true };
    } catch (err) {
      const status = (err as { statusCode?: number }).statusCode;
      return {
        ok: false,
        gone: status === 404 || status === 410,
        error: err instanceof Error ? err.message : String(err),
      };
    }
  };
}

/** True when support push can actually send from this environment
 *  (env keys present AND the web-push package importable). */
export async function isSupportPushConfigured(): Promise<boolean> {
  return (await createLiveWebPushSender()) !== null;
}

/** Register (or refresh) a device subscription for an admin user. Upsert by
 *  endpoint: re-registration refreshes lastSeenAt, clears disabledAt and
 *  reassigns the owning user. */
export async function registerSupportPushSubscription(
  userId: string,
  input: { endpoint: string; p256dh: string; auth: string; userAgent?: string | null },
): Promise<void> {
  await prisma.supportPushSubscription.upsert({
    where: { endpoint: input.endpoint },
    create: {
      userId,
      endpoint: input.endpoint,
      p256dh: input.p256dh,
      auth: input.auth,
      userAgent: input.userAgent ?? null,
    },
    update: {
      userId,
      p256dh: input.p256dh,
      auth: input.auth,
      userAgent: input.userAgent ?? null,
      lastSeenAt: new Date(),
      disabledAt: null,
    },
  });
}

/** Remove a device subscription (explicit "turn off" from the UI). */
export async function removeSupportPushSubscription(endpoint: string): Promise<void> {
  await prisma.supportPushSubscription.deleteMany({ where: { endpoint } });
}

/** Disable every subscription owned by a user (sign-out privacy: the device
 *  stops receiving support push until it re-registers). */
export async function disableSupportPushForUser(userId: string): Promise<void> {
  await prisma.supportPushSubscription.updateMany({
    where: { userId, disabledAt: null },
    data: { disabledAt: new Date() },
  });
}

export interface SupportPushDispatchResult {
  dispatched: number;
  pruned: number;
  skipped:
    | null
    | "already_dispatched"
    | "message_not_found"
    | "not_customer_message"
    | "no_subscriptions";
}

/** Dispatch admin push for one support message.
 *
 *  Dedupe is ATOMIC: the first thing this does is claim the message by setting
 *  pushDispatchedAt where it is still null — a concurrent or retried call
 *  finds count 0 and skips, so one message can never notify twice.
 *
 *  Only CUSTOMER-originated messages push (senderKind === "customer"); TSP
 *  replies must never notify the TSP's own devices. The payload is minimal by
 *  design (doc 07 §9): org display name + deep link + per-conversation tag —
 *  never the message content. Endpoints reported gone (404/410) are disabled. */
export async function sendSupportPushForMessage(
  messageId: string,
  sender: WebPushSender,
): Promise<SupportPushDispatchResult> {
  // (a) Atomic dedupe claim.
  const claim = await prisma.supportMessage.updateMany({
    where: { id: messageId, pushDispatchedAt: null },
    data: { pushDispatchedAt: new Date() },
  });
  if (claim.count === 0) return { dispatched: 0, pruned: 0, skipped: "already_dispatched" };

  // (b) Load the message + its conversation's org identity.
  const message = await prisma.supportMessage.findUnique({
    where: { id: messageId },
    select: {
      id: true,
      senderKind: true,
      conversationId: true,
      conversation: { select: { agencyId: true, businessId: true } },
    },
  });
  if (!message) return { dispatched: 0, pruned: 0, skipped: "message_not_found" };
  if (message.senderKind !== "customer") {
    return { dispatched: 0, pruned: 0, skipped: "not_customer_message" };
  }

  // (c) Active admin device subscriptions.
  const subscriptions = await prisma.supportPushSubscription.findMany({
    where: { disabledAt: null },
    select: { id: true, endpoint: true, p256dh: true, auth: true },
  });
  if (subscriptions.length === 0) return { dispatched: 0, pruned: 0, skipped: "no_subscriptions" };

  // (d) Minimal payload — org display name only, NEVER message content. The
  // tag collapses stacked notifications to one per conversation.
  let orgName = "a customer";
  if (message.conversation.agencyId) {
    const agency = await prisma.agency.findUnique({
      where: { id: message.conversation.agencyId },
      select: { name: true },
    });
    if (agency?.name) orgName = agency.name;
  } else if (message.conversation.businessId) {
    const business = await prisma.progressionBusiness.findUnique({
      where: { id: message.conversation.businessId },
      select: { name: true },
    });
    if (business?.name) orgName = business.name;
  }
  const payload = JSON.stringify({
    title: "Support",
    body: `New message from ${orgName}`,
    url: `/command/support?c=${message.conversationId}`,
    tag: `support-${message.conversationId}`,
  });

  // (e) Send to each device; disable endpoints that are gone.
  const delivered: string[] = [];
  const gone: string[] = [];
  await Promise.allSettled(
    subscriptions.map(async (sub) => {
      const result = await sender(
        { endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } },
        payload,
      );
      if (result.ok) delivered.push(sub.id);
      else if (result.gone) gone.push(sub.id);
    }),
  );
  if (delivered.length > 0) {
    await prisma.supportPushSubscription.updateMany({
      where: { id: { in: delivered } },
      data: { lastNotifiedAt: new Date() },
    });
  }
  if (gone.length > 0) {
    await prisma.supportPushSubscription.updateMany({
      where: { id: { in: gone } },
      data: { disabledAt: new Date() },
    });
  }

  // (f) Honest counts for the caller/logs.
  return { dispatched: delivered.length, pruned: gone.length, skipped: null };
}
