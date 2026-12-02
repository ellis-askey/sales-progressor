// Async server component for the Chain-tab right rail. Resolves the same Steps
// data bundle the Activity tab uses (loadStepsPanelData) plus the notes feed
// (getChainSidePanelData), then hands them to the client ChainRailTabs switch.
// Rendered only on the Chain tab (chain/page.tsx), so no other tab pays for it.

import type { PurchaseType } from "@prisma/client";
import { loadStepsPanelData } from "@/lib/services/steps-panel-data";
import { getChainSidePanelData } from "@/app/actions/chain-side-panel";
import { ChainRailTabs } from "@/components/chain/ChainRailTabs";
import type { PartyNameContext } from "@/lib/milestones/step-name";

type Props = {
  transactionId: string;
  agencyId: string;
  userId: string;
  purchaseType: PurchaseType | null;
  // Buyer name(s) for the "re-open mortgage steps" modal's subtitle.
  buyerNames?: string[];
  // Real party names for personalising the step labels (firm + seller/buyer).
  partyNames?: PartyNameContext;
};

export async function ChainStepsRail({ transactionId, agencyId, userId, purchaseType, buyerNames, partyNames }: Props) {
  const [steps, feed] = await Promise.all([
    loadStepsPanelData(transactionId, agencyId, userId),
    getChainSidePanelData(transactionId).catch(() => null),
  ]);

  if (!steps) {
    return <p className="text-sm text-slate-900/40 text-center py-12">No milestone data available</p>;
  }

  return (
    <ChainRailTabs
      transactionId={transactionId}
      vendor={steps.milestoneData.vendor}
      purchaser={steps.milestoneData.purchaser}
      exchangeReady={steps.milestoneData.exchangeReady}
      vendorGateReady={steps.milestoneData.vendorGateReady}
      purchaserGateReady={steps.milestoneData.purchaserGateReady}
      completionDate={steps.milestoneData.completionDate}
      graceDaysByCode={steps.graceDaysByCode}
      clientChaseByCode={steps.clientChaseByCode}
      purchaseType={purchaseType}
      buyerNames={buyerNames}
      partyNames={partyNames}
      activeRoundStartedAt={steps.activeRoundStartedAt}
      vendorPeople={steps.vendorPeople}
      purchaserPeople={steps.purchaserPeople}
      currentUserImage={steps.currentUserImage}
      feedEntries={feed?.entries ?? []}
      feedProps={feed?.feed ?? null}
    />
  );
}
