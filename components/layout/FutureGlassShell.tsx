"use client";

// FutureGlassShell — the Future Glass application shell. Rendered app-wide for the
// authorised account ONLY when Future Glass appearance is enabled (gated in
// app/agent/layout.tsx via getExperimentalAppearanceState — RAW identity,
// default-deny, impersonation-safe). Current mode shell unchanged for everyone.
//
// CHROME only — every functional part is the real production piece. Composition:
//   TOP BAR  : logo (home) + functional breadcrumb · canonical circular refresh +
//              notifications · per-page contextual primary action.
//   RAIL     : collapse/expand (always visible) · search · primary nav with INLINE
//              contextual disclosure · theme control + bespoke account card at foot.
// Contextual sections disclose inline within the rail when expanded, or as a
// compact flyout when collapsed — never a second sidebar.

import { Suspense, useTransition, useState, useEffect, useRef, useCallback } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import type { UserRole } from "@prisma/client";
import { ArrowsClockwise, GearSix, Plus } from "@phosphor-icons/react";
import { AgentBell } from "@/components/layout/AgentBell";
import { AgentGlobalSearch } from "@/components/layout/AgentGlobalSearch";
import { useFileViewMode } from "@/components/layout/ViewModeToggle";
import { FutureGlassVisibilitySelector } from "./futureglass/FutureGlassVisibilitySelector";
import { WelcomeModal } from "@/components/agent/WelcomeModal";
import { OnboardingChecklist } from "@/components/agent/OnboardingChecklist";
import { AppPathRecorder } from "@/components/agent/AppPathRecorder";
import { PullToRefresh } from "@/components/agent/PullToRefresh";
import { FounderProvider, AppDockProvider } from "@/components/layout/FounderGate";
import { QuickActionDock } from "@/components/quick-dock/QuickActionDock";
import { ShellGlassProvider } from "@/lib/agent/shell-glass";
import { useRecentlyViewed } from "@/lib/agent/use-recently-viewed";
import { useDarkMode } from "@/lib/agent/use-theme";
import { getNavBadgeCountsAction } from "@/app/actions/nav-badges";
import { NAV_BADGES_REFRESH_EVENT } from "@/lib/agent/nav-badges-client";
import { buildNavGroups, type AgentShellProps } from "@/components/layout/AgentShell";
import { FutureGlassRail, RailBackdrop, useRailDrawer, type FgRailCta } from "@/components/layout/futureglass/FutureGlassRail";
import { FutureGlassTopBar, TopBarRefreshButton, TopBarActionButton } from "@/components/layout/futureglass/FutureGlassTopBar";
import { useShellFeedback, ShellFeedbackProvider, ShellFeedbackIsland } from "@/components/layout/futureglass/shell-feedback";
import { FeedbackWidget } from "@/components/feedback/FeedbackWidget";
import { FgAccount } from "@/components/layout/futureglass/FgAccount";
import { FgWorkspace } from "@/components/layout/futureglass/FgWorkspace";
import { ThemeSwitch } from "@/components/ui/ThemeSwitch";
import { revealTheme } from "@/components/ui/theme-reveal";
import { PageSectionsProvider, usePublishedContexts, usePublishedContext, type NavContext } from "@/lib/agent/nav-sections";
import { contextForDestination, fgPageContext, fileIdFromPath, type Crumb } from "@/lib/agent/nav-model.client";
import "@/app/agent/styles/shell-experimental.css";
import "@/app/agent/styles/shell-futureglass.css";


function formatAgentTime(d: Date): string {
  try { return d.toLocaleTimeString("en-GB", { timeZone: "Europe/London", hour: "2-digit", minute: "2-digit", hour12: false }); }
  catch { return "--:--"; }
}

export function FutureGlassShell(props: AgentShellProps) {
  return (
    <ShellGlassProvider>
      <PageSectionsProvider>
        <Suspense fallback={null}>
          <ShellFeedbackProvider><FutureGlassShellInner {...props} /></ShellFeedbackProvider>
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
  const { notify, error } = useShellFeedback();
  const fileVisibility = useFileViewMode(fileViewMode, { notify, error });
  const search = useSearchParams().toString();
  const router = useRouter();
  const role = session.user.role as UserRole;
  const displayName = userName ?? session.user.name ?? "";
  const isInternalStaff = role === "admin" || role === "sales_progressor";
  // G2 (2026-12-21): founder-only TOOLING (Design Lab in LogUpdateModal, the
  // files-table preview in TransactionRowView/Table) is gated to the real founder
  // via FounderProvider — never exposed to ordinary users under the universal shell.
  const isFounder = (session.user.email ?? "").toLowerCase().trim() === "ellis@thesalesprogressor.co.uk";
  // The floating quick-action dock (single entry point: top-right New note/New email
  // buttons self-hide, note/email open as floating windows) was released to ALL users
  // (founder sign-off 2026-11-13) and stays universal. SEPARATE from the founder gate
  // (AppDockProvider), so it never exposes any founder-only tooling.
  const appDock = true;

  const revision = useRef(0);
  const [badges, setBadges] = useState({ todo: todoDueCount, enquiries: enquiriesOpenCount, reminders: remindersCount, chains: chainsCount, completions: completionsCount });
  const navGroups = buildNavGroups(role, session.user.email, hasSelfManagedFiles, badges.todo, badges.enquiries, badges.reminders, badges.chains, badges.completions, showClientsNav);
  const hasPendingWork = (badges.todo + badges.enquiries + badges.reminders + badges.chains + badges.completions) > 0;

  const [isMobile, setIsMobile] = useState(false);
  const { navOpen, setNavOpen, railProps } = useRailDrawer();
  const [refreshedAt, setRefreshedAt] = useState<Date | null>(null);
  const [refreshing, startRefresh] = useTransition();
  const refreshSucceeded = useRef(false);
  const recentlyViewed = useRecentlyViewed(5, session.user.id);
  const { isDark, setDark } = useDarkMode(themeMode);

  // Below the desktop breakpoint the rail is an off-canvas drawer that is ALWAYS
  // the full labelled nav; keep the foot slots (theme + account) in step with that.
  useEffect(() => {
    const mq = window.matchMedia("(width < 1023px)");
    const sync = () => setIsMobile(mq.matches);
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, []);
  const labelled = navOpen || isMobile;

  useEffect(() => {
    if (!navOpen || !isMobile) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = previous; };
  }, [navOpen, isMobile]);
  useEffect(() => { setNavOpen(false); }, [pathname, setNavOpen]);

  useEffect(() => {
    revision.current++;
    setBadges({ todo: todoDueCount, enquiries: enquiriesOpenCount, reminders: remindersCount, chains: chainsCount, completions: completionsCount });
  }, [todoDueCount, enquiriesOpenCount, remindersCount, chainsCount, completionsCount]);
  // Ignore older counts when a second request or a new server snapshot wins.
  const readBadges = useCallback(async () => {
    const request = ++revision.current;
    const counts = await getNavBadgeCountsAction();
    if (!counts) throw new Error("Navigation counts unavailable");
    if (request === revision.current) setBadges(counts);
  }, []);
  const previousPath = useRef(pathname);
  useEffect(() => {
    const refetch = () => { void readBadges().catch(() => {}); };
    if (previousPath.current !== pathname) refetch();
    previousPath.current = pathname;
    const onVisible = () => { if (document.visibilityState === "visible") refetch(); };
    window.addEventListener(NAV_BADGES_REFRESH_EVENT, refetch);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      revision.current++;
      window.removeEventListener(NAV_BADGES_REFRESH_EVENT, refetch);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [pathname, readBadges]);

  useEffect(() => {
    if (!refreshing && refreshSucceeded.current) {
      refreshSucceeded.current = false;
      setRefreshedAt(new Date());
    }
  }, [refreshing]);

  function handleRefresh() {
    if (refreshing) return;
    startRefresh(async () => {
      try {
        router.refresh();
        await readBadges();
        refreshSucceeded.current = true;
      } catch {
        error("Couldn't refresh everything", "Please try again.");
      }
    });
  }

  // ── Contextual navigation resolver (inline disclosure + collapsed flyout) ──
  const published = usePublishedContexts();
  const publishedFile = usePublishedContext("file");
  const resolveContext = useCallback(
    (href: string): NavContext | null => contextForDestination(href, { pathname, search, role, email: session.user.email, internalStaff: isInternalStaff }, published),
    [pathname, search, role, session.user.email, isInternalStaff, published],
  );
  const page = fgPageContext(pathname);
  const PageActionIcon = page.action?.Icon;

  // ── Breadcrumb (enrich a file path with its address + active tab) ──
  let crumbs: Crumb[] = page.crumbs;
  if (published.agency?.titleHref === pathname && published.agency) {
    const destination=published.agency.groups.flatMap(group=>group.items).find(item=>item.active);
    crumbs = [{label:"Clients",href:"/agent/clients"},{label:published.agency.title,href:pathname},{label:destination?.label??"Overview"}];
  }
  const fileId = fileIdFromPath(pathname);
  if (fileId) {
    const base = `/agent/transactions/${fileId}`;
    const addr = recentlyViewed.find((r) => r.id === fileId)?.address ?? publishedFile?.title ?? "Property file";
    const activeTab = publishedFile?.groups.flatMap((g) => g.items).find((i) => i.active);
    const tabCrumb = activeTab && activeTab.label !== "Overview" ? [{ label: activeTab.label }] : [];
    crumbs = [{ label: "Files", href: "/agent/transactions" }, { label: addr, href: base }, ...tabCrumb];
  }

  // ── Rail nav (+ a Settings destination, which owns the Settings context) ──
  const secondary = [...navGroups.secondary, { href: "/agent/account", label: "Settings", Icon: GearSix }];
  const ctas: FgRailCta[] = [];
  if (canMigrateSale) ctas.push({ href: "/agent/transactions/migrate", label: "Migrate sale", Icon: ArrowsClockwise, active: pathname.startsWith("/agent/transactions/migrate") });
  const hideNewSale = isBusinessMember && !showClientsNav && !businessMemberHasClients;
  if (!hideNewSale) ctas.push({ href: "/agent/transactions/new", label: "New sale", Icon: Plus, active: pathname.startsWith("/agent/transactions/new") });

  // ── Top-bar right: canonical circular refresh + notifications + contextual action ──
  const rightControls = (
    <>
      <AgentBell initialClearedAt={agentBellClearedAt} triggerClassName="agent-icon-btn agent-icon-btn-md fgsh-tbx-refresh" />
      {pathname === "/agent/to-do" && <span id="fg-todo-primary-action" style={{ display: "contents" }} />}
      {page.action && PageActionIcon && (
        <TopBarActionButton label={page.action.label} Icon={PageActionIcon} onAction={() => router.push(page.action!.href)} />
      )}
    </>
  );

  // ── Rail foot slots: theme control + bespoke account card ──
  // Canonical ThemeSwitch: animated icon swap + a "reveal" page-wide transition
  // originating from the control; it drives the SAME useDarkMode persistence.
  const themeSlot = (
    <>
      <ThemeSwitch
        theme={isDark ? "dark" : "light"}
        iconOnly={!labelled}
        bare
        className={labelled ? "fgsh-theme-row" : "fgsh-item fgsh-rail-item"}
        onThemeChange={(nextTheme, _variant, trigger) => revealTheme(trigger, () => setDark(nextTheme === "dark"))}
      />
    </>
  );
  const accountSlot = (
    <FgAccount onDismissRail={() => setNavOpen(false)} session={session} role={role} userName={displayName} userImage={userImage ?? null} isBusinessOwner={showClientsNav} isBusinessMember={isBusinessMember} expanded={labelled} />
  );
  const searchSlot = <AgentGlobalSearch shellLauncher showSelfPages={hasSelfManagedFiles} />;

  return (
    <div className="agent-shell-root agx-root fgsh-root" data-theme="custom" data-appearance="futureglass" data-fg-rail={navOpen ? "expanded" : "collapsed"}>
      <div className="fgsh-topbar-wrap">
        <FutureGlassTopBar crumbs={crumbs} refreshControl={<TopBarRefreshButton onRefresh={handleRefresh} refreshing={refreshing} title={refreshedAt ? `Refresh · updated ${formatAgentTime(refreshedAt)}` : undefined} />} rightControls={rightControls} centerSlot={<ShellFeedbackIsland />} onOpenNav={() => setNavOpen(true)} navOpen={navOpen} hasPendingWork={hasPendingWork} />
      </div>

      <aside {...railProps} className="fgsh-rail" data-open={navOpen}>
        <FutureGlassRail
          main={navGroups.main}
          secondary={secondary}
          pathname={pathname}
          search={search}
          expanded={navOpen}
          onToggleExpanded={() => setNavOpen(!navOpen)}
          ctas={ctas}
          recents={recentlyViewed.map((e) => ({ id: e.id, address: e.address }))}
          resolveContext={resolveContext}
          searchSlot={searchSlot}
          visibilitySlot={canToggleViewAll ? (showLabels) => (
            <FutureGlassVisibilitySelector labelled={showLabels} mode={fileVisibility.mode} onChange={next => { if (next !== fileVisibility.mode) { fileVisibility.choose(next); setNavOpen(false); } }} />
          ) : undefined}
          accountSlot={accountSlot}
          helpSlot={props.showRailHelp && (
            <FeedbackWidget userId={session.user.id} navigation={{ labelled, onOpen: () => setNavOpen(false) }} />
          )}
          themeSlot={themeSlot}
          workspaceSlot={<FgWorkspace firmName={session.user.firmName} role={role} isBusinessOwner={showClientsNav} isBusinessMember={isBusinessMember} />}
          onNavigate={() => setNavOpen(false)}
        />
      </aside>
      <RailBackdrop open={navOpen} onClose={() => setNavOpen(false)} />

      <AppPathRecorder />
      <PullToRefresh />

      <main inert={navOpen} className="agent-main-content fgsh-main">
        <FounderProvider value={isFounder}><AppDockProvider value={appDock}>{children}</AppDockProvider></FounderProvider>
      </main>

      <QuickActionDock isFounder={appDock} hasSales={props.hasSales ?? true} />

      {showWelcome && !suppressSimpleWelcome && <WelcomeModal agencyModeProfile={agencyModeProfile ?? "self_progressed"} userName={displayName} progressorName={progressorName} />}
      {!isInternalStaff && !showWelcome && <OnboardingChecklist userId={session.user.id} role={role} />}
    </div>
  );
}
