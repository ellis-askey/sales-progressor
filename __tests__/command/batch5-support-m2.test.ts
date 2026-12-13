/**
 * Business OS Batch 5 — Support messenger (M2): push dispatch + PWA guards.
 *
 * DB-free. The Prisma client module is mocked wholesale (jest.mock below), so
 * the dispatch logic runs against in-memory fakes; the transport is the typed
 * WebPushSender seam. Static source guards prove the privacy/scope properties
 * of the service-worker + manifest routes and the superadmin gate on the push
 * API, straight from the committed source.
 */
import * as fs from "fs";
import * as path from "path";

jest.mock("@/lib/prisma", () => ({
  prisma: {
    supportMessage: {
      updateMany: jest.fn(),
      findUnique: jest.fn(),
    },
    supportPushSubscription: {
      findMany: jest.fn(),
      updateMany: jest.fn(),
      upsert: jest.fn(),
      deleteMany: jest.fn(),
    },
    agency: { findUnique: jest.fn() },
    progressionBusiness: { findUnique: jest.fn() },
  },
}));

import { prisma } from "@/lib/prisma";
import {
  sendSupportPushForMessage,
  createLiveWebPushSender,
  isSupportPushConfigured,
  type WebPushSender,
} from "@/lib/services/support/push";

const mocked = prisma as unknown as {
  supportMessage: {
    updateMany: jest.Mock;
    findUnique: jest.Mock;
  };
  supportPushSubscription: {
    findMany: jest.Mock;
    updateMany: jest.Mock;
    upsert: jest.Mock;
    deleteMany: jest.Mock;
  };
  agency: { findUnique: jest.Mock };
  progressionBusiness: { findUnique: jest.Mock };
};

const CONVO_ID = "convo_123";
const MESSAGE_ID = "msg_456";
const SECRET_BODY = "SECRET CUSTOMER MESSAGE CONTENT do not leak";

function customerMessageFixture() {
  return {
    id: MESSAGE_ID,
    senderKind: "customer",
    body: SECRET_BODY, // not selected by the service, but present in the DB row
    conversationId: CONVO_ID,
    conversation: { agencyId: "agency_1", businessId: null },
  };
}

function subscriptionFixture(id = "sub_1") {
  return { id, endpoint: `https://push.example/${id}`, p256dh: "p", auth: "a" };
}

function okSender(): jest.MockedFunction<WebPushSender> {
  const fn = jest.fn() as jest.MockedFunction<WebPushSender>;
  fn.mockResolvedValue({ ok: true });
  return fn;
}

beforeEach(() => {
  jest.clearAllMocks();
  mocked.supportMessage.updateMany.mockResolvedValue({ count: 1 });
  mocked.supportMessage.findUnique.mockResolvedValue(customerMessageFixture());
  mocked.supportPushSubscription.findMany.mockResolvedValue([subscriptionFixture()]);
  mocked.supportPushSubscription.updateMany.mockResolvedValue({ count: 1 });
  mocked.agency.findUnique.mockResolvedValue({ name: "Hartwell Estates" });
  mocked.progressionBusiness.findUnique.mockResolvedValue(null);
});

describe("sendSupportPushForMessage — atomic dedupe", () => {
  it("dispatches once; a second call for the same message is skipped", async () => {
    const sender = okSender();
    // First call wins the claim (count 1), second finds it already stamped (count 0).
    mocked.supportMessage.updateMany
      .mockResolvedValueOnce({ count: 1 })
      .mockResolvedValueOnce({ count: 0 });

    const first = await sendSupportPushForMessage(MESSAGE_ID, sender);
    const second = await sendSupportPushForMessage(MESSAGE_ID, sender);

    expect(first).toEqual({ dispatched: 1, pruned: 0, skipped: null });
    expect(second).toEqual({ dispatched: 0, pruned: 0, skipped: "already_dispatched" });
    expect(sender).toHaveBeenCalledTimes(1);
    // The claim is the where-null updateMany — the atomic guard.
    expect(mocked.supportMessage.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: MESSAGE_ID, pushDispatchedAt: null },
      }),
    );
  });
});

describe("sendSupportPushForMessage — sender-side rules", () => {
  it("TSP-authored messages never push", async () => {
    const sender = okSender();
    mocked.supportMessage.findUnique.mockResolvedValue({
      ...customerMessageFixture(),
      senderKind: "tsp",
    });

    const result = await sendSupportPushForMessage(MESSAGE_ID, sender);

    expect(result).toEqual({ dispatched: 0, pruned: 0, skipped: "not_customer_message" });
    expect(sender).not.toHaveBeenCalled();
  });

  it("payload is minimal: org name + deep link + tag, never message content", async () => {
    const sender = okSender();
    await sendSupportPushForMessage(MESSAGE_ID, sender);

    expect(sender).toHaveBeenCalledTimes(1);
    const [subscription, rawPayload] = sender.mock.calls[0];
    expect(subscription).toEqual({
      endpoint: "https://push.example/sub_1",
      keys: { p256dh: "p", auth: "a" },
    });
    const payload = JSON.parse(rawPayload);
    expect(payload).toEqual({
      title: "Support",
      body: "New message from Hartwell Estates",
      url: `/command/support?c=${CONVO_ID}`,
      tag: `support-${CONVO_ID}`,
    });
    // No message content anywhere in the wire payload.
    expect(rawPayload).not.toContain("SECRET");
    expect(rawPayload).not.toContain(SECRET_BODY);
  });

  it("gone:true prunes the subscription (disabledAt set, counted as pruned)", async () => {
    const sender = jest.fn() as jest.MockedFunction<WebPushSender>;
    sender.mockResolvedValue({ ok: false, gone: true, error: "410 Gone" });

    const result = await sendSupportPushForMessage(MESSAGE_ID, sender);

    expect(result).toEqual({ dispatched: 0, pruned: 1, skipped: null });
    expect(mocked.supportPushSubscription.updateMany).toHaveBeenCalledWith({
      where: { id: { in: ["sub_1"] } },
      data: { disabledAt: expect.any(Date) },
    });
  });

  it("no active subscriptions → skipped without sending", async () => {
    const sender = okSender();
    mocked.supportPushSubscription.findMany.mockResolvedValue([]);

    const result = await sendSupportPushForMessage(MESSAGE_ID, sender);

    expect(result).toEqual({ dispatched: 0, pruned: 0, skipped: "no_subscriptions" });
    expect(sender).not.toHaveBeenCalled();
    // Only ACTIVE subscriptions are ever loaded.
    expect(mocked.supportPushSubscription.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { disabledAt: null } }),
    );
  });
});

describe("createLiveWebPushSender — graceful degradation", () => {
  const ENV_KEYS = ["VAPID_PUBLIC_KEY", "VAPID_PRIVATE_KEY", "VAPID_SUBJECT"] as const;
  const saved: Record<string, string | undefined> = {};

  beforeEach(() => {
    for (const k of ENV_KEYS) {
      saved[k] = process.env[k];
      delete process.env[k];
    }
  });

  afterEach(() => {
    for (const k of ENV_KEYS) {
      if (saved[k] === undefined) delete process.env[k];
      else process.env[k] = saved[k];
    }
  });

  it("returns null when the VAPID env vars are absent", async () => {
    expect(await createLiveWebPushSender()).toBeNull();
    expect(await isSupportPushConfigured()).toBe(false);
  });

  it("returns null when only some env vars are present", async () => {
    process.env.VAPID_PUBLIC_KEY = "pub";
    process.env.VAPID_PRIVATE_KEY = "priv";
    // VAPID_SUBJECT still missing.
    expect(await createLiveWebPushSender()).toBeNull();
  });
});

// ── Static source guards ──────────────────────────────────────────────────────

const ROOT = path.join(__dirname, "..", "..");
const read = (rel: string) => fs.readFileSync(path.join(ROOT, rel), "utf8");

describe("service-worker route — scope + zero caching (privacy)", () => {
  const SW_ROUTE = read("app/command/support/sw.js/route.ts");

  it("grants the /command/support scope via Service-Worker-Allowed", () => {
    expect(SW_ROUTE).toContain('"Service-Worker-Allowed": "/command/support"');
  });

  it("the SW source registers NO fetch handler and never opens Cache Storage", () => {
    expect(SW_ROUTE).not.toMatch(/addEventListener\(\s*["']fetch["']/);
    expect(SW_ROUTE).not.toMatch(/caches\.open/);
    expect(SW_ROUTE).not.toMatch(/caches\.match/);
    // It DOES handle push + notificationclick.
    expect(SW_ROUTE).toMatch(/addEventListener\("push"/);
    expect(SW_ROUTE).toMatch(/addEventListener\("notificationclick"/);
  });
});

describe("manifest route — scoped to the support workspace only", () => {
  const MANIFEST_ROUTE = read("app/command/support/manifest/route.ts");

  it("scopes and starts at /command/support, standalone", () => {
    expect(MANIFEST_ROUTE).toMatch(/scope:\s*"\/command\/support"/);
    expect(MANIFEST_ROUTE).toMatch(/start_url:\s*"\/command\/support"/);
    expect(MANIFEST_ROUTE).toMatch(/display:\s*"standalone"/);
    expect(MANIFEST_ROUTE).toContain("application/manifest+json");
  });

  it("is linked from the support page metadata, not a global layout", () => {
    const PAGE = read("app/command/(protected)/support/page.tsx");
    expect(PAGE).toMatch(/manifest:\s*"\/command\/support\/manifest"/);
  });
});

describe("push API route — superadmin gate (same token as other command routes)", () => {
  const PUSH_ROUTE = read("app/api/command/support/push/route.ts");

  it("uses the house superadmin guard and 403s otherwise", () => {
    // Identical guard token to e.g. app/api/command/search/route.ts.
    expect(PUSH_ROUTE).toMatch(/hasSuperAdminPowers\(session\)/);
    expect(PUSH_ROUTE).toMatch(/status:\s*403/);
    // Every method is gated.
    for (const method of ["GET", "POST", "DELETE"]) {
      expect(PUSH_ROUTE).toMatch(new RegExp(`export async function ${method}`));
    }
  });

  it("registers for the SESSION user and never exposes the private key", () => {
    expect(PUSH_ROUTE).toMatch(/registerSupportPushSubscription\(session\.user\.id/);
    expect(PUSH_ROUTE).toMatch(/NEXT_PUBLIC_VAPID_PUBLIC_KEY \?\? process\.env\.VAPID_PUBLIC_KEY/);
    // The private key must never be read by this route.
    expect(PUSH_ROUTE).not.toMatch(/VAPID_PRIVATE_KEY/);
  });
});

describe("customer send actions dispatch push, failure-isolated", () => {
  const ACTIONS = read("app/actions/support.ts");

  it("both customer send paths call the safe dispatcher", () => {
    expect(ACTIONS.match(/dispatchSupportPushSafe\(/g)?.length ?? 0).toBeGreaterThanOrEqual(3);
    expect(ACTIONS).toMatch(/createLiveWebPushSender/);
    expect(ACTIONS).toMatch(/sendSupportPushForMessage/);
  });
});
