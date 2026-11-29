// Shared, client-safe pieces for the Business Roadmap workspace: view-model
// types, the enum value lists (mirroring the Prisma enums), small chip
// components and pure display helpers. NO server imports live here — the
// service imports the VM types from this module, and every client component
// imports the chips/helpers, so the client bundle never pulls in businessDb or
// the metric registry. Dark Command-Centre visual system only.

import type { ReactNode } from "react";

// ─── Enum value lists (mirror prisma/schema.prisma — keep in lock-step) ───────
export const CATEGORIES = [
  "product",
  "infrastructure",
  "onboarding",
  "revenue",
  "marketing",
  "partnerships",
  "recruitment",
  "legal",
  "operations",
  "connected_intelligence",
  "crm",
  "progressor_network",
  "other",
] as const;
export type Category = (typeof CATEGORIES)[number];

export const PRIORITIES = ["low", "medium", "high", "critical"] as const;
export type Priority = (typeof PRIORITIES)[number];

export const STATUSES = ["planned", "in_progress", "blocked", "done", "cancelled"] as const;
export type Status = (typeof STATUSES)[number];

export function isCategory(v: string): v is Category {
  return (CATEGORIES as readonly string[]).includes(v);
}
export function isPriority(v: string): v is Priority {
  return (PRIORITIES as readonly string[]).includes(v);
}
export function isStatus(v: string): v is Status {
  return (STATUSES as readonly string[]).includes(v);
}

export const CATEGORY_LABEL: Record<Category, string> = {
  product: "Product",
  infrastructure: "Infrastructure",
  onboarding: "Onboarding",
  revenue: "Revenue",
  marketing: "Marketing",
  partnerships: "Partnerships",
  recruitment: "Recruitment",
  legal: "Legal",
  operations: "Operations",
  connected_intelligence: "Connected intelligence",
  crm: "CRM",
  progressor_network: "Progressor network",
  other: "Other",
};

export const STATUS_LABEL: Record<Status, string> = {
  planned: "Planned",
  in_progress: "In progress",
  blocked: "Blocked",
  done: "Done",
  cancelled: "Cancelled",
};

export const PRIORITY_LABEL: Record<Priority, string> = {
  low: "Low",
  medium: "Medium",
  high: "High",
  critical: "Critical",
};

// Status accent colour used by chips, the timeline bars and the board columns —
// one map so they never drift.
export const STATUS_HEX: Record<Status, string> = {
  planned: "#737373", // neutral-500
  in_progress: "#2563eb", // blue-600
  blocked: "#e11d48", // rose-600
  done: "#059669", // emerald-600
  cancelled: "#52525b", // zinc-600
};

// ─── View-model types (plain JSON — safe to pass server → client) ─────────────
export type SubtaskVM = {
  id: string;
  title: string;
  done: boolean;
  isMilestone: boolean;
  dueDate: string | null; // ISO
  sortOrder: number;
};

export type DependencyVM = {
  id: string; // RoadmapDependency row id
  dependsOnId: string; // prerequisite initiative id
  title: string; // prerequisite title
  status: Status; // prerequisite status
  satisfied: boolean; // prerequisite done/cancelled
};

export type ObjectiveLinkVM = {
  id: string; // ObjectiveInitiativeLink row id
  objectiveId: string;
  name: string;
};

export type ProgressVM = {
  pct: number; // 0..100
  isDataDriven: boolean;
  currentValue: number | null;
  currentLabel: string; // formatted, e.g. "£12k" or "—"
  baselineLabel: string;
  targetLabel: string;
};

export type InitiativeVM = {
  id: string;
  title: string;
  description: string | null;
  category: Category;
  priority: Priority;
  status: Status;
  startDate: string | null; // ISO
  targetDate: string | null; // ISO
  progressPct: number;
  metricKey: string | null;
  metricLabel: string | null;
  metricBaseline: number | null;
  metricTarget: number | null;
  successCriteria: string | null;
  notes: string | null;
  linkedCommandHref: string | null;
  sortOrder: number;
  subtasks: SubtaskVM[];
  dependsOn: DependencyVM[]; // prerequisites of this initiative
  objectives: ObjectiveLinkVM[];
  progress: ProgressVM;
  isBlocked: boolean; // status === blocked OR an unsatisfied prerequisite
  blockedByTitles: string[];
  overdue: boolean;
};

export type HealthVM = {
  totalActive: number;
  inProgress: number;
  blocked: number;
  overdue: number;
  dueThisMonth: number;
  completionPct: number;
  byStatus: Record<Status, number>;
  overdueList: Array<{ id: string; title: string; targetDate: string | null; status: Status }>;
  upcomingList: Array<{ id: string; title: string; targetDate: string | null; status: Status }>;
  blockedList: Array<{ id: string; title: string; blockedByTitles: string[] }>;
};

export type MetricOption = {
  key: string;
  label: string;
  unit: string;
  unitKind: string;
  availability: string; // live | manual | unavailable
};

export type ObjectiveOption = { id: string; name: string };

// Curated list of common Command-Centre pages an initiative can link to. Free
// text is still allowed in the editor — these are just one-tap suggestions.
export const COMMAND_HREF_SUGGESTIONS = [
  "/command/overview",
  "/command/money",
  "/command/revenue",
  "/command/growth",
  "/command/businesses",
  "/command/costs",
  "/command/forecasting",
  "/command/objectives",
  "/command/prospects",
  "/command/operations",
] as const;

// ─── Pure display helpers ─────────────────────────────────────────────────────
export function fmtDate(iso: string | null): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
}

export function fmtDateShort(iso: string | null): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleDateString("en-GB", { day: "numeric", month: "short" });
}

// yyyy-mm-dd for <input type="date"> from an ISO string.
export function toDateInput(iso: string | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toISOString().slice(0, 10);
}

// ─── Chips ────────────────────────────────────────────────────────────────────
function Chip({ children, hex, subtle = false }: { children: ReactNode; hex: string; subtle?: boolean }) {
  return (
    <span
      className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-medium leading-none"
      style={{
        color: hex,
        backgroundColor: subtle ? "transparent" : `${hex}1f`,
        border: `1px solid ${hex}${subtle ? "55" : "40"}`,
      }}
    >
      {children}
    </span>
  );
}

export function StatusChip({ status }: { status: Status }) {
  return <Chip hex={STATUS_HEX[status]}>{STATUS_LABEL[status]}</Chip>;
}

const PRIORITY_HEX: Record<Priority, string> = {
  low: "#737373",
  medium: "#0ea5e9", // sky-500
  high: "#f59e0b", // amber-500
  critical: "#f43f5e", // rose-500
};

export function PriorityChip({ priority }: { priority: Priority }) {
  return (
    <Chip hex={PRIORITY_HEX[priority]} subtle>
      {PRIORITY_LABEL[priority]}
    </Chip>
  );
}

export function CategoryChip({ category }: { category: Category }) {
  return <Chip hex="#a3a3a3" subtle>{CATEGORY_LABEL[category]}</Chip>;
}

// ─── Timeline range + geometry (pure; used by the server page and the Gantt) ──
export type MonthCol = { key: string; label: string; startMs: number; endMs: number };

function monthCol(year: number, monthIndex0: number): MonthCol {
  const start = Date.UTC(year, monthIndex0, 1);
  const end = Date.UTC(year, monthIndex0 + 1, 1);
  const label = new Date(start).toLocaleDateString("en-GB", { month: "short", timeZone: "UTC" });
  return {
    key: `${year}-${String(monthIndex0 + 1).padStart(2, "0")}`,
    label,
    startMs: start,
    endMs: end,
  };
}

// Parse a range token (?range=) into a window + month columns.
//   "2026"      → the 12 months of 2026 (annual)
//   "2026-Q2"   → Apr–Jun 2026 (quarter)
//   "2026-05"   → May 2026 (single month)
// Anything unrecognised falls back to the current calendar year.
export function rangeWindow(
  range: string | undefined,
  now: Date = new Date(),
): { startMs: number; endMs: number; months: MonthCol[]; label: string } {
  const r = (range ?? "").trim();
  const thisYear = now.getUTCFullYear();
  const months: MonthCol[] = [];
  let label = "";

  const mQuarter = /^(\d{4})-[qQ]([1-4])$/.exec(r);
  const mMonth = /^(\d{4})-(\d{2})$/.exec(r);
  const mYear = /^(\d{4})$/.exec(r);

  if (mQuarter) {
    const y = Number(mQuarter[1]);
    const q = Number(mQuarter[2]);
    for (let i = 0; i < 3; i++) months.push(monthCol(y, (q - 1) * 3 + i));
    label = `Q${q} ${y}`;
  } else if (mMonth) {
    const y = Number(mMonth[1]);
    const m = Number(mMonth[2]) - 1;
    months.push(monthCol(y, m));
    label = new Date(Date.UTC(y, m, 1)).toLocaleDateString("en-GB", {
      month: "long",
      year: "numeric",
      timeZone: "UTC",
    });
  } else {
    const y = mYear ? Number(mYear[1]) : thisYear;
    for (let i = 0; i < 12; i++) months.push(monthCol(y, i));
    label = `${y}`;
  }

  return {
    startMs: months[0].startMs,
    endMs: months[months.length - 1].endMs,
    months,
    label,
  };
}

export function buildRangeOptions(now: Date = new Date()): Array<{ key: string; label: string }> {
  const y = now.getUTCFullYear();
  return [
    { key: `${y}`, label: `${y}` },
    { key: `${y}-Q1`, label: "Q1" },
    { key: `${y}-Q2`, label: "Q2" },
    { key: `${y}-Q3`, label: "Q3" },
    { key: `${y}-Q4`, label: "Q4" },
    { key: `${y + 1}`, label: `${y + 1}` },
  ];
}

export function defaultRange(now: Date = new Date()): string {
  return `${now.getUTCFullYear()}`;
}

// A horizontal bar's left/width as a % of the window, clamped to it.
export function barGeometry(
  startMs: number,
  endMs: number,
  winStart: number,
  winEnd: number,
): { leftPct: number; widthPct: number; visible: boolean } {
  const span = winEnd - winStart;
  if (span <= 0) return { leftPct: 0, widthPct: 0, visible: false };
  const s = Math.max(startMs, winStart);
  const e = Math.min(endMs, winEnd);
  if (e <= winStart || s >= winEnd) return { leftPct: 0, widthPct: 0, visible: false };
  return {
    leftPct: ((s - winStart) / span) * 100,
    widthPct: Math.max(1.5, ((e - s) / span) * 100),
    visible: true,
  };
}

// A single point (a milestone / a bare target date) as a % of the window.
export function pointPct(ms: number, winStart: number, winEnd: number): number | null {
  const span = winEnd - winStart;
  if (span <= 0 || ms < winStart || ms > winEnd) return null;
  return ((ms - winStart) / span) * 100;
}

// ─── Progress bar + label ────────────────────────────────────────────────────
export function ProgressBar({ initiative }: { initiative: InitiativeVM }) {
  const { progress, status } = initiative;
  const hex = STATUS_HEX[status];
  return (
    <div className="flex items-center gap-2">
      <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-neutral-800">
        <div
          className="h-full rounded-full"
          style={{ width: `${progress.pct}%`, backgroundColor: hex }}
        />
      </div>
      <span className="w-9 shrink-0 text-right text-[11px] tabular-nums text-neutral-400">
        {progress.pct}%
      </span>
    </div>
  );
}

export function ProgressDetail({ initiative }: { initiative: InitiativeVM }) {
  const { progress, metricLabel } = initiative;
  if (progress.isDataDriven) {
    return (
      <span className="text-[11px] text-neutral-500">
        {metricLabel}: {progress.currentLabel} / {progress.targetLabel}
      </span>
    );
  }
  return <span className="text-[11px] text-neutral-600">manual</span>;
}

// ─── Form classes (local to the roadmap workspace) ────────────────────────────
export const inputCls =
  "w-full rounded-md border border-[#2e2e2e] bg-[#0a0a0a] px-3 py-2 text-[13px] text-neutral-200 placeholder:text-neutral-600 focus:border-[#2563eb] focus:outline-none";
export const labelCls =
  "block text-[11px] font-medium uppercase tracking-wide text-neutral-500 mb-1.5";
export const dateCls = `${inputCls} [color-scheme:dark]`;
export const btnPrimary =
  "inline-flex items-center justify-center gap-1.5 bg-[#2563eb] hover:bg-[#1d4ed8] disabled:opacity-50 disabled:cursor-not-allowed text-white rounded-md px-3 py-2 text-[13px] font-medium transition-colors";
export const btnSecondary =
  "inline-flex items-center justify-center gap-1.5 bg-[#1a1a1a] hover:bg-[#222] disabled:opacity-50 text-neutral-300 rounded-md px-3 py-2 text-[13px] font-medium border border-[#2e2e2e] transition-colors";
export const cardCls = "rounded-xl border border-[#262626] bg-[#111111] p-4";
