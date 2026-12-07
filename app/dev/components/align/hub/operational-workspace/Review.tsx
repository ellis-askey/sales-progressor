"use client";

// Review — the dev review harness for the Hub operational workspace. Renders the EXACT
// reusable components (OperationalWorkspace) with isolated fixtures + simulated
// callbacks (no real operation ever runs), a comprehensive state inspector, theme /
// viewport / motion controls, a live compliance check against the agreed disciplines,
// the functional parity register, and ONE approval + refinement field. The composition
// is kept visually separate from the testing/compliance chrome (brief §12).

import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { OperationalWorkspace } from "../OperationalWorkspace";
import { makeSimCallbacks, REMINDERS, ATTENTION_EXTRA, SURVEYS, ENQUIRIES, DIARY, type SimMode } from "../fixtures";
import { WEATHER_STATES, WEATHER_BY_ID } from "../weather-fixtures";
import type { AttentionRow } from "../types";
import { PARITY, PARITY_SUMMARY } from "../parity";
import { Compliant } from "../../compliance";
import { applyAgreedTokens, type Theme } from "../../standards";
import { setCoverageEntryAction } from "@/app/actions/coverage-alignment";

type SecMode = "populated" | "empty" | "loading" | "error";
type Density = "minimal" | "default" | "max";
const LONG = "The Old Rectory, Fitzmaurice-Kellerman Lane, Little Chalfont, Amersham HP7 9ZZ";
const DATE_ISO = "2026-12-07T09:00:00Z";
// The full supported width range — treats 1200px as one point, not the definitive
// desktop. 0 = full available width.
const WIDTHS: [number, string][] = [[0, "Full"], [320, "320"], [375, "375"], [390, "390"], [640, "640"], [768, "768"], [1024, "1024"], [1280, "1280"], [1440, "1440"], [1600, "1600"], [1800, "1800"], [1920, "1920"]];

export function Review({ approved: approvedInit }: { approved?: string }) {
  const [theme, setTheme] = useState<Theme>("sunset");
  const [width, setWidth] = useState<number>(0);
  const [motion, setMotion] = useState<"full" | "reduced">("full");
  const [sim, setSim] = useState<SimMode>("succeed");
  const [modes, setModes] = useState<Record<"attention" | "surveys" | "enquiries" | "diary", SecMode>>({ attention: "populated", surveys: "populated", enquiries: "populated", diary: "populated" });
  const [density, setDensity] = useState<Density>("default");
  const [longAddr, setLongAddr] = useState(false);
  const [weatherId, setWeatherId] = useState<string>("clear");
  const [resetKey, setResetKey] = useState(0);
  const [rec, setRec] = useState(approvedInit);
  const [note, setNote] = useState("");
  const [pending, startTransition] = useTransition();

  const simRef = useRef({ mode: sim }).current; simRef.mode = sim;
  const cb = useMemo(() => makeSimCallbacks(simRef), [simRef]);

  // apply html-level theme/motion for the composition — in an effect, not during
  // render (a render-time DOM mutation can trip React 19 hydration).
  useEffect(() => {
    const el = document.documentElement;
    el.setAttribute("data-theme", theme);
    if (theme === "dark") el.setAttribute("data-night", "true"); else el.removeAttribute("data-night");
    el.setAttribute("data-hw-motion", motion);
  }, [theme, motion]);
  const agreed = applyAgreedTokens(theme) as React.CSSProperties;

  const dup = <T,>(xs: T[], n: number): T[] => Array.from({ length: n }, (_, i) => ({ ...(xs[i % xs.length] as object), id: `${(xs[i % xs.length] as { id?: string }).id ?? "x"}-${i}`, transactionId: `dup-${i}` } as T));
  const lengthen = <T extends { address: string }>(xs: T[]): T[] => longAddr ? xs.map((x, i) => (i === 0 ? { ...x, address: LONG } : x)) : xs;
  const has = (m: SecMode) => m === "populated" || m === "loading"; // data present (loading uses skeleton)
  const attention: AttentionRow[] = !has(modes.attention) ? [] : lengthen(density === "minimal" ? [REMINDERS[0]] : density === "max" ? [...dup(REMINDERS, 8), ...ATTENTION_EXTRA] : [...REMINDERS, ...ATTENTION_EXTRA]);
  const surveys = !has(modes.surveys) ? [] : lengthen(density === "minimal" ? [SURVEYS[0]] : density === "max" ? dup(SURVEYS, 7) : SURVEYS);
  const enquiries = !has(modes.enquiries) ? [] : lengthen(density === "minimal" ? [ENQUIRIES[0]] : density === "max" ? dup(ENQUIRIES, 6) : ENQUIRIES);
  const diary = !has(modes.diary) ? [] : lengthen(density === "minimal" ? [DIARY[0]] : DIARY);
  const loading = { attention: modes.attention === "loading", surveys: modes.surveys === "loading", enquiries: modes.enquiries === "loading", diary: modes.diary === "loading" };
  const error = { attention: modes.attention === "error", surveys: modes.surveys === "error", enquiries: modes.enquiries === "error", diary: modes.diary === "error" };

  const vpWidth = width > 0 ? width : undefined;

  function decide(status: "approved" | "refine") {
    setRec(status);
    startTransition(async () => {
      await Promise.all([
        setCoverageEntryAction({ pageId: "hub", entryId: "operational-workspace", status, note }),
        setCoverageEntryAction({ pageId: "hub", entryId: "combined-attention-card", status }),
        setCoverageEntryAction({ pageId: "hub", entryId: "todays-diary-card", status }),
      ].map((p) => p.catch(() => {})));
    });
  }

  return (
    <div className="agent-shell-root" style={agreed}>
      <div className="hwr">
        <div className="hwr-top">
          <div><div className="da-eyebrow">Hub · operational workspace</div><h1 className="hwr-title">The redesigned upper Hub</h1><p className="hwr-sub">The exact reusable components, on isolated fixtures and simulated callbacks. Interact freely — or drive any state from the inspector below. No real operation runs.</p></div>
          <a className="hwr-ref" href="/agent/hub" target="_blank" rel="noreferrer">Current Hub ↗</a>
        </div>

        <div className="hwr-controls">
          <Seg label="Theme" value={theme} set={(v) => setTheme(v as Theme)} opts={[["sunset", "Light"], ["dark", "Dark"]]} />
          <Seg label="Motion" value={motion} set={(v) => setMotion(v as typeof motion)} opts={[["full", "Full"], ["reduced", "Reduced"]]} />
          <div className="hwr-seg-wrap">
            <span className="hwr-seg-lbl">Width</span>
            <select className="hw-input" value={width} onChange={(e) => setWidth(Number(e.target.value))} aria-label="Composition width">
              {WIDTHS.map(([w, l]) => <option key={w} value={w}>{l}{w > 0 ? "px" : ""}</option>)}
            </select>
          </div>
        </div>

        {/* THE COMPOSITION — on the real app background, visually separate */}
        <div className="hwr-stage" data-theme={theme}>
          <div className="app-bg-layer hwr-bg" aria-hidden />
          <div className="hwr-vp" style={vpWidth ? { maxWidth: vpWidth } : undefined}>
            <Compliant sig={`${theme}-${resetKey}-${density}-${longAddr}-${weatherId}-${width}-${JSON.stringify(modes)}`}>
              <OperationalWorkspace key={resetKey} attention={attention} surveys={surveys} enquiries={enquiries} diary={diary} cb={cb} loading={loading} error={error} weather={WEATHER_BY_ID[weatherId]} dateISO={DATE_ISO} weatherPostcode={["clear", "wet", "stale"].includes(weatherId) ? "BA1 1AA" : null} onSaveWeatherLocation={async (pc) => { setWeatherId(pc ? "clear" : "no-location"); return { ok: true }; }} />
            </Compliant>
          </div>
        </div>

        {/* INSPECTOR + CHROME — separate from the composition */}
        <div className="hwr-panels">
          <div className="hwr-panel">
            <h3 className="hwr-h">State inspector</h3>
            <div className="hwr-insp">
              {(["attention", "surveys", "enquiries", "diary"] as const).map((s) => (
                <div className="hwr-insp-row" key={s}>
                  <span className="hwr-insp-l">{s === "attention" ? "reminders" : s}</span>
                  <Seg value={modes[s]} set={(v) => setModes((m) => ({ ...m, [s]: v as SecMode }))} opts={[["populated", "Populated"], ["empty", s === "diary" ? "Empty" : "Positive"], ["loading", "Loading"], ["error", "Error"]]} small />
                </div>
              ))}
              <div className="hwr-insp-row"><span className="hwr-insp-l">Density</span><Seg value={density} set={(v) => setDensity(v as Density)} opts={[["minimal", "Minimal"], ["default", "Default"], ["max", "Max"]]} small /></div>
              <div className="hwr-insp-row"><span className="hwr-insp-l">Long addresses</span><Seg value={longAddr ? "on" : "off"} set={(v) => setLongAddr(v === "on")} opts={[["off", "Off"], ["on", "On"]]} small /></div>
              <div className="hwr-insp-row"><span className="hwr-insp-l">Weather</span><select className="hw-input" value={weatherId} onChange={(e) => setWeatherId(e.target.value)} aria-label="Weather state">{WEATHER_STATES.map((w) => <option key={w.id} value={w.id}>{w.label}</option>)}</select></div>
              <div className="hwr-insp-row"><span className="hwr-insp-l">Next action</span><Seg value={sim} set={(v) => setSim(v as SimMode)} opts={[["succeed", "Succeed"], ["fail", "Fail"], ["slow", "Slow"]]} small /></div>
              <div className="hwr-insp-row" style={{ gap: 6 }}><button className="hw-btn" onClick={() => setResetKey((k) => k + 1)}>Reset fixtures</button><button className="hw-btn" onClick={() => setResetKey((k) => k + 1)}>Replay transition</button></div>
            </div>
          </div>

          <div className="hwr-panel">
            <h3 className="hwr-h">Compliance</h3>
            <p className="hwr-note"><b>Auto‑enforced</b> (machine‑checked live on the composition — a discreet warning appears on any deviating element): typography (no uppercase, weight ≤600, 11px floor), colour (AA contrast computed against the rendered <i>translucent</i> background), surfaces (radius on the agreed scale), iconography (icon‑only controls have accessible names).</p>
            <p className="hwr-note"><b>Verified by eye</b> this pass (not machine‑checkable): spacing‑scale adherence; responsive composition at 320/375/390/768/1024/1280px (container‑query variants, no truncation of operational info); focus‑visible rings, keyboard menus, reduced‑motion; content voice.</p>
            <p className="hwr-note"><b>Resolved this pass:</b> card supporting text removed (was 3.8:1); empty/weather text raised to the AA secondary token + the 11px floor (was 3.8:1 / 9px); segmented‑control inactive text raised to the secondary token (AA on the card material, composited over the glass).</p>
            <p className="hwr-note" style={{ color: "var(--agent-warning)" }}><b>Flagged for your decision:</b> the alignment page formally has FIVE agreed disciplines + three still &ldquo;Later&rdquo; (Components &amp; controls, Motion, Navigation). Your brief names the final three as Dimensions &amp; responsiveness, Interaction &amp; accessibility, Content &amp; component governance and says they were authorised as active — there is no such record in the system and the names differ. I&rsquo;ve honoured their applicable rules here and verified them by eye, but have NOT silently marked them agreed. Reconcile the naming + formalise them and I&rsquo;ll wire their machine‑checkable parts into auto‑enforcement.</p>
          </div>

          <div className="hwr-panel hwr-panel-wide">
            <h3 className="hwr-h">Functional parity register</h3>
            <p className="hwr-note">{PARITY_SUMMARY}</p>
            {PARITY.map((g) => (
              <div className="hwr-parity-g" key={g.group}>
                <div className="hwr-parity-gh">{g.group}</div>
                <table className="hwr-parity"><tbody>{g.rows.map((r, i) => <tr key={i}><td>{r.capability}</td><td className="hwr-loc">{r.location}</td><td><span className="hwr-st" data-s={r.status}>{r.status}</span></td></tr>)}</tbody></table>
              </div>
            ))}
          </div>

          <div className="hwr-panel hwr-panel-wide" data-approved={rec === "approved" || undefined}>
            <h3 className="hwr-h">Approve the operational workspace{rec === "approved" ? <span className="hwr-badge">Approved</span> : null}</h3>
            <p className="hwr-note">One approval registers the combined attention card + Today&rsquo;s diary + the workspace composition in the approved library and updates the Hub coverage register. Integration then wires real data + the exact existing ChaseDrawer / ConfirmReviewTray to these components — no second implementation.</p>
            <div className="hwr-approve">
              <input className="hw-input hw-grow" placeholder="Refinement feedback (optional)" value={note} onChange={(e) => setNote(e.target.value)} />
              <button className="hw-btn" data-on={rec === "refine" ? "refine" : undefined} disabled={pending} onClick={() => decide("refine")}>Request refinement</button>
              <button className="hw-btn hw-btn-primary" disabled={pending} onClick={() => decide("approved")}>Approve</button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function Seg({ label, value, set, opts, small }: { label?: string; value: string; set: (v: string) => void; opts: [string, string][]; small?: boolean }) {
  return (
    <div className="hwr-seg-wrap">
      {label && <span className="hwr-seg-lbl">{label}</span>}
      <div className={`hwr-seg${small ? " hwr-seg-sm" : ""}`}>{opts.map(([v, l]) => <button key={v} data-on={value === v || undefined} onClick={() => set(v)}>{l}</button>)}</div>
    </div>
  );
}
