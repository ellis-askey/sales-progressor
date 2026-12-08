"use client";

// /dev/components/align/shell/live — full-viewport responsive harness for the
// Future Glass shell. Throwaway /dev prototype (Law 22): mounts the EXACT
// FutureGlassTopBar + FutureGlassRail with the REAL fixed-position wrapper classes
// (.fgsh-topbar-wrap / .fgsh-rail / .fgsh-main) so the responsive media queries,
// drawer + hamburger, and content boundaries can be verified at desktop/tablet/
// mobile widths. Mock data; same components as the live shell (§14).

import { useEffect, useState } from "react";
import { ArrowsClockwise, BellSimple, Plus, House, ListChecks, LinkSimple, Bell, PaperPlaneTilt, FileText, DeviceMobile, GearSix, type Icon } from "@phosphor-icons/react";
import { ThemeSwitch } from "@/components/ui/ThemeSwitch";
import { ShellGlassProvider } from "@/lib/agent/shell-glass";
import { buildNavGroups, type AgentShellProps } from "@/components/layout/AgentShell";
import { FutureGlassRail } from "@/components/layout/futureglass/FutureGlassRail";
import { FutureGlassTopBar } from "@/components/layout/futureglass/FutureGlassTopBar";
import type { NavContext } from "@/lib/agent/nav-sections";
import type { Crumb } from "@/lib/agent/nav-model.client";
import "@/app/agent/styles/shell-experimental.css";
import "@/app/agent/styles/shell-futureglass.css";

const ROLE = "director" as AgentShellProps["session"]["user"]["role"];
const FILE_CTX: NavContext = {
  key: "file", title: "6 Broker Way", titleHref: "#",
  groups: [{ items: [
    { id: "overview", label: "Overview", href: "#ov", Icon: House as Icon },
    { id: "activity", label: "Activity", href: "#ac", Icon: ListChecks as Icon, active: true },
    { id: "chain", label: "Chain", href: "#ch", Icon: LinkSimple as Icon },
    { id: "reminders", label: "Reminders", href: "#re", Icon: Bell as Icon, badge: 2 },
    { id: "chase", label: "Chase timeline", href: "#cs", Icon: PaperPlaneTilt as Icon },
    { id: "documents", label: "Documents", href: "#dc", Icon: FileText as Icon },
    { id: "portal", label: "Client portal", href: "#cp", Icon: DeviceMobile as Icon },
  ] }],
};

export default function FgShellLive() {
  const [expanded, setExpanded] = useState(true);
  const [isMobile, setIsMobile] = useState(false);
  const [navOpen, setNavOpen] = useState(false);
  const [dark, setDark] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia("(max-width: 1023px)");
    const sync = () => setIsMobile(mq.matches);
    sync(); mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, []);
  const labelled = expanded || isMobile;

  const groups = buildNavGroups(ROLE, "director@example.co.uk", true, 3, 2, 5, 1, 0, false);
  const secondary = [...groups.secondary, { href: "/agent/account", label: "Settings", Icon: GearSix as Icon }];
  const resolveContext = (href: string): NavContext | null => (href === "/agent/transactions" ? FILE_CTX : null);
  const pathname = "/agent/transactions/sample/milestones";
  const crumbs: Crumb[] = [{ label: "Files", href: "#" }, { label: "6 Broker Way", href: "#" }, { label: "Activity" }];

  const rightControls = (
    <>
      <button type="button" className="agent-icon-btn agent-icon-btn-md fgsh-tbx-refresh" aria-label="Refresh"><ArrowsClockwise size={16} /></button>
      <button type="button" className="agent-icon-btn agent-icon-btn-md fgsh-tbx-refresh" aria-label="Updates"><BellSimple size={16} /></button>
      <a className="agent-btn agent-btn-primary agent-btn-sm fgsh-tbx-action" href="#"><PaperPlaneTilt size={15} weight="bold" /> <span className="fgsh-tbx-action-label">Send update</span></a>
    </>
  );
  const themeSlot = (
    <ThemeSwitch theme={dark ? "dark" : "light"} iconOnly={!labelled} bare className={labelled ? "fgsh-theme-row" : "agent-icon-btn agent-icon-btn-md fgsh-theme-icon"} onThemeChange={(n) => setDark(n === "dark")} />
  );
  const accountSlot = (
    <button type="button" className={`fgsh-account${labelled ? "" : " fgsh-account-collapsed"}`} aria-label="Account">
      <span className="fgsh-account-avatar fgsh-spec-avatar">DA</span>
      {labelled && <span className="fgsh-account-text"><span className="fgsh-account-name">Dana Ashford</span><span className="fgsh-account-sub">Dale &amp; Co</span></span>}
      {labelled && <span className="fgsh-account-caret"><GearSix size={15} /></span>}
    </button>
  );

  return (
    <ShellGlassProvider>
      <div className="agent-shell-root agx-root fgsh-root" data-theme="custom" data-appearance="futureglass" data-fg-rail={expanded ? "expanded" : "collapsed"} style={{ background: dark ? "#111113" : "#eef0f3" }}>
        <div className="fgsh-topbar-wrap">
          <FutureGlassTopBar crumbs={crumbs} rightControls={rightControls} onOpenNav={() => setNavOpen(true)} navOpen={navOpen} hasPendingWork logoHref="#" />
        </div>
        <aside className="fgsh-rail" data-open={navOpen}>
          <FutureGlassRail
            main={groups.main} secondary={secondary} pathname={pathname} search=""
            expanded={expanded} onToggleExpanded={() => setExpanded((e) => !e)}
            ctas={[{ href: "/agent/transactions/new", label: "New sale", Icon: Plus as Icon, active: false }]}
            recents={[{ id: "a", address: "14 Rosemary Gardens, Harrogate" }]}
            resolveContext={resolveContext}
            searchSlot={<div className="fgsh-spec-search">Search files, clients, solicitors…</div>}
            accountSlot={accountSlot} themeSlot={themeSlot}
            workspaceSlot={<div className="fgsh-ws fgsh-ws-static"><span className="fgsh-ws-text"><span className="fgsh-ws-name">Sales Progressor</span><span className="fgsh-ws-firm">Dale &amp; Co</span></span></div>}
            onNavigate={() => setNavOpen(false)}
          />
        </aside>
        {navOpen && <div className="fgsh-scrim" aria-hidden onClick={() => setNavOpen(false)} />}
        <main className="agent-main-content fgsh-main">
          <div style={{ padding: 24 }}>
            <h2 style={{ fontSize: 20, fontWeight: 600, margin: 0, color: "var(--fgsh-text)" }}>Property file</h2>
            <p style={{ fontSize: 13, color: "var(--fgsh-text-3)", marginTop: 8 }}>Full-viewport responsive harness — resize / set viewport to tablet or mobile widths. Content begins below the bar, offset by the canonical shell tokens.</p>
          </div>
        </main>
      </div>
      <style>{`
        .fgsh-spec-search { display: flex; align-items: center; height: 34px; padding: 0 12px; border-radius: 10px; background: var(--fgsh-active-bg); color: var(--fgsh-text-3); font-size: 12.5px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
        .fgsh-rail-search[data-collapsed="true"] .fgsh-spec-search { display: none; }
        .fgsh-spec-avatar { display: grid; place-items: center; width: 30px; height: 30px; border-radius: 999px; background: var(--fgsh-active-bg); color: var(--fgsh-text-2); font-size: 11px; font-weight: 700; flex: none; }
      `}</style>
    </ShellGlassProvider>
  );
}
