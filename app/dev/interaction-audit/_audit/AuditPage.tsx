"use client";

// Interaction Design & UX Audit — review page shell. Overview + filters + finding
// cards (each with the Current|Recommended harness, a collapsible technical
// section, and a review decision persisted to localStorage) + an approved
// summary. Dev-only; approving here does NOT implement anything in production.

import { useState, useMemo, useCallback, useEffect, type ReactNode } from "react";
import { FINDINGS, type Finding, type Principle, type Priority } from "./findings";
import { ComparisonHarness } from "./harness";

const CORAL = "#FF6B4A";
type Decision = "not-reviewed" | "approved" | "rejected" | "needs-refinement";
const DECISION_META: Record<Decision, { label: string; color: string }> = {
  "not-reviewed": { label: "Not reviewed", color: "#9a948c" },
  approved: { label: "Approved", color: "#1F8A4A" },
  rejected: { label: "Rejected", color: "#C73E3E" },
  "needs-refinement": { label: "Needs refinement", color: "#C97D1A" },
};
const PRIORITY_COLOR: Record<Priority, string> = { high: "#C73E3E", medium: "#C97D1A", low: "#6b6560" };

// Ellis's review (2026-11-27): everything approved except these two — he already
// has a canonical he prefers. These seed each card's starting decision; clicking
// a chip (saved to localStorage) still overrides per browser.
const STATED_REJECTED = new Set<string>(["focus-staging-modal", "checkbox-tick"]);
function stated(id: string): Decision { return STATED_REJECTED.has(id) ? "rejected" : "approved"; }

type Review = { decision: Decision; note: string };
const LS_KEY = "sp-interaction-audit-reviews-v1";

function useReviews() {
  const [reviews, setReviews] = useState<Record<string, Review>>({});
  useEffect(() => {
    try { const raw = localStorage.getItem(LS_KEY); if (raw) setReviews(JSON.parse(raw)); } catch { /* ignore */ }
  }, []);
  const set = useCallback((id: string, patch: Partial<Review>) => {
    setReviews((prev) => {
      const base: Review = prev[id] ?? { decision: "not-reviewed", note: "" };
      const next = { ...prev, [id]: { ...base, ...patch } };
      try { localStorage.setItem(LS_KEY, JSON.stringify(next)); } catch { /* ignore */ }
      return next;
    });
  }, []);
  return { reviews, set };
}

const ALL_PRINCIPLES: Principle[] = ["1.1 success", "1.2 continuity", "1.3 morph", "1.4 physicality", "1.5 reveal", "1.6 focus", "1.7 frequency", "1.8 fitts", "1.9 hick", "1.10 perceived-perf", "a11y"];

function Chip({ active, onClick, children, color }: { active: boolean; onClick: () => void; children: ReactNode; color?: string }) {
  return (
    <button type="button" onClick={onClick} style={{ fontSize: 11.5, fontWeight: 600, padding: "5px 10px", borderRadius: 999, cursor: "pointer",
      border: active ? `1px solid ${color ?? CORAL}` : "1px solid rgba(23,23,30,0.14)", background: active ? (color ? `${color}1a` : "rgba(255,107,74,0.1)") : "#fff", color: active ? (color ?? CORAL) : "#6b6560" }}>
      {children}
    </button>
  );
}

function Stat({ label, value, sub }: { label: string; value: ReactNode; sub?: string }) {
  return (
    <div style={{ border: "1px solid rgba(23,23,30,0.08)", borderRadius: 12, padding: "12px 14px", background: "#fff", minWidth: 120 }}>
      <div style={{ fontSize: 22, fontWeight: 700, color: "#2d1810" }}>{value}</div>
      <div style={{ fontSize: 11.5, color: "#6b6560" }}>{label}</div>
      {sub && <div style={{ fontSize: 10.5, color: "#9a948c", marginTop: 2 }}>{sub}</div>}
    </div>
  );
}

function Technical({ f }: { f: Finding }) {
  const [open, setOpen] = useState(false);
  const rows: [string, ReactNode][] = [
    ["Where it lives in the code today", f.sourceFiles.map((s) => s.path + (s.note ? ` — ${s.note}` : "")).join(" · ")],
    ["Where the suggested version lives", `app/dev/interaction-audit/_audit/{motion-kit,findings}.tsx`],
    ["How fast / how it moves", f.durationEasing],
    ["What actually changes", f.behaviourDelta],
    ["Cost to run (now / 10× busier / 100× busier)", f.performance],
    ["Works for everyone (accessibility)", f.accessibility],
    ["Anything new needed", f.dependencies],
    ["What could go wrong", f.risks],
    ["What a real rollout would touch", f.scope],
    ...(f.consumers ? [["Where you'd see it in the app", f.consumers] as [string, ReactNode]] : []),
  ];
  return (
    <div style={{ marginTop: 12 }}>
      <button type="button" onClick={() => setOpen((v) => !v)} style={{ display: "inline-flex", alignItems: "center", gap: 6, fontSize: 12, fontWeight: 600, color: "#6b6560", border: "none", background: "transparent", cursor: "pointer", padding: 0 }}>
        <span style={{ transition: "transform 180ms ease", transform: open ? "rotate(90deg)" : "none" }}>▸</span> The detail (for whoever builds it)
      </button>
      {open && (
        <div style={{ marginTop: 8, display: "grid", gridTemplateColumns: "180px 1fr", gap: "6px 14px", fontSize: 12, padding: 12, background: "rgba(23,23,30,0.02)", borderRadius: 10, border: "1px solid rgba(23,23,30,0.06)" }}>
          {rows.map(([k, v]) => <div key={k} style={{ display: "contents" }}><div style={{ fontWeight: 600, color: "#9a948c" }}>{k}</div><div style={{ color: "#46433f", lineHeight: 1.5 }}>{v}</div></div>)}
        </div>
      )}
    </div>
  );
}

function ReviewControl({ id, review, onSet }: { id: string; review: Review; onSet: (id: string, patch: Partial<Review>) => void }) {
  return (
    <div style={{ marginTop: 12, paddingTop: 12, borderTop: "1px solid rgba(23,23,30,0.08)", display: "grid", gap: 8 }}>
      <div style={{ display: "flex", gap: 6, alignItems: "center", flexWrap: "wrap" }}>
        <span style={{ fontSize: 10.5, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.04em", color: "#9a948c" }}>Decision</span>
        {(Object.keys(DECISION_META) as Decision[]).map((d) => (
          <Chip key={d} active={review.decision === d} color={DECISION_META[d].color} onClick={() => onSet(id, { decision: d })}>{DECISION_META[d].label}</Chip>
        ))}
      </div>
      <input value={review.note} onChange={(e) => onSet(id, { note: e.target.value })} placeholder="Review note (optional)…" style={{ fontSize: 12.5, padding: "7px 10px", borderRadius: 8, border: "1px solid rgba(23,23,30,0.14)", width: "100%" }} />
    </div>
  );
}

export function AuditPage() {
  const { reviews, set } = useReviews();
  const dec = (id: string): Decision => reviews[id]?.decision ?? stated(id);
  const [fPrinciple, setFPrinciple] = useState<Principle | null>(null);
  const [fPriority, setFPriority] = useState<Priority | null>(null);
  const [fCanonical, setFCanonical] = useState<"all" | "canonical" | "page">("all");
  const [fStatus, setFStatus] = useState<Decision | null>(null);
  const [q, setQ] = useState("");

  const filtered = useMemo(() => FINDINGS.filter((f) => {
    if (fPrinciple && f.principle !== fPrinciple) return false;
    if (fPriority && f.priority !== fPriority) return false;
    if (fCanonical === "canonical" && !f.canonical) return false;
    if (fCanonical === "page" && f.canonical) return false;
    if (fStatus && dec(f.id) !== fStatus) return false;
    if (q) { const t = (f.title + " " + f.component + " " + f.issue + " " + f.sourceFiles.map((s) => s.path).join(" ")).toLowerCase(); if (!t.includes(q.toLowerCase())) return false; }
    return true;
  }), [fPrinciple, fPriority, fCanonical, fStatus, q, reviews]);

  const counts = useMemo(() => ({
    total: FINDINGS.length,
    high: FINDINGS.filter((f) => f.priority === "high").length,
    canonical: FINDINGS.filter((f) => f.canonical).length,
    page: FINDINGS.filter((f) => !f.canonical).length,
    a11y: FINDINGS.filter((f) => f.principle === "a11y" || f.accessibility.toLowerCase().includes("wcag")).length,
    approved: FINDINGS.filter((f) => dec(f.id) === "approved").length,
  }), [reviews]);

  const approved = FINDINGS.filter((f) => dec(f.id) === "approved");

  return (
    <div style={{ maxWidth: 1100, margin: "0 auto", padding: "28px 24px 80px", fontFamily: "var(--font-geist-sans), -apple-system, system-ui, sans-serif", color: "#2d1810" }}>
      <header style={{ marginBottom: 22 }}>
        <div style={{ fontSize: 11, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.06em", color: CORAL }}>/dev · review environment</div>
        <h1 style={{ fontSize: 30, fontWeight: 700, margin: "6px 0 6px", letterSpacing: "-0.01em" }}>Interaction Design &amp; UX Audit</h1>
        <p style={{ fontSize: 14, color: "#6b6560", lineHeight: 1.55, maxWidth: 780, margin: 0 }}>
          This page looks at the small moments of using the app — pressing a button, saving a form, opening a panel, ticking something off — and asks whether each one <b>feels</b> as considered as it should. For every item below you get the way it works <b>today</b> (on the left) next to a <b>suggested version</b> (on the right) that you can actually click, so you can feel the difference rather than take my word for it. Nothing here changes the real app; ticking &ldquo;Approved&rdquo; only adds it to a shortlist for later &mdash; it builds nothing. Click anything you like &mdash; this page can&rsquo;t touch real data, send anything, or change a sale.
        </p>
      </header>

      {/* Plain-English legend for the little tags on each card */}
      <section style={{ marginBottom: 18, padding: "11px 14px", borderRadius: 12, background: "rgba(23,23,30,0.02)", border: "1px solid rgba(23,23,30,0.07)", fontSize: 12.5, color: "#6b6560", lineHeight: 1.6 }}>
        <b style={{ color: "#2d1810" }}>How to read the tags on each card:</b>{" "}
        <b>Priority</b> = how much it matters.{" "}
        <b>How often</b> = how often you&rsquo;d run into it in a working day (something you do hundreds of times a week matters more than something you do once a month).{" "}
        <b>Shared vs one-page</b> = whether fixing it once improves the whole app, or just one screen.{" "}
        <b>Effort</b> = roughly how big a job it is to build.
      </section>

      {/* Overview */}
      <section style={{ display: "flex", gap: 10, flexWrap: "wrap", marginBottom: 20 }}>
        <Stat label="Things to look at" value={counts.total} />
        <Stat label="Matter most" value={counts.high} sub="high priority" />
        <Stat label="Fix once, helps everywhere" value={counts.canonical} sub="shared across the app" />
        <Stat label="Just one screen" value={counts.page} />
        <Stat label="Help everyone use it" value={counts.a11y} sub="accessibility" />
        <Stat label="You've approved" value={<span style={{ color: counts.approved ? "#1F8A4A" : "#2d1810" }}>{counts.approved}</span>} sub="shortlist for later" />
      </section>

      {/* Filters */}
      <section style={{ display: "grid", gap: 8, marginBottom: 22, padding: 14, borderRadius: 14, background: "rgba(23,23,30,0.02)", border: "1px solid rgba(23,23,30,0.07)" }}>
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search findings, components, files…" style={{ fontSize: 13, padding: "8px 11px", borderRadius: 9, border: "1px solid rgba(23,23,30,0.14)", width: "100%" }} />
        <div style={{ display: "flex", gap: 6, flexWrap: "wrap", alignItems: "center" }}>
          <span style={{ fontSize: 10.5, fontWeight: 700, color: "#9a948c", textTransform: "uppercase" }}>Type</span>
          <Chip active={fCanonical === "all"} onClick={() => setFCanonical("all")}>All</Chip>
          <Chip active={fCanonical === "canonical"} onClick={() => setFCanonical("canonical")}>Canonical</Chip>
          <Chip active={fCanonical === "page"} onClick={() => setFCanonical("page")}>Page-specific</Chip>
          <span style={{ width: 1, height: 18, background: "rgba(23,23,30,0.1)", margin: "0 4px" }} />
          <span style={{ fontSize: 10.5, fontWeight: 700, color: "#9a948c", textTransform: "uppercase" }}>Priority</span>
          {(["high", "medium", "low"] as Priority[]).map((p) => <Chip key={p} active={fPriority === p} color={PRIORITY_COLOR[p]} onClick={() => setFPriority(fPriority === p ? null : p)}>{p}</Chip>)}
          <span style={{ width: 1, height: 18, background: "rgba(23,23,30,0.1)", margin: "0 4px" }} />
          <span style={{ fontSize: 10.5, fontWeight: 700, color: "#9a948c", textTransform: "uppercase" }}>Status</span>
          {(Object.keys(DECISION_META) as Decision[]).map((d) => <Chip key={d} active={fStatus === d} color={DECISION_META[d].color} onClick={() => setFStatus(fStatus === d ? null : d)}>{DECISION_META[d].label}</Chip>)}
        </div>
        <div style={{ display: "flex", gap: 6, flexWrap: "wrap", alignItems: "center" }}>
          <span style={{ fontSize: 10.5, fontWeight: 700, color: "#9a948c", textTransform: "uppercase" }}>Principle</span>
          {ALL_PRINCIPLES.map((p) => <Chip key={p} active={fPrinciple === p} onClick={() => setFPrinciple(fPrinciple === p ? null : p)}>{p}</Chip>)}
        </div>
      </section>

      {/* Findings */}
      <section style={{ display: "grid", gap: 20 }}>
        {filtered.map((f) => {
          const review: Review = { decision: dec(f.id), note: reviews[f.id]?.note ?? "" };
          return (
            <article key={f.id} style={{ border: "1px solid rgba(23,23,30,0.1)", borderRadius: 16, padding: 20, background: "#fff", boxShadow: "0 1px 3px rgba(30,20,15,0.05)" }}>
              <div style={{ display: "flex", justifyContent: "space-between", gap: 14, flexWrap: "wrap", marginBottom: 6 }}>
                <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
                  <span style={{ fontSize: 10.5, fontWeight: 700, color: PRIORITY_COLOR[f.priority], textTransform: "uppercase", border: `1px solid ${PRIORITY_COLOR[f.priority]}`, borderRadius: 6, padding: "1px 6px" }}>{f.priority}</span>
                  <span style={{ fontSize: 10.5, fontWeight: 600, color: "#6b6560", background: "rgba(23,23,30,0.05)", borderRadius: 6, padding: "2px 7px" }}>{f.principle}</span>
                  <span style={{ fontSize: 10.5, fontWeight: 600, color: "#6b6560" }}>{f.canonical ? "shared fix" : "one screen"} · {f.frequency.replace("-", " ")} · {f.complexity} job</span>
                </div>
                <span style={{ fontSize: 10.5, fontWeight: 700, color: DECISION_META[review.decision].color }}>{DECISION_META[review.decision].label}</span>
              </div>
              <h2 style={{ fontSize: 18, fontWeight: 700, margin: "0 0 2px" }}>{f.title}</h2>
              <div style={{ fontSize: 12, color: "#9a948c", marginBottom: 8, fontFamily: "monospace" }}>{f.component}</div>
              <p style={{ fontSize: 13.5, color: "#46433f", lineHeight: 1.55, margin: "0 0 4px" }}><b>Issue.</b> {f.issue}</p>
              <p style={{ fontSize: 13.5, color: "#46433f", lineHeight: 1.55, margin: "0 0 14px" }}><b>Benefit.</b> {f.benefit}</p>

              <ComparisonHarness current={f.current} recommended={f.recommended} controls={f.controls} />
              <Technical f={f} />
              <ReviewControl id={f.id} review={review} onSet={set} />
            </article>
          );
        })}
        {filtered.length === 0 && <p style={{ fontSize: 13, color: "#9a948c" }}>No findings match these filters.</p>}
      </section>

      {/* Approved summary */}
      {approved.length > 0 && (
        <section style={{ marginTop: 28, padding: 18, borderRadius: 14, background: "rgba(31,138,74,0.06)", border: "1px solid rgba(31,138,74,0.25)" }}>
          <h3 style={{ fontSize: 15, fontWeight: 700, margin: "0 0 8px", color: "#1F6E47" }}>Approved recommendations ({approved.length}) — implementation shortlist</h3>
          <ol style={{ margin: 0, paddingLeft: 20, display: "grid", gap: 6 }}>
            {approved.map((f) => (
              <li key={f.id} style={{ fontSize: 13, color: "#2d1810" }}>
                <b>{f.title}</b> <span style={{ color: "#6b6560" }}>· {f.canonical ? "canonical" : "page"} · {f.complexity} · {f.scope}</span>
                {reviews[f.id]?.note && <div style={{ fontSize: 12, color: "#6b6560", fontStyle: "italic" }}>“{reviews[f.id]!.note}”</div>}
              </li>
            ))}
          </ol>
        </section>
      )}
    </div>
  );
}
