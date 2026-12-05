"use client";

// Shared review-tray mount for the Completions page. Completing a file (from the
// "Completing today" card, the grouped list, or the founder detail panel) queues
// the client completion emails on the same 5-minute review window as a step
// confirm — so this surfaces the SAME ConfirmReviewTray pill + byte-for-byte
// review modal there, scoped to the file just completed (critique #239).
//
// One provider wraps the whole page body and owns a single `reviewTxId`, so
// whichever entry point completes a file, there is exactly one tray — never a
// stack of per-component trays. The completion components signal the tx via the
// `useCompletionsReviewTray()` setter; its default is a no-op so the components
// stay safe if ever rendered outside this provider.

import { createContext, useContext, useState, type ReactNode } from "react";
import { ConfirmReviewTray } from "@/components/confirm-review/ConfirmReviewTray";

const ReviewTrayContext = createContext<(transactionId: string) => void>(() => {});

export function useCompletionsReviewTray(): (transactionId: string) => void {
  return useContext(ReviewTrayContext);
}

export function CompletionsReviewTrayProvider({ children }: { children: ReactNode }) {
  const [reviewTxId, setReviewTxId] = useState<string | null>(null);
  return (
    <ReviewTrayContext.Provider value={setReviewTxId}>
      {children}
      {reviewTxId && <ConfirmReviewTray transactionId={reviewTxId} />}
    </ReviewTrayContext.Provider>
  );
}
