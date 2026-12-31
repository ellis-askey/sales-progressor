"use client";

// components/account/chrome/AccountLeftNav.tsx
//
// Left navigation for the Account area. Kept as the Account nav component, but
// its rows now use the SAME interaction model as the agent app's main nav
// (AgentNavRail): a single sliding coral "spotlight" pill that glides to the
// active tab, hover turns the label coral and slides a chevron in from the
// right, active = filled icon + coral text. The agent-rail-* CSS is already
// imported by the Account layout, so this is reuse, not a reimplementation.
//
// Tabs are role-filtered: director sees everything; negotiators see a subset,
// and the Team tab only when their agency has no director yet (to invite one).

import { usePathname } from "next/navigation";
import type { UserRole } from "@prisma/client";
import { AgentNavRail, type NavRailItem } from "@/components/layout/AgentNavRail";
import { accountTabsForRole, type AppointmentAccess } from "@/lib/agent/account-nav";

// The tab list + role gating now live in the shared lib/agent/account-nav module,
// so the Future Glass contextual nav and this Account left nav consume ONE
// authoritative definition (no drift). The external-business Settings nav
// (BusinessSettingsNav) mirrors the same order (settings consolidation, D6).

export function AccountLeftNav({
  role,
  appointmentAccess,
  onNavigate,
}: {
  role: UserRole;
  appointmentAccess?: AppointmentAccess;
  /** Retained for callers. The Team tab now shows for every negotiator: a
   *  read-only roster when a director exists, or the "invite your director"
   *  screen when one doesn't (both resolved by the Team page itself). */
  agencyHasDirector?: boolean;
  /** Fired when a tab is clicked — used to close the mobile drawer. */
  onNavigate?: () => void;
}) {
  const pathname = usePathname();
  const items: NavRailItem[] = accountTabsForRole(role, appointmentAccess).map(({ href, label, Icon }) => ({ href, label, Icon }));

  return (
    <nav aria-label="Account navigation">
      <AgentNavRail items={items} pathname={pathname} onNavigate={onNavigate} />
    </nav>
  );
}
