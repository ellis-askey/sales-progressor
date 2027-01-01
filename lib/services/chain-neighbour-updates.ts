// Note A — onward-neighbour update notifications.
//
// When a SELLER confirms a step on their onward-purchase tracker, we let the
// agent handling that onward purchase (the chain link ABOVE) know — a polite
// "we've been informed" note, agency-branded, with a small "see the chain on
// Sales Progressor" nudge. Value to a neighbour before they're a customer.
//
// Guardrails (never spam):
//   - The managing progression company or owning agency must have opted in.
//   - The neighbour must have been INVITED (inviteStatus = SENT) and not yet
//     joined — never a cold contact, never an existing customer.
//   - The neighbour must have an email and not have unsubscribed.
//   - Several confirmations in a short window drain into ONE concise digest.
//
// Its own tiny queue (ChainNeighbourUpdate) rather than OutboundEmailQueue,
// which only accepts a User/Contact recipient (a stub agent is neither).
//
// See docs/active/three-notes-distilled-2026-08-27.md (Note A).

import { createHash } from "node:crypto";
import { Prisma } from "@prisma/client";
import * as Sentry from "@sentry/nextjs";
import { prisma } from "@/lib/prisma";
import { sendAgentEmail } from "@/lib/email/agent-log";
import { resolveChainInviteSender } from "@/lib/chain/invite";
import { neighbourStepClause } from "@/lib/updates-copy";
import { buildInviteUnsubscribeUrl } from "@/lib/email/unsubscribe";
import { isNonDeliverableRecipient, isSuppressed } from "@/lib/email";
import { buildChainUpdate } from "@/lib/emails/chain-update";
import { greetingName } from "@/lib/contacts/displayName";

// Several confirmations within this window collapse into one digest email.
const BATCH_WINDOW_MS = 10 * 60 * 1000;

// Cap the neighbour update at the last step before exchange of contracts. Exchange
// and completion are legal moments the client SELF-reports — if that report is wrong
// and the neighbour acts on it (e.g. releases keys), we'd be in the middle of it. Not
// ours to relay, so we never send for those. Everything up to "ready to exchange"
// sends. Onward (buying) codes: PM26/PM27. Related sale (selling) codes: VM19/VM20.
const CAPPED_MILESTONE_CODES = new Set(["PM26", "PM27", "VM19", "VM20"]);

// Direction of a neighbour update, read from the confirmed step code. Onward
// (buying) steps are PM*; related-sale (selling) steps are VM*. The two never
// share codes, so the code alone tells us which copy + which client to name.
type NeighbourDirection = "onward" | "related";
function directionForCode(code: string): NeighbourDirection {
  return code.startsWith("VM") ? "related" : "onward";
}

function baseUrl(): string {
  return process.env.NEXTAUTH_URL ?? "https://portal.thesalesprogressor.co.uk";
}

// Use one rule at confirmation and again before the provider handoff. A
// neighbour is local to the same branch. An equal position on another
// branch, or an address-less searching client, is never a fallback agent.
async function resolveUpdate(transactionId: string, direction: NeighbourDirection) {
  const related = direction === "related";
  const source = await prisma.propertyTransaction.findFirst({
    where: { id: transactionId, isDemo: false, status: "active" },
    select: {
      agency: { select: { id: true, name: true, chainNeighbourUpdatesEnabled: true } },
      progressionBusiness: { select: { id: true, isTsp: true, chainUpdatesEnabled: true } },
      activeBuyerRoundId: true, activeBuyerRound: { select: { transactionId: true, status: true } },
      buyerRounds: { select: { id: true }, take: 1 },
      chainLink: { select: { id: true, transactionId: true, chainId: true, position: true,
        branchKey: true, withdrawalStatus: true, chain: { select: { status: true } } } },
      contacts: {
        where: { roleType: related ? "purchaser" : "vendor", portalEligible: true },
        orderBy: [{ createdAt: "asc" }, { id: "asc" }],
        select: { id: true, name: true, buyerRoundId: true, isPrincipal: true },
      },
    },
  });
  const own = source?.chainLink;
  if (!source?.agency || !own || own.transactionId !== transactionId || own.chain.status !== "ACTIVE" ||
      own.withdrawalStatus === "WITHDRAWN" || own.withdrawalStatus === "BREAK_CHAIN") return null;
  const business = source.progressionBusiness;
  const managed = business && !business.isTsp;
  if (!(managed ? business.chainUpdatesEnabled : source.agency.chainNeighbourUpdatesEnabled)) return null;
  const roundId = source.activeBuyerRoundId;
  if (related && (roundId ? source.activeBuyerRound?.transactionId !== transactionId ||
      source.activeBuyerRound.status !== "active" : source.buyerRounds.length > 0)) return null;
  const people = source.contacts.filter(p => !related || p.buyerRoundId === roundId);
  // Only a principal can be named, including when a helper reported the step.
  const principal = people.find(p => p.isPrincipal);
  if (!principal) return null;

  const link = await prisma.chainLink.findFirst({
    where: { chainId: own.chainId, position: own.position + (related ? 1 : -1), branchKey: own.branchKey,
      transactionId: null, claimedByUserId: null, inviteStatus: "SENT", stubSearchStatus: null,
      inviteUnsubscribedAt: null, inviteBouncedAt: null, inviteDeclinedAt: null },
    select: { id: true, inviteToken: true, stubAgentEmail: true, stubAgentName: true, stubAgencyName: true,
      stubPropertyAddress: true, withdrawalStatus: true },
  });
  if (!link?.stubAgentEmail?.trim() || !link.stubPropertyAddress?.trim() ||
      link.withdrawalStatus === "WITHDRAWN" || link.withdrawalStatus === "BREAK_CHAIN") return null;
  const steps = await prisma.onwardStepConfirmation.findMany({
    where: { tracker: { transactionId, kind: related ? "related_sale" : "onward_purchase", status: "active" },
      source: related ? "buyer" : "seller", confirmedByContactId: { in: people.map(p => p.id) } },
    select: { id: true, milestoneCode: true, confirmedByContactId: true },
  });
  const identity = { transactionId, direction, own, link, agency: source.agency.id, manager: business?.id,
    buyer: related ? roundId : null, principal: principal.id };
  function fingerprint(code: string) {
    if (!(related ? /^VM\d+$/ : /^PM\d+$/).test(code) || CAPPED_MILESTONE_CODES.has(code)) return null;
    const step = steps.find(s => s.milestoneCode === code);
    return step ? createHash("sha256").update(JSON.stringify({ identity, step })).digest("hex") : null;
  }
  return { agency: source.agency.name, actor: principal.name, link, email: link.stubAgentEmail, fingerprint };
}

async function enqueue(transactionId: string, milestoneCode: string, direction: NeighbourDirection) {
  if (CAPPED_MILESTONE_CODES.has(milestoneCode) || directionForCode(milestoneCode) !== direction) return;
  const update = await resolveUpdate(transactionId, direction);
  const sourceFingerprint = update?.fingerprint(milestoneCode);
  if (!update || !sourceFingerprint) return;
  await prisma.chainNeighbourUpdate.create({
    data: { chainLinkId: update.link.id, transactionId, milestoneCode, sourceFingerprint,
      scheduledFor: new Date(Date.now() + BATCH_WINDOW_MS) },
  }).catch(err => {
    if (err?.code !== "P2002") throw err; // one step per neighbour
  });
}

export function enqueueOnwardNeighbourUpdate(transactionId: string, milestoneCode: string) {
  return enqueue(transactionId, milestoneCode, "onward");
}

export function enqueueRelatedSaleNeighbourUpdate(transactionId: string, milestoneCode: string) {
  return enqueue(transactionId, milestoneCode, "related");
}

/**
 * Send every due update, one email per neighbour (single or digest). Called by
 * the drain cron. Returns how many emails were sent.
 */
export async function drainChainNeighbourUpdates(now: Date = new Date()): Promise<{ sent: number }> {
  // Due, but not older than a day — a persistently-failing send ages out rather
  // than retrying forever, and a day-old chain update isn't worth sending anyway.
  const staleCutoff = new Date(now.getTime() - 24 * 60 * 60 * 1000);
  const due = await prisma.chainNeighbourUpdate.findMany({
    where: { sentAt: null, scheduledFor: { lte: now }, createdAt: { gte: staleCutoff } },
    select: { id: true, chainLinkId: true, transactionId: true, milestoneCode: true, sourceFingerprint: true },
    orderBy: { createdAt: "asc" },
  });
  if (due.length === 0) return { sent: 0 };

  // Group by neighbour link AND direction (onward vs related). Direction is read
  // from the step code — PM = onward (buying, notify above), VM = related (selling,
  // notify below) — so a rare neighbour that receives both gets one email per side.
  const byGroup = new Map<string, typeof due>();
  for (const r of due) {
    const direction = directionForCode(r.milestoneCode);
    const key = `${r.chainLinkId}::${r.transactionId}::${direction}`;
    const list = byGroup.get(key) ?? [];
    list.push(r);
    byGroup.set(key, list);
  }

  let sent = 0;
  for (const rows of byGroup.values()) {
    const chainLinkId = rows[0].chainLinkId;
    const direction = directionForCode(rows[0].milestoneCode);
    const rowIds = rows.map((r) => r.id);
    // Atomic claim (P2): flip sentAt null→now BEFORE sending so an overlapping
    // drain run (Vercel cron is at-least-once) can't send this neighbour group
    // twice — the loser matches 0 rows and skips. Kept whether we email or drop
    // (opted out / suppressed) so a dropped neighbour is never retried; released
    // back to null in the catch so a genuine send failure retries next drain
    // (still bounded by the 24h staleCutoff on the query above).
    // RETURNING prevents an overlapping worker from including a step it
    // didn't claim, even if a new step became due between the two reads.
    const claimed = await prisma.$queryRaw<{ id: string }[]>(Prisma.sql`
      UPDATE "ChainNeighbourUpdate" SET "sentAt" = ${now}
      WHERE "id" IN (${Prisma.join(rowIds)}) AND "sentAt" IS NULL
      RETURNING "id"
    `);
    if (!claimed.length) continue;
    const ids = new Set(claimed.map(row => row.id));
    try {
      const emailed = await sendNeighbourGroup(chainLinkId, rows.filter(row => ids.has(row.id)), direction);
      if (emailed) sent++;
    } catch (err) {
      await prisma.chainNeighbourUpdate.updateMany({ where: { id: { in: [...ids] }, sentAt: now }, data: { sentAt: null } });
      Sentry.captureException(err);
      console.error(`[drainChainNeighbourUpdates] link ${chainLinkId} failed`, err);
    }
  }
  return { sent };
}

async function sendNeighbourGroup(
  chainLinkId: string,
  rows: { transactionId: string; milestoneCode: string; sourceFingerprint: string | null }[],
  direction: NeighbourDirection,
): Promise<boolean> {
  const sourceTransactionId = rows[0].transactionId;
  const source = await resolveUpdate(sourceTransactionId, direction);
  if (!source || source.link.id !== chainLinkId || isNonDeliverableRecipient(source.email)) return false;
  const { link } = source;
  const eligible = rows.filter(r => r.sourceFingerprint && r.sourceFingerprint === source.fingerprint(r.milestoneCode));
  if (!eligible.length) return false;
  const isRelated = direction === "related";
  const actorRelation = isRelated ? "the seller of" : "the buyer of";
  const fallbackActor = isRelated ? "your seller" : "your buyer";

  // Raw name drives the pronoun (his/her from a title, else their); the display
  // name drops the honorific (voice rule: no titles in rendered names). So
  // "Mr Marcus Fielding" shows as "Marcus Fielding" but reads "his".
  const rawName = source.actor || fallbackActor;
  const displayName = rawName.replace(/^(mr|mrs|ms|miss|dr|prof|sir|dame|lord|lady)\.?\s+/i, "").trim() || rawName;
  const onwardAddress = link.stubPropertyAddress ?? "the property";

  const codes = [...new Set(eligible.map((r) => r.milestoneCode))];
  const defs = await prisma.milestoneDefinition.findMany({
    where: { code: { in: codes } },
    select: { code: true, name: true },
  });
  const nameByCode = new Map(defs.map((d) => [d.code, d.name]));
  // Bespoke, possessive, third-person clauses ("his solicitor has received his
  // mortgage offer") — never the seller's own second-person portal wording.
  const labels = codes.map((c) => neighbourStepClause(c, { name: rawName }, nameByCode.get(c) ?? c));

  const sender = await resolveChainInviteSender(sourceTransactionId, {
    name: source.agency,
    agencyId: null,
    agencyName: source.agency,
  });

  const claimUrl = link.inviteToken ? `${baseUrl()}/claim?token=${link.inviteToken}` : `${baseUrl()}/`;
  const unsubscribeUrl = buildInviteUnsubscribeUrl(chainLinkId);

  const { subject, html, text } = buildChainUpdate({
    recipientName: greetingName(link.stubAgentName),
    agencyName: sender.displayAgency,
    sellerName: displayName,
    actorRelation,
    onwardAddress,
    labels,
    chainUrl: claimUrl,
    unsubscribeUrl,
  });

  // Sender and copy resolution involve further reads. Check the exact
  // destination, participants and confirmed steps again at handoff.
  const latest = await resolveUpdate(sourceTransactionId, direction);
  if (!latest || latest.actor !== source.actor || latest.agency !== source.agency ||
      eligible.some(r => latest.fingerprint(r.milestoneCode) !== r.sourceFingerprint)) return false;
  const result = await sendAgentEmail({
    to: latest.email,
    subject,
    html,
    text,
    from: sender.from,
    replyTo: sender.replyTo,
    kind: "chain_neighbour_update",
    meta: { originatorAgency: sender.displayAgency },
  });
  // The queue claim retires suppressed groups too. Only count a real handoff.
  return result != null && !isSuppressed(result);
}

// The neighbour-update email is now the redesigned buildChainUpdate template
// (lib/emails/chain-update.ts), wired in sendNeighbourGroup above.
