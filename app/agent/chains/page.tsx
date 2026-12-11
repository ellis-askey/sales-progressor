import { getExperimentalAppearanceState } from "@/lib/agent/experimental-appearance";
import { FloatingDock } from "@/components/agent/FloatingDock";
import { ExperimentalAppearanceSwitch } from "@/components/agent/ExperimentalAppearanceSwitch";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { getAvatarPublicUrl } from "@/lib/supabase-storage";
import { requireSession } from "@/lib/session";
import { getAccessScope } from "@/lib/security/access-scope";
import { listChainsForScope, listNoChainSalesForScope, listCheckInsForScope } from "@/lib/services/chains";
import { listExchangePushForScope } from "@/lib/services/exchange-push";
import { resolveAgentVisibility } from "@/lib/services/agent";
import { canSeeChains } from "@/lib/chain/chains-access";
import { agencyUserHasSelfManagedFiles } from "@/lib/agent/self-managed-nav";
import { isExternalProgressorViewer, isBusinessOwnerViewer, businessHasClients } from "@/lib/services/progression-clients";
import { PageHeader } from "@/components/layout/PageHeader";
import { ChainsWorkspace } from "@/components/chain/ChainsWorkspace";
import { ChainsEmptyState } from "@/components/agent/ChainsEmptyState";

export const dynamic = "force-dynamic";

// Chains workspace — the chains our sales sit in, and the live sales not yet in
// one. Scoped via getAccessScope so agency staff see their agency, a
// sales_progressor sees assigned files, and admin/superadmin see everything
// (in-house and outsourced alike). All editing happens in the ChainDrawer,
// opened per row.
export default async function AgentChainsPage() {
  const session = await requireSession();
  const appearance = await getExperimentalAppearanceState(session);

  // Internal staff + self-managing agencies (+ named allowlist) may see the
  // chains workspace. Server guard mirrors the nav gate (both use canSeeChains)
  // so the route can't be reached by URL either.
  const hasSelfManagedFiles = await agencyUserHasSelfManagedFiles(
    session.user.role,
    session.user.id,
    session.user.agencyId,
  );
  // Critique #298: an agency user who can't yet see real chains (no self-managed
  // files — they outsource, or are brand new) gets the onboarding empty state
  // rather than a redirect. It flips to the real workspace once they have an
  // in-house file. Non-agency roles that fail the check (shouldn't happen) still
  // bounce to the hub.
  const isAgencyUser = session.user.role === "director" || session.user.role === "negotiator";
  if (!canSeeChains(session.user.role, session.user.email, hasSelfManagedFiles)) {
    if (!isAgencyUser) redirect("/agent/hub");
    return (
      <>
        <PageHeader title="Chains" subtitle="See your chain position at a glance and spot what needs your attention." />
        <div className="px-4 md:px-8 pb-4">
          <ChainsEmptyState />
        </div>
      </>
    );
  }

  const scope = getAccessScope(session);
  const isProgressor = session.user.role === "sales_progressor";
  const isAllScope = scope.kind === "all";

  // Agency negotiators without see-all should only see chains for their OWN files,
  // matching the per-member "Own files / All files" narrowing the All Files + Hub
  // lists apply via resolveAgentVisibility. Directors (and see-all negotiators) get
  // undefined (no narrowing); internal staff / external progressors are governed by
  // their scope kind and keep undefined here.
  const ownerUserId = scope.kind === "agency"
    ? ((await resolveAgentVisibility(session.user.id, session.user.agencyId)).seeAll ? undefined : session.user.id)
    : undefined;

  const [chains, noChain, checkIns, exchangePush] = await Promise.all([
    listChainsForScope(scope, ownerUserId),
    listNoChainSalesForScope(scope, ownerUserId),
    listCheckInsForScope(scope, ownerUserId),
    listExchangePushForScope(scope, { id: session.user.id, name: session.user.name ?? null }, ownerUserId),
  ]);

  // Current user's avatar for optimistic check-in rows — so a just-logged update
  // shows their photo immediately (with the avatar's shimmer) rather than the
  // fallback until refresh. Chain check-ins aren't superadmin-masked, so the
  // real photo is used for every role (matches the server's resolved image).
  const meImage = await prisma.user
    .findUnique({ where: { id: session.user.id }, select: { image: true } })
    .catch(() => null);
  const currentUserImage = getAvatarPublicUrl(meImage?.image);

  const subtitle = isAllScope
    ? "Chain positions across the platform, and what needs attention."
    : isProgressor
      ? "Chain position at a glance for your sales, and what needs your attention."
      : "See your chain position at a glance and spot what needs your attention.";

  // CTA on the empty chains state, for an EXTERNAL progression business only (agents
  // / TSP keep the unchanged empty state). Owner with no clients -> add a client;
  // otherwise (owner/member whose business has clients) -> add a sale; a team member
  // whose business has no clients can do neither, so no CTA.
  let emptyCta: { label: string; href: string } | null = null;
  if (await isExternalProgressorViewer(session)) {
    const hasClients = session.user.progressionBusinessId
      ? await businessHasClients(session.user.progressionBusinessId)
      : false;
    if (hasClients) {
      emptyCta = { label: "Add a new sale", href: "/agent/transactions/new" };
    } else if (await isBusinessOwnerViewer(session)) {
      emptyCta = { label: "Add a client", href: "/agent/clients" };
    }
  }

  return (
    <>
      {appearance.authorized && <FloatingDock storageKey="chainsDevCtl.pos.v1" title="Dev" label="Chains developer controls">
        <div className="fdock-row"><span className="fdock-l">Appearance</span><ExperimentalAppearanceSwitch enabled={appearance.enabled} /></div>
      </FloatingDock>}
      {appearance.enabled ? <h1 className="sr-only">Chains</h1> : <PageHeader title="Chains" subtitle={subtitle} />}
      <div className={appearance.enabled ? "pb-4" : "px-4 md:px-8 pb-4"}>
        <ChainsWorkspace
          futureGlass={appearance.enabled}
          chains={chains}
          noChain={noChain}
          checkIns={checkIns}
          exchangePush={exchangePush}
          currentUserId={session.user.id}
          currentUserRole={session.user.role}
          currentUserImage={currentUserImage}
          emptyCta={emptyCta}
        />
      </div>
    </>
  );
}

// Perceived-performance (2026-09-18): let the client router reuse this
// page for 5 minutes after a visit — moving around a working burst never
// re-renders a page you just saw. Per-page opt-in rather than a global
// staleTimes so buyer/seller portal navigation keeps its default
// always-fresh behaviour. Every mutation still purges this via its
// revalidatePath calls, and the "As of" button force-refreshes.
export const unstable_dynamicStaleTime = 300;
