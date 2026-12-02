// Async server component for the Steps tab on the file detail page.
// Fetches the milestone view + chase metadata and renders the existing
// MilestonePanel. Mounted under <Suspense> so the rest of the page
// paints first.

import type { PurchaseType } from "@prisma/client";
import { loadStepsPanelData } from "@/lib/services/steps-panel-data";
import { MilestonePanel } from "@/components/milestones/MilestonePanel";
import { StepsEmailHint } from "@/components/transaction/StepsEmailHint";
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

export async function StepsPanel({ transactionId, agencyId, userId, purchaseType, buyerNames, partyNames }: Props) {
  const data = await loadStepsPanelData(transactionId, agencyId, userId);

  if (!data) {
    return <p className="text-sm text-slate-900/40 text-center py-12">No milestone data available</p>;
  }

  return (
    <>
      {/* Confirm-time cue: agents should know confirming a step emails the
          client, and where to control it. Dismissible per user, once. */}
      <StepsEmailHint userId={userId} />
      <MilestonePanel
        transactionId={transactionId}
        vendor={data.milestoneData.vendor}
        purchaser={data.milestoneData.purchaser}
        exchangeReady={data.milestoneData.exchangeReady}
        vendorGateReady={data.milestoneData.vendorGateReady}
        purchaserGateReady={data.milestoneData.purchaserGateReady}
        completionDate={data.milestoneData.completionDate}
        graceDaysByCode={data.graceDaysByCode}
        clientChaseByCode={data.clientChaseByCode}
        purchaseType={purchaseType}
        buyerNames={buyerNames}
        partyNames={partyNames}
        activeRoundStartedAt={data.activeRoundStartedAt}
        vendorPeople={data.vendorPeople}
        purchaserPeople={data.purchaserPeople}
        currentUserImage={data.currentUserImage}
      />
    </>
  );
}
