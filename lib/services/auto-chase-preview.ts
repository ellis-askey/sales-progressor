import "server-only";
import { type AccessScope, scopeReminderLogWhere } from "@/lib/security/access-scope";
import { prisma } from "@/lib/prisma";
import { applyAgencySolicitorOverrides } from "@/lib/services/solicitor-cc";
import { isActiveRoundContact } from "@/lib/contacts/round-scope";
import { isClientChaseable } from "@/lib/chase/chaseable-milestones";
import { nextCronRun, CLIENT_CRON } from "@/lib/services/reminder-autopilot";
import { assembleDigestPayload } from "@/lib/email/client-chase-digest";
import { buildSolicitorDigestEmail } from "@/lib/solicitor-confirm/digest-email";
import { signSolicitorToken } from "@/lib/solicitor-confirm/token";
import { getAvatarPublicUrl } from "@/lib/supabase-storage";
import { joinNames } from "@/lib/services/chase-recipients";
import { resolveClientChaseContent } from "@/lib/agency-email/templates";
import { getChaseOverridesForBuild } from "@/lib/services/chase-overrides";
import { wrapEditedBody } from "@/lib/email/wrap-edited-body";

export type AutoChasePreview = {
  ok: true;
  pipeline: "client" | "solicitor";
  recipientName: string;
  recipientRole: string;
  subject: string;
  html: string;
} | { ok: false; error: string };

function sideForCode(code: string): "vendor" | "purchaser" {
  return code.startsWith("PM") ? "purchaser" : "vendor";
}

// The Reminders tab picks its first portal contact. A connected assistant
// supplies a current recipient and only the logs still on that send run.
export async function renderAutoChasePreview(
  scope: AccessScope,
  logId: string,
  pipeline: "client" | "solicitor",
  connected?: { transactionId: string; activeBuyerRoundId: string | null; contactId?: string; logIds: string[] },
): Promise<AutoChasePreview> {
  if (scope.mcpFile && !connected) return { ok: false, error: "Check file access." };
  const log = await prisma.reminderLog.findFirst({
    where: { ...scopeReminderLogWhere(scope, logId),
      ...(connected ? { status: "active" as const, transactionId: connected.transactionId } : {}) },
    select: {
      nextDueDate: true,
      reminderRule: { select: { targetMilestoneCode: true, anchorMilestone: { select: { name: true } } } },
      transaction: {
        select: {
          id: true, propertyAddress: true, purchasePrice: true, agencyId: true, progressionBusinessId: true, activeBuyerRoundId: true,
          agency: { select: { name: true } },
          agentUser: { select: { name: true, phone: true, image: true } },
          assignedUser: { select: { name: true, phone: true, image: true } },
          contacts: { select: { id: true, name: true, roleType: true, portalToken: true, buyerRoundId: true } },
          vendorSolicitorFirm: { select: { name: true } },
          vendorSolicitorContact: { select: { id: true, name: true, email: true, phone: true, secondaryEmail: true } },
          purchaserSolicitorFirm: { select: { name: true } },
          purchaserSolicitorContact: { select: { id: true, name: true, email: true, phone: true, secondaryEmail: true } },
        },
      },
    },
  });

  const code = log?.reminderRule.targetMilestoneCode;
  const tx = log?.transaction;
  if (!log || !tx || !code) return { ok: false, error: "This reminder can't be previewed." };
  if (connected && (tx.activeBuyerRoundId !== connected.activeBuyerRoundId || !connected.logIds.includes(logId))) {
    return { ok: false, error: "Reopen Reminders." };
  }
  await applyAgencySolicitorOverrides(tx);

  const side = sideForCode(code);
  const brand = tx.agency?.name ?? "Sales Progressor";
  const milestoneLabel = log.reminderRule.anchorMilestone?.name ?? "the outstanding step";

  if (pipeline === "solicitor") {
    const firmName = side === "vendor" ? tx.vendorSolicitorFirm?.name ?? null : tx.purchaserSolicitorFirm?.name ?? null;
    const solContact = side === "vendor" ? tx.vendorSolicitorContact : tx.purchaserSolicitorContact;
    const sellerNames = joinNames(tx.contacts.filter((c) => c.roleType === "vendor").map((c) => c.name));
    const buyerNames = joinNames(tx.contacts.filter((c) => c.roleType === "purchaser" && isActiveRoundContact(c, tx.activeBuyerRoundId)).map((c) => c.name));
    const ownClientNames = (side === "vendor" ? sellerNames : buyerNames) || tx.propertyAddress;
    const person = tx.assignedUser ?? tx.agentUser;
    const token = signSolicitorToken(tx.id, side);
    const base = process.env.NEXTAUTH_URL ?? "https://portal.thesalesprogressor.co.uk";

    const built = buildSolicitorDigestEmail({
      brand,
      address: tx.propertyAddress,
      pricePence: tx.purchasePrice,
      sellerNames,
      buyerNames,
      side,
      firmName,
      ownClientNames,
      steps: [{ label: milestoneLabel }],
      confirmUrl: `${base}/s/${token}`,
      stopUrl: `${base}/s/${token}/stop`,
      qrUrl: `${base}/s/${token}/qr`,
      personName: person?.name ?? brand,
      personPhone: person?.phone ?? null,
      avatarUrl: getAvatarPublicUrl(person?.image),
    });

    // Apply an agent's per-chase edit from the timeline (that's what will send):
    // an edited subject replaces ours; an edited body sends verbatim in a plain
    // frame instead of the branded shell (mirrors sendDigestForGroup).
    const ov = (await getChaseOverridesForBuild(tx.id)).get(`sol:${side}|${code}`);
    const subject = ov?.subjectOverride?.trim() ? ov.subjectOverride : built.subject;
    const html = ov?.bodyOverride?.trim() ? wrapEditedBody(ov.bodyOverride) : built.html;

    return {
      ok: true,
      pipeline: "solicitor",
      recipientName: firmName ?? solContact?.name ?? `${side === "vendor" ? "Seller" : "Buyer"}'s solicitor`,
      recipientRole: `${side === "vendor" ? "Seller" : "Buyer"}'s solicitor`,
      subject,
      html,
    };
  }

  // Client pipeline — nudge digest to the client (buyer/seller).
  const clientRole = side; // vendor / purchaser contact roleType
  const contact = tx.contacts.find((c) => c.roleType === clientRole && c.portalToken &&
    (!connected || (connected.contactId === c.id && (clientRole === "vendor" || c.buyerRoundId === tx.activeBuyerRoundId))));
  if (!contact || !contact.portalToken) return { ok: false, error: "No client with portal access to preview." };

  // Digest grouping (critique 2026-10-05): the real send combines every client
  // chase due to the SAME contact at the SAME cron run into one email, so a
  // single-milestone preview misrepresents what actually lands. Gather the
  // sibling client chases for this transaction + side whose next send falls on
  // the same run as this one, and preview the combined digest. If nothing else
  // is due in that run (e.g. the others got completed), this collapses back to
  // the one step — which is exactly the adaptive behaviour we want.
  const thisSend = nextCronRun(new Date(log.nextDueDate), CLIENT_CRON);
  const siblings = await prisma.reminderLog.findMany({
    where: {
      transactionId: tx.id,
      status: "active",
      id: { not: logId, ...(connected ? { in: connected.logIds } : {}) },
      // Drop rows the digest won't send: an escalated or handed-back chase has
      // left autopilot. A merely manually-chased row is kept — the cron still
      // sends it, so it really would be in the same digest.
      chaseTasks: { none: { status: "pending", OR: [{ priority: "escalated" }, { fallbackKind: { not: null } }] } },
    },
    select: { nextDueDate: true, reminderRule: { select: { targetMilestoneCode: true } } },
  });

  // Collect this step plus the same-run siblings on this side, earliest-due
  // first, deduped by code.
  const dueByCode = new Map<string, Date>();
  dueByCode.set(code, new Date(log.nextDueDate));
  for (const s of siblings) {
    const sc = s.reminderRule.targetMilestoneCode;
    if (!sc || sideForCode(sc) !== side || !isClientChaseable(sc)) continue;
    if (nextCronRun(new Date(s.nextDueDate), CLIENT_CRON) !== thisSend) continue;
    const existing = dueByCode.get(sc);
    if (!existing || s.nextDueDate < existing) dueByCode.set(sc, new Date(s.nextDueDate));
  }
  const orderedCodes = [...dueByCode.entries()]
    .sort((a, b) => a[1].getTime() - b[1].getTime())
    .map(([c]) => c);

  // The agency's own client-chase copy from settings (subject/intro/outro) — an
  // empty result falls back to our rotating default inside assembleDigestPayload,
  // so this is exactly what the send would use.
  const agencyCopy = await resolveClientChaseContent(tx.agencyId, tx.progressionBusinessId);
  const { subject, html } = assembleDigestPayload({
    transaction: { id: tx.id, propertyAddress: tx.propertyAddress },
    contact: { id: contact.id, name: contact.name, portalToken: contact.portalToken },
    milestones: orderedCodes.map((c) => ({ code: c })),
    agencyName: brand,
    recipientSide: side,
    agencyCopy,
  });

  return {
    ok: true,
    pipeline: "client",
    recipientName: contact.name,
    recipientRole: side === "vendor" ? "Seller" : "Buyer",
    subject,
    html,
  };
}
