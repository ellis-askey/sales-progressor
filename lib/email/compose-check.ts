import "server-only";
import type { Session } from "next-auth";
import { prisma } from "@/lib/prisma";
import { getComposeContext } from "@/lib/services/compose-recipients";
import { clientMailPaused } from "./client-mail-paused";
import { hashPayload } from "@/lib/mcp/actions/approval";
import type { ComposeQueuePayload } from "./compose-queue";

// Scheduled TSP compositions store the sender, not a client, in recipientUserId.
// Bind all three address lists, including free-typed addresses and attachments,
// to the file and the people behind those addresses at the time of scheduling.
export async function composeCheck(payload: ComposeQueuePayload) {
  const { recipientCheck: _previous, ...mail } = payload;
  const sender = await prisma.user.findUnique({
    where: { id: mail.createdById },
    select: { id: true, name: true, email: true, role: true, deactivatedAt: true, agencyId: true,
      progressionBusinessId: true, progressionBusinessRole: true, canViewAllFiles: true },
  });
  if (!sender || sender.deactivatedAt || sender.role !== mail.createdByRole) return null;
  const context = await getComposeContext(mail.transactionId, { user: sender } as unknown as Session);
  if (!context || context.fromEmail !== mail.from) return null;
  const file = await prisma.propertyTransaction.findUnique({
    where: { id: mail.transactionId },
    select: { activeBuyerRoundId: true, status: true, isDemo: true,
      clientEmailsPaused: true, vendorEmailsPaused: true, purchaserEmailsPaused: true,
      contacts: { select: { id: true, email: true, roleType: true, buyerRoundId: true, emailsPausedAt: true,
        unsubscribedAt: true, emailBouncedAt: true } } },
  });
  if (!file || file.isDemo || !mail.to.length) return null;
  const normalize = (s?: string | null) => s?.trim().toLowerCase();
  const recipients = [];
  for (const value of [...mail.to, ...mail.cc, ...mail.bcc]) {
    const email = normalize(value);
    if (!email) return null;
    const matching = file.contacts.filter(c => normalize(c.email) === email);
    const current = matching.filter(c => c.roleType !== "purchaser" || c.buyerRoundId === file.activeBuyerRoundId);
    if ((matching.length && !current.length) || current.some(c => c.unsubscribedAt || c.emailBouncedAt ||
      c.emailsPausedAt || clientMailPaused(file, c.roleType))) return null;
    recipients.push(current.map(c => c.id).sort(), context.recipients
      .filter(c => normalize(c.email) === email || normalize(c.secondaryEmail) === email)
      .map(c => c.kind + ":" + c.id).sort());
  }
  // PostgreSQL JSONB may reorder keys. Use a deterministic representation.
  const stable = JSON.stringify(mail, (_key, value) => value && typeof value === "object" && !Array.isArray(value)
    ? Object.fromEntries(Object.keys(value).sort().map(k => [k, value[k]])) : value);
  return hashPayload([stable, sender.agencyId, sender.progressionBusinessId, file.status, file.activeBuyerRoundId, recipients]);
}
