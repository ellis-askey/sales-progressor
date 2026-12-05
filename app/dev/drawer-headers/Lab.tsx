"use client";

// /dev/drawer-headers — the craft lab for the forward Glass drawer (critique #271).
// This renders the REAL components from components/ui/GlassDrawer.tsx (inline mode)
// against the real glass-drawer.css tokens, so what is approved here is byte-for-byte
// what migrates into the app. The ONLY dev-only scaffolding is the aurora stage
// behind each drawer (it stands in for the live app so the frosted header has
// something to refract) and the mock body content.

import { useState } from "react";
import { Envelope } from "@phosphor-icons/react";
import {
  GlassDrawer,
  GlassDrawerChip,
  type GlassDrawerMode,
  type GlassDrawerTheme,
} from "@/components/ui/GlassDrawer";

type WinState = "open" | "min" | "closed";

const MODES: { key: GlassDrawerMode; label: string; note: string }[] = [
  { key: "side", label: "Side drawer", note: "Desktop default. Slides in from the right edge." },
  { key: "sheet", label: "Bottom sheet", note: "Small breakpoints. Rises from the bottom with a grab handle." },
  { key: "modal", label: "Centre modal", note: "Confirmations. Scales up in the centre." },
];

function MockBody() {
  return (
    <div style={{ color: "var(--gd-text)" }}>
      <div style={{ display: "flex", alignItems: "center", gap: 11 }}>
        <span style={{ width: 38, height: 38, flexShrink: 0, borderRadius: "50%", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 13, fontWeight: 700, color: "#fff", background: "linear-gradient(135deg,#FF8A65,#FF6B4A)" }}>SM</span>
        <div style={{ minWidth: 0 }}>
          <p style={{ margin: 0, fontSize: 14, fontWeight: 650 }}>Sarah Mitchell</p>
          <p style={{ margin: "1px 0 0", fontSize: 12, color: "var(--gd-text2)", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>Buyer · 14 Frost House, Berkhamsted</p>
        </div>
        <span style={{ marginLeft: "auto", flexShrink: 0, fontSize: 11, fontWeight: 650, padding: "3px 9px", borderRadius: 999, color: "var(--gd-coral)", background: "var(--gd-coral-tint)" }}>Buyer</span>
      </div>

      <p style={labelStyle}>Message</p>
      <div style={{ fontSize: 13, lineHeight: 1.6, padding: "13px 14px", borderRadius: 12, background: "var(--gd-nested)", border: "1px solid var(--gd-border)" }}>
        Hi Sarah, just a quick note to check in on the searches. Your solicitor
        expects them back this week, and once they land we can move towards
        exchange. Anything you need from us in the meantime, let us know.
      </div>

      <p style={{ ...labelStyle, marginTop: 20 }}>On this file</p>
      <div>
        {[["Stage", "Searches ordered"], ["Solicitor", "Hale & Co"], ["Target exchange", "Fri 19 Dec"], ["Last contact", "3 days ago"]].map(([k, v], i, a) => (
          <div key={k} style={{ display: "flex", justifyContent: "space-between", gap: 12, padding: "9px 0", fontSize: 13, borderBottom: i < a.length - 1 ? "1px solid var(--gd-border)" : "none" }}>
            <span style={{ color: "var(--gd-text2)" }}>{k}</span>
            <b style={{ fontWeight: 600 }}>{v}</b>
          </div>
        ))}
      </div>

      <p style={{ margin: "16px 0 0", fontSize: 12, color: "var(--gd-text3)", lineHeight: 1.5 }}>We will log this chase on the file and advance the next chase date.</p>
    </div>
  );
}

const labelStyle = { margin: "18px 0 7px", fontSize: 11, fontWeight: 700, letterSpacing: "0.05em", textTransform: "uppercase", color: "var(--gd-text3)" } as const;

function Stage({ theme, mode }: { theme: GlassDrawerTheme; mode: GlassDrawerMode }) {
  const [win, setWin] = useState<WinState>("open");

  return (
    <div className="lab-stage">
      <div className="lab-aurora" aria-hidden />

      <GlassDrawer
        open={win === "open"}
        inline
        mode={mode}
        theme={theme}
        title="New email"
        subtitle="Sarah Mitchell · 14 Frost House"
        onClose={() => setWin("closed")}
        onMinimise={() => setWin("min")}
        footer={
          <>
            <button type="button" className="lab-btn lab-btn-ghost" onClick={() => setWin("closed")}>Cancel</button>
            <button type="button" className="lab-btn lab-btn-primary">Send chase</button>
          </>
        }
      >
        <MockBody />
      </GlassDrawer>

      {win === "min" && (
        <GlassDrawerChip
          theme={theme}
          title="New email"
          subtitle="Sarah Mitchell · 14 Frost House"
          icon={<Envelope size={17} weight="regular" />}
          onRestore={() => setWin("open")}
          onClose={() => setWin("closed")}
          style={{ right: 18, bottom: 18 }}
        />
      )}

      {win === "closed" && (
        <button type="button" className="lab-reopen" data-gd-theme={theme} onClick={() => setWin("open")}>Open drawer</button>
      )}

      <span className="lab-tag">{theme}</span>
    </div>
  );
}

export default function DrawerHeadersLab() {
  const [pageDark, setPageDark] = useState(true);
  const [mode, setMode] = useState<GlassDrawerMode>("side");

  return (
    <div className="lab-page" data-page-theme={pageDark ? "dark" : "light"}>
      <header className="lab-top">
        <div>
          <h1 className="lab-h1">Glass drawer · canonical</h1>
          <p className="lab-lede">
            This is the real <code>GlassDrawer</code> component and its real stylesheet, not a mock, rendered in light
            and dark. Switch the form factor to feel each entrance, press the minus to tuck it into a chip, scroll the
            body for the fades and the chosen scrollbar, watch the coral underline draw in. Approving this approves the
            exact code that migrates into every drawer and modal.
          </p>
        </div>
        <button type="button" className="lab-pagetoggle" onClick={() => setPageDark((v) => !v)}>
          {pageDark ? "Light page" : "Dark page"}
        </button>
      </header>

      <div className="lab-modebar" role="tablist" aria-label="Form factor">
        {MODES.map((m) => (
          <button key={m.key} role="tab" aria-selected={mode === m.key} className={`lab-modebtn ${mode === m.key ? "is-on" : ""}`} onClick={() => setMode(m.key)}>
            {m.label}
          </button>
        ))}
        <span className="lab-modenote">{MODES.find((m) => m.key === mode)?.note}</span>
      </div>

      <div className="lab-pair">
        <Stage theme="light" mode={mode} />
        <Stage theme="dark" mode={mode} />
      </div>

      <style>{CSS}</style>
    </div>
  );
}

const CSS = `
.lab-page{ min-height:100vh; font-family:ui-sans-serif,system-ui,-apple-system,"Segoe UI",sans-serif; padding:40px 32px 90px; -webkit-font-smoothing:antialiased; }
.lab-page[data-page-theme="dark"]{ background:#0b0e14; color:#e6edf3; }
.lab-page[data-page-theme="light"]{ background:#f4f6f9; color:#141a22; }
.lab-top{ max-width:1120px; margin:0 auto 20px; display:flex; align-items:flex-start; justify-content:space-between; gap:24px; }
.lab-h1{ margin:0; font-size:25px; font-weight:780; letter-spacing:-0.025em; }
.lab-lede{ margin:10px 0 0; font-size:14px; line-height:1.6; max-width:82ch; opacity:.82; }
.lab-lede code{ font-size:13px; padding:1px 5px; border-radius:5px; background:rgba(128,128,128,0.18); }
.lab-pagetoggle{ flex-shrink:0; padding:9px 15px; border-radius:11px; font:inherit; font-size:12.5px; font-weight:650; cursor:pointer; border:1px solid currentColor; background:transparent; color:inherit; opacity:.75; }
.lab-pagetoggle:hover{ opacity:1; }
.lab-modebar{ max-width:1120px; margin:0 auto 18px; display:flex; align-items:center; gap:7px; flex-wrap:wrap; }
.lab-modebtn{ font:inherit; font-size:12.5px; font-weight:620; padding:8px 14px; border-radius:10px; cursor:pointer; border:1px solid rgba(128,128,128,0.28); background:transparent; color:inherit; opacity:.7; transition:all .15s ease; }
.lab-modebtn:hover{ opacity:.95; }
.lab-modebtn.is-on{ opacity:1; border-color:#FF6B4A; background:rgba(255,107,74,0.12); }
.lab-modenote{ font-size:12px; opacity:.55; margin-left:6px; }
.lab-pair{ max-width:1120px; margin:0 auto; display:grid; grid-template-columns:1fr 1fr; gap:18px; }
@media (max-width:860px){ .lab-pair{ grid-template-columns:1fr; } }

/* Stage: dev-only aurora so the glass has the live app to refract. */
.lab-stage{ position:relative; height:560px; border-radius:22px; overflow:hidden; background:#0c111b; }
.lab-aurora{ position:absolute; inset:-20%; pointer-events:none;
  background:
    radial-gradient(42% 42% at 22% 26%, rgba(255,138,101,0.55), transparent 70%),
    radial-gradient(40% 40% at 82% 20%, rgba(124,131,255,0.42), transparent 72%),
    radial-gradient(48% 48% at 74% 86%, rgba(97,186,255,0.40), transparent 72%),
    radial-gradient(40% 40% at 26% 84%, rgba(255,107,74,0.34), transparent 74%);
  filter:blur(18px); }
.lab-tag{ position:absolute; top:12px; left:14px; z-index:60; font-size:10.5px; font-weight:700; letter-spacing:0.08em; text-transform:uppercase; padding:3px 8px; border-radius:999px; color:#fff; background:rgba(0,0,0,0.3); }
.lab-reopen{ position:absolute; z-index:3; top:50%; left:50%; transform:translate(-50%,-50%); font:inherit; font-size:13px; font-weight:650; padding:11px 20px; border-radius:12px; cursor:pointer; color:var(--gd-text); background:var(--gd-surface); border:1px solid var(--gd-border-strong); box-shadow:0 8px 24px rgba(0,0,0,0.18); }

/* Footer buttons — dev placeholders for the app's Button in the real migration. */
.lab-btn{ font:inherit; font-size:13px; font-weight:650; padding:9px 16px; border-radius:11px; cursor:pointer; transition:filter .15s ease, background .15s ease; }
.lab-btn-ghost{ border:1px solid var(--gd-border-strong); background:transparent; color:var(--gd-text2); }
.lab-btn-ghost:hover{ background:var(--gd-hover); color:var(--gd-text); }
.lab-btn-primary{ border:1px solid transparent; background:var(--gd-coral); color:#fff; }
.lab-btn-primary:hover{ filter:brightness(1.04); }
`;
