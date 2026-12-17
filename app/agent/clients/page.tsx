// app/agent/clients/page.tsx
//
// Progression-business "Clients" surface. A business OWNER manages the estate
// agents they progress sales for. Flag- and owner-gated. The client relationship
// grants NO access to that agency's transactions (see
// lib/services/progression-clients + lib/security/access-scope).

import { prisma } from "@/lib/prisma";
import { resolveBusinessSaleGate } from "@/lib/progression/business-sale-gate";
import { Suspense } from "react";
import { getExperimentalAppearanceState } from "@/lib/agent/experimental-appearance";
import { ExperimentalAppearanceSwitch } from "@/components/agent/ExperimentalAppearanceSwitch";
import { FloatingDock } from "@/components/agent/FloatingDock";
import { FutureClients, ClientLoading, ClientsUnavailable } from "@/components/progression/FutureClients";
import { notFound } from "next/navigation";
import { requireSession } from "@/lib/session";
import { progressionBusinessesEnabled } from "@/lib/progression/flags";
import { resolveBusinessOwner, getClientsOverview, listOutgoingConnectionRequests, listIncomingNetworkRequests } from "@/lib/services/progression-clients";
import { ClientsEmptyState } from "@/components/progression/ClientsEmptyState";
import { ClientsWorkspace } from "@/components/progression/ClientsWorkspace";
import { PageHeader } from "@/components/layout/PageHeader";

export default async function AgentClientsPage() {
  if (!progressionBusinessesEnabled()) notFound();

  const session = await requireSession();
  const owner = await resolveBusinessOwner(session);
  if (!owner) notFound();

  const appearance = await getExperimentalAppearanceState(session);
  const first=appearance.enabled && !(await prisma.progressionBusinessClient.findFirst({where:{progressionBusinessId:owner.businessId},select:{id:true}}).catch(()=>true));
  return <>
    {appearance.authorized && <FloatingDock storageKey="clientsDevCtl.pos.v1" title="Dev" label="Clients developer controls">
      <div className="fdock-row"><span className="fdock-l">Appearance</span><ExperimentalAppearanceSwitch enabled={appearance.enabled}/></div>
    </FloatingDock>}
    {appearance.enabled
      ? <Suspense fallback={<ClientLoading first={first}/>}><Portfolio id={owner.businessId}/></Suspense>
      : <Current id={owner.businessId}/>}
  </>;
}

function load(id: string, enhanced = false) {
  return Promise.all([
    getClientsOverview(id, enhanced),
    listOutgoingConnectionRequests(id,enhanced),
    listIncomingNetworkRequests(id,enhanced),
  ]);
}

async function Portfolio({ id }: { id: string }) {
  const result = await Promise.all([
    getClientsOverview(id,true),
    Promise.all([listOutgoingConnectionRequests(id,true),listIncomingNetworkRequests(id,true)]).catch(error=>{
      console.error("Could not load connection requests",error);
      return null;
    }),
    resolveBusinessSaleGate(id,true)
  ]).catch(error => {
    console.error("Could not load client portfolio", error);
    return null;
  });
  if (!result) return <ClientsUnavailable/>;
  const [data,requests,gate] = result;
  const [pending,incoming]=requests??[[],[]];
  return <FutureClients requestsUnavailable={!requests} gate={gate} data={data} pending={pending} incoming={incoming}/>;
}

async function Current({ id }: { id: string }) {
  const [data, pendingRequests, incomingRequests] = await load(id);
  return (
    <>
      <PageHeader title="Clients" />
      <div className="px-4 md:px-8 pb-12" style={{ width: "100%" }}>
        {data.clients.length === 0
          ? <ClientsEmptyState pendingRequests={pendingRequests} incomingRequests={incomingRequests} />
          : <ClientsWorkspace data={data} pendingRequests={pendingRequests} incomingRequests={incomingRequests} />}
      </div>
    </>
  );
}
