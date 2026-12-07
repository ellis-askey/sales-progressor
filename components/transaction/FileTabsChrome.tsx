"use client";

// FileTabsChrome — the client shell for the file-detail surface.
//
// 2026-09-20 perf (Layer 1): replaces PropertyFileTabs. The old component held
// EVERY tab's server-rendered panel as children and toggled visibility with
// opacity, which meant opening a file rendered (and DB-fetched) all ~9 tabs at
// once. Tabs are now real route segments under the file's layout, so only the
// active tab's panel is ever rendered. This component is just the chrome: the
// sticky tab bar (now links to the tab segments), the responsive sidebar, and
// the providers the panels expect.
//
// TabContext.setActiveTab is re-implemented here as a route navigation, so the
// ~10 existing call sites that switch tabs programmatically (Overview widgets,
// the milestone strip, the file-setup checklist, the demo tour, ...) keep
// working unchanged — they just drive the URL now.

import { useState, useRef, useEffect, useCallback } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { withFrom } from "@/lib/agent/back-nav";
import { ChevronDown, ChevronLeft, ChevronRight } from "@/components/icons/lu";
import { House, ListChecks, Bell, CheckSquare, Pulse, FileText, PaperPlaneTilt, ChatCircle, WhatsappLogo, LinkSimple, ClipboardText, DeviceMobile } from "@/components/icons/ph-ssr";
import type { Icon } from "@/components/icons/ph";
import { TabContext } from "./TabContext";
import { TabBadgeContext, type TabBadgeUpdater } from "./TabBadgeContext";
import { useTabIndicator } from "@/lib/agent/use-tab-indicator";
import { CountBadge } from "@/components/ui/CountBadge";
import { usePublishSections, useInFutureGlassShell } from "@/lib/agent/nav-sections";
import type { Icon as PhIcon } from "@phosphor-icons/react";

const TAB_ICONS: Record<string, Icon> = {
  house: House,
  setup: ClipboardText,
  steps: ListChecks,
  chain: LinkSimple,
  bell: Bell,
  todo: CheckSquare,
  activity: Pulse,
  documents: FileText,
  chase: PaperPlaneTilt,
  messages: ChatCircle,
  whatsapp: WhatsappLogo,
  portal: DeviceMobile,
};

type Tab = { key: string; label: string; badge?: number; icon?: string };

type Props = {
  tabs: Tab[];
  children: React.ReactNode;
  sidebar: React.ReactNode;
  // Base path of the file, e.g. /agent/transactions/abc123. The Overview tab is
  // the base itself; every other tab is `${basePath}/${key}`.
  basePath: string;
  heroConnected?: boolean;
  rightSlot?: React.ReactNode;
  beforeContent?: React.ReactNode;
  tourSlot?: React.ReactNode;
};

// The tab key that corresponds to the base (index) route.
const OVERVIEW_KEY = "overview";

// Tab-switch timing (ij13f6, Ellis-only badge). Stamp the click moment; the
// destination's TabEnter reads it on mount to report click→content-painted ms.
function markNavStart() {
  if (typeof window !== "undefined") {
    (window as unknown as { __tspTabNavStart?: number }).__tspTabNavStart = performance.now();
  }
}

function hrefFor(basePath: string, key: string) {
  return key === OVERVIEW_KEY ? basePath : `${basePath}/${key}`;
}

// Module-scoped: persists across SPA navigations for the browser session
let _sessionSidebarOpen = false;

export function FileTabsChrome({ tabs, children, sidebar, basePath, heroConnected, rightSlot, beforeContent, tourSlot }: Props) {
  const router = useRouter();
  const pathname = usePathname();
  // Preserve the ?from= origin marker across in-file tab switches so the hero's
  // context-aware Back still points where the user came from after they've
  // clicked around the file's tabs.
  const fromParam = useSearchParams().get("from");
  const tabHref = (key: string) => {
    const base = hrefFor(basePath, key);
    return fromParam ? withFrom(base, fromParam) : base;
  };

  // Active tab from the URL: the trailing segment after basePath, or Overview
  // when we're at the base itself.
  const active = (() => {
    if (!pathname || pathname === basePath) return OVERVIEW_KEY;
    const rest = pathname.startsWith(basePath + "/") ? pathname.slice(basePath.length + 1) : "";
    const seg = rest.split("/")[0];
    return tabs.some((t) => t.key === seg) ? seg : OVERVIEW_KEY;
  })();

  // setActiveTab now drives the URL. Kept on the same context key so every
  // existing caller (widgets, strip, demo tour) works without changes.
  const setActiveTab = useCallback(
    (key: string) => {
      const target = tabs.find((t) => t.key === key) ? key : OVERVIEW_KEY;
      markNavStart();
      router.push(tabHref(target), { scroll: false });
    },
    [router, basePath, tabs, fromParam],
  );

  // ── Tab prefetch (perf: instant, skeleton-free tab switches) ───────────────
  // The tab links use prefetch={true} (below). Each tab is a dynamic route
  // segment with a 300s client-cache window (unstable_dynamicStaleTime), so
  // Next prefetches the full payload — DATA included, not just the loading
  // skeleton — when a link is in the viewport, and reuses it instantly for 5
  // minutes. This replaces the old prefetch={false} + manual router.prefetch
  // warm sweep: that only warmed the loading boundary (measured: tab switches
  // still cost 2.6-5.9s server round-trips on prod), because router.prefetch
  // doesn't fetch dynamic content. The original "9 queries on open" worry no
  // longer applies — the route-split made each tab its own light request and
  // the trunk/tab queries are single-digit-ms co-located (Contact is 339 rows,
  // its scan 2ms), so prefetching all tabs on open is cheap and warms the
  // serverless functions too.

  // Live badge overrides — a mounted panel can still bump its own count after an
  // action (e.g. dismissing a reminder). Seeded from the server-provided counts.
  const [badgeOverrides, setBadgeOverrides] = useState<Record<string, number>>({});
  const updateBadge = useCallback<TabBadgeUpdater>((key, count) => {
    setBadgeOverrides((prev) => (prev[key] === count ? prev : { ...prev, [key]: count }));
  }, []);
  const badgeFor = (t: Tab) => badgeOverrides[t.key] ?? t.badge ?? 0;

  // In the Future Glass shell, the contextual rail navigation replaces this
  // horizontal tab bar (desktop) — so we hide the bar there to avoid duplicating
  // the same section navigation. Current mode (no FG provider) is unchanged, and
  // mobile keeps the bar (the rail is a drawer, no hover flyout). The CSS gates
  // the hide to desktop via @media; here we just flag it.
  const inFg = useInFutureGlassShell();

  // Publish this file's REAL, already-gated tabs to the Future Glass contextual
  // rail, so it can offer direct navigation to any section (Documents, Chase, …)
  // without duplicating the gating (chase/messages are gated server-side in the
  // file layout, so the rail must use exactly this already-filtered list). No-ops
  // when no provider is mounted (Current mode) — the call is always safe.
  usePublishSections({
    key: "file",
    title: "Property file",
    titleHref: basePath,
    groups: [{
      items: tabs.map((t) => ({
        id: t.key,
        label: t.label,
        href: tabHref(t.key),
        Icon: t.icon ? (TAB_ICONS[t.icon] as unknown as PhIcon) : undefined,
        badge: badgeFor(t) || undefined,
        active: t.key === active,
      })),
    }],
  });

  const [sidebarOpen, setSidebarOpen] = useState(_sessionSidebarOpen);
  const tabBarRef = useRef<HTMLDivElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);

  // One-time discovery glow on the Client-portal tab (it's last, easy to miss).
  // Glows until the agent opens it once, then never again. Default false avoids
  // an SSR flash; the effect turns it on only when not yet seen. Critique 2026-10-02.
  const [portalGlow, setPortalGlow] = useState(false);
  useEffect(() => {
    try { if (localStorage.getItem("tsp_clientportal_seen") !== "1") setPortalGlow(true); } catch { /* storage blocked */ }
  }, []);
  useEffect(() => {
    if (active === "client-portal" && portalGlow) {
      try { localStorage.setItem("tsp_clientportal_seen", "1"); } catch { /* storage blocked */ }
      setPortalGlow(false);
    }
  }, [active, portalGlow]);

  const activeIdx = tabs.findIndex((t) => t.key === active);
  const { btnRefs, ind } = useTabIndicator(activeIdx);
  const prefersReducedMotion = typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  // Tab-bar overflow affordance (fades + chevrons when tabs overflow).
  const [tabFade, setTabFade] = useState<"none" | "left" | "right" | "both">("none");
  const updateTabFade = useCallback(() => {
    const el = scrollRef.current;
    if (!el) return;
    const left = el.scrollLeft > 4;
    const right = el.scrollLeft + el.clientWidth < el.scrollWidth - 4;
    setTabFade(left && right ? "both" : left ? "left" : right ? "right" : "none");
  }, []);
  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    updateTabFade();
    el.addEventListener("scroll", updateTabFade, { passive: true });
    const ro = new ResizeObserver(updateTabFade);
    ro.observe(el);
    return () => {
      el.removeEventListener("scroll", updateTabFade);
      ro.disconnect();
    };
  }, [updateTabFade]);

  function toggleSidebar() {
    const next = !sidebarOpen;
    _sessionSidebarOpen = next;
    setSidebarOpen(next);
  }

  useEffect(() => {
    const onScroll = () => {
      const scrollY = window.scrollY;
      const t = Math.min(scrollY / 40, 1);
      const blur = 20 + t * 12;
      const el = tabBarRef.current;
      if (!el) return;
      el.style.setProperty("--tab-bar-blur", `${blur}px`);

      if (heroConnected) {
        const stuck = el.getBoundingClientRect().top <= 0;
        if (!stuck) {
          el.classList.remove("glass-nav");
          el.style.background = "transparent";
          el.style.backdropFilter = "";
          el.style.setProperty("-webkit-backdrop-filter", "");
          el.style.border = "none";
          el.style.borderRadius = "0";
          el.style.overflow = "visible";
          el.style.boxShadow = "none";
        } else {
          el.classList.add("glass-nav");
          el.style.background = "";
          el.style.backdropFilter = "";
          el.style.setProperty("-webkit-backdrop-filter", "");
          el.style.border = "";
          el.style.borderRadius = "";
          el.style.overflow = "";
          el.style.boxShadow = "";
        }
      }
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    onScroll();
    return () => window.removeEventListener("scroll", onScroll);
  }, [heroConnected]);

  useEffect(() => {
    const el = scrollRef.current?.querySelector('[data-active="true"]') as HTMLElement | null;
    el?.scrollIntoView({ behavior: "smooth", block: "nearest", inline: "nearest" });
  }, [active]);

  return (
    <TabContext.Provider value={{ setActiveTab }}>
      <TabBadgeContext.Provider value={updateBadge}>
        <div ref={tabBarRef} data-fg-hide-tabs={inFg ? "true" : undefined} className={`sticky top-[calc(var(--agent-topbar-height)_+_6px)] z-20${heroConnected ? "" : " glass-nav"}`}>
          <div
            className={heroConnected ? "" : "px-4 md:px-8"}
            style={{ display: "flex", alignItems: "center", gap: 12 }}
          >
            <div style={{ position: "relative", flex: 1, minWidth: 0 }}>
            {(tabFade === "left" || tabFade === "both") && (
              <button
                type="button"
                onClick={() => scrollRef.current?.scrollBy({ left: -240, behavior: "smooth" })}
                className="agent-tab-scroll-btn agent-tab-scroll-left"
                aria-label="Scroll tabs left"
              >
                <ChevronLeft size={14} />
              </button>
            )}
            {(tabFade === "right" || tabFade === "both") && (
              <button
                type="button"
                onClick={() => scrollRef.current?.scrollBy({ left: 240, behavior: "smooth" })}
                className="agent-tab-scroll-btn agent-tab-scroll-right"
                aria-label="Scroll tabs right"
              >
                <ChevronRight size={14} />
              </button>
            )}
            <div
              ref={scrollRef}
              data-fade={tabFade === "none" ? undefined : tabFade}
              className="agent-tab-bar overflow-x-auto scrollbar-hide"
            >
              {/* Sliding underline indicator */}
              {ind && (
                <div
                  aria-hidden
                  style={{
                    position: "absolute",
                    bottom: 0,
                    left: ind.left,
                    width: ind.width,
                    height: 2,
                    background: "var(--agent-coral)",
                    borderRadius: "1px 1px 0 0",
                    transition: prefersReducedMotion ? "none" : "left 200ms ease, width 200ms ease",
                    pointerEvents: "none",
                  }}
                />
              )}
              {tabs.map((tab, i) => {
                const isActive = active === tab.key;
                const badgeCount = badgeFor(tab);
                const TabIcon = tab.icon ? TAB_ICONS[tab.icon] : undefined;
                return (
                  <Link
                    key={tab.key}
                    href={tabHref(tab.key)}
                    prefetch={true}
                    scroll={false}
                    onClick={markNavStart}
                    ref={(el) => { btnRefs.current[i] = el as unknown as HTMLButtonElement | null; }}
                    data-active={isActive ? "true" : undefined}
                    aria-selected={isActive}
                    aria-current={isActive ? "page" : undefined}
                    className={`agent-tab flex-shrink-0${tab.key === "client-portal" && portalGlow && !isActive ? " agent-tab-glow" : ""}`}
                  >
                    {TabIcon && <TabIcon size={15} weight={isActive ? "fill" : "regular"} aria-hidden />}
                    {tab.label}
                    {badgeCount > 0 && (
                      <CountBadge count={badgeCount} tone="accent" soft={!isActive} />
                    )}
                  </Link>
                );
              })}
            </div>
            </div>
            {rightSlot && (
              <div style={{ flexShrink: 0, paddingRight: heroConnected ? 12 : 0 }}>
                {rightSlot}
              </div>
            )}
          </div>
        </div>

        {/* Zone 4 - always-visible full-width slot (milestone journey strip). */}
        {beforeContent && (
          <div style={{ marginTop: 12, marginBottom: 4 }}>
            {beforeContent}
          </div>
        )}

        {/* Mobile/tablet collapsible sidebar — hidden once the fixed sidebar
            takes over at xl. The Steps/Activity AND Chain tabs suppress it
            entirely: each carries its own right-hand column instead of the
            Sale-health card (milestones/page.tsx, chain/page.tsx), so this
            accordion header would be an empty affordance there. */}
        {active !== "milestones" && active !== "chain" && (
          <div className="lg:hidden border-b border-white/20">
            <button
              onClick={toggleSidebar}
              aria-expanded={sidebarOpen}
              className={`agent-hover-ctl flex w-full items-center justify-between ${heroConnected ? "" : "px-4 "}py-3 text-sm font-medium text-slate-900/60 hover:text-slate-900/80 transition-colors`}
            >
              <span>File details</span>
              <ChevronDown
                className={`w-4 h-4 transition-transform duration-200 ${sidebarOpen ? "rotate-180" : ""}`}
              />
            </button>
            <div className={[
              !heroConnected ? "px-4" : "",
              "pt-3 pb-3 md:pb-5 file-acc-body",
              sidebarOpen ? "" : "hidden",
            ].filter(Boolean).join(" ")}>
              {sidebar}
            </div>
          </div>
        )}

        {/* Tab content (the active route segment) + desktop sidebar. The
            Steps/Activity AND Chain tabs suppress the Sale-health sidebar so the
            tab runs full width (each owns its own right-hand column inside the
            route segment — the Activity feed/steps split, or the chain + Steps
            rail). */}
        <div className={`${heroConnected ? "" : "px-4 lg:px-8 "}pt-3 pb-5 lg:pb-7 flex flex-col lg:flex-row gap-4 lg:gap-5 lg:items-start`}>
          <div className="flex-1 min-w-0 relative">
            {children}
          </div>

          {active !== "milestones" && active !== "chain" && (
            <div id="file-sidebar" style={{ scrollMarginTop: 100 }} className="hidden lg:block w-96 xl:w-[480px] flex-shrink-0 sticky top-[53px]">
              {sidebar}
            </div>
          )}
        </div>
        {tourSlot}
      </TabBadgeContext.Provider>
    </TabContext.Provider>
  );
}
