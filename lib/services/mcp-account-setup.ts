import "server-only";
import { prisma } from "@/lib/prisma";
import { syncReference, disconnectReference } from "./mcp-mailbox-sync";
import type { Prisma } from "@prisma/client";
import { scopeFromIdentity, type McpIdentityRow } from "@/lib/mcp/oauth/identity";
import { canUseAgentMailbox } from "@/lib/integrations/mailbox-access";
import { progressionBusinessesEnabled } from "@/lib/progression/flags";
import type { AccountPlan } from "@/lib/mcp/actions/account-requests";
import { hashPayload } from "@/lib/mcp/actions/persistence";
import { onboardingProgress } from "./onboarding-progress";

type Db = Prisma.TransactionClient;

export async function ownSetup(db: Db, me: McpIdentityRow) {
  if (!me.agencyId || !["director","negotiator"].includes(me.role)) throw new Error();
  const scope = scopeFromIdentity(me);
  if (scope.kind !== "agency" || (me.role === "negotiator" && me.fileOwners === undefined)) throw new Error();
  scope.mcpFile = { id: me.id, owners: me.role === "negotiator" ? me.fileOwners ?? null : null };
  const {progress:p, firstTxId, gracePassed, verifiedAddress} = await onboardingProgress(me.id, me.agencyId, scope, db);
  return { setup: {
    hasSale: p.hasSale, firstSaleRef: firstTxId, hasContactDetails: p.hasContactDetails,
    hasContactEmail: p.hasContactEmail, hasPhone: p.hasPhone, hasOutlookConnection: p.hasInboundConnected,
    hasVerifiedAddress: verifiedAddress, ...(me.role === "director" ? {agencyDomainVerified: p.hasVerifiedSender} : {}),
    emailStepSatisfied: p.hasVerifiedEmail, themeStepSatisfied: p.hasThemeSet, gracePassed,
    note: "Based on non-draft sales you work on. A contact email is not proof of portal sharing. After 14 days the theme and address steps can show as complete without a choice or verification. Browser dismissals are local. Check sendingAddresses for the actual address."
  } };
}

// Only the current person's filing inboxes. Do not populate the team roster,
// return server errors or expose provider credentials.
export async function ownConnections(me: McpIdentityRow) {
  if (!canUseAgentMailbox(me) || (me.progressionBusinessId && !progressionBusinessesEnabled())) throw new Error();
  const { getMyImapStatus } = await import("@/lib/integrations/imap/connections");
  const { isOutlookConfigured } = await import("@/lib/integrations/outlook/config");
  // Regular connections have no client pin. Include older links explicitly
  // pinned to the person's own agency, never another agency or business client.
  const ownMailbox = { userId: me.id, OR: [{agencyId:null}, {agencyId:me.agencyId}] };
  const [outlook, imap] = await Promise.all([
    prisma.outlookConnection.findMany({where:{...ownMailbox, purpose:"filing"},
      select:{id:true,agencyId:true,updatedAt:true,email:true, lastSyncedAt:true, needsReconnect:true, lastError:true}, orderBy:{createdAt:"asc"}}),
    getMyImapStatus(me.id),
  ]);
  const inboxes = await prisma.imapConnection.findMany({where:ownMailbox, select:{id:true,agencyId:true,email:true,updatedAt:true}});
  const own = new Map(inboxes.map(item=>[item.id,item]));
  return { mailboxStatus: {
    outlookConfigured: isOutlookConfigured(),
    outlook: outlook.map(c => ({address:c.email, disconnectRef:disconnectReference(me.id,"outlook",c), syncRef:syncReference(me.id,"outlook",c), lastSync:c.lastSyncedAt?.toISOString() ?? null,
      needsReconnect:c.needsReconnect, syncProblem:!!c.lastError})),
    imap: imap.connections.filter(c=>own.get(c.id)?.email===c.email).map(c=>({address:c.email, disconnectRef:disconnectReference(me.id,"imap",own.get(c.id)!), syncRef:syncReference(me.id,"imap",own.get(c.id)!), provider:c.provider, lastSync:c.lastSyncedAt,
      syncProblem:!!c.lastError, sending:c.sendState, sendingProblem:!!c.smtpLastError})),
    manageInTsp: me.agencyId ? "/agent/account/connections" : "/agent/settings/connections",
    note: "Use TSP to connect or repair a mailbox. A saved connection is not proof of successful sync, delivery or sender identity. Original messages remain private."
  } };
}


const style = {chaseVoiceProfile:true, chaseVoiceProfileBuiltAt:true, chaseVoiceProfileSamples:true} as const;
export async function writingStatus(db:Db, userId:string) {
  const profile = await db.user.findFirstOrThrow({where:{id:userId, deactivatedAt:null},select:style});
  return {writingStyle:{learned:!!profile.chaseVoiceProfile, lastUpdated:profile.chaseVoiceProfileBuiltAt?.toISOString() ?? null}};
}

export async function resetStylePlan(db:Db, id:string, business:boolean): Promise<AccountPlan> {
  const old = await db.user.findFirstOrThrow({where:{id, deactivatedAt:null},select:style});
  if (!old.chaseVoiceProfile || (business && !progressionBusinessesEnabled())) throw new Error();
  return {
    heading: "Reset your chase writing style",
    rows: [{label:"Applies to", value:"Only your own future chase drafts"},
      {label:"Last update",value:old.chaseVoiceProfileBuiltAt?.toISOString() ?? "Date unavailable"},
      {label:"Effect", value:"Clear the learned style and sample count. New drafts use the standard wording until TSP learns from new edits. This cannot be undone."}],
    // Never copy a learned description into the assistant or approval.
    state: hashPayload([old.chaseVoiceProfile, old.chaseVoiceProfileBuiltAt?.toISOString() ?? null, old.chaseVoiceProfileSamples]),
    async apply() {
      const changed = await db.user.updateMany({where:{id,...old},
        data:{chaseVoiceProfile:null, chaseVoiceProfileBuiltAt:null, chaseVoiceProfileSamples:0}});
      if (changed.count !== 1) throw new Error();
      return {paths:[[business ? "/agent/settings/profile" : "/agent/account/profile"]]};
    },
  };
}
