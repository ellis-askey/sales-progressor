"use client";

// Dev-only prototype (v2): the redesigned first-login EMPTY STATE for the /agent/*
// family, shown on Reminders with the REAL content. Renders on the actual app
// background (AppBackground) with the real --agent-* tokens, so it previews exactly
// as applied. Changes vs today: the hero image art is replaced by a stone CSS curve;
// the three info cards move to the right column (icon LEFT, thin-bold titles,
// tightened); and an ambient ghost of the populated page sits beneath, depth-faded
// so it reads as a hint, never a loading state. Hero title/subtext/CTA are the REAL
// ones, untouched. Toggle Light/Dark + Replay bottom-right. 404 in production.

import "@/app/agent/styles/themes.css";
import "@/app/agent/styles/agent-system.css";

import { useState, useEffect, type CSSProperties } from "react";
import { notFound } from "next/navigation";
import Link from "next/link";
import { Plus, Bell, UsersThree, ShieldWarning } from "@phosphor-icons/react";
import AppBackground from "@/components/decor/AppBackground";

type Theme = "light" | "dark";
const rise = (d: string): CSSProperties => ({ ["--d"]: d } as CSSProperties);

// The real Reminders empty-state content (components/agent/RemindersEmptyState.tsx),
// default progressor-with-clients variant — verbatim, so the preview is faithful.
const HERO = {
  title: "Your chases will appear here",
  subtext: "As your clients' sales progress, we'll bring every chase and follow-up together so nothing gets overlooked.",
  cta: { label: "Add a new sale", href: "/agent/transactions/new" },
};
const CARDS = [
  { tint: "var(--agent-coral-deep)", Icon: Bell, title: "Chases surface automatically", desc: "See what needs chasing and when, as each sale progresses." },
  { tint: "#2f74e0", Icon: UsersThree, title: "Know who to follow up with", desc: "Identify who's responsible for the next update, so you're chasing the right person." },
  { tint: "#0f9d6b", Icon: ShieldWarning, title: "Keep every sale moving", desc: "See overdue and upcoming chases at a glance, so outstanding work doesn't get forgotten." },
];

export default function EmptyStateV2DevPage() {
  if (process.env.NODE_ENV === "production") notFound();
  const [theme, setTheme] = useState<Theme>("light");
  const [runId, setRunId] = useState(0);

  // Drive the real app background + token theme off <html data-theme>, exactly as
  // the shell does. "sunset" is the light default.
  useEffect(() => {
    const prev = document.documentElement.dataset.theme;
    document.documentElement.dataset.theme = theme === "dark" ? "dark" : "sunset";
    return () => { if (prev) document.documentElement.dataset.theme = prev; };
  }, [theme]);

  return (
    <div className="es" data-es-theme={theme}>
      <AppBackground />

      {/* Faux app chrome — unchanged shell, for context only. */}
      <header className="es-top">
        <div className="es-search"><SearchIcon /><span>Search…</span><kbd>⌘K</kbd></div>
        <div className="es-seg"><button className="on" type="button">All</button><button type="button">Mine</button></div>
        <div className="es-top-right">
          <span className="es-asof">As of 11:14</span>
          <span className="es-icbtn"><MoonIcon /></span>
          <span className="es-icbtn"><BellIcon /></span>
          <span className="es-avatar">TA</span>
        </div>
      </header>

      <main className="es-wrap" key={runId}>
        <h1 className="es-title es-rise" style={rise("0.04s")}>Reminders</h1>

        <div className="es-grid">
          {/* ── Hero (real content; art → stone curve) ─────────────────── */}
          <section className="es-hero agent-canon-cta es-rise" style={rise("0.12s")}>
            <StoneCurve />
            <div className="es-hero-body">
              <p className="es-hero-title">{HERO.title}</p>
              <p className="es-hero-sub">{HERO.subtext}</p>
              <Link href={HERO.cta.href} className="agent-btn agent-btn-primary agent-btn-md es-hero-cta">
                <Plus size={16} weight="bold" />
                {HERO.cta.label}
              </Link>
            </div>
          </section>

          {/* ── The three info cards → right column, icon-left ─────────── */}
          <div className="es-aside">
            {CARDS.map((c, i) => (
              <aside className="es-card es-rise" style={rise(`${0.2 + i * 0.07}s`)} key={c.title}>
                <span className="es-ic" style={{ color: c.tint }}><c.Icon size={22} weight="regular" /></span>
                <div className="es-card-body">
                  <p className="es-card-title">{c.title}</p>
                  <p className="es-card-desc">{c.desc}</p>
                </div>
              </aside>
            ))}
          </div>
        </div>

        {/* ── Ambient ghost of the populated page (never "loading") ───── */}
        <div className="es-ghost es-rise" style={rise("0.42s")} aria-hidden="true">
          <div className="es-sheen" />
          {GHOST_ROWS.map((r, i) => (
            <div className="es-grow" key={i} style={{ opacity: r.o }}>
              <span className="es-gav" />
              <span className="es-glines">
                <span className="es-gbar" style={{ width: r.a }} />
                <span className="es-gbar es-gbar-sm" style={{ width: r.b }} />
              </span>
              <span className="es-gpill" />
              <span className="es-gmeta">
                <span className="es-gchip" /><span className="es-gbar es-gbar-tiny" style={{ width: 52 }} />
                <span className="es-gchip" /><span className="es-gbar es-gbar-tiny" style={{ width: 40 }} />
              </span>
            </div>
          ))}
        </div>
      </main>

      <div className="es-devbar">
        <button type="button" onClick={() => setTheme((t) => (t === "light" ? "dark" : "light"))}>{theme === "light" ? "Dark" : "Light"}</button>
        <button type="button" onClick={() => setRunId((n) => n + 1)}>Replay</button>
      </div>

      <style>{styles}</style>
    </div>
  );
}

const GHOST_ROWS = [
  { a: "44%", b: "26%", o: 1 },
  { a: "50%", b: "20%", o: 0.82 },
  { a: "38%", b: "30%", o: 0.62 },
  { a: "47%", b: "23%", o: 0.42 },
  { a: "42%", b: "18%", o: 0.26 },
];

// ── The stone curve (single smooth swell; replaces the hero image) ──────────
function StoneCurve() {
  return (
    <svg className="es-stone" viewBox="0 0 640 300" preserveAspectRatio="none" aria-hidden="true">
      <defs>
        <linearGradient id="es-stone-g" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" className="es-sg0" />
          <stop offset="1" className="es-sg1" />
        </linearGradient>
      </defs>
      <path fill="url(#es-stone-g)" d="M0,196 C182,190 326,120 640,72 L640,300 L0,300 Z" />
    </svg>
  );
}

// ── Chrome icons (inline; standalone page) ──────────────────────────────────
function SearchIcon() { return <svg width="15" height="15" viewBox="0 0 24 24" fill="none" aria-hidden="true"><circle cx="11" cy="11" r="7" stroke="currentColor" strokeWidth="2" /><path d="m20 20-3.5-3.5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /></svg>; }
function MoonIcon() { return <svg width="15" height="15" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5Z" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" /></svg>; }
function BellIcon() { return <svg width="15" height="15" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M6 9a6 6 0 1 1 12 0c0 5 2 6 2 6H4s2-1 2-6Z" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" /><path d="M10 19a2 2 0 0 0 4 0" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" /></svg>; }

const styles = `
.es {
  /* Stone curve + ghost have no app token; defined here, theme-aware. */
  --es-card: #ffffff;
  --es-sg0: #ece7de;
  --es-sg1: #e0d9cc;
  --es-ghost: #e7e1d6;
  --es-ghost-2: #ede8df;
  --es-sheen: rgba(255,255,255,0.55);

  position: relative; min-height: 100vh;
  color: var(--agent-text-primary);
  font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
  -webkit-font-smoothing: antialiased;
}
:root[data-theme="dark"] .es {
  --es-card: #17161a;
  --es-sg0: #2a2824;
  --es-sg1: #332f29;
  --es-ghost: #26242a;
  --es-ghost-2: #2d2b31;
  --es-sheen: rgba(255,255,255,0.06);
}

/* ── Top bar (context chrome) ─────────────────────────────────────────── */
.es-top { display: flex; align-items: center; gap: 16px; padding: 14px 28px; max-width: 1240px; margin: 0 auto; }
.es-search { display: flex; align-items: center; gap: 9px; flex: 1; max-width: 520px; height: 42px; padding: 0 14px; border-radius: 12px; background: var(--agent-glass-bg-strong); -webkit-backdrop-filter: blur(14px) saturate(120%); backdrop-filter: blur(14px) saturate(120%); border: 1px solid var(--agent-border-subtle); color: var(--agent-text-muted); font-size: 14px; }
.es-search kbd { margin-left: auto; font: inherit; font-size: 11px; color: var(--agent-text-muted); border: 1px solid var(--agent-border-subtle); border-radius: 5px; padding: 1px 6px; }
.es-seg { display: inline-flex; background: var(--agent-glass-bg-strong); -webkit-backdrop-filter: blur(14px); backdrop-filter: blur(14px); border: 1px solid var(--agent-border-subtle); border-radius: 11px; padding: 3px; }
.es-seg button { appearance: none; border: none; background: none; font: inherit; font-size: 13.5px; font-weight: 650; color: var(--agent-text-muted); padding: 6px 15px; border-radius: 8px; cursor: default; }
.es-seg button.on { background: var(--agent-coral-deep); color: #fff; }
.es-top-right { display: flex; align-items: center; gap: 12px; }
.es-asof { font-size: 12.5px; font-weight: 600; color: var(--agent-text-muted); }
.es-icbtn { width: 32px; height: 32px; display: grid; place-items: center; border-radius: 9px; color: var(--agent-text-muted); border: 1px solid var(--agent-border-subtle); background: var(--agent-glass-bg-subtle); }
.es-avatar { width: 34px; height: 34px; border-radius: 50%; display: grid; place-items: center; font-size: 12px; font-weight: 800; color: #fff; background: linear-gradient(145deg, #ff8a65, #e55b3d); }

/* ── Content ──────────────────────────────────────────────────────────── */
.es-wrap { max-width: 1240px; margin: 0 auto; padding: 16px 28px 130px; }
.es-title { font-size: var(--agent-text-h1); font-weight: 700; letter-spacing: var(--agent-tracking-tight); margin: 6px 0 20px; }

.es-grid { display: grid; grid-template-columns: 1.55fr 1fr; gap: 18px; align-items: stretch; }
.es-aside { display: flex; flex-direction: column; gap: 14px; }

/* Hero — solid card, stone curve, real content */
.es-hero {
  position: relative; overflow: hidden; isolation: isolate;
  background: var(--es-card); border: 1px solid var(--agent-border-subtle);
  border-radius: var(--agent-radius-xl); padding: 30px 34px; min-height: 236px;
  box-shadow: 0 1px 2px rgba(45,24,16,0.04), 0 14px 40px -24px rgba(45,24,16,0.22);
}
.es-stone { position: absolute; left: 0; right: 0; bottom: 0; width: 100%; height: 76%; z-index: 0; display: block; }
.es-sg0 { stop-color: var(--es-sg0); }
.es-sg1 { stop-color: var(--es-sg1); }
.es-hero-body { position: relative; z-index: 1; max-width: 430px; }
/* Thin-bold — matches the real hero (weight 600) and the property-file address line */
.es-hero-title { margin: 0 0 9px; font-size: var(--agent-text-h2); font-weight: 600; letter-spacing: var(--agent-tracking-tight); color: var(--agent-text-primary); }
.es-hero-sub { margin: 0 0 22px; font-size: 13.5px; line-height: 1.6; color: var(--agent-text-secondary); max-width: 380px; }
.es-hero-cta { text-decoration: none; width: fit-content; }

/* Secondary cards — icon LEFT, thin-bold title, tightened */
.es-card {
  display: flex; gap: 14px; align-items: flex-start; flex: 1;
  background: var(--es-card); border: 1px solid var(--agent-border-subtle);
  border-radius: var(--agent-radius-lg); padding: 17px 19px;
  box-shadow: 0 1px 2px rgba(45,24,16,0.04), 0 10px 28px -22px rgba(45,24,16,0.18);
  transition: border-color .18s ease, transform .18s ease, box-shadow .18s ease;
}
.es-card:hover { border-color: var(--agent-border-strong); transform: translateY(-2px); box-shadow: 0 1px 2px rgba(45,24,16,0.05), 0 16px 34px -22px rgba(45,24,16,0.28); }
.es-ic { flex: none; margin-top: 1px; display: inline-flex; }
.es-card-body { min-width: 0; }
.es-card-title { margin: 0 0 4px; font-size: 15px; font-weight: 600; letter-spacing: var(--agent-tracking-tight); color: var(--agent-text-primary); }
.es-card-desc { margin: 0; font-size: 12.5px; line-height: 1.5; color: var(--agent-text-secondary); }

/* ── Ambient ghost ────────────────────────────────────────────────────── */
.es-ghost {
  position: relative; margin-top: 26px; padding: 2px 6px 0;
  -webkit-mask-image: linear-gradient(to bottom, #000 0%, #000 22%, transparent 94%);
  mask-image: linear-gradient(to bottom, #000 0%, #000 22%, transparent 94%);
}
.es-grow { display: flex; align-items: center; gap: 15px; padding: 15px 12px; border-top: 1px solid var(--agent-border-subtle); }
.es-grow:first-of-type { border-top: none; }
.es-gav { width: 38px; height: 38px; flex: none; border-radius: 50%; background: var(--es-ghost); }
.es-glines { flex: 1; display: flex; flex-direction: column; gap: 8px; }
.es-gbar { height: 11px; border-radius: 6px; background: var(--es-ghost); display: block; }
.es-gbar-sm { height: 9px; background: var(--es-ghost-2); }
.es-gbar-tiny { height: 9px; }
.es-gpill { width: 72px; height: 22px; flex: none; border-radius: 999px; background: var(--es-ghost-2); }
.es-gmeta { display: flex; align-items: center; gap: 9px; flex: none; }
.es-gchip { width: 24px; height: 24px; flex: none; border-radius: 7px; background: var(--es-ghost); }

/* Slow, low-contrast sheen that sweeps then rests — ambient, not a pulse. */
.es-sheen { position: absolute; inset: 0; z-index: 2; pointer-events: none; background: linear-gradient(105deg, transparent 40%, var(--es-sheen) 50%, transparent 60%); background-size: 280% 100%; animation: es-sheen 7s ease-in-out infinite; opacity: 0.6; }
@keyframes es-sheen { 0% { background-position: 170% 0; } 60% { background-position: -90% 0; } 100% { background-position: -90% 0; } }

/* ── Entrance: staggered fade-rise with a brief blur-in ───────────────── */
.es-rise { animation: es-rise 0.62s cubic-bezier(.2,.7,.3,1) both; animation-delay: var(--d, 0s); }
@keyframes es-rise { from { opacity: 0; transform: translateY(12px); filter: blur(6px); } 60% { filter: blur(0); } to { opacity: 1; transform: translateY(0); filter: blur(0); } }

/* ── Responsive ───────────────────────────────────────────────────────── */
@media (max-width: 940px) {
  .es-grid { grid-template-columns: 1fr; }
  .es-aside { flex-direction: row; }
  .es-card { flex-direction: column; }
}
@media (max-width: 640px) {
  .es-aside { flex-direction: column; }
  .es-card { flex-direction: row; }
  .es-top-right .es-asof { display: none; }
  .es-wrap, .es-top { padding-left: 18px; padding-right: 18px; }
}
@media (prefers-reduced-motion: reduce) {
  .es-rise { animation: none; }
  .es-sheen { animation: none; opacity: 0; }
}

/* ── Dev controls ─────────────────────────────────────────────────────── */
.es-devbar { position: fixed; bottom: 18px; right: 18px; display: flex; gap: 8px; z-index: 50; }
.es-devbar button { appearance: none; cursor: pointer; font: inherit; font-size: 12px; font-weight: 700; padding: 8px 14px; border-radius: 10px; color: var(--agent-text-primary); background: var(--agent-glass-bg-strong); -webkit-backdrop-filter: blur(14px); backdrop-filter: blur(14px); border: 1px solid var(--agent-border-strong); box-shadow: 0 6px 20px -8px rgba(0,0,0,0.3); }
.es-devbar button:hover { border-color: var(--agent-coral-deep); color: var(--agent-coral-deep); }
`;
