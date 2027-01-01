import "server-only";
import { z } from "zod";
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { normalizePhone } from "@/lib/utils";
import { extractSignaturePhone } from "@/lib/integrations/mail/signature";
import { hashPayload } from "@/lib/mcp/actions/persistence";
import { FileRefusal } from "@/lib/mcp/actions/reviewed-file";
import { emailDecision, type EmailDecision } from "@/lib/mcp/actions/email-decision";
import { insertMilestoneEvidenceInTx } from "@/lib/mcp/repo/canonical-correspondence-action";
import { createManualTask } from "./manual-tasks";
import { visibleCommsWhere } from "./comms";
import { prepareSuggestedStep } from "./mcp-linked-sales";
import { currentSale, reviewedState, reviewSaleChange, type SaleClient, type SaleDb, type SaleReview } from "./mcp-reviewed-sale";

const unavailable = () => new FileRefusal("Reopen the email in TSP and check the suggestion, sender and current sale.");
const code = z.string().regex(/^(?:PM|VM)[0-9]{1,3}$/);
const reason = z.string().max(300);
const label = z.string().max(120);
const task = z.object({ kind: z.literal("todo"), title: z.string().trim().min(1).max(120), reason });
const step = z.object({ kind: z.enum(["onward_step", "related_step"]), stepId: code, label, reason });
const milestone = z.object({ kind: z.literal("milestone"), code, label, reason });
const item = z.union([task, step, milestone]);
const signature = z.object({ contactId: z.string().min(1), contactName: z.string().min(1), phone: z.string().min(1).max(32) });
const read = z.object({
  suggestions: z.array(z.unknown()), dismissed: z.array(z.number().int().nonnegative()).default([]),
}).passthrough();
const object = (value: unknown): Record<string, unknown> =>
  value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : {};

type Choice = {
  index: number | null;
  suggestion: z.infer<typeof item> | { kind: "phone"; contact: string; number: string };
  suggestionRef: string;
};

// The mailbox ingestion job owns these suggestions. The connector never
// invokes the model, opens a mailbox, or treats the text as an instruction.
async function load(db: SaleDb, ctx: SaleClient, saleRef: string, correspondenceRef: string) {
  const { sale, who } = await currentSale(db, ctx, saleRef);
  const message = await db.outboundMessage.findFirst({
    where: { ...visibleCommsWhere({ transactionId: sale.id, agencyId: who.agencyId ?? null,
        activeBuyerRoundId: sale.activeBuyerRoundId, activeRoundCreatedAt: sale.activeBuyerRound?.createdAt ?? null }),
      id: correspondenceRef, type: "inbound", method: "email", channel: "email",
      OR: [{ agencyId: sale.agencyId }, { agencyId: null }] },
    select: { id: true, recipientEmail: true, subject: true, content: true, providerWebhookData: true, createdAt: true },
  });
  if (!message || !sale.agencyId) throw unavailable();
  const data = object(message.providerWebhookData);
  const from = message.recipientEmail?.trim().toLowerCase();
  if (!from || typeof data.from !== "string" || data.from.trim().toLowerCase() !== from ||
      data.autoReply || data.direction !== "inbound") throw unavailable();
  const received = typeof data.receivedDateTime === "string" ? new Date(data.receivedDateTime) : null;
  if (received && !Number.isFinite(received.getTime())) throw unavailable();
  if (sale.activeBuyerRound && sale.activeBuyerRound.roundNumber > 1 &&
      (!received || received < sale.activeBuyerRound.createdAt || message.createdAt < sale.activeBuyerRound.createdAt)) throw unavailable();
  const contacts = await db.contact.findMany({ where: { propertyTransactionId: sale.id },
    select: { id: true, name: true, email: true, phone: true, roleType: true, buyerRoundId: true } });
  const senders = contacts.filter(c => c.email?.trim().toLowerCase() === from);
  if (senders.some(c => (c.buyerRoundId && c.buyerRoundId !== sale.activeBuyerRoundId) ||
      (c.roleType === "purchaser" && c.buyerRoundId !== sale.activeBuyerRoundId))) throw unavailable();
  const sender = senders.length === 1 ? senders[0] : null;
  const options: Choice[] = [];
  const signatureData = signature.safeParse(data.contactSuggestion);
  const context = [sale.id, sale.activeBuyerRoundId, message.id, from, message.subject,
    message.content, received?.toISOString(), message.createdAt];
  if (!data.contactSuggestionResolved && signatureData.success && sender && sender.id === signatureData.data.contactId &&
      sender.name === signatureData.data.contactName && typeof data.raw === "string") {
    const number = extractSignaturePhone(data.raw);
    if (number && number === normalizePhone(signatureData.data.phone)) {
      const suggestion = { kind: "phone" as const, contact: sender.name, number };
      options.push({ index: null, suggestion, suggestionRef: hashPayload([...context, sender.id, suggestion]) });
    }
  }
  const parsed = read.safeParse(data.read);
  const saved = parsed.success ? parsed.data : null;
  if (saved) saved.suggestions.forEach((s, index) => {
    if (saved.dismissed.includes(index)) return;
    const parsedItem = item.safeParse(s);
    if (!parsedItem.success) return;
    options.push({ index, suggestion: parsedItem.data, suggestionRef: hashPayload([...context, index, parsedItem.data]) });
  });
  const vacant = sender && !sender.phone?.trim() && !contacts.some(c => {
    const phone = signatureData.success && signatureData.data.phone;
    return c.id !== sender.id && phone && c.phone && normalizePhone(c.phone) === normalizePhone(phone);
  });
  return { sale, who, data, source: { correspondenceKey: message.id, correspondenceId: message.id, sender: from,
    senderName: null, subject: message.subject, receivedAt: received }, snapshot: hashPayload(message), sender, vacant, saved, options };
}

export async function readEmailSuggestions(ctx: SaleClient, saleRef: string, correspondenceRef: string) {
  try {
    const { options, vacant } = await load(prisma, ctx, saleRef, correspondenceRef);
    return options.map(({ suggestionRef, suggestion }) => ({
      suggestionRef, ...suggestion,
      action: suggestion.kind === "milestone" ? "preview_milestone_confirmation" :
        suggestion.kind === "phone" && !vacant ? "dismiss_only" : "preview_resolve_email_suggestion",
    }));
  } catch { return null; }
}

async function prepare(db: SaleDb, ctx: SaleClient, request: EmailDecision): Promise<SaleReview> {
  const { sale, who, source, snapshot, options, data, sender, vacant, saved } =
    await load(db, ctx, request.saleRef, request.correspondenceRef);
  const selected = options.find(o => o.suggestionRef === request.suggestionRef);
  if (!selected || !sale.agencyId) throw unavailable();
  const agencyId = sale.agencyId;
  const { index, suggestion: s } = selected;
  const dismiss = request.decision === "dismiss";
  const rows = [
    { label: "Filed on", value: sale.propertyAddress },
    { label: "Email from", value: source.sender },
    { label: "Subject from sender", value: source.subject || "No subject" },
    { label: "Received", value: source.receivedAt?.toISOString() ?? "Unknown" },
  ];
  let heading = "Dismiss this suggestion?";
  let body = "This hides just this suggestion for everyone on this file. The saved email stays in place.";
  let linked: SaleReview | undefined;
  let apply: (() => Promise<string | null>) | undefined;
  if (s.kind === "phone") {
    rows.push({ label: "Contact", value: s.contact }, { label: "Number from signature", value: s.number });
    if (!dismiss) {
      if (!sender || !vacant) throw new FileRefusal("Check the contact in TSP. This number may already be saved or that person may have a number.");
      heading = "Add this phone number?";
      body = "Check that the signature belongs to this person. This fills their empty phone number on this sale only.";
      apply = async () => {
        const updated = await db.contact.updateMany({ where: {
          id: sender.id, propertyTransactionId: sale.id, email: sender.email, name: sender.name,
          roleType: sender.roleType, buyerRoundId: sender.buyerRoundId, phone: sender.phone,
        }, data: { phone: s.number } });
        if (updated.count !== 1) throw unavailable();
        return sender.id;
      };
    }
  } else {
    if (s.reason) rows.push({ label: "Suggested reason", value: s.reason });
    if (s.kind === "todo") {
      rows.push({ label: "Suggested to-do", value: s.title });
      if (!dismiss) {
        if (who.agencyId ? who.agencyId !== agencyId : who.role !== "sales_progressor") throw unavailable();
        heading = "Add this file to-do?";
        body = "This creates a to-do on this sale without a due date or a handover. It will say it was suggested from an inbound email.";
        apply = async () => (await createManualTask({ agencyId, transactionId: sale.id, createdById: ctx.actor.userId,
          title: s.title, notes: "Suggested from an inbound email", isInternalSelfAssigned: !who.agencyId }, db)).id;
      }
    } else {
      if (s.kind === "milestone" && !dismiss) {
        throw new FileRefusal("Use the milestone confirmation preview with this email as evidence. Confirming a step can send updates.");
      }
      if (s.kind !== "milestone" && !dismiss) {
        linked = await prepareSuggestedStep(db, ctx, sale.id, s.kind === "onward_step" ? "onward_purchase" : "related_sale", s.stepId);
        heading = linked.heading;
        rows.push(...linked.rows);
        body = linked.body;
      } else {
        rows.push({ label: "Suggested step", value: s.label || "Progress update" });
      }
    }
  }
  if (!dismiss) body += " This also clears the suggestion for everyone on the file. No message will be sent.";
  return {
    heading, rows, body, emailDecision: request,
    state: { sale, snapshot, sender, vacant, role: who.role, linked: linked?.state ?? null },
    async save(approvalRef, auditCorrelationId) {
      // Updating the shared message, the approved change and evidence is a
      // single serializable transaction. Preserve other suggestions and metadata.
      const next = index === null ? { ...data, contactSuggestionResolved: true } :
        { ...data, read: { ...saved, dismissed: [...(saved?.dismissed ?? []), index] } };
      const updated = await db.outboundMessage.updateMany({
        where: { id: source.correspondenceId, transactionId: sale.id, method: "email", channel: "email",
          type: "inbound", providerWebhookData: { equals: data as import("@prisma/client").Prisma.InputJsonObject } },
        data: { providerWebhookData: next as import("@prisma/client").Prisma.InputJsonObject },
      });
      if (updated.count !== 1) throw unavailable();
      if (dismiss) return { note: "Dismissed this suggestion only.", result: { dismissed: true } };
      if (!linked && !apply) throw unavailable();
      const resultRef = apply ? await apply() : null;
      const recorded = await linked?.save(approvalRef, auditCorrelationId);
      const actionKey = s.kind === "phone" ? "suggestion:phone" : "suggestion:" + s.kind + ":" + index;
      await insertMilestoneEvidenceInTx(db, { source, agencyId, actorUserId: ctx.actor.userId, targetId: sale.id,
        actionKey, approvalRef, auditCorrelationId, resultRef });
      if (recorded) return recorded;
      return s.kind === "phone" ? { note: "Saved the missing number.", result: { contactRef: resultRef } } :
        { note: "Created the file to-do without a due date.", result: { taskRef: resultRef } };
    },
  };
}

export async function currentEmailDecision(ctx: SaleClient, request: EmailDecision) {
  return reviewedState(await prepare(prisma, ctx, emailDecision.parse(request))).display;
}

export async function resolveEmailSuggestion(ctx: SaleClient, request: EmailDecision, approvalRef?: string) {
  const input = emailDecision.parse(request);
  const result = await reviewSaleChange(ctx, "resolve_email_suggestion", input, approvalRef,
    (db, fresh) => prepare(db, fresh, input));
  if (approvalRef && JSON.parse(result.content[1].text).executed === true) {
    try { revalidatePath("/agent", "layout"); } catch { /* No Next request in local checks. */ }
  }
  return result;
}
