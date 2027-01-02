import { readerSource } from "@/lib/help/reader-source";
import { settingsAccess, settingsEnabled } from "@/lib/services/appointments/settings";
import { contactCalls } from "@/lib/services/appointments/direct";
import { connectedFlow } from "@/lib/services/appointments/test-boundary";
import "server-only";
import { prisma } from "@/lib/prisma";
import { isMcpEnabledForUser } from "@/lib/services/mcp-controls";
import { requireSession } from "@/lib/session";
import { getAccessScope, scopeTransactionWhere } from "@/lib/security/access-scope";
import { resolveBusinessMember, businessHasClients } from "@/lib/services/progression-clients";
import { progressionBusinessesEnabled } from "@/lib/progression/flags";
import { canMigrateSale } from "@/lib/agency-features/migrate-sale";
import { canUseMessages, fileInMessagesPilot } from "@/lib/agency-features/messages";
import { agencyUserHasSelfManagedFiles } from "@/lib/agent/self-managed-nav";
import { getWhatsNewNavState } from "@/lib/platform-updates/feed";
import { getExperimentalAppearanceState } from "@/lib/agent/experimental-appearance";
import { evidence } from "@/lib/command/help/evidence";
import { forReader, type Released } from "./filter";
import type { Person } from "@/lib/command/help/registry";

export async function readLibrary(path:string){
  const session=await requireSession();
  return readLibraryForSession(path, session);
}

// A connector supplies its already verified scope. Only the signed-in TSP
// preview may display staging review drafts.
export async function readLibraryForSession(path: string, session: Awaited<ReturnType<typeof requireSession>>,
  connectorScope?: ReturnType<typeof getAccessScope>) {
  const u=session.user,scope=connectorScope ?? getAccessScope(session);
  if(scope.kind==="demo")return null;
  const business=u.role==="sales_progressor"&&progressionBusinessesEnabled()?await resolveBusinessMember(session):null;
  const person:Person|null=business?(business.isOwner?"owner":"member"):
    (u.role==="director"||u.role==="negotiator")&&u.agencyId?u.role:null;
  if(!person)return null;
  const rows=await prisma.$queryRaw<Released[]>`SELECT * FROM (${readerSource(!connectorScope)}) r ORDER BY r.guide`;
  if(!rows.length)return [];
  const id=path.match(/^\/agent\/transactions\/([a-zA-Z0-9_-]{1,100})(?:\/|$)/)?.[1];
  const [proof,queue,news,client,appearance,clients,file,mailbox,mcp]=await Promise.all([
    evidence(),agencyUserHasSelfManagedFiles(u.role,u.id,u.agencyId??null),
    getWhatsNewNavState({isBusinessMember:!!business,isInternalStaff:!!business},null),
    business?.isOwner?prisma.progressionBusinessClient.findFirst({where:{progressionBusinessId:business.businessId},select:{id:true}}):null,
    business?.isOwner?getExperimentalAppearanceState(session):null,
    business?businessHasClients(business.businessId):false,
    id?prisma.propertyTransaction.findFirst({where:{AND:[scopeTransactionWhere(scope),{id}]},select:{id:true}}):null,
    prisma.pendingInboundEmail.findFirst({where:{userId:u.id,status:"open"},select:{id:true}}),
    rows.some(r=>r.guide==="help.w114") && scope.kind!=="all" && scope.kind!=="platform" ? isMcpEnabledForUser(u.id) : false,
  ]);
  const calls=file && rows.some(r=>r.guide==="appointments.direct"||r.guide==="appointments.invitations")?
    await contactCalls(prisma,session,file.id).catch(()=>[]):[];
  return forReader(rows,proof.fingerprints,{person,queue,mcp,news:news.visible,first:!!appearance?.enabled&&!client,
    appointmentSettings:settingsEnabled() && !!settingsAccess(session),
    directBooking:calls.length>0,appointmentConnections:connectedFlow()&&!!settingsAccess(session)?.personal,
    invitations:connectedFlow()&&calls.some(c=>!c.call.manualLink),
    hasClients:clients,mailbox:!!mailbox,migration:canMigrateSale(session),
    messages:!!file&&canUseMessages(session)&&fileInMessagesPilot(file.id),file:file?.id,path});
}
