// account-nav — the authoritative Account/Settings tab list, extracted so BOTH
// the Account area's own left nav (components/account/chrome/AccountLeftNav) and
// the Future Glass contextual secondary navigation consume ONE definition (no
// duplicated, drift-prone list). Role-gated: director sees everything;
// negotiators see a subset. Each page ALSO enforces its gate server-side.

import type { UserRole } from "@prisma/client";
import { CalendarBlank, VideoCamera } from "@phosphor-icons/react";
import { CreditCard, User, UsersThree, Bell, EnvelopeSimple, Lock, DeviceMobile, Gauge, PlugsConnected, Phone, ArrowsLeftRight, Stack, type Icon } from "@phosphor-icons/react";

export type AccountNavTab = { href: string; label: string; Icon: Icon; roles: UserRole[] };

// Render order = display order. Identity → client comms → personal preferences.
export const ACCOUNT_NAV_TABS: AccountNavTab[] = [
  { href: "/agent/account/billing", label: "Billing", Icon: CreditCard, roles: ["director"] },
  { href: "/agent/account/profile", label: "Profile", Icon: User, roles: ["director", "negotiator"] },
  { href: "/agent/account/team", label: "Team", Icon: UsersThree, roles: ["director", "negotiator"] },
  { href: "/agent/account/emails", label: "Emails", Icon: EnvelopeSimple, roles: ["director"] },
  { href: "/agent/account/email-templates", label: "Email templates", Icon: Stack, roles: ["director", "negotiator"] },
  { href: "/agent/account/chasing", label: "Automated chasing", Icon: Gauge, roles: ["director"] },
  { href: "/agent/account/client-portal", label: "Client portal", Icon: DeviceMobile, roles: ["director"] },
  { href: "/agent/account/welcome-call", label: "Welcome call", Icon: Phone, roles: ["director"] },
  { href: "/agent/account/notifications", label: "Notifications", Icon: Bell, roles: ["director", "negotiator"] },
  { href: "/agent/account/connections", label: "Connections", Icon: PlugsConnected, roles: ["director", "negotiator"] },
  { href: "/agent/account/connect-crm", label: "Connect your CRM", Icon: ArrowsLeftRight, roles: ["director", "negotiator"] },
  { href: "/agent/account/security", label: "Security", Icon: Lock, roles: ["director", "negotiator"] },
];

export type AppointmentAccess = { personal: boolean; manages: boolean } | null;
export function appointmentTabs(base: "/agent/account" | "/agent/settings", access?: AppointmentAccess) {
  return [
    ...(access?.manages ? [{ href: base + "/appointments", label: "Appointments", Icon: VideoCamera }] : []),
    ...(access?.personal ? [{ href: base + "/availability", label: "Availability", Icon: CalendarBlank }] : []),
  ];
}
export function accountTabsForRole(role: UserRole, access?: AppointmentAccess): AccountNavTab[] {
  const tabs = ACCOUNT_NAV_TABS.filter((t) => t.roles.includes(role));
  const index = tabs.findIndex((t) => t.href.endsWith("/connections"));
  tabs.splice(index < 0 ? tabs.length : index, 0,
    ...appointmentTabs("/agent/account", access).map((t) => ({ ...t, roles: [role] })));
  return tabs;
}
