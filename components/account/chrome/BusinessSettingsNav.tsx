"use client";

// components/account/chrome/BusinessSettingsNav.tsx
//
// Left navigation for an external progression-business owner's settings area
// (the "business" variant of AccountShell). Same interaction model as the agency
// AccountLeftNav — a single AgentNavRail with the sliding coral spotlight — but
// its tabs point at /agent/settings/* (the owner-gated business area) instead of
// /agent/account/*. Team links out to the business team screen we already built.
// Owner-only; mounted by AccountShell variant="business".

import { usePathname } from "next/navigation";
import { Buildings, User, Bell, Lock, CreditCard, UsersThree, EnvelopeSimple, PlugsConnected, Gauge, DeviceMobile, Stack, Receipt } from "@phosphor-icons/react";
import { AgentNavRail, type NavRailItem } from "@/components/layout/AgentNavRail";
import { SettingsBackLink } from "@/components/agent/SettingsBackLink";
import { appointmentTabs, type AppointmentAccess } from "@/lib/agent/account-nav";

// Render order = display order. Mirrors the agency AccountLeftNav order (settings
// consolidation, D6): the business-identity tab first, then account basics
// (Billing / Profile / Team), then the client-comms tabs (Emails / Automated
// chasing / Client portal), then personal preferences. Client portal is the
// business-wide portal default — owner-only, so it stays out of MEMBER_HREFS.
const ITEMS: NavRailItem[] = [
  { href: "/agent/settings/business", label: "Business", Icon: Buildings },
  { href: "/agent/settings/invoices", label: "Invoices", Icon: Receipt },
  { href: "/agent/settings/billing", label: "Billing", Icon: CreditCard },
  { href: "/agent/settings/profile", label: "Profile", Icon: User },
  { href: "/agent/team", label: "Team", Icon: UsersThree },
  { href: "/agent/settings/emails", label: "Emails", Icon: EnvelopeSimple },
  { href: "/agent/settings/email-templates", label: "Email templates", Icon: Stack },
  { href: "/agent/settings/chases", label: "Automated chasing", Icon: Gauge },
  { href: "/agent/settings/client-portal", label: "Client portal", Icon: DeviceMobile },
  { href: "/agent/settings/notifications", label: "Notifications", Icon: Bell },
  { href: "/agent/settings/connections", label: "Connections", Icon: PlugsConnected },
  { href: "/agent/settings/security", label: "Security", Icon: Lock },
];

// A team member (non-owner) only manages themselves — the business-level tabs
// (Business, Emails, Team, Billing) are owner-only and the pages 404 for them, so
// we hide those tabs rather than show links that dead-end.
const MEMBER_HREFS = new Set([
  "/agent/settings/profile",
  // Templates are visible to members too — they manage their own personal ones
  // (the company option is owner-gated inside the editor + server-side).
  "/agent/settings/email-templates",
  "/agent/settings/connections",
  "/agent/settings/notifications",
  "/agent/settings/security",
]);

export function BusinessSettingsNav({ isOwner = true, onNavigate, appointmentAccess }: {
  isOwner?: boolean; onNavigate?: () => void; appointmentAccess?: AppointmentAccess;
}) {
  const pathname = usePathname();
  const items = ITEMS.filter((i) => isOwner || MEMBER_HREFS.has(i.href));
  items.splice(items.findIndex((i) => i.href.endsWith("/connections")), 0,
    ...appointmentTabs("/agent/settings", appointmentAccess && {
      ...appointmentAccess, manages: isOwner && appointmentAccess.manages,
    }));
  return (
    <nav aria-label="Business settings navigation">
      <AgentNavRail items={items} pathname={pathname} onNavigate={onNavigate} />

      {/* A consistent way back out of settings, below the last tab (critique #183).
          Returns to the page you came from, falling back to the hub (critique #187). */}
      <SettingsBackLink label="Back to progression" className="bsn-back" arrowClassName="bsn-back-arrow" arrowSize={15} onNavigate={onNavigate} />

      {/* Always-available way to read the terms and policies the business agreed
          to. Opens in a new tab so it doesn't drop them out of settings. */}
      <a href="/legal" target="_blank" rel="noopener noreferrer" className="bsn-legal" onClick={onNavigate}>
        Terms &amp; policies
      </a>

      <style>{`
        .bsn-back {
          display: flex; align-items: center; gap: 9px;
          margin-top: 8px; padding: 10px 12px;
          border-top: 0.5px solid rgba(0,0,0,0.07);
          font-size: 13px; font-weight: 600; color: #6b7280;
          text-decoration: none;
          transition: color 150ms ease;
        }
        .bsn-back:hover, .bsn-back:focus-visible { color: #111827; outline: none; }
        .bsn-back-arrow { transition: transform 200ms cubic-bezier(0.22,1,0.36,1); flex-shrink: 0; }
        .bsn-back:hover .bsn-back-arrow, .bsn-back:focus-visible .bsn-back-arrow { transform: translateX(-3px); }
        .bsn-legal {
          display: block; padding: 8px 12px; font-size: 12px; color: #9ca3af;
          text-decoration: none; transition: color 150ms ease;
        }
        .bsn-legal:hover, .bsn-legal:focus-visible { color: #6b7280; outline: none; text-decoration: underline; }
      `}</style>
    </nav>
  );
}
