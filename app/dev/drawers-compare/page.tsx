"use client";

// Drawers-compare: the GlassDrawer migration review workspace (critique #271).
// Left: searchable, filterable, categorised inventory. Right: the selected
// drawer's CURRENT vs PROPOSED, each rendered in an isolated <iframe> (true
// size, real components, safe fixtures — see ./frame). Per-drawer: light/dark,
// desktop/mobile, state, full-size, meaningful-differences callout, persistent
// comment + approve / request-changes. Approvals are tied to the proposed
// version, so a later change to that proposal resets it to re-review. Everything
// persists in localStorage; export a machine-readable report for action.

import { useCallback, useEffect, useMemo, useState } from "react";
import manifest from "@/docs/active/drawers-migration/manifest.json";
import { REGISTRY } from "@/app/dev/sheets/_registry";
import { PROPOSED } from "./_proposed/registry";

type Category = "migrated" | "canonical" | "hand-rolled" | "embedded" | "special";
type Review = "awaiting" | "changes-requested" | "approved";
type ManifestDrawer = {
  id: string; name: string; file: string; category: Category;
  mode?: string; width?: number; proposedStatus?: string; differences?: string[];
};
const DRAWERS = (manifest.drawers as ManifestDrawer[]);

type ReviewState = { status: Review; comment: string; approvedVersion?: number };
const LS_KEY = "drawers-compare:review:v1";

const CATS: { key: Category; label: string }[] = [
  { key: "canonical", label: "Canonical" },
  { key: "hand-rolled", label: "Hand-rolled" },
  { key: "embedded", label: "Embedded" },
  { key: "special", label: "Special (leave as-is)" },
  { key: "migrated", label: "Already migrated (reference)" },
];

function statesFor(id: string) {
  return REGISTRY.find((e) => e.id === id)?.states ?? [{ id: "default", label: "Default" }];
}
function proposedVersion(id: string) { return PROPOSED[id]?.version ?? 1; }
function hasProposed(id: string) { return !!PROPOSED[id]; }

export default function DrawersCompare() {
  const [review, setReview] = useState<Record<string, ReviewState>>({});
  const [loaded, setLoaded] = useState(false);
  const [selId, setSelId] = useState<string>(DRAWERS.find((d) => d.category !== "special" && d.category !== "migrated")?.id ?? DRAWERS[0]?.id);
  const [dark, setDark] = useState(true);
  const [mobile, setMobile] = useState(false);
  const [full, setFull] = useState(false);
  const [stateId, setStateId] = useState<string>("");
  const [q, setQ] = useState("");
  const [filter, setFilter] = useState<"all" | "outstanding" | "changes" | "no-proposal">("all");

  // Load / persist review state.
  useEffect(() => {
    try { const raw = localStorage.getItem(LS_KEY); if (raw) setReview(JSON.parse(raw)); } catch {}
    setLoaded(true);
  }, []);
  useEffect(() => { if (loaded) try { localStorage.setItem(LS_KEY, JSON.stringify(review)); } catch {} }, [review, loaded]);

  const sel = DRAWERS.find((d) => d.id === selId);
  const selStates = sel ? statesFor(sel.id) : [];
  const activeState = stateId && selStates.some((s) => s.id === stateId) ? stateId : selStates[0]?.id ?? "default";
  useEffect(() => { setStateId(statesFor(selId)[0]?.id ?? "default"); }, [selId]);

  // Effective review (approval auto-resets to "revised" if the proposal changed).
  const effStatus = useCallback((id: string): Review | "revised" => {
    const r = review[id];
    if (!r) return "awaiting";
    if (r.status === "approved" && r.approvedVersion !== proposedVersion(id)) return "revised";
    return r.status;
  }, [review]);

  function setStatus(id: string, status: Review) {
    setReview((p) => ({ ...p, [id]: { status, comment: p[id]?.comment ?? "", approvedVersion: status === "approved" ? proposedVersion(id) : p[id]?.approvedVersion } }));
  }
  function setComment(id: string, comment: string) {
    setReview((p) => ({ ...p, [id]: { status: p[id]?.status ?? "awaiting", comment, approvedVersion: p[id]?.approvedVersion } }));
  }

  const matches = useCallback((d: ManifestDrawer) => {
    if (q && !(`${d.name} ${d.file} ${d.id}`.toLowerCase().includes(q.toLowerCase()))) return false;
    if (filter === "outstanding" && (effStatus(d.id) === "approved" || d.category === "special" || d.category === "migrated")) return false;
    if (filter === "changes" && effStatus(d.id) !== "changes-requested") return false;
    if (filter === "no-proposal" && (hasProposed(d.id) || d.category === "special" || d.category === "migrated")) return false;
    return true;
  }, [q, filter, effStatus]);

  // Progress over the drawers that actually need a proposal (exclude special + migrated).
  const migratable = DRAWERS.filter((d) => d.category !== "special" && d.category !== "migrated");
  const builtCount = migratable.filter((d) => hasProposed(d.id)).length;
  const approvedCount = migratable.filter((d) => effStatus(d.id) === "approved").length;

  const frameUrl = (id: string, side: "current" | "proposed") =>
    `/dev/drawers-compare/frame?id=${encodeURIComponent(id)}&side=${side}&state=${encodeURIComponent(activeState)}&theme=${dark ? "dark" : "light"}`;

  function exportReport() {
    const report = {
      generatedFor: "drawers-migration review",
      proposalsBuilt: builtCount, approved: approvedCount, totalMigratable: migratable.length,
      drawers: DRAWERS.map((d) => ({ id: d.id, name: d.name, file: d.file, category: d.category,
        proposalBuilt: hasProposed(d.id), differences: PROPOSED[d.id]?.differences ?? d.differences ?? [],
        status: effStatus(d.id), comment: review[d.id]?.comment ?? "" })),
    };
    const blob = new Blob([JSON.stringify(report, null, 2)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob); a.download = "drawers-review-report.json"; a.click();
    URL.revokeObjectURL(a.href);
  }

  // iframe sizing. Full-size = the drawer's true width; otherwise fit the column.
  const trueW = sel?.width ?? 380;
  const frameH = mobile ? 760 : 680;
  const frameW = mobile ? 390 : full ? trueW + 48 : "100%";

  const diffs = sel ? (PROPOSED[sel.id]?.differences ?? sel.differences ?? []) : [];
  const es = sel ? effStatus(sel.id) : "awaiting";

  return (
    <div className="dc-root">
      <aside className="dc-side">
        <div className="dc-side-head">
          <h1 className="dc-h1">Drawer migration review</h1>
          <p className="dc-sub">{builtCount}/{migratable.length} proposals built · {approvedCount} approved</p>
          <div className="dc-prog"><span style={{ width: `${(approvedCount / Math.max(1, migratable.length)) * 100}%` }} /></div>
          <input className="dc-search" placeholder="Search drawers…" value={q} onChange={(e) => setQ(e.target.value)} />
          <div className="dc-filters">
            {([["all", "All"], ["outstanding", "Outstanding"], ["changes", "Changes"], ["no-proposal", "No proposal"]] as const).map(([k, l]) => (
              <button key={k} className={`dc-fbtn ${filter === k ? "on" : ""}`} onClick={() => setFilter(k)}>{l}</button>
            ))}
          </div>
          <button className="dc-export" onClick={exportReport}>Export review report (JSON)</button>
        </div>
        <div className="dc-list">
          {CATS.map((c) => {
            const items = DRAWERS.filter((d) => d.category === c.key && matches(d));
            if (!items.length) return null;
            return (
              <div key={c.key} className="dc-cat">
                <p className="dc-cat-h">{c.label} <span>{items.length}</span></p>
                {items.map((d) => {
                  const st = effStatus(d.id);
                  return (
                    <button key={d.id} className={`dc-item ${selId === d.id ? "sel" : ""}`} onClick={() => setSelId(d.id)}>
                      <span className={`dc-dot dc-dot--${st}`} />
                      <span className="dc-item-name">{d.name}</span>
                      {!hasProposed(d.id) && d.category !== "special" && d.category !== "migrated" && <span className="dc-nb">todo</span>}
                    </button>
                  );
                })}
              </div>
            );
          })}
        </div>
      </aside>

      <main className="dc-main">
        {!sel ? <div className="dc-empty">Select a drawer</div> : (
          <>
            <header className="dc-top">
              <div style={{ minWidth: 0 }}>
                <h2 className="dc-name">{sel.name}</h2>
                <p className="dc-file">{sel.file} · <span className="dc-cat-tag">{sel.category}</span>{sel.width ? ` · ${sel.width}px` : ""}</p>
              </div>
              <div className="dc-controls">
                <button className={`dc-tg ${dark ? "on" : ""}`} onClick={() => setDark((v) => !v)}>{dark ? "Dark" : "Light"}</button>
                <button className={`dc-tg ${mobile ? "on" : ""}`} onClick={() => setMobile((v) => !v)}>{mobile ? "Mobile" : "Desktop"}</button>
                <button className={`dc-tg ${full ? "on" : ""}`} onClick={() => setFull((v) => !v)} disabled={mobile}>{full ? "Full-size" : "Fit"}</button>
                {selStates.length > 1 && (
                  <select className="dc-sel" value={activeState} onChange={(e) => setStateId(e.target.value)}>
                    {selStates.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
                  </select>
                )}
              </div>
            </header>

            {diffs.length > 0 && (
              <div className="dc-diffs">
                <span className="dc-diffs-h">Meaningful differences</span>
                <ul>{diffs.map((d, i) => <li key={i} className={/JUDGEMENT/i.test(d) ? "judge" : ""}>{d}</li>)}</ul>
              </div>
            )}

            <div className={`dc-panes ${full ? "full" : ""}`} style={full ? { overflowX: "auto" } : undefined}>
              <div className="dc-pane">
                <div className="dc-pane-h">Current</div>
                <iframe title="current" className="dc-frame" src={frameUrl(sel.id, "current")} style={{ width: frameW, height: frameH }} />
              </div>
              <div className="dc-pane">
                <div className="dc-pane-h">Proposed {hasProposed(sel.id) ? <span className="dc-ok">built</span> : <span className="dc-todo">pending</span>}</div>
                <iframe title="proposed" className="dc-frame" src={frameUrl(sel.id, "proposed")} style={{ width: frameW, height: frameH }} />
              </div>
            </div>

            {sel.category !== "special" && sel.category !== "migrated" && (
              <div className="dc-review">
                <div className={`dc-status dc-status--${es}`}>{es === "revised" ? "revised — re-review" : es}</div>
                <textarea className="dc-comment" placeholder="Comments on this drawer…" value={review[sel.id]?.comment ?? ""} onChange={(e) => setComment(sel.id, e.target.value)} />
                <div className="dc-actions">
                  <button className="dc-req" onClick={() => setStatus(sel.id, "changes-requested")}>Request changes</button>
                  <button className="dc-app" onClick={() => setStatus(sel.id, "approved")} disabled={!hasProposed(sel.id)}>Approve this implementation</button>
                </div>
              </div>
            )}
          </>
        )}
      </main>
      <style>{CSS}</style>
    </div>
  );
}

const CSS = `
.dc-root { display: grid; grid-template-columns: 320px 1fr; height: 100vh; font-family: ui-sans-serif,system-ui,-apple-system,"Segoe UI",sans-serif; background: #0b0e14; color: #e6edf3; -webkit-font-smoothing: antialiased; }
.dc-side { border-right: 1px solid #1c2230; display: flex; flex-direction: column; min-height: 0; }
.dc-side-head { padding: 16px 16px 12px; border-bottom: 1px solid #1c2230; }
.dc-h1 { margin: 0; font-size: 15px; font-weight: 720; letter-spacing: -0.01em; }
.dc-sub { margin: 4px 0 8px; font-size: 11.5px; color: #8b97a7; }
.dc-prog { height: 4px; border-radius: 999px; background: #1c2230; overflow: hidden; margin-bottom: 10px; }
.dc-prog span { display: block; height: 100%; background: #FF6B4A; transition: width .3s; }
.dc-search { width: 100%; box-sizing: border-box; padding: 7px 10px; border-radius: 8px; border: 1px solid #262d3d; background: #11151f; color: inherit; font: inherit; font-size: 12.5px; }
.dc-filters { display: flex; gap: 4px; margin: 8px 0; flex-wrap: wrap; }
.dc-fbtn { font: inherit; font-size: 11px; font-weight: 600; padding: 4px 9px; border-radius: 7px; border: 1px solid #262d3d; background: transparent; color: #9aa6b4; cursor: pointer; }
.dc-fbtn.on { border-color: #FF6B4A; background: rgba(255,107,74,0.14); color: #fff; }
.dc-export { width: 100%; margin-top: 2px; font: inherit; font-size: 11.5px; font-weight: 600; padding: 7px; border-radius: 8px; border: 1px solid #262d3d; background: transparent; color: #cdd6e2; cursor: pointer; }
.dc-export:hover { background: #11151f; }
.dc-list { flex: 1; overflow-y: auto; padding: 8px; }
.dc-cat { margin-bottom: 10px; }
.dc-cat-h { margin: 6px 6px 4px; font-size: 10px; font-weight: 700; letter-spacing: 0.06em; text-transform: uppercase; color: #6c7684; display: flex; justify-content: space-between; }
.dc-cat-h span { color: #4a5362; }
.dc-item { width: 100%; display: flex; align-items: center; gap: 8px; padding: 7px 9px; border-radius: 8px; border: none; background: none; color: #c6cedb; cursor: pointer; text-align: left; font: inherit; font-size: 12.5px; }
.dc-item:hover { background: #11151f; }
.dc-item.sel { background: #161c28; color: #fff; }
.dc-item-name { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.dc-nb { font-size: 9.5px; font-weight: 700; color: #6c7684; text-transform: uppercase; }
.dc-dot { width: 7px; height: 7px; border-radius: 50%; flex-shrink: 0; background: #4a5362; }
.dc-dot--awaiting { background: #6c7684; }
.dc-dot--changes-requested { background: #f0a23b; }
.dc-dot--revised { background: #7c83ff; }
.dc-dot--approved { background: #3fca79; }
.dc-main { display: flex; flex-direction: column; min-width: 0; min-height: 0; }
.dc-empty { margin: auto; color: #6c7684; }
.dc-top { display: flex; align-items: center; justify-content: space-between; gap: 16px; padding: 14px 18px; border-bottom: 1px solid #1c2230; }
.dc-name { margin: 0; font-size: 16px; font-weight: 700; }
.dc-file { margin: 2px 0 0; font-size: 11.5px; color: #8b97a7; }
.dc-cat-tag { color: #FF8A65; }
.dc-controls { display: flex; align-items: center; gap: 6px; flex-shrink: 0; }
.dc-tg { font: inherit; font-size: 12px; font-weight: 600; padding: 6px 12px; border-radius: 8px; border: 1px solid #262d3d; background: transparent; color: #cdd6e2; cursor: pointer; }
.dc-tg.on { border-color: #FF6B4A; background: rgba(255,107,74,0.14); color: #fff; }
.dc-tg:disabled { opacity: 0.4; cursor: default; }
.dc-sel { font: inherit; font-size: 12px; padding: 6px 8px; border-radius: 8px; border: 1px solid #262d3d; background: #11151f; color: inherit; }
.dc-diffs { margin: 12px 18px 0; padding: 10px 14px; border-radius: 10px; border: 1px solid #2a3344; background: #11151f; }
.dc-diffs-h { font-size: 10.5px; font-weight: 700; letter-spacing: 0.05em; text-transform: uppercase; color: #8b97a7; }
.dc-diffs ul { margin: 6px 0 0; padding-left: 18px; }
.dc-diffs li { font-size: 12.5px; line-height: 1.55; color: #c6cedb; }
.dc-diffs li.judge { color: #f0a23b; font-weight: 600; }
.dc-panes { flex: 1; min-height: 0; display: grid; grid-template-columns: 1fr 1fr; gap: 14px; padding: 14px 18px; }
.dc-panes.full { display: flex; }
.dc-pane { min-width: 0; display: flex; flex-direction: column; }
.dc-panes.full .dc-pane { flex-shrink: 0; }
.dc-pane-h { font-size: 11px; font-weight: 700; letter-spacing: 0.05em; text-transform: uppercase; color: #8b97a7; margin-bottom: 6px; display: flex; gap: 8px; align-items: center; }
.dc-ok { color: #3fca79; font-weight: 700; }
.dc-todo { color: #6c7684; font-weight: 700; }
.dc-frame { border: 1px solid #1c2230; border-radius: 12px; background: #0c111b; max-width: 100%; }
.dc-review { display: flex; align-items: flex-start; gap: 12px; padding: 12px 18px 16px; border-top: 1px solid #1c2230; }
.dc-status { flex-shrink: 0; font-size: 11px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.04em; padding: 6px 10px; border-radius: 8px; align-self: center; }
.dc-status--awaiting { background: #1c2230; color: #9aa6b4; }
.dc-status--changes-requested { background: rgba(240,162,59,0.16); color: #f0a23b; }
.dc-status--revised { background: rgba(124,131,255,0.16); color: #9aa0ff; }
.dc-status--approved { background: rgba(63,202,121,0.16); color: #3fca79; }
.dc-comment { flex: 1; min-height: 44px; max-height: 120px; padding: 9px 12px; border-radius: 9px; border: 1px solid #262d3d; background: #11151f; color: inherit; font: inherit; font-size: 12.5px; resize: vertical; }
.dc-actions { display: flex; gap: 8px; flex-shrink: 0; align-self: center; }
.dc-req { font: inherit; font-size: 12.5px; font-weight: 600; padding: 8px 14px; border-radius: 9px; border: 1px solid #5a4a2a; background: transparent; color: #f0a23b; cursor: pointer; }
.dc-app { font: inherit; font-size: 12.5px; font-weight: 600; padding: 8px 14px; border-radius: 9px; border: none; background: #FF6B4A; color: #fff; cursor: pointer; }
.dc-app:disabled { opacity: 0.4; cursor: default; }
`;
