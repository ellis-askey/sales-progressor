"use client";

// Typography alignment workspace. Adjustable token controls drive the PROPOSED
// values, applied to REAL app components (which read the --agent-* tokens) in a
// current-vs-proposed split. Decisions persist per section against the manifest
// version; changing a value after approval marks the section "modified". This
// changes no production typography — it records decisions + exact values.

import { useEffect, useMemo, useState, useTransition, type CSSProperties, type ReactNode } from "react";
import { PageHeader } from "@/components/layout/PageHeader";
import { ActivityRow } from "@/components/ui/ActivityRow";
import { UserAvatar } from "@/components/ui/Avatar";
import { SearchField } from "@/components/ui/SearchField";
import { CommsActivityFeed, type DayBucket } from "@/components/comms/CommsActivityFeed";
import {
  TYPO_TOKENS, TYPO_SECTIONS, TYPO_RULES, TYPO_MANIFEST_VERSION,
  type TypoSection, type TypoToken, type TypoDecisionStatus,
} from "./manifest";
import { setTypographyDecisionAction, clearTypographyDecisionAction } from "@/app/actions/typography-alignment";

type Rec = { status: string; values: Record<string, string | number>; note?: string; version: string; at: string };
const TOKEN_BY_VAR = Object.fromEntries(TYPO_TOKENS.map((t) => [t.var, t]));

export function TypographyWorkspace({ decisions }: { decisions: Record<string, unknown> }) {
  const [theme, setTheme] = useState<"sunset" | "dark">("sunset");
  const [viewport, setViewport] = useState<"desktop" | "mobile">("desktop");
  const [view, setView] = useState<"split" | "current" | "proposed">("split");
  const [tokens, setTokens] = useState<Record<string, string>>(() => Object.fromEntries(TYPO_TOKENS.map((t) => [t.var, t.proposed])));
  const [records, setRecords] = useState<Record<string, Rec>>(() => coerce(decisions));
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [pendingId, setPendingId] = useState<string | null>(null);
  const [, startTransition] = useTransition();

  // the agent tokens resolve via data-theme on <html> + .agent-shell-root wrapper
  useEffect(() => {
    const el = document.documentElement;
    const prev = el.getAttribute("data-theme");
    el.setAttribute("data-theme", theme);
    return () => { if (prev) el.setAttribute("data-theme", prev); else el.removeAttribute("data-theme"); };
  }, [theme]);

  // The proposed pane overrides every type token to the (possibly tuned) value.
  const proposedVars = useMemo(() => {
    const s: Record<string, string> = {};
    for (const t of TYPO_TOKENS) s[t.var] = tokens[t.var];
    return s as CSSProperties;
  }, [tokens]);

  const sectionValues = (sec: TypoSection) => Object.fromEntries(sec.tokens.map((v) => [v, tokens[v]]));
  const stateOf = (sec: TypoSection) => {
    const rec = records[sec.id];
    if (!rec) return { decided: null as TypoDecisionStatus | null, modified: false, rec: undefined as Rec | undefined };
    const current = sectionValues(sec);
    const modified = rec.version !== sec.version || JSON.stringify(rec.values) !== JSON.stringify(current);
    return { decided: rec.status as TypoDecisionStatus, modified, rec };
  };

  const counts = useMemo(() => {
    let approved = 0, refine = 0, pending = 0;
    for (const sec of TYPO_SECTIONS) {
      const { decided, modified } = stateOf(sec);
      if (decided === "approved" && !modified) approved++;
      else if (decided === "refine") refine++;
      else pending++;
    }
    return { approved, refine, pending, total: TYPO_SECTIONS.length };
  }, [records, tokens]);

  function decide(sec: TypoSection, status: TypoDecisionStatus) {
    const values = sectionValues(sec);
    const note = notes[sec.id] ?? records[sec.id]?.note ?? "";
    setRecords((r) => ({ ...r, [sec.id]: { status, values, note, version: sec.version, at: "" } }));
    setPendingId(sec.id);
    startTransition(async () => {
      await setTypographyDecisionAction({ sectionId: sec.id, status, values, version: sec.version, note }).catch(() => {});
      setPendingId(null);
    });
  }
  function reopen(sec: TypoSection) {
    setRecords((r) => { const n = { ...r }; delete n[sec.id]; return n; });
    setPendingId(sec.id);
    startTransition(async () => { await clearTypographyDecisionAction(sec.id).catch(() => {}); setPendingId(null); });
  }
  function resetSection(sec: TypoSection) {
    setTokens((t) => { const n = { ...t }; for (const v of sec.tokens) n[v] = TOKEN_BY_VAR[v].proposed; return n; });
  }

  const maxW = viewport === "mobile" ? 420 : undefined;

  return (
    <div className="agent-shell-root">
      <div className="da">
        <div className="da-top">
          <div className="da-eyebrow">Design Alignment · Typography</div>
          <h1 className="da-title">Typography, aligned on the real app</h1>
          <p className="da-sub">
            Adjust the proposed type scale and see it applied to real TSP components beside the current appearance. Tune, compare,
            then approve each section. Decisions and exact values save to your account as the eventual source of truth. Nothing here
            changes the live application.
          </p>
          <div className="da-ver">manifest {TYPO_MANIFEST_VERSION} · {counts.approved} approved · {counts.refine} refine · {counts.pending} pending</div>
        </div>

        <div className="da-controls">
          <span className="da-lbl">Theme</span>
          <Seg value={theme} onChange={(v) => setTheme(v as "sunset" | "dark")} options={[["sunset", "Light"], ["dark", "Dark"]]} />
          <span className="da-lbl" style={{ marginLeft: 6 }}>Viewport</span>
          <Seg value={viewport} onChange={(v) => setViewport(v as "desktop" | "mobile")} options={[["desktop", "Desktop"], ["mobile", "Mobile"]]} />
          <span className="da-lbl" style={{ marginLeft: 6 }}>Compare</span>
          <Seg value={view} onChange={(v) => setView(v as typeof view)} options={[["split", "Split"], ["current", "Current"], ["proposed", "Proposed"]]} />
        </div>

        {TYPO_SECTIONS.map((sec) => {
          const st = stateOf(sec);
          const Specimen = SPECIMENS[sec.id];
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
                <button className="da-abtn" onClick={() => resetSection(sec)}>Reset</button>
              </div>

              <div className="da-body">
                {/* token controls */}
                {sec.tokens.length > 0 && (
                  <div className="da-ctls">
                    {sec.tokens.map((v) => <TokenCtl key={v} token={TOKEN_BY_VAR[v]} value={tokens[v]} onChange={(nv) => setTokens((t) => ({ ...t, [v]: nv }))} />)}
                  </div>
                )}

                {/* specimen: current vs proposed, with the SAME real components */}
                {Specimen && (
                  <div className="da-split" data-view={view}>
                    {view !== "proposed" && (
                      <Pane tag="current"><div style={{ maxWidth: maxW }}><Specimen /></div></Pane>
                    )}
                    {view !== "current" && (
                      <Pane tag="proposed" overrides={proposedVars} prop><div style={{ maxWidth: maxW }}><Specimen /></div></Pane>
                    )}
                  </div>
                )}

                {/* roles */}
                <table className="da-roles">
                  <thead><tr><th>Role</th><th>Size</th><th>Weight</th><th>Use</th><th>Avoid</th></tr></thead>
                  <tbody>
                    {sec.roles.map((r) => (
                      <tr key={r.name}>
                        <td><b>{r.name}</b></td>
                        <td>{TOKEN_BY_VAR[r.size]?.label ?? r.size}</td>
                        <td>{TOKEN_BY_VAR[r.weight]?.proposed ?? r.weight}{r.numeric ? " · tabular" : ""}</td>
                        <td>{r.use}</td>
                        <td>{r.avoid}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>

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

        {/* In context — the faithful real-component demo (Updates) + honest flags */}
        <section className="da-section">
          <div className="da-section-h">
            <div><div className="da-section-name">In context — Updates (real component)</div>
              <p className="da-section-blurb">The actual CommsActivityFeed with representative fixtures. Its rows read the type tokens, so the proposed scale applies faithfully. Information, structure and components are identical on both sides — only typography differs.</p>
            </div>
          </div>
          <div className="da-body">
            <div className="da-split" data-view={view}>
              {view !== "proposed" && <Pane tag="current"><div style={{ maxWidth: maxW }}><CommsActivityFeed days={DEMO_DAYS} /></div></Pane>}
              {view !== "current" && <Pane tag="proposed" overrides={proposedVars} prop><div style={{ maxWidth: maxW }}><CommsActivityFeed days={DEMO_DAYS} /></div></Pane>}
            </div>
            <div className="da-flag">
              Honest limitation · Hub, All Files, the property file and Add a sale currently <b>hardcode</b> their font sizes/weights inline
              (audit: TransactionRowView, PropertyHero), so a token override cannot re-type them here without first migrating them to the
              roles. They are implementation targets, not demo failures — a faithful token-driven comparison is only possible on surfaces
              that already consume the tokens (Updates, buttons, inputs, table headers, the CSS pill). GlassDrawer is fully self-contained
              and theme-blind and needs its own alignment pass.
            </div>
          </div>
        </section>

        {/* Spacing & density — the approved spacing foundation lives with typography */}
        <SpacingCard />

        {/* Rules */}
        <div className="da-rules">
          <h3>Proposed typography rules</h3>
          {TYPO_RULES.map(([k, v]) => <div className="da-rule" key={k}><b>{k}</b><span>{v}</span></div>)}
        </div>
      </div>
    </div>
  );
}

// The approved spacing scale (from the Future Glass spacing study), kept on the
// typography page since type + spacing together make the reading rhythm. A quiet
// reference card; the full spacing discipline gets its own pass later.
const SPACING_STEPS: [string, number, string][] = [
  ["Text", 3, "Within a line — label to its value."],
  ["Tight", 6, "Tightly related items."],
  ["Related", 11, "A label and the thing it describes."],
  ["Group", 22, "Between distinct groups in a block."],
  ["Row", 13, "Vertical rhythm between list rows."],
  ["Card", 22, "Padding inside a card or panel."],
  ["Section", 36, "Between major sections of a page."],
  ["Gutter", 28, "The column gutter in a grid."],
];
function SpacingCard() {
  return (
    <section className="da-section">
      <div className="da-section-h">
        <div>
          <div className="da-section-name">Spacing &amp; density</div>
          <p className="da-section-blurb">The approved semantic spacing scale — named steps grouped by proximity, not by drawing a box around everything. Type and spacing together set the reading rhythm, so the approved scale lives here alongside typography.</p>
        </div>
      </div>
      <div className="da-body">
        <div style={{ display: "flex", flexDirection: "column", gap: 10, maxWidth: 560 }}>
          {SPACING_STEPS.map(([name, px, use]) => (
            <div key={name} style={{ display: "flex", alignItems: "center", gap: 14 }}>
              <span style={{ width: 78, fontSize: "var(--agent-text-body-sm)", fontWeight: 500, color: "var(--agent-text-primary)" }}>{name}</span>
              <span style={{ height: 10, width: px * 4, background: "var(--agent-coral)", borderRadius: 3, flexShrink: 0 }} />
              <span style={{ width: 42, fontSize: "var(--agent-text-micro)", color: "var(--agent-text-muted)", fontVariantNumeric: "tabular-nums" }}>{px}px</span>
              <span style={{ fontSize: "var(--agent-text-micro)", color: "var(--agent-text-tertiary)" }}>{use}</span>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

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

function Pane({ tag, overrides, prop, children }: { tag: "current" | "proposed"; overrides?: CSSProperties; prop?: boolean; children: ReactNode }) {
  return (
    <div className="da-pane" style={overrides}>
      <div className="da-pane-tag"><i style={{ background: tag === "proposed" ? "var(--agent-coral)" : "var(--agent-text-muted)" }} />{tag === "proposed" ? "Proposed" : "Current"}</div>
      <div className={prop ? "da-prop" : undefined}>{children}</div>
    </div>
  );
}

function TokenCtl({ token, value, onChange }: { token: TypoToken; value: string; onChange: (v: string) => void }) {
  return (
    <div className="da-ctl">
      <div className="da-ctl-top">
        <span className="da-ctl-label">{token.label}</span>
        <span className="da-ctl-cur">now {token.current}</span>
      </div>
      <input value={value} onChange={(e) => onChange(e.target.value)} spellCheck={false} />
      {token.why && <span className="da-ctl-why">{token.why}</span>}
    </div>
  );
}

function Seg<T extends string>({ value, onChange, options }: { value: T; onChange: (v: T) => void; options: [T, string][] }) {
  return <div className="da-seg">{options.map(([v, l]) => <button key={v} data-on={value === v} onClick={() => onChange(v)}>{l}</button>)}</div>;
}
function DecidedBadge({ status }: { status: TypoDecisionStatus }) {
  const map = { approved: ["Approved", "var(--agent-success,#0f7a4f)"], refine: ["Refinement requested", "var(--agent-warning,#9a6414)"], proposed: ["Draft saved", "var(--agent-text-secondary)"] } as const;
  const [l, c] = map[status];
  return <span className="da-badge" style={{ color: c, background: `color-mix(in srgb, ${c} 12%, transparent)`, borderColor: `color-mix(in srgb, ${c} 30%, transparent)` }}>{l}</span>;
}

// ── specimens (real components, rendered identically in both panes) ──────────
const SPECIMENS: Record<string, () => ReactNode> = {
  font: () => (
    <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
      <p style={{ margin: 0, fontSize: "var(--agent-text-body)", color: "var(--agent-text-primary)", lineHeight: "var(--agent-line-base)", letterSpacing: "var(--agent-tracking-normal)" }}>
        Contracts received and checked. We've sent them to the buyer's solicitor and expect enquiries back by the end of the week.
      </p>
      <p style={{ margin: 0, fontSize: "var(--agent-text-body-sm)", color: "var(--agent-text-secondary)", lineHeight: "var(--agent-line-base)" }}>
        14 Maple Court, Pinner HA5 3QP · exchange about 2 days away · £625,000
      </p>
      <code style={{ fontFamily: "var(--font-geist-mono), monospace", fontSize: "var(--agent-text-caption)", color: "var(--agent-text-tertiary)" }}>HR-1041 · tabular 1,234,567.89</code>
    </div>
  ),
  headings: () => (
    <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
      <PageHeader title="Updates" />
      <H v="--agent-text-display" w="--agent-weight-semibold">Display heading</H>
      <H v="--agent-text-h2" w="--agent-weight-semibold">Page title</H>
      <H v="--agent-text-h3" w="--agent-weight-semibold">Section heading</H>
      <H v="--agent-text-h4" w="--agent-weight-medium">Card title</H>
      <H v="--agent-text-body-sm" w="--agent-weight-semibold">Group heading</H>
    </div>
  ),
  body: () => (
    <div style={{ display: "flex", flexDirection: "column", gap: 2, border: "1px solid var(--agent-border-subtle)", borderRadius: 10, overflow: "hidden" }}>
      <ActivityRow first leading={<UserAvatar user={{ name: "Priya Shah", image: null }} size={26} />} main="Contracts received and checked — we've sent them to the buyer's solicitor" meta={<p className="agent-eyebrow" style={{ margin: "2px 0 0", fontWeight: 500 }}>Shared with client</p>} secondary={null} time="2h ago" />
      <ActivityRow leading={<UserAvatar user={{ name: "Alex Morgan", image: null }} size={26} />} main="Vendor called to say they'd prefer to complete before the end of the month if the chain allows it." secondary="Keeping the pressure on the buyer's side to return the signed contract quickly." time="4h ago" />
    </div>
  ),
  numerical: () => (
    <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
      <div><div style={{ fontSize: "var(--agent-text-display)", fontWeight: "var(--agent-weight-medium)", letterSpacing: "var(--agent-tracking-tight)", lineHeight: "var(--agent-line-tight)", fontVariantNumeric: "tabular-nums lining-nums", color: "var(--agent-text-primary)" }}>£16,215,000</div><div style={{ fontSize: "var(--agent-text-micro)", color: "var(--agent-text-muted)" }}>Pipeline value</div></div>
      <div style={{ display: "flex", flexDirection: "column", gap: 3, fontVariantNumeric: "tabular-nums lining-nums" }}>
        {[["£625,000", "12 Dec"], ["£8,450", "1 Dec"], ["£1,277,000", "28 Nov"]].map(([a, b], i) => (
          <div key={i} style={{ display: "flex", justifyContent: "space-between", maxWidth: 220, fontSize: "var(--agent-text-body-sm)", color: "var(--agent-text-secondary)" }}><span style={{ fontWeight: 500, color: "var(--agent-text-primary)" }}>{a}</span><span className="da-num-date" style={{ fontSize: "var(--agent-text-micro)", color: "var(--agent-text-muted)" }}>{b}</span></div>
        ))}
      </div>
    </div>
  ),
  functional: () => (
    <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
        <button className="agent-btn agent-btn-primary agent-btn-md">Send update</button>
        <button className="agent-btn agent-btn-md">Secondary</button>
        <button className="agent-btn agent-btn-sm">Small</button>
      </div>
      <div style={{ maxWidth: 300 }}><SearchField value="" onChange={() => {}} placeholder="Search by address" /></div>
      <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
        <span className="agent-pill" style={{ ["--pill-color" as string]: "var(--agent-success)" } as CSSProperties}>Active</span>
        <span className="agent-pill">On hold</span>
      </div>
      <table style={{ width: "100%", maxWidth: 360, borderCollapse: "collapse" }}>
        <thead><tr><th className="agent-th" style={{ textAlign: "left", padding: "6px 8px" }}>Property</th><th className="agent-th" style={{ textAlign: "left", padding: "6px 8px" }}>Stage</th></tr></thead>
        <tbody><tr><td style={{ fontSize: "var(--agent-text-body-sm)", padding: "6px 8px", color: "var(--agent-text-primary)" }}>14 Maple Court</td><td style={{ fontSize: "var(--agent-text-body-sm)", padding: "6px 8px", color: "var(--agent-text-secondary)" }}>Exchange</td></tr></tbody>
      </table>
    </div>
  ),
};

function H({ v, w, children }: { v: string; w: string; children: ReactNode }) {
  return <div style={{ fontSize: `var(${v})`, fontWeight: `var(${w})` as unknown as number, letterSpacing: "var(--agent-tracking-tight)", lineHeight: "var(--agent-line-tight)", color: "var(--agent-text-primary)" }}>{children}</div>;
}

// representative Updates fixtures (no network/mutation)
const hoursAgo = (h: number) => new Date(Date.now() - h * 3_600_000).toISOString();
const DEMO_DAYS: DayBucket[] = [
  {
    label: "Today", defaultOpen: true,
    txGroups: [
      {
        transactionId: "t1", transactionAddress: "14 Maple Court, Pinner HA5 3QP", photoUrl: null, expectedExchangeIso: hoursAgo(-48), status: "active",
        snapshot: { percent: 88, stage: "Nearing exchange", nextAction: "Chase the buyer's solicitor for the signed contract" },
        updates: [
          { id: "u1", atIso: hoursAgo(2), who: "agent", side: "vendor", kind: "milestone", code: "VM12", stageKey: "contracts", sentence: "Contracts received and checked — we've sent them to the buyer's solicitor", byName: "Priya Shah", byImage: null },
          { id: "u2", atIso: hoursAgo(4), who: "agent", side: null, kind: "note", content: "Vendor would prefer to complete before the end of the month if the chain allows it.", byName: "Alex Morgan", byImage: null },
          { id: "u3", atIso: hoursAgo(6), who: "solicitor", side: "vendor", kind: "reply", content: "We expect to return the outstanding enquiries by the end of the week." },
        ],
      },
      {
        transactionId: "t2", transactionAddress: "The Old Rectory, Fitzmaurice-Kellerman Lane, Little Chalfont HP7 9ZZ", photoUrl: null, expectedExchangeIso: null, status: "on_hold",
        snapshot: { percent: 34, stage: "Conveyancing", nextAction: null },
        updates: [
          { id: "u4", atIso: hoursAgo(8), who: "agent", side: null, kind: "price", oldPrice: 275000000, newPrice: 268000000, reason: "Reduced following the Level 2 survey findings.", byName: "Dan Okafor" },
        ],
      },
    ],
  },
];
