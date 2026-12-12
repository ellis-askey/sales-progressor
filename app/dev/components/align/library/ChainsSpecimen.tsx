"use client";

import { ChainsWorkspace } from "@/components/chain/ChainsWorkspace";
import { useState } from "react";
import { ChainPortfolioCard, ChainPortfolioSummary, ChainSetupRow, ChainStructure } from "@/components/chain/FutureGlassChains";
import { CheckInsList } from "@/components/chain/CheckInsList";
import { ExchangePushList } from "@/components/chain/ExchangePushList";
import type { ChainsWorkspaceChain, CheckInRow, NoChainSale } from "@/lib/services/chains";
import type { ExchangePushSummary } from "@/lib/services/exchange-push";

const address = "12 Cedar Close, Exampleton, EX1 1AA";
const viewer = { currentUserId: "chains-specimen", showAgency: true, specimen: true };
const chain: ChainsWorkspaceChain = {
  chainId: "specimen-chain", openTransactionId: "specimen-file", length: 5, ourPosition: 2,
  linksAbove: 3, linksBelow: 1, agentsConnected: 2, needsInviteCount: 1, bouncedCount: 0,
  declinedCount: 0, ourFileCount: 2, complete: false,
  ourAddress: address, ourPhotoUrl: null, ourAgencyName: "Cedar Estates",
  saleAgreedAt: "2026-11-12T12:00:00Z", chainName: null, search: "",
  spine: [
    { level: 1, statusKind: "unclaimed_unsent", isOurs: false },
    { level: 2, statusKind: "your_transaction", isOurs: true },
    { level: 3, statusKind: "claimed_other", isOurs: false },
    { level: 4, statusKind: "unclaimed_no_email", isOurs: false },
  ],
  branches: [{ forkLevel: 2, nodes: [{ level: 3, statusKind: "invited", isOurs: false }] }],
};
const sale: NoChainSale = {
  transactionId: "specimen-setup", address, status: "on_hold", createdAt: "2026-11-12T12:00:00Z",
  photoUrl: null, agencyName: "Cedar Estates", buyerPosition: "First-time buyer", noChainRequired: false,
  noChainConfirmedAt: null, resurfaced: false, awaitingClientOnward: true, chainSetupPending: false, search: "",
};
const checkIn: CheckInRow = {
  linkId: "specimen-check-in", transactionId: null, ourTransactionId: null,
  address: "8 Ash Grove, Exampleton, EX1 2AB", agentName: "Sam Morgan", firmName: "Ash Property",
  agentEmail: null, agentPhone: null, claimed: false, progressPercent: null, photoUrl: null,
  lastUpdateAt: null, lastUpdateBody: null, lastUpdateAuthorName: null, lastUpdateAuthorImage: null,
  lastUpdateAuthorRole: null, history: [], steps: [], chainId: chain.chainId, chainName: null, ourAddresses: [address],
};
const push: ExchangePushSummary = {
  transactionId: "specimen-exchange", address, readyCount: 1, total: 2, allReady: false,
  push: {
    transactionId: "specimen-exchange", address, readyCount: 1, total: 2, allReady: false, viewerName: null, viewerImage: null,
    rows: [
      { linkId: "specimen-own", isUs: true, ours: true, address, agentName: null, firmName: null, kind: "us",
        ready: true, source: "their_file", lastChasedAt: null, chaseable: false, photoUrl: null, confirmedByName: null, confirmedByImage: null },
      { linkId: "specimen-neighbour", isUs: false, ours: false, address: checkIn.address, agentName: checkIn.agentName,
        firmName: checkIn.firmName, kind: "stub", ready: false, source: "not_yet", lastChasedAt: null, chaseable: false,
        photoUrl: null, confirmedByName: null, confirmedByImage: null },
    ],
  },
};

export function ChainsSpecimen({ kind }: { kind: "summary" | "structure" | "card" | "setup" | "free" | "check-in" | "exchange" }) {
  const [invitationFilter, selectInvitations] = useState(false);
  const [confirmed, setConfirmed] = useState(kind === "free");
  if (kind === "summary") return <ChainPortfolioSummary active={12} linked={6} needs={4} invitations={2}
    invitationFilter={invitationFilter} onLinked={() => selectInvitations(false)} onNeeds={() => selectInvitations(false)}
    onInvitations={() => selectInvitations(!invitationFilter)} />;
  if (kind === "structure") return <ChainStructure chain={chain} />;
  if (kind === "card") return <ChainPortfolioCard chain={chain} {...viewer} />;
  if (kind === "check-in") return <CheckInsList rows={[checkIn]} currentUserId={viewer.currentUserId} futureGlass specimen />;
  if (kind === "exchange") return <ExchangePushList files={[push]} futureGlass specimen />;
  return <ChainSetupRow {...viewer} sale={{ ...sale, noChainConfirmedAt: confirmed ? "2026-11-25T12:00:00Z" : null }}
    onConfirm={() => setConfirmed(true)} onUndo={() => setConfirmed(false)} />;
}

export function ChainsWorkspaceSpecimen({ empty }: { empty: boolean }) {
  const longChain: ChainsWorkspaceChain = {
    ...chain,
    chainId: "specimen-long-chain", openTransactionId: "specimen-long-file",
    ourAddress: "28 Willow Road, Exampleton, EX1 3AB", ourAgencyName: "Willow Property",
    length: 13, ourPosition: 7, linksBelow: 6, linksAbove: 6, agentsConnected: 13,
    ourFileCount: 1, needsInviteCount: 0, complete: true, branches: [], search: "28 willow road",
    spine: Array.from({ length: 13 }, (_, index) => ({
      level: index + 1, statusKind: index === 6 ? "your_transaction" : "claimed_other", isOurs: index === 6,
    })),
  };
  return <ChainsWorkspace futureGlass specimen currentUserId={viewer.currentUserId} currentUserRole="admin"
    chains={empty ? [] : [{ ...chain, search: "12 cedar close cedar estates" }, longChain]}
    noChain={empty ? [] : [sale, { ...sale, address: "4 Yew Lane, Exampleton, EX1 4AA",
      transactionId: "specimen-chain-free", noChainConfirmedAt: "2026-11-25T12:00:00Z", status: "active" }]}
    checkIns={empty ? [] : [checkIn]} exchangePush={empty ? [] : [push]} />;
}

export { chain as chainFixture, sale as chainSaleFixture, checkIn as chainCheckInFixture, push as chainPushFixture };
