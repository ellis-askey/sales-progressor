"use client";

// Shared empty-state scaffold for the /agent/* family (Hub, Reminders, All files,
// To-do, Updates, Auto-emails, Chains, Owner home, Partners, Analytics, Enquiries,
// Completions). The approved v2 treatment, extracted so every page stays in lockstep:
//
//   - EmptyStateHero: a solid card with a stone CSS curve (no hero image), the page's
//     real title + subtext, and a CTA slot. The caller passes title/subtext/cta
//     verbatim — this component never decides WHAT shows, only how it looks.
//   - EmptyStateCard: an icon-left card (large coloured icon, thin-bold title, body,
//     optional action slot) for the right column.
//   - EmptyStateLayout: lays the hero left + cards right, with a bespoke ghost of the
//     populated page beneath (depth-faded so it reads as a hint, never "loading"),
//     and a staggered fade-rise entrance. Design reviewed at /dev/empty-states-all.
//
// Visual only. Gating, variants, strings, CTAs and behaviour are the caller's —
// unchanged by this migration.

import type { ReactNode, CSSProperties } from "react";

export type EmptyGhost =
  | "hub" | "reminders" | "files" | "todo" | "updates" | "autoemails"
  | "chains" | "owner" | "partners" | "analytics" | "enquiries" | "completions";

type Tint = "coral" | "blue" | "green";
const TINT: Record<Tint, string> = {
  coral: "var(--agent-coral-deep)",
  blue: "#2f74e0",
  green: "#0f9d6b",
};

export function EmptyStateHero({
  title, subtext, cta,
}: {
  title: ReactNode;
  subtext: ReactNode;
  cta?: ReactNode;
}) {
  return (
    <section className="est-hero">
      <SunlitSweep />
      <div className="est-hero-body">
        <p className="est-hero-title">{title}</p>
        <p className="est-hero-sub">{subtext}</p>
        {cta && <div className="est-cta-row">{cta}</div>}
      </div>
    </section>
  );
}

export function EmptyStateCard({
  tint, icon, iconSrc, title, desc, cta,
}: {
  tint: Tint;
  icon?: ReactNode;      // a Phosphor icon element, coloured via the tint
  iconSrc?: string;      // or an image (grounded in a tinted chip)
  title: ReactNode;
  desc: ReactNode;
  cta?: ReactNode;       // optional per-card action (preserved where a page has one)
}) {
  return (
    <article className="est-card">
      {iconSrc
        ? <span className="est-ic est-ic-chip" style={{ background: `color-mix(in srgb, ${TINT[tint]} 12%, transparent)` }}><img src={iconSrc} alt="" className="est-ic-img" /></span>
        : <span className="est-ic" style={{ color: TINT[tint] }}>{icon}</span>}
      <div className="est-card-body">
        <p className="est-card-title">{title}</p>
        <p className="est-card-desc">{desc}</p>
        {cta && <div className="est-card-cta">{cta}</div>}
      </div>
    </article>
  );
}

export function EmptyStateLayout({
  hero, aside, ghost, footer,
}: {
  hero: ReactNode;
  aside: ReactNode;
  ghost: EmptyGhost;
  // Optional full-width element between the two columns and the ghost — used where
  // a page carries a functional bar below its cards (e.g. Hub's "Finish setup").
  footer?: ReactNode;
}) {
  return (
    <div className="est-root">
      <div className="est-grid">
        {hero}
        <div className="est-aside">{aside}</div>
      </div>
      {footer && <div className="est-footer">{footer}</div>}
      <div className="est-ghost" aria-hidden="true">
        <div className="est-sheen" />
        <Ghost type={ghost} />
      </div>
      <style>{EST_CSS}</style>
    </div>
  );
}

// Sunlit-pearl decorative sweep (approved mockup). A single SVG layer behind the
// hero content, clipped to the card's rounded corners by the hero's overflow:hidden.
// Coords are percentages of the card (viewBox 0 0 100 100, preserveAspectRatio none):
// the top edge enters the left at ~83% down, dips to ~86% by the first fifth, then
// sweeps up to meet the right edge at ~23% down, easing almost flat at the edge. The
// whole area below is filled — a warm-pearl → grey-blue → pale-blue gradient, with a
// broad low-opacity warm highlight for the daylight effect.
const SWEEP_D = "M0,83 C8,84.5 14,86 20,86 C44,85 78,27 100,23 L100,100 L0,100 Z";
function SunlitSweep() {
  return (
    <svg className="est-sweep" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
      <defs>
        <linearGradient id="est-sweep-base" gradientUnits="userSpaceOnUse" x1="0" y1="100" x2="100" y2="26">
          <stop offset="0" className="est-sw0" />
          <stop offset="0.55" className="est-sw1" />
          <stop offset="1" className="est-sw2" />
        </linearGradient>
        <radialGradient id="est-sweep-glow" gradientUnits="userSpaceOnUse" cx="50" cy="80" r="60">
          <stop offset="0" className="est-glow-a" />
          <stop offset="1" className="est-glow-b" />
        </radialGradient>
      </defs>
      <path fill="url(#est-sweep-base)" d={SWEEP_D} />
      <path fill="url(#est-sweep-glow)" d={SWEEP_D} />
    </svg>
  );
}

// ── Bespoke per-page ghosts ─────────────────────────────────────────────────
// Each mirrors its page's real populated layout. Monochrome + depth-faded, so the
// distinction is structural, never "loading". Row opacity steps down; the block
// also masks to transparent at the bottom.
const fade = (i: number): CSSProperties => ({ opacity: Math.max(0.16, 1 - i * 0.19) });

function Ghost({ type }: { type: EmptyGhost }) {
  switch (type) {
    case "hub": return <GHub />;
    case "files": return <GFiles />;
    case "todo": return <GTodo />;
    case "updates": return <GUpdates />;
    case "autoemails": return <GAutoEmails />;
    case "chains": return <GChains />;
    case "owner": return <GOwner />;
    case "partners": return <GPartners />;
    case "analytics": return <GAnalytics />;
    case "enquiries": return <GEnquiries />;
    case "completions": return <GCompletions />;
    default: return <GReminders />;
  }
}

function GReminders() {
  const w = [["46%", "26%"], ["52%", "20%"], ["38%", "30%"], ["47%", "23%"], ["42%", "18%"]];
  return <>{w.map(([a, b], i) => (
    <div className="g-row" key={i} style={fade(i)}>
      <span className="g-chip" />
      <span className="g-lines"><span className="g-bar" style={{ width: a }} /><span className="g-bar sm" style={{ width: b }} /></span>
      <span className="g-pill" style={{ width: 72 }} />
      <span className="g-meta"><span className="g-chip" /><span className="g-bar tiny" style={{ width: 50 }} /><span className="g-chip" /><span className="g-bar tiny" style={{ width: 38 }} /></span>
    </div>
  ))}</>;
}
function GHub() {
  return (
    <>
      <div className="g-stats">{[0, 1, 2, 3].map((i) => <span className="g-stat" key={i} />)}</div>
      {[0, 1, 2].map((i) => (
        <div className="g-row" key={i} style={fade(i)}>
          <span className="g-av" />
          <span className="g-lines"><span className="g-bar" style={{ width: ["40%", "48%", "36%"][i] }} /><span className="g-bar sm" style={{ width: "22%" }} /></span>
          <span className="g-prog" style={{ width: 150 }} />
          <span className="g-pill" style={{ width: 56 }} />
        </div>
      ))}
    </>
  );
}
function GFiles() {
  const w = ["42%", "50%", "38%", "46%", "40%"];
  return <>{w.map((a, i) => (
    <div className="g-row" key={i} style={fade(i)}>
      <span className="g-lines"><span className="g-bar" style={{ width: a }} /><span className="g-bar sm" style={{ width: "24%" }} /></span>
      <span className="g-bar" style={{ width: 130 }} />
      <span className="g-dot" />
      <span className="g-pill" style={{ width: 78 }} />
    </div>
  ))}</>;
}
function GTodo() {
  const w = ["52%", "44%", "60%", "40%", "48%"];
  return <>{w.map((a, i) => (
    <div className="g-row" key={i} style={fade(i)}>
      <span className="g-check" />
      <span className="g-bar" style={{ flex: "none", width: a }} />
      <span style={{ flex: 1 }} />
      <span className="g-pill" style={{ width: 66 }} />
    </div>
  ))}</>;
}
function GUpdates() {
  return (
    <>
      <span className="g-datelabel" />
      {[0, 1, 2].map((i) => (
        <div className="g-feed" key={i} style={fade(i)}>
          <span className="g-av" />
          <span className="g-lines g-lines-tall">
            <span className="g-bar" style={{ width: "34%" }} />
            <span className="g-bar sm" style={{ width: "88%" }} />
            <span className="g-bar sm" style={{ width: "72%" }} />
          </span>
          <span className="g-bar tiny" style={{ width: 44, alignSelf: "flex-start", marginTop: 4 }} />
        </div>
      ))}
    </>
  );
}
function GAutoEmails() {
  const w = [["48%", "30%"], ["42%", "26%"], ["52%", "22%"], ["40%", "28%"], ["46%", "24%"]];
  return <>{w.map(([a, b], i) => (
    <div className="g-row" key={i} style={fade(i)}>
      <span className="g-chip g-chip-env" />
      <span className="g-lines"><span className="g-bar" style={{ width: a }} /><span className="g-bar sm" style={{ width: b }} /></span>
      <span className="g-pill" style={{ width: 64 }} />
      <span className="g-bar tiny" style={{ width: 40 }} />
    </div>
  ))}</>;
}
function GChains() {
  return (
    <div className="g-chain">
      {[0, 1, 2, 3].map((i) => (
        <div key={i} style={fade(i)}>
          {i > 0 && <span className="g-conn" />}
          <div className="g-link">
            <span className="g-tile" />
            <span className="g-lines"><span className="g-bar" style={{ width: ["44%", "52%", "40%", "48%"][i] }} /><span className="g-bar sm" style={{ width: "28%" }} /></span>
            <span className="g-pill" style={{ width: 70 }} />
          </div>
        </div>
      ))}
    </div>
  );
}
function GOwner() {
  return <>{[0, 1, 2, 3].map((i) => (
    <div className="g-row" key={i} style={fade(i)}>
      <span className="g-tile" />
      <span className="g-lines"><span className="g-bar" style={{ width: ["36%", "44%", "32%", "40%"][i] }} /><span className="g-bar sm" style={{ width: "26%" }} /></span>
      <span className="g-num"><span className="g-bar" style={{ width: 30, height: 16 }} /><span className="g-bar tiny" style={{ width: 22, marginTop: 5 }} /></span>
    </div>
  ))}</>;
}
function GPartners() {
  return <>{[0, 1, 2].map((i) => (
    <div className="g-row g-card-row" key={i} style={fade(i)}>
      <span className="g-tile" />
      <span className="g-lines"><span className="g-bar" style={{ width: ["40%", "48%", "36%"][i] }} /><span className="g-bar sm" style={{ width: "30%" }} /></span>
      <span className="g-pill" style={{ width: 54 }} />
    </div>
  ))}</>;
}
function GAnalytics() {
  const bars = [52, 74, 61, 88, 70, 96, 80, 108, 92, 120];
  return (
    <div className="g-analytics">
      <div className="g-stats">{[0, 1, 2].map((i) => <span className="g-stat" key={i} />)}</div>
      <div className="g-bars">{bars.map((h, i) => <span className="g-cbar" key={i} style={{ height: h }} />)}</div>
    </div>
  );
}
function GEnquiries() {
  const w = [["44%", "28%"], ["50%", "24%"], ["40%", "30%"], ["46%", "22%"], ["42%", "26%"]];
  return <>{w.map(([a, b], i) => (
    <div className="g-row" key={i} style={fade(i)}>
      <span className="g-dot g-dot-lg" />
      <span className="g-lines"><span className="g-bar" style={{ width: a }} /><span className="g-bar sm" style={{ width: b }} /></span>
      <span className="g-pill" style={{ width: 84 }} />
      <span className="g-chip" />
    </div>
  ))}</>;
}
function GCompletions() {
  const w = ["44%", "50%", "38%", "46%"];
  return <>{w.map((a, i) => (
    <div className="g-row" key={i} style={fade(i)}>
      <span className="g-av" />
      <span className="g-lines"><span className="g-bar" style={{ width: a }} /><span className="g-bar sm" style={{ width: "26%" }} /></span>
      <span className="g-datebox" />
    </div>
  ))}</>;
}

const EST_CSS = `
.est-root {
  --est-card: #ffffff;
  /* Sunlit-pearl sweep: warm pearl (lower-left) → warm grey-blue → pale blue-grey (right). */
  --est-sw0: #f6f4f2; --est-sw1: #e9ecf2; --est-sw2: #d7e2ef;
  --est-glow: #fbe6d6; --est-glow-o: 0.42;
  /* Skeleton (ghost) in light mode: translucent slate so the warm-to-cool
     background shows through. Main bars / smaller bars + pills / dividers. */
  --est-ghost: rgba(71, 85, 105, 0.14); --est-ghost-2: rgba(71, 85, 105, 0.08); --est-ghost-div: rgba(71, 85, 105, 0.05);
  --est-sheen: rgba(255,255,255,0.55);
  position: relative;
}
:root[data-theme="dark"] .est-root {
  --est-card: #17161a;
  --est-sw0: #201f23; --est-sw1: #232833; --est-sw2: #2b3542;
  --est-glow: #3a2d26; --est-glow-o: 0.26;
  --est-ghost: #26242a; --est-ghost-2: #2d2b31; --est-ghost-div: rgba(255,255,255,0.06);
  --est-sheen: rgba(255,255,255,0.06);
}

.est-grid { display: grid; grid-template-columns: 1.55fr 1fr; gap: 18px; align-items: stretch; }
.est-aside { display: flex; flex-direction: column; gap: 14px; }

.est-hero { position: relative; overflow: hidden; isolation: isolate; background: var(--est-card); border: 1px solid var(--agent-border-subtle); border-radius: var(--agent-radius-xl); padding: 30px 34px; min-height: 236px; box-shadow: 0 1px 2px rgba(45,24,16,0.04), 0 14px 40px -24px rgba(45,24,16,0.22); }
.est-sweep { position: absolute; inset: 0; width: 100%; height: 100%; z-index: 0; display: block; }
.est-sw0 { stop-color: var(--est-sw0); }
.est-sw1 { stop-color: var(--est-sw1); }
.est-sw2 { stop-color: var(--est-sw2); }
.est-glow-a { stop-color: var(--est-glow); stop-opacity: var(--est-glow-o, 0.42); }
.est-glow-b { stop-color: var(--est-glow); stop-opacity: 0; }
.est-hero-body { position: relative; z-index: 1; max-width: 440px; }
.est-hero-title { margin: 0 0 9px; font-size: var(--agent-text-h2); font-weight: 600; letter-spacing: var(--agent-tracking-tight); color: var(--agent-text-primary); }
.est-hero-sub { margin: 0 0 22px; font-size: 13.5px; line-height: 1.6; color: var(--agent-text-secondary); max-width: 400px; }
.est-cta-row { display: flex; gap: 10px; flex-wrap: wrap; align-items: center; }

.est-card { display: flex; gap: 15px; align-items: flex-start; flex: 1; background: var(--est-card); border: 1px solid var(--agent-border-subtle); border-radius: var(--agent-radius-lg); padding: 18px 20px; box-shadow: 0 1px 2px rgba(45,24,16,0.04), 0 10px 28px -22px rgba(45,24,16,0.18); transition: border-color .18s ease, transform .18s ease, box-shadow .18s ease; }
.est-card:hover { border-color: var(--agent-border-strong); transform: translateY(-2px); box-shadow: 0 1px 2px rgba(45,24,16,0.05), 0 16px 34px -22px rgba(45,24,16,0.28); }
.est-ic { flex: none; margin-top: 1px; width: 38px; font-size: 34px; line-height: 1; display: inline-flex; justify-content: center; }
.est-ic-chip { width: 44px; height: 44px; border-radius: 12px; align-items: center; font-size: 0; }
.est-ic-img { width: 28px; height: 28px; object-fit: contain; }
.est-card-body { min-width: 0; }
.est-card-title { margin: 0 0 4px; font-size: 15px; font-weight: 600; letter-spacing: var(--agent-tracking-tight); color: var(--agent-text-primary); }
.est-card-desc { margin: 0; font-size: 12.5px; line-height: 1.5; color: var(--agent-text-secondary); }
.est-card-cta { margin-top: 12px; }
.est-footer { margin-top: 16px; }

/* ── Ghost shell + atoms ──────────────────────────────────────────────── */
.est-ghost { position: relative; margin-top: 26px; padding: 2px 6px 0; -webkit-mask-image: linear-gradient(to bottom, #000 0%, #000 22%, transparent 94%); mask-image: linear-gradient(to bottom, #000 0%, #000 22%, transparent 94%); }
.est-ghost .g-row { display: flex; align-items: center; gap: 15px; padding: 15px 12px; border-top: 1px solid var(--est-ghost-div); }
.est-ghost .g-row:first-child { border-top: none; }
.est-ghost .g-av { width: 38px; height: 38px; flex: none; border-radius: 50%; background: var(--est-ghost); }
.est-ghost .g-tile { width: 42px; height: 42px; flex: none; border-radius: 11px; background: var(--est-ghost); }
.est-ghost .g-chip { width: 24px; height: 24px; flex: none; border-radius: 7px; background: var(--est-ghost); }
.est-ghost .g-chip-env { border-radius: 6px; }
.est-ghost .g-check { width: 22px; height: 22px; flex: none; border-radius: 50%; border: 2px solid var(--est-ghost); box-sizing: border-box; }
.est-ghost .g-bar { height: 11px; border-radius: 6px; background: var(--est-ghost); display: block; }
.est-ghost .g-bar.sm { height: 9px; background: var(--est-ghost-2); }
.est-ghost .g-bar.tiny { height: 9px; }
.est-ghost .g-lines { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 8px; }
.est-ghost .g-lines-tall { gap: 9px; }
.est-ghost .g-pill { height: 22px; flex: none; border-radius: 999px; background: var(--est-ghost-2); }
.est-ghost .g-dot { width: 12px; height: 12px; flex: none; border-radius: 50%; background: var(--est-ghost); }
.est-ghost .g-dot-lg { width: 14px; height: 14px; }
.est-ghost .g-meta { display: flex; align-items: center; gap: 9px; flex: none; }
.est-ghost .g-prog { height: 7px; flex: none; border-radius: 4px; background: var(--est-ghost-2); }
.est-ghost .g-num { display: flex; flex-direction: column; align-items: flex-end; flex: none; }
.est-ghost .g-stats { display: flex; gap: 14px; margin-bottom: 22px; }
.est-ghost .g-stat { flex: 1; height: 60px; border-radius: 12px; background: var(--est-ghost); }
.est-ghost .g-analytics { padding-top: 2px; }
.est-ghost .g-bars { display: flex; align-items: flex-end; gap: 14px; height: 132px; padding: 0 2px; }
.est-ghost .g-cbar { flex: 1; border-radius: 6px 6px 0 0; background: var(--est-ghost); }
.est-ghost .g-datelabel { display: block; width: 88px; height: 12px; border-radius: 6px; background: var(--est-ghost-2); margin: 4px 12px 14px; }
.est-ghost .g-feed { display: flex; align-items: flex-start; gap: 15px; padding: 16px 12px; border-top: 1px solid var(--est-ghost-div); }
.est-ghost .g-feed:first-of-type { border-top: none; }
.est-ghost .g-chain { padding: 4px 12px; }
.est-ghost .g-conn { display: block; width: 2px; height: 16px; margin: 0 0 0 21px; background: var(--est-ghost); }
.est-ghost .g-link { display: flex; align-items: center; gap: 15px; padding: 14px; border-radius: 14px; border: 1px solid var(--est-ghost-div); background: var(--est-card); }
.est-ghost .g-card-row { border-top: none; margin-bottom: 12px; padding: 16px; border: 1px solid var(--est-ghost-div); border-radius: 14px; background: var(--est-card); }
.est-ghost .g-datebox { width: 92px; height: 44px; flex: none; border-radius: 11px; background: var(--est-ghost); }

.est-sheen { position: absolute; inset: 0; z-index: 2; pointer-events: none; background: linear-gradient(105deg, transparent 40%, var(--est-sheen) 50%, transparent 60%); background-size: 280% 100%; animation: est-sheen 7s ease-in-out infinite; opacity: 0.6; }
@keyframes est-sheen { 0% { background-position: 170% 0; } 60% { background-position: -90% 0; } 100% { background-position: -90% 0; } }

/* Staggered fade-rise entrance (structural; no classes needed on children) */
.est-grid > .est-hero, .est-aside > *, .est-footer, .est-ghost { animation: est-rise 0.6s cubic-bezier(.2,.7,.3,1) both; }
.est-grid > .est-hero { animation-delay: .08s; }
.est-aside > *:nth-child(1) { animation-delay: .16s; }
.est-aside > *:nth-child(2) { animation-delay: .23s; }
.est-aside > *:nth-child(3) { animation-delay: .30s; }
.est-aside > *:nth-child(4) { animation-delay: .37s; }
.est-footer { animation-delay: .40s; }
.est-ghost { animation-delay: .46s; }
@keyframes est-rise { from { opacity: 0; transform: translateY(12px); filter: blur(6px); } 60% { filter: blur(0); } to { opacity: 1; transform: translateY(0); filter: blur(0); } }

@media (max-width: 940px) {
  .est-grid { grid-template-columns: 1fr; }
  .est-aside { flex-direction: row; }
  .est-card { flex-direction: column; }
}
@media (max-width: 640px) {
  .est-aside { flex-direction: column; }
  .est-card { flex-direction: row; }
}
@media (prefers-reduced-motion: reduce) {
  .est-grid > .est-hero, .est-aside > *, .est-footer, .est-ghost { animation: none; }
  .est-sheen { animation: none; opacity: 0; }
}
`;
