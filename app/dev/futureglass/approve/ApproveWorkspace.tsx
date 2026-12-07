"use client";

// ApproveWorkspace — the formal Future Glass review surface. It renders the REAL
// proposed components (studio .sx primitives + the authentic liquid-glass
// materials) as specimens, each with its concise contract, any unresolved
// decision, a pointer to the actual implementation, and the approval controls.
// Decisions persist per-account (gated server action) against the item's manifest
// version; a version bump marks a prior approval "re-review". Nothing here is a
// throwaway demo: the approved implementation is the code these specimens import.

import { useEffect, useMemo, useState, useTransition, type CSSProperties, type FC } from "react";
import {
  House, Bell, FolderOpen, Gauge, ChatCircleDots, LinkSimple, Check, Warning, Info,
  CaretRight, ArrowSquareOut,
} from "@phosphor-icons/react";
import { StudioCtx } from "../studio/primitives";
import { useMotionLevel } from "../studio/motion";
import {
  SxButton, SxFloatField, SxSwitch as SxSwitchCtl, SxCheckbox as SxCheckboxCtl, SxRadio, SxChip, SxMenu, SxTooltip, SxToast, SxInput,
} from "../studio/primitives";
import { GlassStyles, GlassTabs, GlassCard, GlassBadge } from "../liquid-glass";
import { Checkbox as GlassCheckbox } from "../liquid-glass/controls/Checkbox";
import { Switch as GlassSwitch } from "../liquid-glass/controls/Switch";
import { AppBackground } from "@/components/decor/AppBackground";
import {
  FG_ITEMS, FG_CATEGORIES, FG_MANIFEST_VERSION, type FgItem, type FgStatus, type FgApprovalStatus,
} from "./manifest";
import { setFutureglassApprovalAction, clearFutureglassApprovalAction } from "@/app/actions/futureglass-approval";

const CORAL = "#FF6B4A";
type Rec = { status: string; version: string; note?: string; at: string };

const STATUS_DOT: Record<FgStatus, string> = {
  Provisional: "var(--sx-ok)", Retain: "var(--sx-info)", Reconcile: "var(--sx-warn)", "Further work": "var(--sx-text-3)",
};

export function ApproveWorkspace({ approvals }: { approvals: Record<string, Rec> }) {
  const [theme, setTheme] = useState<"light" | "dark">("light");
  const [accent, setAccent] = useState<"neutral" | "coral">("neutral");
  const [reduceMotion, setReduceMotion] = useState(false);
  const [statusFilter, setStatusFilter] = useState<"all" | "pending" | "approved" | "refine" | "deferred" | "stale">("all");
  const [records, setRecords] = useState<Record<string, Rec>>(approvals);
  const [pendingId, setPendingId] = useState<string | null>(null);
  const [, startTransition] = useTransition();
  const ml = useMotionLevel(reduceMotion);

  // Theme on <html> so AppBackground + the glass controls follow the toggle.
  useEffect(() => {
    const el = document.documentElement;
    const prevT = el.getAttribute("data-theme"); const prevN = el.getAttribute("data-night");
    el.setAttribute("data-theme", theme);
    if (theme === "dark") el.setAttribute("data-night", "true"); else el.removeAttribute("data-night");
    return () => { if (prevT) el.setAttribute("data-theme", prevT); else el.removeAttribute("data-theme"); if (prevN) el.setAttribute("data-night", prevN); else el.removeAttribute("data-night"); };
  }, [theme]);

  const stateOf = (item: FgItem): { decided: FgApprovalStatus | null; stale: boolean; rec?: Rec } => {
    const rec = records[item.id];
    if (!rec) return { decided: null, stale: false };
    const stale = rec.version !== item.version;
    return { decided: rec.status as FgApprovalStatus, stale, rec };
  };

  const counts = useMemo(() => {
    let approved = 0, refine = 0, deferred = 0, pending = 0, stale = 0;
    for (const item of FG_ITEMS) {
      const { decided, stale: isStale } = stateOf(item);
      if (!decided) { pending++; continue; }
      if (isStale) stale++;
      if (decided === "approved") approved++;
      else if (decided === "refine") refine++;
      else if (decided === "deferred") deferred++;
      else pending++;
    }
    return { approved, refine, deferred, pending, stale, total: FG_ITEMS.length };
  }, [records]);

  const visible = (item: FgItem) => {
    if (statusFilter === "all") return true;
    const { decided, stale } = stateOf(item);
    if (statusFilter === "stale") return stale;
    if (statusFilter === "pending") return !decided;
    return decided === statusFilter;
  };

  const scope: CSSProperties = { background: "transparent" };

  return (
    <div style={{ position: "relative", minHeight: "100vh" }}>
      <GlassStyles />
      <AppBackground />
      <div
        className="sx fga"
        data-theme={theme}
        data-accent={accent}
        data-density="balanced"
        data-glass="full"
        data-motion={ml}
        style={{ position: "relative", zIndex: 1, ...scope }}
      >
        <StudioCtx.Provider value={{ motion: ml, forced: null }}>
          <div className="fga-top">
            <div>
              <div className="fga-title">Future Glass — approval</div>
              <p className="fga-sub">
                The definitive next-generation TSP design system, for formal review. Each item is the real proposed component with its
                contract; approve, request a refinement, or defer. Decisions are saved to your account and attached to a manifest version.
              </p>
              <div className="fga-ver" style={{ marginTop: 6 }}>manifest {FG_MANIFEST_VERSION} · {FG_ITEMS.length} items</div>
            </div>
            <a className="fga-abtn" href="/dev/futureglass" style={{ height: 30 }}><ArrowSquareOut size={13} style={{ marginRight: 5, verticalAlign: "-2px" }} />Labs</a>
          </div>

          {/* review controls (not part of the system) */}
          <div className="fga-controls-bar">
            <span className="fga-ver">View</span>
            <Seg value={theme} onChange={(v) => setTheme(v as "light" | "dark")} options={[["light", "Light"], ["dark", "Dark"]]} />
            <span className="fga-ver" style={{ marginLeft: 6 }}>Primary</span>
            <Seg value={accent} onChange={(v) => setAccent(v as "neutral" | "coral")} options={[["neutral", "Ink"], ["coral", "Coral"]]} />
            <span className="fga-ver" style={{ marginLeft: 6 }}>Motion</span>
            <Seg value={reduceMotion ? "r" : "f"} onChange={(v) => setReduceMotion(v === "r")} options={[["f", "Full"], ["r", "Reduced"]]} />
          </div>

          {/* overview */}
          <div className="fga-overview">
            <OStat n={counts.approved} label="Approved" />
            <OStat n={counts.refine} label="Refine" />
            <OStat n={counts.deferred} label="Deferred" />
            <OStat n={counts.pending} label="Pending" />
            <OStat n={counts.stale} label="Re-review" />
          </div>
          <div className="fga-progress"><i style={{ width: `${(counts.approved / counts.total) * 100}%` }} /></div>

          <div className="fga-controls-bar">
            <span className="fga-ver">Show</span>
            <Seg value={statusFilter} onChange={(v) => setStatusFilter(v as typeof statusFilter)} options={[["all", "All"], ["pending", "Pending"], ["approved", "Approved"], ["refine", "Refine"], ["deferred", "Deferred"], ["stale", "Re-review"]]} />
          </div>

          {FG_CATEGORIES.map((cat) => {
            const items = FG_ITEMS.filter((i) => i.category === cat && visible(i));
            if (items.length === 0) return null;
            return (
              <section key={cat}>
                <h2 className="fga-cat">{cat}</h2>
                {items.map((item) => (
                  <ReviewCard key={item.id} item={item} state={stateOf(item)} onDecision={(status, note) => decide(item, status, note)} onReopen={() => reopen(item)} pending={pendingId === item.id} />
                ))}
              </section>
            );
          })}
        </StudioCtx.Provider>
      </div>
    </div>
  );

  function decide(item: FgItem, status: FgApprovalStatus, note?: string) {
    setRecords((r) => ({ ...r, [item.id]: { status, version: item.version, note, at: new Date(0).toISOString() } }));
    setPendingId(item.id);
    startTransition(async () => {
      await setFutureglassApprovalAction({ itemId: item.id, status, version: item.version, note }).catch(() => {});
      setPendingId(null);
    });
  }
  function reopen(item: FgItem) {
    setRecords((r) => { const n = { ...r }; delete n[item.id]; return n; });
    setPendingId(item.id);
    startTransition(async () => { await clearFutureglassApprovalAction(item.id).catch(() => {}); setPendingId(null); });
  }
}

function ReviewCard({ item, state, onDecision, onReopen, pending }: {
  item: FgItem; state: { decided: FgApprovalStatus | null; stale: boolean; rec?: Rec };
  onDecision: (s: FgApprovalStatus, note?: string) => void; onReopen: () => void; pending: boolean;
}) {
  const [note, setNote] = useState(state.rec?.note ?? "");
  const Specimen = item.specimen ? SPECIMENS[item.specimen] : undefined;
  const dataState = state.stale ? undefined : state.decided ?? undefined;
  return (
    <article className="fga-item" data-state={dataState} data-stale={state.stale || undefined}>
      <div className="fga-item-head">
        <div style={{ minWidth: 0 }}>
          <div className="fga-item-name">
            {item.name}
            <StatusBadge status={item.status} />
            {state.decided && !state.stale && <DecidedBadge status={state.decided} />}
            {state.stale && <span className="fga-badge" style={{ color: "var(--sx-err)", background: "var(--sx-err-bg)", borderColor: "var(--sx-err-bd)" }}><Warning size={11} weight="fill" /> Re-review</span>}
          </div>
          <p className="fga-item-summary">{item.summary}</p>
        </div>
      </div>

      {Specimen ? (
        <div className="fga-specimen"><span className="fga-specimen-tag">live component</span><Specimen /></div>
      ) : (
        <div className="fga-flag">Not yet implementation-ready — flagged for a dedicated build. {item.impl ? "" : "No proposed implementation exists yet."}</div>
      )}

      <div className="fga-meta">
        <div>
          <div className="fga-contract-h">Design contract</div>
          <ul style={{ margin: 0, padding: 0, listStyle: "none" }}>{item.contract.map((c, i) => <li key={i} className="fga-contract">{c}</li>)}</ul>
        </div>
        {item.decision && (
          <div className="fga-decision">
            <div className="q">Decision: {item.decision.question}</div>
            <div className="o"><b>Options</b> · {item.decision.options}</div>
            <div className="l"><b style={{ color: "var(--coral-ink)" }}>Lean</b> · {item.decision.lean}</div>
          </div>
        )}
      </div>
      {item.impl && <div className="fga-impl">impl · {item.impl.path}{item.impl.export ? ` → ${item.impl.export}` : ""} · v{item.version}</div>}

      <div className="fga-ctl">
        <input className="fga-ctl-note" placeholder="Note (optional)" value={note} onChange={(e) => setNote(e.target.value)} />
        <button className="fga-abtn" data-on={state.decided === "approved" && !state.stale ? "approved" : undefined} disabled={pending} onClick={() => onDecision("approved", note || undefined)}>Approve</button>
        <button className="fga-abtn" data-on={state.decided === "refine" && !state.stale ? "refine" : undefined} disabled={pending} onClick={() => onDecision("refine", note || undefined)}>Request refinement</button>
        <button className="fga-abtn" data-on={state.decided === "deferred" && !state.stale ? "deferred" : undefined} disabled={pending} onClick={() => onDecision("deferred", note || undefined)}>Defer</button>
        {state.decided && <button className="fga-abtn" disabled={pending} onClick={onReopen}>Reopen</button>}
        {state.rec && <span className="fga-decided">{state.stale ? `approved v${state.rec.version} (changed)` : "saved"}</span>}
      </div>
    </article>
  );
}

function StatusBadge({ status }: { status: FgStatus }) {
  const label = status === "Provisional" ? "Proposed" : status;
  return <span className="fga-badge" style={{ color: "var(--sx-text-2)", background: "var(--sx-sunken)" }}><span className="sx-dot" style={{ background: STATUS_DOT[status] }} /> {label}</span>;
}
function DecidedBadge({ status }: { status: FgApprovalStatus }) {
  const map = { approved: ["Approved", "var(--sx-ok)", "var(--sx-ok-bg)", "var(--sx-ok-bd)"], refine: ["Refine", "var(--sx-warn)", "var(--sx-warn-bg)", "var(--sx-warn-bd)"], deferred: ["Deferred", "var(--sx-text-2)", "var(--sx-sunken)", "transparent"], reopened: ["Reopened", "var(--sx-text-2)", "var(--sx-sunken)", "transparent"] } as const;
  const [l, c, b, bd] = map[status];
  return <span className="fga-badge" style={{ color: c, background: b, borderColor: bd }}>{l}</span>;
}

function OStat({ n, label }: { n: number; label: string }) {
  return <div className="fga-ostat"><b>{n}</b><span>{label}</span></div>;
}
function Seg({ value, onChange, options }: { value: string; onChange: (v: string) => void; options: [string, string][] }) {
  return <div className="fga-seg">{options.map(([v, l]) => <button key={v} data-on={value === v} onClick={() => onChange(v)}>{l}</button>)}</div>;
}

// ───────────────────────── specimens (real components) ─────────────────────────
// Exported so the Design Alignment "Approved library" reuses the EXACT same
// renderers (byte-for-byte what was reviewed here), rather than re-approximating.
export const SPECIMENS: Record<string, FC> = {
  typography: () => (
    <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
      <div className="sx-display">Display · the next generation</div>
      <div className="sx-page">Page title</div>
      <div className="sx-section">Section heading</div>
      <div className="sx-card-t">Card title</div>
      <p className="sx-body" style={{ margin: 0 }}>Body — the quiet, readable paragraph voice used across operational pages.</p>
      <p className="sx-secondary" style={{ margin: 0 }}>Secondary — supporting detail with strong contrast.</p>
      <span className="sx-meta">Meta · 12 Dec</span>
      <span className="sx-num">£625,000</span>
    </div>
  ),
  spacing: () => (
    <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
      {([["text", 3], ["tight", 6], ["related", 10], ["group", 18], ["section", 32], ["gutter", 24]] as [string, number][]).map(([k, v]) => (
        <div key={k} style={{ display: "flex", alignItems: "center", gap: 12 }}>
          <span className="sx-meta" style={{ width: 70 }}>{k}</span>
          <span style={{ height: 10, width: v * 4, background: "var(--coral)", borderRadius: 3 }} />
          <span className="sx-meta">{v}px</span>
        </div>
      ))}
    </div>
  ),
  colour: () => (
    <div style={{ display: "flex", flexWrap: "wrap", gap: 10 }}>
      {([["Ink primary", "var(--sx-text)"], ["Coral", "var(--coral)"], ["Coral ink", "var(--coral-ink)"], ["OK", "var(--sx-ok)"], ["Warn", "var(--sx-warn)"], ["Error", "var(--sx-err)"], ["Info", "var(--sx-info)"]] as [string, string][]).map(([l, c]) => (
        <div key={l} style={{ display: "flex", flexDirection: "column", gap: 5, alignItems: "center" }}>
          <span style={{ width: 54, height: 40, borderRadius: 9, background: c, border: "1px solid var(--sx-hair)" }} />
          <span className="sx-meta">{l}</span>
        </div>
      ))}
    </div>
  ),
  materials: () => (
    <div style={{ display: "flex", gap: 14, flexWrap: "wrap", alignItems: "center" }}>
      <GlassCard style={{ width: 180, height: 92, display: "grid", placeItems: "center" }}><span className="sx-secondary">Expressive glass</span></GlassCard>
      <div className="sx-surface" style={{ width: 180, height: 92, display: "grid", placeItems: "center" }}><span className="sx-secondary">Stable surface</span></div>
    </div>
  ),
  iconography: () => (
    <div style={{ display: "flex", gap: 16, alignItems: "center", color: "var(--sx-text)" }}>
      {[House, Gauge, FolderOpen, Bell, ChatCircleDots, LinkSimple].map((I, i) => <I key={i} size={20} weight="regular" />)}
      <span className="sx-meta">Phosphor · one default size + weight</span>
    </div>
  ),
  motion: () => {
    const [seg, setSeg] = useState("b");
    return (
      <div style={{ display: "flex", gap: 14, flexWrap: "wrap", alignItems: "center" }}>
        <SxButton onRun={() => new Promise((r) => setTimeout(() => r(true), 900))} successLabel="Saved">Press / morph</SxButton>
        <GlassTabs aria-label="Range" value={seg} onValueChange={setSeg} options={[{ value: "a", label: "Day" }, { value: "b", label: "Week" }, { value: "c", label: "Month" }]} />
        <span className="sx-use">Interruptible springs; the lens travels.</span>
      </div>
    );
  },
  buttons: () => (
    <div style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "center" }}>
      <SxButton>Primary</SxButton>
      <SxButton variant="secondary">Secondary</SxButton>
      <SxButton variant="text">Text</SxButton>
      <SxButton variant="danger">Danger</SxButton>
      <SxButton onRun={async () => { await new Promise((r) => setTimeout(r, 900)); return false; }} errorLabel="Retry">Run → retry</SxButton>
    </div>
  ),
  inputs: () => {
    const [a, setA] = useState(""); const [b, setB] = useState("name@example");
    return (
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(200px,1fr))", gap: 14, maxWidth: 520 }}>
        <SxFloatField label="Full name" value={a} onChange={setA} required />
        <SxFloatField label="Email" type="email" value={b} onChange={setB} error={b.includes("@") && b.includes(".") ? null : "Enter a valid email"} />
      </div>
    );
  },
  selection: () => {
    const [seg, setSeg] = useState("list"); const [on, setOn] = useState(true); const [ck, setCk] = useState(true); const [rd, setRd] = useState(true); const [chip, setChip] = useState(true);
    return (
      <div style={{ display: "flex", gap: 20, flexWrap: "wrap", alignItems: "center" }}>
        <GlassTabs aria-label="View" value={seg} onValueChange={setSeg} options={[{ value: "list", label: "List" }, { value: "grid", label: "Grid" }, { value: "map", label: "Map" }]} />
        <GlassSwitch checked={on} onChange={setOn} color={CORAL} size="sm" label="" />
        <GlassCheckbox checked={ck} onChange={setCk} color={CORAL} size="sm" label="" />
        <SxRadio selected={rd} onSelect={() => setRd(!rd)} label="Option" />
        <SxChip active={chip} onClick={() => setChip(!chip)}>At risk</SxChip>
      </div>
    );
  },
  statuspills: () => (
    <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
      {([["On track", "var(--sx-ok)", "var(--sx-ok-bg)", "var(--sx-ok-bd)"], ["Watch", "var(--sx-warn)", "var(--sx-warn-bg)", "var(--sx-warn-bd)"], ["At risk", "var(--sx-err)", "var(--sx-err-bg)", "var(--sx-err-bd)"], ["Exchanged", "var(--sx-info)", "var(--sx-info-bg)", "var(--sx-info-bd)"]] as [string, string, string, string][]).map(([l, c, b, bd]) => (
        <span key={l} style={{ display: "inline-flex", alignItems: "center", gap: 5, height: 22, padding: "0 9px", borderRadius: 999, fontSize: 11.5, fontWeight: 540, color: c, background: b, border: `1px solid ${bd}` }}><span className="sx-dot" style={{ background: c }} />{l}</span>
      ))}
    </div>
  ),
  progress: () => (
    <div style={{ display: "flex", flexDirection: "column", gap: 10, maxWidth: 260 }}>
      <div style={{ display: "flex", gap: 3 }}>{[1, 1, 1, 0, 0, 0].map((f, i) => <i key={i} style={{ height: 5, flex: 1, borderRadius: 999, background: f ? "var(--coral)" : "var(--sx-sunken)" }} />)}</div>
      <div style={{ height: 5, borderRadius: 999, background: "var(--sx-sunken)" }}><i style={{ display: "block", height: "100%", width: "48%", background: "var(--coral)", borderRadius: 999 }} /></div>
      <span className="sx-meta" style={{ fontVariantNumeric: "tabular-nums" }}>48% · ready to exchange</span>
    </div>
  ),
  cardsrows: () => (
    <div className="sx-surface" style={{ padding: 0, overflow: "hidden", maxWidth: 420 }}>
      {["Static row", "Interactive row", "Selected row"].map((l, i) => (
        <div key={l} className="sx-row" data-interactive={i === 1 || undefined} data-selected={i === 2 || undefined} style={{ borderTop: i ? "1px solid var(--sx-hair)" : undefined }}>
          <span className="sx-dot" style={{ background: "var(--coral)" }} /><span className="sx-body">{l}</span>
        </div>
      ))}
    </div>
  ),
  accordions: () => { const [open, setOpen] = useState(true); return (
    <div className="sx-surface" style={{ maxWidth: 420, overflow: "hidden" }}>
      <button className="sx-row" data-interactive="true" onClick={() => setOpen(!open)} style={{ width: "100%", border: 0, background: "transparent", justifyContent: "space-between" }}>
        <span className="sx-card-t">Today</span><CaretRight size={14} weight="bold" style={{ transform: open ? "rotate(90deg)" : "none", transition: "transform 200ms", color: "var(--sx-text-3)" }} />
      </button>
      {open && <div style={{ padding: "0 14px 12px" }}><p className="sx-secondary" style={{ margin: 0 }}>Content makes room on a spring; reverses from its current height.</p></div>}
    </div>
  ); },
  tables: () => (
    <div className="sx-surface" style={{ padding: 0, overflow: "hidden", maxWidth: 460 }}>
      <table className="sx-table"><thead><tr><th>Property</th><th data-num="true">Fee</th><th>Stage</th></tr></thead>
        <tbody>{[["14 Maple Court", "£6,875", "Exchange"], ["8 Harbour View", "£8,450", "Enquiries"]].map((r) => <tr key={r[0]}><td>{r[0]}</td><td data-num="true">{r[1]}</td><td><span className="sx-secondary">{r[2]}</span></td></tr>)}</tbody>
      </table>
    </div>
  ),
  menustooltips: () => (
    <div style={{ display: "flex", gap: 14, alignItems: "center" }}>
      <SxMenu trigger={() => <span className="sx-btn sx-btn-sec" data-size="sm">Open menu</span>} items={[{ label: "Assign" }, { label: "Add reminder" }, { sep: true, label: "" }, { label: "Remove", danger: true }]} />
      <SxTooltip label="A quiet, singleton tooltip"><span className="sx-btn sx-btn-sec" data-size="sm">Hover me</span></SxTooltip>
    </div>
  ),
  feedback: () => (
    <div style={{ display: "flex", gap: 12, flexWrap: "wrap", alignItems: "flex-start" }}>
      <SxToast kind="success" title="Update sent" desc="Shared with the buyer" />
      <div className="sx-soft" style={{ display: "flex", gap: 9, padding: "11px 13px", maxWidth: 300, borderLeft: "3px solid var(--sx-warn)" }}><Warning size={16} weight="fill" style={{ color: "var(--sx-warn)", flexShrink: 0 }} /><span className="sx-secondary">Management pack outstanding — escalate to the freeholder.</span></div>
    </div>
  ),
  loading: () => (
    <div className="sx-surface" style={{ padding: 14, maxWidth: 360, display: "flex", gap: 12, alignItems: "center" }}>
      <span className="sx-sk" style={{ width: 40, height: 40, borderRadius: 10 }} />
      <div style={{ flex: 1, display: "flex", flexDirection: "column", gap: 7 }}><span className="sx-sk" style={{ height: 11, width: "70%" }} /><span className="sx-sk" style={{ height: 10, width: "45%" }} /></div>
    </div>
  ),
  emptyerror: () => (
    <div style={{ textAlign: "center", padding: "10px 0", maxWidth: 320, margin: "0 auto" }}>
      <span style={{ width: 44, height: 44, borderRadius: 13, display: "inline-grid", placeItems: "center", background: "var(--sx-sunken)", color: "var(--sx-text-3)" }}><Info size={20} /></span>
      <div className="sx-card-t" style={{ marginTop: 10 }}>Nothing to catch up on</div>
      <p className="sx-secondary" style={{ marginTop: 4 }}>Updates across your sales will appear here as they happen.</p>
    </div>
  ),
  navlink: () => (
    <div style={{ display: "flex", gap: 12, alignItems: "center", flexWrap: "wrap" }}>
      <GlassBadge dotColor={CORAL}>Live prototypes</GlassBadge>
      <span className="sx-secondary">The navigation + contextual top bar are preserved as interactive prototypes.</span>
      <a className="sx-btn sx-btn-sec" data-size="sm" href="/dev/futureglass/preview" target="_blank" rel="noreferrer"><ArrowSquareOut size={13} style={{ marginRight: 5 }} />Open in the combined preview</a>
    </div>
  ),
  comp_property: () => (
    <div className="sx-surface" style={{ padding: 14, maxWidth: 520, display: "flex", gap: 14, alignItems: "flex-start" }}>
      <span style={{ width: 52, height: 52, borderRadius: 11, background: "linear-gradient(135deg,hsl(28 44% 62%),hsl(64 40% 46%))", flexShrink: 0 }} />
      <div style={{ flex: 1, minWidth: 0 }}><div className="sx-card-t">14 Maple Court</div><div className="sx-meta">Pinner HA5 3QP</div></div>
      <div style={{ textAlign: "right", display: "flex", flexDirection: "column", gap: 4, alignItems: "flex-end" }}>
        <span style={{ display: "inline-flex", gap: 6, alignItems: "center" }}><span style={{ fontSize: 11.5, fontWeight: 540, color: "var(--sx-ok)", background: "var(--sx-ok-bg)", border: "1px solid var(--sx-ok-bd)", borderRadius: 999, padding: "1px 8px" }}>Active</span><span className="sx-num" style={{ fontSize: 15 }}>88%</span></span>
        <span className="sx-meta">Ready to exchange</span><span className="sx-meta">about 2 days to exchange</span>
      </div>
    </div>
  ),
  comp_feed: () => (
    <div className="sx-surface" style={{ padding: "4px 14px", maxWidth: 520 }}>
      {[["Contracts received and checked", "2h ago", true], ["A solicitor replied to our chase", "6h ago", false]].map(([m, t], i) => (
        <div key={i} style={{ display: "flex", gap: 12, padding: "11px 0", borderTop: i ? "1px solid var(--sx-hair)" : undefined }}>
          <span style={{ width: 26, height: 26, borderRadius: 999, background: "var(--coral)", flexShrink: 0 }} />
          <div style={{ flex: 1, minWidth: 0, display: "flex", alignItems: "baseline", gap: 12 }}><span className="sx-body" style={{ flex: 1 }}>{m as string}</span><span className="sx-meta" style={{ fontVariantNumeric: "tabular-nums" }}>{t as string}</span></div>
        </div>
      ))}
    </div>
  ),
  comp_list: () => (
    <div style={{ display: "grid", gridTemplateColumns: "140px 1fr", gap: 12, maxWidth: 520 }}>
      <div className="sx-surface" style={{ padding: 10 }}><div className="sx-meta" style={{ marginBottom: 6 }}>Type</div><SxCheckboxCtl checked onChange={() => {}} label="Steps" /><div style={{ height: 6 }} /><SxCheckboxCtl checked={false} onChange={() => {}} label="Notes" /></div>
      <div className="sx-surface" style={{ padding: 0, overflow: "hidden" }}>{["14 Maple Court", "8 Harbour View"].map((l, i) => <div key={l} className="sx-row" data-interactive="true" style={{ borderTop: i ? "1px solid var(--sx-hair)" : undefined }}><span className="sx-body">{l}</span></div>)}</div>
    </div>
  ),
  comp_stats: () => (
    <div style={{ display: "flex", gap: 24 }}>{[["26", "Active files"], ["£176k", "Fee pipeline"], ["2", "Exchanging"]].map(([n, l]) => <div key={l}><div className="sx-num" style={{ fontSize: 24 }}>{n}</div><div className="sx-meta" style={{ marginTop: 3 }}>{l}</div></div>)}</div>
  ),
  comp_form: () => { const [a, setA] = useState("Alex Morgan"); const [b, setB] = useState(true); return (
    <div style={{ maxWidth: 420, display: "flex", flexDirection: "column", gap: 14 }}>
      <SxFloatField label="Full name" value={a} onChange={setA} />
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "4px 0", borderTop: "1px solid var(--sx-hair)" }}><div><div className="sx-body">Daily digest</div><div className="sx-meta">A morning summary of what needs you</div></div><SxSwitchCtl checked={b} onChange={setB} /></div>
    </div>
  ); },
  comp_heading: () => (
    <div style={{ maxWidth: 520 }}>
      <div style={{ fontSize: 12, color: "var(--sx-text-3)", marginBottom: 3 }}>Good morning, Alex</div>
      <div className="sx-page">Hub</div>
      <p className="sx-secondary" style={{ marginTop: 4 }}>Here's what needs you today, and how the pipeline is tracking.</p>
    </div>
  ),
};
