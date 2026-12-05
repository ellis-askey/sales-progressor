"use client";

// /dev/drawer-headers — THROWAWAY prototype (critique #271). The chosen direction
// is "Glass": a frosted header strip that lets the app background bleed through,
// with an animated coral underline. This page is now the CANONICAL CRAFT LAB for
// that one drawer: real entrances/exits per form factor (side drawer / bottom
// sheet / centre modal), canonical X + matching minimise, scroll-aware top+bottom
// fades, a chosen scrollbar, focus rings, reduced-motion, minimise-to-chip.
// Shown in light AND dark as peers. Token values mirror the real app
// (themes.css light + globals.css dark overlay). Presentation only, no wiring.
// Delete once the header is promoted into components/ui/SheetHeader + a canonical
// minimise control, and the drawer migration begins.

import { useEffect, useLayoutEffect, useRef, useState } from "react";

type Theme = "light" | "dark";
type Mode = "side" | "sheet" | "modal";
type WinState = "open" | "min" | "closed";

const MODES: { key: Mode; label: string; note: string }[] = [
  { key: "side", label: "Side drawer", note: "Desktop default. Slides in from the right edge." },
  { key: "sheet", label: "Bottom sheet", note: "Small breakpoints. Rises from the bottom with a grab handle." },
  { key: "modal", label: "Centre modal", note: "Confirmations. Scales up in the centre." },
];

function MinusGlyph() {
  return <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round"><path d="M5 12h14" /></svg>;
}
function CloseGlyph() {
  return <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round"><path d="M18 6 6 18M6 6l12 12" /></svg>;
}
function MailGlyph() {
  return (
    <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <rect x="3" y="5" width="18" height="14" rx="2.5" /><path d="m4 7 8 6 8-6" />
    </svg>
  );
}

// Canonical control cluster: minimise + the canonical close, as matching siblings.
function WinControls({ onMin, onClose }: { onMin: () => void; onClose: () => void }) {
  return (
    <div className="gd-ctrls">
      <button type="button" className="gd-ic" aria-label="Minimise" onClick={onMin}><MinusGlyph /></button>
      <button type="button" className="gd-ic" aria-label="Close" onClick={onClose}><CloseGlyph /></button>
    </div>
  );
}

function Body() {
  return (
    <>
      <div className="gd-to">
        <span className="gd-avatar">SM</span>
        <div style={{ minWidth: 0 }}>
          <p className="gd-to-name">Sarah Mitchell</p>
          <p className="gd-to-sub">Buyer · 14 Frost House, Berkhamsted</p>
        </div>
        <span className="gd-chiplabel">Buyer</span>
      </div>

      <p className="gd-label">Message</p>
      <div className="gd-field">
        Hi Sarah, just a quick note to check in on the searches. Your solicitor
        expects them back this week, and once they land we can move towards
        exchange. Anything you need from us in the meantime, let us know.
      </div>

      <p className="gd-label" style={{ marginTop: 20 }}>On this file</p>
      <div className="gd-rows">
        <div className="gd-row"><span>Stage</span><b>Searches ordered</b></div>
        <div className="gd-row"><span>Solicitor</span><b>Hale &amp; Co</b></div>
        <div className="gd-row"><span>Target exchange</span><b>Fri 19 Dec</b></div>
        <div className="gd-row"><span>Last contact</span><b>3 days ago</b></div>
      </div>

      <p className="gd-hint">We will log this chase on the file and advance the next chase date.</p>
    </>
  );
}

// One fully-interactive drawer, scoped to its stage, in one theme.
function GlassDrawer({ theme, mode }: { theme: Theme; mode: Mode }) {
  const [win, setWin] = useState<WinState>("open");
  const [openKey, setOpenKey] = useState(0); // bump to replay the entrance
  const [atTop, setAtTop] = useState(true);
  const [atBottom, setAtBottom] = useState(false);
  const bodyRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);

  function open() { setWin("open"); setOpenKey((k) => k + 1); }

  function measure() {
    const el = bodyRef.current;
    if (!el) return;
    setAtTop(el.scrollTop <= 1);
    setAtBottom(el.scrollTop + el.clientHeight >= el.scrollHeight - 1);
  }
  useLayoutEffect(() => { if (win === "open") measure(); /* eslint-disable-next-line */ }, [win, openKey, mode]);

  // ESC closes; focus the first control on open.
  useEffect(() => {
    if (win !== "open") return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setWin("closed"); };
    window.addEventListener("keydown", onKey);
    const t = setTimeout(() => panelRef.current?.querySelector<HTMLButtonElement>(".gd-ic")?.focus(), 60);
    return () => { window.removeEventListener("keydown", onKey); clearTimeout(t); };
  }, [win, openKey]);

  return (
    <div className="gd-stage" data-theme={theme} data-mode={mode}>
      <div className="gd-aurora" aria-hidden />

      {win === "open" && (
        <>
          <div className="gd-scrim" onClick={() => setWin("closed")} aria-hidden />
          <div
            key={openKey}
            ref={panelRef}
            className="gd-panel"
            data-mode={mode}
            role="dialog"
            aria-modal="true"
            aria-label="New email"
          >
            {mode === "sheet" && <span className="gd-grab" aria-hidden />}

            <div className="gd-head">
              <div style={{ minWidth: 0, flex: 1 }}>
                <p className="gd-title">New email<span className="gd-underline" /></p>
                <p className="gd-sub">Sarah Mitchell · 14 Frost House</p>
              </div>
              <WinControls onMin={() => setWin("min")} onClose={() => setWin("closed")} />
            </div>

            <div className="gd-bodywrap">
              <div className={`gd-fade gd-fade--top ${atTop ? "" : "is-on"}`} aria-hidden />
              <div className="gd-body" ref={bodyRef} onScroll={measure}><Body /></div>
              <div className={`gd-fade gd-fade--bottom ${atBottom ? "" : "is-on"}`} aria-hidden />
            </div>

            <div className={`gd-foot ${atBottom ? "" : "is-divided"}`}>
              <button type="button" className="gd-btn gd-btn--ghost" onClick={() => setWin("closed")}>Cancel</button>
              <button type="button" className="gd-btn gd-btn--primary">Send chase</button>
            </div>
          </div>
        </>
      )}

      {win === "min" && (
        <button type="button" className="gd-chip" onClick={open} aria-label="Restore New email">
          <span className="gd-chip-ic"><MailGlyph /></span>
          <span className="gd-chip-txt">
            <span className="gd-chip-title">New email</span>
            <span className="gd-chip-sub">Sarah Mitchell · 14 Frost House</span>
          </span>
          <span className="gd-chip-x" aria-hidden onClick={(e) => { e.stopPropagation(); setWin("closed"); }}><CloseGlyph /></span>
        </button>
      )}

      {win === "closed" && (
        <button type="button" className="gd-reopen" onClick={open}>Open drawer</button>
      )}

      <span className="gd-stage-tag">{theme}</span>
    </div>
  );
}

export default function DrawerHeadersLab() {
  const [pageDark, setPageDark] = useState(true);
  const [mode, setMode] = useState<Mode>("side");

  return (
    <div className="gd-page" data-page-theme={pageDark ? "dark" : "light"}>
      <header className="gd-top">
        <div>
          <h1 className="gd-h1">Glass drawer · canonical craft</h1>
          <p className="gd-lede">
            One polished drawer, light and dark as peers. Switch the form factor to feel each entrance, press the
            minus to watch it tuck into a chip, scroll the body to see the fades and the chosen scrollbar, and watch
            the coral underline draw in on open. This is the single standard every drawer and modal will inherit.
          </p>
        </div>
        <button type="button" className="gd-pagetoggle" onClick={() => setPageDark((v) => !v)}>
          {pageDark ? "Light page" : "Dark page"}
        </button>
      </header>

      <div className="gd-modebar" role="tablist" aria-label="Form factor">
        {MODES.map((m) => (
          <button
            key={m.key}
            role="tab"
            aria-selected={mode === m.key}
            className={`gd-modebtn ${mode === m.key ? "is-on" : ""}`}
            onClick={() => setMode(m.key)}
          >
            {m.label}
          </button>
        ))}
        <span className="gd-modenote">{MODES.find((m) => m.key === mode)?.note}</span>
      </div>

      <div className="gd-pair">
        <GlassDrawer theme="light" mode={mode} />
        <GlassDrawer theme="dark" mode={mode} />
      </div>

      <section className="gd-spec">
        <h2 className="gd-spec-h">The locked values</h2>
        <ul className="gd-spec-list">
          <li><b>Title</b> 17px / 620 / -0.02em, text-primary. <b>Subtitle</b> 12.5px / 450, text-secondary.</li>
          <li><b>Controls</b> 32px, radius 8, 16px glyph. Minimise matches the canonical close exactly. Coral focus ring, press-scale 0.96.</li>
          <li><b>Coral underline</b> 2px, draws in (scaleX 0 to 1, 140ms delay, 460ms spring) on every open.</li>
          <li><b>Scrollbar</b> 6px, rounded thumb, idle 18% ink, coral on hover. <b>Fades</b> 28px top / 32px bottom, only when content is hidden.</li>
          <li><b>Header glass</b> blur(22px) saturate(1.7) over the app background. <b>Backdrop</b> blur(3px) + 35% ink (kept, already canonical).</li>
          <li><b>Motion</b> in 420ms cubic-bezier(.32,.72,0,1), out 280ms ease-in. Side = from right, Sheet = from bottom + grab handle + safe-area, Modal = scale up. Reduced-motion = fade only.</li>
        </ul>
      </section>

      <style>{CSS}</style>
    </div>
  );
}

const CSS = `
.gd-page{ min-height:100vh; font-family:ui-sans-serif,system-ui,-apple-system,"Segoe UI",sans-serif;
  padding:40px 32px 90px; -webkit-font-smoothing:antialiased; }
.gd-page[data-page-theme="dark"]{ background:#0b0e14; color:#e6edf3; }
.gd-page[data-page-theme="light"]{ background:#f4f6f9; color:#141a22; }

.gd-top{ max-width:1120px; margin:0 auto 20px; display:flex; align-items:flex-start; justify-content:space-between; gap:24px; }
.gd-h1{ margin:0; font-size:25px; font-weight:780; letter-spacing:-0.025em; }
.gd-lede{ margin:10px 0 0; font-size:14px; line-height:1.6; max-width:80ch; opacity:.82; }
.gd-pagetoggle{ flex-shrink:0; padding:9px 15px; border-radius:11px; font:inherit; font-size:12.5px; font-weight:650; cursor:pointer;
  border:1px solid currentColor; background:transparent; color:inherit; opacity:.75; transition:opacity .15s ease; }
.gd-pagetoggle:hover{ opacity:1; }

.gd-modebar{ max-width:1120px; margin:0 auto 18px; display:flex; align-items:center; gap:7px; flex-wrap:wrap; }
.gd-modebtn{ font:inherit; font-size:12.5px; font-weight:620; padding:8px 14px; border-radius:10px; cursor:pointer;
  border:1px solid rgba(128,128,128,0.28); background:transparent; color:inherit; opacity:.7; transition:all .15s ease; }
.gd-modebtn:hover{ opacity:.95; }
.gd-modebtn.is-on{ opacity:1; border-color:#FF6B4A; background:rgba(255,107,74,0.12); color:inherit; }
.gd-modenote{ font-size:12px; opacity:.55; margin-left:6px; }

.gd-pair{ max-width:1120px; margin:0 auto; display:grid; grid-template-columns:1fr 1fr; gap:18px; }
@media (max-width:860px){ .gd-pair{ grid-template-columns:1fr; } }

/* ── Stage ────────────────────────────────────────────────────────────── */
.gd-stage{ position:relative; height:560px; border-radius:22px; overflow:hidden;
  --surface:#ffffff; --text:#2D1810; --text2:#5A3A28; --text3:rgba(45,24,16,0.55);
  --border:rgba(45,24,16,0.10); --border-soft:rgba(45,24,16,0.06); --nested:rgba(45,24,16,0.035);
  --coral:#FF6B4A; --coral-soft:#FF8A65; --coral-tint:rgba(255,107,74,0.12);
  --ctrl-hover:rgba(15,23,42,0.06); --scroll:rgba(45,24,16,0.18);
  --glass-bg:rgba(255,255,255,0.46); --glass-border:rgba(255,255,255,0.7);
  --shadow:0 26px 70px rgba(45,24,16,0.26), 0 2px 10px rgba(45,24,16,0.10);
  --stage-base:#e9edf3; background:var(--stage-base); }
.gd-stage[data-theme="dark"]{
  --surface:#171f30; --text:#EFF6FF; --text2:#94A3B8; --text3:#64748B;
  --border:rgba(255,255,255,0.08); --border-soft:rgba(255,255,255,0.05); --nested:rgba(255,255,255,0.045);
  --coral:#FF6B4A; --coral-soft:#FF8A65; --coral-tint:rgba(255,107,74,0.18);
  --ctrl-hover:rgba(255,255,255,0.10); --scroll:rgba(255,255,255,0.18);
  --glass-bg:rgba(18,25,40,0.42); --glass-border:rgba(255,255,255,0.12);
  --shadow:0 30px 80px rgba(0,0,0,0.58); --stage-base:#0c111b; }
.gd-aurora{ position:absolute; inset:-20%; pointer-events:none;
  background:
    radial-gradient(42% 42% at 22% 26%, rgba(255,138,101,0.55), transparent 70%),
    radial-gradient(40% 40% at 82% 20%, rgba(124,131,255,0.42), transparent 72%),
    radial-gradient(48% 48% at 74% 86%, rgba(97,186,255,0.40), transparent 72%),
    radial-gradient(40% 40% at 26% 84%, rgba(255,107,74,0.34), transparent 74%);
  filter:blur(18px); opacity:.9; }
.gd-stage[data-theme="dark"] .gd-aurora{ opacity:.5; }
.gd-stage-tag{ position:absolute; top:12px; left:14px; z-index:1; font-size:10.5px; font-weight:700; letter-spacing:0.08em;
  text-transform:uppercase; padding:3px 8px; border-radius:999px; color:var(--text3);
  background:var(--surface); border:1px solid var(--border-soft); }

/* Backdrop — canonical blur kept */
.gd-scrim{ position:absolute; inset:0; z-index:2; background:rgba(0,0,0,0.35);
  -webkit-backdrop-filter:blur(3px); backdrop-filter:blur(3px); animation:gdScrimIn .24s ease both; }
@keyframes gdScrimIn{ from{opacity:0} to{opacity:1} }

/* ── Panel ────────────────────────────────────────────────────────────── */
.gd-panel{ position:absolute; z-index:3; display:flex; flex-direction:column; overflow:hidden;
  background:var(--surface); border:1px solid var(--glass-border); box-shadow:var(--shadow); }
.gd-panel--side{ top:16px; right:16px; bottom:16px; width:362px; max-width:calc(100% - 32px); border-radius:18px;
  animation:gdSide .42s cubic-bezier(.32,.72,0,1) both; }
.gd-panel--sheet{ left:16px; right:16px; bottom:0; max-height:calc(100% - 30px); border-radius:20px 20px 0 0;
  padding-bottom:max(0px, env(safe-area-inset-bottom)); animation:gdSheet .42s cubic-bezier(.32,.72,0,1) both; }
.gd-panel--modal{ top:50%; left:50%; transform:translate(-50%,-50%); width:362px; max-width:calc(100% - 32px); max-height:calc(100% - 40px); border-radius:18px;
  animation:gdModal .42s cubic-bezier(.32,.72,0,1) both; }
@keyframes gdSide{ from{opacity:0; transform:translateX(102%)} to{opacity:1; transform:translateX(0)} }
@keyframes gdSheet{ from{opacity:0; transform:translateY(102%)} to{opacity:1; transform:translateY(0)} }
@keyframes gdModal{ from{opacity:0; transform:translate(-50%,-50%) scale(.95)} to{opacity:1; transform:translate(-50%,-50%) scale(1)} }

.gd-grab{ position:absolute; top:8px; left:50%; transform:translateX(-50%); width:36px; height:4px; border-radius:999px; background:var(--text3); opacity:.5; }

/* ── Header (glass) ───────────────────────────────────────────────────── */
.gd-head{ flex-shrink:0; display:flex; align-items:center; gap:12px; padding:18px 14px 16px 22px;
  background:var(--glass-bg); -webkit-backdrop-filter:blur(22px) saturate(1.7); backdrop-filter:blur(22px) saturate(1.7);
  border-bottom:1px solid var(--glass-border); }
.gd-panel--sheet .gd-head{ padding-top:22px; }
.gd-title{ position:relative; display:inline-block; margin:0; font-size:17px; font-weight:620; letter-spacing:-0.02em; color:var(--text); line-height:1.3; padding-bottom:6px; }
.gd-underline{ position:absolute; left:0; bottom:0; width:32px; height:2px; border-radius:2px; background:var(--coral);
  transform:scaleX(0); transform-origin:left center; animation:gdDraw .46s cubic-bezier(.34,1.3,.5,1) .14s forwards; }
@keyframes gdDraw{ to{ transform:scaleX(1) } }
.gd-sub{ margin:2px 0 0; font-size:12.5px; font-weight:450; color:var(--text2); line-height:1.35; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }

/* ── Controls ─────────────────────────────────────────────────────────── */
.gd-ctrls{ display:flex; align-items:center; gap:2px; flex-shrink:0; }
.gd-ic{ width:32px; height:32px; display:inline-flex; align-items:center; justify-content:center; border:none; border-radius:8px;
  background:transparent; color:var(--text3); cursor:pointer; transition:background .16s ease, color .16s ease, transform .08s ease; }
.gd-ic:hover{ background:var(--ctrl-hover); color:var(--text); }
.gd-ic:active{ transform:scale(.92); }
.gd-ic:focus-visible{ outline:2px solid var(--coral); outline-offset:2px; }

/* ── Body + fades ─────────────────────────────────────────────────────── */
.gd-bodywrap{ position:relative; flex:1; min-height:0; }
.gd-body{ height:100%; overflow:auto; overscroll-behavior:contain; padding:18px 22px 22px; background:var(--surface);
  scrollbar-width:thin; scrollbar-color:var(--scroll) transparent; }
.gd-body::-webkit-scrollbar{ width:8px; }
.gd-body::-webkit-scrollbar-track{ background:transparent; }
.gd-body::-webkit-scrollbar-thumb{ background:var(--scroll); border-radius:999px; border:2px solid transparent; background-clip:padding-box; }
.gd-body::-webkit-scrollbar-thumb:hover{ background:var(--coral); background-clip:padding-box; }
.gd-fade{ position:absolute; left:0; right:0; height:30px; pointer-events:none; opacity:0; transition:opacity .18s ease; z-index:1; }
.gd-fade--top{ top:0; height:28px; background:linear-gradient(to bottom, var(--surface), transparent); }
.gd-fade--bottom{ bottom:0; height:34px; background:linear-gradient(to top, var(--surface), transparent); }
.gd-fade.is-on{ opacity:1; }

.gd-to{ display:flex; align-items:center; gap:11px; }
.gd-avatar{ width:38px; height:38px; flex-shrink:0; border-radius:50%; display:flex; align-items:center; justify-content:center; font-size:13px; font-weight:700; color:#fff; background:linear-gradient(135deg,var(--coral-soft),var(--coral)); }
.gd-to-name{ margin:0; font-size:14px; font-weight:650; color:var(--text); }
.gd-to-sub{ margin:1px 0 0; font-size:12px; color:var(--text2); white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
.gd-chiplabel{ margin-left:auto; flex-shrink:0; font-size:11px; font-weight:650; padding:3px 9px; border-radius:999px; color:var(--coral); background:var(--coral-tint); }
.gd-label{ margin:18px 0 7px; font-size:11px; font-weight:700; letter-spacing:0.05em; text-transform:uppercase; color:var(--text3); }
.gd-field{ font-size:13px; line-height:1.6; color:var(--text); padding:13px 14px; border-radius:12px; background:var(--nested); border:1px solid var(--border-soft); }
.gd-rows{ display:flex; flex-direction:column; }
.gd-row{ display:flex; align-items:center; justify-content:space-between; gap:12px; padding:9px 0; border-bottom:1px solid var(--border-soft); font-size:13px; }
.gd-row:last-child{ border-bottom:none; }
.gd-row span{ color:var(--text2); }
.gd-row b{ color:var(--text); font-weight:600; }
.gd-hint{ margin:16px 0 0; font-size:12px; color:var(--text3); line-height:1.5; }

/* ── Footer ───────────────────────────────────────────────────────────── */
.gd-foot{ flex-shrink:0; display:flex; justify-content:flex-end; gap:9px; padding:13px 18px; background:var(--surface); border-top:1px solid transparent; transition:border-color .18s ease; }
.gd-foot.is-divided{ border-top-color:var(--border-soft); }
.gd-btn{ font:inherit; font-size:13px; font-weight:650; padding:9px 16px; border-radius:11px; cursor:pointer; transition:filter .15s ease, background .15s ease, transform .08s ease; }
.gd-btn:active{ transform:scale(.97); }
.gd-btn:focus-visible{ outline:2px solid var(--coral); outline-offset:2px; }
.gd-btn--ghost{ border:1px solid var(--border); background:transparent; color:var(--text2); }
.gd-btn--ghost:hover{ background:var(--ctrl-hover); color:var(--text); }
.gd-btn--primary{ border:1px solid transparent; background:var(--coral); color:#fff; }
.gd-btn--primary:hover{ filter:brightness(1.04); }

/* ── Minimised chip ───────────────────────────────────────────────────── */
.gd-chip{ position:absolute; z-index:3; right:18px; bottom:18px; display:flex; align-items:center; gap:10px; width:240px; max-width:calc(100% - 36px); height:48px;
  padding:0 8px 0 13px; border-radius:14px; cursor:pointer; text-align:left; font:inherit;
  background:var(--glass-bg); -webkit-backdrop-filter:blur(20px) saturate(1.6); backdrop-filter:blur(20px) saturate(1.6);
  border:1px solid var(--glass-border); box-shadow:var(--shadow);
  animation:gdChipIn .34s cubic-bezier(.34,1.3,.5,1) both; }
@keyframes gdChipIn{ from{ opacity:0; transform:translateY(14px) scale(.96) } to{ opacity:1; transform:none } }
.gd-chip-ic{ display:inline-flex; color:var(--coral); flex-shrink:0; }
.gd-chip-txt{ flex:1; min-width:0; display:flex; flex-direction:column; line-height:1.2; }
.gd-chip-title{ font-size:12.5px; font-weight:700; color:var(--text); }
.gd-chip-sub{ font-size:11px; color:var(--text2); white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
.gd-chip-x{ width:28px; height:28px; display:inline-flex; align-items:center; justify-content:center; flex-shrink:0; border-radius:8px; color:var(--text3); transition:background .16s ease,color .16s ease; }
.gd-chip-x:hover{ background:var(--ctrl-hover); color:var(--text); }

.gd-reopen{ position:absolute; z-index:3; top:50%; left:50%; transform:translate(-50%,-50%); font:inherit; font-size:13px; font-weight:650; padding:11px 20px; border-radius:12px; cursor:pointer;
  color:var(--text); background:var(--surface); border:1px solid var(--border); box-shadow:0 8px 24px rgba(0,0,0,0.12); }
.gd-reopen:hover{ background:var(--ctrl-hover); }

/* ── Spec panel ───────────────────────────────────────────────────────── */
.gd-spec{ max-width:1120px; margin:26px auto 0; padding:20px 22px; border-radius:16px; border:1px solid rgba(128,128,128,0.2); }
.gd-spec-h{ margin:0 0 10px; font-size:13px; font-weight:720; letter-spacing:0.01em; }
.gd-spec-list{ margin:0; padding:0; list-style:none; display:flex; flex-direction:column; gap:7px; }
.gd-spec-list li{ font-size:12.5px; line-height:1.55; opacity:.72; }
.gd-spec-list b{ font-weight:680; opacity:1; }

@media (prefers-reduced-motion:reduce){
  .gd-panel--side,.gd-panel--sheet,.gd-panel--modal,.gd-chip,.gd-scrim{ animation-duration:.01ms; }
  .gd-underline{ animation:none; transform:scaleX(1); }
}
`;
