import "server-only";
import { isDeepStrictEqual } from "node:util";
import type { OutboundEmailQueue, Prisma } from "@prisma/client";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { resolveOnwardNudgeContent } from "@/lib/agency-email/templates";
import { resolveAgencySenderForTransaction } from "@/lib/email/agency-sender";
import { isAudienceBucketEnabled, resolveFileBucketByTransaction } from "@/lib/email/bucket-toggles";
import { resolveEmailTheme } from "@/lib/email/brand-theme";
import { AGENT_COMPOSE_TYPE, type ComposeQueuePayload } from "@/lib/email/compose-queue";
import { buildOnwardNudgeEmail, onwardNudgeDefaultCopy } from "@/lib/emails/onward-nudge";
import { buildGreeting } from "@/lib/portal-copy";
import { fileReply, FileRefusal } from "@/lib/mcp/actions/reviewed-file";
import { hashPayload } from "@/lib/mcp/actions/persistence";
import { liveContacts } from "@/lib/mcp/repo/current-buyer";
import { isMcpDeliveryLive } from "./mcp-controls";
import { inspectReport } from "./mcp-linked-sales";
import { liveWriter, reviewedState, reviewSaleChange, type SaleClient, type SaleDb } from "./mcp-reviewed-sale";

export const nudgeDirection = z.enum(["onward", "related"]);
const ref = z.string().min(1).max(180);
const words = z.string().trim().min(1).max(6000).refine(s => !/\/portal\//i.test(s));
export const nudgeOptions = z.object({ direction: nudgeDirection, mode: z.enum(["setup", "update"]),
  reviewRef: ref, lead: words }).strict();
const recipient = z.object({ saleRef: ref, recipientContactId: ref }).strict();
const request = recipient.extend({ nudge: nudgeOptions, subject: z.string().trim().min(1).max(250)
  .refine(s => !/[\r\n]|\/portal\//i.test(s)), body: words }).strict();
type Request = z.infer<typeof request>;
type Target = z.infer<typeof recipient>;
const unavailable = () => new FileRefusal("Check the current client, move, email and portal access in TSP. Prepare the reminder again.");
const placeholder = "[Private portal link added at delivery]";
const safe = (s: string) => s.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;")
  .replaceAll('"', "&quot;").replaceAll("'", "&#39;");

async function context(db: SaleDb, ctx: SaleClient, target: Target, direction: z.infer<typeof nudgeDirection>) {
  const { saleRef, recipientContactId } = target;
  const seller = direction === "onward";
  const { sale, result, here, neighbour } = await inspectReport(db, ctx, saleRef, seller ? "onward_purchase" : "related_sale");
  // The file card offers setup before a tracker is opened and update in the
  // steps menu only once the facts are in. A far-side report has no client.
  if (sale.status !== "active" || (result.exists && !result.typeFactsSet)) throw unavailable();
  const mode = result.exists ? "update" as const : "setup" as const;
  const contact = await db.contact.findFirst({
    where: { id: recipientContactId, propertyTransactionId: saleRef, roleType: seller ? "vendor" : "purchaser",
      portalEligible: true, unsubscribedAt: null, emailBouncedAt: null, ...liveContacts(sale.activeBuyerRoundId) },
    select: { id: true, roleType: true, name: true, email: true, portalToken: true, personGroupId: true },
  });
  if (!contact?.portalToken || !contact.email || !z.string().email().safeParse(contact.email).success) throw unavailable();
  const origin = new URL(process.env.NEXTAUTH_URL ?? "");
  if (origin.protocol !== "https:" || origin.username || origin.password) throw unavailable();
  const portalUrl = origin.origin + "/portal/" + encodeURIComponent(contact.portalToken);
  const agency = sale.agencyId ? await db.agency.findUnique({ where: { id: sale.agencyId }, select: { name: true } }) : null;
  const agencyName = agency?.name ?? "your agent";
  const audienceBucket = await resolveFileBucketByTransaction(saleRef);
  if (!await isAudienceBucketEnabled(audienceBucket)) throw unavailable();
  const sender = await resolveAgencySenderForTransaction(saleRef, undefined, db);
  const { buttonBg, buttonText } = sender.theme ?? resolveEmailTheme(null);
  const template = await resolveOnwardNudgeContent(sale.agencyId, direction, mode, sale.progressionBusinessId, db);
  const base = onwardNudgeDefaultCopy(direction, mode);
  const copy = { subject: template.subject.trim() || base.subject, body: template.body.trim() || base.body,
    lead: template.lead.trim() || base.lead, cta: template.cta.trim() || base.cta };
  const render = { agencyName, greeting: buildGreeting(contact.name), direction, mode,
    propertyAddress: result.relatedPropertyAddress, theme: { buttonBg, buttonText } };
  // This hash binds the real destination. Neither a token nor a portal URL is
  // stored in the approval, queued copy, history or anything sent to chat.
  const reviewRef = hashPayload({ sale, here, neighbour, contact, render, copy, audienceBucket, from: sender.from, replyTo: sender.replyTo, portalUrl });
  return { sale, email: contact.email, name: contact.name, sender, render, copy, reviewRef, portalUrl, audienceBucket };
}

export async function prepareNudge(ctx: SaleClient, args: Record<string, unknown>) {
  try {
    const { reminder, ...target } = args;
    const direction = nudgeDirection.parse(reminder);
    const { copy, render, reviewRef } = await context(prisma, ctx, recipient.parse(target), direction);
    const { subject, body, lead, cta } = copy;
    return fileReply("Use the prepared subject, lead and body or edit them for this reminder. TSP adds the client's own link. Review the exact message and recipient in TSP.",
      { subject, body, nudge: { direction, mode: render.mode, lead, reviewRef }, button: cta, relatedAddress: render.propertyAddress });
  } catch { return fileReply(unavailable().message, { available: false }); }
}

async function plan(db: SaleDb, ctx: SaleClient, input: Request) {
  const { nudge, body, subject } = input;
  const options = await context(db, ctx, input, nudge.direction);
  const { sale, sender, render, name, email, copy, reviewRef } = options;
  if (nudge.mode !== render.mode || nudge.reviewRef !== reviewRef) throw unavailable();
  const make = (portalUrl: string) => {
    const edits = { subject, lead: nudge.lead, body, cta: copy.cta };
    const { text } = buildOnwardNudgeEmail({ ...render, copy: edits, portalUrl });
    const { html } = buildOnwardNudgeEmail({ ...render, portalUrl: safe(portalUrl),
      agencyName: safe(render.agencyName), greeting: safe(render.greeting),
      propertyAddress: render.propertyAddress ? safe(render.propertyAddress) : null,
      copy: { subject: safe(subject), lead: safe(nudge.lead), body: safe(body), cta: safe(copy.cta) } });
    return { text, html };
  };
  const preview = make(placeholder);
  preview.html = preview.html.replace(/<a href="\[Private portal link added at delivery\]"[^>]*>([^<]*)<\/a>/,
    "<span>$1 (private portal link)</span>");
  const live = await isMcpDeliveryLive();
  const who = await ctx.mcp.readIdentity(ctx.actor.userId);
  if (!who || who.deactivatedAt) throw unavailable();
  const message: ComposeQueuePayload = {
    transactionId: sale.id, saleLine1: sale.propertyAddress, subject, ...preview,
    from: sender.from, replyTo: sender.replyTo, to: [email], cc: [], bcc: [],
    createdById: who.id, createdByRole: who.role, ccEmails: null, recipientName: name, contactIds: [input.recipientContactId],
  };
  const payloadFor = (approvalRef: string) => ({ ...message, mcpNudge: { input, grantId: ctx.actor.grantId, approvalRef } });
  return {
    heading: nudge.mode === "setup" ? "Ask the client to set up their other move" : "Ask the client to update their other move",
    rows: [
      { label: "Sale", value: sale.propertyAddress },
      { label: "Move", value: nudge.direction === "onward" ? "Seller’s onward purchase" : "Buyer’s related sale" },
      { label: "To", value: name + " <" + email + ">" }, { label: "From", value: sender.from },
      { label: "Reply to", value: sender.replyTo }, { label: "Subject", value: subject },
      { label: "Delivery", value: live ? "Next delivery run" : "Held for testing. No external delivery." },
    ],
    body: preview.text, bodyLabel: "Message", state: { reviewRef, message },
    payloadFor, delivery: () => ({ ...make(options.portalUrl), audienceBucket: options.audienceBucket }),
    save: async (approvalRef: string) => {
      const row = await db.outboundEmailQueue.create({ data: {
        emailType: AGENT_COMPOSE_TYPE, sourceId: "mcp-compose:nudge:" + approvalRef, recipientUserId: who.id,
        recipientEmail: email, scheduledFor: new Date(), payload: payloadFor(approvalRef) as unknown as Prisma.InputJsonValue,
      }, select: { id: true } });
      return { note: live ? "Reminder queued. Check delivery separately." : "Reminder held for testing. No email was sent.",
        result: { queueId: row.id, delivery: live ? "queued" : "intercepted_held", delivered: false } };
    },
  };
}

export function reviewNudge(ctx: SaleClient, args: Record<string, unknown>, approvalRef?: string) {
  const input = request.safeParse(args);
  if (!input.success) return fileReply("Prepare a reminder for one client. Do not combine with a chase, milestone or other recipients.", { applicable: false });
  return reviewSaleChange(ctx, "send_email", input.data, approvalRef, (db, fresh) => plan(db, fresh, input.data));
}

// Only the delivery worker receives the personalised link. Recreate the whole
// payload and compare it with both the queue and the executed approval.
export async function resolveNudgeDelivery(row: OutboundEmailQueue) {
  if (row.emailType !== AGENT_COMPOSE_TYPE || !row.recipientUserId || row.errorAt || row.sentAt) return null;
  const saved = (row.payload as { mcpNudge?: { input: unknown; grantId: string; approvalRef: string } })?.mcpNudge;
  if (!saved?.grantId || !saved.approvalRef || row.sourceId !== "mcp-compose:nudge:" + saved.approvalRef) return null;
  const parsed = request.safeParse(saved.input);
  if (!parsed.success) return null;
  const approved = await prisma.mcpApproval.findFirst({
    where: { id: saved.approvalRef, actorUserId: row.recipientUserId, grantId: saved.grantId, saleId: parsed.data.saleRef,
      status: "executed", action: "send_email", payloadHash: hashPayload(parsed.data) },
    select: { stateVersion: true },
  });
  if (!approved) return null;
  const { getMcpDb } = await import("@/lib/mcp/db/restricted");
  try {
    const fresh = await liveWriter(getMcpDb(), row.recipientUserId, saved.grantId);
    const current = await plan(prisma, fresh, parsed.data);
    const payload = current.payloadFor(saved.approvalRef);
    if (approved.stateVersion !== reviewedState(current).stateVersion ||
        row.recipientEmail !== payload.to[0] || !isDeepStrictEqual(row.payload, payload)) return null;
    return current.delivery();
  } catch (e) {
    if (e instanceof FileRefusal) return null;
    throw e;
  }
}
