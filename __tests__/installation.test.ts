/** @jest-environment node */
import { NextRequest } from "next/server";
import { POST, DELETE } from "@/app/api/portal/push-subscribe/route";
import { GET } from "@/app/api/portal/manifest/[token]/route";
import { prisma } from "@/lib/prisma";
import { pushToContact } from "@/lib/services/push";
import { day, enableAlerts, hasAlerts, nextAsk, storageKey } from "@/components/agent/installation";
import webpush from "web-push";

jest.mock("@/lib/prisma", () => ({
  prisma: {
    contact: { findUnique: jest.fn() },
    portalPushSubscription: {
      findFirst: jest.fn(),
      findMany: jest.fn(),
      createMany: jest.fn(),
      deleteMany: jest.fn(),
    },
  },
}));
jest.mock("@/lib/portal/preview", () => ({ isAgentPortalView: async () => false }));
jest.mock("web-push", () => ({ setVapidDetails: jest.fn(), sendNotification: jest.fn(async () => {}) }));

test("automatic invitations wait for a useful moment and respect retry limits", () => {
  const ask = (n: number, days: number, client = true, near = false) =>
    nextAsk("install", client, { n, at: 0 }, { near }, days * day);
  expect(ask(0, 1)).toBeNull();
  for (const signal of ["confirmed", "returning", "fresh", "near"])
    expect(nextAsk("install", true, { n: 0, at: 0 }, { [signal]: true }, 0)).toBeTruthy();
  expect(ask(1, 13, true, true)).toBeNull();
  expect(ask(1, 14)).toBe("A2");
  expect(ask(2, 35)).toBeNull();
  expect(ask(2, 2, true, true)).toBeNull();
  expect(ask(2, 3, true, true)).toBe("A3");
  expect(ask(2, 29, false)).toBeNull();
  expect(ask(2, 30, false)).toBe("A3");
  expect(ask(3, 45, true, true)).toBeNull();
  const push = (n: number, days: number, client = true, near = false) =>
    nextAsk("push", client, { n, at: 0 }, { near }, days * day);
  expect(push(0, 0)).toBe("B1");
  expect(push(1, 30)).toBeNull();
  expect(push(1, 3, true, true)).toBe("B2");
  expect(push(1, 13, false)).toBeNull();
  expect(push(1, 14, false)).toBe("B2");
  expect(push(2, 33, true, true)).toBeNull();
});

test("Sarah can receive alerts for both properties without stealing or deleting either subscription", async () => {
  const buyer = { id: "first", token: "private1" },
    seller = { id: "second", token: "private2" };
  expect(storageKey(buyer)).not.toBe(storageKey(seller));
  const origin = "https://fixture.invalid";
  type Row = { id: string; contactId: string; endpoint: string; p256dh: string; auth: string };
  let rows: Row[] = [];
  const db = prisma.portalPushSubscription;
  (prisma.contact.findUnique as jest.Mock).mockImplementation(({ where }) =>
    [buyer, seller].find((a) => a.token === where.portalToken),
  );
  (db.createMany as jest.Mock).mockImplementation(({ data: [r] }) => {
    if (!rows.some((x) => x.endpoint === r.endpoint)) rows.push({ ...r, id: r.endpoint });
  });
  (db.findFirst as jest.Mock).mockImplementation(({ where }) =>
    rows.find((x) => Object.entries(where).every(([k, v]) => x[k as keyof Row] === v)),
  );
  (db.findMany as jest.Mock).mockImplementation(({ where }) =>
    rows.filter((x) => x.contactId === where.contactId),
  );
  (db.deleteMany as jest.Mock).mockImplementation(({ where }) => {
    rows = rows.filter((x) =>
      where.id
        ? !where.id.in.includes(x.id)
        : x.endpoint !== where.endpoint ||
          [buyer, seller].find((a) => a.id === x.contactId)?.token !== where.contact.portalToken,
    );
  });
  const registrations = new Map();
  const serviceWorker = {
    getRegistrations: async () => Array.from(registrations.values()),
    register: async (_: string, { scope }: { scope: string }) => {
      expect(scope).not.toContain("private");
      const sub = { toJSON: () => ({ endpoint: origin + scope, keys: { auth: "auth", p256dh: "key" } }) };
      const reg = {
        scope: origin + scope,
        active: {},
        pushManager: { subscribe: async () => sub, getSubscription: async () => sub },
      };
      registrations.set(scope, reg);
      return reg;
    },
  };
  const Notification = { permission: "granted", requestPermission: async () => "granted" };
  const req = (body: string) => new NextRequest(origin, { method: "POST", body });
  const send = jest.fn(async (_url: string, init: { body: string }) => POST(req(init.body)));
  for (const [name, value] of Object.entries({
    window: { PushManager: {}, Notification },
    Notification,
    navigator: { serviceWorker },
    location: { origin },
    fetch: send,
  }))
    Object.defineProperty(globalThis, name, { configurable: true, value });
  process.env.VAPID_PUBLIC_KEY = "test";
  process.env.VAPID_PRIVATE_KEY = "test";
  const starts = [];
  for (const a of [buyer, seller]) {
    const manifest = await (await GET(req("{}"), { params: Promise.resolve({ token: a.token }) })).json();
    starts.push(manifest.start_url);
    expect(manifest.id).toBe(manifest.start_url);
    expect(await hasAlerts(a)).toBe(false);
    expect(await enableAlerts(a, "AQID")).toBe(true);
  }
  expect(new Set(starts).size).toBe(2);
  expect(await enableAlerts(buyer, "AQID")).toBe(true);
  expect(rows).toHaveLength(2);
  expect(registrations.size).toBe(2);
  const subscription = registrations.values().next().value;
  const sub = (await subscription.pushManager.getSubscription()).toJSON();
  const post = (token: string) => POST(req(JSON.stringify({ token, subscription: sub })));
  expect((await post("unknown")).status).toBe(404);
  expect((await post(seller.token)).status).toBe(409);
  await DELETE(req(JSON.stringify({ token: seller.token, endpoint: sub.endpoint })));
  for (const a of [buyer, seller]) {
    expect(await hasAlerts(a)).toBe(true);
    const payload = { title: "Update", body: "News", url: "/portal/" + a.token };
    expect(await pushToContact(a.id, payload)).toEqual({ delivered: 1 });
    expect(webpush.sendNotification).toHaveBeenLastCalledWith(
      expect.objectContaining({
        endpoint: origin + "/push-files/" + a.id + "/",
      }),
      JSON.stringify(payload),
    );
  }
  (webpush.sendNotification as jest.Mock).mockRejectedValueOnce({ statusCode: 410 });
  expect(await pushToContact(buyer.id, { title: "", body: "", url: "/" })).toEqual({ delivered: 0 });
  expect(await hasAlerts(buyer)).toBe(false);
  expect(await hasAlerts(seller)).toBe(true);
  send.mockResolvedValueOnce(new Response(null, { status: 500 }) as never);
  await expect(enableAlerts(buyer, "AQID")).rejects.toThrow();
});
