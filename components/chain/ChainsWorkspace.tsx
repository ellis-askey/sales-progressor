"use client";

// The /agent/chains workspace — a high-level command centre for chain visibility.
// A summary overview, three animated tabs (chains our sales sit in, sales still
// needing a chain, and sales confirmed to need none), and a search + lightweight
// filter. Each chain is a compact property-led card; each unset sale a setup card.
// Setting up / inviting happens in the ChainDrawer; confirming "no chain" clears a
// sale from the queue so it can reach zero. Scoped upstream by the page.

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { AnimatedNumber } from "@/components/ui/AnimatedNumber";
import { GlassTabs } from "@/app/dev/futureglass/liquid-glass/glass-tabs";
import { SearchField } from "@/components/ui/SearchField";
import { Checkbox } from "@/components/ui/Checkbox";
import { useShellFeedback } from "@/components/layout/futureglass/shell-feedback";
import { ChainPortfolioSummary, ChainPortfolioCard, ChainSetupRow } from "./FutureGlassChains";
import { CountBadge } from "@/components/ui/CountBadge";
import { CollectionFilterChoice, CollectionFilterGroup, CollectionFilterMenu } from "@/components/ui/CollectionMenus";
import { Popover } from "@/components/ui/Popover";
import {
  MagnifyingGlass,
  FunnelSimple,
  UsersThree,
  House,
  HouseLine,
  LinkSimpleHorizontal,
  X,
  Check,
} from "@phosphor-icons/react";
import { useTabIndicator } from "@/lib/agent/use-tab-indicator";
import { isInternalStaff } from "@/lib/chain/permissions";
import { useAgentToast } from "@/components/agent/AgentToaster";
import { StatCards } from "@/components/ui/StatCards";
import { useGlassTag } from "@/lib/glass/use-glass-tag";
import { BloomStage } from "@/components/agent/BloomStage";
import { EmptyState } from "@/components/arc/empty-state/empty-state";
import { AnimatedTick } from "@/components/ui/AnimatedTick";
import { ChainCard } from "@/components/chain/ChainCard";
import { NoChainSetupCard } from "@/components/chain/NoChainSetupCard";
import { CheckInsList } from "@/components/chain/CheckInsList";
import { ExchangePushList } from "@/components/chain/ExchangePushList";
import { confirmNoChainAction, undoNoChainAction } from "@/app/actions/chains";
import type { ChainsWorkspaceChain, NoChainSale, CheckInRow } from "@/lib/services/chains";
import type { ExchangePushSummary } from "@/lib/services/exchange-push";

type Tab = "chains" | "needs" | "nochain" | "checkins" | "pushexchange";
type ChainSort = "attention" | "length" | "recent";
type NeedsSort = "oldest" | "newest";
type Completeness = "all" | "complete" | "incomplete";

// A confirmed no-chain sale — unless the client has since said they're buying
// onward, in which case it's resurfaced back into the setup queue.
const isConfirmedNoChain = (s: NoChainSale) => s.noChainConfirmedAt != null && !s.resurfaced;

// ─── Summary tiles ────────────────────────────────────────────────────────────


// ─── Lightweight filter popover ────────────────────────────────────────────────

export function ChainFilterPopover({
  tab,
  chainSort,
  setChainSort,
  onlyNeedsInvite,
  setOnlyNeedsInvite,
  completeness,
  setCompleteness,
  needsSort,
  setNeedsSort,
  active,
  futureGlass = false,
}: {
  tab: Tab;
  chainSort: ChainSort;
  setChainSort: (s: ChainSort) => void;
  onlyNeedsInvite: boolean;
  setOnlyNeedsInvite: (v: boolean) => void;
  completeness: Completeness;
  setCompleteness: (c: Completeness) => void;
  needsSort: NeedsSort;
  setNeedsSort: (s: NeedsSort) => void;
  active: boolean;
  futureGlass?: boolean;
}) {
  if (futureGlass) return <CollectionFilterMenu title="Filter chains" active={active}>
    {tab === "chains" ? <>
      <CollectionFilterGroup title="Sort by">{([
        ["attention", "Needs attention", "Chains with the most agents to invite first"],
        ["length", "Longest chain", "Chains with the most links first"],
        ["recent", "Recently agreed", "Latest sale agreed date first"],
      ] as const).map(([key, label, description]) => <CollectionFilterChoice key={key} description={description} selected={chainSort === key} onSelect={() => setChainSort(key)}>{label}</CollectionFilterChoice>)}</CollectionFilterGroup>
      <CollectionFilterGroup><Checkbox label="Only with agents to invite" checked={onlyNeedsInvite} onChange={setOnlyNeedsInvite} /></CollectionFilterGroup>
      <CollectionFilterGroup title="Completeness">{([
        ["all", "All", "Show chains at every stage of setup"],
        ["complete", "Complete", "Show chains marked complete"],
        ["incomplete", "Not complete", "Show chains that have yet to be marked complete"],
      ] as const).map(([key, label, description]) => <CollectionFilterChoice key={key} description={description} selected={completeness === key} onSelect={() => setCompleteness(key)}>{label}</CollectionFilterChoice>)}</CollectionFilterGroup>
    </> : <CollectionFilterGroup title="Sort by">{([
      ["oldest", "Oldest first", "Earliest added sales first"], ["newest", "Newest first", "Most recently added sales first"],
    ] as const).map(([key, label, description]) => <CollectionFilterChoice key={key} description={description} selected={needsSort === key} onSelect={() => setNeedsSort(key)}>{label}</CollectionFilterChoice>)}</CollectionFilterGroup>}
  </CollectionFilterMenu>;

  return (
    <Popover
      preset="menu"
      placement="bottom-end"
      width={240}
      trigger={
        <button
          type="button"
          className="agent-segment-pill"
          aria-haspopup="menu"
          style={{ height: 32 }}
        >
          <FunnelSimple size={14} weight="bold" aria-hidden />
          Filters
          {active && <span aria-hidden style={{ width: 6, height: 6, borderRadius: 999, background: "var(--agent-coral-deep)" }} />}
        </button>
      }
    >
      {tab === "chains" ? (
        <>
          <FilterGroupLabel>Sort by</FilterGroupLabel>
          <FilterRadio label="Needs attention" checked={chainSort === "attention"} onClick={() => setChainSort("attention")} />
          <FilterRadio label="Longest chain" checked={chainSort === "length"} onClick={() => setChainSort("length")} />
          <FilterRadio label="Recently agreed" checked={chainSort === "recent"} onClick={() => setChainSort("recent")} />
          <FilterDivider />
          <FilterCheck label="Only with agents to invite" checked={onlyNeedsInvite} onClick={() => setOnlyNeedsInvite(!onlyNeedsInvite)} />
          <FilterDivider />
          <FilterGroupLabel>Completeness</FilterGroupLabel>
          <FilterRadio label="All" checked={completeness === "all"} onClick={() => setCompleteness("all")} />
          <FilterRadio label="Complete" checked={completeness === "complete"} onClick={() => setCompleteness("complete")} />
          <FilterRadio label="Not complete" checked={completeness === "incomplete"} onClick={() => setCompleteness("incomplete")} />
        </>
      ) : (
        <>
          <FilterGroupLabel>Sort by</FilterGroupLabel>
          <FilterRadio label="Oldest first" checked={needsSort === "oldest"} onClick={() => setNeedsSort("oldest")} />
          <FilterRadio label="Newest first" checked={needsSort === "newest"} onClick={() => setNeedsSort("newest")} />
        </>
      )}
    </Popover>
  );
}

function FilterGroupLabel({ children }: { children: React.ReactNode }) {
  return (
    <div style={{ fontSize: 10, fontWeight: 600, textTransform: "uppercase", letterSpacing: "0.06em", color: "var(--agent-text-muted)", padding: "4px 10px 6px" }}>
      {children}
    </div>
  );
}

function FilterDivider() {
  return <div style={{ height: 1, background: "var(--agent-border-subtle)", margin: "6px 4px" }} />;
}

function FilterRadio({ label, checked, onClick }: { label: string; checked: boolean; onClick: () => void }) {
  return (
    <button type="button" role="menuitemradio" aria-checked={checked} onClick={onClick} className="agent-dropdown-item" style={{ borderRadius: 8, justifyContent: "space-between" }}>
      <span>{label}</span>
      {checked && <Check size={13} weight="bold" style={{ color: "var(--agent-coral-deep)" }} />}
    </button>
  );
}

function FilterCheck({ label, checked, onClick }: { label: string; checked: boolean; onClick: () => void }) {
  return (
    <button type="button" role="menuitemcheckbox" aria-checked={checked} onClick={onClick} className="agent-dropdown-item" style={{ borderRadius: 8, justifyContent: "space-between" }}>
      <span>{label}</span>
      <span
        aria-hidden
        style={{
          width: 15,
          height: 15,
          borderRadius: 4,
          border: `1.5px solid ${checked ? "var(--agent-coral-deep)" : "var(--agent-border-strong)"}`,
          background: checked ? "var(--agent-coral-deep)" : "transparent",
          display: "inline-flex",
          alignItems: "center",
          justifyContent: "center",
          flexShrink: 0,
        }}
      >
        {checked && <AnimatedTick size={10} color="#fff" strokeWidth={3.5} />}
      </span>
    </button>
  );
}

// ─── Workspace ─────────────────────────────────────────────────────────────────

export function ChainCollectionTabs({ tabs, tab, onSelect }: {
  tabs: { key: Tab; label: string; count: number }[];
  tab: Tab;
  onSelect: (tab: Tab) => void;
}) {
  return (
    <GlassTabs futureGlass size="sm" className="fg-chain-tabs" aria-label="Chain collections" value={tab} onValueChange={onSelect}
      options={tabs.map(({ key, label, count }) => ({ value: key, label: <>{label} <AnimatedNumber value={count} /></> }))} />
  );
}

export function ChainsWorkspace({
  chains,
  futureGlass = false,
  specimen = false,
  noChain,
  checkIns,
  exchangePush,
  currentUserId,
  currentUserRole,
  currentUserImage = null,
  emptyCta,
}: {
  chains: ChainsWorkspaceChain[];
  futureGlass?: boolean;
  specimen?: boolean;
  noChain: NoChainSale[];
  checkIns: CheckInRow[];
  exchangePush: ExchangePushSummary[];
  currentUserId: string;
  currentUserRole?: string | null;
  // Current user's resolved avatar URL, for optimistic check-in rows.
  currentUserImage?: string | null;
  // Optional CTA on the "No chains yet" state (external progression business only).
  emptyCta?: { label: string; href: string } | null;
}) {
  const { toast } = useAgentToast();
  const feedback = useShellFeedback();

  // Optimistic local copy of the no-chain sales so confirm/undo can move a card
  // between tabs (and retint the counts) instantly, then reconcile when the
  // server data lands (the actions revalidate /agent/chains, so their
  // responses carry the fresh props). Reverts on a failed save.
  const [noChainLocal, setNoChainLocal] = useState(noChain);
  useEffect(() => { setNoChainLocal(noChain); }, [noChain]);
  const [pendingNoChainId, setPendingNoChainId] = useState<string | null>(null);

  // Split the no-chain sales into the unresolved queue and the confirmed set.
  const needsSetupAll = useMemo(() => noChainLocal.filter((s) => !isConfirmedNoChain(s)), [noChainLocal]);
  const noChainAll = useMemo(() => noChainLocal.filter((s) => isConfirmedNoChain(s)), [noChainLocal]);

  const router = useRouter();
  const [tab, setTab] = useState<Tab>(chains.length === 0 && needsSetupAll.length > 0 ? "needs" : "chains");
  const [query, setQuery] = useState("");
  const tabsTag = useGlassTag("chains-tabs", "Chains · tabs");
  // Baked default (Ellis's export, 2026-10-29): frosted v03 on dark; light keeps
  // its own look. Per-call baseline, not DEFAULT_PICKS (useGlassTag convention).
  const searchTag = useGlassTag("chains-search", "Chains · search bar", { dark: "v03" });
  const [chainSort, setChainSort] = useState<ChainSort>("attention");
  const [onlyNeedsInvite, setOnlyNeedsInvite] = useState(false);
  const [completeness, setCompleteness] = useState<Completeness>("all");
  const [needsSort, setNeedsSort] = useState<NeedsSort>("oldest");

  // Internal staff (admin / SP / superadmin) see files across agencies, so the
  // agency name is useful. Agency users (director / negotiator) only ever see
  // their own, so it's redundant noise on the card.
  const showAgency = isInternalStaff(currentUserRole);

  function handleConfirmNoChain(id: string) {
    if (specimen) {
      setNoChainLocal((sales) => sales.map((sale) => sale.transactionId !== id ? sale : {
        ...sale, noChainConfirmedAt: new Date().toISOString(), resurfaced: false,
      }));
      return;
    }
    const prev = noChainLocal;
    setPendingNoChainId(id);
    // Optimistically move the sale into the "No chain" set.
    setNoChainLocal((list) => list.map((s) => s.transactionId === id ? { ...s, noChainConfirmedAt: new Date().toISOString(), resurfaced: false } : s));
    const operation = futureGlass ? feedback.publish({ title: "Saving chain status" }) : undefined;
    confirmNoChainAction(id)
      .then(() => { if (operation) operation.succeed("No chain confirmed"); else toast.success("Marked as no chain"); /* Phase 4: action revalidates /agent/chains */ })
      .catch(() => { setNoChainLocal(prev); if (operation) operation.fail("Could not update chain status"); else toast.error("Couldn't update that sale"); })
      .finally(() => setPendingNoChainId(null));
  }
  function handleUndoNoChain(id: string) {
    if (specimen) {
      setNoChainLocal((sales) => sales.map((sale) => sale.transactionId !== id ? sale : {
        ...sale, noChainConfirmedAt: null,
      }));
      return;
    }
    const prev = noChainLocal;
    setPendingNoChainId(id);
    // Optimistically drop it back into the setup queue.
    setNoChainLocal((list) => list.map((s) => s.transactionId === id ? { ...s, noChainConfirmedAt: null } : s));
    const operation = futureGlass ? feedback.publish({ title: "Reopening chain setup" }) : undefined;
    undoNoChainAction(id)
      .then(() => { if (operation) operation.succeed("Back in chain setup"); else toast.success("Back in the setup queue"); /* Phase 4: action revalidates /agent/chains */ })
      .catch(() => { setNoChainLocal(prev); if (operation) operation.fail("Could not reopen chain setup"); else toast.error("Couldn't update that sale"); })
      .finally(() => setPendingNoChainId(null));
  }

  // Summary figures — derived, never hard-coded.
  const filesInChains = useMemo(() => chains.reduce((n, c) => n + c.ourFileCount, 0), [chains]);
  const agentsToInvite = useMemo(() => chains.reduce((n, c) => n + c.needsInviteCount, 0), [chains]);
  const chainsWithInvites = useMemo(() => chains.filter((c) => c.needsInviteCount > 0).length, [chains]);
  const activeSales = filesInChains + noChainLocal.length;

  const q = query.trim().toLowerCase();

  const visibleChains = useMemo(() => {
    let list = chains;
    if (q) list = list.filter((c) => c.search.includes(q));
    if (onlyNeedsInvite) list = list.filter((c) => c.needsInviteCount > 0);
    if (completeness === "complete") list = list.filter((c) => c.complete);
    else if (completeness === "incomplete") list = list.filter((c) => !c.complete);
    const sorted = [...list];
    if (chainSort === "length") sorted.sort((a, b) => b.length - a.length);
    else if (chainSort === "recent") sorted.sort((a, b) => (b.saleAgreedAt ?? "").localeCompare(a.saleAgreedAt ?? ""));
    else sorted.sort((a, b) => b.needsInviteCount - a.needsInviteCount || b.length - a.length);
    return sorted;
  }, [chains, q, onlyNeedsInvite, completeness, chainSort]);

  const visibleNeeds = useMemo(() => {
    let list = needsSetupAll;
    if (q) list = list.filter((s) => s.search.includes(q));
    const sorted = [...list];
    // Resurfaced (client now buying onward) first — it needs action — then by age.
    sorted.sort((a, b) =>
      Number(b.resurfaced) - Number(a.resurfaced) ||
      (needsSort === "newest" ? b.createdAt.localeCompare(a.createdAt) : a.createdAt.localeCompare(b.createdAt)),
    );
    return sorted;
  }, [needsSetupAll, q, needsSort]);

  const visibleNoChain = useMemo(() => {
    let list = noChainAll;
    if (q) list = list.filter((s) => s.search.includes(q));
    // Most recently confirmed first.
    return [...list].sort((a, b) => (b.noChainConfirmedAt ?? "").localeCompare(a.noChainConfirmedAt ?? ""));
  }, [noChainAll, q]);

  // Check-ins search (address / agent / firm). The list is pre-sorted
  // least-recently-touched first by the service, so there's no sort control.
  const visibleCheckIns = useMemo(() => {
    if (!q) return checkIns;
    return checkIns.filter((r) =>
      `${r.address} ${r.agentName ?? ""} ${r.firmName ?? ""}`.toLowerCase().includes(q),
    );
  }, [checkIns, q]);

  const tabs: { key: Tab; label: string; count: number }[] = [
    { key: "chains", label: "Chains", count: chains.length },
    { key: "checkins", label: "Check-ins", count: checkIns.length },
    { key: "pushexchange", label: "Push to exchange", count: exchangePush.length },
    { key: "needs", label: "Needs chain setup", count: needsSetupAll.length },
    { key: "nochain", label: "No chain", count: noChainAll.length },
  ];
  const activeIdx = Math.max(0, tabs.findIndex((t) => t.key === tab));
  const { btnRefs, ind } = useTabIndicator(activeIdx);
  const prefersReducedMotion = typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  const filtersActive =
    tab === "chains" ? onlyNeedsInvite || completeness !== "all" || chainSort !== "attention"
      : tab === "needs" ? needsSort !== "oldest"
        : false;

  if (futureGlass) {
    const pushRows = q ? exchangePush.filter((file) => file.address.toLowerCase().includes(q) || file.push.rows.some((row) => [row.address, row.agentName, row.firmName].some((value) => value?.toLowerCase().includes(q)))) : exchangePush;
    const empty = {
      chains: ["No chains yet", "Set up a chain to see it here."],
      checkins: ["No check-ins due", "Properties eligible for a check-in will appear here."],
      pushexchange: ["No sales awaiting exchange", "Sales ready on both sides and still in a chain will appear here."],
      needs: ["No sales need chain setup", "Sales awaiting confirmation of their chain position will appear here."],
      nochain: ["No chain-free sales", "Sales confirmed as chain-free will appear here."],
    }[tab];
    const visible = { chains: visibleChains.length, needs: visibleNeeds.length, nochain: visibleNoChain.length, checkins: visibleCheckIns.length, pushexchange: pushRows.length }[tab];
    const select = (key: Tab) => {
      if (tab === key) return;
      setTab(key);
      if (!specimen && (key === "checkins" || key === "pushexchange")) router.refresh();
    };
    return <div className="fg-chains fg-workspace-content">
      <ChainPortfolioSummary active={activeSales} linked={filesInChains} needs={needsSetupAll.length} invitations={agentsToInvite}
        invitationFilter={tab === "chains" && onlyNeedsInvite} currentCollection={tab === "chains" || tab === "needs" ? tab : undefined}
        onLinked={() => { select("chains"); setOnlyNeedsInvite(false); }}
        onNeeds={() => select("needs")} onInvitations={() => { select("chains"); setOnlyNeedsInvite(tab !== "chains" || !onlyNeedsInvite); }} />
      <div className="fg-chain-toolbar">
        <ChainCollectionTabs tabs={tabs} tab={tab} onSelect={select} />
        <div className="fg-chain-search">
          <SearchField futureGlass value={query} onChange={setQuery} ariaLabel="Search chain collections" placeholder="Search property or agent" />
          {(tab === "chains" || tab === "needs") && <ChainFilterPopover futureGlass tab={tab} chainSort={chainSort} setChainSort={setChainSort} onlyNeedsInvite={onlyNeedsInvite}
            setOnlyNeedsInvite={setOnlyNeedsInvite} completeness={completeness} setCompleteness={setCompleteness} needsSort={needsSort} setNeedsSort={setNeedsSort} active={filtersActive} />}
          {(q || filtersActive) && <small role="status">{visible} {visible === 1 ? "result" : "results"}</small>}
        </div>
      </div>
      {visible === 0 ? <section key={tab} className="fg-surface fg-chain-empty"><EmptyState title={q || filtersActive ? "No matching results" : empty[0]} description={q || filtersActive ? "Try another search or change the filters." : empty[1]}
        action={tab === "chains" && !q && !filtersActive && emptyCta ? <Link className="hw-more" href={emptyCta.href}>{emptyCta.label}</Link> : undefined} /></section>
      : tab === "chains" ? <div className="fg-chain-cards">{visibleChains.map((chain) => <ChainPortfolioCard specimen={specimen} key={chain.chainId} chain={chain} currentUserId={currentUserId} currentUserRole={currentUserRole} showAgency={showAgency} />)}</div>
      : tab === "checkins" ? <CheckInsList futureGlass specimen={specimen} rows={visibleCheckIns} currentUserId={currentUserId} currentUserRole={currentUserRole} currentUserImage={currentUserImage} />
      : tab === "pushexchange" ? <ExchangePushList futureGlass specimen={specimen} files={pushRows} />
      : <div className="fg-chain-cards">{(tab === "needs" ? visibleNeeds : visibleNoChain).map((sale) => <ChainSetupRow specimen={specimen} key={sale.transactionId} sale={sale}
        currentUserId={currentUserId} currentUserRole={currentUserRole} showAgency={showAgency} pending={pendingNoChainId === sale.transactionId}
        onConfirm={handleConfirmNoChain} onUndo={handleUndoNoChain} />)}</div>}
    </div>;
  }

  return (
    <BloomStage style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      <style>{`
        .chains-summary-card { container-type: inline-size; }
        .chains-summary-grid { display: grid; grid-template-columns: repeat(4, 1fr); }
        .chains-summary-cell { border-left: 1px solid var(--agent-border-subtle); }
        .chains-summary-cell:first-child { border-left: none; }
        .chains-summary-cell-hot:hover { background: var(--agent-hover-tint) !important; }
        /* gap widened 14->20 so each card's shadow has room to render instead of
           being painted over by its neighbour (the left/right "clipping"). */
        .chains-card-grid { display: grid; gap: 20px; grid-template-columns: repeat(auto-fill, minmax(min(100%, 460px), 1fr)); }
        /* Property cards carry a soft resting shadow (were flat until hovered),
           and lift on hover. Scoped selector beats the glass variant's own
           box-shadow without !important. */
        .chains-card-grid .chain-prop-card {
          box-shadow: 0 2px 8px rgba(15,26,46,0.10), 0 1px 2px rgba(15,26,46,0.05);
          transition: transform .16s ease, box-shadow .16s ease;
        }
        .chains-card-grid .chain-prop-card:hover {
          transform: translateY(-2px);
          box-shadow: 0 10px 22px rgba(15,26,46,0.15), 0 2px 6px rgba(15,26,46,0.08);
        }
        :root[data-theme="dark"] .chains-card-grid .chain-prop-card {
          box-shadow: 0 2px 8px rgba(0,0,0,0.40), 0 1px 2px rgba(0,0,0,0.28);
        }
        :root[data-theme="dark"] .chains-card-grid .chain-prop-card:hover {
          box-shadow: 0 10px 24px rgba(0,0,0,0.55), 0 2px 6px rgba(0,0,0,0.35);
        }
        @media (prefers-reduced-motion: reduce) {
          .chains-card-grid .chain-prop-card { transition: box-shadow .16s ease; }
          .chains-card-grid .chain-prop-card:hover { transform: none; }
        }
        /* Container-driven 4 -> 2 tiles: the old 760px viewport query flipped
           to 2-col exactly when the sidebar disappears and room INCREASES —
           tiles crushed through 768-900 (audit E1). The card's own width now
           decides; the viewport rule stays as a no-container-support fallback. */
        @container (max-width: 779px) {
          .chains-summary-grid { grid-template-columns: repeat(2, 1fr); }
          .chains-summary-cell:nth-child(odd) { border-left: none; }
          .chains-summary-cell:nth-child(n+3) { border-top: 1px solid var(--agent-border-subtle); }
        }
        @media (max-width: 760px) {
          .chains-summary-grid { grid-template-columns: repeat(2, 1fr); }
          .chains-summary-cell:nth-child(odd) { border-left: none; }
          .chains-summary-cell:nth-child(n+3) { border-top: 1px solid var(--agent-border-subtle); }
        }
        /* Open-chain action: under the links chip on desktop, moved to a
           bottom-right footer on narrow screens for breathing room. */
        .chain-prop-card .chain-open-bottom { display: none; }
        /* #299: the inline (on-the-circle-row) open-chain and the mobile-only
           trimmed meta row are off by default; the mobile rules below switch
           them on. Keeps desktop byte-identical. */
        .chain-prop-card .chain-open-inline { display: none; }
        /* Desktop: address left, links chip pushed right. Lives here (not inline)
           so the mobile column can override it to pack to the top. */
        .chain-prop-card .chain-head-content { justify-content: space-between; }
        /* Desktop shows the full meta row, mobile the trimmed one. Display lives
           here (not inline on the divs) so this toggle actually wins — an inline
           display:flex would override it and render both rows (the duplicate
           bug). */
        .chain-prop-card .chain-meta-desktop { display: flex; }
        .chain-prop-card .chain-meta-mobile { display: none; }
        @media (max-width: 560px) {
          .chain-prop-card .chain-open-top { display: none; }
          .chain-prop-card .chain-open-bottom { display: flex; justify-content: flex-end; }
          /* On mobile the "N links" chip no longer goes full-width on top (which
             shoved the property address down). The header stays a ROW: address
             top-left, the links chip compact in the top-right corner. A long
             first line of the address wraps to two lines so it clears the chip.
             (founder, after-hours 2026-12-04). */
          .chain-prop-card .chain-head-content { align-items: flex-start; }
          .chain-prop-card .chain-head-addr { flex: 1 1 auto; min-width: 0; }
          .chain-prop-card .chain-head-side { flex-shrink: 0; align-self: flex-start; }
          .chain-prop-card .chain-addr-text { white-space: normal; overflow: visible; text-overflow: clip; }
          /* #299: trim the status notes to the top three on mobile (desktop
             keeps the full set). */
          .chain-prop-card .chain-meta-desktop { display: none; }
          .chain-prop-card .chain-meta-mobile { display: flex; }
          /* #299: short chains (<=4 links, marked .chain-tight-ok) let Open chain
             ride the circle row on the right; longer chains fall back to the
             bottom footer so the circle strip keeps the full width. */
          .chain-prop-card.chain-tight-ok .chain-open-inline { display: inline-flex; }
          .chain-prop-card.chain-tight-ok .chain-open-bottom { display: none; }
        }
      `}</style>

      {/* Summary overview */}
      <StatCards
        ariaLabel="Chains summary"
        cards={[
          { key: "active", icon: <House size={22} weight="regular" />, tone: "coral", value: activeSales.toLocaleString(), label: "Active sales", sub: "Across all files" },
          {
            key: "linked", icon: <LinkSimpleHorizontal size={22} weight="regular" />, tone: "info",
            value: filesInChains.toLocaleString(), label: "Files in chains", sub: "Linked to other sales",
            onClick: () => { setTab("chains"); setOnlyNeedsInvite(false); }, caret: true,
          },
          {
            key: "needs", icon: <HouseLine size={22} weight="regular" />, tone: "warning",
            value: needsSetupAll.length.toLocaleString(), label: "Need chain setup", sub: "Chain not yet resolved",
            onClick: () => setTab("needs"), caret: true,
          },
          {
            key: "invite", icon: <UsersThree size={22} weight="regular" />, tone: "coral",
            value: agentsToInvite.toLocaleString(), label: "Agents to invite",
            sub: agentsToInvite === 0 ? "All invited" : `Across ${chainsWithInvites} ${chainsWithInvites === 1 ? "chain" : "chains"}`,
            highlight: agentsToInvite > 0,
            onClick: () => { setTab("chains"); setOnlyNeedsInvite(true); }, caret: true,
          },
        ]}
      />

      {/* Tabs + search + filters */}
      <div data-bloom style={{ display: "flex", alignItems: "flex-end", gap: 12, flexWrap: "wrap" }}>
        <div role="tablist" aria-label="Chains views" className={`agent-tab-bar ${tabsTag.className}`} {...tabsTag.props} style={{ position: "relative", flex: "1 1 300px", minWidth: 0, borderBottom: "1px solid var(--agent-border-subtle)" }}>
          {ind && (
            <div
              aria-hidden
              style={{
                position: "absolute",
                bottom: 0,
                left: ind.left,
                width: ind.width,
                height: 2,
                background: "var(--agent-coral)",
                borderRadius: "1px 1px 0 0",
                transition: prefersReducedMotion ? "none" : "left 200ms ease, width 200ms ease",
                pointerEvents: "none",
              }}
            />
          )}
          {tabs.map((t, i) => {
            const isActive = tab === t.key;
            return (
              <button
                key={t.key}
                ref={(el) => { btnRefs.current[i] = el; }}
                onClick={() => {
                  setTab(t.key);
                  // Pull fresh server data when opening Check-ins OR Push to
                  // exchange: a step tick on one sets ChainLink.exchangeReadyConfirmedAt,
                  // and the other tab reads it — without this refresh it would show
                  // the stale page-load snapshot, so a just-completed node's ready
                  // toggle wouldn't flip until a manual reload.
                  if (t.key === "checkins" || t.key === "pushexchange") router.refresh();
                }}
                role="tab"
                aria-selected={isActive}
                className="agent-tab flex-shrink-0"
              >
                {t.label}
                <CountBadge count={t.count} tone="accent" soft={!isActive} hideZero={false} />
              </button>
            );
          })}
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: 8, flex: "1 1 260px", minWidth: 0, justifyContent: "flex-end" }}>
          <div className={searchTag.className} {...searchTag.props} style={{ position: "relative", flex: "1 1 auto", minWidth: 0, maxWidth: 360 }}>
            <MagnifyingGlass
              size={14}
              weight="regular"
              aria-hidden
              style={{ position: "absolute", left: 12, top: "50%", transform: "translateY(-50%)", color: "var(--agent-text-muted)", pointerEvents: "none" }}
            />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search address, agent or chain"
              aria-label="Search chains"
              className="agent-input agent-input-sm"
              // Inline font-size beats the mobile ".agent-input {16px}" zoom-guard
              // rule, so the placeholder stays compact like the top-nav search.
              style={{ width: "100%", paddingLeft: 34, paddingRight: 34, fontSize: "var(--agent-text-body-sm)" }}
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery("")}
                aria-label="Clear search"
                className="agent-icon-btn agent-icon-btn-sm"
                style={{ position: "absolute", right: 6, top: "50%", transform: "translateY(-50%)", display: "inline-flex", alignItems: "center", justifyContent: "center" }}
              >
                <X size={12} weight="bold" />
              </button>
            )}
          </div>

          {tab !== "nochain" && tab !== "checkins" && tab !== "pushexchange" && (
            <ChainFilterPopover
              tab={tab}
              chainSort={chainSort}
              setChainSort={setChainSort}
              onlyNeedsInvite={onlyNeedsInvite}
              setOnlyNeedsInvite={setOnlyNeedsInvite}
              completeness={completeness}
              setCompleteness={setCompleteness}
              needsSort={needsSort}
              setNeedsSort={setNeedsSort}
              active={filtersActive}
            />
          )}
        </div>
      </div>

      {/* Content */}
      {tab === "chains" ? (
        chains.length === 0 ? (
          <EmptyState
            title="No chains yet"
            description="Sales linked to a chain will appear here. You can set one up from the Needs chain setup tab."
            action={emptyCta ? (
              <span className="agent-canon-cta"><Link href={emptyCta.href} className="agent-btn agent-btn-md agent-btn-primary" style={{ textDecoration: "none" }}>{emptyCta.label}</Link></span>
            ) : undefined}
          />
        ) : visibleChains.length === 0 ? (
          <EmptyState title="No matches" description="No chains match your search or filters." />
        ) : (
          <div className="chains-card-grid">
            {visibleChains.map((c) => (
              <ChainCard key={c.chainId} chain={c} currentUserId={currentUserId} currentUserRole={currentUserRole} showAgency={showAgency} />
            ))}
          </div>
        )
      ) : tab === "needs" ? (
        needsSetupAll.length === 0 ? (
          <EmptyState
            title="All sales accounted for"
            description="Every live sale has either been linked to a chain or confirmed as not requiring one."
          />
        ) : visibleNeeds.length === 0 ? (
          <EmptyState title="No matches" description="No sales match your search." />
        ) : (
          <div className="chains-card-grid">
            {visibleNeeds.map((s) => (
              <NoChainSetupCard
                key={s.transactionId}
                sale={s}
                currentUserId={currentUserId}
                currentUserRole={currentUserRole}
                showAgency={showAgency}
                onConfirmNoChain={handleConfirmNoChain}
                onUndoNoChain={handleUndoNoChain}
                pending={pendingNoChainId === s.transactionId}
              />
            ))}
          </div>
        )
      ) : tab === "pushexchange" ? (
        exchangePush.length === 0 ? (
          <EmptyState
            title="No sales awaiting exchange"
            description="Sales ready to exchange but waiting on the rest of their chain will appear here."
          />
        ) : (
          <ExchangePushList files={exchangePush} />
        )
      ) : tab === "checkins" ? (
        checkIns.length === 0 ? (
          <EmptyState
            title="No agents to chase"
            description="Sales managed by other agents in your chains will appear here, ordered by how long they've been without an update."
          />
        ) : visibleCheckIns.length === 0 ? (
          <EmptyState title="No matches" description="No sales match your search." />
        ) : (
          <CheckInsList rows={visibleCheckIns} currentUserId={currentUserId} currentUserRole={currentUserRole} currentUserImage={currentUserImage} />
        )
      ) : noChainAll.length === 0 ? (
        <EmptyState
          title="No sales without a chain"
          description="Sales confirmed as not requiring a chain will appear here. You can revisit these if circumstances change."
        />
      ) : visibleNoChain.length === 0 ? (
        <EmptyState title="No matches" description="No sales match your search." />
      ) : (
        <div className="chains-card-grid">
          {visibleNoChain.map((s) => (
            <NoChainSetupCard
              key={s.transactionId}
              sale={s}
              currentUserId={currentUserId}
              currentUserRole={currentUserRole}
              showAgency={showAgency}
              onConfirmNoChain={handleConfirmNoChain}
              onUndoNoChain={handleUndoNoChain}
            />
          ))}
        </div>
      )}
    </BloomStage>
  );
}
