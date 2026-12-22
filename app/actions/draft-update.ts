"use server";

// "Draft for everyone" send/save actions. The AI endpoint only returns drafts;
// these commit the two the progressor chose to act on:
//   - the internal note → internal-only record on the file
//   - the client update → posted to the client's portal (+ email if toggled)
// Nothing here is reachable without the progressor clicking Send.

import { requireSession } from "@/lib/session";
import { revalidatePath } from "next/cache";
import { getAccessScope, canReadTransaction } from "@/lib/security/access-scope";
import { prisma } from "@/lib/prisma";
import { isActiveRoundContact } from "@/lib/contacts/round-scope";
import { sendProgressorPortalReply } from "@/lib/services/portal-messages";
import { logCommAction } from "@/app/actions/comms";

export async function saveDraftNoteAction(input: {
  transactionId: string;
  content: string;
}): Promise<{ ok: true } | { ok: false; error: string }> {
  const text = input.content.trim();
  if (!text) return { ok: false, error: "Empty note." };
  // logCommAction does its own session + scope check and revalidation.
  await logCommAction({
    transactionId: input.transactionId,
    type: "internal_note",
    method: null,
    contactIds: [],
    content: text,
    visibleToClient: false,
  });
  return { ok: true };
}

export async function sendDraftClientUpdateAction(input: {
  transactionId: string;
  contactIds: string[];
  content: string;
  // The AI draft this update started as, so edits feed the update voice profile.
  // Omit when the content wasn't AI-generated.
  generatedText?: string;
}): Promise<{ ok: true; count: number } | { ok: false; error: string }> {
  const session = await requireSession();
  const scope = getAccessScope(session);
  const text = input.content.trim();
  if (!text) return { ok: false, error: "Empty message." };
  if (input.contactIds.length === 0) return { ok: false, error: "Pick at least one client to send to." };

  const tx = await prisma.propertyTransaction.findUnique({
    where: { id: input.transactionId },
    select: { id: true, agencyId: true, assignedUserId: true, agentUserId: true, progressionBusinessId: true, activeBuyerRoundId: true, isDemo: true, progressionBusiness: { select: { isTsp: true } }, },
  });
  if (!tx) return { ok: false, error: "File not found." };
  if (!canReadTransaction(scope, tx)) return { ok: false, error: "Forbidden" };

  const me = await prisma.user.findUnique({ where: { id: session.user.id }, select: { name: true } });
  const progressorName = me?.name ?? "Your progressor";

  // Only real client contacts on this file (guard against tampered ids), AND only
  // the active buyer round — a relisted file keeps the superseded (fallen-through)
  // buyer as a purchaser contact, and they must never receive a client update about
  // the new buyer's sale. sendProgressorPortalReply enforces the same rule as a
  // server-side backstop; filtering here keeps the returned `count` honest.
  const contacts = (await prisma.contact.findMany({
    where: { id: { in: input.contactIds }, propertyTransactionId: input.transactionId, roleType: { in: ["purchaser", "vendor"] } },
    select: { id: true, roleType: true, buyerRoundId: true },
  })).filter((c) => isActiveRoundContact(c, tx.activeBuyerRoundId));

  let count = 0;
  for (const c of contacts) {
    try {
      await sendProgressorPortalReply(input.transactionId, c.id, text, session.user.id, progressorName, input.generatedText ?? null);
      count++;
    } catch {
      // Skip a single failed recipient; the rest still go.
    }
  }
  revalidatePath(`/agent/transactions/${input.transactionId}`);
  return { ok: true, count };
}
