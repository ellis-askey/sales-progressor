import { prisma } from "@/lib/prisma";
import type { Prisma } from "@prisma/client";
import { extractFirstName } from "@/lib/contacts/displayName";
import { isActiveRoundContact } from "@/lib/contacts/round-scope";

/**
 * Generic primitive. Most callers should use the typed event helpers below
 * so the `type` string and payload shape stay consistent.
 *
 * Distinct from SystemNotification (the platform-flag table used by
 * medians_ready and similar). This table is user-facing; that one isn't.
 */
export async function createNotification(args: {
  userId: string;
  type: string;
  transactionId?: string | null;
  payload: Prisma.InputJsonValue;
}, db: Prisma.TransactionClient = prisma): Promise<void> {
  await db.notification.create({
    data: {
      userId: args.userId,
      type: args.type,
      transactionId: args.transactionId ?? null,
      payload: args.payload,
    },
  });
}

/**
 * A client-facing "you did this" note, shown back to the client in their own
 * portal timeline. Used for self-service actions (onward changes, solicitor
 * switch, agent edits) so the client sees a record of what they told us.
 *
 * Privacy: the note is addressed to the actor's OWN side only. A purchaser's
 * timeline filters by their own contactId, and the vendor's timeline now shows
 * only file-wide broadcasts plus vendor-addressed notes (see getPortalTimeline),
 * so a note never crosses to the other side in either direction.
 *
 * Plural-aware: when more than one client sits on the same side of the file,
 * the note names the actor ("Sam let us know…") so co-clients know who acted;
 * a lone client sees the second-person form ("You let us know…").
 */
export async function addPortalClientSelfNote(opts: {
  transactionId: string;
  actorContactId: string;
  actorName: string;
  side: "vendor" | "purchaser";
  /** Second-person form, e.g. "You let us know your onward purchase changed." */
  singular: string;
  /** Name-led form for co-clients; receives the actor's first name. */
  plural: (firstName: string) => string;
}): Promise<void> {
  const roleType = opts.side === "vendor" ? "vendor" : "purchaser";
  // Relist safety: on a purchaser self-note, address only the ACTIVE round's
  // buyer(s). Without this the fallen-through buyer's contactId was included in
  // the client-visible note (and the row was written round-unstamped).
  const tx = await prisma.propertyTransaction.findUnique({
    where: { id: opts.transactionId },
    select: { activeBuyerRoundId: true },
  });
  const activeRoundId = tx?.activeBuyerRoundId ?? null;
  const sameSideAll = await prisma.contact.findMany({
    where: { propertyTransactionId: opts.transactionId, roleType },
    select: { id: true, roleType: true, buyerRoundId: true },
  });
  const sameSide = sameSideAll.filter((c) => isActiveRoundContact(c, activeRoundId));
  if (sameSide.length === 0) return;
  // One shared row addressed to everyone on the side. `content` is the name-led
  // form ("Lauren updated…") — what co-clients (and the agent view) should see.
  // `selfNoteSelfText` is the second-person form; the portal reader swaps to it
  // when the VIEWER is the actor, so a client never reads about themselves in
  // the third person on their own portal.
  const firstName = extractFirstName(opts.actorName);
  // internal_note + visibleToClient:true: shows in the client's own timeline
  // (the updates feed is type-agnostic on visibleToClient) without counting as
  // an `outbound` comm, which would pollute chase-timing queries.
  await prisma.outboundMessage.create({
    data: {
      transactionId: opts.transactionId,
      type: "internal_note",
      visibleToClient: true,
      contactIds: sameSide.map((c) => c.id),
      content: opts.plural(firstName),
      selfNoteActorContactId: opts.actorContactId,
      selfNoteSelfText: opts.singular,
      // Stamp the round so the note is attributed to the current sale (purchaser
      // side); vendor notes are file-level (null).
      buyerRoundId: opts.side === "purchaser" ? activeRoundId : null,
    },
  });
}

/** Marks every unread notification for a user as read. Called when the bell is clicked. */
export async function markAllReadForUser(userId: string): Promise<number> {
  const result = await prisma.notification.updateMany({
    where: { userId, readAt: null },
    data: { readAt: new Date() },
  });
  return result.count;
}

/**
 * Event D: a sale was relisted with a new buyer. Recipient is the file
 * owner who held it before the relist — assignedUser on outsourced files,
 * agentUser on self-managed. Skip-gracefully cases (no assignee on
 * outsourced — withdrawn before SP claim) are the caller's responsibility.
 *
 * The bell string is kept in sync with the matching push in
 * pushTransactionRelisted (lib/agent/push-events.ts): change both together.
 * The renderer MUST use the pre-rendered payload values verbatim:
 *   title:  "Sale relisted with a new buyer"
 *   body:   "{address} · New buyer: {buyerName} (sale {roundNumber})"
 *
 * Operationally important: the relist action fires the outsource intro
 * email to the new buyer promising contact within two working days. If
 * the SP isn't told the file is back, that promise can silently breach.
 * This bell is what makes the email's promise keepable.
 */
export async function notifyTransactionRelisted(args: {
  userId: string;
  transactionId: string;
  propertyAddress: string;
  newBuyerName: string;
  newRoundNumber: number;
}): Promise<void> {
  await createNotification({
    userId: args.userId,
    type: "transaction_relisted",
    transactionId: args.transactionId,
    payload: {
      propertyAddress: args.propertyAddress,
      newBuyerName: args.newBuyerName,
      newRoundNumber: args.newRoundNumber,
      // Pre-rendered strings so any renderer can use the locked copy
      // without re-stitching it from the parts (and accidentally drifting).
      title: "Sale relisted with a new buyer",
      body: `${args.propertyAddress} · New buyer: ${args.newBuyerName} (sale ${args.newRoundNumber})`,
    },
  });
}

/**
 * A colleague replied to a staff member's activity note, and the replier ticked
 * the optional "Let {author} know" toggle on the reply composer. Recipient is the
 * ORIGINAL note author (a staff member already on the file — Law 7: no
 * cross-tenant lookup, the caller only ever passes the note's own author id).
 *
 * Kept in sync with the matching push in pushNoteReply
 * (lib/agent/push-events.ts): change both together. The renderer MUST use the
 * pre-rendered payload values verbatim:
 *   title:  "New reply on your note"
 *   body:   "{replierName} replied to your note on {propertyAddress}"
 */
export async function notifyNoteReply(args: {
  userId: string;
  transactionId: string;
  replierName: string;
  notePreview: string;
  propertyAddress: string;
}, db: Prisma.TransactionClient = prisma): Promise<void> {
  await createNotification({
    userId: args.userId,
    type: "note_reply",
    transactionId: args.transactionId,
    payload: {
      replierName: args.replierName,
      notePreview: args.notePreview,
      propertyAddress: args.propertyAddress,
      // Pre-rendered strings so any renderer uses the locked copy verbatim.
      title: "New reply on your note",
      body: `${args.replierName} replied to your note on ${args.propertyAddress}`,
    },
  }, db);
}

/** Someone @mentioned this user in a note or comment on the file. */
export async function notifyNoteMention(args: {
  userId: string;
  transactionId: string;
  mentionerName: string;
  notePreview: string;
  propertyAddress: string;
}, db: Prisma.TransactionClient = prisma): Promise<void> {
  await createNotification({
    userId: args.userId,
    type: "note_mention",
    transactionId: args.transactionId,
    payload: {
      mentionerName: args.mentionerName,
      notePreview: args.notePreview,
      propertyAddress: args.propertyAddress,
      title: "You were mentioned",
      body: `${args.mentionerName} mentioned you on ${args.propertyAddress}`,
    },
  }, db);
}

/** Event A: an agency-side user confirmed a milestone on an outsourced file. */
export async function notifyOutsourcedMilestoneConfirmed(args: {
  spUserId: string;
  transactionId: string;
  confirmerName: string;
  milestoneLabel: string;
  milestoneCode: string;
}): Promise<void> {
  await createNotification({
    userId: args.spUserId,
    type: "agent_outsourced_milestone_confirm",
    transactionId: args.transactionId,
    payload: {
      confirmerName: args.confirmerName,
      milestoneLabel: args.milestoneLabel,
      milestoneCode: args.milestoneCode,
    },
  });
}

/**
 * Event B: a buyer or seller confirmed a milestone via the client portal.
 * userId is the file owner whose bell should ring — assignedUser on
 * outsourced files, agentUser on self-managed (callers compute the right
 * one via `assignedUser?.id ?? agentUserId`).
 */
export async function notifyPortalMilestoneConfirmed(args: {
  userId: string;
  transactionId: string;
  contactName: string;
  contactRole: string;
  milestoneLabel: string;
  milestoneCode: string;
}): Promise<void> {
  await createNotification({
    userId: args.userId,
    type: "portal_milestone_confirm",
    transactionId: args.transactionId,
    payload: {
      contactName: args.contactName,
      contactRole: args.contactRole,
      milestoneLabel: args.milestoneLabel,
      milestoneCode: args.milestoneCode,
    },
  });
}

/**
 * Event C: a buyer or seller set an expected date on a milestone via the
 * respond page (B7's three-action UI). Same userId semantics as Event B.
 * Softer event than a confirm — surfaces in the bell + activity feed but
 * no email is sent.
 */
export async function notifyPortalExpectedDateSet(args: {
  userId: string;
  transactionId: string;
  contactName: string;
  contactRole: string;
  milestoneLabel: string;
  milestoneCode: string;
  expectedDate: Date;
}): Promise<void> {
  await createNotification({
    userId: args.userId,
    type: "portal_expected_date_set",
    transactionId: args.transactionId,
    payload: {
      contactName: args.contactName,
      contactRole: args.contactRole,
      milestoneLabel: args.milestoneLabel,
      milestoneCode: args.milestoneCode,
      expectedDate: args.expectedDate.toISOString(),
    },
  });
}

/**
 * Event D: a buyer or seller left a chase-note on the respond page.
 * Same userId semantics as Event B. The note ALSO writes a PortalMessage
 * row (existing behaviour via sendClientPortalMessage) — this notification
 * surfaces the note in the bell + activity feed alongside the messages
 * view, so it isn't easy to miss when reviewing a file.
 */
export async function notifyPortalChaseNote(args: {
  userId: string;
  transactionId: string;
  contactName: string;
  contactRole: string;
  milestoneLabel: string;
  milestoneCode: string;
  notePreview: string;
}): Promise<void> {
  await createNotification({
    userId: args.userId,
    type: "portal_chase_note",
    transactionId: args.transactionId,
    payload: {
      contactName: args.contactName,
      contactRole: args.contactRole,
      milestoneLabel: args.milestoneLabel,
      milestoneCode: args.milestoneCode,
      notePreview: args.notePreview,
    },
  });
}

/**
 * A mortgage buyer tapped "Request a call back" on the broker card, and the
 * broker is the agency's OWN broker (not a TSP provider). That path only sends
 * one email to the agent, which can be missed — or, if no agent email is on
 * file, sent nothing at all. This bell is the in-app trace so the request can't
 * silently stall. Recipient is the person the email targets (agentUser, falling
 * back to assignedUser) so one human gets it on both surfaces.
 *
 * The TSP-broker path doesn't need this — it logs a QuoteRequest into the
 * Command Centre quotes inbox, which is its in-app trace.
 *
 * Pre-rendered body so the bell renderer uses it verbatim (no re-stitching).
 */
export async function notifyBrokerCallbackRequested(args: {
  userId: string;
  transactionId: string;
  contactName: string;
  firmName: string;
  propertyAddress: string;
  preferredMethod: string;
}): Promise<void> {
  await createNotification({
    userId: args.userId,
    type: "broker_callback_requested",
    transactionId: args.transactionId,
    payload: {
      contactName: args.contactName,
      firmName: args.firmName,
      propertyAddress: args.propertyAddress,
      preferredMethod: args.preferredMethod,
      title: "Broker call-back requested",
      body: `${args.contactName} asked to speak with ${args.firmName} about ${args.propertyAddress}. Preferred contact: ${args.preferredMethod}.`,
    },
  });
}
