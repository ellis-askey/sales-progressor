import "server-only";
import type { Session } from "next-auth";
import { prisma } from "@/lib/prisma";
import { isOutlookConfigured } from "@/lib/integrations/outlook/config";
import { canUseAgentMailbox } from "@/lib/integrations/mailbox-access";
import type { FilingControl } from "./operation";

export type FilingConnection = {
  id: string; email: string; userId: string; agencyId: string | null; updatedAt: Date; provider: "imap" | "outlook";
};

// Take credentials straight from TSP into the same provider sync as Check now.
// Do not send account identifiers, folder lists, addresses, messages, files,
// results for individual sales or error strings back to the caller.
export async function runCheckedSync(connection: FilingConnection, session: Session, control: FilingControl) {
  const { provider, ...where } = connection;
  if (!canUseAgentMailbox(session.user) || session.user.id !== where.userId ||
      (where.agencyId && session.user.agencyId !== where.agencyId)) throw new Error();
  const sync = async () => {
    if (provider === "outlook") {
      if (!isOutlookConfigured()) throw new Error();
      const { syncOutlookMailbox } = await import("@/lib/integrations/outlook/sync");
      const row = await prisma.outlookConnection.findFirstOrThrow({
        where: { ...where, purpose: "filing", needsReconnect: false },
        select: { id:true, email:true, agencyId:true, accessToken:true, refreshToken:true,
          tokenExpiresAt:true, scope:true, lastSentSyncAt:true },
      });
      await control.authorize([]);
      return syncOutlookMailbox(row,session,control);
    }
    const { syncImapMailbox } = await import("@/lib/integrations/imap/sync");
    const row = await prisma.imapConnection.findFirstOrThrow({
      where, select: { id:true, email:true, agencyId:true, provider:true, host:true, port:true, secure:true,
        encryptedPassword:true, lastSentSyncAt:true },
    });
    await control.authorize([]);
    return syncImapMailbox(row,session,control);
  };
  const summary = await sync();
  await control.authorize([]);
  return { checked: summary.checked, filed: summary.logged.length, alreadyFiled: summary.alreadyLogged.length,
    unmatched: summary.unmatched.length };
}
