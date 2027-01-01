/** @jest-environment node */
import { prisma } from "@/lib/prisma";
import { sendEmail } from "@/lib/email";
import { pushToContact } from "@/lib/services/push";
import { deliverActivityUpdate } from "@/lib/services/mcp-activity-sharing";

jest.mock("@/lib/prisma", () => ({ prisma: { outboundMessage: { updateMany: jest.fn() } } }));
jest.mock("@/lib/services/push", () => ({ pushToContact: jest.fn() }));
jest.mock("@/lib/services/mcp-reviewed-sale", () => ({}));
jest.mock("@/lib/services/mcp-controls", () => ({}));
jest.mock("@/lib/services/comms", () => ({}));
jest.mock("@/lib/email/agency-sender", () => ({}));
jest.mock("@/lib/email", () => ({ sendEmail: jest.fn(), isSuppressed: (r?: {suppressedBucket?: string}) => !!r?.suppressedBucket }));

const saved = prisma.outboundMessage.updateMany as unknown as jest.Mock;
const send = sendEmail as unknown as jest.Mock;
const push = pushToContact as unknown as jest.Mock;
const person = { id: "recipient", name: "Client", to: "client@example.invalid", url: "/portal/test/updates",
  role: "purchaser", preview: "[private portal link]", notification: { text: "Update", subject: "Subject", html: "<p>Update</p>" } } as const;
const approved: Parameters<typeof deliverActivityUpdate>[0] = {
  version: "one", live: true, bucket: "free_agency", recipients: [person],
  push: { title: "Portal", body: "Update" }, sender: { from: "office@example.invalid", replyTo: "team@example.invalid" },
};
const fresh = jest.fn(async () => approved);
const run = () => deliverActivityUpdate(approved, "entry", "sale", fresh);
beforeEach(() => {
  jest.resetAllMocks();
  saved.mockResolvedValue({ count: 1 });
  send.mockResolvedValue({ sendRoute: "simulated" });
  push.mockResolvedValue({ delivered: 0 });
  fresh.mockResolvedValue(approved);
});

it("sends no backup email when a direct update already reached a device", async () => {
  push.mockResolvedValueOnce({ delivered: 1 });
  expect(await deliverActivityUpdate(approved, null, "sale", fresh)).toMatchObject({ deviceRequests: 1, acceptedEmails: 0 });
  expect(send).not.toHaveBeenCalled();
  expect(saved).not.toHaveBeenCalled();
});
it("uses email once for a direct update with no working device, without stamping a shared log", async () => {
  expect(await deliverActivityUpdate(approved, null, "sale", fresh)).toMatchObject({ deviceRequests: 1, acceptedEmails: 1 });
  expect(send).toHaveBeenCalledTimes(1);
  expect(fresh).toHaveBeenCalledTimes(2);
  expect(saved).not.toHaveBeenCalled();
});
it("does not guess that a failed device request means no device received a direct update", async () => {
  push.mockRejectedValueOnce(new Error("ambiguous"));
  expect(await deliverActivityUpdate(approved, null, "sale", fresh)).toMatchObject({ unconfirmed: 1, acceptedEmails: 0 });
  expect(send).not.toHaveBeenCalled();
});
it("closes a direct update notification if the buyer changed before fallback", async () => {
  fresh.mockResolvedValueOnce(approved).mockResolvedValueOnce({ ...approved, version: "replaced" });
  expect(await deliverActivityUpdate(approved, null, "sale", fresh)).toMatchObject({ skippedEmails: 1, acceptedEmails: 0 });
  expect(send).not.toHaveBeenCalled();
});
it("requests one explicit push and email and keeps a copy only after acceptance", async () => {
  expect(await run()).toMatchObject({ acceptedEmails: 1, delivery: "check_separately", deviceRequests: 1 });
  expect(send).toHaveBeenCalledWith({ ...approved.sender, ...person.notification, to: person.to, audienceBucket: approved.bucket });
  expect(push).toHaveBeenCalledWith(person.id, { ...approved.push, url: person.url });
  expect(saved).toHaveBeenCalledWith({ where: { id: "entry", transactionId: "sale", visibleToClient: true, sentEmailHtml: null },
    data: { sentEmailHtml: person.notification.html, sentFromEmail: approved.sender.from } });
  expect(fresh).toHaveBeenCalledTimes(2);
});
it.each(["stale", "mode", "access"])("refuses external effects on a changed %s", async reason => {
  if (reason === "stale") fresh.mockResolvedValueOnce({ ...approved, version: "changed" });
  if (reason === "mode") fresh.mockResolvedValueOnce({ ...approved, live: false });
  if (reason === "access") fresh.mockRejectedValueOnce(new Error("closed"));
  expect(await run()).toMatchObject({ skippedEmails: 1, acceptedEmails: 0 });
  expect(send).not.toHaveBeenCalled();
  expect(saved).not.toHaveBeenCalled();
  expect(push).not.toHaveBeenCalled();
});
it("does not promote intercepted delivery, even when the provider becomes available", async () => {
  expect(await deliverActivityUpdate({ ...approved, live: false }, "entry", "sale", fresh))
    .toMatchObject({ delivery: "intercepted_held", heldEmails: 1 });
  expect(fresh).not.toHaveBeenCalled();
  expect(push).not.toHaveBeenCalled();
  expect(send).not.toHaveBeenCalled();
});
it("rechecks the exact audience after a device request before asking for mail", async () => {
  fresh.mockResolvedValueOnce(approved).mockResolvedValueOnce({ ...approved, version: "other" });
  expect(await run()).toMatchObject({ skippedEmails: 1, deviceRequests: 1 });
  expect(send).not.toHaveBeenCalled();
});
it.each(["failedEmails", "suppressedEmails", "unconfirmed"])("does not store sent copies or retry %s", async outcome => {
  if (outcome === "failedEmails") send.mockRejectedValueOnce(new Error("provider unavailable"));
  if (outcome === "suppressedEmails") send.mockResolvedValueOnce({ suppressedBucket: approved.bucket });
  if (outcome === "unconfirmed") send.mockResolvedValueOnce(undefined);
  expect(await run()).toMatchObject({ [outcome]: 1, acceptedEmails: 0 });
  expect(send).toHaveBeenCalledTimes(1);
  expect(saved).not.toHaveBeenCalled();
});
it("keeps the portal update and never sends email to an excluded address", async () => {
  const p = { ...approved, recipients: [{ ...person, to: null, notification: null }] };
  push.mockRejectedValueOnce(new Error("unavailable"));
  expect(await deliverActivityUpdate(p, "entry", "sale", async () => p))
    .toMatchObject({ acceptedEmails: 0, deviceRequests: 0 });
  expect(send).not.toHaveBeenCalled();
  expect(saved).not.toHaveBeenCalled();
});
