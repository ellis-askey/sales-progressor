// topbar-data.ts — the per-page CONTEXT for the contextual top bar: the
// breadcrumb hierarchy on the left and the primary action on the right, using
// real TSP pages and terminology. The bar reads "where you are" from here; the
// centre (Dynamic-Island) activity is separate (topbar-state.ts).

import type { Icon } from "@phosphor-icons/react";
import {
  Gauge,
  FolderOpen,
  CheckSquare,
  BellSimple,
  CalendarCheck,
  ChartBar,
  LinkSimple,
  GearSix,
  Plus,
  PaperPlaneTilt,
  Export,
  CalendarPlus,
  LinkSimpleHorizontal,
  FloppyDisk,
} from "@phosphor-icons/react";

export type PageId =
  | "hub" | "file" | "tasks" | "comms" | "calendar" | "reports" | "chains" | "settings"
  // additive contexts used by the combined preview (also available in the showcase)
  | "files" | "reminders" | "enquiries" | "autoemails" | "newsale";

export type PageContext = {
  id: PageId;
  /** Breadcrumb trail, parent → child. Last is the current page/entity. */
  crumbs: string[];
  /** Short label for the page switcher. */
  short: string;
  icon: Icon;
  /** The primary contextual action for this page. */
  action: { label: string; icon: Icon; kind: "default" };
  /** An optional restrained secondary action. */
  secondary?: { label: string; icon: Icon };
};

export const PAGES: Record<PageId, PageContext> = {
  hub: {
    id: "hub",
    short: "Hub",
    icon: Gauge,
    crumbs: ["Sales Progressor", "Hub"],
    action: { label: "Add sale", icon: Plus, kind: "default" },
  },
  file: {
    id: "file",
    short: "Property file",
    icon: FolderOpen,
    crumbs: ["All Files", "14 Maple Court"],
    action: { label: "Send update", icon: PaperPlaneTilt, kind: "default" },
    secondary: { label: "Log note", icon: FloppyDisk },
  },
  tasks: {
    id: "tasks",
    short: "To-Do",
    icon: CheckSquare,
    crumbs: ["Sales Progressor", "To-Do"],
    action: { label: "Create task", icon: Plus, kind: "default" },
  },
  comms: {
    id: "comms",
    short: "Updates",
    icon: BellSimple,
    crumbs: ["Sales Progressor", "Updates"],
    action: { label: "Compose update", icon: PaperPlaneTilt, kind: "default" },
  },
  calendar: {
    id: "calendar",
    short: "Completions",
    icon: CalendarCheck,
    crumbs: ["Sales Progressor", "Completions"],
    action: { label: "Add event", icon: CalendarPlus, kind: "default" },
  },
  reports: {
    id: "reports",
    short: "Analytics",
    icon: ChartBar,
    crumbs: ["Sales Progressor", "Analytics"],
    action: { label: "Export report", icon: Export, kind: "default" },
  },
  chains: {
    id: "chains",
    short: "Chains",
    icon: LinkSimple,
    crumbs: ["Sales Progressor", "Chains"],
    action: { label: "Link property", icon: LinkSimpleHorizontal, kind: "default" },
  },
  settings: {
    id: "settings",
    short: "Settings",
    icon: GearSix,
    crumbs: ["Settings", "Profile"],
    action: { label: "Save changes", icon: FloppyDisk, kind: "default" },
  },
  files: {
    id: "files",
    short: "All Files",
    icon: FolderOpen,
    crumbs: ["Sales Progressor", "All Files"],
    action: { label: "Add sale", icon: Plus, kind: "default" },
  },
  reminders: {
    id: "reminders",
    short: "Reminders",
    icon: CheckSquare,
    crumbs: ["Sales Progressor", "Reminders"],
    action: { label: "Add reminder", icon: Plus, kind: "default" },
  },
  enquiries: {
    id: "enquiries",
    short: "Enquiries",
    icon: CheckSquare,
    crumbs: ["Sales Progressor", "Enquiries"],
    action: { label: "Raise enquiry", icon: PaperPlaneTilt, kind: "default" },
  },
  autoemails: {
    id: "autoemails",
    short: "Auto emails",
    icon: Export,
    crumbs: ["Sales Progressor", "Automated emails"],
    action: { label: "Export", icon: Export, kind: "default" },
  },
  newsale: {
    id: "newsale",
    short: "New sale",
    icon: Plus,
    crumbs: ["All Files", "New sale"],
    action: { label: "Create sale", icon: Plus, kind: "default" },
  },
};

export const PAGE_ORDER: PageId[] = ["hub", "file", "tasks", "comms", "calendar", "reports", "chains", "settings", "files", "reminders", "enquiries", "autoemails", "newsale"];
