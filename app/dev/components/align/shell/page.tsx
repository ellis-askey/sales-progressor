"use client";

// /dev/components/align/shell — Future Glass application-shell specimen.
//
// Throwaway /dev prototype (Law 22): logged for deletion once the Future Glass
// shell is signed off + documented. Dev↔app parity (§14): it renders the EXACT
// SAME reusable components the live shell uses — FutureGlassTopBar (compact
// curved geometry), FutureGlassRail (+ hover-reveal contextual flyout) — so they
// can't drift. Only injected data/controls differ (mock search/account here).
//
// Hover a destination marked with a caret (Files / Settings) to reveal its
// contextual flyout; move into it and pick a section. Toggle rail state + theme.

import { useEffect, useState } from "react";
import { ArrowsClockwise, BellSimple, Plus, House, ListChecks, LinkSimple, Bell, PaperPlaneTilt, FileText, DeviceMobile, CreditCard, User, UsersThree, Gauge, type Icon } from "@phosphor-icons/react";
import { ShellGlassProvider } from "@/lib/agent/shell-glass";
import { buildNavGroups, type AgentShellProps } from "@/components/layout/AgentShell";
import { FutureGlassRail } from "@/components/layout/futureglass/FutureGlassRail";
import { FutureGlassTopBar } from "@/components/layout/futureglass/FutureGlassTopBar";
import { detectGlassFallback } from "@/components/layout/futureglass/FgGlass";
import type { NavContext } from "@/lib/agent/nav-sections";
import "@/app/agent/styles/shell-experimental.css";
import "@/app/agent/styles/shell-futureglass.css";

const ROLE = "director" as AgentShellProps["session"]["user"]["role"];

const FILE_CTX: NavContext = {
  key: "file", title: "Property file", titleHref: "#",
  groups: [{ items: [
    { id: "overview", label: "Overview", href: "#ov", Icon: House as Icon, active: true },
    { id: "activity", label: "Activity", href: "#ac", Icon: ListChecks as Icon },
    { id: "chain", label: "Chain", href: "#ch", Icon: LinkSimple as Icon },
    { id: "reminders", label: "Reminders", href: "#re", Icon: Bell as Icon, badge: 2 },
    { id: "chase", label: "Chase timeline", href: "#cs", Icon: PaperPlaneTilt as Icon },
    { id: "documents", label: "Documents", href: "#dc", Icon: FileText as Icon },
    { id: "portal", label: "Client portal", href: "#cp", Icon: DeviceMobile as Icon },
  ] }],
};
const SETTINGS_CTX: NavContext = {
  key: "settings", title: "Settings", titleHref: "#",
  groups: [{ items: [
    { id: "billing", label: "Billing", href: "#bi", Icon: CreditCard as Icon, active: true },
    { id: "profile", label: "Profile", href: "#pr", Icon: User as Icon },
    { id: "team", label: "Team", href: "#te", Icon: UsersThree as Icon },
    { id: "chasing", label: "Automated chasing", href: "#ch2", Icon: Gauge as Icon },
  ] }],
};

export default function FgShellSpecimen() {
  const [expanded, setExpanded] = useState(true);
  const [dark, setDark] = useState(false);
  const [flyout, setFlyout] = useState(false);
  const [fallback, setFallback] = useState(false);
  useEffect(() => { setFallback(detectGlassFallback()); }, []);
  useEffect(() => {
    const prev = document.documentElement.getAttribute("data-theme");
    document.documentElement.setAttribute("data-theme", dark ? "dark" : "light");
    return () => { if (prev) document.documentElement.setAttribute("data-theme", prev); };
  }, [dark]);

  const groups = buildNavGroups(ROLE, "director@example.co.uk", true, 3, 2, 5, 1, 0, false);
  const secondary = [...groups.secondary, { href: "/agent/account", label: "Settings", Icon: Gauge as Icon }];
  const resolveContext = (href: string): NavContext | null =>
    href === "/agent/transactions" ? FILE_CTX : href === "/agent/account" ? SETTINGS_CTX : null;

  const railW = expanded ? 258 : 68;

  const rightControls = (
    <>
      <button type="button" className="relative w-8 h-8 flex items-center justify-center rounded-lg border border-transparent agent-chip-hover" aria-label="Refresh"><ArrowsClockwise className="w-4 h-4" /></button>
      <button type="button" className="relative w-8 h-8 flex items-center justify-center rounded-lg border border-transparent agent-chip-hover" aria-label="Updates"><BellSimple className="w-4 h-4" /></button>
      <a className="agent-btn agent-btn-primary agent-btn-sm fgsh-tbx-action" href="#"><Plus size={15} weight="bold" /> <span className="fgsh-tbx-action-label">New sale</span></a>
    </>
  );

  return (
    <ShellGlassProvider>
      <div style={{ padding: 20 }}>
        <header style={{ marginBottom: 14 }}>
          <h1 style={{ fontSize: 18, fontWeight: 650, margin: 0, color: "var(--agent-text-primary, #111)" }}>Future Glass — application shell</h1>
          <p style={{ fontSize: 13, color: "var(--agent-text-secondary, #666)", margin: "4px 0 0", maxWidth: 680 }}>
            Compact curved top bar (edge-attached); search at the top of the rail, account at the foot. Hover <b>Files</b> or <b>Settings</b> (caret ›) to reveal its contextual sections, then pick one. Same components the live shell renders (§14 parity).
          </p>
          <div style={{ display: "flex", gap: 8, marginTop: 12, flexWrap: "wrap" }}>
            <button type="button" className="fgsh-spec-btn" onClick={() => setExpanded((e) => !e)}>{expanded ? "Collapse rail" : "Expand rail"}</button>
            <button type="button" className="fgsh-spec-btn" onClick={() => setFlyout((f) => !f)}>{flyout ? "Hide flyout" : "Preview Files flyout"}</button>
            <button type="button" className="fgsh-spec-btn" onClick={() => setDark((d) => !d)}>{dark ? "Light theme" : "Dark theme"}</button>
          </div>
        </header>

        <div
          className="agent-shell-root agx-root fgsh-root"
          data-theme="custom" data-appearance="futureglass" data-fg-rail={expanded ? "expanded" : "collapsed"}
          style={{ position: "relative", height: 640, borderRadius: 24, overflow: "hidden", border: "1px solid var(--agent-border-subtle, rgba(0,0,0,0.08))", background: dark ? "#111113" : "#eef0f3" }}
        >
          <div style={{ position: "absolute", top: 0, right: 10, left: railW + 20, height: 48, zIndex: 101, pointerEvents: "none" }}>
            <FutureGlassTopBar crumbs={["Hub"]} rightControls={rightControls} />
          </div>
          <div style={{ position: "absolute", top: 10, left: 10, bottom: 10, width: railW, zIndex: 100 }}>
            <FutureGlassRail
              key={flyout ? "fly" : "nofly"}
              defaultFlyoutKey={flyout ? "/agent/transactions" : null}
              main={groups.main}
              secondary={secondary}
              pathname="/agent/hub"
              search=""
              expanded={expanded}
              onToggleExpanded={() => setExpanded((e) => !e)}
              ctas={[{ href: "/agent/transactions/new", label: "New sale", Icon: Plus as Icon, active: false }]}
              recents={[{ id: "a", address: "14 Rosemary Gardens, Harrogate" }]}
              resolveContext={resolveContext}
              fallback={fallback}
              isDark={dark}
              firmName="Dale & Co"
              searchSlot={<div className="fgsh-spec-search">Search files, clients, solicitors…</div>}
              accountSlot={<div className="fgsh-spec-account"><span className="fgsh-spec-avatar">DA</span>{expanded && <span className="fgsh-spec-account-name">Dana Ashford</span>}</div>}
              footUtils={<div className="fgsh-rail-foot-icons"><span style={{ fontSize: 11, color: "var(--fgsh-text-3)" }}>Appearance</span></div>}
            />
          </div>
          <div style={{ position: "absolute", top: 60, left: railW + 20, right: 16, bottom: 16, display: "grid", placeItems: "center", color: "var(--fgsh-text-3)", fontSize: 13 }}>
            Page content renders here, offset by the canonical shell tokens.
          </div>
        </div>
      </div>

      <style>{`
        .fgsh-spec-btn { height: 32px; padding: 0 14px; border-radius: 999px; border: 1px solid var(--agent-border-default, rgba(0,0,0,0.12)); background: var(--agent-surface-elevated, #fff); color: var(--agent-text-secondary, #555); font-size: 12.5px; font-weight: 600; cursor: pointer; }
        .fgsh-spec-btn:hover { color: var(--agent-text-primary, #111); }
        .fgsh-spec-search { display: flex; align-items: center; height: 34px; padding: 0 12px; border-radius: 10px; background: var(--fgsh-active-bg); color: var(--fgsh-text-3); font-size: 12.5px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
        .fgsh-rail-search[data-collapsed="true"] .fgsh-spec-search { display: none; }
        .fgsh-spec-account { display: flex; align-items: center; gap: 9px; padding: 6px 4px; }
        .fgsh-spec-avatar { display: grid; place-items: center; width: 28px; height: 28px; border-radius: 999px; background: var(--fgsh-active-bg); color: var(--fgsh-text-2); font-size: 11px; font-weight: 700; flex: none; }
        .fgsh-spec-account-name { font-size: 13px; font-weight: 600; color: var(--fgsh-text); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
      `}</style>
    </ShellGlassProvider>
  );
}
