"use client";

// nav-sections — the authoritative model for CONTEXTUAL (secondary) navigation:
// the navigable sections WITHIN a principal destination (a property file's tabs,
// the Settings tabs, the Automated-emails tabs, the Files list filters).
//
// Two sources feed the contextual rail panel, so a section list is never
// duplicated or allowed to drift from the page it describes:
//
//  1. STATIC contexts (this file's NAV_CONTEXTS) — destinations whose sections +
//     gating are fully known from the route table + the session (Settings,
//     Automated emails, the Files list filters). Resolved client-side from the
//     role; deep-linkable from anywhere in the nav.
//
//  2. PUBLISHED contexts — a page whose section set or gating is only known
//     server-side (a property file: the Chase/Messages tabs are gated on per-file
//     data) PUBLISHES its already-resolved, already-gated sections via
//     usePublishSections(). The contextual panel renders whatever the current
//     page published. The publish hook no-ops when no provider is present, so the
//     same page code is safe in Current mode.
//
// A published context wins over a static one for the same key.

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import type { Icon } from "@phosphor-icons/react";
import type { UserRole } from "@prisma/client";

export type NavSectionItem = {
  id: string;
  label: string;
  /** Deep-linkable target (route or route?query). Omit for state-only tabs. */
  href?: string;
  /** For client-state tabs with no URL: switch the section in place. A page that
   *  owns its tab state publishes this so the panel reflects + drives it without
   *  duplicating the state. (href is preferred where the page is URL-driven.) */
  onSelect?: () => void;
  Icon?: Icon;
  badge?: number;
  /** Explicit active flag (when the owner computes it); else resolved by href. */
  active?: boolean;
};
export type NavSectionGroup = { label?: string; items: NavSectionItem[] };
export type NavContext = {
  /** The owning principal destination, e.g. "/agent/transactions" or "settings". */
  key: string;
  title: string;
  /** Optional href for the title (back to the destination root). */
  titleHref?: string;
  groups: NavSectionGroup[];
};

// ── Publish/consume store (dynamic contexts) ────────────────────────────────
type Store = {
  published: Record<string, NavContext>;
  publish: (key: string, ctx: NavContext | null) => void;
};
const PageSectionsCtx = createContext<Store | null>(null);

export function PageSectionsProvider({ children }: { children: ReactNode }) {
  const [published, setPublished] = useState<Record<string, NavContext>>({});
  const publish = useCallback((key: string, ctx: NavContext | null) => {
    setPublished((prev) => {
      if (ctx === null) {
        if (!(key in prev)) return prev;
        const next = { ...prev };
        delete next[key];
        return next;
      }
      return { ...prev, [key]: ctx };
    });
  }, []);
  const value = useMemo(() => ({ published, publish }), [published, publish]);
  return <PageSectionsCtx.Provider value={value}>{children}</PageSectionsCtx.Provider>;
}

/**
 * A page calls this to hand its REAL, already-gated navigable sections to the
 * contextual rail. Safe everywhere: no-ops when no provider is mounted (Current
 * mode). Pass `null`/empty groups to publish nothing.
 */
export function usePublishSections(ctx: NavContext | null) {
  const publish = useContext(PageSectionsCtx)?.publish;
  const key = ctx?.key ?? null;
  // Serialise the contents so the effect only re-runs on a genuine change, not
  // on every render (the caller usually builds a fresh object each render).
  const sig = ctx ? JSON.stringify({ key: ctx.key, title: ctx.title, titleHref: ctx.titleHref, groups: ctx.groups.map((g) => ({ label: g.label, items: g.items.map((i) => ({ id: i.id, label: i.label, href: i.href, badge: i.badge, active: i.active })) })) }) : null;
  useEffect(() => {
    if (!publish || !key || !ctx) return;
    publish(key, ctx);
    return () => publish(key, null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [publish, key, sig]);
}

/** Read any published context for a key (the contextual panel). */
export function usePublishedContext(key: string | null): NavContext | null {
  const store = useContext(PageSectionsCtx);
  if (!store || !key) return null;
  return store.published[key] ?? null;
}

/** All currently-published contexts (the rail reads these for hover flyouts). */
export function usePublishedContexts(): Record<string, NavContext> {
  const store = useContext(PageSectionsCtx);
  return store?.published ?? EMPTY_PUBLISHED;
}
const EMPTY_PUBLISHED: Record<string, NavContext> = {};

/** True when rendered inside the Future Glass shell (its provider is mounted).
 *  Lets a page hide its in-page tab bar in favour of the contextual rail nav,
 *  while staying unchanged in Current mode (no provider → false). */
export function useInFutureGlassShell(): boolean {
  return useContext(PageSectionsCtx) !== null;
}

// ── Active-section matching ─────────────────────────────────────────────────
/** Does this section href match the current location? Handles path + query. */
export function isSectionActive(href: string, pathname: string, search: string): boolean {
  const [path, qs] = href.split("?");
  if (qs) {
    // query-based section (e.g. ?tab=problems): path must match + every param present
    if (pathname !== path) return false;
    const want = new URLSearchParams(qs);
    const have = new URLSearchParams(search);
    for (const [k, v] of want) if (have.get(k) !== v) return false;
    return true;
  }
  // route-based section: exact, or a nested child route
  return pathname === path || pathname.startsWith(path + "/");
}

// Shared gating input for the static model.
export type NavContextInput = {
  pathname: string;
  search: string;
  role: UserRole;
  email: string | null | undefined;
  isBusinessMember?: boolean;
  showClientsNav?: boolean;
  internalStaff?: boolean;
};
