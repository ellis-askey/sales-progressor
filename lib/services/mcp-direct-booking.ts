import "server-only";
import { z } from "zod";
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { getNotificationPrefs } from "@/lib/agent/notification-prefs";
import { liveContacts } from "@/lib/mcp/repo/current-buyer";
import { directBooking, type DirectBooking } from "@/lib/mcp/direct-booking";
import { fileReply, FileRefusal } from "@/lib/mcp/actions/reviewed-file";
import { canonicalMilestones } from "@/lib/mcp/repo/canonical-detail";
import { buildConsequences, consequenceProse } from "@/lib/mcp/repo/canonical-write";
import { decisionsActive } from "@/lib/mcp/repo/evidence-decisions";
import { selectReminder, lockReminder, finishReminder } from "@/lib/mcp/repo/reminder-confirmation";
import { loadEvidenceSource, insertMilestoneEvidenceInTx } from "@/lib/mcp/repo/canonical-correspondence-action";
import { currentSale, liveWriter, reviewSaleChange, type SaleClient, type SaleDb } from "./mcp-reviewed-sale";
import { getMcpDeliveryMode } from "./mcp-controls";
import { savedSurveyorsFor, saveBookingDetails, type InlineBooking } from "./booking-details";
import { applySurveyBooking, canChooseSurveyQuote, titleCaseFirm, type SurveyBookingChoice } from "./survey-booking";
import { milestoneConfirmStateVersion } from "./milestone-transition";
import { confirmMilestoneCore } from "./milestones";
import { createConfirmationEffects, processConfirmationEffects, describeConfirmationEffects } from "./mcp-confirm/system-effects-runner";
import { maybeSendBookingDiaryEmail } from "./booking-reminders";
import { bookingNotice, offerAlreadyConfirmed } from "./mcp-confirm/client-notification";

type Code = "PM6" | "PM9";
type Sale = Awaited<ReturnType<typeof currentSale>>["sale"];
const unavailable = () => new FileRefusal("Check this buyer's current survey or valuation and the booking choices in TSP.");
const nameOnly = z.string().min(1);
const change = z.object({
  saleRef: nameOnly, milestoneCode: z.enum(["PM6", "PM9"]), booking: directBooking.optional(),
  eventDate: z.string().optional(), chaseTaskId: nameOnly.optional(), confirmationDate: nameOnly.optional(),
  correspondenceRef: nameOnly.optional(),
}).strict();

async function quoteList(db: SaleDb, sale: Sale) {
  // Quotes on the previous buyer's file cannot be selected or marked lost.
  return db.quoteRequest.findMany({
    where: { transactionId: sale.id, kind: "surveyor", anonymisedAt: null,
      contact: { propertyTransactionId: sale.id, roleType: "purchaser", buyerRoundId: sale.activeBuyerRoundId } },
    select: { id: true, status: true, updatedAt: true, contactId: true, submittedAt: true,
      provider: { select: { id: true, name: true, active: true, kind: true } } },
    orderBy: [{ submittedAt: "desc" }, { id: "asc" }],
  });
}

async function openStep(db: SaleDb, sale: Sale, code: Code) {
  if (!["active", "on_hold"].includes(sale.status)) throw unavailable();
  const def = await db.milestoneDefinition.findFirst({ where: { code, side: "purchaser" }, select: { id: true } });
  if (!def) throw unavailable();
  const records = await db.milestoneCompletion.findMany({
    where: { transactionId: sale.id, buyerRoundId: sale.activeBuyerRoundId, milestoneDefinitionId: def.id },
    select: { id: true, state: true, updatedAt: true, awaitingBookingConfirmation: true },
  });
  if (records.length > 1 || records[0]?.awaitingBookingConfirmation || (records[0] && records[0].state !== "available")) {
    throw new FileRefusal("Check the step. For a buyer's provisional booking or a new date use preview_manage_booking.");
  }
  return { definition: def.id, row: records[0] ?? null };
}

export async function surveyOptions(ctx: SaleClient, input: Record<string, unknown>) {
  const parsed = z.object({ saleRef: nameOnly, milestoneCode: z.literal("PM9"), operation: z.literal("options") }).strict().safeParse(input);
  try {
    if (!parsed.success || !ctx.actor.grantId) throw unavailable();
    const fresh = await liveWriter(ctx.mcp, ctx.actor.userId, ctx.actor.grantId);
    const { sale, who } = await currentSale(prisma, fresh, parsed.data.saleRef);
    await openStep(prisma, sale, "PM9");
    const quotes = await quoteList(prisma, sale);
    const firms = quotes.length ? [] : await savedSurveyorsFor(prisma, fresh.scope, who.progressionBusinessId);
    return fileReply("Check the buyer's choice. Use booking.surveyor in preview_milestone_confirmation with PM9. No change made.", {
      requiresUserConfirmation: false, quoteFlow: quotes.length > 0,
      quotes: quotes.filter(q => canChooseSurveyQuote(q.status) && q.provider.active && q.provider.kind === "surveyor")
        .map(q => ({ quoteRef: q.id, name: q.provider.name, status: q.status, submitted: q.submittedAt.toISOString().slice(0, 10) })),
      saved: firms.map(f => ({ firmRef: f.id, name: f.name })),
    });
  } catch {
    return fileReply("Check the sale and the survey step in TSP. No booking changed.", { applicable: false });
  }
}

async function bookingDetails(db: SaleDb, fresh: SaleClient, sale: Sale, businessId: string | null, code: Code, booking: DirectBooking) {
  const fields: InlineBooking = { transactionId: sale.id };
  const rows: { label: string; value: string }[] = [];
  const quotes = code === "PM9" ? await quoteList(db, sale) : [];
  const editable = quotes.filter(q => canChooseSurveyQuote(q.status));
  const pick = booking.surveyor;
  let choice: SurveyBookingChoice | undefined;
  if (code === "PM6") {
    if (pick || booking.surveyLevel) throw unavailable();
    fields.valuerName = booking.valuerName;
    if (fields.valuerName) rows.push({ label: "Valuer", value: fields.valuerName });
  } else {
    if (booking.desktop !== undefined || booking.valuerName) throw unavailable();
    fields.surveyLevel = booking.surveyLevel;
    if (booking.surveyLevel) rows.push({ label: "Survey", value: booking.surveyLevel === "level_2" ? "Level 2" : "Level 3" });
    if (quotes.length && !pick) throw new FileRefusal("Check the quotes with preview_manage_booking using options. Choose the booked firm, an outside firm or unknown.");
    if (pick?.kind === "saved") {
      if (quotes.length) throw unavailable();
      const saved = (await savedSurveyorsFor(db, fresh.scope, businessId)).find(f => f.id === pick.firmRef);
      if (!saved) throw unavailable();
      fields.surveyorName = saved.name;
      fields.surveyorEmail = saved.email;
      fields.surveyorPhone = saved.phone ?? undefined;
    } else if (pick?.kind === "quote") {
      const selected = editable.find(q => q.id === pick.quoteRef && q.provider.active && q.provider.kind === "surveyor");
      if (!selected) throw unavailable();
      choice = { kind: "our_firm", quoteRequestId: selected.id };
      rows.push({ label: "Book quote", value: selected.provider.name });
      fields.surveyorEmail = pick.email;
      fields.surveyorPhone = pick.phone;
    } else if (pick?.kind === "outside") {
      if (!pick.name && !pick.email && !pick.phone) throw unavailable();
      if (quotes.length) {
        choice = { kind: "someone_else", firmName: pick.name };
        rows.push({ label: "Outside firm", value: pick.name ? titleCaseFirm(pick.name) : "Name unknown" });
      } else {
        fields.surveyorName = pick.name;
      }
      fields.surveyorEmail = pick.email;
      fields.surveyorPhone = pick.phone;
    } else if (pick?.kind === "unknown") {
      rows.push({ label: "Firm unknown", value: "Leave quotes unchanged" });
    }
    if (fields.surveyorName) rows.push({ label: "Surveyor", value: fields.surveyorName });
    if (fields.surveyorEmail) rows.push({ label: "Surveyor email", value: fields.surveyorEmail });
    if (fields.surveyorPhone) rows.push({ label: "Surveyor phone", value: fields.surveyorPhone });
    if (choice) {
      for (const q of editable) {
        if (choice.kind === "our_firm" && choice.quoteRequestId === q.id) continue;
        rows.push({ label: choice.kind === "our_firm" ? "Mark not chosen" : "Mark lost", value: q.provider.name });
      }
    }
  }
  return { fields, quotes, choice, rows };
}

function validDay(value?: string) {
  return !!value && /^\d{4}-\d{2}-\d{2}$/.test(value) && !value.startsWith("0000") &&
    Number.isFinite(Date.parse(value)) && new Date(value).toISOString().slice(0, 10) === value;
}

export async function reviewDirectBooking(ctx: SaleClient, args: Record<string, unknown>, execute: boolean) {
  const { approvalRef, ...payload } = args;
  const parsed = change.safeParse(payload);
  const refuse = (message: string) => fileReply(message, execute ? { executed: false } : { confirmable: false });
  if (!parsed.success || (execute && (typeof approvalRef !== "string" || !approvalRef))) {
    return refuse("Use booking only with a new survey or lender valuation. Approve the exact details in TSP.");
  }
  const request = parsed.data;
  const { saleRef, milestoneCode: code, eventDate } = request;
  const booking: DirectBooking = request.booking ?? { keyCollectionRequired: false };
  if (booking.desktop ? code !== "PM6" || eventDate !== undefined || booking.keyCollectionRequired : !validDay(eventDate)) {
    return refuse("Enter the visit date as YYYY-MM-DD. Only a desktop valuation has no date and no keys.");
  }
  const review = await reviewSaleChange(ctx, "confirm_milestone", request, execute ? String(approvalRef) : undefined, async (db, fresh) => {
    const { sale, who } = await currentSale(db, fresh, saleRef);
    const step = await openStep(db, sale, code);
    const checklist = await canonicalMilestones(ctx.mcp, fresh.scope, saleRef) as Parameters<typeof buildConsequences>[4] | null;
    const entry = checklist?.purchaser.find(e => e.code === code);
    if (!checklist || entry?.status !== "available" || !await decisionsActive(db)) throw unavailable();
    const data = await bookingDetails(db, fresh, sale, who.progressionBusinessId, code, booking);
    const record = await db.propertyTransaction.findUniqueOrThrow({ where: { id: sale.id },
      select: { updatedAt: true, bookedSurveyorEmail: true, bookedSurveyorName: true, bookedSurveyorPhone: true,
        bookedValuerName: true, surveyLevel: true, agentUser: { select: { id: true, email: true, name: true } },
        agency: { select: { stepConfirmEmailsEnabled: true } } } });
    const recipientState = await db.contact.findMany({
      where: { propertyTransactionId: sale.id, portalEligible: true, roleType: { in: ["vendor", "purchaser"] },
        ...liveContacts(sale.activeBuyerRoundId) },
      select: { id: true, email: true, updatedAt: true }, orderBy: { id: "asc" },
    });
    const version = await milestoneConfirmStateVersion(db, { agencyId: sale.agencyId, side: "purchaser", transactionId: saleRef, code, status: entry.status });
    const lookup = await selectReminder(db, fresh.scope, saleRef, code, { ...request, desktop: booking.desktop });
    if ("error" in lookup) throw new FileRefusal(lookup.error);
    const { selected } = lookup;
    const consequences = await buildConsequences(db, saleRef, code, eventDate, checklist);
    const hasOffer = code === "PM6" && await offerAlreadyConfirmed(db, saleRef, sale.activeBuyerRoundId);
    const suppress = hasOffer ? "Mortgage offer already confirmed" :
      record.agency?.stepConfirmEmailsEnabled === false ? "Agency step emails are off" : null;
    if (suppress) {
      consequences.notifications.recipients = consequences.notifications.recipients.map(r =>
        ({ ...r, outcome: "suppressed", reason: suppress }));
    }
    if (selected) {
      consequences.reminders.selected = { name: selected.name, due: selected.due, confirmationDate: selected.confirmationDate };
      consequences.reminders.chaseCancelled = null;
    }
    const evidence = request.correspondenceRef ? await loadEvidenceSource(ctx.mcp, fresh.scope, request.correspondenceRef) : null;
    if (request.correspondenceRef && (!evidence || !await db.outboundMessage.findFirst({
      where: { id: request.correspondenceRef, transactionId: saleRef, type: "inbound" }, select: { id: true },
    }))) throw new FileRefusal("Check that the inbound message is on this sale.");
    const agent = record.agentUser;
    const diary = !!(booking.keyCollectionRequired && eventDate && sale.serviceType === "outsourced" && agent?.email &&
      (await getNotificationPrefs(agent.id)).appointmentReminders);
    const diaryLive = diary && consequences.notifications.delivery === "live";
    const diaryMessage = !diary ? "No booking diary email" : diaryLive ?
      "Send the diary entry to " + (agent?.name || "the agency agent") : "Agency diary email held for testing";
    return {
      heading: code === "PM9" ? "Confirm the buyer's survey booking" : "Confirm the lender valuation",
      rows: [{ label: "Sale", value: sale.propertyAddress }, { label: "Visit", value: eventDate ?? "Desktop valuation" },
        { label: "Access", value: booking.desktop ? "No visit" : booking.keyCollectionRequired ? "Collect keys from branch" : "Straight to property" },
        ...data.rows, { label: "Agency diary", value: diaryMessage },
        ...(selected ? [{ label: "Reminder", value: selected.name }, { label: "Confirmed on", value: selected.confirmationDate }] : []),
        ...(evidence ? [{ label: "Evidence", value: [evidence.sender, evidence.subject, evidence.receivedAt?.toISOString()].filter(Boolean).join(" · ") }] : [])],
      body: consequenceProse(consequences) + (code === "PM9" ? "\nNo email goes to the surveyor from this step. " : "") +
        (data.fields.surveyorEmail && data.fields.surveyorName ? "The firm can be reused on future files. New firms stay off the public quote list." : ""),
      state: { sale, step, data, record, recipientState, version, selected, evidence, diary, diaryLive, hasOffer },
      save: async (ref, auditCorrelationId) => {
        if (selected) await lockReminder(db, fresh.scope, saleRef, code, selected, eventDate, booking.desktop);
        await confirmMilestoneCore({ transactionId: saleRef, milestoneDefinitionId: step.definition,
          confirmer: { kind: "user", id: who.id, name: who.name ?? "" }, eventDate: eventDate ? new Date(eventDate) : null,
          keyCollectionRequired: booking.keyCollectionRequired, completedAt: selected ? new Date(selected.confirmationDate) : undefined,
          skipSystemSideEffects: true, decisionEvidenceKey: evidence?.correspondenceKey, decisionApprovalRef: ref }, db);
        await saveBookingDetails(db, code, data.fields);
        if (data.choice) {
          const saved = await applySurveyBooking(saleRef, data.choice, who.id, db, data.quotes.map(q => q.id));
          if (!saved.ok) throw unavailable();
        }
        if (selected) await finishReminder(db, fresh.scope, saleRef, selected);
        const agencyId = fresh.scope.kind === "business" ? fresh.scope.businessId : fresh.actor.agency;
        const notice = await bookingNotice(db, saleRef, code);
        if (!notice) throw unavailable();
        const confirmationKey = "confirm:" + saleRef + ":" + code + ":" + ref + ":visit:" + notice.fingerprint;
        await createConfirmationEffects(db, { confirmationKey, transactionId: saleRef, milestoneCode: code,
          counterpartCode: null, side: "purchaser", actorUserId: who.id, agencyId });
        if (evidence) await insertMilestoneEvidenceInTx(db, { source: evidence, agencyId, actorUserId: who.id,
          targetId: saleRef, actionKey: "milestone:" + code + ":confirmed", approvalRef: ref, resultRef: confirmationKey, auditCorrelationId });
        return { note: "Booking confirmed in TSP.", result: { eventDate: eventDate ?? null, keyCollectionRequired: booking.keyCollectionRequired,
          ...(selected && { chaseDone: selected.id, confirmationDate: selected.confirmationDate }),
          ...(data.choice && { quoteDecision: data.choice.kind }), diary, diaryLive, confirmationKey, agentId: agent?.id } };
      },
    };
  });
  const outcome = JSON.parse(review.content[1].text);
  if (!execute) return fileReply(review.content[0].text, { ...outcome, confirmable: !!outcome.approvalRef });
  if (!outcome.executed) return review;
  const { confirmationKey, agentId, diary, diaryLive, ...publicResult } = outcome;
  const effectCounts = await processConfirmationEffects({ confirmationKey }).catch(() => null);
  const report = await describeConfirmationEffects(confirmationKey).catch(() => null);
  let diaryOutcome = !diary ? "not_applicable" : "held";
  if (diaryLive && await getMcpDeliveryMode().catch(() => "intercept") === "live") {
    const current = await bookingNotice(prisma, saleRef, code).catch(() => null);
    const unchanged = current && confirmationKey.endsWith(":visit:" + current.fingerprint) && await prisma.propertyTransaction.findFirst({
      where: { id: saleRef, activeBuyerRoundId: current.buyerRoundId, agentUserId: agentId, isDemo: false, status: { in: ["active", "on_hold"] } },
      select: { id: true },
    }).catch(() => null);
    if (unchanged) diaryOutcome = await maybeSendBookingDiaryEmail({ transactionId: saleRef, code, eventDate: new Date(eventDate!),
      keyCollectionRequired: true }).then(sent => sent ? "sent" : "not_applicable").catch(() => "failed");
  }
  try {
    for (const path of ["/transactions/" + saleRef, "/agent/transactions/" + saleRef, "/portal"]) revalidatePath(path, "layout");
    revalidatePath("/agent/transactions");
    revalidatePath("/agent/hub");
  } catch { /* No Next cache in the isolated verification harness. */ }
  const status = report?.notifications?.delivery === "intercepted_held" ? " Client emails held for testing." :
    " Check individual client notification results before reporting delivery.";
  return fileReply(review.content[0].text + status + " Agency diary email " + diaryOutcome.replaceAll("_", " ") + ".",
    { ...publicResult, diaryOutcome, effects: report?.effects ?? [], notifications: report?.notifications ?? null, effectCounts });
}
