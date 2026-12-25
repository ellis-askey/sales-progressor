"use client";

// Shared empty-state scaffold for the /agent/* family (Hub, Reminders, All files,
// To-do, Updates, Auto-emails, Chains, Owner home, Partners, Analytics, Enquiries,
// Completions). The approved v2 treatment, extracted so every page stays in lockstep:
//
//   - EmptyStateHero: a plasma card with the brand mark, the page's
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
import {FirstLookSkeleton} from "./FirstLookSkeleton";
import dynamic from "next/dynamic";
import { GlassCard } from "@/components/glass/GlassCard";
import { BrandMark } from "@/components/brand/BrandMark";

import { useFirstLookAccess } from "../first-look/Access";
const Tour = dynamic(() => import("../first-look/Tour"), { loading: () => <FirstLookSkeleton/> });
// An interrupted decorative download must never take down a usable first look.
const Plasma = dynamic(() => import("./Plasma").then(m => m.default).catch(() => function StaticArt(){return null}), { ssr: false });

export type EmptyGhost =
  | "care" | "hub" | "reminders" | "files" | "todo" | "updates" | "autoemails"
  | "clients" | "chains" | "owner" | "partners" | "analytics" | "enquiries" | "completions";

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
      <div className="est-art" aria-hidden="true">
        <Plasma lightMode color="#9896a6" mouseInteractive={false} intro={false}
          speed={0.24} scale={1.3} quality={0.5} dpr={1} fade={0} />
      </div>
      <span className="est-mark" aria-hidden="true"><BrandMark size={23} /></span>
      <div className="est-hero-body">
        <p className="est-hero-title">{title}</p>
        <p className="est-hero-sub">{subtext}</p>
        {cta && <div className="est-cta-row">{cta}</div>}
      </div>
    </section>
  );
}

export function EmptyStateCard({
  tint, icon, iconSrc, title, desc, cta, glassId, label,
}: {
  glassId?: string;
  label?: string;
  tint: Tint;
  icon?: ReactNode;      // a Phosphor icon element, coloured via the tint
  iconSrc?: string;      // or an image (grounded in a tinted chip)
  title: ReactNode;
  desc: ReactNode;
  cta?: ReactNode;       // optional per-card action (preserved where a page has one)
}) {
  const content = (
    <>
      {iconSrc
        ? <span className="est-ic est-ic-chip" style={{ background: `color-mix(in srgb, ${TINT[tint]} 12%, transparent)` }}><img src={iconSrc} alt="" className="est-ic-img" /></span>
        : <span className="est-ic" style={{ color: TINT[tint] }}>{icon}</span>}
      <div className="est-card-body">
        <p className="est-card-title">{title}</p>
        <p className="est-card-desc">{desc}</p>
        {cta && <div className="est-card-cta">{cta}</div>}
      </div>
    </>
  );
  return glassId
    ? <GlassCard glassId={glassId} label={label ?? String(title)} className="est-card">{content}</GlassCard>
    : <article className="est-card">{content}</article>;
}

export function EmptyStateLayout({
  hero, aside, ghost, footer, inline, interactive,
}: {
  hero: ReactNode;
  aside: ReactNode;
  ghost: EmptyGhost;
  inline?: ReactNode;
  interactive?: boolean;
  // Optional full-width element between the two columns and the ghost — used where
  // a page carries a functional bar below its cards (e.g. Hub's "Finish setup").
  footer?: ReactNode;
}) {
  const enabled = useFirstLookAccess();
  // The server already selected the first-run Hub and supplied its setup panel.
  // Render it immediately, even while the surrounding shell is streaming.
  const updated = ((ghost === "clients" || ghost === "hub") && !!inline) ||
    (enabled && (ghost !== "todo" || interactive) && (ghost !== "care" || !!inline));
  return (
    <div className="est-root" data-first-look={updated ? ghost : undefined}>
      <div className="est-grid">
        {hero}
        <div className="est-aside">{!updated || ghost === "partners" ? aside : inline ?? <Tour key={ghost} ghost={ghost}/>}</div>
      </div>
      {updated && ghost === "completions" && <div className="est-actions">{aside}</div>}
      {footer && <div className="est-footer">{footer}</div>}
      {!updated && <div className="est-ghost" aria-hidden="true">
        <div className="est-sheen" />
        <Ghost type={ghost} />
      </div>}
      <style>{EST_CSS}</style>
    </div>
  );
}

// ── Bespoke per-page ghosts ─────────────────────────────────────────────────
// Each mirrors its page's real populated layout. Monochrome + depth-faded, so the
// distinction is structural, never "loading". Row opacity steps down; the block
// also masks to transparent at the bottom.
const fade = (i: number): CSSProperties => ({ opacity: Math.max(0.16, 1 - i * 0.19) });

function Ghost({ type }: { type: EmptyGhost }) {
  switch (type) {
    case "care": return <GCare />;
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
function GCare() {
  return <div className="g-care">
    <div>
      {[0,1,2].map(i => <div className="g-row" key={i} style={fade(i)}>
        <span className="g-av" />
        <span className="g-lines"><span className="g-bar" style={{width:["66%","49%","72%"][i]}} /><span className="g-bar sm" style={{width:"40%"}} /></span>
        <span className="g-pill" style={{width:54}} />
      </div>)}
    </div>
    <div>
      <div className="g-row"><span className="g-tile" /><span className="g-lines"><span className="g-bar" style={{width:"39%"}} /><span className="g-bar sm" style={{width:"23%"}} /></span></div>
      <div className="g-row"><span className="g-av" /><span className="g-bar" style={{width:"38%"}} /></div>
    </div>
  </div>;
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
  container: first-look / inline-size;
  --est-card: #fff;
  --est-mist: #dad9e1;
  --est-ghost: color-mix(in srgb,var(--agent-text-primary) 12%,transparent);
  --est-ghost-2: color-mix(in srgb,var(--agent-text-primary) 7%,transparent);
  --est-ghost-div: color-mix(in srgb,var(--agent-text-primary) 5%,transparent);
  --est-sheen: rgba(255,255,255,.32);
  position: relative;
}
[data-theme="dark"] .est-root {
  --est-card: #222225;
  --est-mist: #424249;
  --est-sheen: rgba(255,255,255,.045);
}
.est-grid { display:grid; grid-template-columns:minmax(0,1.55fr) minmax(0,1fr); gap:18px; }
.est-aside { display:flex; flex-direction:column; gap:14px; min-width:0; }
.est-hero, .est-card {
  background:var(--est-card);
  border:1px solid var(--agent-border-subtle);
  box-shadow:0 1px 3px #17131f08,0 12px 32px -24px #17131f35;
}
.est-hero {
  position:relative; isolation:isolate; overflow:hidden;
  display:flex; flex-direction:column; justify-content:space-between;
  min-height:340px; gap:54px; padding:clamp(20px,2.6cqi,36px);
  border-radius:var(--agent-radius-xl);
  box-shadow:0 2px 4px #17131f06,0 20px 36px -26px #17131f46;
}
.est-art {
  position:absolute; inset:0; z-index:-1; pointer-events:none;
  background:radial-gradient(ellipse 74% 78% at 12% 0%,var(--est-mist),transparent 92%),
    radial-gradient(ellipse 55% 88% at 89% -23%,var(--est-mist),transparent);
  mask-image:linear-gradient(#000 0%,#0009 31%,#0002 63%,transparent 87%);
}
.est-plasma, .est-plasma-canvas { display:block; width:100%; height:100%; }
.est-plasma { opacity:.67; }
[data-theme="dark"] .est-plasma { filter:invert(1); opacity:.65; }
.est-mark {
  width:36px; height:36px; display:grid; place-items:center; margin:-4px;
  background:color-mix(in srgb,var(--est-card) 78%,transparent);
  border:1px solid #ffffff42; border-radius:11px;
  box-shadow:0 2px 4px #00000008,0 6px 16px -5px #0002;
}
.est-hero-body { max-width:44ch; }
.est-root .est-hero-title {
  margin:0; font-size:clamp(20px,2cqi,23px); line-height:1.22;
  font-weight:500; letter-spacing:-.025em; color:var(--agent-text-primary); text-wrap:balance;
}
[data-theme="dark"] .est-root .est-hero-sub { color:var(--agent-text-secondary); }
.est-root .est-hero-sub { margin:9px 0 0; font-size:14px; line-height:1.5; font-weight:400; color:color-mix(in srgb, var(--agent-text-secondary) 87%, var(--est-card)); text-wrap:pretty; }
.est-cta-row { margin-top:18px; display:flex; gap:10px 18px; flex-wrap:wrap; align-items:center; }
.est-root .est-cta-row .agent-btn-primary {
  background:var(--agent-text-primary); color:var(--est-card); border:0; border-radius:10px;
  font-size:14px; font-weight:500; min-height:40px; padding:0 16px;
  box-shadow:0 2px 4px #0001,0 5px 12px -6px #0004;
}
.est-root .est-cta-row .agent-btn-primary:hover { filter:brightness(1.14); }
.est-root :is(.est-cta-row,.est-card-cta,.est-footer) .agent-btn-secondary {
  background:none; border:none; box-shadow:none; padding:0; font-size:14px; font-weight:500;
  color:var(--agent-text-primary); gap:7px; min-height:36px; transform:none;
}
.est-root :is(.est-cta-row,.est-card-cta,.est-footer) .agent-btn-secondary::after {
  content:""; display:block; width:7px; height:7px; border:solid currentColor; border-width:1.5px 1.5px 0 0;
  transform:rotate(45deg); margin-right:4px; transition:translate .22s cubic-bezier(.2,.7,.3,1);
}
.est-root :is(.est-cta-row,.est-card-cta,.est-footer) .agent-btn-secondary:is(:hover,:focus-visible)::after { translate:3px 0; }
.est-card {
  flex:1 0 auto; min-width:0; display:flex; gap:14px; align-items:flex-start;
  border-radius:var(--agent-radius-lg); padding:20px;
}
.est-ic { flex:none; width:26px; font-size:26px; line-height:1; display:inline-flex; justify-content:center; }
.est-ic-chip { width:36px; height:36px; border-radius:10px; align-items:center; }
.est-ic-img { width:24px; height:24px; object-fit:contain; }
.est-card-body { min-width:0; flex:1; }
.est-card-cta { overflow-wrap:anywhere; }
.est-card-cta .agent-btn-secondary { white-space:normal; text-align:left; }
.est-grid:has(.partner-firms) .est-hero { max-height:520px; }
.est-root .est-card-title { margin:0 0 4px; font-size:15px; line-height:1.35; font-weight:500; letter-spacing:-.015em; color:var(--agent-text-primary); }
.est-card-desc { margin:0; font-size:13px; font-weight:400; line-height:1.5; color:var(--agent-text-secondary); text-wrap:pretty; }
.est-card-cta { margin-top:8px; }
.est-footer { margin-top:16px; }

/* ── Ghost shell + atoms ──────────────────────────────────────────────── */
/* Future Glass already supplies the outer gutters and page name. */
.fgsh-main .px-4:has(> .est-root[data-first-look],> .cp-root .client-intro){padding-inline:0}
.fgsh-main .agent-page-header:not(:has(.agent-page-header-actions > *)):has(+ :is(div,section) .est-root[data-first-look]:not([data-first-look="hub"])){position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);padding:0;margin:0}
.est-root[data-first-look] .est-aside {display:flex;flex-direction:column}
.est-root[data-first-look] .est-mark {display:none}
.est-root[data-first-look] .est-hero {justify-content:flex-end;min-height:275px;max-height:445px;padding-top:94px;align-self:stretch}
.est-root[data-first-look] .est-aside{display:flex;flex-direction:column;min-width:0}
.est-root[data-first-look] .est-aside>*{min-width:0}
.est-actions {display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,240px),1fr));gap:12px;margin-top:16px}
.est-root[data-first-look] :is(.est-actions,.est-aside) .est-ic {width:22px;height:22px;flex-basis:22px}
.est-root[data-first-look] .est-ic svg{width:20px;height:20px}
.est-root[data-first-look] .est-card{padding:18px;gap:12px}
.est-root[data-first-look] .est-card-title{font-size:15px;font-weight:550}
.est-root[data-first-look] .est-card-desc{font-size:13px;line-height:1.5}
.est-root[data-first-look] .est-inline{border-radius:var(--agent-radius-xl);background:var(--est-card);border:1px solid var(--agent-border-subtle);padding:20px}
.est-inline h2{font-size:16px;font-weight:550;margin:0 0 16px}
.est-root[data-first-look] .est-inline .fgtd-form{padding:0}
.est-inline .cc-quick{max-width:100%}
.est-inline .cc-schedule {--gd-text:var(--agent-text-primary);--gd-text2:var(--agent-text-secondary);--gd-border-strong:var(--agent-border-subtle);--gd-nested:color-mix(in srgb,var(--gd-text) 5%,transparent)}
.est-inline .cc-days {display:flex;align-items:center;flex-wrap:wrap;justify-content:center;gap:8px;font-size:14px}
@container (min-width:881px){.est-root[data-first-look] .est-grid{grid-template-columns:minmax(0,1.22fr) minmax(385px,1fr)}}
@container (max-width:880px){.est-root[data-first-look] .est-grid{display:flex;flex-direction:column;gap:14px}.est-root[data-first-look] .est-hero{min-height:220px;padding-top:70px;gap:24px;max-height:none}}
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
.est-ghost .g-care { display:grid; grid-template-columns:2fr 3fr; gap:20px; }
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
@media(prefers-reduced-motion:no-preference){
.est-root[data-first-look] .est-grid > .client-intro,.est-root[data-first-look] .est-grid > .est-hero,.est-root[data-first-look] .est-aside > * {animation:est-arrive 420ms cubic-bezier(.2,.7,.3,1) both;animation-delay:0s}
@keyframes est-arrive{from{opacity:.25;transform:translateY(4px);filter:blur(2px)}to{opacity:1;transform:none;filter:none}}
}
.est-aside > *:nth-child(1) { animation-delay: .16s; }
.est-aside > *:nth-child(2) { animation-delay: .23s; }
.est-aside > *:nth-child(3) { animation-delay: .30s; }
.est-aside > *:nth-child(4) { animation-delay: .37s; }
.est-footer { animation-delay: .40s; }
.est-ghost { animation-delay: .46s; }
@keyframes est-rise { from { opacity: 0; transform: translateY(12px); filter: blur(6px); } 60% { filter: blur(0); } to { opacity: 1; transform: translateY(0); filter: blur(0); } }

@container first-look (max-width: 880px) {
  .est-grid { grid-template-columns:minmax(0,1fr); }
  .est-aside { display:grid; grid-template-columns:repeat(auto-fit,minmax(min(100%,185px),1fr)); }
  .est-card { flex-direction:column; }
  .est-card-body { width:100%; }
  .est-hero { min-height:310px; }
}
@container first-look (max-width: 620px) {
  .est-grid,.est-aside { display:flex; flex-direction:column; gap:12px; }
  .est-hero { min-height:clamp(340px,112cqi,406px); gap:76px; }
  .est-cta-row { column-gap:14px; }
  .est-root .est-cta-row .agent-btn-primary { padding:0 12px; }
  .est-card { flex-direction:row; padding:17px; gap:12px; }
  .est-root .est-hero-sub { font-size:13.5px; }
  .est-ghost .g-care { display:block; }
  .est-ghost .g-care > :last-child, .est-ghost .g-meta { display:none; }
  .est-ghost .g-row { padding-inline:0; gap:10px; }
  .est-ghost .g-lines .g-bar { min-width:55%; }
  .est-ghost .g-lines .g-bar.sm { min-width:35%; }
  .est-ghost { overflow:hidden; }
}
@media (prefers-reduced-motion: reduce) {
  .est-grid > .est-hero, .est-aside > *, .est-footer, .est-ghost { animation: none; }
  .est-sheen { animation: none; opacity: 0; }
  .est-root :is(.est-cta-row,.est-card-cta,.est-footer) .agent-btn-secondary:is(:hover,:focus-visible)::after { transition:none; translate:none; }
}
`;
