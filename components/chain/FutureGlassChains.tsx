"use client";

import { CaretRight, Check } from "@phosphor-icons/react";
import { AnimatedNumber } from "@/components/ui/AnimatedNumber";
import { PropertyAddress } from "@/components/ui/PropertyAddress";
import { PropertyThumb } from "@/components/ui/PropertyThumb";
import { Button } from "@/components/arc/button/button";
import type { ChainMiniNode, ChainsWorkspaceChain, NoChainSale } from "@/lib/services/chains";
import { ViewChainButton } from "./ViewChainButton";
import "@/app/dev/futureglass/futureglass.css";
import "@/app/dev/components/align/hub/hub.css";
import "./future-glass-chains.css";

type Viewer = { currentUserId: string; currentUserRole?: string | null; showAgency?: boolean; specimen?: boolean; onSpecimenOpen?: () => void };

export function ChainPortfolioSummary({ active, linked, needs, invitations, invitationFilter, currentCollection, onLinked, onNeeds, onInvitations }: {
  active: number; linked: number; needs: number; invitations: number; invitationFilter: boolean; currentCollection?: "chains" | "needs";
  onLinked: () => void; onNeeds: () => void; onInvitations: () => void;
}) {
  const stats = [
    { label: "Active sales", value: active },
    { label: "Files in chains", value: linked, action: onLinked, selected: currentCollection === "chains" && !invitationFilter },
    { label: "Need chain setup", value: needs, action: onNeeds, selected: currentCollection === "needs" },
    { label: "Agents to invite", value: invitations, action: onInvitations, selected: invitationFilter },
  ];
  return <section className="fg-surface fg-chain-summary" aria-label="Chain portfolio">
    {stats.map(({ label, value, action, selected }) => {
      const content = <><strong><AnimatedNumber value={value} /></strong><span className="fg-chain-summary-label">{label}{action && (selected ? <Check size={14} weight="bold" aria-hidden /> : <CaretRight size={14} aria-hidden />)}</span></>;
      return action ? <button key={label} type="button" onClick={action} aria-pressed={selected}>{content}</button> : <div key={label}>{content}</div>;
    })}
  </section>;
}

const status: Record<ChainMiniNode["statusKind"], string> = {
  claimed_own: "Connected",
  claimed_other: "Connected",
  your_transaction: "Connected",
  unclaimed_no_email: "Agent details missing",
  unclaimed_unsent: "Ready to invite",
  invited: "Invitation pending",
  bounced: "Invitation bounced",
  declined: "Invitation declined",
};

function ChainLinks({ nodes }: { nodes: ChainMiniNode[] }) {
  return <ol className="fg-chain-links">
    {[...nodes].sort((a, b) => b.level - a.level).map((node) =>
      <li key={node.level} data-kind={node.statusKind} data-own={node.isOurs || undefined}>
        <span className="fg-chain-node">{node.level}</span>
        <span>{node.isOurs ? <strong>Your representative sale</strong> : status[node.statusKind]}</span>
      </li>)}
  </ol>;
}

export function ChainStructure({ chain }: { chain: ChainsWorkspaceChain }) {
  return <details className="fg-chain-structure">
    <summary><span>Chain structure</span><span>{chain.complete ? "Boundary confirmed" : "Boundary unconfirmed"}</span></summary>
    <div className="fg-chain-structure-body">
      <p>Top to bottom. Connection status reflects agent participation.</p>
      {chain.spine.length ? <ChainLinks nodes={chain.spine} /> : <p>Link information is unavailable.</p>}
      {chain.branches.map((branch, index) => <section key={index} aria-label={`Onward branch above link ${branch.forkLevel}`}>
        <p>Onward branch above link {branch.forkLevel}</p>
        <ChainLinks nodes={branch.nodes} />
      </section>)}
    </div>
  </details>;
}

export function ChainPortfolioCard({ chain, currentUserId, currentUserRole, showAgency, specimen, onSpecimenOpen }: Viewer & { chain: ChainsWorkspaceChain }) {
  return <article className="fg-surface fg-chain-card">
    <header className="fg-chain-property">
      <PropertyThumb photoUrl={chain.ourPhotoUrl} />
      <div><PropertyAddress address={chain.ourAddress ?? "Property details unavailable"} sensitive />
        {showAgency && chain.ourAgencyName && <small>{chain.ourAgencyName}</small>}</div>
      {specimen ? <button className="hw-more" type="button" onClick={onSpecimenOpen}>Open chain</button> :
        <ViewChainButton transactionId={chain.openTransactionId} currentUserId={currentUserId} currentUserRole={currentUserRole} variant="quiet" />}
    </header>
    <dl className="fg-chain-metrics">
      <div><dt>Chain links</dt><dd>{chain.length}</dd></div>
      <div><dt>Connected links</dt><dd>{chain.agentsConnected}</dd></div>
      <div><dt>Your files</dt><dd>{chain.ourFileCount}</dd></div>
    </dl>
    <div className="fg-chain-context">
      {chain.ourPosition != null && <span>{chain.linksAbove} above and {chain.linksBelow} below your representative sale</span>}
      {chain.needsInviteCount > 0 && <strong>{chain.needsInviteCount} to invite</strong>}
      {chain.bouncedCount > 0 && <strong>{chain.bouncedCount} bounced</strong>}
      {chain.declinedCount > 0 && <strong>{chain.declinedCount} declined</strong>}
    </div>
    <ChainStructure chain={chain} />
  </article>;
}

const date = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "Europe/London" });

export function ChainSetupRow({ sale, currentUserId, currentUserRole, showAgency, specimen, onSpecimenOpen, pending, onConfirm, onUndo }: Viewer & {
  sale: NoChainSale; pending?: boolean; onConfirm: (id: string) => void; onUndo: (id: string) => void;
}) {
  const confirmedAt = sale.resurfaced ? null : sale.noChainConfirmedAt;
  const detail = sale.resurfaced ? "Chain position changed" : sale.chainSetupPending ? "Related sale awaiting confirmation"
    : sale.noChainRequired ? "Buyer is chain-free and seller has no onward purchase"
      : sale.awaitingClientOnward ? "Seller’s onward plans are unconfirmed" : null;
  return <article className="fg-surface fg-chain-card fg-chain-setup">
    <header className="fg-chain-property">
      <PropertyThumb photoUrl={sale.photoUrl} />
      <div><PropertyAddress address={sale.address} sensitive />
        {showAgency && sale.agencyName && <small>{sale.agencyName}</small>}</div>
      {sale.status === "on_hold" && <strong>On hold</strong>}
    </header>
    <div className="fg-chain-context">
      <span>{confirmedAt ? "Confirmed chain-free" : "Sale agreed"} {date.format(new Date(confirmedAt ?? sale.createdAt))}</span>
      {!confirmedAt && sale.buyerPosition && <span>{sale.buyerPosition}</span>}
      {!confirmedAt && detail && <strong>{detail}</strong>}
    </div>
    <div className="fg-chain-actions">
      {!confirmedAt && (specimen ? <Button variant="primary" size="sm" onClick={onSpecimenOpen}>Set up chain</Button> : <ViewChainButton transactionId={sale.transactionId}
        currentUserId={currentUserId} currentUserRole={currentUserRole} label="Set up chain" variant="futurePrimary" />)}
      {(confirmedAt || sale.canConfirmNoChain !== false) && <Button type="button" variant="secondary" size="sm" disabled={pending} onClick={() => (confirmedAt ? onUndo : onConfirm)(sale.transactionId)}>
        {confirmedAt ? "Reopen chain setup" : "Confirm no chain"}
      </Button>}
    </div>
  </article>;
}
