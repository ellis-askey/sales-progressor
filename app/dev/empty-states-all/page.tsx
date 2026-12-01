"use client";

// Dev-only prototype: the approved v2 empty-state treatment applied across the whole
// /agent/* family. Tab through every page; each renders with the real live strings,
// on the real app background + tokens. Art → stone curve; info cards in the right
// column (icon-left, thin-bold, large coloured icons); and a BESPOKE ambient ghost
// per page that mirrors that page's own populated layout, depth-faded so it reads as
// a hint, never a loading state. Nothing here touches the real pages. 404 in prod.
//
// Clients (/agent/clients) is excluded — it's a bespoke add-client form, not the
// hero+cards family.

import "@/app/agent/styles/themes.css";
import "@/app/agent/styles/agent-system.css";

import { useState, useEffect, type CSSProperties, type ComponentType } from "react";
import { notFound } from "next/navigation";
import Link from "next/link";
import {
  Plus, ArrowRight, FolderOpen, ListChecks, UsersThree, Bell, ShieldWarning, CalendarCheck,
  Envelope, PaperPlaneTilt, ChartBar, LinkSimple, MagnifyingGlass, ChatCircleDots, Handshake,
  UserCircle, Bank, Timer, TrendUp, Funnel, ListBullets, Clock, NotePencil, House, ChartLineUp,
  SealCheck, Buildings, type IconProps,
} from "@phosphor-icons/react";
import AppBackground from "@/components/decor/AppBackground";

type Theme = "light" | "dark";
type PIcon = ComponentType<IconProps>;
const rise = (d: string): CSSProperties => ({ ["--d"]: d } as CSSProperties);
const ICON = 34; // match the Completions-page icon size

const CORAL = "var(--agent-coral-deep)";
const BLUE = "#2f74e0";
const GREEN = "#0f9d6b";

type Card = { tint: string; Icon: PIcon; title: string; desc: string };
type Cta = { label: string; Icon: PIcon; href?: string };
type Page = {
  key: string; tab: string; title: string;
  heroTitle: string; subtext: string;
  cta: Cta | null; cta2?: Cta;
  cards: Card[];
};

// Every string is the REAL live copy (default / most-common variant), verbatim. Icons
// for the three illustration-icon pages (To-do, Updates, Completions) are swapped to
// coloured line icons so every card reads with a tint.
const PAGES: Page[] = [
  {
    key: "hub", tab: "Hub", title: "Hub",
    heroTitle: "Your pipeline starts with one sale",
    subtext: "Add your first sale and we'll start tracking its progress, what's outstanding and what needs your attention.",
    cta: { label: "Add your first sale", Icon: Plus, href: "/agent/transactions/new" },
    cta2: { label: "Explore a demo sale", Icon: ArrowRight },
    cards: [
      { tint: CORAL, Icon: FolderOpen, title: "Everything in one place", desc: "Keep buyers, sellers, solicitors, milestones and documents together on each sale." },
      { tint: BLUE, Icon: ListChecks, title: "Know what needs attention", desc: "See what's outstanding, what needs chasing and which sales are falling behind." },
      { tint: GREEN, Icon: UsersThree, title: "Keep everyone in the picture", desc: "Give clients live progress updates, with solicitor replies and activity saved to the file." },
    ],
  },
  {
    key: "reminders", tab: "Reminders", title: "Reminders",
    heroTitle: "Your chases will appear here",
    subtext: "As your clients' sales progress, we'll bring every chase and follow-up together so nothing gets overlooked.",
    cta: { label: "Add a new sale", Icon: Plus, href: "/agent/transactions/new" },
    cards: [
      { tint: CORAL, Icon: Bell, title: "Chases surface automatically", desc: "See what needs chasing and when, as each sale progresses." },
      { tint: BLUE, Icon: UsersThree, title: "Know who to follow up with", desc: "Identify who's responsible for the next update, so you're chasing the right person." },
      { tint: GREEN, Icon: ShieldWarning, title: "Keep every sale moving", desc: "See overdue and upcoming chases at a glance, so outstanding work doesn't get forgotten." },
    ],
  },
  {
    key: "files", tab: "All files", title: "All files",
    heroTitle: "Your pipeline starts here",
    subtext: "Add your first sale and keep everything together, from offer accepted through to completion.",
    cta: { label: "Add your first sale", Icon: Plus, href: "/agent/transactions/new" },
    cards: [
      { tint: CORAL, Icon: ShieldWarning, title: "Spot at-risk sales early", desc: "See which sales are starting to drift, with live risk indicators that help you act before problems escalate." },
      { tint: BLUE, Icon: ListChecks, title: "See each sale's next step", desc: "Know what needs to happen next, directly from your Files list, without opening every sale." },
      { tint: GREEN, Icon: CalendarCheck, title: "Know what's exchanging when", desc: "See target exchange dates and filter sales expected this week or month." },
    ],
  },
  {
    key: "todo", tab: "To-do", title: "To-do",
    heroTitle: "Nothing on your list yet",
    subtext: "Your tasks, reminders and requests will appear here.",
    cta: { label: "Add a to-do", Icon: Plus },
    cards: [
      { tint: CORAL, Icon: NotePencil, title: "Keep your own notes", desc: "Add quick notes and reminders for anything you need to revisit." },
      { tint: BLUE, Icon: House, title: "Tie tasks to a sale", desc: "Link a to-do to a property, set a due date and see when it needs attention." },
      { tint: GREEN, Icon: PaperPlaneTilt, title: "Send a task to your progressor", desc: "For sales managed by TSP, send tasks directly to them to pick up." },
    ],
  },
  {
    key: "updates", tab: "Updates", title: "Updates",
    heroTitle: "Nothing to catch up on yet",
    subtext: "Updates from across your sales will appear here as they happen.",
    cta: null,
    cards: [
      { tint: CORAL, Icon: ChatCircleDots, title: "Solicitor replies, without the chasing", desc: "See replies to automatic chases, including any dates or updates provided by solicitors." },
      { tint: BLUE, Icon: ChartLineUp, title: "See every sale's progress", desc: "View each sale's current stage, progress towards completion and what needs attention next." },
      { tint: GREEN, Icon: SealCheck, title: "See who confirmed each step", desc: "Know when a buyer, seller or solicitor confirms a milestone, and who confirmed it." },
    ],
  },
  {
    key: "autoemails", tab: "Auto-emails", title: "Automated emails",
    heroTitle: "Client updates, taken care of",
    subtext: "From milestones to reminders, we'll keep your clients updated automatically, so you can spend less time chasing and more time moving sales forward.",
    cta: { label: "Add a new sale", Icon: Plus, href: "/agent/transactions/new" },
    cards: [
      { tint: CORAL, Icon: Envelope, title: "Every milestone, covered", desc: "Send branded updates as each sale progresses, keeping clients informed from instruction to completion." },
      { tint: BLUE, Icon: PaperPlaneTilt, title: "Chasing, without the hassle", desc: "Automatically follow up on overdue updates, on your schedule and on your behalf." },
      { tint: GREEN, Icon: ChartBar, title: "Know who's up to date", desc: "See what's been sent, opened and replied to, all in one place." },
    ],
  },
  {
    key: "chains", tab: "Chains", title: "Chains",
    heroTitle: "See the bigger picture",
    subtext: "Follow the whole chain, not just your sale. See how every link is progressing and spot anything that could delay exchange.",
    cta: { label: "Add a new sale", Icon: Plus, href: "/agent/transactions/new" },
    cards: [
      { tint: CORAL, Icon: LinkSimple, title: "Every link in view", desc: "See the properties above and below your sale, and how each one is progressing." },
      { tint: BLUE, Icon: MagnifyingGlass, title: "Spot what's holding things up", desc: "Find delays across the chain, so you know where to focus your attention." },
      { tint: GREEN, Icon: ChatCircleDots, title: "Keep everyone in the loop", desc: "Share progress with the people involved, so everyone knows where things stand." },
    ],
  },
  {
    key: "owner", tab: "Owner home", title: "Hub",
    heroTitle: "Your pipeline starts with your first client",
    subtext: "Add an estate agent you work with, then create their first sale. We'll help you track progress, outstanding work and what needs your attention.",
    cta: { label: "Add your first client", Icon: Handshake, href: "/agent/clients" },
    cards: [
      { tint: CORAL, Icon: Handshake, title: "Add the agents you work with", desc: "Give each agent their own login and access to their sales, while you manage your entire client portfolio." },
      { tint: BLUE, Icon: ListChecks, title: "Create and progress their sales", desc: "Manage every sale from offer accepted to completion, with milestones, chasing and documents in one place." },
      { tint: GREEN, Icon: UsersThree, title: "Keep everyone in the picture", desc: "Buyers and sellers see you as their point of contact and can follow their sale's progress." },
    ],
  },
  {
    key: "partners", tab: "Partners", title: "Partners",
    heroTitle: "Set up the partners you work with",
    subtext: "Add your preferred mortgage broker and recommended solicitors. Your partner network will also grow automatically as professionals appear on your sales.",
    cta: { label: "Add a preferred partner", Icon: Plus },
    cards: [
      { tint: CORAL, Icon: UserCircle, title: "Set your mortgage broker", desc: "Choose your preferred broker for new sales and track referral fees in your analytics." },
      { tint: BLUE, Icon: Bank, title: "Recommend solicitor firms", desc: "Add the firms you recommend to clients and set a default referral fee for each one." },
      { tint: GREEN, Icon: LinkSimple, title: "Your network builds itself", desc: "Solicitors and brokers involved in your sales appear automatically, keeping your contacts in one place." },
    ],
  },
  {
    key: "analytics", tab: "Analytics", title: "Analytics",
    heroTitle: "See what's really happening in your agency",
    subtext: "Add your sales and TSP will turn exchanges, delays and fees into insights you can act on.",
    cta: { label: "Add your first sale", Icon: Plus, href: "/agent/transactions/new" },
    cards: [
      { tint: CORAL, Icon: Timer, title: "See which solicitors move fastest", desc: "Compare firms by how long their sales take to reach exchange." },
      { tint: GREEN, Icon: TrendUp, title: "Forecast your commission", desc: "See expected fees alongside commission already secured at exchange." },
      { tint: BLUE, Icon: Funnel, title: "Measure your conversion", desc: "Track how many agreed sales reach exchange and how long they take to get there." },
    ],
  },
  {
    key: "enquiries", tab: "Enquiries", title: "Enquiries",
    heroTitle: "No enquiries need your attention",
    subtext: "When enquiries need chasing or reviewing, they'll appear here.",
    cta: null,
    cards: [
      { tint: CORAL, Icon: ListBullets, title: "Everything in one place", desc: "See which sales have outstanding enquiries, who's responsible and how long they've been waiting." },
      { tint: BLUE, Icon: Clock, title: "Know what needs chasing", desc: "See where replies are outstanding and what needs following up." },
    ],
  },
  {
    key: "completions", tab: "Completions", title: "Completions",
    heroTitle: "No completions yet",
    subtext: "Once a sale exchanges, it'll appear here so you can track it through to completion.",
    cta: { label: "Add your first sale", Icon: Plus, href: "/agent/transactions/new" },
    cards: [
      { tint: CORAL, Icon: UserCircle, title: "Complete your profile", desc: "Add your contact details and photo so clients know who they're dealing with." },
      { tint: BLUE, Icon: Buildings, title: "Set up your agency", desc: "Add your branding and contact details to personalise the client experience." },
      { tint: GREEN, Icon: UsersThree, title: "Invite your team", desc: "Give your negotiators access so they're ready when your first sales come in." },
    ],
  },
];

export default function EmptyStatesAllDevPage() {
  if (process.env.NODE_ENV === "production") notFound();
  const [theme, setTheme] = useState<Theme>("light");
  const [idx, setIdx] = useState(0);
  const [runId, setRunId] = useState(0);
  const page = PAGES[idx];

  useEffect(() => {
    const prev = document.documentElement.dataset.theme;
    document.documentElement.dataset.theme = theme === "dark" ? "dark" : "sunset";
    return () => { if (prev) document.documentElement.dataset.theme = prev; };
  }, [theme]);

  function go(i: number) { setIdx(i); setRunId((n) => n + 1); }

  const CtaBtn = ({ cta, primary }: { cta: Cta; primary: boolean }) => {
    const cls = `agent-btn ${primary ? "agent-btn-primary" : "agent-btn-secondary"} agent-btn-md es-hero-cta`;
    const inner = <>{primary && <cta.Icon size={16} weight="bold" />}{cta.label}{!primary && <cta.Icon size={15} weight="bold" />}</>;
    return cta.href ? <Link href={cta.href} className={cls}>{inner}</Link> : <button type="button" className={cls}>{inner}</button>;
  };

  return (
    <div className="es" data-es-theme={theme}>
      <AppBackground />

      <header className="es-top">
        <div className="es-search"><SearchIcon /><span>Search…</span><kbd>⌘K</kbd></div>
        <div className="es-seg"><button className="on" type="button">All</button><button type="button">Mine</button></div>
        <div className="es-top-right">
          <span className="es-asof">As of 11:14</span>
          <span className="es-icbtn"><MoonIcon /></span>
          <span className="es-icbtn"><BellGlyph /></span>
          <span className="es-avatar">TA</span>
        </div>
      </header>

      <nav className="es-tabs">
        {PAGES.map((p, i) => (
          <button key={p.key} type="button" className={`es-tab ${i === idx ? "on" : ""}`} onClick={() => go(i)}>{p.tab}</button>
        ))}
      </nav>

      <main className="es-wrap" key={`${page.key}-${runId}`}>
        <h1 className="es-title es-rise" style={rise("0.04s")}>{page.title}</h1>

        <div className="es-grid">
          <section className="es-hero agent-canon-cta es-rise" style={rise("0.12s")}>
            <StoneCurve />
            <div className="es-hero-body">
              <p className="es-hero-title">{page.heroTitle}</p>
              <p className="es-hero-sub">{page.subtext}</p>
              {page.cta && (
                <div className="es-cta-row">
                  <CtaBtn cta={page.cta} primary />
                  {page.cta2 && <CtaBtn cta={page.cta2} primary={false} />}
                </div>
              )}
            </div>
          </section>

          <div className="es-aside">
            {page.cards.map((c, i) => (
              <aside className="es-card es-rise" style={rise(`${0.2 + i * 0.07}s`)} key={c.title}>
                <span className="es-ic" style={{ color: c.tint }}><c.Icon size={ICON} weight="regular" /></span>
                <div className="es-card-body">
                  <p className="es-card-title">{c.title}</p>
                  <p className="es-card-desc">{c.desc}</p>
                </div>
              </aside>
            ))}
          </div>
        </div>

        <div className="es-ghost es-rise" style={rise("0.42s")} aria-hidden="true">
          <div className="es-sheen" />
          <Ghost type={page.key} />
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

// ── Bespoke per-page ghosts ─────────────────────────────────────────────────
// Each mirrors its page's real populated layout. Monochrome + depth-faded so the
// distinction is structural, never "loading". Row opacity steps down; the block
// also masks to transparent.
const fade = (i: number): CSSProperties => ({ opacity: Math.max(0.16, 1 - i * 0.19) });

function Ghost({ type }: { type: string }) {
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

function GReminders() { // list: clock chip · two lines · pill · date/time chips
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

function GHub() { // dashboard: stat tiles + sale rows with a progress bar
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

function GFiles() { // table-like rows: address + next-step + risk dot + exchange chip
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

function GTodo() { // checklist: checkbox circle + task + due pill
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

function GUpdates() { // feed: avatar + a paragraph (3 lines) + timestamp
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

function GAutoEmails() { // outbox: envelope chip + subject/recipient + status pill + time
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

function GChains() { // ladder: linked property cards with connectors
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

function GOwner() { // client roster: logo tile + name/agency + sales number
  return <>{[0, 1, 2, 3].map((i) => (
    <div className="g-row" key={i} style={fade(i)}>
      <span className="g-tile" />
      <span className="g-lines"><span className="g-bar" style={{ width: ["36%", "44%", "32%", "40%"][i] }} /><span className="g-bar sm" style={{ width: "26%" }} /></span>
      <span className="g-num">
        <span className="g-bar" style={{ width: 30, height: 16 }} />
        <span className="g-bar tiny" style={{ width: 22, marginTop: 5 }} />
      </span>
    </div>
  ))}</>;
}

function GPartners() { // partner cards: logo + name/firm + fee pill
  return <>{[0, 1, 2].map((i) => (
    <div className="g-row g-card-row" key={i} style={fade(i)}>
      <span className="g-tile" />
      <span className="g-lines"><span className="g-bar" style={{ width: ["40%", "48%", "36%"][i] }} /><span className="g-bar sm" style={{ width: "30%" }} /></span>
      <span className="g-pill" style={{ width: 54 }} />
    </div>
  ))}</>;
}

function GAnalytics() { // charts: stat tiles + a bar chart
  const bars = [52, 74, 61, 88, 70, 96, 80, 108, 92, 120];
  return (
    <div className="g-analytics">
      <div className="g-stats">{[0, 1, 2].map((i) => <span className="g-stat" key={i} />)}</div>
      <div className="g-bars">{bars.map((h, i) => <span className="g-cbar" key={i} style={{ height: h }} />)}</div>
    </div>
  );
}

function GEnquiries() { // triage: priority dot + sale/enquiry + waiting pill + who chip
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

function GCompletions() { // completing list: property + prominent completion-date chip
  const w = ["44%", "50%", "38%", "46%"];
  return <>{w.map((a, i) => (
    <div className="g-row" key={i} style={fade(i)}>
      <span className="g-av" />
      <span className="g-lines"><span className="g-bar" style={{ width: a }} /><span className="g-bar sm" style={{ width: "26%" }} /></span>
      <span className="g-datebox" />
    </div>
  ))}</>;
}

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

function SearchIcon() { return <svg width="15" height="15" viewBox="0 0 24 24" fill="none" aria-hidden="true"><circle cx="11" cy="11" r="7" stroke="currentColor" strokeWidth="2" /><path d="m20 20-3.5-3.5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /></svg>; }
function MoonIcon() { return <svg width="15" height="15" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5Z" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" /></svg>; }
function BellGlyph() { return <svg width="15" height="15" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M6 9a6 6 0 1 1 12 0c0 5 2 6 2 6H4s2-1 2-6Z" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" /><path d="M10 19a2 2 0 0 0 4 0" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" /></svg>; }

const styles = `
.es {
  --es-card: #ffffff;
  --es-sg0: #ece7de; --es-sg1: #e0d9cc;
  --es-ghost: #e7e1d6; --es-ghost-2: #ede8df;
  --es-sheen: rgba(255,255,255,0.55);
  position: relative; min-height: 100vh;
  color: var(--agent-text-primary);
  font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
  -webkit-font-smoothing: antialiased;
}
:root[data-theme="dark"] .es {
  --es-card: #17161a;
  --es-sg0: #2a2824; --es-sg1: #332f29;
  --es-ghost: #26242a; --es-ghost-2: #2d2b31;
  --es-sheen: rgba(255,255,255,0.06);
}

.es-top { display: flex; align-items: center; gap: 16px; padding: 14px 28px 0; max-width: 1240px; margin: 0 auto; }
.es-search { display: flex; align-items: center; gap: 9px; flex: 1; max-width: 520px; height: 42px; padding: 0 14px; border-radius: 12px; background: var(--agent-glass-bg-strong); -webkit-backdrop-filter: blur(14px) saturate(120%); backdrop-filter: blur(14px) saturate(120%); border: 1px solid var(--agent-border-subtle); color: var(--agent-text-muted); font-size: 14px; }
.es-search kbd { margin-left: auto; font: inherit; font-size: 11px; color: var(--agent-text-muted); border: 1px solid var(--agent-border-subtle); border-radius: 5px; padding: 1px 6px; }
.es-seg { display: inline-flex; background: var(--agent-glass-bg-strong); -webkit-backdrop-filter: blur(14px); backdrop-filter: blur(14px); border: 1px solid var(--agent-border-subtle); border-radius: 11px; padding: 3px; }
.es-seg button { appearance: none; border: none; background: none; font: inherit; font-size: 13.5px; font-weight: 650; color: var(--agent-text-muted); padding: 6px 15px; border-radius: 8px; cursor: default; }
.es-seg button.on { background: var(--agent-coral-deep); color: #fff; }
.es-top-right { display: flex; align-items: center; gap: 12px; }
.es-asof { font-size: 12.5px; font-weight: 600; color: var(--agent-text-muted); }
.es-icbtn { width: 32px; height: 32px; display: grid; place-items: center; border-radius: 9px; color: var(--agent-text-muted); border: 1px solid var(--agent-border-subtle); background: var(--agent-glass-bg-subtle); }
.es-avatar { width: 34px; height: 34px; border-radius: 50%; display: grid; place-items: center; font-size: 12px; font-weight: 800; color: #fff; background: linear-gradient(145deg, #ff8a65, #e55b3d); }

.es-tabs { display: flex; flex-wrap: wrap; gap: 7px; max-width: 1240px; margin: 14px auto 0; padding: 0 28px; }
.es-tab { appearance: none; cursor: pointer; font: inherit; font-size: 12.5px; font-weight: 650; padding: 7px 13px; border-radius: 9px; color: var(--agent-text-secondary); background: var(--agent-glass-bg-subtle); -webkit-backdrop-filter: blur(10px); backdrop-filter: blur(10px); border: 1px solid var(--agent-border-subtle); transition: color .15s, border-color .15s, background .15s; }
.es-tab:hover { color: var(--agent-text-primary); border-color: var(--agent-border-strong); }
.es-tab.on { color: #fff; background: var(--agent-coral-deep); border-color: transparent; box-shadow: 0 4px 14px -5px rgba(var(--agent-coral-rgb),0.6); }

.es-wrap { max-width: 1240px; margin: 0 auto; padding: 20px 28px 130px; }
.es-title { font-size: var(--agent-text-h1); font-weight: 700; letter-spacing: var(--agent-tracking-tight); margin: 6px 0 20px; }

.es-grid { display: grid; grid-template-columns: 1.55fr 1fr; gap: 18px; align-items: stretch; }
.es-aside { display: flex; flex-direction: column; gap: 14px; }

.es-hero { position: relative; overflow: hidden; isolation: isolate; background: var(--es-card); border: 1px solid var(--agent-border-subtle); border-radius: var(--agent-radius-xl); padding: 30px 34px; min-height: 236px; box-shadow: 0 1px 2px rgba(45,24,16,0.04), 0 14px 40px -24px rgba(45,24,16,0.22); }
.es-stone { position: absolute; left: 0; right: 0; bottom: 0; width: 100%; height: 76%; z-index: 0; display: block; }
.es-sg0 { stop-color: var(--es-sg0); }
.es-sg1 { stop-color: var(--es-sg1); }
.es-hero-body { position: relative; z-index: 1; max-width: 440px; }
.es-hero-title { margin: 0 0 9px; font-size: var(--agent-text-h2); font-weight: 600; letter-spacing: var(--agent-tracking-tight); color: var(--agent-text-primary); }
.es-hero-sub { margin: 0 0 22px; font-size: 13.5px; line-height: 1.6; color: var(--agent-text-secondary); max-width: 400px; }
.es-cta-row { display: flex; gap: 10px; flex-wrap: wrap; align-items: center; }
.es-hero-cta { text-decoration: none; width: fit-content; }

.es-card { display: flex; gap: 15px; align-items: flex-start; flex: 1; background: var(--es-card); border: 1px solid var(--agent-border-subtle); border-radius: var(--agent-radius-lg); padding: 18px 20px; box-shadow: 0 1px 2px rgba(45,24,16,0.04), 0 10px 28px -22px rgba(45,24,16,0.18); transition: border-color .18s ease, transform .18s ease, box-shadow .18s ease; }
.es-card:hover { border-color: var(--agent-border-strong); transform: translateY(-2px); box-shadow: 0 1px 2px rgba(45,24,16,0.05), 0 16px 34px -22px rgba(45,24,16,0.28); }
.es-ic { flex: none; margin-top: 1px; width: 38px; display: inline-flex; justify-content: center; }
.es-card-body { min-width: 0; }
.es-card-title { margin: 0 0 4px; font-size: 15px; font-weight: 600; letter-spacing: var(--agent-tracking-tight); color: var(--agent-text-primary); }
.es-card-desc { margin: 0; font-size: 12.5px; line-height: 1.5; color: var(--agent-text-secondary); }

/* ── Ghost shell + shared atoms ───────────────────────────────────────── */
.es-ghost { position: relative; margin-top: 26px; padding: 2px 6px 0; -webkit-mask-image: linear-gradient(to bottom, #000 0%, #000 22%, transparent 94%); mask-image: linear-gradient(to bottom, #000 0%, #000 22%, transparent 94%); }
.g-row { display: flex; align-items: center; gap: 15px; padding: 15px 12px; border-top: 1px solid var(--agent-border-subtle); }
.g-row:first-child { border-top: none; }
.g-av { width: 38px; height: 38px; flex: none; border-radius: 50%; background: var(--es-ghost); }
.g-tile { width: 42px; height: 42px; flex: none; border-radius: 11px; background: var(--es-ghost); }
.g-chip { width: 24px; height: 24px; flex: none; border-radius: 7px; background: var(--es-ghost); }
.g-chip-env { border-radius: 6px; }
.g-check { width: 22px; height: 22px; flex: none; border-radius: 50%; border: 2px solid var(--es-ghost); box-sizing: border-box; }
.g-bar { height: 11px; border-radius: 6px; background: var(--es-ghost); display: block; }
.g-bar.sm { height: 9px; background: var(--es-ghost-2); }
.g-bar.tiny { height: 9px; }
.g-lines { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 8px; }
.g-lines-tall { gap: 9px; }
.g-pill { height: 22px; flex: none; border-radius: 999px; background: var(--es-ghost-2); }
.g-dot { width: 12px; height: 12px; flex: none; border-radius: 50%; background: var(--es-ghost); }
.g-dot-lg { width: 14px; height: 14px; }
.g-meta { display: flex; align-items: center; gap: 9px; flex: none; }
.g-prog { height: 7px; flex: none; border-radius: 4px; background: var(--es-ghost-2); }
.g-num { display: flex; flex-direction: column; align-items: flex-end; flex: none; }

/* Hub / Analytics */
.g-stats { display: flex; gap: 14px; margin-bottom: 22px; }
.g-stat { flex: 1; height: 60px; border-radius: 12px; background: var(--es-ghost); }
.g-analytics { padding-top: 2px; }
.g-bars { display: flex; align-items: flex-end; gap: 14px; height: 132px; padding: 0 2px; }
.g-cbar { flex: 1; border-radius: 6px 6px 0 0; background: var(--es-ghost); }

/* Updates feed */
.g-datelabel { display: block; width: 88px; height: 12px; border-radius: 6px; background: var(--es-ghost-2); margin: 4px 12px 14px; }
.g-feed { display: flex; align-items: flex-start; gap: 15px; padding: 16px 12px; border-top: 1px solid var(--agent-border-subtle); }
.g-feed:first-of-type { border-top: none; }

/* Chains ladder */
.g-chain { padding: 4px 12px; }
.g-conn { display: block; width: 2px; height: 16px; margin: 0 0 0 21px; background: var(--es-ghost); }
.g-link { display: flex; align-items: center; gap: 15px; padding: 14px; border-radius: 14px; border: 1px solid var(--agent-border-subtle); background: var(--es-card); }

/* Partners card rows */
.g-card-row { border-top: none; margin-bottom: 12px; padding: 16px 16px; border: 1px solid var(--agent-border-subtle); border-radius: 14px; background: var(--es-card); }

/* Completions date box */
.g-datebox { width: 92px; height: 44px; flex: none; border-radius: 11px; background: var(--es-ghost); }

.es-sheen { position: absolute; inset: 0; z-index: 2; pointer-events: none; background: linear-gradient(105deg, transparent 40%, var(--es-sheen) 50%, transparent 60%); background-size: 280% 100%; animation: es-sheen 7s ease-in-out infinite; opacity: 0.6; }
@keyframes es-sheen { 0% { background-position: 170% 0; } 60% { background-position: -90% 0; } 100% { background-position: -90% 0; } }

.es-rise { animation: es-rise 0.6s cubic-bezier(.2,.7,.3,1) both; animation-delay: var(--d, 0s); }
@keyframes es-rise { from { opacity: 0; transform: translateY(12px); filter: blur(6px); } 60% { filter: blur(0); } to { opacity: 1; transform: translateY(0); filter: blur(0); } }

@media (max-width: 940px) {
  .es-grid { grid-template-columns: 1fr; }
  .es-aside { flex-direction: row; }
  .es-card { flex-direction: column; }
}
@media (max-width: 640px) {
  .es-aside { flex-direction: column; }
  .es-card { flex-direction: row; }
  .es-top-right .es-asof { display: none; }
  .es-wrap, .es-top, .es-tabs { padding-left: 18px; padding-right: 18px; }
}
@media (prefers-reduced-motion: reduce) {
  .es-rise { animation: none; }
  .es-sheen { animation: none; opacity: 0; }
}

.es-devbar { position: fixed; bottom: 18px; right: 18px; display: flex; gap: 8px; z-index: 50; }
.es-devbar button { appearance: none; cursor: pointer; font: inherit; font-size: 12px; font-weight: 700; padding: 8px 14px; border-radius: 10px; color: var(--agent-text-primary); background: var(--agent-glass-bg-strong); -webkit-backdrop-filter: blur(14px); backdrop-filter: blur(14px); border: 1px solid var(--agent-border-strong); box-shadow: 0 6px 20px -8px rgba(0,0,0,0.3); }
.es-devbar button:hover { border-color: var(--agent-coral-deep); color: var(--agent-coral-deep); }
`;
