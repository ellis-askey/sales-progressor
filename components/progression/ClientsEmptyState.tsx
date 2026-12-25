"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { useNotice } from "@/components/agent/first-look/shared";
import { ExamplePortfolio } from "@/components/progression/ExamplePortfolio";
import { ClientForm } from "./ClientForm";
import { ClientFirstLook } from "./ClientFirstLook";
import { SentRequestsList } from "./SentRequestsList";
import { NetworkRequestInbox } from "./NetworkRequestInbox";
import type {
  OutgoingConnectionRequest,
  IncomingNetworkRequest,
} from "@/lib/services/progression-clients";

// Decorative only (aria-hidden): fictional agencies with illustrative logos —
// a taste of the populated roster, never real data.
export { ROSTER } from "./ExamplePortfolio";

export function ClientsEmptyState({
  pendingRequests = [],
  incomingRequests = [],
}: {
  pendingRequests?: OutgoingConnectionRequest[];
  incomingRequests?: IncomingNetworkRequest[];
}) {
  const router = useRouter(),
    notify = useNotice();
  const [version, reset] = useState(0);
  return (
    <div className="cp-root" data-appearance="futureglass">
      {incomingRequests.length > 0 && (
        <NetworkRequestInbox requests={incomingRequests} />
      )}
      <ClientForm
        key={version}
        complete={(outcome) => {
          notify(
            outcome === "created"
              ? "Client added"
              : outcome === "partial"
                ? "Client added, invitation not sent"
                : "Request submitted",
          );
          reset((v) => v + 1);
          router.refresh();
        }}
        firstLayout={(controls, address) => (
          <ClientFirstLook
            controls={controls}
            preview={<ExamplePortfolio address={address} />}
          />
        )}
      />
      {pendingRequests.length > 0 && (
        <SentRequestsList requests={pendingRequests} />
      )}
    </div>
  );
}
