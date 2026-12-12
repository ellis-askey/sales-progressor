"use client";

import { useState, type ComponentProps, type ReactNode } from "react";
import { ChainCollectionTabs, ChainFilterPopover } from "@/components/chain/ChainsWorkspace";
import { ChainPortfolioCard, ChainPortfolioSummary, ChainSetupRow, ChainStructure } from "@/components/chain/FutureGlassChains";
import { CheckInProgress, CheckInProgressStyles, CheckInsList } from "@/components/chain/CheckInsList";
import { ExchangePushList } from "@/components/chain/ExchangePushList";
import { ExchangeChecklist } from "@/components/chain/ExchangeChecklist";
import { SearchField } from "@/components/ui/SearchField";
import { GlassDrawer } from "@/components/ui/GlassDrawer";
import { EmptyState } from "@/components/arc/empty-state/empty-state";
import { ErrorState, RowSkeleton } from "@/app/dev/components/align/hub/states";
import { CHECK_IN_STEPS } from "@/lib/chain/check-in-steps";
import { chainFixture, chainSaleFixture, chainCheckInFixture, chainPushFixture } from "@/app/dev/components/align/library/ChainsSpecimen";
import { StatePicker } from "./HubCardSpecimens";

const viewer = { currentUserId: "chains-specimen", showAgency: true, specimen: true };
const keys = CHECK_IN_STEPS.map(step => step.key);
const genericStates = ["Empty", "Loading", "Unavailable"] as const;

function States({ label, options, render }: {
  label: string; options: readonly string[]; render: (state: string, reset: () => void) => ReactNode;
}) {
  const [state, setState] = useState(options[0]);
  return <div className="space-y-3">
    <StatePicker label={label} options={options} value={state} onChange={setState} />
    <div className="fg-chains" key={state}>{render(state, () => setState(options[0]))}</div>
  </div>;
}

function collectionState(state: string, reset: () => void, empty: string, description: string) {
  if (state === "Empty") return <section className="fg-surface fg-chain-empty"><EmptyState title={empty} description={description} /></section>;
  if (state === "Unavailable") return <section className="fg-surface"><ErrorState onRetry={reset} /></section>;
  if (state === "Loading") return <section className="fg-surface" aria-busy="true"><RowSkeleton rows={3} /></section>;
  return null;
}

export function ChainsSearchExample() {
  const [query, setQuery] = useState("");
  return <SearchField futureGlass value={query} onChange={setQuery} ariaLabel="Search chain collections" placeholder="Search property or agent" />;
}

const tabs: ComponentProps<typeof ChainCollectionTabs>["tabs"] = [
  { key: "chains", label: "Chains", count: 15 }, { key: "checkins", label: "Check-ins", count: 23 },
  { key: "pushexchange", label: "Push to exchange", count: 2 }, { key: "needs", label: "Needs chain setup", count: 9 },
  { key: "nochain", label: "No chain", count: 12 },
];

export function ChainsTabsExample() {
  const [tab, onSelect] = useState<ComponentProps<typeof ChainCollectionTabs>["tab"]>("chains");
  return <div className="fg-chains fg-chain-toolbar"><ChainCollectionTabs tabs={tabs} tab={tab} onSelect={onSelect} /></div>;
}

export function ChainsFilterExample() {
  const [view, setView] = useState("Chains");
  const [chainSort, setChainSort] = useState<ComponentProps<typeof ChainFilterPopover>["chainSort"]>("attention");
  const [needsSort, setNeedsSort] = useState<ComponentProps<typeof ChainFilterPopover>["needsSort"]>("oldest");
  const [completeness, setCompleteness] = useState<ComponentProps<typeof ChainFilterPopover>["completeness"]>("all");
  const [onlyNeedsInvite, setOnlyNeedsInvite] = useState(false);
  return <div className="space-y-3">
    <StatePicker label="Chains filter context" options={["Chains", "Needs chain setup"]} value={view} onChange={setView} />
    <ChainFilterPopover futureGlass tab={view === "Chains" ? "chains" : "needs"} chainSort={chainSort} setChainSort={setChainSort}
      needsSort={needsSort} setNeedsSort={setNeedsSort} completeness={completeness} setCompleteness={setCompleteness}
      onlyNeedsInvite={onlyNeedsInvite} setOnlyNeedsInvite={setOnlyNeedsInvite}
      active={view === "Chains" ? chainSort !== "attention" || onlyNeedsInvite || completeness !== "all" : needsSort !== "oldest"} />
  </div>;
}

export function ChainStructureExample() {
  return <States label="Chain structure state" options={["Branched", "Boundary confirmed", "Link information unavailable"]}
    render={state => <ChainStructure chain={{ ...chainFixture, complete: state === "Boundary confirmed",
      ...(state === "Link information unavailable" ? { spine: [], branches: [] } : {}) }} />} />;
}

function StepExample({ state }: { state: string }) {
  const [steps, setSteps] = useState(state === "Ready" ? keys : state === "Partially confirmed" ? keys.slice(0, 4) : []);
  const [open, setOpen] = useState(state !== "Collapsed");
  return <div className="fg-surface px-4 py-3"><CheckInProgressStyles />
    <CheckInProgress futureGlass open={open} steps={steps} onToggle={() => setOpen(previous => !previous)}
      onStep={key => setSteps(previous => previous.includes(key) ? previous.filter(step => step !== key) : [...previous, key])} />
  </div>;
}

export function ChainStepsSpecimen() {
  return <States label="Check-in progress state" options={["Collapsed", "Unconfirmed", "Partially confirmed", "Ready"]}
    render={state => <StepExample state={state} />} />;
}

function Summary({ state }: { state: string }) {
  const [invitationFilter, setInvitationFilter] = useState(state === "Invitation filter selected");
  const [selected, setSelected] = useState("");
  const [currentCollection, setCurrentCollection] = useState<"chains" | "needs">("chains");
  const empty = state === "Empty";
  return <><ChainPortfolioSummary active={empty ? 0 : 38} linked={empty ? 0 : 17} needs={empty ? 0 : 9}
    invitations={empty ? 0 : 13} invitationFilter={invitationFilter} currentCollection={currentCollection}
    onLinked={() => { setCurrentCollection("chains"); setInvitationFilter(false); setSelected("Files in chains"); }}
    onNeeds={() => { setCurrentCollection("needs"); setInvitationFilter(false); setSelected("Needs chain setup"); }}
    onInvitations={() => { setCurrentCollection("chains"); setInvitationFilter(previous => !previous); setSelected("Agents to invite"); }} />
    {selected && <p role="status" className="text-xs">{selected} selected for this fixture.</p>}
  </>;
}

export function ChainSummaryCardSpecimen() {
  return <States label="Chain portfolio summary state" options={["Populated", "Invitation filter selected", ...genericStates]}
    render={(state, reset) => state === "Empty" ? <Summary state={state} />
      : collectionState(state, reset, "", "") ?? <Summary state={state} />} />;
}

function PortfolioCard({ state }: { state: string }) {
  const [open, setOpen] = useState(false);
  const chain = { ...chainFixture,
    ...(state === "Boundary confirmed" ? { complete: true, needsInviteCount: 0, branches: [] } : {}),
    ...(state === "Invitation problems" ? { bouncedCount: 1, declinedCount: 1, needsInviteCount: 2 } : {}),
    ...(state === "Property unavailable" ? { ourAddress: null, ourAgencyName: null, spine: [], branches: [] } : {}),
  };
  return <><ChainPortfolioCard {...viewer} chain={chain} onSpecimenOpen={() => setOpen(true)} />
    <GlassDrawer mode="sheet" open={open} title="Chain preview" onClose={() => setOpen(false)}>
      <ChainStructure chain={chain} />
    </GlassDrawer></>;
}

export function ChainPortfolioCardSpecimen() {
  return <States label="Chain card state" options={["Branched", "Boundary confirmed", "Invitation problems", "Property unavailable", "Compact", ...genericStates]}
    render={(state, reset) => collectionState(state, reset, "No chains yet", "Set up a chain to see it here.")
      ?? <div style={state === "Compact" ? { maxWidth: 390 } : undefined}><PortfolioCard state={state} /></div>} />;
}

function SetupCard({ state, confirmed }: { state: string; confirmed: boolean }) {
  const [finished, setFinished] = useState(confirmed);
  const [open, setOpen] = useState(false);
  const sale = {
    ...chainSaleFixture, status: state === "On hold" ? "on_hold" as const : "active" as const,
    noChainConfirmedAt: finished ? "2026-11-25T12:00:00Z" : null,
    awaitingClientOnward: state === "Onward plans unconfirmed", noChainRequired: state === "Chain-free candidate",
    resurfaced: state === "Resurfaced", chainSetupPending: state === "Related sale pending",
    buyerPosition: state === "Standard" ? null : chainSaleFixture.buyerPosition,
  };
  return <><ChainSetupRow {...viewer} sale={sale} pending={state === "Saving"} onConfirm={() => setFinished(true)}
    onUndo={() => setFinished(false)} onSpecimenOpen={() => setOpen(true)} />
    <GlassDrawer mode="sheet" open={open} title="Set up chain" onClose={() => setOpen(false)}>
      <p>Fixture sale at {sale.address}. Chain setup is simulated in Canonical.</p>
    </GlassDrawer></>;
}

export function ChainSetupCardSpecimen() {
  return <States label="Needs chain setup state" options={["Standard", "Onward plans unconfirmed", "Chain-free candidate", "Related sale pending", "Resurfaced", "On hold", "Saving", ...genericStates]}
    render={(state, reset) => collectionState(state, reset, "No sales need chain setup", "Sales awaiting confirmation of their chain position will appear here.")
      ?? <SetupCard state={state} confirmed={false} />} />;
}

export function ChainFreeCardSpecimen() {
  return <States label="No chain card state" options={["Confirmed chain-free", "On hold", "Saving", ...genericStates]}
    render={(state, reset) => collectionState(state, reset, "No chain-free sales", "Sales confirmed as chain-free will appear here.")
      ?? <SetupCard state={state} confirmed />} />;
}

export function ChainCheckInsCardSpecimen() {
  return <States label="Chain check-in state" options={["No recent check-in", "Claimed with history", "Partially confirmed", "Ready", "Multiple properties", ...genericStates]}
    render={(state, reset) => {
      const fallback = collectionState(state, reset, "No check-ins due", "Properties eligible for a check-in will appear here.");
      if (fallback) return fallback;
      const history = [
        { at: "2026-12-09T11:00:00Z", body: "The searches have been received.", authorName: "Sam Morgan", authorImage: null, authorRole: null },
        { at: "2026-12-07T14:00:00Z", body: "The solicitor confirmed the pack is ready.", authorName: "Sam Morgan", authorImage: null, authorRole: null },
      ];
      const row = { ...chainCheckInFixture, steps: state === "Ready" ? keys : state === "Partially confirmed" ? keys.slice(0, 4) : [],
        ...(state === "Claimed with history" ? { claimed: true, progressPercent: 65, history,
          lastUpdateAt: history[0].at, lastUpdateBody: history[0].body, lastUpdateAuthorName: history[0].authorName } : {}) };
      return <CheckInsList futureGlass specimen currentUserId={viewer.currentUserId}
        rows={state === "Multiple properties" ? [row, { ...row, linkId: "specimen-check-in-2", address: "10 Yew Lane, Exampleton" }] : [row]} />;
    }} />;
}

function pushWithReadiness(ready: boolean) {
  if (!ready) return chainPushFixture;
  return { ...chainPushFixture, allReady: true, readyCount: chainPushFixture.total,
    push: { ...chainPushFixture.push, allReady: true, readyCount: chainPushFixture.total,
      rows: chainPushFixture.push.rows.map(row => ({ ...row, ready: true, source: row.isUs ? row.source : "confirmed" as const })) } };
}

export function ChainChecklistSpecimen() {
  return <States label="Chain exchange checklist state" options={["Waiting on a link", "Ready"]}
    render={state => <ExchangeChecklist futureGlass push={pushWithReadiness(state === "Ready").push} specimen />} />;
}

export function ChainPushCardSpecimen() {
  return <States label="Push to exchange state" options={["Waiting on a link", "Ready to book", "Multiple sales", ...genericStates]}
    render={(state, reset) => {
      const fallback = collectionState(state, reset, "No sales awaiting exchange", "Sales ready on both sides and still in a chain will appear here.");
      if (fallback) return fallback;
      const file = pushWithReadiness(state === "Ready to book");
      return <ExchangePushList futureGlass specimen files={state === "Multiple sales"
        ? [file, { ...pushWithReadiness(true), transactionId: "specimen-exchange-2", address: "28 Willow Road, Exampleton" }] : [file]} />;
    }} />;
}
