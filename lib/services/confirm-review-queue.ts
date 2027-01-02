import "server-only";
import type { Prisma } from "@prisma/client";
import { waitingMail } from "@/lib/email/pending-claim";

// Shared by TSP's review tray and a signed-in review in a connected
// assistant. The caller checks the viewer and owns the transaction.
export class QueueChanged extends Error {}

// The digest job runs every five minutes. Milliseconds can differ for updates
// entered together. Never change any row's delivery time to combine them.
export function sameDigestWindow(rows: { scheduledFor: Date }[]) {
  const tick = (row: typeof rows[number]) => Math.ceil(row.scheduledFor.getTime() / 300_000);
  return rows.length > 0 && rows.every(row => tick(row) === tick(rows[0]));
}

type Db = Prisma.TransactionClient;
type Caller = { id: string; name?: string | null };

export async function cancelUpdates(db: Db, tx: { id: string }, actor: Caller, emailIds?: string[]) {
  const scopeGate: Record<string, unknown> = {
    emailType: "MILESTONE_CONFIRMATION",
    ...waitingMail,
    recipientContact: { propertyTransactionId: tx.id },
  };
  if (emailIds && emailIds.length > 0) {
    scopeGate.id = { in: emailIds };
  }

  // Fetch first so we can name the milestones in the audit note.
  const rows = await db.outboundEmailQueue.findMany({
    where: scopeGate,
    select: { id: true, sourceId: true, recipientContactId: true, recipientContact: { select: { name: true } } },
  });
  if (emailIds?.length && rows.length !== new Set(emailIds).size) throw new QueueChanged();
  if (rows.length === 0) return 0;

  // Stamp errorAt with a "cancelled by agent" reason. The drain skips
  // any row with errorAt set, so this quietly removes them from send.
  const changed = await db.outboundEmailQueue.updateMany({
    where: { ...scopeGate, id: { in: rows.map(row => row.id) } },
    data: {
      errorAt: new Date(),
      errorMessage: `Cancelled by ${actor.name ?? "agent"} via review tray`,
    },
  });

  if (changed.count !== rows.length) throw new QueueChanged();

  // If specific rows were removed (per-bullet remove in the modal), clear
  // any edited-digest override on the surviving rows of the affected
  // recipients — the edited body may still mention the removed update, so
  // the survivors revert to the auto-assembled digest.
  if (emailIds && emailIds.length > 0) {
    const affected = [...new Set(rows.map((r) => r.recipientContactId).filter((v): v is string => v !== null))];
    if (affected.length > 0) {
      const survivors = await db.outboundEmailQueue.findMany({
        where: {
          emailType: "MILESTONE_CONFIRMATION",
          ...waitingMail,
          recipientContactId: { in: affected },
          recipientContact: { propertyTransactionId: tx.id },
        },
        select: { id: true, payload: true, scheduledFor: true },
      });
      for (const s of survivors) {
        const p = (s.payload ?? {}) as Record<string, unknown>;
        if (p.digestOverride !== undefined) {
          delete p.digestOverride;
          const cleared = await db.outboundEmailQueue.updateMany({
            where: { ...waitingMail, id: s.id },
            data: { payload: p as object },
          });
          if (!cleared.count) throw new QueueChanged();
        }
      }
    }
  }

  // One plain-English internal note recording who was NOT emailed. Recipient
  // names only — no milestone codes (they're internal). The steps stay confirmed
  // either way, so the human-meaningful fact is which clients were held back.
  const recipientNames = Array.from(
    new Set(rows.map((r) => r.recipientContact?.name).filter((n): n is string => !!n)),
  );
  const joinAnd = (names: string[]) =>
    names.length <= 1
      ? names[0] ?? ""
      : names.length === 2
        ? `${names[0]} and ${names[1]}`
        : `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
  const who = joinAnd(recipientNames);
  await db.outboundMessage.create({
    data: {
      transactionId: tx.id,
      type: "internal_note",
      contactIds: [],
      content: `Client updates${who ? ` for ${who}` : ""} not sent. Milestones remain confirmed.`,
      createdById: actor.id,
    },
  });
  return rows.length;
}

export async function editDigest(db: Db, tx: { id: string }, actor: Caller, recipientContactId: string,
  subject: string, bodyText: string) {
  const rows = await db.outboundEmailQueue.findMany({
    where: {
      emailType: "MILESTONE_CONFIRMATION",
      ...waitingMail,
      recipientContactId,
      recipientContact: { propertyTransactionId: tx.id },
    },
    select: { id: true, payload: true, scheduledFor: true },
  });
  if (rows.length < 2) throw new QueueChanged();

  const now = new Date();
  const rowIds = rows.map(row => row.id).sort();
  // A wording edit cannot change delivery times or combine different schedules.
  if (!sameDigestWindow(rows)) throw new QueueChanged();
  for (const r of rows) {
    const p = (r.payload ?? {}) as Record<string, unknown>;
    const changed = await db.outboundEmailQueue.updateMany({
      where: { ...waitingMail, id: r.id },
      data: {
        payload: { ...p, digestOverride: { subject, text: bodyText, rowIds } },
        editedAt: now,
        editedById: actor.id,
      },
    });
    if (!changed.count) throw new QueueChanged();
  }
  return rows.length;
}

export async function recordSentUpdates(db: Db, tx: { id: string }, actor: Caller) {
  await db.outboundMessage.create({
    data: {
      transactionId: tx.id,
      type: "internal_note",
      contactIds: [],
      content: `Client update emails sent immediately, without the usual 5-minute delay.`,
      createdById: actor.id,
    },
  });
}
