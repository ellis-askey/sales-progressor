"use client";

// SurfacesWorkspace — ONE recommended, cohesive surface family for review, built from
// the chosen materials (Future Glass containers 20/21/22, the colour-on-glass
// translucent material, and the genuine WebGL optical glass). Not a catalogue: the
// family is presented together, with focused decisions only where one is genuinely
// unresolved (borders) and exact-value confirmation for radius/elevation. Agreed
// typography, spacing and colour applied throughout. Nothing changes production.

import { useEffect, useMemo, useState, useTransition, type CSSProperties } from "react";
import { GlassStyles } from "../../../futureglass/liquid-glass";
import {
  FAMILY, BORDER_OPTIONS, BORDER_RULES, RADIUS_SCALE, NESTED_RADIUS_RULE, ELEVATION, INPUT_SHADOWS,
  MATERIAL_RULES, NESTING_RULES, SURFACE_CHECKABLE, SURFACE_JUDGEMENT, SURFACE_MANIFEST_VERSION,
} from "./manifest";
import { applyAgreedTokens, type Theme } from "../standards";
import { Canvas, Specimen, PropContent } from "./shared";
import { setSurfaceDecisionAction, clearSurfaceDecisionAction } from "@/app/actions/surfaces-alignment";

type Rec = { status: string; note?: string; version: string };

export function SurfacesWorkspace({ decisions }: { decisions: Record<string, unknown> }) {
  const [theme, setTheme] = useState<Theme>("sunset");
  const [onBg, setOnBg] = useState(true);
  const [selected, setSelected] = useState(true);
  const [records, setRecords] = useState<Record<string, Rec>>(() => coerce(decisions));
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [pendingId, setPendingId] = useState<string | null>(null);
  const [, startTransition] = useTransition();

  const agreed = useMemo<CSSProperties>(() => applyAgreedTokens(theme) as CSSProperties, [theme]);

  useEffect(() => {
    const el = document.documentElement; const p = el.getAttribute("data-theme"); const n = el.getAttribute("data-night");
    el.setAttribute("data-theme", theme); if (theme === "dark") el.setAttribute("data-night", "true"); else el.removeAttribute("data-night");
    return () => { if (p) el.setAttribute("data-theme", p); else el.removeAttribute("data-theme"); if (n) el.setAttribute("data-night", n); else el.removeAttribute("data-night"); };
  }, [theme]);

  function decide(id: string, status: "proposed" | "refine" | "approved") {
    const note = notes[id] ?? records[id]?.note ?? "";
    setRecords((r) => ({ ...r, [id]: { status, note, version: SURFACE_MANIFEST_VERSION } }));
    setPendingId(id);
    startTransition(async () => { await setSurfaceDecisionAction({ sectionId: id, status, version: SURFACE_MANIFEST_VERSION, note: note || undefined }).catch(() => {}); setPendingId(null); });
  }
  function reopen(id: string) {
    setRecords((r) => { const n = { ...r }; delete n[id]; return n; });
    setPendingId(id);
    startTransition(async () => { await clearSurfaceDecisionAction(id).catch(() => {}); setPendingId(null); });
  }

  return (
    <div className="agent-shell-root" style={agreed}>
      <GlassStyles />
      <div className="da">
        <div className="da-top">
          <div className="da-eyebrow">Design Alignment · Surfaces, borders &amp; elevation</div>
          <h1 className="da-title">One recommended surface family</h1>
          <p className="da-sub">
            A single cohesive family, built from the materials you chose — the 20 / 21 / 22 containers, the colour-on-glass
            translucent material, and the genuine optical glass — with Flat, Floating, Interactive and Semantic derived from them so
            everything feels related. Review the family together, resolve the open border decision, confirm radius and elevation, then
            approve. Agreed typography, spacing and colour are applied throughout. Nothing here changes the live application.
          </p>
          <div className="da-ver">manifest {SURFACE_MANIFEST_VERSION} · recommendation for review</div>
        </div>

        <div className="da-controls">
          <span className="da-lbl">Theme</span>
          <Seg value={theme} onChange={(v) => setTheme(v as Theme)} options={[["sunset", "Light"], ["dark", "Dark"]]} />
          <span className="da-lbl" style={{ marginLeft: 6 }}>Background</span>
          <Seg value={onBg ? "bg" : "plain"} onChange={(v) => setOnBg(v === "bg")} options={[["bg", "App background"], ["plain", "Plain"]]} />
        </div>

        {/* 1 — THE FAMILY (bare — specimens sit on the real app background) */}
        <div className="surf-gal">
          <div className="surf-galhead"><div className="da-section-name">The recommended family</div><p className="da-section-blurb">Each member on the real light/dark app background — empty (judge the material) and populated (agreed type, colour, spacing). Interactive and selected states are live.</p></div>
          {FAMILY.map((m) => (
            <div className="surf-row" key={m.id}>
              <div className="surf-meta">
                <div className="surf-name">{m.name}{m.interactive ? <span className="surf-live">live</span> : null}</div>
                <div className="surf-blurb">{m.blurb}</div>
                <code className="surf-src">{m.basis} · radius {m.radius}px</code>
              </div>
              <Canvas onBg={onBg} theme={theme}>
                <div className="surf-pair">
                  <Specimen m={m} theme={theme} empty selected={selected} onSelect={() => setSelected((s) => !s)} />
                  <Specimen m={m} theme={theme} selected={selected} onSelect={() => setSelected((s) => !s)}><PropContent /></Specimen>
                </div>
              </Canvas>
            </div>
          ))}
          <Decide id="family" rec={records["family"]} note={notes["family"]} pending={pendingId === "family"} onNote={(v) => setNotes((n) => ({ ...n, family: v }))} onDecide={(st) => decide("family", st)} onReopen={() => reopen("family")} />
        </div>

        {/* 2 — TOGETHER */}
        <div className="surf-gal">
          <div className="surf-galhead"><div className="da-section-name">The family together</div><p className="da-section-blurb">Hero leads; cards follow at a lower elevation; an inset recedes inside a card; a group sits with a divider, no extra box.</p></div>
          <Canvas onBg={onBg} theme={theme}>
            <div className="fg-surface-hero" style={{ borderRadius: 18, padding: 20 }}><PropContent big /></div>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16, marginTop: 16 }}>
              <div className="fg-surface" style={{ borderRadius: 16, padding: 18 }}>
                <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                  <PropContent />
                  <div className="fg-surface-inset" style={{ borderRadius: 12, padding: 14 }}><span style={{ fontSize: "var(--agent-text-body-sm)", color: "var(--agent-text-secondary)" }}>Enquiries sit in an inset — recessed, not a second lifted card.</span></div>
                </div>
              </div>
              <div className="fg-surface" style={{ borderRadius: 16, padding: 18 }}>
                <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                  <span style={{ fontSize: "var(--agent-text-eyebrow)", fontWeight: 600, color: "var(--agent-text-tertiary)" }}>Grouped without containers</span>
                  <PropContent />
                  <div style={{ borderTop: "1px solid var(--agent-border-subtle)", margin: "2px 0" }} />
                  <span style={{ fontSize: "var(--agent-text-body-sm)", color: "var(--agent-text-secondary)" }}>A divider separates the next group — no extra surface.</span>
                </div>
              </div>
            </div>
          </Canvas>
        </div>

        {/* 3 — BORDERS */}
        <section className="da-section">
          <div className="da-section-h"><div><div className="da-section-name">Border decision</div><p className="da-section-blurb">The open decision. The same hero / card / inset under each treatment. Recommended default: the subtle neutral hairline.</p></div></div>
          <div className="da-body">
            {BORDER_OPTIONS.map((opt) => (
              <div key={opt.id} className="surf-bopt">
                <div className="surf-bopt-h"><span className="surf-name">{opt.name}{opt.recommended ? <span className="surf-rec">recommended</span> : null}</span><span className="surf-blurb">{opt.blurb}</span></div>
                <Canvas onBg={onBg} theme={theme}>
                <div className="surf-brow">
                  {[["Hero", 18], ["Card", 16], ["Inset", 12]].map(([l, r]) => (
                    <div key={l as string} style={{ borderRadius: r as number, border: theme === "dark" ? opt.dark : opt.light, background: l === "Inset" ? "color-mix(in srgb, var(--agent-text-primary) 3.5%, transparent)" : "var(--agent-surface-elevated)", padding: 14, flex: 1, minWidth: 150, boxShadow: l === "Inset" ? "none" : "0 1px 3px rgba(var(--agent-shadow-rgb),0.05)" }}>
                      <div style={{ fontSize: "var(--agent-text-eyebrow)", fontWeight: 600, color: "var(--agent-text-tertiary)", marginBottom: 6 }}>{l as string}</div>
                      <PropContent />
                    </div>
                  ))}
                </div>
                </Canvas>
              </div>
            ))}
            <table className="da-roles" style={{ marginTop: 14 }}>
              <thead><tr><th>Purpose</th><th>Recommended treatment</th></tr></thead>
              <tbody>{BORDER_RULES.map(([k, v]) => <tr key={k}><td><b>{k}</b></td><td>{v}</td></tr>)}</tbody>
            </table>
            <Decide id="borders" rec={records["borders"]} note={notes["borders"]} pending={pendingId === "borders"} onNote={(v) => setNotes((n) => ({ ...n, borders: v }))} onDecide={(st) => decide("borders", st)} onReopen={() => reopen("borders")} />
          </div>
        </section>

        {/* 4 — RADIUS & ELEVATION */}
        <section className="da-section">
          <div className="da-section-h"><div><div className="da-section-name">Radius &amp; elevation</div><p className="da-section-blurb">The recommended hierarchy and the exact shadow layers. Nested inner radius = outer − padding. Your input shadows preserved.</p></div></div>
          <div className="da-body">
            <div style={{ display: "flex", gap: 20, flexWrap: "wrap", alignItems: "center", marginBottom: 16 }}>
              {[["Hero", 18], ["Card", 16], ["Compact", 14], ["Inset", 12], ["Control", 10]].map(([l, r]) => (
                <div key={l as string} style={{ textAlign: "center" }}>
                  <div style={{ width: 72, height: 54, borderRadius: r as number, background: "var(--agent-surface-elevated)", border: "1px solid var(--agent-border-subtle)", boxShadow: "0 1px 3px rgba(var(--agent-shadow-rgb),0.06)" }} />
                  <div className="surf-elev-name" style={{ marginTop: 6 }}>{l as string}</div>
                  <code className="surf-elev-val">{r as number}px</code>
                </div>
              ))}
            </div>
            <table className="da-roles"><thead><tr><th>Role</th><th>Value</th><th>Note</th></tr></thead>
              <tbody>{RADIUS_SCALE.map((r) => <tr key={r.role}><td><b>{r.role}</b></td><td style={{ fontVariantNumeric: "tabular-nums" }}>{r.value}</td><td className="surf-note">{r.note ?? ""}</td></tr>)}</tbody>
            </table>
            <div className="da-reach">Nested radius rule: <b>{NESTED_RADIUS_RULE}</b> — a 16px card with 16px padding holds a 12px inset so the curves stay concentric.</div>

            <div className="surf-elev-grid" style={{ marginTop: 16 }}>
              {ELEVATION.map((e) => (
                <div key={e.role} className="surf-elev">
                  <div className="surf-elev-chip" style={{ boxShadow: theme === "dark" ? e.dark : e.light, background: "var(--agent-surface-elevated)", borderRadius: 12, border: "1px solid var(--agent-border-subtle)" }} />
                  <div className="surf-elev-name">{e.role}</div>
                  <code className="surf-elev-val">{theme === "dark" ? e.dark : e.light}</code>
                </div>
              ))}
            </div>
            <div className="surf-input-demo">
              <span className="da-lbl">Preserved input shadows + crisp focus (no glow)</span>
              <input className="surf-input" placeholder="Hover / focus me" />
              <code className="surf-elev-val">hover {INPUT_SHADOWS.hover} · focus {INPUT_SHADOWS.focus}</code>
            </div>
            <Decide id="radius-elevation" rec={records["radius-elevation"]} note={notes["radius-elevation"]} pending={pendingId === "radius-elevation"} onNote={(v) => setNotes((n) => ({ ...n, "radius-elevation": v }))} onDecide={(st) => decide("radius-elevation", st)} onReopen={() => reopen("radius-elevation")} />
          </div>
        </section>

        {/* 5 — RULES */}
        <div className="da-rules"><h3>Material rules</h3>{MATERIAL_RULES.map(([k, v]) => <div className="da-rule" key={k}><b>{k}</b><span>{v}</span></div>)}</div>
        <div className="da-rules"><h3>Nesting — when to use a container (and when not)</h3>{NESTING_RULES.map(([k, v]) => <div className="da-rule" key={k}><b>{k}</b><span>{v}</span></div>)}</div>
        <div className="da-rules"><h3>Machine-checkable vs judgement</h3>
          <div className="da-rule"><b>Machine-checkable</b><span>{SURFACE_CHECKABLE.join(" · ")}</span></div>
          <div className="da-rule"><b>Visual judgement</b><span>{SURFACE_JUDGEMENT.join(" · ")}</span></div>
        </div>

        {/* APPROVAL */}
        <section className="da-section" data-state={records["system"]?.status === "approved" ? "approved" : undefined}>
          <div className="da-section-h"><div><div className="da-section-name">Approve the completed system</div><p className="da-section-blurb">One approval for the family + borders + radius/elevation + rules together. On approval this becomes the read-only Surfaces specification and the surfaces join the component library.</p></div></div>
          <div className="da-body">
            <Decide id="system" rec={records["system"]} note={notes["system"]} pending={pendingId === "system"} onNote={(v) => setNotes((n) => ({ ...n, system: v }))} onDecide={(st) => decide("system", st)} onReopen={() => reopen("system")} />
          </div>
        </section>
      </div>
    </div>
  );
}

function Decide({ id, rec, note, pending, onNote, onDecide, onReopen }: { id: string; rec?: Rec; note?: string; pending: boolean; onNote: (v: string) => void; onDecide: (s: "proposed" | "refine" | "approved") => void; onReopen: () => void }) {
  const st = rec?.status;
  return (
    <div className="surf-decide">
      <input className="da-note" placeholder="Reply / note (saves on a button click)" value={note ?? rec?.note ?? ""} onChange={(e) => onNote(e.target.value)} />
      <button className="da-abtn" disabled={pending} onClick={() => onDecide("proposed")}>Save draft</button>
      <button className="da-abtn" data-on={st === "refine" ? "refine" : undefined} disabled={pending} onClick={() => onDecide("refine")}>Request refinement</button>
      <button className="da-abtn" data-on={st === "approved" ? "approved" : undefined} disabled={pending} onClick={() => onDecide("approved")}>Approve</button>
      {st && <button className="da-abtn" disabled={pending} onClick={onReopen}>Reopen</button>}
      {rec && <span className="da-saved">saved</span>}
    </div>
  );
}

function coerce(d: Record<string, unknown>): Record<string, Rec> {
  const out: Record<string, Rec> = {};
  for (const [k, v] of Object.entries(d)) if (v && typeof v === "object") { const o = v as Record<string, unknown>; out[k] = { status: String(o.status ?? "proposed"), note: typeof o.note === "string" ? o.note : "", version: String(o.version ?? "") }; }
  return out;
}

function Seg<T extends string>({ value, onChange, options }: { value: T; onChange: (v: T) => void; options: [T, string][] }) {
  return <div className="da-seg">{options.map(([v, l]) => <button key={v} data-on={value === v} onClick={() => onChange(v)}>{l}</button>)}</div>;
}
