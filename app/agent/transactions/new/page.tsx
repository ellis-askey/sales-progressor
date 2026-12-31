import SaleEntry from "@/components/add-sale/SaleEntry";
import {saleSettings} from "@/lib/sale-intake/settings";
import { redirect } from "next/navigation";
import { requireSession } from "@/lib/session";
import { prisma } from "@/lib/prisma";
import { PageHeader } from "@/components/layout/PageHeader";
import { NewSaleFlow } from "@/components/transactions-v2/NewSaleFlow";
import { agencyOutsourcesToTsp } from "@/lib/agency/default-progressed-by";
import { listAssignableAgentsForAgency, listInHouseProgressors } from "@/lib/services/agency-team";
import { resolveBusinessOwner, resolveBusinessMember, getInvitingProgressor, getClientAgenciesForBusiness, getBusinessMembersForAssign } from "@/lib/services/progression-clients";
import { getProgressorsForAgency } from "@/lib/progression/inviting";
import { outsourcedIntakeEnabled } from "@/lib/progression/flags";
import { getBusinessFirstChargePreview } from "@/lib/progression/business-stripe";
import { resolveBusinessSaleGate } from "@/lib/progression/business-sale-gate";

// The "Add a demo" server action (posted to this route) builds a rich 3-file
// chain and takes ~10s, so give this route generous headroom over the default.
export const maxDuration = 60;

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const db = prisma as any;

export default async function AgentNewSaleV2Page({ searchParams }: { searchParams: Promise<{ clientAgencyId?: string }> }) {
  const session = await requireSession();

  // Progression-business create-for-client: ?clientAgencyId=X. Resolve the
  // client's name for the header, and only pass the id through when it's genuinely
  // one of the actor's clients (the action re-validates as the security boundary).
  const sp = await searchParams;
  const requestedClientAgencyId = typeof sp?.clientAgencyId === "string" ? sp.clientAgencyId : undefined;
  let clientAgencyId: string | undefined;
  let clientAgencyName: string | null = null;
  if (requestedClientAgencyId) {
    const owner = await resolveBusinessOwner(session);
    if (owner) {
      const link = await prisma.progressionBusinessClient.findUnique({
        where: { progressionBusinessId_agencyId: { progressionBusinessId: owner.businessId, agencyId: requestedClientAgencyId } },
        select: { removedAt: true, agency: { select: { name: true } } },
      });
      // Only pre-fill the client when it's a live (non-removed) client of theirs.
      if (link && !link.removedAt) {
        clientAgencyId = requestedClientAgencyId;
        clientAgencyName = link.agency.name;
      }
    }
  }

  // Progressor adding a sale (owner OR team member of an external business): they
  // pick which client agency the sale is for, and who to assign it to, inside the
  // flow. Load the business's client agencies + members. A team member who has no
  // client yet never reaches here (the New-sale entry is hidden until the owner
  // adds one); an owner with none is routed to add a client by the empty states.
  const businessMember = await resolveBusinessMember(session);
  const isProgressorCreate = !!businessMember;
  const [progressorClientAgencies, progressorMembers] = businessMember
    ? await Promise.all([
        getClientAgenciesForBusiness(businessMember.businessId),
        getBusinessMembersForAssign(businessMember.businessId),
      ])
    : [[], []];
  // A progressor can't add a sale with no client to attach it to. Send an owner to
  // add their first client; a team member (who can't add clients) back to the hub.
  if (isProgressorCreate && progressorClientAgencies.length === 0) {
    redirect(businessMember!.isOwner ? "/agent/clients" : "/agent/hub");
  }

  // Billing gate: resolve what blocks this member from adding a sale (card to add /
  // teammate ask-owner / paused), server-side where owner-vs-teammate is known.
  const saleGate = businessMember
    ? await resolveBusinessSaleGate(businessMember.businessId, businessMember.isOwner)
    : { needsCard: false, salesNotice: null };
  // Pro-rata preview only matters for the add-a-card form (owner, no card).
  const cardGatePreview =
    businessMember && saleGate.needsCard ? await getBusinessFirstChargePreview(businessMember.businessId) : null;

  // Pricing migration (2026-08): there is no trial gate any more. Self-progress
  // is free, so a self-progressing agency is never blocked from adding a sale.
  // A card is needed only for billable outsourcing (beyond the free first file),
  // and that is captured via the hub payment nudge, not by walling off this form.

  // Per-agency default for the "progressed by" toggle. The legacy
  // progressor-managed agencies (Meldone / Oplah / Akeman / Via) default
  // to "send to us"; everyone else defaults to "self-progress". The
  // toggle still works in both directions — only the starting state
  // flips for those agencies.
  const agencyRow = session.user.agencyId
    ? await prisma.agency.findUnique({
        where: { id: session.user.agencyId },
        select: { name: true, modeProfile: true, feeTier: true, legacyOutsourcedFeePence: true, inHouseProgressionEnabled: true, connectedToTsp: true },
      })
    : null;
  // Invited-agent routing: if this agency was set up by a progression business,
  // "Send to us" means "send to them" — resolve their name + per-client rate card
  // (for the earnings panel) and default the toggle to the progressor.
  const invitingProgressor = session.user.agencyId ? await getInvitingProgressor(session.user.agencyId) : null;
  // Multi-progressor: the full list of progression businesses this agency is a
  // client of. When 2+, the New Sale flow shows a per-sale "which progressor"
  // picker (invitingProgressor above stays the primary for the single case).
  const agencyProgressors = session.user.agencyId ? await getProgressorsForAgency(session.user.agencyId) : [];
  // Outsourced-sunset master switch. When TSP's own intake is gated off and this
  // agency has no external progressor route (invitingProgressor / agencyProgressors),
  // the "Send to us" option is hidden — so a "progressor" default would strand the
  // form on a hidden option. A progression-business create, or an agency with an
  // external progressor, is unaffected (that routing stays open). Flag ON (default)
  // leaves everything exactly as before.
  // TSP's own "Send to us" intake is now offered ONLY to the legacy progressor
  // agencies (Meldone / Oplah / Akeman / Via / Danny — the ones who pre-date
  // self-progress and have always used our team). Every OTHER agency either routes
  // to its own connected external progressor (invitingProgressor / agencyProgressors)
  // or runs the sale in-house (self_managed) — for them "Send to us" isn't shown at
  // all, so the form defaults to agent (in-house). (Critique #297.) Still respects
  // the outsourced-sunset master switch, so flipping it off closes TSP for the
  // legacy agencies too (the eventual full sunset).
  const isLegacyProgressorAgency = agencyOutsourcesToTsp({ connectedToTsp: agencyRow?.connectedToTsp });
  const outsourcingToTspAllowed = isLegacyProgressorAgency && outsourcedIntakeEnabled();
  const canOfferOutsourcing =
    isProgressorCreate || !!invitingProgressor || agencyProgressors.length > 0 || outsourcingToTspAllowed;
  // Only an agency the progressor PROVISIONED (created/invited it) defaults to
  // "send to them". An agency that pre-existed and connected itself
  // (provisionedByBusiness=false, e.g. Boardwalk / Knights) runs its own sales —
  // so it starts on self-progress (in-house). "Send to them" is still offered
  // (canOfferOutsourcing is unchanged); only the starting toggle flips. (Founder
  // request 2026-12-08.)
  const defaultProgressedBy = !canOfferOutsourcing
    ? "agent"
    : isProgressorCreate
    ? "progressor" // a progression business IS the progressor; no self-progress option
    : invitingProgressor
      ? (invitingProgressor.provisionedByBusiness ? "progressor" : "agent")
      : isLegacyProgressorAgency
        ? "progressor"
        : "agent";
  // Earnings-builder fee config. Under the 2026-08 model, sending a sale to us
  // is free when it would be the agency's FIRST outsourced file (D3) — i.e. no
  // prior outsourced sale has exchanged yet. (feeTier="free" comped agencies are
  // handled inside the earnings builder via feeTier.) The prop keeps the name
  // `withinTrial` for now; its meaning is now "your next outsourced sale is free".
  const feeTier = agencyRow?.feeTier ?? "standard";
  const legacyOutsourcedFeePence = agencyRow?.legacyOutsourcedFeePence ?? null;
  const priorExchangedOutsourced = session.user.agencyId
    ? await prisma.propertyTransaction.count({
        where: { agencyId: session.user.agencyId, serviceType: "outsourced", exchangedAt: { not: null }, isMigrated: false },
      })
    : 0;
  const withinTrial = priorExchangedOutsourced === 0;

  // Portal-invite prompt is a one-shot: only shown on the agent's very
  // first ADDED sale AND only until they've clicked "I won't be using the
  // portal". After either condition flips, the prompt is gone forever —
  // avoids the "click just to dismiss" annoyance once they're past the
  // first add. Claimed sales (via chain invite) don't count as "adding" —
  // the agent didn't originate them, so they haven't seen the prompt yet.
  const [agentAddedSaleCount, currentUserRow] = await Promise.all([
    prisma.propertyTransaction.count({
      where: {
        agentUserId: session.user.id,
        status: { not: "draft" as never },
        // Exclude sales the user got by claiming a chain link — those
        // arrived via the claim flow, not the new-sale form.
        NOT: { chainLink: { claimedByUserId: session.user.id } },
      },
    }),
    prisma.user.findUnique({
      where: { id: session.user.id },
      select: { portalInviteSkipCount: true },
    }),
  ]);
  const showPortalPrompt =
    agentAddedSaleCount === 0 && (currentUserRow?.portalInviteSkipCount ?? 0) === 0;

  // Demo hero: shown to an agency user while they have no genuine sales. The
  // "See how it works" CTA stands up the demo (or reopens the existing one, one
  // at a time), so it stays available even after the demo has been created —
  // it's their way back into it. See lib/services/demo-sale.ts and
  // components/transactions-v2/DemoHeroCard.tsx.
  // Drafts don't count as a real sale — the hero stays until they actually
  // submit one (drop a memo / fill in manually), matching where drafts appear.
  const showDemoHero = session.user.agencyId
    ? (await prisma.propertyTransaction.count({ where: { agencyId: session.user.agencyId, isDemo: false, status: { not: "draft" as never } } })) === 0
    : false;

  const isDirector = session.user.role === "director";
  const inHouseProgressionEnabled = !!agencyRow?.inHouseProgressionEnabled;
  // The owner picker needs the agent list for directors, and also for any agency
  // user at an in-house-progression agency (the "who agreed this?" picker).
  const assignableAgents = (isDirector || inHouseProgressionEnabled) && session.user.agencyId
    ? await listAssignableAgentsForAgency(session.user.agencyId).catch(() => [])
    : [];
  const inHouseProgressors = inHouseProgressionEnabled && session.user.agencyId
    ? await listInHouseProgressors(session.user.agencyId).catch(() => [])
    : [];

  const [recommendedFirms, preferredBrokerRow, drafts, allMilestoneDefinitions] = await Promise.all([
    Promise.resolve().then(() =>
      db.agencyRecommendedSolicitor?.findMany({ where: { agencyId: session.user.agencyId, solicitorFirm: { isDemo: false } }, select: { solicitorFirmId: true, defaultReferralFeePence: true } }) ?? Promise.resolve([])
    ).then((rows: { solicitorFirmId: string; defaultReferralFeePence: number | null }[]) =>
      rows.map((r) => ({ id: r.solicitorFirmId, defaultReferralFeePence: r.defaultReferralFeePence }))
    ).catch(() => []),
    Promise.resolve().then(() =>
      prisma.agencyPreferredBroker.findUnique({
        where: { agencyId: session.user.agencyId, brokerFirm: { isDemo: false } },
        select: {
          defaultReferralFeePence: true,
          brokerFirm: {
            select: {
              id: true,
              name: true,
              // First contact so the saved-broker card can show details once the
              // agent confirms a broker is involved.
              handlers: { where: { isDemo: false }, take: 1, select: { id: true, name: true, phone: true, email: true } },
            },
          },
        },
      })
    ).catch(() => null),
    prisma.propertyTransaction.findMany({
      where: { agencyId: session.user.agencyId, agentUserId: session.user.id, status: "draft" as never },
      select: {
        id: true, propertyAddress: true, tenure: true, purchaseType: true,
        purchasePrice: true, createdAt: true,
        notes: true,
        agentFeeAmount: true, agentFeePercent: true, agentFeeIsVatInclusive: true,
        vendorSolicitorFirmId: true, vendorSolicitorContactId: true,
        vendorSolicitorFirm: { select: { name: true } },
        vendorSolicitorContact: { select: { name: true, phone: true, email: true } },
        purchaserSolicitorFirmId: true, purchaserSolicitorContactId: true,
        purchaserSolicitorFirm: { select: { name: true } },
        purchaserSolicitorContact: { select: { name: true, phone: true, email: true } },
        referredFirmId: true, referralFee: true,
        brokerFirmId: true, brokerContactId: true, brokerReferralFee: true, purchaserBrokerReferral: true,
        brokerFirm: { select: { name: true } },
        brokerContact: { select: { name: true, phone: true, email: true } },
        onwardBrokerFirmId: true, onwardBrokerContactId: true, onwardBrokerReferralFee: true, onwardBrokerReferral: true,
        onwardBrokerFirm: { select: { name: true } },
        onwardBrokerContact: { select: { name: true, phone: true, email: true } },
        progressedBy: true,
        contacts: { select: { name: true, companyName: true, phone: true, email: true, roleType: true } },
        documents: { where: { source: "mos" }, select: { storagePath: true, fileSize: true, mimeType: true, filename: true }, take: 1 },
        chainLink: {
          select: {
            position: true,
            chain: {
              select: {
                links: {
                  orderBy: { position: "asc" },
                  select: { position: true, transactionId: true, stubPropertyAddress: true, stubAgencyName: true, stubAgentName: true, stubAgentEmail: true, stubAgentPhone: true, stubNotes: true },
                },
              },
            },
          },
        },
      },
      orderBy: { createdAt: "desc" },
      take: 10,
    }).then((rows) => rows.map((r) => {
      const originatorPos = r.chainLink?.position ?? -1;
      const chainStubs = r.chainLink?.chain?.links
        .filter((l: { transactionId: string | null }) => l.transactionId === null)
        .map((l: { position: number; stubPropertyAddress: string | null; stubAgencyName: string | null; stubAgentName: string | null; stubAgentEmail: string | null; stubAgentPhone: string | null; stubNotes: string | null }) => ({
          id: Math.random().toString(36).slice(2),
          direction: (l.position < originatorPos ? "above" : "below") as "above" | "below",
          stubPropertyAddress: l.stubPropertyAddress ?? "",
          stubAgencyName: l.stubAgencyName ?? "",
          stubAgentName: l.stubAgentName ?? "",
          stubAgentEmail: l.stubAgentEmail ?? "",
          stubAgentPhone: l.stubAgentPhone ?? "",
          stubNotes: l.stubNotes ?? "",
        })) ?? [];
      const mosDocs = r.documents ?? [];
      const mosDoc = mosDocs[0] ?? null;
      const vendorContacts = r.contacts.filter((c: { roleType: string }) => c.roleType === "vendor");
      const purchaserContacts = r.contacts.filter((c: { roleType: string }) => c.roleType === "purchaser");
      const vendorSol = r.vendorSolicitorFirmId && r.vendorSolicitorFirm
        ? { firmId: r.vendorSolicitorFirmId, firmName: r.vendorSolicitorFirm.name, contactId: r.vendorSolicitorContactId ?? null, contactName: r.vendorSolicitorContact?.name ?? null, phone: r.vendorSolicitorContact?.phone ?? null, email: r.vendorSolicitorContact?.email ?? null }
        : null;
      const purchaserSol = r.purchaserSolicitorFirmId && r.purchaserSolicitorFirm
        ? { firmId: r.purchaserSolicitorFirmId, firmName: r.purchaserSolicitorFirm.name, contactId: r.purchaserSolicitorContactId ?? null, contactName: r.purchaserSolicitorContact?.name ?? null, phone: r.purchaserSolicitorContact?.phone ?? null, email: r.purchaserSolicitorContact?.email ?? null }
        : null;
      const buyerBroker = r.brokerFirmId && r.brokerFirm
        ? { firmId: r.brokerFirmId, firmName: r.brokerFirm.name, contactId: r.brokerContactId ?? null, contactName: r.brokerContact?.name ?? null, phone: r.brokerContact?.phone ?? null, email: r.brokerContact?.email ?? null }
        : null;
      const onwardBrokerSel = r.onwardBrokerFirmId && r.onwardBrokerFirm
        ? { firmId: r.onwardBrokerFirmId, firmName: r.onwardBrokerFirm.name, contactId: r.onwardBrokerContactId ?? null, contactName: r.onwardBrokerContact?.name ?? null, phone: r.onwardBrokerContact?.phone ?? null, email: r.onwardBrokerContact?.email ?? null }
        : null;
      return {
        id: r.id,
        propertyAddress: r.propertyAddress,
        tenure: r.tenure as string | null,
        purchaseType: r.purchaseType as string | null,
        purchasePrice: r.purchasePrice ?? null,
        createdAt: r.createdAt.toISOString(),
        notes: r.notes ?? null,
        agentFeeAmount: r.agentFeeAmount ?? null,
        agentFeePercent: r.agentFeePercent != null ? Number(r.agentFeePercent) : null,
        agentFeeIsVatInclusive: r.agentFeeIsVatInclusive ?? null,
        vendors: vendorContacts.map((c: { name: string; companyName: string | null; phone: string | null; email: string | null }) => ({ name: c.name, companyName: c.companyName, phone: c.phone, email: c.email })),
        purchasers: purchaserContacts.map((c: { name: string; companyName: string | null; phone: string | null; email: string | null }) => ({ name: c.name, companyName: c.companyName, phone: c.phone, email: c.email })),
        vendorSolicitor: vendorSol,
        purchaserSolicitor: purchaserSol,
        referredFirmId: r.referredFirmId ?? null,
        referralFee: r.referralFee ?? null,
        broker: buyerBroker,
        brokerReferralFee: r.brokerReferralFee ?? null,
        purchaserBrokerReferral: r.purchaserBrokerReferral ?? false,
        onwardBroker: onwardBrokerSel,
        onwardBrokerReferralFee: r.onwardBrokerReferralFee ?? null,
        onwardBrokerReferral: r.onwardBrokerReferral ?? false,
        mosStoragePath: mosDoc?.storagePath ?? null,
        mosFileSize: mosDoc?.fileSize ?? null,
        mosMimeType: mosDoc?.mimeType ?? null,
        mosFilename: mosDoc?.filename ?? null,
        progressedBy: (r.progressedBy as string | null) ?? "agent",
        chainStubs,
      };
    })).catch(() => []),
    prisma.milestoneDefinition.findMany({
      select: { id: true, code: true, name: true, side: true, orderIndex: true },
      orderBy: { orderIndex: "asc" },
    }).catch(() => []),
  ]);

  if(session.user.role==="viewer")redirect("/agent/hub");
  const enabled=process.env.ADD_SALE_GLASS!=="false" && (process.env.VERCEL_ENV!=="production"||process.env.ADD_SALE_GLASS==="true");
  if(enabled && (isProgressorCreate || isDirector || session.user.role==="negotiator") && !session.user.demoSandboxTransactionIds?.length){
    const settings=await saleSettings(session.user.agencyId||null,businessMember,outsourcingToTspAllowed);
    const preferred=preferredBrokerRow?.brokerFirm;
    return <SaleEntry config={{
      ...settings, actor:session.user.name||"You", agencyId:isProgressorCreate?clientAgencyId:session.user.agencyId,
      entry:isProgressorCreate?"client":"new",profile:businessMember?(businessMember.isOwner?"owner":"member"):isDirector?"director":"negotiator",
      canDesign:businessMember?businessMember.isOwner:isDirector, isDirector, currentUserId:session.user.id,
      defaultProgressedBy, inHouseProgressionEnabled, agents:assignableAgents,
      team:businessMember?progressorMembers:inHouseProgressors,initialDrafts:businessMember?[]:drafts,
      override:{feeTier,legacyOutsourcedFeePence}, withinTrial,
      brokers:preferred?[{id:preferred.id,name:preferred.name,preferred:true,fee:preferredBrokerRow.defaultReferralFeePence==null?"":String(preferredBrokerRow.defaultReferralFeePence/100)}]:[],
      needsCard: saleGate.needsCard,salesNotice:saleGate.salesNotice,publishableKey:process.env.STRIPE_PUBLISHABLE_KEY??"",cardGatePreview
    }}/>
  }
  return (
    <>
      <PageHeader
        title={clientAgencyName ? `New sale for ${clientAgencyName}` : "New sale"}
        subtitle="Drop in your memo of sale to get started, or add the details manually."
      />

      <div className="px-4 md:px-8 pt-2 pb-8">
        <NewSaleFlow
          recommendedFirms={recommendedFirms}
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          preferredBroker={(preferredBrokerRow as any)?.brokerFirm ? { firmId: (preferredBrokerRow as any).brokerFirm.id, firmName: (preferredBrokerRow as any).brokerFirm.name, contactId: (preferredBrokerRow as any).brokerFirm.handlers?.[0]?.id ?? null, contactName: (preferredBrokerRow as any).brokerFirm.handlers?.[0]?.name ?? null, phone: (preferredBrokerRow as any).brokerFirm.handlers?.[0]?.phone ?? null, email: (preferredBrokerRow as any).brokerFirm.handlers?.[0]?.email ?? null } : null}
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          preferredBrokerDefaultFee={(preferredBrokerRow as any)?.defaultReferralFeePence ?? null}
          initialDrafts={drafts}
          allMilestoneDefinitions={allMilestoneDefinitions}
          showPortalPrompt={showPortalPrompt}
          defaultProgressedBy={defaultProgressedBy}
          isDirector={isDirector}
          currentUserId={session.user.id}
          assignableAgents={assignableAgents}
          inHouseProgressionEnabled={inHouseProgressionEnabled}
          inHouseProgressors={inHouseProgressors}
          showDemoHero={showDemoHero}
          feeTier={feeTier}
          legacyOutsourcedFeePence={legacyOutsourcedFeePence}
          withinTrial={withinTrial}
          clientAgencyId={clientAgencyId}
          progressorName={invitingProgressor?.name ?? null}
          progressorFeeModel={invitingProgressor?.feeModel ?? null}
          progressors={agencyProgressors}
          outsourcingToTspAllowed={outsourcingToTspAllowed}
          isProgressorCreate={isProgressorCreate}
          clientAgencies={progressorClientAgencies}
          businessMembers={progressorMembers}
          needsCard={saleGate.needsCard}
          salesNotice={saleGate.salesNotice}
          publishableKey={process.env.STRIPE_PUBLISHABLE_KEY ?? ""}
          cardGatePreview={cardGatePreview}
        />
      </div>
    </>
  );
}
