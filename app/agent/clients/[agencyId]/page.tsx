// app/agent/clients/[agencyId]/page.tsx
//
// A single client agency's workspace, for a progression-business OWNER. Flag-
// and owner-gated, and owner-scoped to this specific client (getClientAgencyDetail
// returns null unless a ProgressionBusinessClient link exists). The link grants
// NO access to the agency's other files — only files tagged to this business show.

import { Suspense } from "react";
import { getExperimentalAppearanceState } from "@/lib/agent/experimental-appearance";
import { ExperimentalAppearanceSwitch } from "@/components/agent/ExperimentalAppearanceSwitch";
import { FloatingDock } from "@/components/agent/FloatingDock";
import { listClientInvoices } from "@/lib/progression/client-invoice-list";
import { FutureAgency, AgencyLoading, AgencyUnavailable } from "@/components/progression/FutureAgency";
import { notFound } from "next/navigation";
import { requireSession } from "@/lib/session";
import { emailStudioEnabled } from "@/lib/email/studio-flag";
import { prisma } from "@/lib/prisma";
import { progressionBusinessesEnabled } from "@/lib/progression/flags";
import { resolveBusinessOwner, getClientAgencyDetail } from "@/lib/services/progression-clients";
import { getBusinessFirstChargePreview } from "@/lib/progression/business-stripe";
import { resolveBusinessSaleGate } from "@/lib/progression/business-sale-gate";
import { getMigrationWindow } from "@/lib/progression/business-migration";
import { AgencyWorkspace } from "@/components/progression/AgencyWorkspace";
import type { MilestoneDefinitionLite } from "@/components/milestones/ReconcileMilestonePicker";
import { renderClientSignoff } from "@/lib/email/client-signoff";
import { getSignatureImageUrl } from "@/lib/supabase-storage";
import { detectSignatureSource } from "@/lib/email/signature-source";
import type { SignatureInitial } from "@/components/account/v2/EmailSignatureCard";

export default async function ClientAgencyPage({ params,searchParams }: { searchParams:Promise<{tab?:string}>; params: Promise<{ agencyId: string }> }) {
  if (!progressionBusinessesEnabled()) notFound();

  const { agencyId } = await params;
  const session = await requireSession();
  const owner = await resolveBusinessOwner(session);
  if (!owner) notFound();

  const appearance = await getExperimentalAppearanceState(session);
  const sales=appearance.enabled&&String((await searchParams).tab).toLowerCase()==="sales";
  const workspace = <Workspace agencyId={agencyId} owner={owner} future={appearance.enabled} email={session.user.email}/>;
  return <>
    {appearance.authorized && <FloatingDock storageKey="agencyDevCtl.pos.v1" title="Dev" label="Agency developer controls">
      <div className="fdock-row"><span className="fdock-l">Appearance</span><ExperimentalAppearanceSwitch enabled={appearance.enabled}/></div>
    </FloatingDock>}
    {appearance.enabled ? <Suspense key={agencyId} fallback={<AgencyLoading tab={sales?"Sales":"Overview"}/>}>{workspace}</Suspense> : workspace}
  </>;
}

async function Workspace({agencyId,owner,future,email}:{agencyId:string;owner:NonNullable<Awaited<ReturnType<typeof resolveBusinessOwner>>>;future:boolean;email:Parameters<typeof emailStudioEnabled>[0]}) {
  const detail = await getClientAgencyDetail(owner.businessId, agencyId).catch(error=>{
    if (!future) throw error;
    return undefined;
  });
  if (detail === undefined) return <AgencyUnavailable/>;
  if (!detail) notFound();

  // Data for the gate, the "bring in a sale" drawer, and the 48h window. This page
  // is owner-only, so the gate is resolved with isOwner=true.
  const [saleGate, migrationWindow, milestoneDefs, historyRows] = await Promise.all([
    resolveBusinessSaleGate(owner.businessId, true),
    getMigrationWindow(owner.businessId),
    prisma.milestoneDefinition.findMany({
      select: { id: true, code: true, name: true, side: true, orderIndex: true, blocksExchange: true },
    }),
    future ? listClientInvoices(owner.businessId,new Date(),agencyId).then(({invoices})=>invoices.map(({id,number,totalPence,periodLabel})=>({id,number,totalPence,periodLabel}))).catch(()=>null) : null,
  ]);
  // Pro-rata preview for the add-a-card modal — only when a card is actually needed.
  const cardGatePreview = saleGate.needsCard ? await getBusinessFirstChargePreview(owner.businessId) : null;

  // The per-client sign-off (Branding tab). Previewed server-side against the
  // owner's own name/phone signing on this agency's behalf, so what the owner
  // sees matches the live chase send. BASIC = the standard auto block.
  const [sigLink, ownerUser] = await Promise.all([
    prisma.progressionBusinessClient.findUnique({
      where: { progressionBusinessId_agencyId: { progressionBusinessId: owner.businessId, agencyId } },
      select: { signatureMode: true, signatureImagePath: true, signatureHtml: true, signOff: true },
    }),
    prisma.user.findUnique({ where: { id: owner.userId }, select: { name: true, phone: true, directMobile: true } }),
  ]);
  const sigImageUrl = getSignatureImageUrl(sigLink?.signatureImagePath);
  const sigRendered = renderClientSignoff({
    mode: sigLink?.signatureMode ?? "BASIC",
    imageUrl: sigImageUrl,
    customHtml: sigLink?.signatureHtml ?? null,
    identity: {
      name: ownerUser?.name ?? "",
      company: detail.name,
      phone: ownerUser?.directMobile ?? ownerUser?.phone ?? null,
    },
  });
  const signature: SignatureInitial = {
    mode: sigLink?.signatureMode ?? "BASIC",
    imageUrl: sigImageUrl,
    customHtml: sigLink?.signatureHtml ?? null,
    previewHtml: sigRendered.html,
    missing: [],
    source: detectSignatureSource(sigLink?.signatureHtml ?? ""),
    signOff: sigLink?.signOff ?? "Kind regards,",
  };

  const props = { detail, signature, emailStudio: emailStudioEnabled(email), salesActions: {
          needsCard: saleGate.needsCard,
          salesNotice: saleGate.salesNotice,
          publishableKey: process.env.STRIPE_PUBLISHABLE_KEY ?? "",
          milestoneDefinitions: milestoneDefs as MilestoneDefinitionLite[],
          migrationWindow: {
            open: migrationWindow.open,
            hoursLeft: migrationWindow.hoursLeft,
            everStarted: migrationWindow.everStarted,
          },
          cardGatePreview,
  }};
  return (
    <div className={future ? "fa-page" : "px-5 md:px-10 pt-6 md:pt-10 pb-12"} style={{ width: "100%" }}>
      {future ? <FutureAgency {...props} historyRows={historyRows}/> : <AgencyWorkspace {...props}/>}
    </div>
  );
}
