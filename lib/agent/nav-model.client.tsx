"use client";

// nav-model.client — the client resolver for Future Glass contextual navigation
// and page context. It turns the current location + session into:
//   · resolveStaticContext(): the deep-linkable secondary sections for the pages
//     whose section set + gating are fully known from routes + role (Settings,
//     Automated emails, the Files list filters). Per-file tabs are NOT here —
//     they're PUBLISHED by the file page (per-file gating), see nav-sections.
//   · fgPageContext(): the top-bar breadcrumb + the primary contextual action.
//
// Everything resolves client-side from the real routes/queries/role — no parallel
// permission logic, no fabricated destinations.

import {
  Gauge, Tray, ChatCircleDots, CalendarCheck, CheckSquare, BellSimple, Envelope,
  FolderOpen, LinkSimple, ChartBar, Buildings, Handshake, Target, GearSix,
  CalendarBlank, ClockCounterClockwise, Warning, ChartLineUp, Stack, PlayCircle,
  CheckCircle, XCircle, ListChecks, Plus, PaperPlaneTilt, type Icon,
} from "@phosphor-icons/react";
import type { UserRole } from "@prisma/client";
import { AUTOMATED_EMAIL_LABELS, automatedEmailTabHref, cockpitEnabledForRole, resolveAutomatedEmailTab } from "./automated-email-navigation";
import { accountTabsForRole } from "./account-nav";
import { isSectionActive, type NavContext, type NavContextInput } from "./nav-sections";

// ── Static contextual contexts ──────────────────────────────────────────────
export function resolveStaticContext(input: NavContextInput): NavContext | null {
  const { pathname, search, role, internalStaff } = input;

  // Settings (Account area) — role-gated route tabs from the shared source.
  if (pathname.startsWith("/agent/account")) {
    const tabs = accountTabsForRole(role);
    if (!tabs.length) return null;
    return {
      key: "settings",
      title: "Settings",
      titleHref: tabs[0].href,
      groups: [{ items: tabs.map((t) => ({ id: t.href, label: t.label, href: t.href, Icon: t.Icon })) }],
    };
  }

  // Automated emails — ?tab= query sections. "By sale" is internal-staff only.
  if (pathname.startsWith("/agent/automated-emails")) {
    const raw = new URLSearchParams(search).get("tab");
    const showCockpit = cockpitEnabledForRole(role);
    const resolved = resolveAutomatedEmailTab(raw, showCockpit, true);
    const base = "/agent/automated-emails";
    const items = [
      ...(showCockpit ? [{ id: "sale", label: AUTOMATED_EMAIL_LABELS.sale, href: automatedEmailTabHref("sale"), Icon: Stack as Icon }] : []),
      { id: "outbox", label: AUTOMATED_EMAIL_LABELS.outbox, href: automatedEmailTabHref("outbox"), Icon: PlayCircle as Icon },
      { id: "history", label: AUTOMATED_EMAIL_LABELS.history, href: automatedEmailTabHref("history"), Icon: ClockCounterClockwise as Icon },
      { id: "problems", label: AUTOMATED_EMAIL_LABELS.problems, href: automatedEmailTabHref("problems"), Icon: Warning as Icon },
      { id: "insights", label: AUTOMATED_EMAIL_LABELS.insights, href: automatedEmailTabHref("insights"), Icon: ChartLineUp as Icon },
    ].map((i) => ({ ...i, active: i.id === resolved }));
    return { key: "autoemails", title: "Automated emails", titleHref: base, groups: [{ items }] };
  }

  // Files list — status filters (?filter=). "Active" is the canonical no-param view.
  if (pathname === "/agent/transactions") {
    const filter = new URLSearchParams(search).get("filter");
    const known = ["on_hold", "completed", "withdrawn", "all"];
    const activeStatus = filter && known.includes(filter) ? filter : "active";
    const base = "/agent/transactions";
    const items = [
      { id: "active", label: "Active", href: base, Icon: PlayCircle as Icon },
      { id: "on_hold", label: "On hold", href: `${base}?filter=on_hold`, Icon: ClockCounterClockwise as Icon },
      { id: "completed", label: "Completed", href: `${base}?filter=completed`, Icon: CheckCircle as Icon },
      { id: "withdrawn", label: "Withdrawn", href: `${base}?filter=withdrawn`, Icon: XCircle as Icon },
      { id: "all", label: "All files", href: `${base}?filter=all`, Icon: ListChecks as Icon },
    ].map((i) => ({ ...i, active: i.id === activeStatus }));
    return { key: "files", title: "Files", titleHref: base, groups: [{ items }] };
  }

  return null;
}

/** Resolve the active flag for a section, honouring an explicit flag first. */
export function sectionActive(item: { href?: string; active?: boolean }, pathname: string, search: string): boolean {
  if (typeof item.active === "boolean") return item.active;
  if (!item.href) return false;
  return isSectionActive(item.href, pathname, search);
}

/**
 * The contextual sections for a PRIMARY destination (used for the hover-reveal
 * flyout). Returns null when the destination has no navigable subsections — so
 * no empty panel is ever shown. For a property-file destination it returns the
 * file's PUBLISHED, already-gated tabs when one is open; otherwise the Files list
 * sections. Active state uses the live location only when we're actually on that
 * destination.
 */
export function contextForDestination(
  href: string,
  input: NavContextInput,
  published: Record<string, NavContext>,
): NavContext | null {
  const onDestination = input.pathname === href || input.pathname.startsWith(href + "/") || (href !== "/agent/transactions" && input.pathname.startsWith(href));
  const search = onDestination ? input.search : "";
  if (href === "/agent/clients" && onDestination && published.agency) return published.agency;
  if (href === "/agent/transactions") {
    if (published.file) return published.file; // inside a file → its real tabs
    return resolveStaticContext({ ...input, pathname: "/agent/transactions", search: input.pathname === "/agent/transactions" ? input.search : "" });
  }
  return resolveStaticContext({ ...input, pathname: href, search });
}

// ── Top-bar page context (breadcrumb + primary action) ──────────────────────
export type Crumb = { label: string; href?: string };
type PageDef = { match: (p: string) => boolean; crumbs: Crumb[]; action?: { label: string; href: string; Icon: Icon } };

// Central contextual primary-action registry. ONLY pages with a genuine
// route-based create action carry one; everywhere else the top bar shows no
// primary action (never a permanent, irrelevant "New sale"). Per-page actions
// that live in in-page state (Create task, Raise enquiry, Send update, …) are
// deliberately NOT faked here — they are surfaced by the page itself as it is
// redesigned, via the same publish pattern as sections. Handlers are the real
// routes; permissions are enforced at the destination.
const NEW_SALE = { label: "New sale", href: "/agent/transactions/new", Icon: Plus };
const FILES: Crumb = { label: "Files", href: "/agent/transactions" };

const PAGE_DEFS: PageDef[] = [
  { match: (p) => p === "/agent/hub", crumbs: [{ label: "Hub" }], action: NEW_SALE },
  { match: (p) => p.startsWith("/agent/transactions/new"), crumbs: [FILES, { label: "New sale" }] },
  { match: (p) => p.startsWith("/agent/transactions/migrate"), crumbs: [FILES, { label: "Migrate sale" }] },
  { match: (p) => /^\/agent\/transactions\/[^/]+/.test(p), crumbs: [FILES, { label: "Property file" }] }, // enriched in the shell (address + active tab)
  { match: (p) => p === "/agent/transactions", crumbs: [{ label: "Files" }], action: NEW_SALE },
  { match: (p) => p.startsWith("/agent/work-queue"), crumbs: [{ label: "Reminders" }] },
  { match: (p) => p.startsWith("/agent/enquiries"), crumbs: [{ label: "Enquiries" }] },
  { match: (p) => p.startsWith("/agent/completions"), crumbs: [{ label: "Completions" }] },
  { match: (p) => p.startsWith("/agent/to-do"), crumbs: [{ label: "To-Do" }] },
  { match: (p) => p.startsWith("/agent/comms"), crumbs: [{ label: "Updates" }] },
  { match: (p) => p.startsWith("/agent/automated-emails"), crumbs: [{ label: "Automated emails" }] },
  { match: (p) => p.startsWith("/agent/chains"), crumbs: [{ label: "Chains" }] },
  { match: (p) => p.startsWith("/agent/analytics"), crumbs: [{ label: "Analytics" }] },
  { match: (p) => p.startsWith("/agent/clients"), crumbs: [{ label: "Clients" }] },
  { match: (p) => p.startsWith("/agent/partners"), crumbs: [{ label: "Partners" }] },
  { match: (p) => p.startsWith("/agent/focus"), crumbs: [{ label: "Client care" }] },
  { match: (p) => p.startsWith("/agent/account"), crumbs: [{ label: "Settings" }] },
  { match: (p) => p.startsWith("/agent/settings"), crumbs: [{ label: "Settings" }] },
];

export type FgPageContext = { crumbs: Crumb[]; action?: { label: string; href: string; Icon: Icon } };

export function fgPageContext(pathname: string): FgPageContext {
  const def = PAGE_DEFS.find((d) => d.match(pathname));
  return { crumbs: def?.crumbs ?? [{ label: "Sales Progressor" }], action: def?.action };
}

/** The file id in a /agent/transactions/{id}/... path, or null. */
export function fileIdFromPath(pathname: string): string | null {
  const m = pathname.match(/^\/agent\/transactions\/([^/]+)/);
  if (!m) return null;
  const id = m[1];
  if (id === "new" || id === "migrate") return null;
  return id;
}

// Exported so the shell can build the "New sale" action icon without re-importing.
export const FG_PAGE_ICONS = { Plus, PaperPlaneTilt, Gauge, Tray, ChatCircleDots, CalendarCheck, CheckSquare, BellSimple, Envelope, FolderOpen, LinkSimple, ChartBar, Buildings, Handshake, Target, GearSix, CalendarBlank };
