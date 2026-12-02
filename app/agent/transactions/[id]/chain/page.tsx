// File-detail — Chain tab (route segment). Renders only when this tab is open.
//
// Two columns, mirroring the Activity tab's own split (it does not use the shared
// Sale-health sidebar either — FileTabsChrome suppresses it here): the chain on
// the left, and on the right the Steps rail (ChainStepsRail) with an
// Activity / Vendor / Purchaser switch. The rail renders the real MilestonePanel,
// so steps behave identically to the Activity tab.
import { Suspense } from "react";
import { loadFilePageContext } from "@/lib/services/file-page-context";
import { ChainTabLoader } from "@/components/transaction/ChainTabLoader";
import { ChainStepsRail } from "@/components/chain/ChainStepsRail";
import { TabEnter } from "@/components/transaction/TabEnter";
import { getChainTabPayload } from "@/lib/services/chains";
import { getAccessScope } from "@/lib/security/access-scope";
import { buildPartyNameContext } from "@/lib/milestones/step-name";

export const unstable_dynamicStaleTime = 300;

// The Chain tab renders neighbour files' steps, so an exchange/completion can be
// confirmed here too. That confirm runs a heavy DB transaction budgeted up to
// ~40s; the Vercel default (~15s) killed it mid-write and read as a freeze.
// Match the budget — see app/agent/transactions/[id]/milestones/page.tsx.
export const maxDuration = 60;

export default async function ChainTabPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { session, transaction } = await loadFilePageContext(id);
  // Render the chain SERVER-side so it arrives with the tab — no client fetch +
  // second skeleton (ij13f6). ChainView reconciles + polls live via refreshKey.
  const initialChainData = await getChainTabPayload(transaction.id, {
    userId: session.user.id,
    role: session.user.role,
    agencyId: session.user.agencyId ?? null,
    canViewAllFiles: session.user.canViewAllFiles,
    scope: getAccessScope(session),
  });

  // Real party names for the Steps-rail labels (firm + seller/buyer names, titles
  // stripped, active buyer round only). Mirrors the Activity tab exactly.
  const partyNames = buildPartyNameContext(
    transaction.contacts,
    transaction.vendorSolicitorFirm?.name ?? null,
    transaction.purchaserSolicitorFirm?.name ?? null,
    transaction.activeBuyerRound?.id ?? null,
  );
  const buyerNames = transaction.contacts.filter((c) => c.roleType === "purchaser").map((c) => c.name);

  return (
    <TabEnter>
      <div className="flex flex-col lg:flex-row gap-4 lg:gap-5 lg:items-start">
        <div className="min-w-0 flex-1">
          <ChainTabLoader
            transactionId={transaction.id}
            currentUserId={session.user.id}
            currentUserRole={session.user.role}
            initialChainData={initialChainData}
          />
        </div>
        {/* Steps rail — same placement the shared sidebar had (sticky, 480px at
            xl), stacking under the chain below lg. */}
        <div className="w-full lg:w-96 xl:w-[480px] flex-shrink-0 lg:sticky lg:top-[53px]">
          <Suspense fallback={null}>
            <ChainStepsRail
              transactionId={transaction.id}
              agencyId={session.user.agencyId}
              userId={session.user.id}
              purchaseType={transaction.purchaseType ?? null}
              buyerNames={buyerNames}
              partyNames={partyNames}
            />
          </Suspense>
        </div>
      </div>
    </TabEnter>
  );
}
