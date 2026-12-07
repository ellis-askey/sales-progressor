"use client";

// FutureGlassShell — the Future Glass application shell. Rendered app-wide for the
// authorised account ONLY when Future Glass appearance is enabled (gated in
// app/agent/layout.tsx via getExperimentalAppearanceState — the same RAW-identity,
// default-deny, impersonation-safe gate the Hub + /agent/comms use). Everyone
// else, and the authorised account with Future Glass off, keeps
// AgentShellExperimental unchanged.
//
// CHROME only. Every functional part is the real production piece — buildNavGroups,
// AgentGlobalSearch, ViewModeToggle, the refresh control, ThemeModeToggle,
// DesignLabToggle, AgentBell, UserDropdown, QuickActionDock, AppPathRecorder,
// PullToRefresh and the welcome/onboarding modals — identical destinations,
// permissions, badges and toggles.
//
// Layout follows the selected reference: SEARCH + ACCOUNT live in the LEFT rail
// (search at the top, account at the foot); the compact curved top bar carries only
// the breadcrumb + the canonical refresh/updates icon controls + the contextual
// primary action. Contextual secondary navigation is a HOVER-REVEAL flyout beside
// the rail (FutureGlassRail), fed by the authoritative nav model + pages that
// publish their real sections.

import { Suspense, useState, useEffect, useRef, useCallback } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import type { UserRole } from "@prisma/client";
import { ArrowsClockwise, Moon, GearSix, Plus } from "@phosphor-icons/react";
import { ThemeModeToggle } from "@/components/theme/ThemeModeToggle";
import { DesignLabToggle } from "@/components/glass/DesignLabToggle";
import { AgentBell } from "@/components/layout/AgentBell";
import { AgentGlobalSearch } from "@/components/layout/AgentGlobalSearch";
import { ViewModeToggle } from "@/components/layout/ViewModeToggle";
import { WelcomeModal } from "@/components/agent/WelcomeModal";
import { OnboardingChecklist } from "@/components/agent/OnboardingChecklist";
import { AppPathRecorder } from "@/components/agent/AppPathRecorder";
import { PullToRefresh } from "@/components/agent/PullToRefresh";
import { FounderProvider } from "@/components/layout/FounderGate";
import { QuickActionDock } from "@/components/quick-dock/QuickActionDock";
import { ShellGlassProvider } from "@/lib/agent/shell-glass";
import { useRecentlyViewed } from "@/lib/agent/use-recently-viewed";
import { useDarkMode } from "@/lib/agent/use-theme";
import { getNavBadgeCountsAction } from "@/app/actions/nav-badges";
import { NAV_BADGES_REFRESH_EVENT } from "@/lib/agent/nav-badges-client";
import { buildNavGroups, UserDropdown, DESIGN_LAB_EMAILS, type AgentShellProps } from "@/components/layout/AgentShell";
import { FutureGlassRail, type FgRailCta } from "@/components/layout/futureglass/FutureGlassRail";
import { FutureGlassTopBar } from "@/components/layout/futureglass/FutureGlassTopBar";
import { detectGlassFallback } from "@/components/layout/futureglass/FgGlass";
import { PageSectionsProvider, usePublishedContexts, type NavContext } from "@/lib/agent/nav-sections";
import { contextForDestination, fgPageContext } from "@/lib/agent/nav-model.client";
import "@/app/agent/styles/shell-experimental.css";
import "@/app/agent/styles/shell-futureglass.css";

const RAIL_PREF_KEY = "fgsh.rail.expanded.v1";

function formatAgentTime(d: Date): string {
  try { return d.toLocaleTimeString("en-GB", { timeZone: "Europe/London", hour: "2-digit", minute: "2-digit", hour12: false }); }
  catch { return "--:--"; }
}

export function FutureGlassShell(props: AgentShellProps) {
  return (
    <ShellGlassProvider>
      <PageSectionsProvider>
        <Suspense fallback={null}>
          <FutureGlassShellInner {...props} />
        </Suspense>
      </PageSectionsProvider>
    </ShellGlassProvider>
  );
}

function FutureGlassShellInner(props: AgentShellProps) {
  const {
    children, session, showWelcome, suppressSimpleWelcome = false, userName, userImage,
    themeMode, agencyModeProfile, progressorName = null,
    hasSelfManagedFiles = true, todoDueCount = 0, enquiriesOpenCount = 0, remindersCount = 0,
    chainsCount = 0, completionsCount = 0, agentBellClearedAt = null, showClientsNav = false,
    isBusinessMember = false, businessMemberHasClients = true, canMigrateSale = false,
    canToggleViewAll = false, fileViewMode = "all",
  } = props;

  const pathname = usePathname();
  const search = useSearchParams().toString();
  const router = useRouter();
  const role = session.user.role as UserRole;
  const displayName = userName ?? session.user.name ?? "";
  const isInternalStaff = role === "admin" || role === "sales_progressor";
  const isFounderDock = true;

  const [badges, setBadges] = useState({ todo: todoDueCount, enquiries: enquiriesOpenCount, reminders: remindersCount, chains: chainsCount, completions: completionsCount });
  const navGroups = buildNavGroups(role, session.user.email, hasSelfManagedFiles, badges.todo, badges.enquiries, badges.reminders, badges.chains, badges.completions, showClientsNav);
  const hasPendingWork = (badges.todo + badges.enquiries + badges.reminders + badges.chains + badges.completions) > 0;

  const [expanded, setExpanded] = useState(true);
  const [navOpen, setNavOpen] = useState(false);
  const [refreshedAt, setRefreshedAt] = useState<Date>(() => new Date());
  const [refreshing, setRefreshing] = useState(false);
  const [fallback, setFallback] = useState(false);
  const recentlyViewed = useRecentlyViewed(5, session.user.id);
  const { isDark, setDark } = useDarkMode(themeMode);

  useEffect(() => { setFallback(detectGlassFallback()); }, []);
  useEffect(() => { try { const v = window.localStorage.getItem(RAIL_PREF_KEY); if (v != null) setExpanded(v === "1"); } catch { /* ignore */ } }, []);
  function toggleExpanded() {
    setExpanded((prev) => { const next = !prev; try { window.localStorage.setItem(RAIL_PREF_KEY, next ? "1" : "0"); } catch { /* ignore */ } return next; });
  }

  useEffect(() => {
    if (!navOpen) return;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = ""; };
  }, [navOpen]);
  useEffect(() => { setNavOpen(false); }, [pathname]);

  useEffect(() => {
    setBadges({ todo: todoDueCount, enquiries: enquiriesOpenCount, reminders: remindersCount, chains: chainsCount, completions: completionsCount });
  }, [todoDueCount, enquiriesOpenCount, remindersCount, chainsCount, completionsCount]);
  const firstNavRef = useRef(true);
  useEffect(() => {
    if (firstNavRef.current) { firstNavRef.current = false; return; }
    let live = true;
    getNavBadgeCountsAction().then((c) => { if (live && c) setBadges(c); }).catch(() => {});
    return () => { live = false; };
  }, [pathname]);
  useEffect(() => {
    let live = true;
    const refetch = () => getNavBadgeCountsAction().then((c) => { if (live && c) setBadges(c); }).catch(() => {});
    const onVisible = () => { if (document.visibilityState === "visible") refetch(); };
    window.addEventListener(NAV_BADGES_REFRESH_EVENT, refetch);
    document.addEventListener("visibilitychange", onVisible);
    return () => { live = false; window.removeEventListener(NAV_BADGES_REFRESH_EVENT, refetch); document.removeEventListener("visibilitychange", onVisible); };
  }, []);

  function handleRefresh() {
    if (refreshing) return;
    setRefreshing(true);
    router.refresh();
    setTimeout(() => { setRefreshedAt(new Date()); setRefreshing(false); }, 300);
  }

  // ── Contextual navigation resolver (hover-reveal flyout + current page) ──
  const published = usePublishedContexts();
  const resolveContext = useCallback(
    (href: string): NavContext | null => contextForDestination(href, { pathname, search, role, email: session.user.email, internalStaff: isInternalStaff }, published),
    [pathname, search, role, session.user.email, isInternalStaff, published],
  );
  const page = fgPageContext(pathname);
  const PageActionIcon = page.action?.Icon;

  // ── Rail nav (+ a Settings destination, which owns the Settings context) ──
  const secondary = [...navGroups.secondary, { href: "/agent/account", label: "Settings", Icon: GearSix }];
  const ctas: FgRailCta[] = [];
  if (canMigrateSale) ctas.push({ href: "/agent/transactions/migrate", label: "Migrate sale", Icon: ArrowsClockwise, active: pathname.startsWith("/agent/transactions/migrate") });
  const hideNewSale = isBusinessMember && !showClientsNav && !businessMemberHasClients;
  if (!hideNewSale) ctas.push({ href: "/agent/transactions/new", label: "New sale", Icon: Plus, active: pathname.startsWith("/agent/transactions/new") });

  // ── Top-bar right: canonical refresh + updates icon controls + contextual action ──
  const rightControls = (
    <>
      <button onClick={handleRefresh} disabled={refreshing} title={`Refresh · updated ${formatAgentTime(refreshedAt)}`} aria-label="Refresh data" type="button" className="relative w-8 h-8 flex items-center justify-center rounded-lg border border-transparent agent-chip-hover">
        <span style={{ display: "inline-flex", animation: refreshing ? "agent-spin 700ms linear infinite" : undefined }}><ArrowsClockwise className="w-4 h-4" /></span>
      </button>
      <AgentBell initialClearedAt={agentBellClearedAt} />
      {page.action && PageActionIcon && (
        <Link href={page.action.href} prefetch className="agent-btn agent-btn-primary agent-btn-sm fgsh-tbx-action">
          <PageActionIcon size={15} weight="bold" /> <span className="fgsh-tbx-action-label">{page.action.label}</span>
        </Link>
      )}
    </>
  );

  // ── Rail slots: real search (top) + account (foot) + appearance/view (foot) ──
  const searchSlot = <AgentGlobalSearch showSelfPages={hasSelfManagedFiles} />;
  const accountSlot = <UserDropdown session={session} role={role} userName={displayName} userImage={userImage} isBusinessOwner={showClientsNav} isBusinessMember={isBusinessMember} />;
  const footUtils = (
    <>
      {canToggleViewAll && expanded && <ViewModeToggle initialMode={fileViewMode} fullWidth />}
      <div className="fgsh-rail-foot-icons">
        <button type="button" className="fgsh-iconbtn" onClick={() => setDark(!isDark)} aria-label={isDark ? "Switch to light mode" : "Switch to dark mode"} aria-pressed={isDark} title={isDark ? "Light mode" : "Dark mode"}>
          <Moon weight={isDark ? "fill" : "regular"} size={16} style={{ color: isDark ? "var(--agent-coral)" : "var(--fgsh-text-3)" }} />
        </button>
        {session.user.email && DESIGN_LAB_EMAILS.has(session.user.email) && <DesignLabToggle />}
      </div>
    </>
  );

  return (
    <div className="agent-shell-root agx-root fgsh-root" data-theme="custom" data-appearance="futureglass" data-fg-rail={expanded ? "expanded" : "collapsed"}>
      <div className="fgsh-topbar-wrap">
        <FutureGlassTopBar crumbs={page.crumbs} rightControls={rightControls} onOpenNav={() => setNavOpen(true)} navOpen={navOpen} hasPendingWork={hasPendingWork} />
      </div>

      <aside className="fgsh-rail" data-open={navOpen}>
        <FutureGlassRail
          main={navGroups.main}
          secondary={secondary}
          pathname={pathname}
          search={search}
          expanded={expanded}
          onToggleExpanded={toggleExpanded}
          ctas={ctas}
          recents={recentlyViewed.map((e) => ({ id: e.id, address: e.address }))}
          resolveContext={resolveContext}
          fallback={fallback}
          isDark={isDark}
          firmName={session.user.firmName}
          searchSlot={searchSlot}
          accountSlot={accountSlot}
          footUtils={footUtils}
          onNavigate={() => setNavOpen(false)}
        />
      </aside>
      {navOpen && <div className="fgsh-scrim" aria-hidden onClick={() => setNavOpen(false)} />}

      <AppPathRecorder />
      <PullToRefresh />

      <main className="agent-main-content fgsh-main">
        <FounderProvider value={isFounderDock}>{children}</FounderProvider>
      </main>

      <QuickActionDock isFounder={isFounderDock} hasSales={props.hasSales ?? true} />

      {showWelcome && !suppressSimpleWelcome && <WelcomeModal agencyModeProfile={agencyModeProfile ?? "self_progressed"} userName={displayName} progressorName={progressorName} />}
      {!isInternalStaff && !showWelcome && <OnboardingChecklist userId={session.user.id} role={role} />}
    </div>
  );
}
