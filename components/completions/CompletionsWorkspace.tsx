"use client";

// Completions → master-detail workspace. Redesigned list, matched to the
// All-Files list family: a search+tabs bar (the shared .tl-* / .agent-tab bar,
// so hover + underline are identical), Active / Completed tabs, a Filters menu,
// a sortable column-header row (titles live once in the header, not on every
// row), compact rows with the app's NEUTRAL selection shade (--agent-surface-
// nested + a 3px --agent-border-strong left bar, reused from .files-row-selected,
// not a coral wash), and a floating CompletionDetailPanel that leaves the list
// live. Drop-in for CompletionsGroupList: same CompletionFileRow shape, real
// production actions. CSS is self-contained (.cw-*); the .tl-*/.agent-tab bar
// classes are the shared globals.

import { useCallback, useLayoutEffect, useRef, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Funnel, Check, ClockCountdown, Plus, PencilSimple } from "@phosphor-icons/react";
import { GlassCard } from "@/components/glass/GlassCard";
import { PropertyThumb } from "@/components/ui/PropertyThumb";
import { UserAvatarStack, type SaleIdentityRole } from "@/components/ui/Avatar";
import { Popover, Tooltip } from "@/components/ui/Popover";
import { AnimatedNumber } from "@/components/ui/AnimatedNumber";
import { AgentFeeInline, type FeeEdit } from "@/components/transaction/AgentFeeInline";
import { CompletionDetailPanel, completionStatus, feeAmountPence, feeVatSuffix } from "@/components/completions/CompletionDetailPanel";
import { toUKDateStr } from "@/lib/utils";
import { type CompletionQueue, CompletionCollection, CompletionOverview, completionMoney, type CompletionOverviewData } from "@/components/completions/FutureGlassCompletions";
import { CompletingTodayCard, type TodayFile } from "@/components/completions/CompletingTodayCard";
import type { FilePreviewExtras } from "@/app/actions/file-preview";
import type { CompletionFileRow } from "@/components/completions/CompletionFileRowView";

export type CompletedCompletionRow = {
  id: string;
  propertyAddress: string;
  completionDateIso: string | null;
  exchangedAtIso: string | null;
  instructedAtIso: string | null;
  purchasePrice: number | null;
  agentFeeAmount: number | null;
  agentFeePercent: number | null;
  agentFeeIsVatInclusive: boolean | null;
  purchasers: string[];
  vendorSolicitorName: string | null;
  purchaserSolicitorName: string | null;
  agencyName?: string | null;
  agencyKey?: string | null;
  assignedUserName?: string | null;
  assignedUserImage?: string | null;
  assignedUserJobTitle?: string | null;
  agentUserName?: string | null;
  agentUserImage?: string | null;
  agentUserJobTitle?: string | null;
  photoUrl?: string | null;
};

type Tab = "active" | "completed";
type SortCol = "property" | "price" | "exchanged" | "completion" | "fee";
type SortDir = "asc" | "desc";

export const COMPLETION_FILTERS = [
  { key: "overdue", label: "Overdue", internalOnly: false },
  { key: "tomorrow", label: "Completing tomorrow", internalOnly: false },
  { key: "next7", label: "Completing in 7 days", internalOnly: false },
  { key: "chain", label: "In a chain", internalOnly: false },
  // 3.1: "missing solicitor" matches EITHER side missing, consistent with the
  // same-day readiness check (which needs both). The row explains which side.
  { key: "no_sol", label: "Missing solicitor", internalOnly: false },
  { key: "funds", label: "Funds not confirmed", internalOnly: true },
  { key: "offer_risk", label: "Offer expires before completion", internalOnly: true },
  { key: "no_fee", label: "Missing commission", internalOnly: true },
] as const;

function fmtDate(iso: string | null): string {
  if (!iso) return "No date";
  return new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
}
function money(pence: number | null): string | null {
  if (pence == null) return null;
  return "£" + Math.round(pence / 100).toLocaleString("en-GB");
}
function splitAddr(address: string): [string, string] {
  const [first, ...rest] = address.split(",");
  return [first.trim(), rest.join(",").trim()];
}

function SortChevron({ active, dir }: { active: boolean; dir: SortDir }) {
  return (
    <span className={`cw-chev${active ? " on" : ""}`} aria-hidden>
      <svg width="7" height="5" viewBox="0 0 7 5" style={{ opacity: active && dir === "asc" ? 1 : 0.3 }}><path d="M3.5 0L7 5H0z" /></svg>
      <svg width="7" height="5" viewBox="0 0 7 5" style={{ opacity: active && dir === "desc" ? 1 : 0.3 }}><path d="M3.5 5L0 0h7z" /></svg>
    </span>
  );
}

// ── the compact row ──────────────────────────────────────────────────────────
// A real job title replaces the generic role when it's meaningful (not just
// director/negotiator) — mirrors the All-Files jobTitleLabel.
function jobTitleOr(jobTitle: string | null | undefined, fallback: string): string {
  const t = jobTitle?.trim();
  if (t && !/^(director|negotiator)$/i.test(t)) return t;
  return fallback;
}

function toRowPeople(
  agentUserName?: string | null, agentUserImage?: string | null, agentUserJobTitle?: string | null,
  assignedUserName?: string | null, assignedUserImage?: string | null, assignedUserJobTitle?: string | null,
): { name: string; image: string | null; role: string; identityRole: SaleIdentityRole }[] {
  const people: { name: string; image: string | null; role: string; identityRole: SaleIdentityRole }[] = [];
  if (agentUserName) people.push({ name: agentUserName, image: agentUserImage ?? null, role: jobTitleOr(agentUserJobTitle, "Agent"), identityRole: "agent" });
  if (assignedUserName && assignedUserName !== agentUserName) people.push({ name: assignedUserName, image: assignedUserImage ?? null, role: jobTitleOr(assignedUserJobTitle, "Progressor"), identityRole: "progressor" });
  return people;
}

function Row({
  id, photoUrl, address, priceStr, exchangedIso, completionIso, completionLabel,
  people, trailing, selected, onSelect,
}: {
  id: string; photoUrl?: string | null; address: string; priceStr: string | null;
  exchangedIso: string | null; completionIso: string | null; completionLabel: string;
  people: { name: string; image: string | null; role: string }[]; trailing: React.ReactNode; selected: boolean; onSelect: () => void;
}) {
  const [line1, town] = splitAddr(address);
  return (
    <div
      role="button"
      tabIndex={0}
      aria-pressed={selected}
      onClick={onSelect}
      onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onSelect(); } }}
      className={`cw-row agent-hover-row${selected ? " cw-row--selected" : ""}`}
      data-id={id}
    >
      <span className="cw-thumb"><PropertyThumb photoUrl={photoUrl} size={44} /></span>
      <span className="cw-id">
        <span className="cw-id-main">
          <span className="cw-addr">{line1}</span>
          {town && <span className="cw-town">{town}</span>}
        </span>
        {people.length > 0 && (
          <Tooltip
            placement="bottom-end"
            content={
              <>
                {people.map((p, i) => (
                  <div key={i} style={{ marginTop: i ? 9 : 0, lineHeight: 1.2 }}>
                    <p style={{ margin: 0, fontSize: 12.5, fontWeight: 600, color: "var(--agent-text-primary)" }}>{p.name}</p>
                    <p style={{ margin: 0, fontSize: 11, color: "var(--agent-text-muted)" }}>{p.role}</p>
                  </div>
                ))}
              </>
            }
          >
            <span style={{ display: "inline-flex", flexShrink: 0 }}><UserAvatarStack people={people} size={24} /></span>
          </Tooltip>
        )}
      </span>
      <span className="cw-price"><span className="cw-cell-lab">Price</span>{priceStr ?? "—"}</span>
      <span className="cw-cell">
        <span className="cw-cell-lab">Exchanged</span>
        <span className="cw-cell-val">{fmtDate(exchangedIso)}</span>
      </span>
      <span className="cw-cell">
        <span className="cw-cell-lab">{completionLabel}</span>
        <span className="cw-cell-val">{fmtDate(completionIso)}</span>
      </span>
      <span className="cw-trail">{trailing}</span>
    </div>
  );
}

// Completed-tab trailing cell: the fee, or "Set fee" which opens the canonical
// property-file fee editor (AgentFeeInline) in a popover. For TSP/external the
// fee is usually already set; agencies see their own commission.
// A set fee always reads as the resolved amount (percentages are calculated
// against the sale price) with its VAT treatment, e.g. "£3,050 + VAT".
function CompletedFeeCell({ row, internal, futureGlass, hideEdit, previewFee }: { row: Pick<CompletedCompletionRow, "id" | "purchasePrice" | "agentFeeAmount" | "agentFeePercent" | "agentFeeIsVatInclusive">; internal: boolean; futureGlass?: boolean; hideEdit?: boolean; previewFee?: (input: FeeEdit) => void }) {
  const router = useRouter();
  const amount = feeAmountPence(row);
  const display = amount != null ? <><AnimatedNumber value={amount} format={completionMoney} />{feeVatSuffix(row.agentFeeIsVatInclusive)}</> : row.agentFeePercent != null ? row.agentFeePercent + "%" : null;
  if (!futureGlass && (row.agentFeeAmount != null || row.agentFeePercent != null)) {
    const pence = feeAmountPence(row);
    const txt = pence != null ? `${money(pence)}${feeVatSuffix(row.agentFeeIsVatInclusive)}` : `${row.agentFeePercent}%`;
    return <span className="cw-fee"><span className="cw-cell-lab">Fee</span>{txt}</span>;
  }
  if (hideEdit) return <span>{display ?? "Not set"}</span>;
  return (
    <span onClick={(e) => e.stopPropagation()} onKeyDown={(e) => e.stopPropagation()}>
      <Popover
        preset="popover"
        width={252}
        placement="bottom-end"
        trigger={futureGlass ? <button type="button" className="hw-quiet fgc-fee-action" data-add={!display} title={display ? "Edit fee" : "Add fee"}>{display ? <><span className="sr-only">Edit fee </span>{display}<PencilSimple size={14} /></> : <><Plus size={14} />Add fee</>}</button> : <button type="button" className="cw-setfee">Set fee</button>}
      >
        {(close) => (
          <AgentFeeInline
            transactionId={row.id}
            agentFeeAmount={row.agentFeeAmount}
            agentFeePercent={row.agentFeePercent}
            agentFeeIsVatInclusive={row.agentFeeIsVatInclusive}
            purchasePrice={row.purchasePrice}
            defaultEditing
            previewSave={previewFee} completionFeedback={futureGlass}
            onDone={() => { close(); if (!previewFee) router.refresh(); }}
            label={internal ? "Agent fee" : "Your commission"}
          />
        )}
      </Popover>
    </span>
  );
}

export function CompletionsWorkspace({
  active, completed, completedTotal, internal = false, basePath = "/agent/transactions", overview, todayFiles = [], hideFeeEdit, preview,
}: {
  active: CompletionFileRow[];
  completed: CompletedCompletionRow[];
  completedTotal?: number; // audit 6: true count of completed files (archive load is capped)
  internal?: boolean;
  basePath?: string;
  overview?: CompletionOverviewData;
  todayFiles?: TodayFile[];
  hideFeeEdit?: boolean;
  preview?: {
    initialTab?: Tab;
    collectionOnly?: boolean;
    initialFile?: string;
    collapsed?: boolean;
    contacts?: Record<string, FilePreviewExtras>;
    saveDate: (id: string, date: string) => void;
    saveFee: (input: FeeEdit) => void;
    complete: (id: string, date: string) => Promise<{ ok: true } | { ok: false; error: string }>;
  };
}) {
  const [tab, setTab] = useState<Tab>(preview?.initialTab ?? "active");
  const [queue, setQueue] = useState<CompletionQueue>("all");
  const [agency, setAgency] = useState("");
  const [query, setQuery] = useState("");
  const [sortCol, setSortCol] = useState<SortCol>("completion");
  const [sortDir, setSortDir] = useState<SortDir>(preview?.initialTab === "completed" ? "desc" : "asc");
  const [filters, setFilters] = useState<Set<string>>(new Set());
  const [selectedId, setSelectedId] = useState<string | null>(preview?.initialFile ?? null);

  const root = useRef<HTMLElement>(null);
  const [wide, setWide] = useState(false);
  const [collapsed, setCollapsed] = useState(!!preview?.collapsed);
  const [busy, setBusy] = useState(false);
  useLayoutEffect(() => {
    const node = root.current;
    if (!node) return;
    const observe = new ResizeObserver(([entry]) => {
      const fits = entry.contentRect.width >= 1260;
      if (!fits && node.querySelector(".fgc-dock")) setSelectedId(null);
      setWide(fits);
    });
    observe.observe(node);
    return () => observe.disconnect();
  }, [!!overview]);
  const closeDetails = useCallback(() => {
    if (wide) setCollapsed(true);
    else setSelectedId(null);
  }, [wide]);

  function switchTab(next: Tab) {
    setTab(next);
    setSelectedId(null);
    setFilters(new Set());
    setQuery("");
    setSortCol("completion");
    setSortDir(next === "completed" ? "desc" : "asc");
  }
  function handleSort(col: SortCol) {
    if (col === sortCol) setSortDir((d) => (d === "asc" ? "desc" : "asc"));
    else { setSortCol(col); setSortDir(col === "price" || col === "fee" || (col === "completion" && tab === "completed") ? "desc" : "asc"); }
    if (!overview) setSelectedId(null);
  }
  function toggleFilter(key: string) {
    setFilters((prev) => { const n = new Set(prev); if (n.has(key)) n.delete(key); else n.add(key); return n; });
    if (!overview) setSelectedId(null);
  }

  const agencies = overview?.feeAudience === "business" ? [...new Map([...active, ...completed].flatMap(row => row.agencyKey && row.agencyName ? [[row.agencyKey, row.agencyName] as const] : [])).entries()].sort((a, b) => a[1].localeCompare(b[1])) : [];
  const agencyFilter = agencies.some(([key]) => key === agency) ? agency : "";
  const q = query.trim().toLowerCase();
  const dir = sortDir === "asc" ? 1 : -1;
  // One comparator for both tabs (completed rows carry the same sortable fields).
  type Sortable = { propertyAddress: string; purchasePrice: number | null; exchangedAtIso: string | null; completionDateIso: string | null; agentFeeAmount?: number | null; agentFeePercent?: number | null };
  function compare(a: Sortable, b: Sortable): number {
    if (sortCol === "property") return a.propertyAddress.localeCompare(b.propertyAddress) * dir;
    if (sortCol === "price") return ((a.purchasePrice ?? 0) - (b.purchasePrice ?? 0)) * dir;
    if (sortCol === "fee") {
      const fv = (r: Sortable) => feeAmountPence({ agentFeeAmount: r.agentFeeAmount ?? null, agentFeePercent: r.agentFeePercent ?? null, purchasePrice: r.purchasePrice }) ?? -1;
      return (fv(a) - fv(b)) * dir;
    }
    const av = sortCol === "exchanged" ? a.exchangedAtIso : a.completionDateIso;
    const bv = sortCol === "exchanged" ? b.exchangedAtIso : b.completionDateIso;
    if (!av && !bv) return 0; if (!av) return 1; if (!bv) return -1; // undated always last
    return (new Date(av).getTime() - new Date(bv).getTime()) * dir;
  }

  const activeRows = useMemo(() => {
    let rows = active;
    if (overview && queue !== "all") rows = rows.filter(row => {
      if (queue === "undated") return !row.completionDateIso;
      if (queue.startsWith("date:")) return !!row.completionDateIso && toUKDateStr(row.completionDateIso) === queue.slice(5);
      const relative = completionStatus(row.completionDateIso, overview.today).rel;
      return queue === "today" ? relative === 0 : relative != null && relative < 0;
    });
    if (agencyFilter) rows = rows.filter(row => row.agencyKey === agencyFilter);
    if (filters.has("overdue")) rows = rows.filter((f) => { const r = completionStatus(f.completionDateIso, overview?.today).rel; return r != null && r < 0; });
    if (filters.has("tomorrow")) rows = rows.filter((f) => completionStatus(f.completionDateIso, overview?.today).rel === 1);
    if (filters.has("next7")) rows = rows.filter((f) => { const r = completionStatus(f.completionDateIso, overview?.today).rel; return r != null && r >= 0 && r <= 7; });
    if (filters.has("chain")) rows = rows.filter((f) => (f.chainSize ?? 1) > 1);
    if (filters.has("no_sol")) rows = rows.filter((f) => !f.vendorSolicitorName || !f.purchaserSolicitorName);
    if (filters.has("funds")) rows = rows.filter((f) => !(f.completionFundsSent === true || f.fundsInPlace === "yes"));
    if (filters.has("offer_risk")) rows = rows.filter((f) => !!f.mortgageOfferExpiryIso && !!f.completionDateIso && new Date(f.mortgageOfferExpiryIso).setHours(0, 0, 0, 0) < new Date(f.completionDateIso).setHours(0, 0, 0, 0));
    if (filters.has("no_fee")) rows = rows.filter((f) => !!f.internal && f.agentFeeAmount == null);
    if (q) rows = rows.filter((f) => f.propertyAddress.toLowerCase().includes(q));
    return [...rows].sort(compare);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, filters, q, sortCol, sortDir, overview?.today, queue, agencyFilter]);

  const completedRows = useMemo(() => {
    let rows = completed;
    if (agencyFilter) rows = rows.filter(row => row.agencyKey === agencyFilter);
    if (q) rows = rows.filter((f) => f.propertyAddress.toLowerCase().includes(q));
    return [...rows].sort(compare);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [completed, q, sortCol, sortDir, agencyFilter]);

  const orderedIds = tab === "active" ? activeRows.map((f) => f.id) : completedRows.map((f) => f.id);
  const docked = wide && !collapsed && orderedIds.length > 0;
  const visibleId = selectedId && orderedIds.includes(selectedId) ? selectedId : docked ? orderedIds[0] : null;
  const selIndex = visibleId && (!wide || docked) ? orderedIds.indexOf(visibleId) : -1;
  useLayoutEffect(() => {
    if (overview && visibleId !== selectedId) setSelectedId(visibleId);
  }, [overview, visibleId, selectedId]);
  const panelOpen = selIndex >= 0;

  const selectedActive = panelOpen && tab === "active" ? activeRows.find((f) => f.id === visibleId) ?? null : null;
  const selectedCompleted = panelOpen && tab === "completed" ? completedRows.find((f) => f.id === visibleId) ?? null : null;
  const panelFile: CompletionFileRow | null = selectedActive
    ? selectedActive
    : selectedCompleted
      ? {
          id: selectedCompleted.id, propertyAddress: selectedCompleted.propertyAddress,
          purchasePrice: selectedCompleted.purchasePrice, agentFeeAmount: selectedCompleted.agentFeeAmount,
          agentFeePercent: selectedCompleted.agentFeePercent, agentFeeIsVatInclusive: selectedCompleted.agentFeeIsVatInclusive, purchasers: selectedCompleted.purchasers,
          assignedUserName: selectedCompleted.assignedUserName ?? null, assignedUserImage: selectedCompleted.assignedUserImage ?? null,
          agentUserName: selectedCompleted.agentUserName ?? null, agentUserImage: selectedCompleted.agentUserImage ?? null,
          exchangedAtIso: selectedCompleted.exchangedAtIso,
          completionDateIso: selectedCompleted.completionDateIso,
          vendorSolicitorName: selectedCompleted.vendorSolicitorName, purchaserSolicitorName: selectedCompleted.purchaserSolicitorName,
          instructedAtIso: selectedCompleted.instructedAtIso,
          agencyName: selectedCompleted.agencyName ?? null, photoUrl: selectedCompleted.photoUrl, internal, hideFeeEdit,
        }
      : null;

  const activeFilters = COMPLETION_FILTERS.filter((f) => !f.internalOnly || internal);
  const filterCount = filters.size;
  const completionLabel = tab === "completed" ? "Completed" : "Completion";
  const rows = tab === "active" ? activeRows : completedRows;
  const emptyFiltered = tab === "active" && active.length > 0 && activeRows.length === 0 && filterCount > 0;
  const emptySearch = !!q && rows.length === 0;

  if (overview) {
    return (
      <section ref={root} className="fgc-root" aria-label="Completions workspace">
        <h1 className="sr-only">Completions</h1>
        {!preview?.collectionOnly && <CompletionOverview data={overview} schedule={active} tab={tab} queue={queue} onQueue={value => { setQueue(value); if (tab !== "active") switchTab("active"); }} />}
        {!preview?.collectionOnly && tab === "active" && todayFiles.length > 0 && (() => {
          // 3.2: the same-day actions honour the workspace's agency + search filters,
          // so a multi-agency view never shows another agency's completions here.
          const todayShown = todayFiles.filter(f =>
            (!agencyFilter || f.agencyKey === agencyFilter) &&
            (!q || f.propertyAddress.toLowerCase().includes(q) || f.purchasers.some(p => p.toLowerCase().includes(q))));
          const narrowed = todayShown.length !== todayFiles.length;
          return (
          <details className="fgc-today-detail" open>
            <summary>Same-day checks and actions ({todayShown.length}{narrowed ? ` of ${todayFiles.length}` : ""})</summary>
            {todayShown.length === 0
              ? <p className="fgc-today-none" style={{ fontSize: 12.5, color: "var(--agent-text-muted)", padding: "4px 2px 2px" }}>None of today&rsquo;s completions match the current filter.</p>
              : <CompletingTodayCard files={todayShown} futureGlass preview={preview?.complete} />}
          </details>
          ); })()}
        <CompletionCollection
          tab={tab} feeLabel={overview.feeAudience === "agency" ? "Commission" : "Agency commission"} onTab={switchTab} counts={{ active: active.length, completed: completedTotal ?? completed.length }}
          query={query} onQuery={setQuery} agencies={agencies} agency={agencyFilter} onAgency={setAgency} queueFiltered={tab === "active" && queue !== "all"} clearQueue={() => setQueue("all")}
          filters={activeFilters.map(filter => ({ ...filter, checked: filters.has(filter.key) }))}
          filterCount={filterCount} onFilter={toggleFilter} onClear={() => setFilters(new Set())}
          sort={sortCol} direction={sortDir} onSort={handleSort}
          rows={rows.map(row => {
            const status = completionStatus(row.completionDateIso, overview.today);
            // audit 4: surface only genuine exceptions on the row (not a "Ready" badge on every file).
            const exceptions: string[] = [];
            if (tab === "active") {
              const r = row as CompletionFileRow; // active rows are always CompletionFileRow
              if (r.mortgageOfferExpiryIso && r.completionDateIso && r.mortgageOfferExpiryIso.slice(0, 10) < r.completionDateIso.slice(0, 10)) exceptions.push("Offer expires before completion");
              if (!r.vendorSolicitorName || !r.purchaserSolicitorName) exceptions.push(!r.vendorSolicitorName && !r.purchaserSolicitorName ? "Both solicitors missing" : !r.vendorSolicitorName ? "Seller's solicitor missing" : "Buyer's solicitor missing");
              if (internal && !(r.completionFundsSent === true || r.fundsInPlace === "yes")) exceptions.push("Funds not confirmed");
            }
            return {
              ...row,
              people: toRowPeople(row.agentUserName, row.agentUserImage, row.agentUserJobTitle, row.assignedUserName, row.assignedUserImage, row.assignedUserJobTitle),
              status: { label: status.label, tone: status.rel === 0 ? "today" : status.rel != null && status.rel < 0 ? "overdue" : "neutral" },
              readiness: exceptions.length ? { count: exceptions.length, first: exceptions[0], all: exceptions } : null,
              fee: <CompletedFeeCell row={row} internal={internal} futureGlass hideEdit={hideFeeEdit || ("hideFeeEdit" in row && !!row.hideFeeEdit)} previewFee={preview?.saveFee} />,
            };
          })}
          selected={panelOpen ? visibleId : null} business={overview.feeAudience !== "agency"} docked={docked}
          onSelect={id => { if (!busy) { setSelectedId(id); setCollapsed(false); } }}
          expand={wide && collapsed && rows.length ? () => setCollapsed(false) : undefined}
          detail={<CompletionDetailPanel docked={wide} onSaving={setBusy}
          onCompleted={wide ? () => setSelectedId(orderedIds[selIndex + 1] ?? orderedIds[selIndex - 1] ?? null) : undefined}
          file={panelFile} open={panelOpen} completed={tab === "completed"} basePath={basePath}
          onClose={closeDetails}
          onPrev={() => setSelectedId(orderedIds[selIndex - 1] ?? null)}
          onNext={() => setSelectedId(orderedIds[selIndex + 1] ?? null)}
          hasPrev={selIndex > 0} hasNext={selIndex >= 0 && selIndex < orderedIds.length - 1}
          futureGlass feeLabel={overview.feeLabel} ukToday={overview.today} preview={preview?.complete} previewDate={preview?.saveDate} previewFee={preview?.saveFee} fixtureContacts={visibleId ? preview?.contacts?.[visibleId] : undefined}
        />} />
      </section>
    );
  }

  const countPill = (isActive: boolean, n: number) => (
    <span style={{ fontSize: 10, fontWeight: 500, padding: "1px 7px", borderRadius: 99, marginLeft: 6,
      background: isActive ? "rgba(var(--agent-coral-rgb), 0.12)" : "rgba(0,0,0,0.06)",
      color: isActive ? "var(--agent-coral-deep)" : "var(--agent-text-muted)" }}>{n}</span>
  );

  return (
    <div className="cw-root">
      <div className={`cw-main${panelOpen ? " cw-main--preview" : ""}`}>
        {/* Search + tabs bar — the All-Files family (.tl-* + .agent-tab) */}
        <GlassCard glassId="completions-search" label="Completions · Search & tabs" defaultVariant="v25" style={{ borderRadius: "var(--agent-radius-xl)", overflow: "hidden" }}>
          <div className="tl-card-search tl-search-row">
            <div className="tl-search-input" style={{ flex: 1 }}>
              <svg style={{ position: "absolute", left: 12, top: "50%", transform: "translateY(-50%)", width: 14, height: 14, color: "var(--agent-text-muted)", pointerEvents: "none" }} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M21 21l-4.35-4.35M17 11A6 6 0 1 1 5 11a6 6 0 0 1 12 0z" />
              </svg>
              <input type="text" value={query} onChange={(e) => { setQuery(e.target.value); setSelectedId(null); }} placeholder="Search completions by address…" className="agent-input agent-input-sm" style={{ width: "100%", paddingLeft: 34, paddingRight: 34, fontSize: 13 }} />
              {query && <button onClick={() => setQuery("")} className="agent-icon-btn agent-icon-btn-sm" style={{ position: "absolute", right: 6, top: "50%", transform: "translateY(-50%)" }} aria-label="Clear search">×</button>}
            </div>
            {tab === "active" && (
              <Popover
                preset="popover"
                width={220}
                placement="bottom-end"
                trigger={
                  <button type="button" className={`cw-ctl${filterCount > 0 ? " cw-ctl--on" : ""}`}>
                    <Funnel size={14} weight={filterCount > 0 ? "fill" : "regular"} /> Filters
                    {filterCount > 0 && <span className="cw-ctl-badge">{filterCount}</span>}
                  </button>
                }
              >
                {() => (
                  <div className="cw-menu">
                    <div className="cw-menu-head">
                      <span>Filter completions</span>
                      {filterCount > 0 && <button type="button" className="cw-menu-clear" onClick={() => { setFilters(new Set()); setSelectedId(null); }}>Clear</button>}
                    </div>
                    {activeFilters.map((f) => (
                      <button key={f.key} type="button" className="cw-menu-check" onClick={() => toggleFilter(f.key)}>
                        <span className={`cw-check${filters.has(f.key) ? " on" : ""}`}>{filters.has(f.key) && <Check size={12} weight="bold" />}</span>
                        {f.label}
                      </button>
                    ))}
                    <p className="cw-menu-foot">Nothing ticked shows every active file.</p>
                  </div>
                )}
              </Popover>
            )}
          </div>

          <div className="tl-card-tabs">
            <div className="agent-tab-bar agent-tab-bar-static tl-bar-row">
              <div className="tl-bar-tabs">
                <button type="button" onClick={() => switchTab("active")} className="agent-tab" aria-selected={tab === "active" || undefined} style={{ background: "none", border: "none", cursor: "pointer" }}>
                  Active {countPill(tab === "active", active.length)}
                </button>
                <button type="button" onClick={() => switchTab("completed")} className="agent-tab" aria-selected={tab === "completed" || undefined} style={{ background: "none", border: "none", cursor: "pointer" }}>
                  Completed {countPill(tab === "completed", completed.length)}
                </button>
              </div>
            </div>
          </div>
        </GlassCard>

        {/* List */}
        <GlassCard glassId="completions-workspace-list" label="Completions · list" defaultVariant="v05" style={{ borderRadius: "var(--agent-radius-xl)", overflow: "hidden" }}>
          {rows.length === 0 ? (
            <div className="cw-empty">
              <ClockCountdown size={30} weight="regular" style={{ color: "var(--agent-text-muted)", opacity: 0.5 }} />
              <p className="cw-empty-title">
                {emptyFiltered ? "No files match these filters"
                  : emptySearch ? "No completions match your search"
                  : tab === "active" ? "Nothing heading to completion"
                  : "No completed files yet"}
              </p>
              <p className="cw-empty-sub">
                {emptyFiltered ? "Try clearing a filter to see more."
                  : emptySearch ? "Try a different address."
                  : tab === "active" ? "Files appear here once they exchange."
                  : "Completed sales will be archived here."}
              </p>
              {emptyFiltered && <button type="button" className="cw-empty-clear" onClick={() => setFilters(new Set())}>Clear filters</button>}
              {emptySearch && <button type="button" className="cw-empty-clear" onClick={() => setQuery("")}>Clear search</button>}
            </div>
          ) : (
            <>
              {/* Column headers — titles live here once, not on every row. */}
              <div className="cw-head">
                <button type="button" className="cw-head-cell cw-head-prop" onClick={() => handleSort("property")}>Property<SortChevron active={sortCol === "property"} dir={sortDir} /></button>
                <button type="button" className="cw-head-cell" onClick={() => handleSort("price")}>Price<SortChevron active={sortCol === "price"} dir={sortDir} /></button>
                <button type="button" className="cw-head-cell" onClick={() => handleSort("exchanged")}>Exchanged<SortChevron active={sortCol === "exchanged"} dir={sortDir} /></button>
                <button type="button" className="cw-head-cell" onClick={() => handleSort("completion")}>{completionLabel}<SortChevron active={sortCol === "completion"} dir={sortDir} /></button>
                {tab === "completed"
                  ? <button type="button" className="cw-head-cell cw-head-status" onClick={() => handleSort("fee")}>Fee<SortChevron active={sortCol === "fee"} dir={sortDir} /></button>
                  : <span className="cw-head-cell cw-head-status">Status</span>}
              </div>
              <div className="cw-list">
                {tab === "active"
                  ? activeRows.map((f) => {
                      const st = completionStatus(f.completionDateIso);
                      return (
                        <Row key={f.id} id={f.id} photoUrl={f.photoUrl} address={f.propertyAddress}
                          priceStr={money(f.purchasePrice)} exchangedIso={f.exchangedAtIso} completionIso={f.completionDateIso} completionLabel={completionLabel}
                          people={toRowPeople(f.agentUserName, f.agentUserImage, f.agentUserJobTitle, f.assignedUserName, f.assignedUserImage, f.assignedUserJobTitle)}
                          trailing={<span className="cw-status" style={{ color: st.color }}>{st.label}</span>}
                          selected={selectedId === f.id} onSelect={() => setSelectedId((cur) => (cur === f.id ? null : f.id))} />
                      );
                    })
                  : completedRows.map((f) => (
                      <Row key={f.id} id={f.id} photoUrl={f.photoUrl} address={f.propertyAddress}
                        priceStr={money(f.purchasePrice)} exchangedIso={f.exchangedAtIso} completionIso={f.completionDateIso} completionLabel={completionLabel}
                        people={toRowPeople(f.agentUserName, f.agentUserImage, f.agentUserJobTitle, f.assignedUserName, f.assignedUserImage, f.assignedUserJobTitle)}
                        trailing={<CompletedFeeCell row={f} internal={internal} />}
                        selected={selectedId === f.id} onSelect={() => setSelectedId((cur) => (cur === f.id ? null : f.id))} />
                    ))}
              </div>
            </>
          )}
        </GlassCard>
      </div>

      <CompletionDetailPanel
        file={panelFile}
        open={panelOpen}
        completed={tab === "completed"}
        basePath={basePath}
        onClose={() => setSelectedId(null)}
        onPrev={() => { if (selIndex > 0) setSelectedId(orderedIds[selIndex - 1]); }}
        onNext={() => { if (selIndex >= 0 && selIndex < orderedIds.length - 1) setSelectedId(orderedIds[selIndex + 1]); }}
        hasPrev={selIndex > 0}
        hasNext={selIndex >= 0 && selIndex < orderedIds.length - 1}
      />

      <style>{CW_CSS}</style>
    </div>
  );
}

const CW_CSS = `
.cw-root{ display:flex; flex-direction:column; }
.cw-main{ display:flex; flex-direction:column; gap:14px; transition:margin-right .3s cubic-bezier(.22,1,.36,1); }
@media (min-width:1024px){ .cw-main--preview{ margin-right:556px; } }

/* Filters control (lives in the search row) */
.cw-ctl{ display:inline-flex; align-items:center; gap:7px; height:34px; padding:0 12px; border-radius:10px; cursor:pointer; font-family:inherit;
  font-size:12.5px; font-weight:600; color:var(--agent-text-secondary); border:1px solid var(--agent-border-default); background:var(--agent-surface-elevated,#fff);
  transition:border-color .15s, color .15s, background .15s; flex-shrink:0; }
.cw-ctl:hover{ border-color:var(--agent-border-strong); color:var(--agent-text-primary); }
.cw-ctl--on{ border-color:var(--agent-coral); color:var(--agent-coral-deep); }
.cw-ctl-badge{ display:inline-flex; align-items:center; justify-content:center; min-width:16px; height:16px; padding:0 4px; border-radius:999px;
  font-size:10.5px; font-weight:700; background:var(--agent-coral-deep); color:#fff; }

/* Filter menu */
.cw-menu{ display:flex; flex-direction:column; gap:1px; }
.cw-menu-head{ display:flex; align-items:center; justify-content:space-between; padding:2px 8px 8px; font-size:11px; font-weight:700;
  text-transform:uppercase; letter-spacing:0.04em; color:var(--agent-text-muted); }
.cw-menu-clear{ border:none; background:none; cursor:pointer; font-family:inherit; font-size:11.5px; font-weight:700; color:var(--agent-coral-deep); text-transform:none; letter-spacing:0; }
.cw-menu-check{ display:flex; align-items:center; gap:10px; height:34px; padding:0 8px; border-radius:8px; border:none; background:none; cursor:pointer;
  font-family:inherit; font-size:13px; font-weight:500; color:var(--agent-text-secondary); text-align:left; }
.cw-menu-check:hover{ background:var(--agent-hover-tint); color:var(--agent-text-primary); }
.cw-check{ width:17px; height:17px; border-radius:5px; border:1.5px solid var(--agent-border-strong); display:inline-flex; align-items:center; justify-content:center; color:#fff; flex-shrink:0; }
.cw-check.on{ background:var(--agent-coral-deep); border-color:var(--agent-coral-deep); }
.cw-menu-foot{ margin:7px 4px 1px; font-size:10.5px; color:var(--agent-text-muted); line-height:1.4; }

/* Column headers — same grid as the rows so they line up (labels live here). */
.cw-head{ display:grid; grid-template-columns:44px minmax(0,1.7fr) minmax(74px,0.7fr) minmax(96px,0.9fr) minmax(96px,0.9fr) minmax(104px,auto);
  gap:14px; align-items:center; padding:10px 16px; background:rgba(var(--agent-shadow-rgb),0.04); border-bottom:0.5px solid var(--agent-border-subtle); }
.cw-head-cell{ display:inline-flex; align-items:center; gap:3px; font-size:11px; font-weight:600; text-transform:uppercase; letter-spacing:0.04em;
  color:var(--agent-text-muted); background:none; border:none; padding:0; font-family:inherit; }
.cw-head-prop{ grid-column:1 / 3; }
button.cw-head-cell{ cursor:pointer; transition:color .15s; }
button.cw-head-cell:hover{ color:var(--agent-text-secondary); }
.cw-head-status{ justify-self:end; }
.cw-chev{ display:inline-flex; flex-direction:column; gap:1px; opacity:0; transition:opacity .15s; color:var(--agent-text-secondary); }
button.cw-head-cell:hover .cw-chev{ opacity:0.55; }
.cw-chev.on{ opacity:1; }
.cw-chev svg{ fill:currentColor; display:block; }

/* Rows */
.cw-list{ display:flex; flex-direction:column; }
.cw-row{ display:grid; grid-template-columns:44px minmax(0,1.7fr) minmax(74px,0.7fr) minmax(96px,0.9fr) minmax(96px,0.9fr) minmax(104px,auto);
  align-items:center; gap:14px; padding:11px 16px; cursor:pointer; position:relative; outline:none;
  border-bottom:0.5px solid var(--agent-border-subtle); }
.cw-row:last-child{ border-bottom:none; }
.cw-row:focus-visible{ outline:2px solid var(--agent-coral); outline-offset:-2px; border-radius:10px; }
.cw-row--selected{ background:var(--agent-surface-nested, rgba(15,23,42,0.06)); box-shadow:inset 3px 0 0 var(--agent-border-strong, rgba(15,23,42,0.22)); }
.cw-row--selected:hover{ background:var(--agent-surface-nested, rgba(15,23,42,0.06)); }
.cw-thumb{ display:flex; }
.cw-id{ display:flex; flex-direction:row; align-items:center; gap:8px; min-width:0; }
.cw-id-main{ display:flex; flex-direction:column; min-width:0; line-height:1.25; flex:1 1 auto; }
.cw-addr{ font-size:14px; font-weight:600; color:var(--agent-text-primary); overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
.cw-row:hover .cw-addr{ color:var(--agent-coral-deep); }
.cw-town{ font-size:11.5px; color:var(--agent-text-muted); overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
.cw-price{ font-size:13.5px; font-weight:700; color:var(--agent-text-primary); font-variant-numeric:tabular-nums; white-space:nowrap; }
.cw-cell{ display:flex; flex-direction:column; min-width:0; line-height:1.2; }
.cw-cell-lab{ display:none; }
.cw-cell-val{ font-size:12.5px; font-weight:500; color:var(--agent-text-secondary); white-space:nowrap; }
.cw-trail{ justify-self:end; display:flex; align-items:center; justify-content:flex-end; min-width:0; }
.cw-status{ font-size:12.5px; font-weight:700; white-space:nowrap; font-variant-numeric:tabular-nums; }
.cw-fee{ font-size:13.5px; font-weight:700; color:var(--agent-coral-deep); font-variant-numeric:tabular-nums; white-space:nowrap; }
.cw-setfee{ font-size:12.5px; font-weight:600; color:var(--agent-coral-deep); background:none; border:none; cursor:pointer; font-family:inherit; padding:0; }
.cw-setfee:hover{ text-decoration:underline; }

/* Empty */
.cw-empty{ display:flex; flex-direction:column; align-items:center; text-align:center; gap:6px; padding:46px 24px; }
.cw-empty-title{ margin:4px 0 0; font-size:15px; font-weight:600; color:var(--agent-text-primary); }
.cw-empty-sub{ margin:0; font-size:13px; color:var(--agent-text-muted); max-width:320px; line-height:1.5; }
.cw-empty-clear{ margin-top:8px; border:1px solid var(--agent-border-default); background:var(--agent-surface-elevated,#fff); cursor:pointer;
  font-family:inherit; font-size:12.5px; font-weight:600; color:var(--agent-text-secondary); padding:7px 14px; border-radius:9px; }
.cw-empty-clear:hover{ border-color:var(--agent-coral); color:var(--agent-coral-deep); }

/* Mobile: hide the header. Line 1 = property + people (avatars top-right).
   Line 2 = Fee + Price. Line 3 = Exchanged + Completed. Two figures per row, each
   with its own inline label so nothing is unlabelled once the header is gone. */
@media (max-width:760px){
  .cw-head{ display:none; }
  .cw-row{ display:flex; flex-wrap:wrap; align-items:flex-start; column-gap:16px; row-gap:9px; padding:14px 16px; }
  .cw-thumb{ order:0; }
  .cw-id{ order:1; flex:1 1 60%; align-items:flex-start; }
  .cw-trail{ order:2; flex:1 1 40%; justify-self:auto; justify-content:flex-start; }
  .cw-price{ order:3; flex:1 1 40%; display:inline-flex; align-items:baseline; gap:5px; }
  .cw-cell{ order:4; flex:1 1 40%; flex-direction:row; align-items:baseline; gap:5px; }
  .cw-fee{ display:inline-flex; align-items:baseline; gap:5px; }
  .cw-cell-lab{ display:inline; flex-shrink:0; font-size:10px; text-transform:uppercase; letter-spacing:0.04em; color:var(--agent-text-muted); font-weight:700; }
  .cw-cell-val{ font-size:12px; }
  .cw-price, .cw-fee{ font-size:12.5px; }
}
`;

export default CompletionsWorkspace;
