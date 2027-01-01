import "server-only";
import { z } from "zod";
import { agencyUserHasSelfManagedFiles } from "@/lib/agent/self-managed-nav";
import { canSeeChains } from "@/lib/chain/chains-access";
import { agencySideKey } from "@/lib/chain/intel";
import { canViewChain } from "@/lib/chain/permissions";
import { htmlToText } from "@/lib/chase/rich-text";
import { message } from "@/lib/mcp/actions/chain-agent-mail";
import { hashPayload } from "@/lib/mcp/actions/persistence";
import { FileRefusal } from "@/lib/mcp/actions/reviewed-file";
import { sessionForIdentity } from "@/lib/mcp/oauth/identity";
import { chainEmailDraftFor } from "./chain-email-draft";
import { currentSale, type SaleClient, type SaleDb } from "./mcp-reviewed-sale";
import { checkSelection } from "./professional-selection";

export const chainComposer = z.object({ shareLatest: z.boolean().describe("Include the current sale’s progress only if explicitly requested.") }).strict();
export const chainSelection = chainComposer.extend({ version: z.string().min(1).max(160) }).strict();
const refused = () => new FileRefusal("Check access to the chain, its contacts and progress. Prepare this chain email again.");
const label = (s: string) => message.safeParse(s).success && !/[\r\n@<>]/.test(s);
const key = (s: string) => s.trim().toLowerCase();

export async function chainRecipients(db: SaleDb, ctx: SaleClient, saleRef: string, shareLatest: boolean) {
  const { sale, who } = await currentSale(db, ctx, saleRef);
  if (!["active","on_hold"].includes(sale.status) || (sale.activeBuyerRoundId && sale.activeBuyerRound?.transactionId !== saleRef) ||
      !canSeeChains(who.role, who.email, await agencyUserHasSelfManagedFiles(who.role, who.id, who.agencyId)) ||
      (ctx.scope.kind !== "agency" && sale.serviceType !== "outsourced")) throw refused();
  const own = await db.propertyTransaction.findUnique({ where: { id: saleRef },
    select: { chainLink: { select: { id: true, chainId: true, transactionId: true } } } });
  if (!own?.chainLink || own.chainLink.transactionId !== saleRef) throw refused();
  const { chainId } = own.chainLink;
  const links = await db.chainLink.findMany({ where: { chainId }, orderBy: [{ position:"asc" },{ id:"asc" }],
    select: { id:true, position:true, branchKey:true, createdByUserId:true, claimedByUserId:true,
      stubPropertyAddress:true, inviteStatus:true, stubSearchStatus:true, stubSearchBrief:true, withdrawalStatus:true,
      transactionId:true, transaction:{ select:{ agencyId:true, status:true, chainLinkId:true, isDemo:true,
        vendorSolicitorFirmId:true, vendorSolicitorContactId:true, purchaserSolicitorFirmId:true, purchaserSolicitorContactId:true } } },
  });
  if (!canViewChain(links.map(l=>({...l,txAgencyId:l.transaction?.agencyId})),who.id,who.role,who.agencyId) ||
      links.some(l=>l.transaction && (l.transaction.isDemo || l.transaction.chainLinkId!==l.id || l.transaction.status==="draft"))) throw refused();

  const byId = new Map(links.map(l=>[l.id,l]));
  const users = await db.user.findMany({ where: {
    id: { in: [...links.map(l=>l.claimedByUserId),sale.agentUserId].filter((u):u is string=>!!u) },
    deactivatedAt:null, isDemo:false, emailUnsubscribedAt:null }, select:{ id:true, email:true, agencyId:true } });
  const saved = await db.chainNodeSolicitor.findMany({ where:{ chainLinkId:{ in:[...byId.keys()] }, sideKey:agencySideKey(sale.agencyId) },
    select:{ chainLinkId:true, firmId:true, contactId:true, handlerEmail:true, handlerName:true, firmName:true } });
  const checked = new Set([saleRef]);
  const result = await chainEmailDraftFor(sessionForIdentity(who),saleRef,false,{
    db, activeBuyerRoundId:sale.activeBuyerRoundId,
    async includeSolicitor(linkId,note) {
      const link=byId.get(linkId);
      // Prefills duplicate a real file's handler. Resolve only the actual file
      // after checking that file's permissions, or a matching own-side note.
      if (!link || note.prefilled || !note.email || link.withdrawalStatus==="WITHDRAWN") return false;
      const tx=link.transaction;
      if (tx && !["active","on_hold"].includes(tx.status)) return false;
      const privateNote=saved.some(s=>s.chainLinkId===linkId && s.handlerEmail===note.email && s.firmName===note.firm &&
        s.handlerName===note.handler && s.firmId===note.firmId && s.contactId===note.contactId);
      try {
        if (!privateNote) {
          if (!link.transactionId || !tx || !note.firmId || !note.contactId ||
              !(tx.vendorSolicitorFirmId===note.firmId && tx.vendorSolicitorContactId===note.contactId ||
                tx.purchaserSolicitorFirmId===note.firmId && tx.purchaserSolicitorContactId===note.contactId)) return false;
          if (!checked.has(link.transactionId)) {
            await currentSale(db,ctx,link.transactionId);
            checked.add(link.transactionId);
          }
        }
        await checkSelection(db,"solicitor",note.firmId,note.contactId);
        return true;
      } catch { return false; }
    },
  });
  if (!result.ok || result.draft.chainId!==chainId || !label(result.draft.subject)) throw refused();
  const { subject, agents, solicitors, shareSummaryHtml } = result.draft;
  const progress = shareLatest && shareSummaryHtml ? htmlToText(shareSummaryHtml).trim() : null;
  if (shareLatest && (!progress || !message.safeParse(progress).success || progress.includes("@"))) throw refused();

  // A client, including a previous buyer or someone still looking, must never
  // reappear as an agent or solicitor when the same address is saved twice.
  const clients=await db.contact.findMany({where:{propertyTransactionId:saleRef,OR:[
    {roleType:{in:["vendor","purchaser"]}},{unsubscribedAt:{not:null}},{emailBouncedAt:{not:null}},
  ]},
    select:{email:true}});
  const exclude=new Set(clients.map(c=>key(c.email??"")));
  for (const p of agents) {
    const l=byId.get(p.linkId);
    if (l && !l.transactionId && !l.stubPropertyAddress?.trim() && p.email) exclude.add(key(p.email));
  }
  const choices: { ref:string; role:string; name:string; email:string; contactId:null }[]=[];
  const missing:{nodeRef:string; property:string}[]=[];
  for (const [role, list] of [["Chain agent",agents],["Chain solicitor",solicitors]] as const) {
    for (const person of list) {
      const link=byId.get(person.linkId);
      const anchor=person.linkId==="anchor-"+saleRef;
      if ((!anchor && !link) || link?.withdrawalStatus==="WITHDRAWN" ||
        (link?.transaction && !["active","on_hold"].includes(link.transaction.status))) continue;
      if (!label(person.name)) continue;
      if (role==="Chain agent") {
        if (anchor || link?.claimedByUserId) {
          const userId=anchor?sale.agentUserId:link?.claimedByUserId;
          if ((!anchor && !link?.transaction) || !users.some(u=>u.id===userId && u.email===person.email &&
            (!anchor || u.agencyId===sale.agencyId))) continue;
        } else {
          if (!person.editing || !link?.stubPropertyAddress?.trim() || link.transactionId ||
              link.stubSearchBrief || link.stubSearchStatus || ["DECLINED","BOUNCED"].includes(link.inviteStatus)) continue;
          if (!person.email && label(person.address)) missing.push({nodeRef:link.id,property:person.address});
        }
      }
      const email=person.email?.trim();
      if (!email || !z.string().max(254).email().safeParse(email).success || exclude.has(key(email))) continue;
      const ref=hashPayload([saleRef,chainId,role,person.linkId,person.name,key(email)]);
      const property=role==="Chain agent" && label(person.address) ? " · "+person.address : "";
      choices.push({ref,name:person.name,role:role+property,email,contactId:null});
    }
  }
  const version=hashPayload({sale, user:who.id, chainId, subject, choices, shareLatest, progress,
    positions:links.map(l=>[l.id,l.position,l.branchKey,l.transactionId,l.claimedByUserId,l.withdrawalStatus])});
  return { subject, choices, missing, version, progress, summary:shareLatest?shareSummaryHtml:null };
}
