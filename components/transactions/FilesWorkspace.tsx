"use client";

// All Files workspace — owns the view (Pipeline / List / Forecast / Map) and the
// smart-filter selection. Views sit on the LEFT of the bar; the Filter menu on
// the RIGHT. Filters are multi-select with hybrid logic: "Mine" narrows to your
// files (owned as agent OR assigned to you), and the problem lenses (at risk /
// gone quiet / no solicitor / stalled) OR among themselves — so "Mine + At risk
// + No solicitor" reads as "my files that are at risk or missing a solicitor".
// Nothing ticked = every active file, and the List keeps its own status tabs.
// In narrowed contexts (hub / month filter) the bar is hidden and it's list-only.

import "@/app/dev/futureglass/futureglass.css";
import "@/app/dev/components/align/hub/hub.css";
import { GlassTabs } from "@/app/dev/futureglass/liquid-glass/glass-tabs";
import { useMemo, useState, useRef, useEffect } from "react";
import { SquaresFour, Rows, ChartLineUp, MapTrifold, CaretDown } from "@phosphor-icons/react";
import { useGlassTag } from "@/lib/glass/use-glass-tag";
import type { TransactionStatus } from "@prisma/client";
import { TransactionListWithSearch } from "./TransactionListWithSearch";
import { PipelineBoard, type PipelineRow } from "./PipelineBoard";
import { FilesStatStrip } from "./FilesStatStrip";
import { FilterMenu } from "./FilterMenu";
import { Popover } from "@/components/ui/Popover";
import { ForecastView, FutureGlassForecast } from "./ForecastView";
import { MapView } from "./map/MapView";
import { riskLevelForRow } from "./TransactionRowView";
import type { FilterSection } from "./FilterMenu";
import {
  FILTER_META, PROBLEM_FILTERS, SERVICE_FILTERS,
  isOwnerKey, ownerIdOf, isProgKey, progIdOf, isAgencyKey, agencyIdOf, type FilterKey, type StaticFilterKey,
} from "./segments";
import type { DisplayStageKey } from "@/lib/milestones/display-stages";

type View = "pipeline" | "list" | "forecast" | "map";

const VIEWS: { key: View; label: string; Icon: typeof SquaresFour }[] = [
  { key: "pipeline", label: "Pipeline", Icon: SquaresFour },
  { key: "list", label: "List", Icon: Rows },
  { key: "forecast", label: "Forecast", Icon: ChartLineUp },
  { key: "map", label: "Map", Icon: MapTrifold },
];

export function FilesViewTabs({ view, onView }: { view: View; onView: (view: View) => void }) {
  return (
    <GlassTabs futureGlass size="sm" aria-label="Files view" className="fg-files-view-tabs" value={view} onValueChange={onView}
          options={VIEWS.map(({ key, label }) => ({ value: key, label }))} />
  );
}

export function FilesWorkspace({
  transactions,
  futureGlass = false,
  stageByTx,
  basePath,
  isDirector = false,
  initialStatus,
  showStatusTabs = true,
  showAgencyColumn = false,
  showAssignedToColumn = true,
  showViewSwitcher = true,
  currentUserId,
  goneQuietIds = [],
  noSolicitorIds = [],
  stalledIds = [],
  monthKey,
  monthlyTargetPence = null,
  streetViewKey = null,
}: {
  transactions: PipelineRow[];
  futureGlass?: boolean;
  stageByTx: Record<string, DisplayStageKey>;
  basePath: string;
  isDirector?: boolean;
  initialStatus?: TransactionStatus | "all";
  showStatusTabs?: boolean;
  showAgencyColumn?: boolean;
  showAssignedToColumn?: boolean;
  showViewSwitcher?: boolean;
  currentUserId: string;
  goneQuietIds?: string[];
  noSolicitorIds?: string[];
  stalledIds?: string[];
  monthKey: string; // current calendar month, "YYYY-MM"
  monthlyTargetPence?: number | null; // agency forecast target; director-editable
  streetViewKey?: string | null; // Google Maps key for Street View; null = off
}) {
  const [view, setView] = useState<View>("list");
  const [selected, setSelected] = useState<Set<FilterKey>>(new Set());
  const viewBarTag = useGlassTag("files-view-bar", "Files · view & filter bar");
  // The List reports its active status tab up (see onStatusChange) so the
  // Filter menu can count each lens against the slice on screen.
  const [listStatus, setListStatus] = useState<string>(initialStatus ?? "active");

  // Decorate each row with its board stage so the List rows can draw the
  // journey bar (active files only — stageByTx omits the rest).
  const rows = useMemo(
    () => transactions.map((t) => (stageByTx[t.id] ? { ...t, boardStage: stageByTx[t.id] } : t)),
    [transactions, stageByTx],
  );

  const quietSet = useMemo(() => new Set(goneQuietIds), [goneQuietIds]);
  const noSolSet = useMemo(() => new Set(noSolicitorIds), [noSolicitorIds]);
  const stalledSet = useMemo(() => new Set(stalledIds), [stalledIds]);

  const active = useMemo(() => rows.filter((t) => t.status === "active"), [rows]);

  // "Mine" covers both models: owned as the file's agent (director / negotiator)
  // or assigned to you (internal staff). So admin / director both see all files
  // and can tick Mine to break down to just theirs.
  const isMine = (r: PipelineRow) => r.agentUser?.id === currentUserId || r.assignedUser?.id === currentUserId;

  const hits = (r: PipelineRow, k: FilterKey): boolean => {
    if (isOwnerKey(k)) return r.agentUser?.id === ownerIdOf(k);
    if (isProgKey(k)) return r.progressionBusiness?.id === progIdOf(k);
    if (isAgencyKey(k)) return r.agency?.id === agencyIdOf(k);
    switch (k) {
      case "mine": return isMine(r);
      case "risk": return riskLevelForRow(r) === "high";
      case "quiet": return quietSet.has(r.id);
      case "nosolicitor": return noSolSet.has(r.id);
      case "stalled": return stalledSet.has(r.id);
      case "selfmanaged": return r.serviceType === "self_managed";
      case "outsourced": return r.serviceType === "outsourced";
      default: return false;
    }
  };

  // Owners present across the WHOLE book (not just active), so the owner filter
  // can reach a person who only has completed/withdrawn files. The filter still
  // applies to the current tab's rows.
  const owners = useMemo(() => {
    const seen = new Set<string>();
    const list: { id: string; name: string }[] = [];
    for (const t of rows) {
      if (t.agentUser && !seen.has(t.agentUser.id)) { seen.add(t.agentUser.id); list.push({ id: t.agentUser.id, name: t.agentUser.name }); }
    }
    return list.sort((a, b) => a.name.localeCompare(b.name));
  }, [rows]);

  // External progression companies present in the active book, for the
  // "Progressor" section. Shown only when the agency works with 2+ companies, so
  // a single-progressor (or TSP-only) agency sees no extra clutter.
  const progressors = useMemo(() => {
    const seen = new Set<string>();
    const list: { id: string; name: string }[] = [];
    for (const t of rows) {
      const b = t.progressionBusiness;
      if (b && !b.isTsp && !seen.has(b.id)) { seen.add(b.id); list.push({ id: b.id, name: b.shortName || b.name }); }
    }
    return list.sort((a, b) => a.name.localeCompare(b.name));
  }, [rows]);
  const showProgressorRows = progressors.length >= 2;

  // Client agencies present in the active book, for the "Agency" section. Shown
  // only when the book spans 2+ agencies — a progression business (or a
  // cross-agency admin) slicing its book by agency. A single agency's book is
  // all one agency, so the section never appears for them.
  const agencies = useMemo(() => {
    const seen = new Set<string>();
    const list: { id: string; name: string }[] = [];
    for (const t of rows) {
      const a = t.agency;
      if (a && !seen.has(a.id)) { seen.add(a.id); list.push({ id: a.id, name: a.name }); }
    }
    return list.sort((a, b) => a.name.localeCompare(b.name));
  }, [rows]);
  const showAgencyRows = agencies.length >= 2;

  // Owner rows: directors/admin see them whenever there's at least one owner;
  // negotiators (who see only their own files) get nothing to pick from, so hide.
  const showOwnerRows = isDirector ? owners.length > 0 : owners.length > 1;
  // Service rows: directors/admin always; others only when both kinds are present.
  const showServiceRows = isDirector
    ? active.length > 0
    : active.some((t) => t.serviceType === "self_managed") && active.some((t) => t.serviceType === "outsourced");

  const meta = (k: StaticFilterKey) => ({ key: k as FilterKey, label: FILTER_META[k].label, dot: FILTER_META[k].dot });
  const sections: FilterSection[] = useMemo(() => {
    const s: FilterSection[] = [];
    const yours = [meta("mine"), ...(showOwnerRows ? owners.map((o) => ({ key: `owner:${o.id}` as FilterKey, label: o.name })) : [])];
    s.push({ title: "Your team", items: yours });
    s.push({ title: "Needs attention", items: PROBLEM_FILTERS.map((k) => meta(k as StaticFilterKey)) });
    if (showServiceRows) s.push({ title: "Service", items: SERVICE_FILTERS.map((k) => meta(k as StaticFilterKey)) });
    if (showProgressorRows) s.push({ title: "Progressor", items: progressors.map((p) => ({ key: `prog:${p.id}` as FilterKey, label: p.name })) });
    if (showAgencyRows) s.push({ title: "Agency", items: agencies.map((a) => ({ key: `agency:${a.id}` as FilterKey, label: a.name })) });
    return s;
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [owners, showOwnerRows, showServiceRows, progressors, showProgressorRows, agencies, showAgencyRows]);

  // Sectioned matcher: rows within a section OR, sections AND. Ownership +
  // service are status-agnostic; the problem lenses only apply to the active
  // book, so ticking one scopes the workspace to active files.
  const matches = (r: PipelineRow): boolean => {
    const mineSel = selected.has("mine");
    const ownerSel = [...selected].filter(isOwnerKey);
    if (mineSel || ownerSel.length > 0) {
      const ok = (mineSel && isMine(r)) || ownerSel.some((k) => r.agentUser?.id === ownerIdOf(k));
      if (!ok) return false;
    }
    const svcSel = SERVICE_FILTERS.filter((k) => selected.has(k));
    if (svcSel.length > 0 && !svcSel.some((k) => hits(r, k))) return false;
    const progSel = [...selected].filter(isProgKey);
    if (progSel.length > 0 && !progSel.some((k) => r.progressionBusiness?.id === progIdOf(k))) return false;
    const agencySel = [...selected].filter(isAgencyKey);
    if (agencySel.length > 0 && !agencySel.some((k) => r.agency?.id === agencyIdOf(k))) return false;
    const probSel = PROBLEM_FILTERS.filter((k) => selected.has(k));
    if (probSel.length > 0) {
      if (r.status !== "active") return false;
      if (!probSel.some((k) => hits(r, k))) return false;
    }
    return true;
  };

  // Any problem lens active → the view scopes to the active book (and the list's
  // status tabs step aside — the lens is the scope).
  const hasProblemSelected = PROBLEM_FILTERS.some((k) => selected.has(k));

  // The slice the counts should reflect: when the status tabs are live, it's the
  // visible tab (so "Outsourced 3" matches what ticking it reveals on that tab);
  // when they're hidden (narrowed view, or a problem lens is on), it's the
  // active book.
  const tabsVisible = showStatusTabs && !hasProblemSelected;
  const statusRows = useMemo(() => {
    if (!tabsVisible) return active;
    if (listStatus === "all") return rows;
    return rows.filter((r) => r.status === listStatus);
  }, [rows, active, listStatus, tabsVisible]);

  // Per-filter counts. Problem lenses only apply to the active book, so they
  // count there; ownership/service apply within the visible tab, so they count
  // against that slice — keeping each badge honest to what a tick would show.
  const counts = useMemo(() => {
    const c: Record<string, number> = {};
    for (const section of sections) for (const it of section.items) {
      const set = PROBLEM_FILTERS.includes(it.key) ? active : statusRows;
      c[it.key] = set.filter((r) => hits(r, it.key)).length;
    }
    return c;
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sections, active, statusRows, quietSet, noSolSet, stalledSet, currentUserId]);

  // No filters → hand the list every row so its status tabs still span
  // active/on_hold/completed/withdrawn. Any filter → the matching subset.
  const scoped = useMemo(
    () => (selected.size === 0 ? rows : rows.filter(matches)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [rows, selected, quietSet, noSolSet, stalledSet, currentUserId],
  );

  function toggleFilter(k: FilterKey) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(k)) next.delete(k); else next.add(k);
      return next;
    });
  }

  const refined = futureGlass;
  const filterMenu = <FilterMenu sections={sections} counts={counts} selected={selected} onToggle={toggleFilter} onClear={() => setSelected(new Set())} futureGlass={refined} />;

  const list = (
    <TransactionListWithSearch
      futureGlass={futureGlass}
      filterControl={futureGlass && showViewSwitcher ? filterMenu : undefined}
      hasFilters={selected.size > 0}
      transactions={scoped}
      basePath={basePath}
      initialStatus={initialStatus}
      showStatusTabs={showStatusTabs && !hasProblemSelected}
      showAgencyColumn={showAgencyColumn}
      showAssignedToColumn={showAssignedToColumn}
      onStatusChange={setListStatus}
    />
  );

  if (!showViewSwitcher) return futureGlass ? <div className="fg-files fg-workspace-content">{list}</div> : list;

  return (
    <div className={futureGlass ? "space-y-4 fg-files fg-workspace-content" : "space-y-4"}>
      <FilesStatStrip
        futureGlass={futureGlass}
        active={active}
        goneQuietIds={quietSet}
        monthKey={monthKey}
        basePath={basePath}
        selected={selected}
        onToggle={toggleFilter}
      />

      <div className={`files-bar ${viewBarTag.className}`} {...viewBarTag.props} data-bloom>
        {/* Desktop: the four view pills. Mobile/tablet (<=900px): one compact
            "View" dropdown instead, so the bar doesn't crowd (critique #278). */}
        {refined ? <FilesViewTabs view={view} onView={setView} /> : <>
        <div className="files-views">
          {VIEWS.map(({ key, label, Icon }) => (
            <button
              key={key}
              type="button"
              className={`agent-segment-pill agent-segment-pill-sm${view === key ? " on" : ""}`}
              onClick={() => setView(key)}
            >
              {/* Icon wrapped so it can shrink/grow on small screens (critique #10):
                  only the selected view keeps its icon there. Desktop unchanged. */}
              <span className="files-view-ic"><Icon size={15} weight={view === key ? "fill" : "regular"} /></span>
              {label}
            </button>
          ))}
        </div>
        <ViewSelect value={view} onChange={setView} />
        </>}
        {(!refined || view !== "list") && filterMenu}
      </div>

      {view === "pipeline" ? (
        <PipelineBoard futureGlass={futureGlass} showAgency={showAgencyColumn} transactions={scoped} stageByTx={stageByTx} basePath={basePath} />
      ) : view === "forecast" ? (
        futureGlass
          ? <FutureGlassForecast active={scoped.filter((row) => row.status === "active")} monthKey={monthKey} basePath={basePath} monthlyTargetPence={monthlyTargetPence} canEditTarget={isDirector} showAgency={showAgencyColumn} />
          : <ForecastView active={active} monthKey={monthKey} basePath={basePath} monthlyTargetPence={monthlyTargetPence} canEditTarget={isDirector} />
      ) : view === "map" ? (
        <MapView futureGlass={futureGlass} portfolioOnly={showAgencyColumn} rows={futureGlass ? scoped : rows} basePath={basePath} streetViewKey={streetViewKey} />
      ) : (
        list
      )}
    </div>
  );
}

// Mobile/tablet view switcher (critique #278): one compact button showing the
// current view, opening the four choices — replaces the four pills under 900px
// so the bar stays clean. Hidden above 900px (the pills take over) via CSS.
function ViewSelect({ value, onChange }: { value: View; onChange: (v: View) => void }) {
  const current = VIEWS.find((v) => v.key === value) ?? VIEWS[0];
  const CurrentIcon = current.Icon;

  return (
    <div className="files-view-select">
      <Popover
        preset="menu"
        placement="bottom-start"
        trigger={
          <button
            type="button"
            className="agent-segment-pill agent-segment-pill-sm on files-view-select-btn"
            aria-haspopup="menu"
          >
            <span className="files-view-ic"><CurrentIcon size={15} weight="fill" /></span>
            {current.label}
            <CaretDown size={12} weight="bold" style={{ marginLeft: 2, opacity: 0.7 }} />
          </button>
        }
      >
        {(close) => VIEWS.map(({ key, label, Icon }) => (
          <button
            key={key}
            type="button"
            role="menuitemradio"
            aria-checked={value === key}
            className={`files-view-mi${value === key ? " on" : ""}`}
            onClick={() => { onChange(key); close(); }}
          >
            <Icon size={15} weight={value === key ? "fill" : "regular"} />
            {label}
          </button>
        ))}
      </Popover>
    </div>
  );
}
