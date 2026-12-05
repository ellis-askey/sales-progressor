"use client";

// NavShowcase — the full-width prototype section at the bottom of the showroom.
// Hosts the nav state machine, a realistic app-preview workspace, and a small
// set of evaluation controls (state, theme, material, fullscreen, reset) that
// live OUTSIDE the preview and are not part of the navigation design itself.
// Everything is self-contained: no routing, no production side effects.

import { useEffect, useReducer, useState, useCallback } from "react";
import { CornersOut, X, ArrowCounterClockwise } from "@phosphor-icons/react";
import { navReducer, makeInitialState, type NavMode } from "./nav-state";
import { SidebarNav } from "./SidebarNav";
import { Workspace } from "./Workspace";
import { useFgUser } from "./user-context";

const MODES: { id: NavMode; label: string }[] = [
  { id: "compact", label: "Compact rail" },
  { id: "expanded", label: "Expanded" },
  { id: "contextual", label: "Contextual" },
  { id: "collapsed", label: "Collapsed" },
];

export function NavShowcase() {
  const [state, dispatch] = useReducer(navReducer, undefined, () => makeInitialState("expanded"));
  const [theme, setTheme] = useState<"light" | "dark">("light");
  const [plain, setPlain] = useState(false);
  const [fs, setFs] = useState(false);
  const user = useFgUser();

  const reset = useCallback(() => {
    dispatch({ type: "RESET", initial: makeInitialState("expanded") });
    setTheme("light");
    setPlain(false);
    setFs(false);
  }, []);

  // ⌘K / Ctrl-K toggles search from any state; Esc closes overlays / exits FS.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        dispatch({ type: state.overlay === "search" ? "CLOSE_SEARCH" : "OPEN_SEARCH" });
      } else if (e.key === "Escape") {
        if (state.overlay === "search") dispatch({ type: "CLOSE_SEARCH" });
        else if (state.overlay) dispatch({ type: "CLOSE_MENU" });
        else if (fs) setFs(false);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [state.overlay, fs]);

  // Lock page scroll while in fullscreen.
  useEffect(() => {
    if (!fs) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = prev; };
  }, [fs]);

  const preview = (
    <div className={`nvx-preview${fs ? " nvx-fullscreen" : ""}`}>
      <SidebarNav state={state} dispatch={dispatch} profile={user} />
      <Workspace state={state} />
      {fs && (
        <button className="nvx-ctl" onClick={() => setFs(false)} style={{ position: "absolute", top: 16, right: 16, zIndex: 210 }}>
          <X size={14} /> Exit fullscreen
        </button>
      )}
    </div>
  );

  return (
    <section className="nvx" data-theme={theme} data-plain={plain} style={{ marginTop: 56 }}>
      {/* heading */}
      <div style={{ marginBottom: 14 }}>
        <p className="text-[13px] font-semibold uppercase tracking-[0.14em]" style={{ color: "var(--fg-accent)" }}>Prototype</p>
        <h2 className="mt-2 text-2xl font-bold tracking-tight" style={{ color: "var(--nvx-text)" }}>Navigation — four connected states</h2>
        <p className="mt-2 max-w-2xl text-[14px] leading-relaxed" style={{ color: "var(--nvx-text-2)" }}>
          One navigation architecture across a compact rail, expanded sidebar, contextual secondary nav and collapsed rail, with
          real TSP items. Drive it with the controls, or interact with the nav directly — press ⌘K to search, open Settings for the
          contextual panel, click the workspace or profile. Isolated: nothing here navigates or touches live data.
        </p>
      </div>

      {/* evaluation controls (outside the preview) */}
      <div className="nvx-controls" style={{ marginBottom: 14 }}>
        <div className="nvx-ctl-group" role="tablist" aria-label="Navigation state">
          {MODES.map((m) => (
            <button key={m.id} className="nvx-ctl-seg" data-on={state.mode === m.id} onClick={() => dispatch({ type: "SET_MODE", mode: m.id })}>
              {m.label}
            </button>
          ))}
        </div>
        <div className="nvx-ctl-group" role="group" aria-label="Theme">
          <button className="nvx-ctl-seg" data-on={theme === "light"} onClick={() => setTheme("light")}>Light</button>
          <button className="nvx-ctl-seg" data-on={theme === "dark"} onClick={() => setTheme("dark")}>Dark</button>
        </div>
        <div className="nvx-ctl-group" role="group" aria-label="Material">
          <button className="nvx-ctl-seg" data-on={!plain} onClick={() => setPlain(false)}>Full glass</button>
          <button className="nvx-ctl-seg" data-on={plain} onClick={() => setPlain(true)}>Reduced</button>
        </div>
        <button className="nvx-ctl" onClick={() => setFs(true)}><CornersOut size={14} /> Fullscreen</button>
        <button className="nvx-ctl" onClick={reset}><ArrowCounterClockwise size={14} /> Reset</button>
      </div>

      {/* the app preview */}
      {preview}
    </section>
  );
}
