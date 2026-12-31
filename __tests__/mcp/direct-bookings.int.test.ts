/** @jest-environment node */
// Real template rendering with disposable files. Inspect the queue before
// delivery. No network, mail provider, client account or billing keys.
import { prisma } from "@/lib/prisma";
import { FIC } from "@/lib/mcp/db/seed-canonical";
import { createConfirmationEffects, processConfirmationEffects } from "@/lib/services/mcp-confirm/system-effects-runner";
import { applyClientNotificationPlan, resolveClientNotificationPlan, bookingNotice, resolveHeldMilestoneNotifications } from "@/lib/services/mcp-confirm/client-notification";

import { pushToTransaction } from "@/lib/services/push";
import { sendAgentEmail } from "@/lib/email/agent-log";
import { sendMilestoneConfirmationNotifications } from "@/lib/services/milestone-confirm-notify";
import { releaseProvisionalBooking } from "@/lib/services/portal";
import { sendBookingMorningReminders } from "@/lib/services/booking-reminders";

jest.mock("@/lib/services/push", () => ({ ...jest.requireActual("@/lib/services/push"), pushToTransaction: jest.fn(async () => {}) }));
jest.mock("@/lib/email/agent-log", () => ({ ...jest.requireActual("@/lib/email/agent-log"), sendAgentEmail: jest.fn(async () => {}) }));

jest.setTimeout(60_000);
beforeAll(() => {
  if (!process.env.MCP_DEV_MCP_URL) throw new Error("Run via npm run mcp:confirm-jest.");
});
const actor = FIC.userADirector;
const date = new Date("2030-06-12T00:00:00Z");
async function fixture(label: string, code: "PM6" | "PM9", eventDate: Date | null) {
  const sale = "fic-visit-" + label;
  await prisma.propertyTransaction.create({ data: { id: sale, propertyAddress: "Test visit, Sample Avenue",
    agencyId: FIC.agencyA, status: "active", isDemo: false, tenure: "freehold", purchaseType: "mortgage" } });
  const add = async (roundNumber: number) => {
    const round = await prisma.buyerRound.create({ data: { transactionId: sale, roundNumber } });
    const token = sale + "-" + roundNumber;
    const contact = await prisma.contact.create({ data: { propertyTransactionId: sale, name: "Synthetic Buyer", roleType: "purchaser",
      buyerRoundId: round.id, email: token + "@fic.example", portalToken: token, portalEligible: true } });
    return { round, contact };
  };
  const former = await add(1);
  await prisma.buyerRound.update({ where: { id: former.round.id }, data: { status: "withdrawn", archivedAt: new Date() } });
  const current = await add(2);
  await prisma.propertyTransaction.update({ where: { id: sale }, data: { activeBuyerRoundId: current.round.id } });
  const complete = async (buyerRoundId: string, step: string, when: Date | null) => {
    const def = await prisma.milestoneDefinition.findUniqueOrThrow({ where: { code: step } });
    return prisma.milestoneCompletion.create({ data: { transactionId: sale, milestoneDefinitionId: def.id, buyerRoundId,
      state: "complete", completedAt: new Date(), completedById: actor, eventDate: when } });
  };
  await complete(former.round.id, code, new Date("2025-01-02"));
  const row = await complete(current.round.id, code, eventDate);
  const write = async () => {
    const plan = await resolveClientNotificationPlan(prisma, sale, code);
    await applyClientNotificationPlan(prisma, { transaction_id: sale, milestone_code: code, side: "purchaser", actor_user_id: actor }, plan);
    const queued = () => prisma.outboundEmailQueue.findMany({ where: { emailType: "MILESTONE_CONFIRMATION", sourceId: sale + ":" + code } });
    for (let n = 0; n < 80 && !(await queued()).length; n++) await new Promise(r => setTimeout(r, 100));
    return queued();
  };
  return { sale, current, former, row, complete, write };
}

it.each(["PM6", "PM9"] as const)("the actual %s template names the visit date for the current buyer only", async code => {
  const v = await fixture("dated-" + code, code, date);
  const mail = await v.write();
  const current = mail.find(r => r.recipientContactId === v.current.contact.id);
  expect(current).toBeDefined();
  expect(JSON.stringify(current?.payload)).toMatch(/12 June 2030/i);
  expect(mail.map(r => r.recipientContactId)).toEqual([v.current.contact.id]);
  expect(current?.sentAt).toBeNull();
});

it("a previous buyer's mortgage offer cannot suppress the current buyer's desktop valuation", async () => {
  const v = await fixture("desktop", "PM6", null);
  await v.complete(v.former.round.id, "PM11", null);
  const mail = await v.write();
  expect(mail.map(r => r.recipientContactId)).toEqual([v.current.contact.id]);
  expect(JSON.stringify(mail[0].payload)).toMatch(/desktop valuation/i);
});

it("recipient selection leaves former buyers out of the plan and all templates", async () => {
  const v = await fixture("recipient", "PM9", date);
  const plan = await resolveClientNotificationPlan(prisma, v.sale, "PM9");
  expect(plan.recipients.map(r => r.contactId)).toEqual([v.current.contact.id]);
  expect(plan.skipFullContactIds).toContain(v.former.contact.id);
});

it("a current offer still suppresses the valuation update", async () => {
  const v = await fixture("current-offer", "PM6", date);
  await v.complete(v.current.round.id, "PM11", null);
  const plan = await resolveClientNotificationPlan(prisma, v.sale, "PM6");
  expect(plan.recipients).toHaveLength(1);
  expect(plan.recipients[0]).toMatchObject({ decision: "suppressed", suppressionReason: "Mortgage offer already confirmed" });
});

it.each(["buyer", "appointment", "address"])("a change to the %s prevents the delayed visit notification", async move => {
  const v = await fixture("wait-" + move, "PM9", date);
  const binding = await bookingNotice(prisma, v.sale, "PM9");
  expect(binding).toBeTruthy();
  const key = "confirm:" + v.sale + ":PM9:example:visit:" + binding!.fingerprint;
  await createConfirmationEffects(prisma, { confirmationKey: key, transactionId: v.sale, milestoneCode: "PM9",
    counterpartCode: null, side: "purchaser", actorUserId: actor, agencyId: FIC.agencyA });
  const held = await prisma.outboundEmailQueue.create({ data: {
    emailType: "MCP_MILESTONE_NOTIFY", sourceId: v.sale + ":PM9", recipientContactId: v.current.contact.id,
    recipientEmail: v.current.contact.email!, scheduledFor: new Date(), payload: {
      held: true, heldUntil: 0, bookingFingerprint: binding!.fingerprint, milestoneCode: "PM9",
      saleId: v.sale, side: "purchaser", contactId: v.current.contact.id,
    },
  } });
  if (move === "buyer") {
    const other = await prisma.buyerRound.create({ data: { transactionId: v.sale, roundNumber: 3 } });
    await prisma.propertyTransaction.update({ where: { id: v.sale }, data: { activeBuyerRoundId: other.id } });
    await v.complete(other.id, "PM9", date);
  } else if (move === "appointment") {
    await prisma.milestoneCompletion.update({ where: { id: v.row.id }, data: { eventDate: new Date("2030-06-13") } });
  } else {
    await prisma.contact.update({ where: { id: v.current.contact.id }, data: { email: "changed@fic.example" } });
  }
  await resolveHeldMilestoneNotifications(prisma, 100);
  expect((await prisma.outboundEmailQueue.findUniqueOrThrow({ where: { id: held.id } })).errorMessage)
    .toBe("notify:suppressed-on-revalidation");
  await processConfirmationEffects({ confirmationKey: key });
  const effect = await prisma.mcpConfirmationEffect.findFirstOrThrow({ where: { confirmationKey: key, effectKind: "client_notification" } });
  expect(effect.status).toBe("failed");
  expect(await prisma.outboundEmailQueue.count({ where: { sourceId: v.sale + ":PM9", errorAt: null } })).toBe(0);
});

it("a live appointment worker renders the original date once when retried", async () => {
  const v = await fixture("once", "PM6", date);
  const notice = await bookingNotice(prisma, v.sale, "PM6");
  const confirmationKey = "confirm:" + v.sale + ":PM6:example:visit:" + notice!.fingerprint;
  await createConfirmationEffects(prisma, { confirmationKey, transactionId: v.sale, milestoneCode: "PM6",
    counterpartCode: null, side: "purchaser", actorUserId: actor, agencyId: FIC.agencyA });
  expect((await processConfirmationEffects({ confirmationKey })).done).toBe(2);
  expect((await processConfirmationEffects({ confirmationKey })).claimed).toBe(0);
  const read = () => prisma.outboundEmailQueue.findMany({ where: { sourceId: v.sale + ":PM6" } });
  for (let i = 0; i < 60 && !(await read()).length; i++) await new Promise(r => setTimeout(r, 100));
  const queued = await read();
  expect(queued).toHaveLength(1);
  expect(queued[0].recipientContactId).toBe(v.current.contact.id);
  expect(JSON.stringify(queued[0].payload)).toMatch(/12 June 2030/i);
  expect(queued[0].sentAt).toBeNull();
});

it.each(["PM6", "PM9"] as const)("TSP queues %s for the current buyer even after a prior buyer had an offer", async code => {
  const v = await fixture("tsp-" + code, code, date);
  await v.complete(v.former.round.id, "PM11", null);
  const { sendAdminMilestoneNotificationToPortal } = await import("@/lib/services/portal");
  await sendAdminMilestoneNotificationToPortal(v.sale, code, "2030-06-12", actor, "agent");
  const get = () => prisma.outboundEmailQueue.findMany({ where: { sourceId: v.sale + ":" + code } });
  for (let index = 0; index < 40; index++) {
    if ((await get()).some(r => r.recipientContactId === v.current.contact.id)) break;
    await new Promise(r => setTimeout(r, 100));
  }
  const queued = await get();
  expect(queued.filter(r => r.recipientContactId === v.current.contact.id && !r.sentAt).length).toBe(1);
  expect(queued.filter(r => r.recipientContactId === v.former.contact.id).length).toBe(0);
});

it("a booking push is restricted to the current buyer and never falls back to every contact", async () => {
  const v = await fixture("push", "PM6", date);
  const notify = () => sendMilestoneConfirmationNotifications({
    transactionId: v.sale, milestoneCode: "PM6", eventDate: "2030-06-12", confirmerUserId: actor,
    confirmerRole: "director", confirmerName: "Agent", includeCounterpartEmail: false,
  });
  await prisma.propertyTransaction.update({ where: { id: v.sale }, data: { suppressPortalConfirmEmails: true } });
  await notify();
  const calls = () => jest.mocked(pushToTransaction).mock.calls.filter(([id]) => id === v.sale);
  expect(calls().map(c => c[2])).toEqual([[v.current.contact.id]]);
  await prisma.contact.update({ where: { id: v.current.contact.id }, data: { buyerRoundId: v.former.round.id } });
  await notify();
  expect(calls()).toHaveLength(1);
});

it("TSP releases only the current provisional valuation and limits its push even after an earlier offer", async () => {
  const v = await fixture("provisional", "PM6", date);
  await v.complete(v.former.round.id, "PM11", null);
  for (const person of [v.former, v.current]) {
    await prisma.milestoneCompletion.updateMany({
      where: { transactionId: v.sale, milestoneDefinitionId: v.row.milestoneDefinitionId, buyerRoundId: person.round.id },
      data: { awaitingBookingConfirmation: true, confirmedByContactId: person.contact.id },
    });
  }
  const release = () => releaseProvisionalBooking({ transactionId: v.sale, milestoneDefinitionId: v.row.milestoneDefinitionId,
    keyCollectionRequired: false, actingUserId: actor });
  expect((await release()).ok).toBe(true);
  expect((await release()).ok).toBe(false);
  const held = await prisma.milestoneCompletion.findMany({ where: { transactionId: v.sale, awaitingBookingConfirmation: true } });
  expect(held.map(c => c.buyerRoundId)).toEqual([v.former.round.id]);
  expect(jest.mocked(pushToTransaction).mock.calls.filter(([id]) => id === v.sale).map(c => c[2])).toEqual([[v.current.contact.id]]);
});

it("a previous buyer's booked quote cannot replace the current surveyor's name in the email", async () => {
  const v = await fixture("survey-firm", "PM9", date);
  const service = await prisma.providerServiceType.create({ data: { kind: "surveyor", label: "Level 2" } });
  const provider = await prisma.providerFirm.create({ data: {
    kind: "surveyor", name: "Former Firm", email: "former@fic.example", listed: false, active: true,
  } });
  await prisma.quoteRequest.create({ data: { transactionId: v.sale, contactId: v.former.contact.id, providerId: provider.id,
    serviceTypeId: service.id, kind: "surveyor", contactMethod: "email", contactWindow: "anytime", urgency: "flexible",
    clientName: "Example", clientEmail: "fake@fic.example", propertyAddress: "Test", propertyPostcode: "AB1 2CD",
    propertyOutwardCode: "AB1", status: "booked", bookedAt: new Date() } });
  await prisma.propertyTransaction.update({ where: { id: v.sale }, data: { bookedSurveyorName: "Current Firm" } });
  const mail = await v.write();
  expect(mail).toHaveLength(1);
  expect(JSON.stringify(mail[0].payload)).toContain("Current Firm");
  expect(JSON.stringify(mail[0].payload)).not.toContain("Former Firm");
});

it("a morning reminder ignores the old buyer's visit and uses the current key arrangements only once", async () => {
  const day = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/London", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
  const v = await fixture("today", "PM9", new Date(day));
  await prisma.propertyTransaction.update({ where: { id: v.sale }, data: { agentUserId: actor } });
  const where = { transactionId: v.sale, buyerRoundId: v.former.round.id };
  await prisma.milestoneCompletion.updateMany({ where, data: { eventDate: new Date(day), keyCollectionRequired: true } });
  await prisma.milestoneCompletion.update({ where: { id: v.row.id }, data: { awaitingBookingConfirmation: true } });
  const calls = () => jest.mocked(sendAgentEmail).mock.calls.filter(([mail]) => mail.transactionId === v.sale);
  await sendBookingMorningReminders();
  expect(calls()).toHaveLength(0);
  await prisma.milestoneCompletion.update({ where: { id: v.row.id }, data: { awaitingBookingConfirmation: false, keyCollectionRequired: false } });
  await sendBookingMorningReminders();
  await sendBookingMorningReminders();
  expect(calls()).toHaveLength(1);
  expect(calls()[0][0].text).toContain("straight to the property");
});
