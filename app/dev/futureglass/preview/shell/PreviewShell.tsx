"use client";

// PreviewShell — the complete application shell: the real nav prototype
// (SidebarNav), the real curved contextual top bar (TopBar), and the app's own
// AppBackground, composed into ONE coherent frame under a single theme. It wires
// the nav state machine to the preview router and the top bar to the page
// context + the shared activity engine. The nav, top bar and workspace are
// spatially continuous as you move between pages; chrome stays stable.

import { useEffect, useReducer, useRef } from "react";
import { Plus } from "@phosphor-icons/react";
import { AppBackground } from "@/components/decor/AppBackground";
import { SidebarNav } from "../../nav/SidebarNav";
import { navReducer, makeInitialState } from "../../nav/nav-state";
import { TopBar } from "../../topbar/TopBar";
import type { PageId as TopbarPageId } from "../../topbar/topbar-data";
import { usePreview, type PagePreviewId } from "../state/preview-context";
import { PREVIEW_USER } from "../data/fixtures";
import { ReviewPanel } from "./ReviewPanel";
import { ComparePanel } from "./ComparePanel";
import { PreviewRouter } from "./PreviewRouter";

// nav section id → preview page
const SECTION_TO_PAGE: Record<string, PagePreviewId> = {
  hub: "hub", reminders: "reminders", enquiries: "enquiries", completions: "completions",
  todo: "todo", updates: "comms", autoemails: "autoemails", files: "files", chains: "chains",
  analytics: "analytics", settings: "settings", whatsnew: "whatsnew", partners: "partners",
};
// preview page → nav section (for highlighting when navigation is programmatic)
const PAGE_TO_SECTION: Partial<Record<PagePreviewId, string>> = {
  hub: "hub", reminders: "reminders", enquiries: "enquiries", completions: "completions",
  todo: "todo", comms: "updates", autoemails: "autoemails", files: "files", file: "files",
  chains: "chains", analytics: "analytics", settings: "settings", newsale: "files",
  whatsnew: "whatsnew", partners: "partners",
};
// preview page → top-bar page context
const PAGE_TO_TOPBAR: Record<PagePreviewId, TopbarPageId> = {
  hub: "hub", files: "files", file: "file", reminders: "reminders", enquiries: "enquiries",
  completions: "calendar", todo: "tasks", comms: "comms", autoemails: "autoemails",
  chains: "chains", analytics: "reports", settings: "settings", newsale: "newsale",
  whatsnew: "hub", partners: "hub",
};

export function PreviewShell() {
  const p = usePreview();
  const [navState, navDispatch] = useReducer(navReducer, undefined, () => makeInitialState("expanded"));
  const lastSection = useRef(navState.section);
  const lastRoutePage = useRef<PagePreviewId>(p.route.page);

  // theme → <html> (unlocks --agent-* dark tokens + AppBackground), restored on exit
  useEffect(() => {
    const el = document.documentElement;
    const prevTheme = el.getAttribute("data-theme");
    const prevNight = el.getAttribute("data-night");
    el.setAttribute("data-theme", p.theme);
    if (p.theme === "dark") el.setAttribute("data-night", "true"); else el.removeAttribute("data-night");
    return () => {
      if (prevTheme) el.setAttribute("data-theme", prevTheme); else el.removeAttribute("data-theme");
      if (prevNight) el.setAttribute("data-night", prevNight); else el.removeAttribute("data-night");
    };
  }, [p.theme]);

  // ⌘K / Ctrl-K toggles nav search; Esc closes overlays
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        navDispatch({ type: navState.overlay === "search" ? "CLOSE_SEARCH" : "OPEN_SEARCH" });
      } else if (e.key === "Escape") {
        if (navState.overlay === "search") navDispatch({ type: "CLOSE_SEARCH" });
        else if (navState.overlay) navDispatch({ type: "CLOSE_MENU" });
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [navState.overlay]);

  // nav section click → navigate (only when the user actually changed section)
  useEffect(() => {
    if (navState.section === lastSection.current) return;
    lastSection.current = navState.section;
    const page = SECTION_TO_PAGE[navState.section];
    if (page) p.navigate(page);
  }, [navState.section, p]);

  // recent-file click in the nav → open that property file
  useEffect(() => {
    if (!navState.item) return;
    const recentMap: Record<string, number> = { r1: 0, r2: 1, r3: 2 };
    if (navState.item in recentMap) {
      const f = p.files[recentMap[navState.item]];
      if (f) p.navigate("file", f.id);
    }
  }, [navState.item]); // eslint-disable-line react-hooks/exhaustive-deps

  // programmatic navigation → keep the rail highlight in step
  useEffect(() => {
    if (p.route.page === lastRoutePage.current) return;
    lastRoutePage.current = p.route.page;
    const section = PAGE_TO_SECTION[p.route.page];
    if (section && section !== navState.section) {
      lastSection.current = section; // prevent the section effect from re-navigating
      navDispatch({ type: "SELECT_SECTION", section });
    }
  }, [p.route.page]); // eslint-disable-line react-hooks/exhaustive-deps

  // mobile collapses the nav to the compact rail (the prototype is width-spring,
  // not breakpoint-aware) so it doesn't overlay the workspace; desktop restores.
  useEffect(() => {
    navDispatch({ type: "SET_MODE", mode: p.viewport === "mobile" ? "compact" : "expanded" });
  }, [p.viewport]);

  // All-Files selection → the top bar's bulk toolbar, and back
  useEffect(() => {
    if (p.selected.length > 0) p.bar.triggers.selection(p.selected.length);
    else p.bar.exitSelection();
  }, [p.selected.length]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (p.bar.state.selection === 0 && p.selected.length > 0) p.clearSelect();
  }, [p.bar.state.selection]); // eslint-disable-line react-hooks/exhaustive-deps

  const plain = p.glass === "reduced";
  const accentAttr = p.accent === "ink" ? "neutral" : p.accent;

  const onPrimary = () => {
    switch (p.route.page) {
      case "file":
        if (p.route.fileId) void p.sendUpdate(p.route.fileId, "Quick update from the top bar.");
        break;
      case "chains": p.bar.triggers.chain(); break;
      case "analytics": p.bar.triggers.background(); break;
      case "hub":
      case "files": p.navigate("newsale"); break;
      default: p.bar.triggers.save();
    }
  };

  return (
    <div className="px-app" data-theme={p.theme} data-motion={p.motionLevel} data-viewport={p.viewport}>
      <div className="px-bg"><AppBackground /></div>

      <div className="px-nav">
        <div className="nvx" data-theme={p.theme} data-plain={plain}>
          <SidebarNav state={navState} dispatch={navDispatch} profile={PREVIEW_USER} />
        </div>
      </div>

      <div className="px-main">
        <div className="px-topbar">
          <div className="tbx" data-theme={p.theme} data-plain={plain}>
            <TopBar page={PAGE_TO_TOPBAR[p.route.page]} bar={p.bar} onAction={onPrimary} reduced={p.motionLevel === "reduced"} />
          </div>
        </div>

        <div className="px-scroll">
          <div
            className="px-content sx"
            data-theme={p.theme}
            data-density={p.density}
            data-accent={accentAttr}
            data-glass={p.glass}
            data-motion={p.motionLevel}
            data-view={p.viewport === "mobile" ? "mobile" : "desktop"}
          >
            <div className="px-canvas">
              <PreviewRouter />
            </div>
            {p.viewport === "mobile" && p.route.page !== "newsale" && (
              <button className="pk-fab" onClick={() => p.navigate("newsale")} aria-label="Add a sale"><Plus size={18} weight="bold" /> Add sale</button>
            )}
          </div>
        </div>
      </div>

      <ReviewPanel />
      <ComparePanel />
    </div>
  );
}
