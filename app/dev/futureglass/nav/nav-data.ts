// nav-data.ts — the REAL TSP navigation, transcribed from buildNavGroups() in
// components/layout/AgentShell.tsx (labels, routes, Phosphor icons) so the
// prototype represents our actual app, not placeholders. Routes are recorded
// for realism/future wiring but the prototype never navigates to them.

import type { Icon } from "@phosphor-icons/react";
import {
  Gauge,
  Tray,
  ChatCircleDots,
  CalendarCheck,
  CheckSquare,
  BellSimple,
  Envelope,
  FolderOpen,
  LinkSimple,
  ChartBar,
  Sparkle,
  Buildings,
  ClockCounterClockwise,
  GearSix,
  CreditCard,
  SignOut,
  User,
  UsersThree,
  EnvelopeSimple,
  Stack,
  DeviceMobile,
  Bell,
  PlugsConnected,
  Lock,
  Target,
  House,
  ListChecks,
  FileText,
  PaperPlaneTilt,
} from "@phosphor-icons/react";

export type NavLeaf = {
  id: string;
  label: string;
  route: string;
  icon: Icon;
  badge?: number;
  dot?: boolean;
  /** Owns a contextual secondary nav — selecting it slides into contextual mode. */
  context?: string;
};

export type NavGroup = { id: string; label?: string; items: NavLeaf[]; collapsible?: boolean };

// Primary nav — the director/self-managed view (the richest realistic set).
export const NAV_GROUPS: NavGroup[] = [
  {
    id: "main",
    items: [
      { id: "hub", label: "Hub", route: "/agent/hub", icon: Gauge },
      { id: "reminders", label: "Reminders", route: "/agent/work-queue", icon: Tray, badge: 4 },
      { id: "enquiries", label: "Enquiries", route: "/agent/enquiries", icon: ChatCircleDots, badge: 2 },
      { id: "completions", label: "Completions", route: "/agent/completions", icon: CalendarCheck, badge: 1 },
      { id: "todo", label: "To-Do", route: "/agent/to-do", icon: CheckSquare, badge: 3 },
      { id: "updates", label: "Updates", route: "/agent/comms", icon: BellSimple },
      { id: "autoemails", label: "Auto emails", route: "/agent/automated-emails", icon: Envelope },
      { id: "files", label: "All Files", route: "/agent/transactions", icon: FolderOpen, context: "files" },
      { id: "chains", label: "Chains", route: "/agent/chains", icon: LinkSimple, badge: 5 },
      { id: "analytics", label: "Analytics", route: "/agent/analytics", icon: ChartBar },
    ],
  },
  {
    id: "secondary",
    collapsible: true,
    label: "More",
    items: [
      { id: "whatsnew", label: "What's new", route: "/agent/whats-new", icon: Sparkle, dot: true },
      { id: "partners", label: "Partners", route: "/agent/partners", icon: Buildings },
      { id: "settings", label: "Settings", route: "/agent/account/profile", icon: GearSix, context: "account" },
    ],
  },
];

// Recently viewed — TSP shows the last few property files (addresses) here.
export const RECENT: NavLeaf[] = [
  { id: "r1", label: "14 Maple Court", route: "/agent/transactions/r1", icon: ClockCounterClockwise },
  { id: "r2", label: "8 Harbour View", route: "/agent/transactions/r2", icon: ClockCounterClockwise },
  { id: "r3", label: "Flat 2, Elm House", route: "/agent/transactions/r3", icon: ClockCounterClockwise },
];

// ── Contextual secondary navs ───────────────────────────────────────────────
// "account" mirrors AccountLeftNav TABS; "files" mirrors a transaction file's tabs.
export type CtxDef = { id: string; title: string; groups: { label?: string; items: NavLeaf[] }[] };

export const CONTEXTS: Record<string, CtxDef> = {
  account: {
    id: "account",
    title: "Settings",
    groups: [
      {
        label: "Account",
        items: [
          { id: "profile", label: "Profile", route: "/agent/account/profile", icon: User },
          { id: "team", label: "Team", route: "/agent/account/team", icon: UsersThree },
          { id: "billing", label: "Billing", route: "/agent/account/billing", icon: CreditCard },
          { id: "notifications", label: "Notifications", route: "/agent/account/notifications", icon: Bell },
        ],
      },
      {
        label: "Email",
        items: [
          { id: "emails", label: "Emails", route: "/agent/account/emails", icon: EnvelopeSimple },
          { id: "templates", label: "Email templates", route: "/agent/account/email-templates", icon: Stack },
          { id: "chasing", label: "Automated chasing", route: "/agent/account/chasing", icon: Gauge },
        ],
      },
      {
        label: "Connected",
        items: [
          { id: "portal", label: "Client portal", route: "/agent/account/client-portal", icon: DeviceMobile },
          { id: "connections", label: "Connections", route: "/agent/account/connections", icon: PlugsConnected },
          { id: "security", label: "Security", route: "/agent/account/security", icon: Lock },
        ],
      },
    ],
  },
  files: {
    id: "files",
    title: "14 Maple Court",
    groups: [
      {
        items: [
          { id: "overview", label: "Overview", route: "#", icon: House },
          { id: "activity", label: "Activity", route: "#", icon: ListChecks },
          { id: "chain", label: "Chain", route: "#", icon: LinkSimple },
          { id: "f-reminders", label: "Reminders", route: "#", icon: Bell, badge: 2 },
          { id: "chase", label: "Chase timeline", route: "#", icon: PaperPlaneTilt },
          { id: "f-todo", label: "To-Do", route: "#", icon: CheckSquare, badge: 1 },
          { id: "documents", label: "Documents", route: "#", icon: FileText },
          { id: "f-portal", label: "Client portal", route: "#", icon: DeviceMobile },
        ],
      },
    ],
  },
};

// ── Command palette (⌘K) ────────────────────────────────────────────────────
// "Go to" quick-nav mirrors AgentGlobalSearch NAV_ITEMS; results are faked
// (prototype has no production side effects).
export const QUICK_NAV: { id: string; label: string; icon: Icon }[] = [
  { id: "hub", label: "Hub", icon: Gauge },
  { id: "reminders", label: "Reminders", icon: Tray },
  { id: "completions", label: "Completions", icon: CalendarCheck },
  { id: "files", label: "All Files", icon: FolderOpen },
  { id: "updates", label: "Updates", icon: BellSimple },
  { id: "analytics", label: "Analytics", icon: ChartBar },
];

export type SearchResult = { id: string; kind: "File" | "Client" | "Solicitor"; title: string; sub: string };
export const SEARCH_CORPUS: SearchResult[] = [
  { id: "f1", kind: "File", title: "14 Maple Court", sub: "Exchanged · completing 12 Dec" },
  { id: "f2", kind: "File", title: "8 Harbour View", sub: "Enquiries raised" },
  { id: "f3", kind: "File", title: "Flat 2, Elm House", sub: "Searches ordered" },
  { id: "c1", kind: "Client", title: "Sarah Mitchell", sub: "Buyer · 14 Maple Court" },
  { id: "c2", kind: "Client", title: "Tom Hughes", sub: "Seller · 8 Harbour View" },
  { id: "s1", kind: "Solicitor", title: "Oakfield Legal", sub: "Acting for 3 sales" },
  { id: "s2", kind: "Solicitor", title: "Bramley & Co", sub: "Acting for 2 sales" },
];

export const WORKSPACE = { name: "Sales Progressor", sub: "Agency workspace" };

// Fallback identity (overridden at runtime by the real signed-in user).
export const PROFILE_FALLBACK = { name: "Your account", email: "", role: "Director", image: "" as string };

export const CREDITS = { used: 810, total: 3100, label: "Sales this month" };
