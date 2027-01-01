import "server-only";
import type { Prisma } from "@prisma/client";
import { z } from "zod";
import { isOutlookConfigured } from "@/lib/integrations/outlook/config";
import type { Membership } from "@/lib/mcp/oauth/permissions";
import { safeActivityInput } from "@/lib/mcp/secure-copy";
import { progressionBusinessesEnabled } from "@/lib/progression/flags";

type Db = Prisma.TransactionClient;
const address = z.string().email();

// readAccount has checked both the business and personal opt-ins. A client
// relationship grants no access to anyone else's mailbox, including a
// co-owner's. Never select provider secrets or connection ids. Never return stored errors.
export async function clientInbox(db: Db, me: Membership & { id: string }, clientRef: string) {
  const progressionBusinessId = me.progressionBusinessId;
  if (!progressionBusinessesEnabled() || !progressionBusinessId || me.role !== "sales_progressor" ||
      me.agencyId || me.progressionBusinessRole !== "owner" || !/^[a-zA-Z0-9_-]{1,128}$/.test(clientRef)) throw new Error();
  const link = await db.progressionBusinessClient.findFirstOrThrow({
    where: { progressionBusinessId, agencyId: clientRef, removedAt: null,
      progressionBusiness: { isTsp: false, mcpEnabled: true } },
    select: { senderEmail: true, agency: { select: { name: true } } },
  });
  if (!safeActivityInput(link.agency.name) || (link.senderEmail && (!address.safeParse(link.senderEmail).success || !safeActivityInput(link.senderEmail)))) throw new Error();
  const where = { userId: me.id, agencyId: clientRef };
  const select = { email: true, lastSyncedAt: true, updatedAt: true, lastError: true } as const;
  const [outlook, imap] = await Promise.all([
    db.outlookConnection.findMany({where:{...where,purpose:"filing"}, select:{...select,needsReconnect:true}, take:2}),
    db.imapConnection.findMany({where,select,take:2}),
  ]);
  const common = { client: link.agency.name, intendedAddress: link.senderEmail, outlookConfigured: isOutlookConfigured(),
    manageInTsp: "/agent/clients/" + clientRef + "?tab=branding&brand=replies" };
  if (outlook.length > 1 || imap.length > 1)
    return { clientInbox: { ...common, state: "review_in_tsp" } };
  // Same newest-provider rule and Outlook tie break as the client page.
  const o = outlook[0], i = imap[0];
  const useOutlook = o && (!i || o.updatedAt >= i.updatedAt);
  const item = useOutlook ? o : i;
  if (!item) return { clientInbox: { ...common, state: "not_connected" } };
  if (!address.safeParse(item.email).success || !safeActivityInput(item.email))
    return { clientInbox: { ...common, state: "review_in_tsp" } };
  return { clientInbox: { ...common, state: "connected", provider: useOutlook ? "outlook" : "imap",
    address: item.email, lastSync: item.lastSyncedAt?.toISOString() ?? null, syncProblem: !!item.lastError,
    needsReconnect: useOutlook ? o.needsReconnect : false,
    matchesSender: link.senderEmail ? item.email.toLowerCase() === link.senderEmail.toLowerCase() : null,
    note: "A saved connection does not establish successful filing or sender verification. Connect or repair this mailbox in TSP." } };
}
