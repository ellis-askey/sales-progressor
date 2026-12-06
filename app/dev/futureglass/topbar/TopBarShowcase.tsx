"use client";

// TopBarShowcase — the full prototype section at the TOP of /dev/futureglass:
// the contextual top bar attached to a representative app "stage", plus a
// development playground to trigger every scenario and switch page context,
// theme, material and motion. Playground controls are for evaluation only and
// are not part of the proposed production top bar. Everything is simulated.

import { useCallback, useState } from "react";
import { CornersOut, X, ArrowCounterClockwise } from "@phosphor-icons/react";
import { TopBar } from "./TopBar";
import { useTopBar } from "./topbar-state";
import { PAGES, PAGE_ORDER, type PageId } from "./topbar-data";

export function TopBarShowcase() {
  const bar = useTopBar();
  const { triggers } = bar;
  const [page, setPage] = useState<PageId>("hub");
  const [theme, setTheme] = useState<"light" | "dark">("light");
  const [plain, setPlain] = useState(false);
  const [reduced, setReduced] = useState(false);
  const [fs, setFs] = useState(false);

  // Clicking a page's real primary action demonstrates its natural activity.
  const actionTrigger: Record<PageId, () => void> = {
    hub: triggers.save, file: triggers.send, tasks: triggers.save, comms: triggers.send,
    calendar: triggers.save, reports: triggers.background, chains: triggers.chain, settings: triggers.save,
    files: triggers.save, reminders: triggers.save, enquiries: triggers.send, autoemails: triggers.background, newsale: triggers.save,
  };

  const reset = useCallback(() => {
    bar.reset();
    setTheme("light"); setPlain(false); setReduced(false); setFs(false); setPage("hub");
  }, [bar]);

  const SCENARIOS: { label: string; run: () => void }[] = [
    { label: "Save changes", run: triggers.save },
    { label: "Send email", run: triggers.send },
    { label: "Complete milestone", run: triggers.milestone },
    { label: "Connect chain", run: triggers.chain },
    { label: "Receive email", run: triggers.incoming },
    { label: "Background import", run: triggers.background },
    { label: "Select sales", run: () => triggers.selection(3) },
    { label: "Trigger error", run: triggers.error },
    { label: "Action + Undo", run: triggers.milestone },
    { label: "Concurrent", run: triggers.concurrent },
    { label: "Stress test", run: triggers.stress },
  ];

  return (
    <section className="tbx" data-theme={theme} data-plain={plain} style={{ marginBottom: 56 }}>
      <div style={{ marginBottom: 14 }}>
        <p className="text-[13px] font-semibold uppercase tracking-[0.14em]" style={{ color: "var(--fg-accent)" }}>Prototype</p>
        <h2 className="mt-2 text-2xl font-bold tracking-tight" style={{ color: "var(--agent-text-primary)" }}>Contextual top bar</h2>
        <p className="mt-2 max-w-2xl text-[14px] leading-relaxed" style={{ color: "var(--agent-text-secondary)" }}>
          An organic command surface attached to the top of the app. The left shows where you are, the right the primary action
          for the page, and the centre is a Dynamic-Island that stays quiet until something happens. Switch pages and fire the
          scenarios below. Isolated and simulated — no emails sent, no sales touched.
        </p>
      </div>

      {/* the stage with the bar attached */}
      <div className={`tbx-stage${fs ? " tbx-fullscreen" : ""}`}>
        <TopBar page={page} bar={bar} onAction={actionTrigger[page]} reduced={reduced} />
        {/* faint representative app content below the bar for context */}
        <div style={{ padding: "40px clamp(24px,6%,92px) 0", display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(180px,1fr))", gap: 14, opacity: 0.5 }}>
          {[0, 1, 2, 3].map((i) => (
            <div key={i} style={{ height: 96, borderRadius: 16, background: theme === "dark" ? "rgba(255,255,255,0.04)" : "rgba(0,0,0,0.04)", border: `1px solid ${theme === "dark" ? "rgba(255,255,255,0.06)" : "rgba(0,0,0,0.05)"}` }} />
          ))}
        </div>
        {fs && (
          <button className="tbx-ctl" onClick={() => setFs(false)} style={{ position: "absolute", bottom: 20, right: 20, zIndex: 210 }}>
            <X size={14} /> Exit fullscreen
          </button>
        )}
      </div>

      {/* playground */}
      <div className="tbx-play">
        {/* page context switcher */}
        <div className="tbx-ctl-row">
          <span className="tbx-play-label">Page</span>
          <div className="tbx-ctl-group" role="tablist" aria-label="Page context">
            {PAGE_ORDER.map((p) => (
              <button key={p} className="tbx-seg" data-on={page === p} onClick={() => setPage(p)}>{PAGES[p].short}</button>
            ))}
          </div>
        </div>

        {/* scenario triggers */}
        <div className="tbx-ctl-row">
          <span className="tbx-play-label">Scenarios</span>
          {SCENARIOS.map((s) => (
            <button key={s.label} className="tbx-ctl" onClick={s.run}>{s.label}</button>
          ))}
        </div>

        {/* environment + reset */}
        <div className="tbx-ctl-row">
          <span className="tbx-play-label">View</span>
          <div className="tbx-ctl-group" role="group" aria-label="Theme">
            <button className="tbx-seg" data-on={theme === "light"} onClick={() => setTheme("light")}>Light</button>
            <button className="tbx-seg" data-on={theme === "dark"} onClick={() => setTheme("dark")}>Dark</button>
          </div>
          <div className="tbx-ctl-group" role="group" aria-label="Material">
            <button className="tbx-seg" data-on={!plain} onClick={() => setPlain(false)}>Full glass</button>
            <button className="tbx-seg" data-on={plain} onClick={() => setPlain(true)}>Reduced</button>
          </div>
          <div className="tbx-ctl-group" role="group" aria-label="Motion">
            <button className="tbx-seg" data-on={!reduced} onClick={() => setReduced(false)}>Motion</button>
            <button className="tbx-seg" data-on={reduced} onClick={() => setReduced(true)}>Reduced</button>
          </div>
          <button className="tbx-ctl" onClick={() => setFs(true)}><CornersOut size={14} /> Fullscreen</button>
          <button className="tbx-ctl accent" onClick={reset}><ArrowCounterClockwise size={14} /> Reset</button>
        </div>
      </div>
    </section>
  );
}
