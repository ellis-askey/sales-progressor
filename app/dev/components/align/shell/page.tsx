"use client";

// /dev/components/align/shell — Future Glass application-shell specimen.
//
// Throwaway /dev prototype (Law 22): logged for deletion once signed off. Dev↔app
// parity (§14): renders the EXACT SAME FutureGlassTopBar + FutureGlassRail the
// live shell uses. Shows: compact curved top bar with logo + clickable breadcrumb
// + canonical circular controls; the rail with an always-visible collapse control,
// INLINE contextual disclosure (expanded) / compact flyout (collapsed), and a
// bespoke account card + theme control at the foot.

import { useEffect, useState } from "react";
import { ArrowsClockwise, BellSimple, Plus, House, ListChecks, LinkSimple, Bell, PaperPlaneTilt, FileText, DeviceMobile, CreditCard, User, UsersThree, Gauge, GearSix, type Icon } from "@phosphor-icons/react";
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
const SETTINGS_CTX: NavContext = {
  key: "settings", title: "Settings", titleHref: "#",
  groups: [{ items: [
    { id: "billing", label: "Billing", href: "#bi", Icon: CreditCard as Icon },
    { id: "profile", label: "Profile", href: "#pr", Icon: User as Icon },
    { id: "team", label: "Team", href: "#te", Icon: UsersThree as Icon },
    { id: "chasing", label: "Automated chasing", href: "#ch2", Icon: Gauge as Icon },
  ] }],
};

export default function FgShellSpecimen() {
  const [expanded, setExpanded] = useState(true);
  const [dark, setDark] = useState(false);
  useEffect(() => {
    const prev = document.documentElement.getAttribute("data-theme");
    document.documentElement.setAttribute("data-theme", dark ? "dark" : "light");
    return () => { if (prev) document.documentElement.setAttribute("data-theme", prev); };
  }, [dark]);

  const groups = buildNavGroups(ROLE, "director@example.co.uk", true, 3, 2, 5, 1, 0, false);
  const secondary = [...groups.secondary, { href: "/agent/account", label: "Settings", Icon: GearSix as Icon }];
  // Resolve sample contexts so Files discloses its tabs; Settings its tabs.
  const resolveContext = (href: string): NavContext | null =>
    href === "/agent/transactions" ? FILE_CTX : href === "/agent/account" ? SETTINGS_CTX : null;
  // Pretend we're inside a file so the Files disclosure is open by default (expanded).
  const pathname = "/agent/transactions/sample/milestones";
  const railW = expanded ? 272 : 72;

  const crumbs: Crumb[] = [{ label: "Files", href: "#" }, { label: "6 Broker Way", href: "#" }, { label: "Activity" }];
  const rightControls = (
    <>
      <button type="button" className="agent-icon-btn agent-icon-btn-md fgsh-tbx-refresh" aria-label="Refresh"><ArrowsClockwise size={16} /></button>
      <button type="button" className="agent-icon-btn agent-icon-btn-md fgsh-tbx-refresh" aria-label="Updates"><BellSimple size={16} /></button>
      <a className="agent-btn agent-btn-primary agent-btn-sm fgsh-tbx-action" href="#"><PaperPlaneTilt size={15} weight="bold" /> <span className="fgsh-tbx-action-label">Send update</span></a>
    </>
  );
  const themeSlot = (
    <ThemeSwitch theme={dark ? "dark" : "light"} iconOnly={!expanded} bare className={expanded ? "fgsh-theme-row" : "agent-icon-btn agent-icon-btn-md fgsh-theme-icon"} onThemeChange={(n) => setDark(n === "dark")} />
  );
  const accountSlot = (
    <button type="button" className={`fgsh-account${expanded ? "" : " fgsh-account-collapsed"}`} aria-label="Account">
      <span className="fgsh-account-avatar fgsh-spec-avatar">DA</span>
      {expanded && <span className="fgsh-account-text"><span className="fgsh-account-name">Dana Ashford</span><span className="fgsh-account-sub">Dale &amp; Co</span></span>}
      {expanded && <span className="fgsh-account-caret"><GearSix size={15} /></span>}
    </button>
  );

  return (
    <ShellGlassProvider>
      <div style={{ padding: 20 }}>
        <header style={{ marginBottom: 14 }}>
          <h1 style={{ fontSize: 18, fontWeight: 650, margin: 0, color: "var(--agent-text-primary, #111)" }}>Future Glass — application shell</h1>
          <a className="hw-quiet" href="/dev/reminders-fg">Review Reminders feedback states</a>
          <a className="hw-quiet" href="/dev/enquiries-fg">Review Enquiries workspace</a>
          <p style={{ fontSize: 13, color: "var(--agent-text-secondary, #666)", margin: "4px 0 0", maxWidth: 700 }}>
            Logo + clickable breadcrumb + canonical circular controls in the compact bar. Rail: collapse control (always visible), inline contextual disclosure under <b>Files</b>/<b>Settings</b> when expanded (compact flyout when collapsed), bespoke account card + theme at the foot.
          </p>
          <div style={{ display: "flex", gap: 8, marginTop: 12, flexWrap: "wrap" }}>
            <button type="button" className="fgsh-spec-btn" onClick={() => setExpanded((e) => !e)}>{expanded ? "Collapse rail" : "Expand rail"}</button>
            <button type="button" className="fgsh-spec-btn" onClick={() => setDark((d) => !d)}>{dark ? "Light theme" : "Dark theme"}</button>
          </div>
        </header>

        <div className="agent-shell-root agx-root fgsh-root" data-theme="custom" data-appearance="futureglass" data-fg-rail={expanded ? "expanded" : "collapsed"}
          style={{ position: "relative", height: 560, minHeight: 560, maxHeight: 560, borderRadius: 24, overflow: "hidden", border: "1px solid var(--agent-border-subtle, rgba(0,0,0,0.08))", background: dark ? "#111113" : "#eef0f3" }}>
          <div style={{ position: "absolute", top: 0, right: 10, left: railW + 20, height: 48, zIndex: 101, pointerEvents: "none" }}>
            <FutureGlassTopBar crumbs={crumbs} rightControls={rightControls} logoHref="#" />
          </div>
          <div style={{ position: "absolute", top: 10, left: 10, bottom: 10, width: railW, zIndex: 100 }}>
            <FutureGlassRail
              main={groups.main} secondary={secondary} pathname={pathname} search=""
              expanded={expanded} onToggleExpanded={() => setExpanded((e) => !e)}
              ctas={[{ href: "/agent/transactions/new", label: "New sale", Icon: Plus as Icon, active: false }]}
              recents={[{ id: "a", address: "14 Rosemary Gardens, Harrogate" }]}
              resolveContext={resolveContext}
              searchSlot={<div className="fgsh-spec-search">Search files, clients, solicitors…</div>}
              accountSlot={accountSlot} themeSlot={themeSlot}
              workspaceSlot={<div className="fgsh-ws fgsh-ws-static"><span className="fgsh-ws-text"><span className="fgsh-ws-name">Sales Progressor</span><span className="fgsh-ws-firm">Dale &amp; Co</span></span></div>}
            />
          </div>
          <div style={{ position: "absolute", top: 62, left: railW + 20, right: 16, bottom: 16, display: "grid", placeItems: "center", color: "var(--fgsh-text-3)", fontSize: 13 }}>
            Page content begins here — offset by the canonical shell tokens (no per-page padding).
          </div>
        </div>
      </div>

      <style>{`
        .fgsh-spec-btn { height: 32px; padding: 0 14px; border-radius: 999px; border: 1px solid var(--agent-border-default, rgba(0,0,0,0.12)); background: var(--agent-surface-elevated, #fff); color: var(--agent-text-secondary, #555); font-size: 12.5px; font-weight: 600; cursor: pointer; }
        .fgsh-spec-btn:hover { color: var(--agent-text-primary, #111); }
        .fgsh-spec-search { display: flex; align-items: center; height: 34px; padding: 0 12px; border-radius: 10px; background: var(--fgsh-active-bg); color: var(--fgsh-text-3); font-size: 12.5px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
        .fgsh-rail-search[data-collapsed="true"] .fgsh-spec-search { display: none; }
        .fgsh-spec-avatar { display: grid; place-items: center; width: 30px; height: 30px; border-radius: 999px; background: var(--fgsh-active-bg); color: var(--fgsh-text-2); font-size: 11px; font-weight: 700; flex: none; }
      `}</style>
    </ShellGlassProvider>
  );
}
