jest.mock("@/lib/session", () => ({ requireSession: jest.fn() }));
jest.mock("@/lib/agent-session", () => ({ hasAdminPowers: jest.fn(() => false) }));
jest.mock("@/lib/agent/experimental-appearance", () => ({ getExperimentalAppearanceState: jest.fn() }));
jest.mock("@/lib/security/access-scope", () => ({ getAccessScope: jest.fn(() => ({ kind: "assigned", userId: "progressor", businessId: "business" })) }));
jest.mock("@/lib/services/automated-emails-scope", () => ({ resolveEmailScope: jest.fn() }));
jest.mock("@/lib/prisma", () => ({
  prisma: { contact: { findFirst: jest.fn() }, outboundEmailQueue: { findFirst: jest.fn() }, outboundMessage: { findFirst: jest.fn() } },
}));
jest.mock("@/app/actions/automation", () => ({ getEmailForPreview: jest.fn() }));
jest.mock("@/app/actions/automated-emails", () => ({ getMessageForPreview: jest.fn() }));
jest.mock("@/app/actions/chase-timeline", () => ({ previewChaseEmailAction: jest.fn() }));

import { requireSession } from "@/lib/session";
import { getExperimentalAppearanceState } from "@/lib/agent/experimental-appearance";
import { resolveEmailScope } from "@/lib/services/automated-emails-scope";
import { prisma } from "@/lib/prisma";
import { getEmailForPreview } from "@/app/actions/automation";
import { getMessageForPreview } from "@/app/actions/automated-emails";
import { previewChaseEmailAction } from "@/app/actions/chase-timeline";
import { getFutureGlassEmailPreview, getFutureGlassForecastPreview } from "@/app/actions/future-glass-automated-emails";

const queueScope = { recipientContact: { propertyTransactionId: { in: ["file"] } } };
const solicitorScope = { transactionId: { in: ["file"] }, channel: "email", purpose: "chase", isAutomated: true };
const client = { transactionId: "file", target: { kind: "client", contactId: "contact" }, milestoneCode: "PM8" } as const;

beforeEach(() => {
  jest.resetAllMocks();
  (requireSession as jest.Mock).mockResolvedValue({ user: { id: "progressor", role: "sales_progressor", agencyId: null } });
  (getExperimentalAppearanceState as jest.Mock).mockResolvedValue({ authorized: true, enabled: true });
  (resolveEmailScope as jest.Mock).mockResolvedValue({ queueScope, solicitorScope, txIds: ["file"] });
});

it("returns the stored queue preview untouched after finding the scoped queue entry", async () => {
  const stored = { ok: true, data: { html: "<p>Stored payload</p>" } };
  (prisma.outboundEmailQueue.findFirst as jest.Mock).mockResolvedValue({ id: "queued" });
  (getEmailForPreview as jest.Mock).mockResolvedValue(stored);

  await expect(getFutureGlassEmailPreview("file", "queue", "queued")).resolves.toBe(stored);
  expect(prisma.outboundEmailQueue.findFirst).toHaveBeenCalledWith({ where: { id: "queued", ...queueScope }, select: { id: true } });
});

it("does not read a message body when the requested record is outside the automation feed", async () => {
  (prisma.outboundMessage.findFirst as jest.Mock).mockResolvedValue(null);

  await expect(getFutureGlassEmailPreview("file", "message", "unrelated")).resolves.toMatchObject({ ok: false });
  expect(prisma.outboundMessage.findFirst).toHaveBeenCalledWith({ where: { id: "unrelated", ...solicitorScope }, select: { id: true } });
  expect(getMessageForPreview).not.toHaveBeenCalled();
});

it("does not render a forecast if its recipient is absent from the file's current contact scope", async () => {
  (prisma.contact.findFirst as jest.Mock).mockResolvedValue(null);

  await expect(getFutureGlassForecastPreview(client)).resolves.toMatchObject({ ok: false });
  expect(previewChaseEmailAction).not.toHaveBeenCalled();
});

it("delegates an authorised forecast to the existing chase preview renderer", async () => {
  const rendered = { ok: true, html: "<p>Effective content</p>" };
  (prisma.contact.findFirst as jest.Mock).mockResolvedValue({ id: "contact" });
  (previewChaseEmailAction as jest.Mock).mockResolvedValue(rendered);

  await expect(getFutureGlassForecastPreview(client)).resolves.toBe(rendered);
  expect(previewChaseEmailAction).toHaveBeenCalledWith(client);
});
