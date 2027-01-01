import "server-only";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { isNonDeliverableRecipient, isSuppressed, sendEmail } from "@/lib/email";
import { resolveAgencySenderForTransaction } from "@/lib/email/agency-sender";
import { resolveEmailTheme } from "@/lib/email/brand-theme";
import { fileBucket } from "@/lib/email/audience-buckets";
import { buildClientUpdateEmail } from "@/lib/emails/client-update-email";
import { buildGreeting } from "@/lib/portal-copy";
import { scopeOwnershipWhere } from "@/lib/security/access-scope";
import { FileRefusal } from "@/lib/mcp/actions/reviewed-file";
import { hashPayload } from "@/lib/mcp/actions/approval";
import type { ActivityChange } from "@/lib/mcp/actions/activity-entry";
import { liveContacts } from "@/lib/mcp/repo/current-buyer";
import { isMcpDeliveryLive } from "./mcp-controls";
import { currentSale, liveWriter, type SaleClient, type SaleDb, type SaleReview } from "./mcp-reviewed-sale";
import { writeSharedActivity } from "./comms";
import { pushToContact } from "./push";

type Sharing = Extract<ActivityChange["change"], { type: "shareLog" }>;
type File = Awaited<ReturnType<typeof currentSale>>["sale"];
type Participant = { contactRef: string; name: string; role: string };
const refused = () => new FileRefusal("Check the current buyer, client access and sharing choices on this sale in TSP.");
const key = (value: string | null) => value?.trim().toLowerCase() ?? "";

async function audienceFor(db: SaleDb, sale: File) {
  return db.contact.findMany({
    where: { propertyTransactionId: sale.id, roleType: { in: ["vendor", "purchaser"] },
      ...liveContacts(sale.activeBuyerRoundId) },
    select: { id: true, roleType: true, name: true, email: true, buyerRoundId: true, portalToken: true,
      portalEligible: true, unsubscribedAt: true, emailBouncedAt: true },
    orderBy: { id: "asc" },
  });
}
type Clients = Awaited<ReturnType<typeof audienceFor>>;

function visible(c: Clients[number]) {
  return c.portalEligible && !!c.portalToken;
}

function address(c: Clients[number], people: Clients) {
  const email = key(c.email);
  if (!email || !z.string().email().safeParse(email).success || c.unsubscribedAt || c.emailBouncedAt ||
      people.some(other => other.id !== c.id && key(other.email) === email)) return null;
  return email;
}

export async function clientChoices(db: SaleDb, sale: File) {
  const clients = await audienceFor(db, sale);
  const vendors = clients.filter(p => p.roleType === "vendor");
  return clients.filter(p => visible(p) && (p.roleType !== "vendor" || vendors.every(visible)))
    .map(p => ({ contactRef: p.id, name: p.name, role: p.roleType, emailAvailable: !!address(p, clients),
      allSellersRequired: p.roleType === "vendor" && vendors.length > 1 }));
}

async function plan(db: SaleDb, ctx: SaleClient, sale: File, a: Sharing) {
  if (new Set(a.shareWithRefs).size !== a.shareWithRefs.length || !a.shareWithRefs.length ||
      /[<>]|\/(?:portal|reset|invite|confirm-action)[/?]/i.test(a.content)) throw refused();
  const people = await audienceFor(db, sale);
  const selected = a.shareWithRefs.map(ref => {
    const c = people.find(p => p.id === ref);
    if (!c || !visible(c)) throw refused();
    return c;
  });
  // TSP currently checks any seller on the file for a seller portal entry.
  // Never expand the request to cover the other sellers without permission.
  if (selected.some(c => c.roleType === "vendor") &&
      people.some(c => c.roleType === "vendor" && !a.shareWithRefs.includes(c.id))) {
    throw new FileRefusal("All sellers can currently see a seller update. Do not share with just one. No update was saved.");
  }
  const file = await db.propertyTransaction.findFirst({
    where: { AND: [scopeOwnershipWhere(ctx.scope, sale.id), { activeBuyerRoundId: sale.activeBuyerRoundId,
      agencyId: sale.agencyId, progressionBusinessId: sale.progressionBusinessId }] },
    select: { agency: { select: { name: true } }, progressionBusiness: { select: { isTsp: true } } },
  });
  if (!file) throw refused();
  const bucket = fileBucket({ progressionBusinessId: sale.progressionBusinessId, isTsp: !!file.progressionBusiness?.isTsp });
  const mailOn = (await db.emailBucketToggle.findUnique({ where: { bucket }, select: { enabled: true } }))?.enabled ?? true;
  const sender = await resolveAgencySenderForTransaction(sale.id, { persona: "personal" }, db);
  const live = await isMcpDeliveryLive();
  const base = process.env.NEXTAUTH_URL ?? "";
  if (live && !/^https:\/\//.test(base)) throw refused();
  const recipients = selected.map(c => {
    const email = address(c, people);
    const to = !mailOn || !email || (live && isNonDeliverableRecipient(email)) ? null : email;
    const url = "/portal/" + c.portalToken + "/updates";
    const portalUrl = base + url;
    const notification = to ? buildClientUpdateEmail({
      agencyName: file.agency.name, address: sale.propertyAddress, saleWord: c.roleType === "vendor" ? "sale" : "purchase",
      greeting: buildGreeting(c.name), content: a.content, portalUrl, theme: sender.theme ?? resolveEmailTheme(null),
      studioTheme: sender.studioTheme, identityName: sender.brandName ?? file.agency.name, logoUrl: sender.logoUrl, tileColor: sender.tileColor,
    }) : null;
    return { id: c.id, name: c.name, role: c.roleType, to, url, notification, preview: notification?.text.replaceAll(portalUrl, "[private portal link]") };
  });
  const push = { title: "New update for " + sale.propertyAddress.split(",")[0],
    body: a.content.length > 100 ? a.content.slice(0, 97) + "…" : a.content };
  const version = hashPayload({ sale, selected, recipients, sender, live, bucket, mailOn, push });
  return { version, sender, recipients, live, bucket, push };
}

type Plan = Awaited<ReturnType<typeof plan>>;

// Return counts only. Email acceptance is separate from delivery. An
// intercepted preview, a missing signal or a suppressed recipient cannot
// produce a stored sent copy. Nothing on this path is retried automatically.
export async function deliverActivityUpdate(expected: Plan, recordId: string, saleId: string, refresh: () => Promise<Plan>) {
  const eligibleEmails = expected.recipients.filter(r => r.to).length;
  if (!expected.live) return { delivery: "intercepted_held", heldEmails: eligibleEmails, acceptedEmails: 0, deviceRequests: 0 };
  let acceptedEmails = 0, deviceRequests = 0, failedEmails = 0, suppressedEmails = 0, unconfirmed = 0;
  let stored = false;
  for (const item of expected.recipients) {
    const check = async () => {
      const latest = await refresh().catch(() => null);
      return latest?.live && latest.version === expected.version && latest.recipients.some(r => r.id === item.id);
    };
    if (!await check()) break;
    try {
      await pushToContact(item.id, { ...expected.push, url: item.url });
      deviceRequests++;
    } catch { /* the portal entry is still available */ }
    if (!item.to || !item.notification) continue;
    if (!await check()) break;
    const { from, replyTo } = expected.sender;
    try {
      const sent = await sendEmail({ from, replyTo, to: item.to, ...item.notification, audienceBucket: expected.bucket });
      if (isSuppressed(sent)) suppressedEmails++;
      else if (!sent) unconfirmed++;
      else {
        acceptedEmails++;
        if (!stored) {
          stored = true;
          await prisma.outboundMessage.updateMany({
            where: { id: recordId, transactionId: saleId, visibleToClient: true, sentEmailHtml: null },
            data: { sentEmailHtml: item.notification.html, sentFromEmail: from },
          }).catch(() => {});
        }
      }
    } catch { failedEmails++; }
  }
  return { delivery: "check_separately", deviceRequests, acceptedEmails, failedEmails, suppressedEmails, unconfirmed,
    skippedEmails: eligibleEmails - acceptedEmails - failedEmails - suppressedEmails - unconfirmed };
}

export async function reviewSharedActivity(db: SaleDb, ctx: SaleClient, sale: File,
  request: ActivityChange, a: Sharing, participants: Participant[], role: string): Promise<SaleReview> {
  const p = await plan(db, ctx, sale, a);
  const rows = [
    { label: "Property", value: sale.propertyAddress },
    { label: "Record", value: a.direction + " " + a.method },
    { label: "Conversation with", value: participants.map(c => c.name + " (" + c.role + ")").join(", ") },
    { label: "Portal audience", value: p.recipients.map(c => c.name + " (" + c.role + ")").join(", ") },
    { label: "Effect", value: "Visible in the selected client portals and in file Activity immediately. No change to reminders." },
  ];
  if (p.recipients.some(c => c.role === "vendor")) rows.push({ label: "Seller access", value: "All sellers with portal access on this file can see the update." });
  const sameSide = (side: string, person: Participant) => person.role === side || person.role === side + " solicitor";
  if (p.recipients.some(c => participants.some(person => !sameSide(c.role, person)))) rows.push({
    label: "Check both sides", value: "Someone outside the original conversation could see this. Check every name and the wording.",
  });
  if (p.recipients.some(c => c.to)) {
    rows.push({ label: "Email from", value: p.sender.from });
    if (p.sender.replyTo) rows.push({ label: "Reply to", value: p.sender.replyTo });
  }
  for (const c of p.recipients) {
    rows.push({ label: "Email for " + c.name, value: c.to && c.notification
      ? [c.to, c.notification.subject, c.preview].join("\n") : "No email" });
  }
  rows.push({ label: "Notifications", value: p.live
    ? "Request the listed emails and a device alert for subscribed clients. Sent messages cannot be recalled."
    : "Emails and device alerts are held. The portal entry will still be visible." });
  return { heading: "Share a conversation update with clients", rows, bodyLabel: "Exact portal update",
    body: a.content, activityChange: request, state: { sale, version: p.version, participants, actor: ctx.actor.userId },
    save: async () => {
      const row = await writeSharedActivity({
        transactionId: sale.id, type: a.direction, method: a.method, contactIds: a.contactRefs, content: a.content,
        visibleToClient: true, sharedWithContactIds: a.shareWithRefs, createdById: ctx.actor.userId,
        createdByRole: role, scope: ctx.scope,
      }, db);
      const reload = async () => {
        if (!ctx.actor.grantId) throw refused();
        const fresh = await liveWriter(ctx.mcp, ctx.actor.userId, ctx.actor.grantId);
        const { sale: active } = await currentSale(prisma, fresh, sale.id);
        const posted = await prisma.outboundMessage.findFirst({
          where: { id: row.id, transactionId: active.id, createdById: fresh.actor.userId, visibleToClient: true,
            businessOnly: false, method: a.method, type: a.direction, content: a.content,
            sharedWithContactIds: { equals: a.shareWithRefs }, contactIds: { equals: a.contactRefs } },
          select: { id: true },
        });
        if (!posted) throw refused();
        return plan(prisma, fresh, active, a);
      };
      return { note: "The update is on the client portal. Check notifications separately. Do not resend it.",
        result: { activityRef: "message:" + row.id, portalVisible: true, audienceCount: p.recipients.length },
        afterCommit: () => deliverActivityUpdate(p, row.id, sale.id, reload) };
    } };
}
