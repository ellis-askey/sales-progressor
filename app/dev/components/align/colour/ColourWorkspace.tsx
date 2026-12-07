"use client";

// Colour alignment workspace. Mirrors the Typography experience: adjustable colour
// controls drive the PROPOSED values, applied to REAL app components (which read
// the --agent-* tokens) in a current-vs-proposed split, per theme. Decisions persist
// per section against the manifest version; changing a value marks a section
// "modified". The agreed typography is applied to the whole workspace, so the ONLY
// thing that moves between the two panes is COLOUR. Nothing here changes production.

import { useEffect, useMemo, useState, useTransition, type CSSProperties, type ReactNode } from "react";
import {
  COLOUR_TOKENS, COLOUR_SECTIONS, COLOUR_RULES, STATUS_MAP, INCONSISTENCIES,
  COLOUR_MANIFEST_VERSION, TOKEN_BY_VAR,
  type ColourSection, type ColourToken, type ColourDecisionStatus,
} from "./manifest";
import { TYPO_TOKENS } from "../typography/manifest";
import { contrast, grade } from "../../../futureglass/colour/colour-data";
import { setColourDecisionAction, clearColourDecisionAction } from "@/app/actions/colour-alignment";

type Rec = { status: string; values: Record<string, string | number>; note?: string; version: string; at: string };
type ThemeVal = { light: string; dark: string };

// surface the contrast calc composites against (opaque reading of the elevated surface)
const SURFACE = { light: "#FFFFFF", dark: "#1E293B" };

export function ColourWorkspace({ decisions }: { decisions: Record<string, unknown> }) {
  const [theme, setTheme] = useState<"sunset" | "dark">("sunset");
  const [view, setView] = useState<"split" | "current" | "proposed">("split");
  const [vals, setVals] = useState<Record<string, ThemeVal>>(() =>
    Object.fromEntries(COLOUR_TOKENS.map((t) => [t.var, { light: t.propLight, dark: t.propDark }]))
  );
  const [records, setRecords] = useState<Record<string, Rec>>(() => coerce(decisions));
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [pendingId, setPendingId] = useState<string | null>(null);
  const [, startTransition] = useTransition();

  const dark = theme === "dark";

  useEffect(() => {
    const el = document.documentElement;
    const prev = el.getAttribute("data-theme");
    el.setAttribute("data-theme", theme);
    return () => { if (prev) el.setAttribute("data-theme", prev); else el.removeAttribute("data-theme"); };
  }, [theme]);

  // The agreed typography, applied to the whole workspace so only colour varies.
  const typeVars = useMemo<CSSProperties>(() => {
    const s: Record<string, string> = {};
    for (const t of TYPO_TOKENS) s[t.var] = t.proposed;
    return s as CSSProperties;
  }, []);

  // The proposed colour override for the active theme: every --agent-* token set to
  // its proposed reading, plus the ink-primary action treatment (the brand decision).
  const proposedVars = useMemo<CSSProperties>(() => {
    const s: Record<string, string> = {};
    for (const t of COLOUR_TOKENS) {
      const v = dark ? vals[t.var].dark : vals[t.var].light;
      if (v && v !== "—") s[t.var] = v;
    }
    // ink-primary action: the button label clears AA (white-on-coral does not)
    s["--agent-btn-bg"] = "var(--agent-text-primary)";
    s["--agent-btn-text"] = dark ? "#15140F" : "#FFFBF5";
    s["--agent-btn-shadow"] = "0 1px 2px rgba(var(--agent-shadow-rgb),0.18)";
    return s as CSSProperties;
  }, [vals, dark]);

  const sectionValues = (sec: ColourSection) => {
    const o: Record<string, string> = {};
    for (const v of sec.tokens) { o[v] = vals[v].light; o[`${v}:dark`] = vals[v].dark; }
    return o;
  };
  const stateOf = (sec: ColourSection) => {
    const rec = records[sec.id];
    if (!rec) return { decided: null as ColourDecisionStatus | null, modified: false, rec: undefined as Rec | undefined };
    const modified = rec.version !== sec.version || JSON.stringify(rec.values) !== JSON.stringify(sectionValues(sec));
    return { decided: rec.status as ColourDecisionStatus, modified, rec };
  };

  const counts = useMemo(() => {
    let approved = 0, refine = 0, pending = 0;
    for (const sec of COLOUR_SECTIONS) {
      const { decided, modified } = stateOf(sec);
      if (decided === "approved" && !modified) approved++;
      else if (decided === "refine") refine++;
      else pending++;
    }
    return { approved, refine, pending, total: COLOUR_SECTIONS.length };
  }, [records, vals]);

  function decide(sec: ColourSection, status: ColourDecisionStatus) {
    const values = sectionValues(sec);
    const note = notes[sec.id] ?? records[sec.id]?.note ?? "";
    setRecords((r) => ({ ...r, [sec.id]: { status, values, note, version: sec.version, at: "" } }));
    setPendingId(sec.id);
    startTransition(async () => {
      await setColourDecisionAction({ sectionId: sec.id, status, values, version: sec.version, note }).catch(() => {});
      setPendingId(null);
    });
  }
  function reopen(sec: ColourSection) {
    setRecords((r) => { const n = { ...r }; delete n[sec.id]; return n; });
    setPendingId(sec.id);
    startTransition(async () => { await clearColourDecisionAction(sec.id).catch(() => {}); setPendingId(null); });
  }
  function resetSection(sec: ColourSection) {
    setVals((t) => { const n = { ...t }; for (const v of sec.tokens) n[v] = { light: TOKEN_BY_VAR[v].propLight, dark: TOKEN_BY_VAR[v].propDark }; return n; });
  }

  return (
    <div className="agent-shell-root" style={typeVars}>
      <div className="da">
        <div className="da-top">
          <div className="da-eyebrow">Design Alignment · Colour &amp; semantic states</div>
          <h1 className="da-title">Colour, completed and made consistent</h1>
          <p className="da-sub">
            The approved palette, carried forward and completed: a full semantic set, a definitive status→meaning mapping that
            resolves today&rsquo;s contradictions, and enforceable rules. Tune the outstanding values, compare against the real app, and
            approve each section. The agreed typography is applied throughout, so only colour moves between the two sides. Nothing
            here changes the live application.
          </p>
          <div className="da-ver">manifest {COLOUR_MANIFEST_VERSION} · {counts.approved} approved · {counts.refine} refine · {counts.pending} pending</div>
        </div>

        <div className="da-controls">
          <span className="da-lbl">Theme</span>
          <Seg value={theme} onChange={(v) => setTheme(v as "sunset" | "dark")} options={[["sunset", "Light"], ["dark", "Dark"]]} />
          <span className="da-lbl" style={{ marginLeft: 6 }}>Compare</span>
          <Seg value={view} onChange={(v) => setView(v as typeof view)} options={[["split", "Split"], ["current", "Current"], ["proposed", "Proposed"]]} />
        </div>

        {COLOUR_SECTIONS.map((sec) => {
          const st = stateOf(sec);
          return (
            <section className="da-section" key={sec.id} data-state={st.modified ? undefined : st.decided ?? undefined} data-stale={st.modified || undefined}>
              <div className="da-section-h">
                <div style={{ minWidth: 0 }}>
                  <div className="da-section-name">
                    {sec.title}
                    {st.decided && !st.modified && <DecidedBadge status={st.decided} />}
                    {st.modified && <span className="da-badge" style={{ color: "var(--agent-danger,#c0392f)", background: "color-mix(in srgb, var(--agent-danger,#c0392f) 12%, transparent)", borderColor: "color-mix(in srgb, var(--agent-danger,#c0392f) 30%, transparent)" }}>Modified — re-approve</span>}
                  </div>
                  <p className="da-section-blurb">{sec.blurb}</p>
                </div>
                {sec.tokens.length > 0 && <button className="da-abtn" onClick={() => resetSection(sec)}>Reset</button>}
              </div>

              <div className="da-body">
                {sec.carried && <div className="cc2-carried">Carried forward · {sec.carried}</div>}

                {sec.tokens.length > 0 && (
                  <div className="da-ctls">
                    {sec.tokens.map((v) => <ColourCtl key={v} token={TOKEN_BY_VAR[v]} value={vals[v]} theme={theme} onChange={(nv) => setVals((t) => ({ ...t, [v]: nv }))} />)}
                  </div>
                )}

                {/* current vs proposed — the SAME real components, only colour differs */}
                <div className="da-split" data-view={view}>
                  {view !== "proposed" && <Pane tag="current"><Specimen id={sec.demo!} dark={dark} proposed={false} /></Pane>}
                  {view !== "current" && <Pane tag="proposed" overrides={proposedVars}><Specimen id={sec.demo!} dark={dark} proposed /></Pane>}
                </div>

                {/* role contracts */}
                <table className="da-roles">
                  <thead><tr><th>Role</th><th>Communicates</th><th>Use</th><th>Avoid</th></tr></thead>
                  <tbody>
                    {sec.roles.map((r) => (
                      <tr key={r.name}><td><b>{r.name}</b></td><td>{r.communicates}</td><td>{r.use}</td><td>{r.avoid}</td></tr>
                    ))}
                  </tbody>
                </table>

                {sec.id === "operational" && <StatusTable />}
                {sec.id === "accessibility" && <ContrastPanel vals={vals} dark={dark} />}
                {sec.reach && <div className="da-reach">Reach · {sec.reach}</div>}
              </div>

              <div className="da-decide">
                <input className="da-note" placeholder="Feedback / note (optional)" value={notes[sec.id] ?? st.rec?.note ?? ""} onChange={(e) => setNotes((n) => ({ ...n, [sec.id]: e.target.value }))} />
                <button className="da-abtn" disabled={pendingId === sec.id} onClick={() => decide(sec, "proposed")}>Save draft</button>
                <button className="da-abtn" data-on={st.decided === "refine" && !st.modified ? "refine" : undefined} disabled={pendingId === sec.id} onClick={() => decide(sec, "refine")}>Request refinement</button>
                <button className="da-abtn" data-on={st.decided === "approved" && !st.modified ? "approved" : undefined} disabled={pendingId === sec.id} onClick={() => decide(sec, "approved")}>Approve</button>
                {st.decided && <button className="da-abtn" disabled={pendingId === sec.id} onClick={() => reopen(sec)}>Reopen</button>}
                {st.rec && <span className="da-saved">{st.modified ? "values changed since saved" : "saved"}</span>}
              </div>
            </section>
          );
        })}

        {/* the contradictions this system resolves */}
        <div className="da-rules">
          <h3>Inconsistencies resolved</h3>
          {INCONSISTENCIES.map(([k, v]) => <div className="da-rule" key={k}><b>{k}</b><span>{v}</span></div>)}
        </div>

        {/* enforceable rules */}
        <div className="da-rules">
          <h3>Colour rules</h3>
          {COLOUR_RULES.map(([k, v]) => <div className="da-rule" key={k}><b>{k}</b><span>{v}</span></div>)}
        </div>
      </div>
    </div>
  );
}

// ─────────────────────────── specimens ───────────────────────────
// Real-component markup (the .agent-* classes the app ships). New-family roles use
// var(--new-token, var(--borrowed-today)) so the CURRENT pane shows today's borrowed
// colour and the PROPOSED pane shows the new role — the comparison is honest.

function Specimen({ id, dark, proposed }: { id: string; dark: boolean; proposed: boolean }) {
  switch (id) {
    case "brand": return <BrandSpec />;
    case "neutral": return <NeutralSpec />;
    case "semantic": return <SemanticSpec />;
    case "states": return <StatesSpec />;
    case "operational": return <OperationalSpec />;
    case "feedback": return <FeedbackSpec />;
    case "dataviz": return <DatavizSpec />;
    case "accessibility": return <AccessibilitySpec />;
    default: return null;
  }
}

function Pill({ label, color, tint }: { label: string; color: string; tint?: string }) {
  return (
    <span style={{ display: "inline-flex", alignItems: "center", gap: 6, height: 22, padding: "0 10px", borderRadius: 999, fontSize: "var(--agent-text-micro)", fontWeight: "var(--agent-weight-medium)" as unknown as number, color, background: tint ?? `color-mix(in srgb, ${color} 12%, transparent)`, border: `1px solid color-mix(in srgb, ${color} 32%, transparent)` }}>
      <span style={{ width: 6, height: 6, borderRadius: 999, background: color }} />{label}
    </span>
  );
}

// family colour, with the "borrowed today" fallback so current vs proposed reads true
const OK = "var(--agent-success)";
const WARN = "var(--agent-warning)";
const ERR = "var(--agent-danger)";
const INFO = "var(--agent-info)";
const PROG = "var(--agent-progress, var(--agent-info))";
const HOLD = "var(--agent-hold, var(--agent-warning))";
const PEND = "var(--agent-pending, var(--agent-text-muted))";
const ATTN = "var(--agent-attention, var(--agent-danger))";

function BrandSpec() {
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
      <div style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "center" }}>
        <button className="agent-btn agent-btn-primary agent-btn-md">Send update</button>
        <button className="agent-btn agent-btn-md">Secondary</button>
        <span style={{ fontSize: "var(--agent-text-body-sm)", color: "var(--agent-coral-ink, var(--agent-coral-deep))", fontWeight: 500 }}>A coral-ink link</span>
      </div>
      <div style={{ display: "flex", gap: 14, alignItems: "center" }}>
        <span style={{ display: "inline-flex", alignItems: "center", gap: 7, fontSize: "var(--agent-text-body-sm)", color: "var(--agent-text-primary)" }}>
          <span style={{ width: 3, height: 18, borderRadius: 2, background: "var(--agent-coral-deep)" }} />Active nav
        </span>
        <span style={{ fontSize: "var(--agent-text-micro)", color: "var(--agent-text-muted)" }}>Coral = brand signature, not the button</span>
      </div>
    </div>
  );
}

function NeutralSpec() {
  const rows: [string, string][] = [
    ["Primary text", "var(--agent-text-primary)"], ["Secondary text", "var(--agent-text-secondary)"],
    ["Tertiary text", "var(--agent-text-tertiary)"], ["Muted text", "var(--agent-text-muted)"],
    ["Disabled text", "var(--agent-text-disabled)"], ["Placeholder", "var(--agent-placeholder, var(--agent-text-muted))"],
  ];
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
      {rows.map(([l, c]) => <div key={l} style={{ fontSize: "var(--agent-text-body-sm)", color: c }}>{l} — the quick brown fox</div>)}
      <div style={{ display: "flex", gap: 8, marginTop: 6 }}>
        {["--agent-surface-elevated", "--agent-bg-paper", "--agent-bg-base"].map((s) => (
          <span key={s} style={{ width: 54, height: 34, borderRadius: 8, background: `var(${s})`, border: "1px solid var(--agent-border-default)" }} />
        ))}
        <span style={{ alignSelf: "center", fontSize: "var(--agent-text-micro)", color: "var(--agent-text-muted)" }}>surfaces · borders</span>
      </div>
    </div>
  );
}

function familyRow(): [string, string][] {
  return [["Success", OK], ["Warning", WARN], ["Danger", ERR], ["Info", INFO], ["Progress", PROG], ["Hold", HOLD], ["Pending", PEND], ["Attention", ATTN]];
}
function SemanticSpec() {
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
      <div style={{ display: "flex", gap: 7, flexWrap: "wrap" }}>{familyRow().map(([l, c]) => <Pill key={l} label={l} color={c} />)}</div>
      <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
        {familyRow().slice(0, 4).map(([l, c]) => (
          <span key={l} style={{ display: "inline-flex", alignItems: "center", gap: 6, fontSize: "var(--agent-text-body-sm)", color: c }}>
            <span style={{ width: 8, height: 8, borderRadius: 999, background: c }} />{l} fill + text
          </span>
        ))}
      </div>
    </div>
  );
}

function StatesSpec() {
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
        <button className="agent-btn agent-btn-primary agent-btn-md">Default</button>
        <button className="agent-btn agent-btn-primary agent-btn-md" style={{ filter: "brightness(1.05)" }}>Hover</button>
        <button className="agent-btn agent-btn-md">Secondary</button>
        <button className="agent-btn agent-btn-md" disabled>Disabled</button>
        <button className="agent-btn agent-btn-danger agent-btn-md">Destructive</button>
      </div>
      <div style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "center" }}>
        <Pill label="Selected" color="var(--agent-coral-deep)" tint="var(--agent-coral-bg-tint)" />
        <Pill label="Success" color={OK} />
        <Pill label="Error" color={ERR} />
        <span style={{ display: "inline-flex", alignItems: "center", gap: 6, fontSize: "var(--agent-text-micro)", color: "var(--agent-text-muted)" }}>focus = coral ring · hover = neutral lift</span>
      </div>
    </div>
  );
}

function OperationalSpec() {
  const ex: [string, string][] = [["On track", OK], ["Watch", WARN], ["At risk", ATTN], ["On hold", HOLD], ["Awaiting replies", PEND], ["In progress", PROG], ["Exchanged", OK], ["Withdrawn", PEND]];
  const party: [string, string][] = [["Buyer", "var(--agent-purchaser-accent)"], ["Seller", "var(--agent-vendor-accent)"]];
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
      <div style={{ display: "flex", gap: 7, flexWrap: "wrap" }}>{ex.map(([l, c]) => <Pill key={l} label={l} color={c} />)}</div>
      <div style={{ display: "flex", gap: 7, flexWrap: "wrap", alignItems: "center" }}>
        <span style={{ fontSize: "var(--agent-text-micro)", color: "var(--agent-text-muted)" }}>Party (categorical):</span>
        {party.map(([l, c]) => <Pill key={l} label={l} color={c} />)}
      </div>
    </div>
  );
}

function FeedbackSpec() {
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
      <div style={{ display: "flex", gap: 7, flexWrap: "wrap" }}>
        <Pill label="Delivered" color={OK} /><Pill label="Bounced" color={ERR} /><Pill label="Pending" color={PEND} />
      </div>
      {[["success", OK, "Update sent to the buyer"], ["warning", WARN, "Replies overdue from the seller's solicitor"], ["danger", ERR, "The last email bounced"]].map(([k, c, msg]) => (
        <div key={k as string} style={{ display: "flex", alignItems: "center", gap: 9, padding: "9px 12px", borderRadius: 10, background: "var(--agent-surface-elevated)", border: `1px solid color-mix(in srgb, ${c} 30%, transparent)`, borderLeft: `3px solid ${c}` }}>
          <span style={{ width: 7, height: 7, borderRadius: 999, background: c as string, flexShrink: 0 }} />
          <span style={{ fontSize: "var(--agent-text-body-sm)", color: "var(--agent-text-secondary)" }}>{msg as string}</span>
        </div>
      ))}
    </div>
  );
}

function DatavizSpec() {
  const cats = ["--agent-cat-1", "--agent-cat-2", "--agent-cat-3", "--agent-cat-4", "--agent-cat-5"];
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
      <div style={{ display: "flex", gap: 6, alignItems: "flex-end", height: 60 }}>
        {cats.map((c, i) => <span key={c} style={{ width: 26, height: `${30 + i * 7}px`, borderRadius: "5px 5px 0 0", background: `var(${c}, var(--agent-info))` }} />)}
        <span style={{ alignSelf: "center", fontSize: "var(--agent-text-micro)", color: "var(--agent-text-muted)", marginLeft: 6 }}>categorical — none reads as a state</span>
      </div>
      <div>
        <div style={{ height: 6, borderRadius: 999, background: "var(--agent-border-default)", maxWidth: 240 }}><span style={{ display: "block", height: "100%", width: "64%", borderRadius: 999, background: "var(--agent-coral-deep)" }} /></div>
        <div style={{ display: "flex", gap: 12, marginTop: 8, fontVariantNumeric: "tabular-nums" }}>
          <span style={{ fontSize: "var(--agent-text-body-sm)", color: OK }}>▲ 12.4% </span>
          <span style={{ fontSize: "var(--agent-text-body-sm)", color: ERR }}>▼ 3.1%</span>
          <span style={{ fontSize: "var(--agent-text-micro)", color: "var(--agent-text-muted)", alignSelf: "center" }}>trend = semantic (deliberate)</span>
        </div>
      </div>
    </div>
  );
}

function AccessibilitySpec() {
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
      <div style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "center" }}>
        <button className="agent-btn agent-btn-primary agent-btn-md">Ink primary (AA)</button>
        <span style={{ display: "inline-flex", alignItems: "center", height: 34, padding: "0 14px", borderRadius: 10, background: "var(--agent-coral-deep)", color: "#fff", fontSize: 13, fontWeight: 600 }}>Coral fill (fails AA)</span>
      </div>
      <span style={{ fontSize: "var(--agent-text-micro)", color: "var(--agent-text-muted)" }}>Measured ratios below. Meaning is never colour-only — every pill above carries a dot + label.</span>
    </div>
  );
}

// ─────────────────────────── status table ───────────────────────────
const ROLE_COLOUR: Record<string, string> = {
  ok: OK, warn: WARN, err: ERR, info: INFO, progress: PROG, hold: HOLD, pending: PEND, attention: ATTN,
  neutral: "var(--agent-text-muted)", categorical: "var(--agent-vendor-accent)",
};
function StatusTable() {
  const families = [...new Set(STATUS_MAP.map((r) => r.family))];
  return (
    <div className="cc2-statuswrap">
      <table className="cc2-status">
        <thead><tr><th>Status</th><th>Today</th><th>Role</th><th>Resolves</th></tr></thead>
        <tbody>
          {families.flatMap((fam) => [
            <tr key={fam} className="cc2-fam"><td colSpan={4}>{fam}</td></tr>,
            ...STATUS_MAP.filter((r) => r.family === fam).map((r) => (
              <tr key={fam + r.status}>
                <td><b>{r.status}</b></td>
                <td className="cc2-today">{r.current}</td>
                <td><span className="cc2-role" style={{ color: ROLE_COLOUR[r.role] ?? "var(--agent-text-secondary)" }}><span style={{ width: 7, height: 7, borderRadius: 999, background: ROLE_COLOUR[r.role] ?? "var(--agent-text-muted)", display: "inline-block" }} />{r.role}</span></td>
                <td className="cc2-note">{r.note ?? ""}</td>
              </tr>
            )),
          ])}
        </tbody>
      </table>
    </div>
  );
}

// ─────────────────────────── contrast panel ───────────────────────────
function ContrastPanel({ vals, dark }: { vals: Record<string, ThemeVal>; dark: boolean }) {
  const V = (name: string) => { const t = vals[name]; const v = t ? (dark ? t.dark : t.light) : ""; return v && v !== "—" ? v : ""; };
  const bg = dark ? SURFACE.dark : SURFACE.light;
  const coral = "#FF6B4A";
  const inkBtn = V("--agent-text-primary") || (dark ? "#EFF6FF" : "#2D1810");
  const btnLabel = dark ? "#15140F" : "#FFFBF5";

  const pairs: { label: string; fg: string; bg: string; large?: boolean }[] = [
    { label: "Primary text", fg: V("--agent-text-primary"), bg },
    { label: "Secondary text", fg: V("--agent-text-secondary"), bg },
    { label: "Tertiary text", fg: V("--agent-text-tertiary"), bg },
    { label: "Muted text", fg: V("--agent-text-muted"), bg },
    { label: "Coral-ink link", fg: V("--agent-coral-ink"), bg },
    { label: "Success text", fg: V("--agent-success"), bg },
    { label: "Warning text", fg: V("--agent-warning"), bg },
    { label: "Danger text", fg: V("--agent-danger"), bg },
    { label: "Info text", fg: V("--agent-info"), bg },
    { label: "Progress text", fg: V("--agent-progress"), bg },
    { label: "Attention text", fg: V("--agent-attention"), bg },
    { label: "Ink primary label", fg: btnLabel, bg: inkBtn },
    { label: "White on coral (fill)", fg: "#FFFFFF", bg: coral },
    { label: "Focus ring (non-text)", fg: coral, bg, large: true },
  ];
  const rows = pairs.filter((p) => p.fg && p.bg).map((p) => {
    const ratio = safeContrast(p.fg, p.bg);
    return { label: p.label, ratio, g: grade(ratio, p.large), large: p.large };
  });
  const fails = rows.filter((r) => r.g === "fail").length;

  return (
    <div style={{ marginTop: 14 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", marginBottom: 8, flexWrap: "wrap", gap: 8 }}>
        <span style={{ fontSize: "var(--agent-text-micro)", color: "var(--agent-text-muted)" }}>Calculated on the proposed {dark ? "dark" : "light"} values. AA = 4.5:1 text, 3:1 large/non-text.</span>
        <span style={{ fontSize: "var(--agent-text-body-sm)", fontWeight: 600, color: fails ? "var(--agent-danger)" : "var(--agent-success)" }}>{fails ? `${fails} below AA (expected: coral fill)` : "All clear AA"}</span>
      </div>
      <div className="cc2-contrast">
        {rows.map((r) => {
          const cls = r.g === "pass" ? "var(--agent-success)" : r.g === "aa" ? "var(--agent-warning)" : "var(--agent-danger)";
          const tag = r.g === "pass" ? "AAA" : r.g === "aa" ? "AA" : "Fail";
          return (
            <div key={r.label} className="cc2-crow">
              <span style={{ fontSize: "var(--agent-text-body-sm)", color: "var(--agent-text-secondary)" }}>{r.label}</span>
              <span style={{ display: "inline-flex", gap: 8, alignItems: "baseline" }}>
                <span style={{ fontSize: "var(--agent-text-micro)", color: "var(--agent-text-muted)", fontVariantNumeric: "tabular-nums" }}>{r.ratio.toFixed(1)}:1</span>
                <span style={{ fontSize: 11, fontWeight: 600, minWidth: 30, textAlign: "right", color: cls }}>{tag}</span>
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function safeContrast(fg: string, bg: string): number {
  try { const r = contrast(fg, bg); return Number.isFinite(r) ? r : 1; } catch { return 1; }
}

// ─────────────────────────── bits ───────────────────────────
function coerce(d: Record<string, unknown>): Record<string, Rec> {
  const out: Record<string, Rec> = {};
  for (const [k, v] of Object.entries(d)) {
    if (v && typeof v === "object") {
      const o = v as Record<string, unknown>;
      out[k] = { status: String(o.status ?? "proposed"), values: (o.values && typeof o.values === "object" ? o.values : {}) as Record<string, string | number>, note: typeof o.note === "string" ? o.note : "", version: String(o.version ?? ""), at: String(o.at ?? "") };
    }
  }
  return out;
}

function Pane({ tag, overrides, children }: { tag: "current" | "proposed"; overrides?: CSSProperties; children: ReactNode }) {
  return (
    <div className="da-pane" style={overrides}>
      <div className="da-pane-tag"><i style={{ background: tag === "proposed" ? "var(--agent-coral)" : "var(--agent-text-muted)" }} />{tag === "proposed" ? "Proposed" : "Current"}</div>
      {children}
    </div>
  );
}

function ColourCtl({ token, value, theme, onChange }: { token: ColourToken; value: ThemeVal; theme: "sunset" | "dark"; onChange: (v: ThemeVal) => void }) {
  const dark = theme === "dark";
  const v = dark ? value.dark : value.light;
  const cur = dark ? token.curDark : token.curLight;
  const isHex = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(v);
  return (
    <div className="da-ctl">
      <div className="da-ctl-top">
        <span className="da-ctl-label">{token.label}{token.isNew ? " ·new" : ""}</span>
        <span className="da-ctl-cur">now {cur}</span>
      </div>
      <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
        <span className="cc2-swatch" style={{ background: v }} />
        {isHex && <input type="color" value={v} onChange={(e) => onChange(dark ? { ...value, dark: e.target.value } : { ...value, light: e.target.value })} style={{ width: 26, height: 26, padding: 0, border: "none", background: "none", cursor: "pointer" }} />}
        <input value={v} spellCheck={false} onChange={(e) => onChange(dark ? { ...value, dark: e.target.value } : { ...value, light: e.target.value })} style={{ flex: 1 }} />
      </div>
      {token.why && <span className="da-ctl-why">{token.why}</span>}
    </div>
  );
}

function Seg<T extends string>({ value, onChange, options }: { value: T; onChange: (v: T) => void; options: [T, string][] }) {
  return <div className="da-seg">{options.map(([v, l]) => <button key={v} data-on={value === v} onClick={() => onChange(v)}>{l}</button>)}</div>;
}
function DecidedBadge({ status }: { status: ColourDecisionStatus }) {
  const map = { approved: ["Approved", "var(--agent-success,#0f7a4f)"], refine: ["Refinement requested", "var(--agent-warning,#9a6414)"], proposed: ["Draft saved", "var(--agent-text-secondary)"] } as const;
  const [l, c] = map[status];
  return <span className="da-badge" style={{ color: c, background: `color-mix(in srgb, ${c} 12%, transparent)`, borderColor: `color-mix(in srgb, ${c} 30%, transparent)` }}>{l}</span>;
}
