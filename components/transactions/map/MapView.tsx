"use client";

// All Files → Map view (Phases 1–4). Orchestrates:
//   • data — turns the book into map files (status + postcode + date), groups
//     into postcode-district "patches" (lib/services/map-data.ts).
//   • geocoding — postcode → centroid via postcodes.io, client-side + cached
//     (lib/geo/geocode.ts). Patch bubbles sit at the mean of their members'
//     centroids; each sale pins at its postcode centroid (jittered so duplicates
//     don't stack).
//   • market share — fetches Land Registry registered-sale counts per outcode
//     from /api/area-sales, so a patch can show "you did N of M" (Phase 3).
//   • the map — the MapLibre canvas, loaded client-only via next/dynamic.
//   • Street View — a pin opens the property in Google Street View when a key
//     is configured (Phase 4); otherwise that control is simply absent.

import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import dynamic from "next/dynamic";
import Link from "next/link";
import { GlassTabs } from "@/app/dev/futureglass/liquid-glass/glass-tabs";
import { AnimatedNumber } from "@/components/ui/AnimatedNumber";
import { PropertyThumb } from "@/components/ui/PropertyThumb";
import { AvatarIdentity } from "@/components/ui/AvatarIdentity";
import { SelectableList } from "@/components/ui/SelectableList";
import { GlassDrawer } from "@/components/ui/GlassDrawer";
import { EmptyState } from "@/components/arc/empty-state/empty-state";
import { DISPLAY_STAGES } from "@/lib/milestones/display-stages";
import { riskLevelForRow } from "../TransactionRowView";
import { buttonClasses } from "@/components/arc/button/button";
import { StageBar } from "@/components/ui/StageBar";
import { X, MapPin } from "@phosphor-icons/react";
import { usePortalTheme } from "@/lib/agent/use-portal-theme";
import { useGlassTag } from "@/lib/glass/use-glass-tag";
import { GlassCard } from "@/components/glass/GlassCard";
import { fileFeePence, type PipelineRow } from "../PipelineBoard";
import { gbpCompact, gbpFull } from "../money";
import { toMapFile, groupByOutcode, type PatchOutcode } from "@/lib/services/map-data";
import { geocodePostcodes, type LatLng } from "@/lib/geo/geocode";
import type { MapPatch, MapSale } from "./PropertyMap";

const PropertyMap = dynamic(() => import("./PropertyMap").then((m) => m.PropertyMap), {
  ssr: false,
  loading: () => <div className="map-loading">Loading map…</div>,
});

type Shade = "sales" | "value" | "share" | "gaps";
type StatusFilter = "both" | "agreed" | "completed";

const MONTH_MS = 30.44 * 24 * 60 * 60 * 1000;

// Deterministic ±~90m jitter so sales sharing a postcode don't stack exactly.
function jitter(id: string): [number, number] {
  let h = 0;
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) | 0;
  const a = (Math.abs(h) % 1000) / 1000;
  const b = (Math.abs(h >> 10) % 1000) / 1000;
  return [(a - 0.5) * 0.0016, (b - 0.5) * 0.0016];
}

export function MapView({
  rows,
  basePath,
  streetViewKey = null,
  futureGlass = false,
  portfolioOnly = false,
}: {
  rows: PipelineRow[];
  basePath: string;
  streetViewKey?: string | null;
  futureGlass?: boolean;
  portfolioOnly?: boolean;
}) {
  // Dark mode is the app-wide night toggle (isNight), NOT `theme` — `theme` is
  // the agent PALETTE name (sunset/coastal/…), which is never "dark", so the map
  // was stuck light in dark mode (critique #294). `theme` is still used below to
  // stamp the Street View modal's agent-palette tokens.
  const { theme, isNight } = usePortalTheme();
  const mapTheme = isNight ? "dark" : "light";

  const [shade, setShade] = useState<Shade>("sales");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("both");
  const [months, setMonths] = useState<number | null>(12); // null = all time
  const [mode, setMode] = useState<"heat" | "pins">("heat");
  const [selected, setSelected] = useState<string | null>(null);
  const toolbarTag = useGlassTag("files-map-toolbar", "Files · map toolbar");
  const [inspectId, setInspectId] = useState<string | null>(null);
  const [geocoding, setGeocoding] = useState(true);
  const [mapError, setMapError] = useState(false);
  const marketComparable = !futureGlass || (!portfolioOnly && months !== null);
  const effectiveShade = marketComparable || (shade !== "share" && shade !== "gaps") ? shade : "sales";
  const [geo, setGeo] = useState<Record<string, LatLng>>({});
  const [market, setMarket] = useState<Record<string, number | null>>({});
  const [marketLoading, setMarketLoading] = useState(false);
  const [selectedSale, setSelectedSale] = useState<{ id: string; address: string; lat: number; lng: number } | null>(null);
  // Street View overlay fade-out: `closing` plays the exit, then a timer
  // unmounts (robust under prefers-reduced-motion, where animationend never
  // fires). The timer is cancelled if a new pin opens mid-fade.
  const [closing, setClosing] = useState(false);
  const closeTimer = useRef<number | null>(null);
  useEffect(() => () => { if (closeTimer.current) window.clearTimeout(closeTimer.current); }, []);

  function closeStreetView() {
    setClosing(true);
    if (closeTimer.current) window.clearTimeout(closeTimer.current);
    closeTimer.current = window.setTimeout(() => {
      setSelectedSale(null);
      setClosing(false);
      closeTimer.current = null;
    }, 200);
  }

  // Raw file rows → map files (all statuses; withdrawn is filtered later).
  const mapFiles = useMemo(
    () =>
      rows.map((r) =>
        toMapFile({
          id: r.id,
          propertyAddress: r.propertyAddress,
          status: r.status,
          feePence: fileFeePence(r),
          completionDate: r.completionDate ?? null,
          expectedExchangeDate: r.expectedExchangeDate,
          createdAt: r.createdAt,
        }),
      ),
    [rows],
  );

  // Geocode every postcode we see, once (cached in localStorage thereafter).
  useEffect(() => {
    const pcs = Array.from(new Set(mapFiles.map((f) => f.postcode).filter((p): p is string => !!p)));
    if (!pcs.length) { setGeocoding(false); return; }
    if (futureGlass) setGeocoding(true);
    let cancelled = false;
    geocodePostcodes(pcs).then((g) => { if (!cancelled) { setGeo(g); setGeocoding(false); } });
    return () => { cancelled = true; };
  }, [mapFiles, futureGlass]);

  // Status + time filter.
  const filtered = useMemo(() => {
    const cutoff = months != null ? Date.now() - months * MONTH_MS : null;
    return mapFiles.filter((f) => {
      if (f.status === "withdrawn") return false;
      if (statusFilter === "agreed" && f.status !== "agreed") return false;
      if (statusFilter === "completed" && f.status !== "completed") return false;
      if (cutoff != null && f.dateMs != null && f.dateMs < cutoff) return false;
      return true;
    });
  }, [mapFiles, statusFilter, months]);

  const patches = useMemo(() => groupByOutcode(filtered), [filtered]);
  const outcodeKey = patches.map((p) => p.outcode).join(",");

  // Your completed sales per district over the period — the share numerator.
  // Kept independent of the Agreed/Completed toggle: market share is inherently
  // "your completed vs the market's completed", so it shouldn't drop to 0 just
  // because you're looking at the Agreed lens.
  const completedByOutcode = useMemo(() => {
    const cutoff = months != null ? Date.now() - months * MONTH_MS : null;
    const m: Record<string, number> = {};
    for (const f of mapFiles) {
      if (f.status !== "completed" || !f.outcode) continue;
      if (cutoff != null && f.dateMs != null && f.dateMs < cutoff) continue;
      m[f.outcode] = (m[f.outcode] ?? 0) + 1;
    }
    return m;
  }, [mapFiles, months]);

  // Land Registry market size for the visible outcodes (top 20). Fills the
  // share bars; failures degrade to "no market data" (null).
  useEffect(() => {
    const top = marketComparable ? patches.slice(0, 20).map((p) => p.outcode) : [];
    if (!top.length) { setMarket({}); setMarketLoading(false); return; }
    let cancelled = false;
    setMarketLoading(true);
    if (futureGlass) setMarket({});
    fetch(`/api/area-sales?outcodes=${encodeURIComponent(top.join(","))}&months=${months ?? 12}`)
      .then((r) => r.json())
      .then((j) => { if (!cancelled) setMarket(j.sales ?? {}); })
      .catch(() => {})
      .finally(() => { if (!cancelled) setMarketLoading(false); });
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [outcodeKey, months, marketComparable, futureGlass]);

  // Outcodes actually in the current market fetch (top 20) — only these get a
  // loading shimmer; rows beyond the fetch window keep the plain "—".
  const marketRequested = useMemo(
    () => new Set(patches.slice(0, 20).map((p) => p.outcode)),
    [patches],
  );

  // Patches enriched with a centroid (mean of members' geocodes) + share.
  const placedPatches = useMemo(() => {
    const out: (MapPatch & { agreedCount: number; completedCount: number })[] = [];
    for (const p of patches) {
      const pts = p.files.map((f) => (f.postcode ? geo[f.postcode] : undefined)).filter((v): v is LatLng => !!v);
      if (!pts.length) continue;
      const lat = pts.reduce((s, v) => s + v.lat, 0) / pts.length;
      const lng = pts.reduce((s, v) => s + v.lng, 0) / pts.length;
      const marketSold = marketComparable ? market[p.outcode] ?? null : null;
      const yourCompleted = completedByOutcode[p.outcode] ?? 0;
      const sharePct = marketSold && marketSold > 0 && (!futureGlass || yourCompleted <= marketSold) ? Math.min(100, (yourCompleted / marketSold) * 100) : null;
      out.push({
        outcode: p.outcode, label: futureGlass ? p.outcode : p.label, lat, lng, total: p.total, intensity: 0,
        agreed: p.agreed, completed: p.completed, feePence: p.feePence, sharePct,
        agreedCount: p.agreed, completedCount: p.completed,
      });
    }
    // Intensity on the chosen metric, normalised across placed patches.
    //  • sales  — how many you've done here
    //  • value  — fees riding on the patch
    //  • share  — your % of the district's registered market
    //  • gaps   — targeting: busy market × low share (where the instructions
    //    you're missing actually are). Needs market data; 0 until it loads.
    const metric = (p: MapPatch): number => {
      if (effectiveShade === "value") return p.feePence;
      if (effectiveShade === "share") return p.sharePct ?? 0;
      if (effectiveShade === "gaps") {
        const ms = market[p.outcode];
        return ms && ms > 0 && (!futureGlass || p.sharePct != null) ? ms * (1 - (p.sharePct ?? 0) / 100) : 0;
      }
      return p.total;
    };
    const max = Math.max(1, ...out.map(metric));
    for (const p of out) p.intensity = metric(p) / max;
    return out;
  }, [patches, geo, market, effectiveShade, completedByOutcode, marketComparable, futureGlass]);

  // Individual sale pins (Phase 2), jittered off their postcode centroid.
  const sales = useMemo<MapSale[]>(() => {
    const photoById = new Map(rows.map((r) => [r.id, r.photoUrl ?? null]));
    const out: MapSale[] = [];
    for (const f of filtered) {
      if (!f.postcode) continue;
      const c = geo[f.postcode];
      if (!c) continue;
      const [dLat, dLng] = jitter(f.id);
      out.push({ id: f.id, address: f.address, lat: c.lat + dLat, lng: c.lng + dLng, status: f.status, photoUrl: photoById.get(f.id) ?? null });
    }
    return out;
  }, [filtered, geo, rows]);

  const saleById = useRef(new Map<string, MapSale>());
  saleById.current = new Map(sales.map((s) => [s.id, s]));

  // Leaderboard is the placed patches with their market share, sorted by total.
  const board = useMemo(() => {
    const byOutcode = new Map(placedPatches.map((p) => [p.outcode, p]));
    return patches
      .map((p) => ({ patch: p, placed: byOutcode.get(p.outcode) }))
      .sort((a, b) => b.patch.total - a.patch.total);
  }, [patches, placedPatches]);

  const totalSales = patches.reduce((s, p) => s + p.total, 0);
  const geocodedCount = new Set(sales.map((s) => s.id)).size;

  function onSelectSale(id: string) {
    // Cancel a fade-out in flight so opening a new pin doesn't get unmounted.
    if (closeTimer.current) { window.clearTimeout(closeTimer.current); closeTimer.current = null; }
    setClosing(false);
    const s = saleById.current.get(id);
    if (s) setSelectedSale({ id: s.id, address: s.address, lat: s.lat, lng: s.lng });
  }

  if (futureGlass) {
    const activeArea = patches.find((patch) => patch.outcode === selected) ?? patches[0];
    const pin = sales.find((sale) => sale.id === inspectId);
    const filteredIds = new Set(filtered.map((file) => file.id));
    const districtIds = new Set(filtered.filter((file) => file.outcode).map((file) => file.id));
    const inspection = filteredIds.has(inspectId ?? "") ? rows.find((row) => row.id === inspectId) : undefined;
    const value = rows.reduce((sum, row) => districtIds.has(row.id) ? sum + (row.priceAtExchange ?? row.purchasePrice ?? 0) : sum, 0);
    return <div className="fg-map fg-workspace-content">
      <MapPortfolioSummary sales={totalSales} areas={patches.length} completed={patches.reduce((sum, patch) => sum + patch.completed, 0)}
        value={value} unmapped={filtered.length - geocodedCount} />
      <section className="fg-surface fg-map-explore" aria-label="Portfolio map">
        <header className="fg-map-controls">
          <div><h2>Portfolio map</h2><small>{geocodedCount} of {filtered.length} files located</small></div>
          <GlassTabs futureGlass size="sm" aria-label="Map display" value={mode} onValueChange={setMode} options={[{ value: "heat", label: "Heat" }, { value: "pins", label: "Pins" }]} />
          {mode === "heat" && <GlassTabs futureGlass size="sm" aria-label="Heat metric" value={effectiveShade} onValueChange={setShade} options={[
            { value: "sales", label: "Sales" }, { value: "value", label: "Fees" },
            ...(marketComparable ? [{ value: "share" as const, label: "Share estimate" }, { value: "gaps" as const, label: "Market gaps" }] : []),
          ]} />}
          <GlassTabs futureGlass size="sm" aria-label="Sale status" value={statusFilter} onValueChange={setStatusFilter} options={[{ value: "both", label: "All sales" }, { value: "agreed", label: "Agreed" }, { value: "completed", label: "Completed" }]} />
          <GlassTabs futureGlass size="sm" aria-label="Reporting period" value={String(months)} onValueChange={(key) => setMonths(key === "null" ? null : Number(key))} options={[
            { value: "12", label: "12 months" }, { value: "24", label: "24 months" }, { value: "null", label: "All time" },
          ]} />
        </header>
        <div className="fg-map-canvas" style={{ position: "relative", minHeight: 290 }}>
          {placedPatches.length ? <PropertyMap theme={mapTheme} mode={mode} patches={placedPatches} sales={sales}
            selectedOutcode={activeArea?.outcode ?? null} onSelectOutcode={setSelected} onSelectSale={setInspectId} onTileError={setMapError} />
            : <EmptyState icon={<MapPin size={24} />} title={geocoding && filtered.length ? "Locating properties" : filtered.length ? "No locations available" : "No matching properties"}
              description="Postcode district results are available below when a district is known." />}
        </div>
        <MapLegend mode={mode} shade={effectiveShade} unavailable={mapError} />
      </section>
      <div className="fg-map-results">
        <MapAreaRanking patches={board.map(({ patch }) => patch)} selected={activeArea?.outcode} onSelect={setSelected} />
        <MapAreaDetail patch={activeArea} totalSales={totalSales} rows={rows} basePath={basePath} onInspect={setInspectId}
          registered={marketComparable ? market[activeArea?.outcode ?? ""] : undefined}
          completed={completedByOutcode[activeArea?.outcode ?? ""] ?? 0} months={months} marketComparable={marketComparable}
          marketLoading={marketLoading && marketRequested.has(activeArea?.outcode ?? "")} />
      </div>
      {filtered.some((file) => !file.outcode) && <details className="fg-surface fg-map-area">
        <summary>Files without a postcode district</summary>
        <ul className="fg-map-files">{filtered.filter((file) => !file.outcode).map((file) => <li key={file.id}>
          <PropertyThumb size={36} /><Link className="hw-quiet" data-t="coral" href={`${basePath}/${file.id}`}>{file.address}</Link>
          <button type="button" className="hw-quiet" data-t="coral" onClick={() => setInspectId(file.id)}>Details</button>
        </li>)}</ul>
      </details>}
      <GlassDrawer open={!!inspection} mode="modal" width={520} title="Property details" showUnderline={false} futureGlassForm onClose={() => setInspectId(null)}>
        {inspection && <MapPropertyInspection key={inspection.id} row={inspection} basePath={basePath} streetView={streetViewKey && pin ? { key: streetViewKey, lat: pin.lat, lng: pin.lng } : undefined} />}
      </GlassDrawer>
    </div>;
  }

  return (
    <div className="mapview agent-bloom-stagger">
      <div className={`map-toolbar ${toolbarTag.className}`} {...toolbarTag.props}>
        <Seg label="View" value={mode} onChange={setMode} opts={[["heat", "Heat"], ["pins", "Pins"]]} />
        {mode === "heat" ? (
          <Seg label="Shade by" value={shade} onChange={setShade} opts={[["sales", "Sales"], ["value", "Value"], ["share", "Share"], ["gaps", "Gaps"]]} />
        ) : (
          <div className="map-seg">
            <span className="map-seg-l">Pins</span>
            <span className="map-legend2"><span className="d agreed" />Agreed<span className="d completed" />Completed</span>
          </div>
        )}
        <Seg label="Status" value={statusFilter} onChange={setStatusFilter} opts={[["both", "Both"], ["agreed", "Agreed"], ["completed", "Completed"]]} wide />
        <Seg label="Period" value={months} onChange={setMonths} opts={[[12, "12m"], [24, "24m"], [null, "All"]]} />
        <span className="map-count">{totalSales} sales · {patches.length} patches</span>
      </div>

      <div className="map-split">
        <div className="map-canvas">
          {placedPatches.length > 0 ? (
            <PropertyMap
              theme={mapTheme}
              mode={mode}
              patches={placedPatches}
              sales={sales}
              selectedOutcode={selected}
              onSelectOutcode={(o) => setSelected(o)}
              onSelectSale={onSelectSale}
            />
          ) : (
            <div className="map-loading">
              {mapFiles.some((f) => f.postcode) ? "Placing your sales on the map…" : "No postcodes to plot yet."}
            </div>
          )}
          {geocodedCount < filtered.length && placedPatches.length > 0 && (
            <div className="map-note">Plotting {geocodedCount} of {filtered.length} — the rest are geocoding.</div>
          )}
        </div>

        <GlassCard glassId="files-map-patches" label="Map · Your patches" className="map-panel">
          <h3 className="map-panel-t">Your patches</h3>
          <p className="map-panel-s">Ranked by your sales. Each bar shows how much of that area&rsquo;s registered sales were yours.</p>
          <div className="map-board">
            {board.map(({ patch: p, placed }, i) => (
              <button
                key={p.outcode}
                type="button"
                className={`map-lead${selected === p.outcode ? " on" : ""}`}
                onClick={() => setSelected(selected === p.outcode ? null : p.outcode)}
              >
                <span className="map-rk">{i + 1}</span>
                <span className="map-pc">
                  {p.label}
                  <small>{p.agreed} agreed · {p.completed} completed · {gbpCompact(p.feePence)} fees</small>
                </span>
                <span className="map-share">
                  {placed?.sharePct != null ? (
                    <>
                      <span className="map-sb"><i style={{ width: `${placed.sharePct}%` }} /></span>
                      <span className="map-pct">{placed.sharePct.toFixed(placed.sharePct < 10 ? 1 : 0)}%</span>
                    </>
                  ) : marketLoading && marketRequested.has(p.outcode) ? (
                    <span className="map-sb map-sb--load" aria-label="Loading market data" />
                  ) : (
                    <span className="map-pct map-pct-muted">—</span>
                  )}
                </span>
              </button>
            ))}
          </div>
          <p className="map-attr">Market data: HM Land Registry (registered sales). Geocoding: postcodes.io.</p>
        </GlassCard>
      </div>

      {/* Street View — portalled to <body> so the full-page blur sits above the
          nav bars too (a glassy ancestor would otherwise trap position:fixed).
          The blur is the only backdrop (no dark scrim); clicking it fades the
          blur + popup out together (child opacity rides the scrim's). */}
      {selectedSale && typeof document !== "undefined" && createPortal(
        <div
          data-theme={theme}
          className={`map-modal-scrim${closing ? " closing" : ""}`}
          onClick={closeStreetView}
        >
          <div className="map-modal" onClick={(e) => e.stopPropagation()}>
            <div className="map-modal-head">
              <span className="map-modal-addr">{selectedSale.address}</span>
              <button type="button" className="map-modal-x" onClick={closeStreetView} aria-label="Close" style={{ display: "inline-flex", alignItems: "center", justifyContent: "center" }}><X size={16} weight="bold" /></button>
            </div>
            {streetViewKey ? (
              <iframe
                className="map-sv"
                title="Street View"
                loading="lazy"
                referrerPolicy="no-referrer-when-downgrade"
                src={`https://www.google.com/maps/embed/v1/streetview?key=${streetViewKey}&location=${selectedSale.lat},${selectedSale.lng}&fov=80`}
              />
            ) : (
              <div className="map-sv-off">Street View turns on once a Google Maps key is configured.</div>
            )}
            <Link href={`${basePath}/${selectedSale.id}`} className="map-modal-cta">Open file</Link>
          </div>
        </div>,
        document.body,
      )}
    </div>
  );
}

// Small segmented control used across the toolbar.
function Seg<T extends string | number | null>({ label, value, onChange, opts, wide }: {
  label: string; value: T; onChange: (v: T) => void; opts: [T, string][]; wide?: boolean;
}) {
  return (
    <div className={`map-seg${wide ? " map-seg--wide" : ""}`}>
      <span className="map-seg-l">{label}</span>
      <div className="map-seg-g">
        {opts.map(([v, lbl]) => (
          <button key={String(v)} type="button" className={`map-seg-b${value === v ? " on" : ""}`} onClick={() => onChange(v)}>{lbl}</button>
        ))}
      </div>
    </div>
  );
}

export function MapPortfolioSummary({ sales, areas, completed, value, unmapped }: {
  sales: number; areas: number; completed: number; value: number; unmapped: number;
}) {
  return <section className="fg-surface fg-map-overview" aria-label="Geographical overview">
    <div><strong><AnimatedNumber value={sales} /></strong><small>Sales with a postcode district</small></div>
    <div><strong><AnimatedNumber value={areas} /></strong><small>Postcode districts</small></div>
    <div><strong><AnimatedNumber value={completed} /></strong><small>Completed in this view</small></div>
    <div><strong><AnimatedNumber value={value} format={gbpFull} /></strong><small>Known property value</small></div>
    {unmapped > 0 && <p>{unmapped} {unmapped === 1 ? "file has" : "files have"} no map location yet</p>}
  </section>;
}

export function MapLegend({ mode, shade, unavailable }: { mode: "heat" | "pins"; shade: Shade; unavailable: boolean }) {
  const metric = { sales: "Sales", value: "Fees", share: "Estimated share", gaps: "Market activity outside the visible portfolio" }[shade];
  return <div className="fg-map-legend">
    {unavailable && <span role="status">Some map data could not load. Use the area rankings below.</span>}
    {mode === "pins" ? <><span>Agreed and completed property pins</span><span>Cluster labels count nearby pins</span></> : <span>{metric}. Larger, stronger markers show higher values.</span>}
    <span>Postcode centroids by postcodes.io. Basemap © OpenStreetMap contributors and © CARTO.</span>
  </div>;
}

export function MapAreaRanking({ patches, selected, onSelect }: {
  patches: PatchOutcode[]; selected?: string; onSelect: (outcode: string) => void;
}) {
  return <section className="fg-surface fg-map-ranking" aria-label="Area rankings">
    <h3>Postcode districts</h3>
    {patches.length ? <SelectableList selectedKey={selected}>
      {patches.map((patch) => <button type="button" key={patch.outcode} data-selectable-row={patch.outcode} aria-pressed={patch.outcode === selected}
        onClick={() => onSelect(patch.outcode)}><span><strong>{patch.outcode}</strong><small>{patch.agreed} agreed, {patch.completed} completed</small></span><strong>{patch.total}</strong></button>)}
    </SelectableList> : <p>No postcode districts in this view.</p>}
  </section>;
}

export function MapAreaDetail({ patch, rows, totalSales, basePath, onInspect, registered, completed, months, marketComparable, marketLoading }: {
  patch?: PatchOutcode; rows: PipelineRow[]; totalSales: number; basePath: string; onInspect: (id: string) => void;
  registered?: number | null; completed: number; months: number | null; marketComparable: boolean; marketLoading: boolean;
}) {
  if (!patch) return <section className="fg-surface fg-map-area"><EmptyState icon={<MapPin size={24} />} title="No area to inspect" description="Change the sale status or reporting period to see more properties." /></section>;
  const rowById = new Map(rows.map((row) => [row.id, row]));
  const share = registered && completed <= registered ? (completed / registered * 100).toFixed(1) : null;
  return <section className="fg-surface fg-map-area" aria-label="Selected postcode district">
    <header><h3>{patch.outcode}</h3><small>Postcode district</small></header>
    <div className="fg-map-area-stats"><span><strong>{patch.agreed}</strong><small>Agreed</small></span><span><strong>{patch.completed}</strong><small>Completed</small></span>
      <span><strong>{gbpFull(patch.feePence)}</strong><small>Fees associated with files</small></span><span><strong>{totalSales ? (patch.total / totalSales * 100).toFixed(1) : "0"}%</strong><small>Share of district-coded files in this view</small></span></div>
    {marketComparable && <details className="fg-map-method">
      <summary>{marketLoading ? "Loading registered market activity" : share !== null ? `${share}% estimated share of registered sales` : "Market share unavailable"}</summary>
      <p>{completed} visible completed files compared with {registered ?? "an unavailable count of"} HM Land Registry Price Paid transactions in {patch.outcode} over the last {months} months. The numerator counts application files, including completed files missing a completion date by their creation date. No address-level matching or deduplication is performed. Registration delays and cached counts can affect the comparison.</p>
    </details>}
    <ul className="fg-map-files">{patch.files.map((file) => <li key={file.id}>
      <PropertyThumb photoUrl={rowById.get(file.id)?.photoUrl} size={36} />
      <div><Link className="fg-map-address" href={`${basePath}/${file.id}`}>{file.address.split(",")[0]}</Link>
        <small>{file.address.split(",").slice(1).join(",").trim()}</small><small>{file.status === "completed" ? "Completed" : "Agreed"}</small></div>
      <button type="button" className="hw-more" aria-label={`Inspect ${file.address}`} onClick={() => onInspect(file.id)}>Details</button>
    </li>)}</ul>
  </section>;
}

export function MapPropertyInspection({ row, basePath, streetView }: { row: PipelineRow; basePath: string; streetView?: { key: string; lat: number; lng: number } }) {
  const [showStreet, setShowStreet] = useState(false);
  const stage = DISPLAY_STAGES.find((item) => item.key === row.boardStage);
  const risk = riskLevelForRow(row);
  const price = row.priceAtExchange ?? row.purchasePrice;
  const date = row.completionDate ?? row.exchangedAt ?? row.overridePredictedDate ?? row.expectedExchangeDate;
  const people: Parameters<typeof AvatarIdentity>[0]["people"] = [];
  if (row.agentUser) people.push({ name: row.agentUser.name, image: row.agentUser.image, role: "Estate agent", identityRole: "agent" });
  if (row.assignedUser && row.assignedUser.id !== row.agentUser?.id) people.push({ name: row.assignedUser.name, image: row.assignedUser.image, role: "Sales progressor", identityRole: "progressor" });
  return <div className="fg-map-inspection">
    <header><PropertyThumb photoUrl={row.photoUrl} size={50} /><div><h3>{row.propertyAddress}</h3>{row.agency && <small>{row.agency.name}</small>}</div></header>
    <dl>
      {price != null && <div><dt>Property value</dt><dd>{gbpFull(price)}</dd></div>}
      {stage && <div><dt>Progression</dt><dd><StageBar stage={stage.key} complete={row.status === "completed"} /></dd></div>}
      {(risk === "high" || risk === "medium") && <div><dt>Risk</dt><dd>{risk === "high" ? "At risk" : "Watch"}</dd></div>}
      {date && <div><dt>{row.completionDate ? "Completion date" : row.exchangedAt ? "Recorded exchange" : "Predicted exchange"}</dt><dd>{new Date(date).toLocaleDateString("en-GB")}</dd></div>}
    </dl>
    {people.length > 0 && <AvatarIdentity people={people} neutral responsive />}
    <Link href={`${basePath}/${row.id}`} className={buttonClasses({ variant: "primary", size: "md" })}>Open property file</Link>
    {streetView && <button className="hw-quiet" data-t="coral" type="button" aria-expanded={showStreet} onClick={() => setShowStreet(!showStreet)}>Street View</button>}
    {streetView && showStreet && <iframe className="map-sv" title="Street View" loading="lazy" referrerPolicy="no-referrer-when-downgrade"
      src={`https://www.google.com/maps/embed/v1/streetview?key=${streetView.key}&location=${streetView.lat},${streetView.lng}&fov=80`} />}
  </div>;
}
