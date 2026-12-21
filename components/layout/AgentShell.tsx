"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState, useEffect, useRef, useLayoutEffect } from "react";
import { createPortal } from "react-dom";
import { usePortalTheme } from "@/lib/agent/use-portal-theme";
import { UserAvatar } from "@/components/ui/Avatar";
import { signOut } from "next-auth/react";
import type { Session } from "next-auth";
import type { UserRole } from "@prisma/client";
import type { AgentTheme, MobileAgentTheme } from "@/lib/agent/themes";
import type { ThemeMode } from "@/lib/agent/theme-mode";
import { ThemeModeToggle } from "@/components/theme/ThemeModeToggle";
import { DesignLabToggle } from "@/components/glass/DesignLabToggle";
import { AgentNavRail } from "@/components/layout/AgentNavRail";
import {
  FolderOpen, CalendarCheck, ChartBar, BellSimple, Envelope,
  Plus, GearSix, Users, Tray, CheckSquare, Buildings, Gauge, List, X, LinkSimple, ChatCircleDots,
  ClockCounterClockwise, CaretDown, ArrowsClockwise, Moon, CreditCard, Target, Handshake, Sparkle, ShareNetwork,
} from "@phosphor-icons/react";
import { AgentBell } from "@/components/layout/AgentBell";
import { AgentGlobalSearch } from "@/components/layout/AgentGlobalSearch";
import { AgentMobileSearch } from "@/components/layout/AgentMobileSearch";
import { ViewModeToggle } from "@/components/layout/ViewModeToggle";
import { WelcomeModal } from "@/components/agent/WelcomeModal";
import { OnboardingChecklist } from "@/components/agent/OnboardingChecklist";
import { AppPathRecorder } from "@/components/agent/AppPathRecorder";
import { PullToRefresh } from "@/components/agent/PullToRefresh";
import { BrandMark } from "@/components/brand/BrandMark";
import { FounderProvider, AppDockProvider } from "@/components/layout/FounderGate";
import { QuickActionDock } from "@/components/quick-dock/QuickActionDock";
import { canSeeChains } from "@/lib/chain/chains-access";
import { isFounderEmail } from "@/lib/security/founder";
import { useRecentlyViewed } from "@/lib/agent/use-recently-viewed";
import { useDarkMode } from "@/lib/agent/use-theme";
import { usePickForCard } from "@/lib/glass/context";
import { classFor } from "@/lib/glass/variants";
import { getNavBadgeCountsAction } from "@/app/actions/nav-badges";
import { NAV_BADGES_REFRESH_EVENT } from "@/lib/agent/nav-badges-client";

// Accounts that see the Design Lab flask in the topbar. Picks persist per-user,
// so adding an email here is all that's needed to let that account use it.
export const DESIGN_LAB_EMAILS = new Set([
  "ellis@thesalesprogressor.co.uk",
  "ellisaskey+tb@googlemail.com", // Tim Branston — Ellis's agent test account
]);

// The experimental-shell allowlist deliberately does NOT live here. This is a
// "use client" module, and a Set exported from here and imported into the SERVER
// app/agent/layout.tsx became a client-reference proxy (`.has` threw on every
// /agent page — incident 2026-11-11). The gate now lives in the server-safe
// lib/agent/experimental-shell.ts. Do not reintroduce it in this file.

function formatAgentTime(d: Date): string {
  try {
    return d.toLocaleTimeString("en-GB", { timeZone: "Europe/London", hour: "2-digit", minute: "2-digit", hour12: false });
  } catch {
    return "--:--";
  }
}

const ADMIN_NAV_EMAILS = new Set(["ellis@thesalesprogressor.co.uk"]);

export function buildNavGroups(role: UserRole, email: string | null | undefined, hasSelfManagedFiles: boolean, todoDueCount: number, enquiriesOpenCount: number, remindersCount: number, chainsCount: number, completionsCount: number, showClients: boolean = false, whatsNewVisible: boolean = false, whatsNewUnread: boolean = false, supportVisible: boolean = false) {
  // Critique #298: the self-progression surfaces (Reminders, Enquiries, Auto
  // emails, Chains) are always shown for agency users now. Each page shows an
  // onboarding empty state until the agency has an in-house file, then flips to
  // the real feed — so an outsourced-only agency stays on the empty state and
  // never sees TSP's data. (Reverses the 2026-08-09 hide-from-nav rule.)
  const isAgencyUser = role === "director" || role === "negotiator";
  const main = [
    { href: "/agent/hub",         label: "Hub",         Icon: Gauge         },
    // Progression-business owners manage the estate agents they progress for.
    // Only shown when the feature is enabled AND the viewer is a business owner
    // (resolved server-side, passed in as showClients).
    ...(showClients ? [{ href: "/agent/clients", label: "Clients", Icon: Handshake }] : []),
    // "Keep every client in the loop" cockpit — internal staff (the SP team +
    // founder/admin tiers). Each sees their own scoped book. Page 404s for anyone
    // else, so the gate here just hides the nav item to match.
    ...((role === "sales_progressor" || role === "admin" || role === "superadmin") ? [{ href: "/agent/focus", label: "Focus", Icon: Target }] : []),
    ...(role !== "admin" ? [{ href: "/agent/work-queue", label: "Reminders", Icon: Tray, badge: remindersCount > 0 ? remindersCount : undefined }] : []),
    { href: "/agent/enquiries", label: "Enquiries", Icon: ChatCircleDots, badge: enquiriesOpenCount > 0 ? enquiriesOpenCount : undefined },
    { href: "/agent/completions", label: "Completions", Icon: CalendarCheck, badge: completionsCount > 0 ? completionsCount : undefined },
    ...(role !== "admin" ? [{ href: "/agent/to-do", label: "To-Do", Icon: CheckSquare, badge: todoDueCount > 0 ? todoDueCount : undefined }] : []),
    { href: "/agent/comms",       label: "Updates",     Icon: BellSimple    },
    // hoverPrefetch on the four measured-heaviest renders (perf audit
    // follow-up 2026-10-12): they load data on hover instead of joining
    // the on-mount prefetch stampede that queued early sidebar clicks.
    // Auto emails (critique #298): always shown for agency users. The page shows
    // the onboarding empty state until they have a self-managed file, then the
    // live feed — so an outsourced-only agency sees the empty state, never TSP's
    // data. Internal staff keep the real page (showSelfPages true for them).
    { href: "/agent/automated-emails", label: "Auto emails", Icon: Envelope, hoverPrefetch: true },
    { href: "/agent/transactions", label: role === "director" ? "All Files" : "My Files", Icon: FolderOpen, hoverPrefetch: true },
    // Chains (critique #298): internal staff + the named allowlist see real chains
    // (canSeeChains); agency users always see the item too and get the onboarding
    // empty state until they self-progress, then the workspace.
    ...((canSeeChains(role, email, hasSelfManagedFiles) || isAgencyUser) ? [{ href: "/agent/chains", label: "Chains", Icon: LinkSimple, badge: chainsCount > 0 ? chainsCount : undefined, hoverPrefetch: true }] : []),
    // WhatsApp reading room nav link removed 2026-10-19 (founder): WhatsApp
    // lives on each file's own tab; a standalone page duplicated it. The
    // /agent/messages route is parked (404s) alongside this.
    { href: "/agent/analytics",   label: "Analytics",   Icon: ChartBar, hoverPrefetch: true },
    ...(ADMIN_NAV_EMAILS.has(email ?? "") ? [{ href: "/command/overview", label: "Admin", Icon: GearSix }] : []),
  ];
  return {
    main,
    secondary: [
      // What's new (Phase 2): only present once the founder has published an
      // update this viewer may see (whatsNewVisible). Subtle unread dot.
      ...(whatsNewVisible ? [{ href: "/agent/whats-new", label: "What's new", Icon: Sparkle, dot: whatsNewUnread }] : []),
      // Support messenger (Business OS Batch 4C, M1): a direct line to TSP for
      // customer orgs only — agency users (not viewers) + progression-business
      // members. Internal staff aren't customers, so they don't see it.
      ...(supportVisible ? [{ href: "/agent/support", label: "Message us", Icon: ChatCircleDots }] : []),
      { href: "/agent/partners",    label: "Partners",    Icon: Buildings     },
      // Progressor Network, founder-gated while it's proven out with Boardwalk +
      // Annalise (see lib/security/founder.ts). Promote to `main` when it opens up.
      ...(isFounderEmail(email) ? [{ href: "/agent/progressor-network", label: "Progressor Network", Icon: ShareNetwork }] : []),
      // Billing lives in the top-right UserDropdown alongside Settings —
      // it's a "manage your agency" surface, not a daily-use nav item.
      // Negotiators see the same dropdown entry but get a modal explaining
      // billing is director-only.
    ],
  };
}

const ROLE_LABEL: Record<UserRole, string> = {
  superadmin:       "Super Admin",
  admin:            "Admin",
  sales_progressor: "Sales Progressor",
  director:         "Director",
  negotiator:       "Negotiator",
  viewer:           "Viewer",
};

export function UserDropdown({ session, role, userName, userImage, isBusinessOwner = false, isBusinessMember = false }: { session: Session; role: UserRole; userName: string; userImage?: string | null; isBusinessOwner?: boolean; isBusinessMember?: boolean }) {
  const [open, setOpen] = useState(false);
  const slotRef = useRef<HTMLDivElement>(null);
  const cardRef = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{ top: number; right: number; width: number } | null>(null);
  // The card portals to <body> so its glass can blur the PAGE. A backdrop-filter
  // can't nest inside another (the topbar is itself blur(28px)), so an inline
  // card never blurred. usePortalTheme re-establishes the --agent-* tokens on the
  // portal (it sits outside .agent-shell-root).
  const { theme, isNight } = usePortalTheme();
  // Billing is director-only — a director owns the agency that's billed.
  // Negotiators don't manage billing, and internal staff / admins don't own a
  // charged agency, so none of them see the entry.
  const showBillingEntry = role === "director";
  // A progression-business member's Account points at their OWN settings area
  // (/agent/settings/*), not the agency account area (which has no agency for
  // them). Owner OR team member → their settings. The owner-only Billing quick-link
  // below stays gated on isBusinessOwner. Nothing changes for agency users.
  const accountHref = isBusinessMember ? "/agent/settings/profile" : "/agent/account/profile";

  // Keep the portalled card glued to the reserved topbar slot.
  useLayoutEffect(() => {
    function measure() {
      const r = slotRef.current?.getBoundingClientRect();
      if (r) setPos({ top: r.top, right: Math.max(0, window.innerWidth - r.right), width: r.width });
    }
    measure();
    window.addEventListener("resize", measure);
    window.addEventListener("scroll", measure, true);
    // The slot is first measured in the fallback font (before webfonts load), so
    // without a re-measure the portalled pill keeps a stale width and tucks under
    // the notification bell — worst on short names, where the slot is narrowest.
    // A ResizeObserver catches the font swap + avatar-image load (both change the
    // slot's box), and fonts.ready is a belt-and-braces for the initial swap.
    const ro = typeof ResizeObserver !== "undefined" && slotRef.current
      ? new ResizeObserver(() => measure())
      : null;
    if (ro && slotRef.current) ro.observe(slotRef.current);
    if (typeof document !== "undefined" && "fonts" in document) {
      document.fonts.ready.then(measure).catch(() => {});
    }
    return () => {
      window.removeEventListener("resize", measure);
      window.removeEventListener("scroll", measure, true);
      ro?.disconnect();
    };
  }, []);

  useEffect(() => {
    if (!open) return;
    function handleClick(e: MouseEvent) {
      if (cardRef.current && !cardRef.current.contains(e.target as Node)) setOpen(false);
    }
    function onKey(e: KeyboardEvent) { if (e.key === "Escape") setOpen(false); }
    document.addEventListener("mousedown", handleClick);
    document.addEventListener("keydown", onKey);
    return () => { document.removeEventListener("mousedown", handleClick); document.removeEventListener("keydown", onKey); };
  }, [open]);

  // 34px pill height (26px avatar + 4+4px padding) → effective clamped radius = 17px
  const PILL_R = 17;

  const rowStyle: React.CSSProperties = {
    display: "flex", alignItems: "center", gap: 9, width: "100%",
    padding: "8px 10px", borderRadius: 8, textAlign: "left",
    textDecoration: "none", background: "none", border: "none", cursor: "pointer",
    color: "var(--agent-text-primary)", fontSize: 13,
    transition: "background 150ms",
  };
  const rowIcon = { width: 15, height: 15, color: "var(--agent-text-muted)" } as const;

  // The pill+menu card — identical morph markup, just portalled over the slot.
  const card = (
    <div
      ref={cardRef}
      data-theme={theme}
      data-night={isNight ? "" : undefined}
      className={`uacc-card${isNight ? " nv2-night" : ""}`}
      style={{
        position: "fixed",
        top: pos?.top ?? 0,
        right: pos?.right ?? 12,
        minWidth: pos?.width ?? 0,
        visibility: pos ? "visible" : "hidden",
        border: "1px solid var(--agent-border-default)",
        borderRadius: PILL_R,
        overflow: "hidden",
        // Sits just above the topbar, but BELOW the overlay tier (modals 210+,
        // drawers 1000+) so an open drawer/modal always covers the user pill +
        // its menu, instead of the account pill bleeding through. (#user-nav)
        zIndex: 150,
        boxShadow: open ? "0 12px 30px rgba(20,12,6,0.16)" : "none",
        transition: "box-shadow 200ms",
      }}
    >
      {/* Trigger row */}
      <button
        onClick={() => setOpen((v) => !v)}
        style={{
          display: "flex", alignItems: "center", gap: 7, width: "100%",
          border: "none", background: "transparent",
          padding: "4px 10px 4px 4px",
          cursor: "pointer",
        }}
        className="agent-hover-ctl"
        aria-label="User menu"
        aria-expanded={open}
      >
        <UserAvatar user={{ name: userName, image: userImage }} size={26} />
        <span style={{ fontSize: 13, fontWeight: 500, color: "var(--agent-text-primary)", flex: 1, textAlign: "left", maxWidth: 120, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
          {userName}
        </span>
        <CaretDown
          weight="bold"
          style={{
            width: 11, height: 11, color: "var(--agent-text-muted)", flexShrink: 0,
            transition: "transform 150ms",
            transform: open ? "rotate(180deg)" : "rotate(0deg)",
          }}
        />
      </button>

      {/* Animated menu content — grid-rows 0fr → 1fr */}
      <div className={`agent-acc${open ? " open" : ""}`}>
        <div className="agent-acc-in">
          <div style={{ height: "0.5px", background: "var(--agent-border-subtle)" }} />
          <div style={{ padding: "5px 6px 8px" }}>
            <p style={{ margin: "4px 10px 6px", fontSize: 11, color: "var(--agent-text-muted)" }}>
              {ROLE_LABEL[role]}
            </p>
            <div style={{ height: "0.5px", background: "var(--agent-border-subtle)", margin: "0 4px 4px" }} />
            <Link href={accountHref} onClick={() => setOpen(false)} style={rowStyle} className="agent-hover-row">
              <GearSix weight="regular" style={rowIcon} />
              {isBusinessMember ? "Settings" : "Account"}
            </Link>
            {isBusinessOwner && (
              <Link href="/agent/settings/billing" onClick={() => setOpen(false)} style={rowStyle} className="agent-hover-row">
                <CreditCard weight="regular" style={rowIcon} />
                Billing
              </Link>
            )}
            {showBillingEntry && (
              <Link href="/agent/account/billing" onClick={() => setOpen(false)} style={rowStyle} className="agent-hover-row">
                <CreditCard weight="regular" style={rowIcon} />
                Billing
              </Link>
            )}
            <button onClick={() => signOut({ callbackUrl: "/login" })} style={{ ...rowStyle, color: "var(--agent-text-secondary)" }} className="agent-hover-row">
              Sign out
            </button>
          </div>
        </div>
      </div>
    </div>
  );

  return (
    <div style={{ position: "relative" }}>
      {/* Invisible slot — reserves the chip's width in the topbar flex and
          anchors the portalled card. */}
      <div ref={slotRef} aria-hidden style={{
        visibility: "hidden", pointerEvents: "none",
        display: "flex", alignItems: "center", gap: 7,
        padding: "4px 10px 4px 4px",
      }}>
        <div style={{ width: 26, height: 26, borderRadius: "50%", flexShrink: 0 }} />
        <span style={{ fontSize: 13, fontWeight: 500, maxWidth: 120, overflow: "hidden", whiteSpace: "nowrap" }}>
          {userName}
        </span>
        <div style={{ width: 11, height: 11, flexShrink: 0 }} />
      </div>

      {pos && createPortal(card, document.body)}

      <style>{`
        .uacc-card { --ui-ink: 45,24,16; background: rgba(255,255,255,0.30); backdrop-filter: blur(30px) saturate(200%); -webkit-backdrop-filter: blur(30px) saturate(200%); }
        .uacc-card[data-night] { --ui-ink: 235,235,240; background: rgba(20,26,36,0.30); }
        .uacc-card .agent-hover-row:hover { background: rgba(var(--ui-ink), 0.06); box-shadow: var(--agent-hover-lift); }
      `}</style>
    </div>
  );
}

export type AgentShellProps = { children: React.ReactNode; session: Session; showWelcome?: boolean; suppressSimpleWelcome?: boolean; theme: AgentTheme; mobileTheme: MobileAgentTheme; userName?: string; userImage?: string | null; nightModePref: boolean | null; themeMode: ThemeMode; backgroundOpacity?: number; agencyModeProfile?: "self_progressed" | "progressor_managed" | "mixed"; progressorName?: string | null; hasSelfManagedFiles?: boolean; todoDueCount?: number; enquiriesOpenCount?: number; remindersCount?: number; chainsCount?: number; completionsCount?: number; agentBellClearedAt?: string | null; showClientsNav?: boolean; isBusinessMember?: boolean; businessMemberHasClients?: boolean; canMigrateSale?: boolean; canToggleViewAll?: boolean; whatsNewVisible?: boolean; whatsNewUnread?: boolean; fileViewMode?: "all" | "mine"; hasSales?: boolean };

export function AgentShell({ children, session, showWelcome, suppressSimpleWelcome = false, theme, mobileTheme, userName, userImage, nightModePref, themeMode, agencyModeProfile, progressorName = null, hasSelfManagedFiles = true, todoDueCount = 0, enquiriesOpenCount = 0, remindersCount = 0, chainsCount = 0, completionsCount = 0, agentBellClearedAt = null, showClientsNav = false, isBusinessMember = false, businessMemberHasClients = true, canMigrateSale = false, canToggleViewAll = false, whatsNewVisible = false, whatsNewUnread = false, fileViewMode = "all", hasSales = true }: AgentShellProps) {
  const pathname    = usePathname();
  const router      = useRouter();
  const role            = session.user.role as UserRole;
  // Founder-only trial of the app-wide quick-action dock. When true the dock
  // mounts AND the top-right "Add note"/"New email" header buttons self-hide
  // (via FounderProvider below) so the dock is the single entry point. Everyone
  // else is unaffected. Gate widens by editing this one check.
  const isFounderDock   = (session.user.email ?? "").toLowerCase().trim() === "ellis@thesalesprogressor.co.uk";
  // DB-sourced name (falls back to the JWT). Reading it here means a profile
  // rename shows in the chrome as soon as the /agent layout revalidates,
  // rather than only after a sign-out/in that refreshes the token.
  const displayName     = userName ?? session.user.name ?? "";
  const isInternalStaff = role === "admin" || role === "sales_progressor";
  const isDirector      = role === "director";
  const [badges, setBadges] = useState({ todo: todoDueCount, enquiries: enquiriesOpenCount, reminders: remindersCount, chains: chainsCount, completions: completionsCount, whatsNewVisible, whatsNewUnread });
  const navGroups   = buildNavGroups(role, session.user.email, hasSelfManagedFiles, badges.todo, badges.enquiries, badges.reminders, badges.chains, badges.completions, showClientsNav, badges.whatsNewVisible, badges.whatsNewUnread, role === "director" || role === "negotiator" || isBusinessMember);
  // Migrate sale nav shortcut. Restored (founder, 2026-11-11) after the import
  // path was hardened to replicate completeMilestone's persistent side-effects
  // (mirror-pair completions, exchange stamp, mortgage-offer expiry, referral
  // ledger) so a migrated file behaves like a normally-added one. Still gated to
  // the MIGRATE_SALE_AGENCY_IDS allowlist via canMigrateSale, so the button only
  // shows for Boardwalk. Set to false to hide the sidebar shortcut again.
  const SHOW_MIGRATE_SALE_NAV = true;
  const [mobileOpen, setMobileOpen] = useState(false);
  // Touch-swipe for the mobile sidebar (critique): drag it left to dismiss (it
  // follows the finger, snaps closed past a threshold), and swipe in from the
  // left edge to open. The hamburger button keeps working unchanged.
  const sidebarSwipeStart = useRef<number | null>(null);
  const [sidebarDragX, setSidebarDragX] = useState<number | null>(null);
  const edgeSwipeStart = useRef<number | null>(null);
  const [refreshedAt, setRefreshedAt] = useState<Date>(() => new Date());
  const recentlyViewed = useRecentlyViewed(5, session.user.id);

  // Design Lab (2026-08-09): the top bar + sidebar are pickable surfaces too.
  // usePickForCard returns undefined for everyone but Ellis (empty picks), so
  // the nav keeps its default look for all other users. The data-glass-* attrs
  // let the Design Lab drawer auto-discover and swap them live, in whichever
  // theme is active, and picks persist per-account exactly like card picks.
  const topbarPick = usePickForCard("nav-topbar");
  // nav-sidebar defaults to v19 (Inner glow) app-wide per Ellis's pick set
  // (2026-08-10); overridable per-account in the Design Lab. Mirrors how the
  // hub cards default via GlassCard's defaultVariant (v27 / v22).
  const sidebarPick = usePickForCard("nav-sidebar") ?? "v19";
  // Design Lab: the New-sale CTA is a pickable surface (undefined for everyone
  // but Ellis, so the default coral look is unchanged).
  const newSalePick = usePickForCard("nav-newsale");
  // One dark-mode source of truth (data-theme), shared with the desktop
  // top-bar toggle. Replaces the old data-night mobile-only system.
  const { isDark, setDark } = useDarkMode(themeMode);

  useEffect(() => {
    if (mobileOpen) {
      document.body.style.overflow = "hidden";
    } else {
      document.body.style.overflow = "";
    }
    return () => { document.body.style.overflow = ""; };
  }, [mobileOpen]);

  // Keep badge counts in sync when the server layout re-renders (a hard load or
  // the manual refresh updates the props).
  useEffect(() => {
    setBadges({ todo: todoDueCount, enquiries: enquiriesOpenCount, reminders: remindersCount, chains: chainsCount, completions: completionsCount, whatsNewVisible, whatsNewUnread });
  }, [todoDueCount, enquiriesOpenCount, remindersCount, chainsCount, completionsCount, whatsNewVisible, whatsNewUnread]);

  // Refetch the "needs attention" counts on client-side navigation, so a number
  // drops the moment you clear the work rather than sticking until a reload.
  const firstNavRef = useRef(true);
  useEffect(() => {
    if (firstNavRef.current) { firstNavRef.current = false; return; }
    let live = true;
    getNavBadgeCountsAction().then((c) => { if (live && c) setBadges(c); }).catch(() => {});
    return () => { live = false; };
  }, [pathname]);

  // Also refetch WITHOUT navigating: right after a resolve action fires
  // refreshNavBadges() (so a cleared count drops instantly while you stay on the
  // page), and when the tab regains focus (covers work cleared elsewhere).
  // (critique #11, 2026-09-29)
  useEffect(() => {
    let live = true;
    const refetch = () => getNavBadgeCountsAction().then((c) => { if (live && c) setBadges(c); }).catch(() => {});
    const onVisible = () => { if (document.visibilityState === "visible") refetch(); };
    window.addEventListener(NAV_BADGES_REFRESH_EVENT, refetch);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      live = false;
      window.removeEventListener(NAV_BADGES_REFRESH_EVENT, refetch);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, []);

  const [refreshing, setRefreshing] = useState(false);
  function handleRefresh() {
    if (refreshing) return;
    setRefreshing(true);
    router.refresh();
    // Hold the spinning state for 300ms minimum so the eye catches it —
    // router.refresh() can resolve in <50ms which the brain doesn't register.
    setTimeout(() => {
      setRefreshedAt(new Date());
      setRefreshing(false);
    }, 300);
  }

  return (
    <div className="agent-shell-root" data-theme="custom" style={{ display: "flex" }}>

      {/* Elevra-backgrounds pass, 2026-08-08: the old plasma-SVG + coral
          aurora was removed. Backdrop now lives in <AppBackground /> mounted
          from app/agent/layout.tsx, driven by data-theme on <html>. */}

      {/* Sticky nav bar */}
      <header
        className={`agent-topbar${topbarPick ? " " + classFor(topbarPick) : ""}`}
        data-glass-id="nav-topbar"
        data-glass-label="Nav · Top bar"
        data-glass-variant={topbarPick ?? "v00"}
      >
        <button
          className="agent-topbar-hamburger"
          onClick={() => setMobileOpen(true)}
          style={{ background: "none", border: "none", cursor: "pointer", padding: 6, color: "var(--agent-text-secondary)", marginRight: 4, flexShrink: 0 }}
          aria-label="Open menu"
        >
          <List weight="regular" style={{ width: 20, height: 20 }} />
        </button>

        {/* Desktop: the ⌘K search pill + command palette. Hidden on phones,
            where the icon-and-overlay AgentMobileSearch (in the right cluster)
            takes over. */}
        <div className="hidden md:block md:max-w-[480px]" style={{ flex: 1 }}>
          <AgentGlobalSearch />
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: 6, marginLeft: "auto", paddingLeft: 12 }}>
          {/* Mobile search — a single icon that opens the full-bar field + drop
              (Ellis). Desktop uses the pill above instead. */}
          <AgentMobileSearch className="md:!hidden" />
          {/* Personal All/Mine view toggle — desktop only (won't fit the mobile top
              bar; the same control lives in the mobile menu below). Shown only to
              users allowed to see all files. */}
          {canToggleViewAll && (
            <div className="hidden md:block" style={{ marginRight: 2 }}>
              <ViewModeToggle initialMode={fileViewMode} />
            </div>
          )}
          <button
            onClick={handleRefresh}
            disabled={refreshing}
            title="Refresh data"
            style={{
              // No inline background — it would beat .agent-hover-ctl's hover.
              display: "inline-flex", alignItems: "center", gap: 5,
              border: "none", cursor: refreshing ? "default" : "pointer",
              color: "var(--agent-text-muted)", fontSize: 11,
              padding: "4px 8px", borderRadius: 6,
              whiteSpace: "nowrap", flexShrink: 0,
            }}
            className="agent-hover-ctl"
          >
            <span style={{ display: "inline-flex", animation: refreshing ? "agent-spin 700ms linear infinite" : undefined }}>
              <ArrowsClockwise size={13} />
            </span>
            {/* suppressHydrationWarning: wall-clock text — the minute can
                tick between server render and hydration; cosmetic diff,
                not a bug. Caused intermittent full-tree hydration errors. */}
            <span suppressHydrationWarning>{`As of ${formatAgentTime(refreshedAt)}`}</span>
          </button>
          <div className="hidden md:block"><ThemeModeToggle initialMode={themeMode} /></div>
          {/* Design Lab — per-card glass picker, limited to the allowlist so it
              doesn't clutter the topbar for real agents. */}
          {session.user.email && DESIGN_LAB_EMAILS.has(session.user.email) && (
            <div className="hidden md:block"><DesignLabToggle /></div>
          )}
          <AgentBell initialClearedAt={agentBellClearedAt} />
          <div className="hidden md:block"><UserDropdown session={session} role={role} userName={displayName} userImage={userImage} isBusinessOwner={showClientsNav} isBusinessMember={isBusinessMember} /></div>
        </div>
      </header>

      {/* Left-edge swipe-to-open strip (mobile only; CSS hides it on desktop). */}
      {!mobileOpen && (
        <div
          className="agent-edge-swipe"
          aria-hidden
          onTouchStart={(e) => { edgeSwipeStart.current = e.touches[0].clientX; }}
          onTouchMove={(e) => {
            if (edgeSwipeStart.current == null) return;
            if (e.touches[0].clientX - edgeSwipeStart.current > 36) { setMobileOpen(true); edgeSwipeStart.current = null; }
          }}
          onTouchEnd={() => { edgeSwipeStart.current = null; }}
        />
      )}

      {/* Mobile backdrop */}
      {mobileOpen && (
        <div className="agent-mobile-backdrop" onClick={() => setMobileOpen(false)} />
      )}

      {/* Sidebar — full viewport height, owns the left column */}
      <aside
        className={`agent-glass agent-sidebar-mobile agent-sidebar-height${mobileOpen ? " agent-sidebar-mobile-open" : ""}${sidebarPick ? " " + classFor(sidebarPick) : ""}`}
        data-glass-id="nav-sidebar"
        data-glass-label="Nav · Sidebar"
        data-glass-variant={sidebarPick}
        onTouchStart={(e) => { if (mobileOpen) sidebarSwipeStart.current = e.touches[0].clientX; }}
        onTouchMove={(e) => {
          if (sidebarSwipeStart.current == null) return;
          const dx = e.touches[0].clientX - sidebarSwipeStart.current;
          setSidebarDragX(dx < 0 ? Math.max(dx, -260) : 0);
        }}
        onTouchEnd={() => {
          if (sidebarDragX != null && sidebarDragX < -70) setMobileOpen(false);
          sidebarSwipeStart.current = null;
          setSidebarDragX(null);
        }}
        style={{
          width: 220, flexShrink: 0, display: "flex", flexDirection: "column",
          position: "fixed", left: 0, overflowY: "auto",
          borderRadius: 0, borderTop: "none", borderBottom: "none", borderLeft: "none",
          borderRight: "0.5px solid var(--agent-glass-border)",
          zIndex: 100,
          ...(sidebarDragX != null ? { transition: "none", "--agent-sidebar-drag": `${sidebarDragX}px` } : {}),
        }}
      >
        {/* Brand */}
        <div className="agent-sidebar-brand" style={{ padding: "16px 20px 14px", borderBottom: "0.5px solid var(--agent-border-subtle)" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <BrandMark size={32} />
            <div className="agent-sidebar-brand-text" style={{ minWidth: 0, flex: 1 }}>
              <p style={{ margin: 0, fontSize: 13, fontWeight: 600, color: "var(--agent-text-primary)", lineHeight: 1.2 }}>
                Sales Progressor
              </p>
              {session.user.firmName && (
                <p style={{ margin: 0, fontSize: 11, color: "var(--agent-text-muted)", marginTop: 1, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                  {session.user.firmName}
                </p>
              )}
            </div>
            <button
              className="agent-sidebar-close"
              onClick={() => setMobileOpen(false)}
              style={{ background: "none", border: "none", cursor: "pointer", padding: 4, color: "var(--agent-text-muted)" }}
              aria-label="Close menu"
            >
              <X weight="regular" style={{ width: 16, height: 16 }} />
            </button>
          </div>
        </div>

        {/* Nav */}
        <nav className="agent-sidebar-nav" style={{ flex: 1, padding: "12px 12px", display: "flex", flexDirection: "column", gap: 2 }}>
          {/* Migrate sale — allowlisted agencies only (ships dark). Sits directly
              above the New sale CTA and reuses its styling + hover states.
              Hidden from the nav via SHOW_MIGRATE_SALE_NAV (founder, 2026-11-06). */}
          {SHOW_MIGRATE_SALE_NAV && canMigrateSale && (() => {
            const isMigrate = pathname.startsWith("/agent/transactions/migrate");
            return (
              <Link
                href="/agent/transactions/migrate"
                prefetch={true}
                onClick={() => setMobileOpen(false)}
                className={`agent-newsale-cta${isMigrate ? " is-active" : ""}`}
                title="Migrate a sale"
              >
                <span className="agent-newsale-badge" aria-hidden>
                  <ArrowsClockwise size={14} weight="bold" color="#fff" />
                </span>
                <span className="agent-newsale-label">Migrate sale</span>
              </Link>
            );
          })()}
          {/* New sale CTA */}
          {(() => {
            // Hide it for a team member before the business has any clients — the
            // blank form has nothing to attach a sale to and just bounces to the hub
            // (P1). Owners (showClientsNav) start on the Clients screen, never a dead
            // end, so they always keep the CTA.
            if (isBusinessMember && !showClientsNav && !businessMemberHasClients) return null;
            const isNewSale = pathname.startsWith("/agent/transactions/new");
            // Everyone (incl. a progression-business owner) goes straight to the
            // new-sale form. The form now carries the "which client is this sale
            // for?" picker, so a progressor no longer needs to start on the Clients
            // screen; an owner with no clients yet is still redirected there by the
            // form's own server guard.
            const newSaleHref = "/agent/transactions/new";
            return (
              <Link
                href={newSaleHref}
                // Instant-clicks slice (2026-09-18): full prefetch so the
                // new-sale form is already loaded when clicked.
                prefetch={true}
                onClick={() => setMobileOpen(false)}
                className={`agent-newsale-cta${isNewSale ? " is-active" : ""}${newSalePick ? " " + classFor(newSalePick) : ""}`}
                title="New sale"
                data-glass-id="nav-newsale"
                data-glass-label="Nav · New sale"
                data-glass-variant={newSalePick ?? "v00"}
              >
                <span className="agent-newsale-badge" aria-hidden>
                  <Plus size={14} weight="bold" color="#fff" />
                </span>
                <span className="agent-newsale-label">New sale</span>
              </Link>
            );
          })()}

          {/* Main nav group — Elevra interaction model (hover chevron,
              sliding coral spotlight active pill). See AgentNavRail. */}
          <AgentNavRail items={navGroups.main} pathname={pathname} onNavigate={() => setMobileOpen(false)} />

          {/* Divider */}
          <div style={{ height: "0.5px", background: "var(--agent-border-subtle)", margin: "6px 0" }} />

          {/* Secondary nav group */}
          <AgentNavRail items={navGroups.secondary} pathname={pathname} onNavigate={() => setMobileOpen(false)} />

          {/* Recently viewed — hidden in the tablet icon rail (address text is
              the whole point; five identical clock icons would be noise). */}
          {recentlyViewed.length > 0 && (
            <div className="agent-nav-recents" style={{ display: "flex", flexDirection: "column", gap: 2 }}>
              <div style={{ height: "0.5px", background: "var(--agent-border-subtle)", margin: "6px 0" }} />
              <p style={{ margin: "0 0 4px 4px", fontSize: 10, fontWeight: 600, letterSpacing: "0.08em", textTransform: "uppercase", color: "var(--agent-text-muted)" }}>
                Recently viewed
              </p>
              {recentlyViewed.map((entry) => {
                const isActive = pathname.startsWith(`/agent/transactions/${entry.id}`);
                return (
                  <Link
                    key={entry.id}
                    href={`/agent/transactions/${entry.id}`}
                    // Instant-clicks slice (2026-09-18): hovering a recent
                    // file fully prefetches it, so the click lands loaded.
                    unstable_dynamicOnHover
                    onClick={() => setMobileOpen(false)}
                    className={`agent-nav-item${isActive ? " agent-nav-item-active" : ""}`}
                  >
                    <ClockCounterClockwise weight="regular" style={{ width: 15, height: 15, flexShrink: 0, opacity: 0.6 }} />
                    <span style={{ fontSize: 12, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                      {entry.address}
                    </span>
                  </Link>
                );
              })}
            </div>
          )}
        </nav>

        {/* Night mode toggle — mobile only */}
        <div className="md:hidden" style={{
          borderTop: "0.5px solid var(--agent-border-subtle)",
          padding: "10px 20px",
          flexShrink: 0,
        }}>
          <button
            onClick={() => setDark(!isDark)}
            style={{
              display: "flex", alignItems: "center", width: "100%",
              background: "none", border: "none", cursor: "pointer",
              padding: 0, gap: 10,
            }}
            aria-label={isDark ? "Switch to light mode" : "Switch to dark mode"}
            aria-pressed={isDark}
          >
            <Moon
              weight={isDark ? "fill" : "regular"}
              style={{
                width: 16, height: 16, flexShrink: 0,
                color: isDark ? "var(--agent-coral)" : "var(--agent-text-muted)",
                transition: "color 200ms",
              }}
            />
            <div style={{ flex: 1, textAlign: "left" }}>
              <span style={{ fontSize: 13, color: isDark ? "var(--agent-text-primary)" : "var(--agent-text-secondary)", fontWeight: 500 }}>
                Dark mode
              </span>
            </div>
            {/* Pill toggle */}
            <div style={{
              width: 36, height: 20, borderRadius: 10, flexShrink: 0,
              background: isDark ? "var(--agent-coral-deep)" : "var(--agent-border-strong)",
              position: "relative",
              transition: "background 200ms",
            }}>
              <div style={{
                position: "absolute",
                top: 3, left: isDark ? 19 : 3,
                width: 14, height: 14, borderRadius: "50%",
                background: "#fff",
                transition: "left 200ms",
                boxShadow: "0 1px 3px rgba(0,0,0,0.25)",
              }} />
            </div>
          </button>
        </div>

        {/* User identity + actions — mobile sidebar bottom only */}
        <div className="md:hidden" style={{
          borderTop: "0.5px solid var(--agent-border-subtle)",
          padding: "14px 20px 16px",
          flexShrink: 0,
        }}>
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <UserAvatar user={{ name: displayName, image: userImage }} size={26} />
            <div style={{ minWidth: 0, flex: 1 }}>
              <p style={{ margin: 0, fontSize: 13, fontWeight: 500, color: "var(--agent-text-primary)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                {displayName}
              </p>
              <p style={{ margin: 0, fontSize: 11, color: "var(--agent-text-muted)", marginTop: 1 }}>
                {ROLE_LABEL[role]}
              </p>
            </div>
          </div>
          {canToggleViewAll && (
            <div style={{ marginTop: 12 }}>
              <ViewModeToggle initialMode={fileViewMode} fullWidth />
            </div>
          )}
          <div style={{ marginTop: 10, display: "flex", gap: 8 }}>
            <Link
              href={isBusinessMember ? "/agent/settings/profile" : "/agent/account/profile"}
              onClick={() => setMobileOpen(false)}
              className="agent-hover-row"
              style={{
                flex: 1, display: "flex", alignItems: "center", justifyContent: "center",
                gap: 6, padding: "7px 10px", borderRadius: 8,
                // Match the nav-rail items above (13px label + 17px icon) so the
                // Settings/Account item doesn't read smaller than them (critique #299).
                textDecoration: "none", fontSize: "var(--agent-text-body-sm)", color: "var(--agent-text-secondary)",
                transition: "background 150ms",
              }}
            >
              <GearSix weight="regular" style={{ width: 17, height: 17, flexShrink: 0 }} />
              {isBusinessMember ? "Settings" : "Account"}
            </Link>
            <button
              onClick={() => signOut({ callbackUrl: "/login" })}
              className="agent-hover-row"
              style={{
                flex: 1, display: "flex", alignItems: "center", justifyContent: "center",
                gap: 6, padding: "7px 10px", borderRadius: 8,
                background: "none", border: "none", cursor: "pointer",
                fontSize: "var(--agent-text-body-sm)", color: "var(--agent-text-secondary)",
                transition: "background 150ms",
              }}
            >
              Sign out
            </button>
          </div>
        </div>
      </aside>

      {/* Records the last non-settings page, so the settings Back link can return
          here instead of always the hub (critique #187). */}
      <AppPathRecorder />

      {/* Pull-to-refresh (touch mobile/tablet) — a home-screen PWA has no
          browser refresh, so drag-down-from-top reloads the page. */}
      <PullToRefresh />

      {/* Main content. Page entrance animation lives in each page (PageReveal)
          + the shared skeletons, not here — a layout-level fade would play on
          the loading skeleton and leave the real content to snap in. */}
      <main className="agent-main-content" style={{ flex: 1, minWidth: 0 }}>
        <FounderProvider value={isFounderDock}><AppDockProvider value={isFounderDock}>{children}</AppDockProvider></FounderProvider>
      </main>

      {/* App-wide quick-action dock (New note / New email) — plucked byte-for-byte
          from /dev/updates-glass and wired to the real surfaces. The single entry
          point for everyone now: the old top-right header buttons + the file-page
          "Log an update" triggers were retired in favour of this. On a file it
          opens straight onto that sale (QuickActionDock reads the route).
          FounderProvider stays (the Design Lab in LogUpdateModal gates on it). */}
      <QuickActionDock isFounder={isFounderDock} hasSales={hasSales} />

      {showWelcome && !suppressSimpleWelcome && <WelcomeModal agencyModeProfile={agencyModeProfile ?? "self_progressed"} userName={displayName} progressorName={progressorName} />}
      {!isInternalStaff && !showWelcome && <OnboardingChecklist userId={session.user.id} role={role} />}
    </div>
  );
}

// Kept for external references
export function TeamIcon({ className }: { className?: string }) {
  return <Users className={className} weight="regular" />;
}
