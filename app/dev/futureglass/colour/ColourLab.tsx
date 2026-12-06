"use client";

// ColourLab — the Colour, Contrast & Semantic States laboratory. One philosophy
// + playground drives every demonstration at once (scoped .cxc): the vocabulary,
// the primary-action study, the semantic states and attention hierarchy, the
// glass behaviour, the full-page previews, and a live WCAG report. Nothing here
// escapes .cxc; production colour is untouched.

import { useMemo, useState, type CSSProperties } from "react";
import { CornersOut, X, ArrowCounterClockwise, Export } from "@phosphor-icons/react";
import { PHILOS, type Philo } from "./colour-data";
import { Vocabulary } from "./Vocabulary";
import { PrimaryAction } from "./PrimaryAction";
import { SemanticStates } from "./SemanticStates";
import { GlassColour } from "./GlassColour";
import { ColourPage } from "./ColourPages";
import { ContrastReport } from "./ContrastReport";

type Theme = "light" | "dark";
type Glass = "full" | "reduced";
type Page = "hub" | "file" | "allfiles";
type Multi = { accentI: number; warm: number; contrast: number; semI: number };

const DEFAULTS: Multi = { accentI: 1, warm: 0.5, contrast: 0.5, semI: 1 };

const PRESETS: { name: string; philo: Philo; m: Multi }[] = [
  { name: "Signature", philo: "e", m: { accentI: 1, warm: 0.5, contrast: 0.55, semI: 1 } },
  { name: "Calm neutral", philo: "c", m: { accentI: 0.85, warm: 0.4, contrast: 0.5, semI: 0.85 } },
  { name: "High legibility", philo: "d", m: { accentI: 1, warm: 0.5, contrast: 0.75, semI: 1.18 } },
  { name: "Today", philo: "a", m: DEFAULTS },
];

// tokens dumped by "Export proposed colour tokens"
const EXPORT_TOKENS = [
  "--cc-text", "--cc-text-2", "--cc-text-3", "--cc-meta", "--cc-disabled", "--cc-placeholder", "--cc-inverse", "--cc-link",
  "--cc-canvas", "--cc-bg", "--cc-surface", "--cc-surface2", "--cc-raised", "--cc-sunken", "--cc-hover", "--cc-selected",
  "--cc-brand", "--cc-primary-bg", "--cc-primary-fg", "--cc-sec-fg", "--cc-nav-ind", "--cc-focus", "--cc-destructive",
  "--cc-ok", "--cc-ok-bg", "--cc-warn", "--cc-warn-bg", "--cc-err", "--cc-err-bg", "--cc-info", "--cc-info-bg",
  "--cc-prog", "--cc-hold", "--cc-pend", "--cc-attn", "--cc-attn-bg", "--cc-neutral",
];

export function ColourLab() {
  const [philo, setPhilo] = useState<Philo>("e");
  const [theme, setTheme] = useState<Theme>("light");
  const [glass, setGlass] = useState<Glass>("full");
  const [mobile, setMobile] = useState(false);
  const [m, setM] = useState<Multi>({ accentI: 1, warm: 0.5, contrast: 0.55, semI: 1 });
  const [page, setPage] = useState<Page>("hub");
  const [compare, setCompare] = useState(false);
  const [against, setAgainst] = useState<Philo>("a");
  const [fs, setFs] = useState<null | Philo>(null);
  const [exporting, setExporting] = useState(false);

  const sig = `${philo}-${theme}-${glass}-${m.accentI}-${m.warm}-${m.contrast}-${m.semI}`;

  const rootStyle = useMemo<CSSProperties>(() => ({
    ["--accent-i" as string]: m.accentI,
    ["--neutral-warm" as string]: m.warm,
    ["--text2-contrast" as string]: m.contrast,
    ["--sem-i" as string]: m.semI,
  }), [m]);

  // a scoped .cxc wrapper carrying the current philosophy/theme/glass + multipliers
  const scope = (over: { philo?: Philo; style?: CSSProperties } = {}) => ({
    className: "cxc",
    "data-philo": over.philo ?? philo,
    "data-theme": theme,
    "data-glass": glass,
    "data-view": mobile ? "mobile" : "desktop",
    style: { ...rootStyle, ...over.style } as CSSProperties,
  });

  const exportCss = useMemo(() => {
    if (!exporting || typeof document === "undefined") return "";
    const probe = document.querySelector<HTMLElement>(`[data-cc-export]`);
    if (!probe) return "";
    const cs = getComputedStyle(probe);
    const lines = EXPORT_TOKENS.map((t) => `  ${t}: ${cs.getPropertyValue(t).trim()};`);
    return `/* TSP colour — ${PHILOS.find((p) => p.id === philo)?.name}, ${theme} */\n:root {\n${lines.join("\n")}\n}`;
  }, [exporting, philo, theme, sig]);

  const Section = ({ n, title, blurb, children }: { n: string; title: string; blurb?: string; children: React.ReactNode }) => (
    <section style={{ marginTop: 44 }}>
      <div style={{ marginBottom: 16 }}>
        <span className="cc-rolelabel" style={{ fontFamily: "var(--font-geist-mono), monospace" }}>{n}</span>
        <h3 className="mt-1 text-xl font-semibold tracking-tight" style={{ color: "var(--agent-text-primary)" }}>{title}</h3>
        {blurb && <p className="mt-1.5 max-w-2xl text-[14px] leading-relaxed" style={{ color: "var(--agent-text-secondary)" }}>{blurb}</p>}
      </div>
      {children}
    </section>
  );

  return (
    <section style={{ marginTop: 56 }}>
      {/* hidden export probe carries the live tokens for getComputedStyle */}
      <div {...scope()} data-cc-export style={{ ...rootStyle, position: "absolute", width: 0, height: 0, overflow: "hidden", opacity: 0, pointerEvents: "none" }} />

      <div style={{ marginBottom: 14 }}>
        <p className="text-[13px] font-semibold uppercase tracking-[0.14em]" style={{ color: "var(--fg-accent)" }}>Laboratory</p>
        <h2 className="mt-2 text-2xl font-bold tracking-tight" style={{ color: "var(--agent-text-primary)" }}>Colour, contrast &amp; semantic states</h2>
        <p className="mt-2 max-w-2xl text-[14px] leading-relaxed" style={{ color: "var(--agent-text-secondary)" }}>
          A canonical colour system for TSP. One brand, used with restraint; refined neutrals carrying the hierarchy; a coordinated
          set of operational states; and the same system proven on glass, in dark mode and against WCAG. Pick a philosophy and the
          whole lab recolours at once. Isolated from production.
        </p>
      </div>

      {/* ── controls ─────────────────────────────────────────────────────── */}
      <div className="cc-controls" style={{ marginBottom: 10 }}>
        <div className="cc-ctl-row">
          <span className="cc-cap">Philosophy</span>
          <div className="cc-group">
            {PHILOS.map((p) => (
              <button key={p.id} className={`cc-seg ${philo === p.id ? "on" : ""}`} onClick={() => setPhilo(p.id)}>{p.id.toUpperCase()}</button>
            ))}
          </div>
          <span className="cc-cap" style={{ marginLeft: 8 }}>Preset</span>
          <div className="cc-group">
            {PRESETS.map((pr) => (
              <button key={pr.name} className="cc-seg" onClick={() => { setPhilo(pr.philo); setM(pr.m); }}>{pr.name}</button>
            ))}
          </div>
        </div>
        <div className="cc-ctl-row">
          <span className="cc-cap">View</span>
          <div className="cc-group">
            <button className={`cc-seg ${theme === "light" ? "on" : ""}`} onClick={() => setTheme("light")}>Light</button>
            <button className={`cc-seg ${theme === "dark" ? "on" : ""}`} onClick={() => setTheme("dark")}>Dark</button>
          </div>
          <div className="cc-group">
            <button className={`cc-seg ${glass === "full" ? "on" : ""}`} onClick={() => setGlass("full")}>Full glass</button>
            <button className={`cc-seg ${glass === "reduced" ? "on" : ""}`} onClick={() => setGlass("reduced")}>Reduced</button>
          </div>
          <div className="cc-group">
            <button className={`cc-seg ${!mobile ? "on" : ""}`} onClick={() => setMobile(false)}>Desktop</button>
            <button className={`cc-seg ${mobile ? "on" : ""}`} onClick={() => setMobile(true)}>Mobile</button>
          </div>
          <button className="cc-ctl" onClick={() => setExporting(true)}><Export size={14} /> Export tokens</button>
          <button className="cc-ctl" onClick={() => { setPhilo("e"); setTheme("light"); setGlass("full"); setMobile(false); setM({ accentI: 1, warm: 0.5, contrast: 0.55, semI: 1 }); setCompare(false); setFs(null); }}>
            <ArrowCounterClockwise size={14} /> Reset
          </button>
        </div>
        <div className="cc-ctl-row">
          <Slider label="Accent intensity" min={0.6} max={1.4} step={0.02} value={m.accentI} onChange={(v) => setM({ ...m, accentI: v })} />
          <Slider label="Neutral warmth" min={0} max={1} step={0.02} value={m.warm} onChange={(v) => setM({ ...m, warm: v })} />
          <Slider label="Secondary contrast" min={0} max={1} step={0.02} value={m.contrast} onChange={(v) => setM({ ...m, contrast: v })} />
          <Slider label="Semantic intensity" min={0.7} max={1.3} step={0.02} value={m.semI} onChange={(v) => setM({ ...m, semI: v })} />
        </div>
      </div>

      {/* current philosophy caption */}
      <div {...scope({ style: { background: "transparent", padding: "10px 0", marginBottom: 20 } })}>
        <p className="cc-body" style={{ maxWidth: 760 }}>
          <span className="cc-strong">{PHILOS.find((p) => p.id === philo)?.name}.</span>{" "}
          <span className="cc-secondary">{PHILOS.find((p) => p.id === philo)?.blurb}</span>
        </p>
      </div>

      {/* 01 vocabulary */}
      <Section n="01 · Vocabulary" title="The colour roles" blurb="The complete set of roles — text, surfaces, interactive and semantic — each with its purpose and, where it matters, where not to use it. These are the names the production system would eventually enforce.">
        <div {...scope()}><Vocabulary /></div>
      </Section>

      {/* 02 primary action */}
      <Section n="02 · Primary action" title="Where colour belongs on a button" blurb="The app reaches for a coral fill almost everywhere. This asks where each treatment actually earns its weight — from one hero action to an action repeated down a list.">
        <div {...scope()}><PrimaryAction /></div>
      </Section>

      {/* 03 semantic states + attention */}
      <Section n="03 · Semantic states" title="Operational states & attention" blurb="Real TSP states, mapped to a coordinated semantic set, shown several accessible ways — then assembled into a Hub where only the genuinely exceptional sale pulls the eye.">
        <div {...scope()}><SemanticStates /></div>
      </Section>

      {/* 04 glass */}
      <Section n="04 · Glass" title="Colour on glass" blurb="The palette on translucent surfaces over light, dark, warm, cool and photographic backdrops. Switch the controls to Reduced to see the CSS-fallback material stay coherent.">
        <div {...scope()}><GlassColour /></div>
      </Section>

      {/* 05 full-page */}
      <Section n="05 · Full page" title="The whole system at scale">
        <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 12, flexWrap: "wrap" }}>
          <div className="cc-group">
            {([["hub", "Sales Hub"], ["file", "Property file"], ["allfiles", "All Files"]] as const).map(([id, label]) => (
              <button key={id} className={`cc-seg ${page === id ? "on" : ""}`} onClick={() => setPage(id)}>{label}</button>
            ))}
          </div>
          <div className="cc-group">
            <button className={`cc-seg ${!compare ? "on" : ""}`} onClick={() => setCompare(false)}>Single</button>
            <button className={`cc-seg ${compare ? "on" : ""}`} onClick={() => setCompare(true)}>Compare</button>
          </div>
          {compare && (
            <>
              <span className="cc-cap">Against</span>
              <div className="cc-group">
                {PHILOS.map((p) => (
                  <button key={p.id} className={`cc-seg ${against === p.id ? "on" : ""}`} onClick={() => setAgainst(p.id)}>{p.id.toUpperCase()}</button>
                ))}
              </div>
            </>
          )}
          <button className="cc-ctl" style={{ marginLeft: "auto" }} onClick={() => setFs(philo)}><CornersOut size={13} /> Expand</button>
        </div>

        {compare ? (
          <div style={{ display: "grid", gridTemplateColumns: mobile ? "1fr" : "1fr 1fr", gap: 16 }}>
            {[against, philo].map((pp, i) => (
              <div key={i}>
                <div className="cc-rolelabel" style={{ marginBottom: 8 }}>{PHILOS.find((p) => p.id === pp)?.name}</div>
                <div {...scope({ philo: pp, style: { overflow: "hidden" } })} className="cxc cc-canvas"><div className="cc-page-canvas"><ColourPage page={page} /></div></div>
              </div>
            ))}
          </div>
        ) : (
          <div {...scope({ style: { overflow: "hidden" } })} className="cxc cc-canvas"><div className="cc-page-canvas"><ColourPage page={page} /></div></div>
        )}
      </Section>

      {/* 06 contrast */}
      <Section n="06 · Accessibility" title="Contrast report (WCAG 2.2 AA)">
        <div {...scope({ style: { background: "transparent" } })}><ContrastReport sig={sig} /></div>
      </Section>

      {/* 07 recommendation */}
      <Section n="07 · Recommendation" title="What I'd carry forward">
        <div {...scope()}>
          <div className="cc-surface" style={{ padding: "calc(var(--sp-card) + 4px)" }}>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))", gap: "var(--sp-group) var(--sp-gutter)" }}>
              {RECS.map((r) => (
                <div key={r.from}>
                  <div className="cc-body" style={{ fontWeight: 600 }}>{r.from}</div>
                  <p className="cc-tok-use" style={{ marginTop: 3 }}>{r.text}</p>
                </div>
              ))}
            </div>
            <p className="cc-body" style={{ marginTop: "var(--sp-group)", maxWidth: 720 }}>
              <span className="cc-strong">My recommendation is E — reasoned, not reflexive.</span>{" "}
              <span className="cc-secondary">It keeps coral unmistakably TSP while giving it back its meaning. The decision the contrast report forces is the primary action: white-on-coral measures ~2.8:1 and coral body text ~2.7:1, both below AA — so coral cannot safely be the button fill or a link colour. E therefore makes the primary action neutral-dark (its label clears AA at 17:1) and keeps coral as the signature — the active-nav indicator, the focus ring, urgent &ldquo;needs you&rdquo; accents, the brand mark, and a darkened coral-ink for the occasional link. It borrows C&rsquo;s neutral discipline for the chrome and D&rsquo;s coordinated semantic set so a busy morning reads at a glance. This is a position for review, not a decision taken — the coral-filled hero action is still available where a brand moment matters more than strict AA.</span>
            </p>
          </div>
        </div>
      </Section>

      {/* fullscreen */}
      {fs && (
        <div {...scope({ philo: fs })} className="cxc cc-fs">
          <button className="cc-ctl" onClick={() => setFs(null)} style={{ position: "fixed", top: 16, right: 16, zIndex: 210 }}><X size={14} /> Close</button>
          <div style={{ maxWidth: 1160, margin: "0 auto", padding: "24px 0" }}><ColourPage page={page} /></div>
        </div>
      )}

      {/* export overlay */}
      {exporting && (
        <div onClick={() => setExporting(false)} style={{ position: "fixed", inset: 0, zIndex: 220, background: "rgba(10,10,12,0.55)", display: "flex", alignItems: "center", justifyContent: "center", padding: 24 }}>
          <div onClick={(e) => e.stopPropagation()} style={{ background: "var(--agent-surface-elevated, #fff)", color: "var(--agent-text-primary)", borderRadius: 16, padding: 20, width: "min(680px, 100%)", maxHeight: "80vh", overflow: "auto", boxShadow: "0 20px 60px rgba(0,0,0,0.3)" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
              <strong style={{ fontSize: 15 }}>Proposed colour tokens</strong>
              <button className="cc-ctl" onClick={() => { navigator.clipboard?.writeText(exportCss); }}>Copy</button>
            </div>
            <pre style={{ fontFamily: "var(--font-geist-mono), monospace", fontSize: 11.5, lineHeight: 1.5, whiteSpace: "pre-wrap", background: "var(--agent-surface-subtle, rgba(0,0,0,0.04))", padding: 14, borderRadius: 10, margin: 0 }}>{exportCss}</pre>
            <p style={{ fontSize: 12, color: "var(--agent-text-muted)", marginTop: 10 }}>Resolved values for the current philosophy and theme. A real export would emit light + dark together; this is a snapshot for review.</p>
          </div>
        </div>
      )}
    </section>
  );
}

const RECS: { from: string; text: string }[] = [
  { from: "From A (Current)", text: "Keep coral as the identity — the mark, the signature accent. That part is right; the problem is everywhere else it leaked, onto text and icons that aren't actions." },
  { from: "From B (Restrained)", text: "Take coral off links, section icons, read-only values and every toggle. An accent used everywhere signals nothing." },
  { from: "From C (Apple)", text: "Let tone, elevation and warm neutrals carry the chrome. Neutral-dark is the right primary for repeating and in-list actions." },
  { from: "From D (Semantic)", text: "Adopt one coordinated success / watch / risk / info / hold set, enforced by tokens, so the seven greens and four reds collapse to one of each." },
];

function Slider({ label, min, max, step, value, onChange }: { label: string; min: number; max: number; step: number; value: number; onChange: (v: number) => void }) {
  return (
    <label className="cc-slider">
      <span style={{ minWidth: 118 }}>{label}</span>
      <input type="range" min={min} max={max} step={step} value={value} onChange={(e) => onChange(parseFloat(e.target.value))} />
      <span className="cc-tnum" style={{ minWidth: 30, textAlign: "right", color: "var(--agent-text-muted)" }}>{value.toFixed(2)}</span>
    </label>
  );
}
