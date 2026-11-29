"use client";

import type {
  ObjectiveStatus,
  ObjectivePriority,
  ObjectiveCategory,
} from "@/lib/command/objectives/service";

// ─── Shared primitives for the Objectives workspace (client) ─────────────────
// Dark CC visual system. These are presentational helpers used across the list,
// editor, record-progress and dashboard — kept here so the status→colour map
// has exactly one definition.
//
// NOTE: everything a client component needs from the service that is a RUNTIME
// value (not a type) lives here instead. The service module imports `businessDb`
// (Prisma) so it can never be imported for its values into a client bundle —
// type-only imports are erased and safe, runtime imports are not.

export const OBJECTIVE_CATEGORIES: ObjectiveCategory[] = [
  "revenue",
  "growth",
  "product",
  "operations",
  "financial",
  "marketing",
  "retention",
  "infrastructure",
  "other",
];
export const OBJECTIVE_PRIORITIES: ObjectivePriority[] = [
  "low",
  "medium",
  "high",
  "critical",
];

// Client-safe mirror of lib/command/metrics/registry → formatMetricValue. Kept
// in sync by hand (the registry can't be imported client-side; it pulls in the
// platform Prisma client). Formats a raw value for its unit kind.
export function formatValue(value: number | null, unitKind: string): string {
  if (value === null || Number.isNaN(value)) return "—";
  switch (unitKind) {
    case "currency_pence": {
      const gbp = value / 100;
      if (Math.abs(gbp) >= 1_000_000) return `£${(gbp / 1_000_000).toFixed(2)}m`;
      if (Math.abs(gbp) >= 1_000) return `£${(gbp / 1_000).toFixed(1)}k`;
      return `£${gbp.toLocaleString("en-GB", { maximumFractionDigits: 0 })}`;
    }
    case "percent":
      return `${value.toFixed(1)}%`;
    case "days":
      return `${value.toFixed(0)} days`;
    default:
      return value.toLocaleString("en-GB", { maximumFractionDigits: 0 });
  }
}

export const inputCls =
  "w-full rounded-md border border-[#2e2e2e] bg-[#0a0a0a] px-3 py-2 text-[13px] text-neutral-200 placeholder:text-neutral-600 focus:border-[#2563eb] focus:outline-none";
export const labelCls =
  "block text-[11px] font-medium uppercase tracking-wide text-neutral-500 mb-1.5";
export const btnPrimary =
  "bg-[#2563eb] hover:bg-[#1d4ed8] text-white rounded-md px-3 py-2 text-[13px] font-medium disabled:opacity-50 disabled:cursor-not-allowed transition-colors";
export const btnSecondary =
  "bg-[#1a1a1a] hover:bg-[#222] text-neutral-300 rounded-md px-3 py-2 text-[13px] font-medium disabled:opacity-50 transition-colors";
export const cardCls = "rounded-xl border border-[#262626] bg-[#111111] p-4";

export const STATUS_LABEL: Record<ObjectiveStatus, string> = {
  not_started: "Not started",
  on_track: "On track",
  at_risk: "At risk",
  behind: "Behind",
  completed: "Completed",
};

// Fill colour for the progress bar + chip, by status.
export const STATUS_FILL: Record<ObjectiveStatus, string> = {
  not_started: "#525252", // neutral-600
  on_track: "#10b981", // emerald-500
  at_risk: "#f59e0b", // amber-500
  behind: "#ef4444", // red-500
  completed: "#3b82f6", // blue-500
};

const STATUS_CHIP: Record<ObjectiveStatus, string> = {
  not_started: "border-neutral-700 bg-neutral-800/50 text-neutral-400",
  on_track: "border-emerald-900/60 bg-emerald-950/30 text-emerald-300",
  at_risk: "border-amber-900/60 bg-amber-950/30 text-amber-300",
  behind: "border-red-900/60 bg-red-950/30 text-red-300",
  completed: "border-blue-900/60 bg-blue-950/30 text-blue-300",
};

export function StatusChip({ status }: { status: ObjectiveStatus }) {
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-medium ${STATUS_CHIP[status]}`}
    >
      {STATUS_LABEL[status]}
    </span>
  );
}

const PRIORITY_CHIP: Record<ObjectivePriority, string> = {
  low: "text-neutral-500",
  medium: "text-neutral-400",
  high: "text-amber-400",
  critical: "text-red-400",
};

export function PriorityDot({ priority }: { priority: ObjectivePriority }) {
  return (
    <span className={`text-[11px] font-medium capitalize ${PRIORITY_CHIP[priority]}`}>
      {priority}
    </span>
  );
}

// A thin progress bar: track + status-coloured fill, with a faint marker for
// where we *should* be by now (elapsed time).
export function ProgressBar({
  fraction,
  elapsed,
  status,
  height = 8,
}: {
  fraction: number;
  elapsed?: number;
  status: ObjectiveStatus;
  height?: number;
}) {
  const pct = Math.round(Math.min(1, Math.max(0, fraction)) * 100);
  const elapsedPct =
    elapsed == null ? null : Math.round(Math.min(1, Math.max(0, elapsed)) * 100);
  return (
    <div
      className="relative w-full overflow-hidden rounded-full bg-[#161616]"
      style={{ height }}
    >
      <div
        className="h-full rounded-full transition-[width] duration-500"
        style={{ width: `${pct}%`, background: STATUS_FILL[status] }}
      />
      {elapsedPct != null && elapsedPct > 0 && elapsedPct < 100 && (
        <div
          className="absolute top-0 h-full w-px bg-neutral-400/70"
          style={{ left: `${elapsedPct}%` }}
          title={`Time elapsed: ${elapsedPct}%`}
        />
      )}
    </div>
  );
}

// Client-side segmented tabs (ParamTabs look, but local state — no round-trip).
export function SegTabs<T extends string>({
  options,
  active,
  onChange,
}: {
  options: { key: T; label: string }[];
  active: T;
  onChange: (key: T) => void;
}) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {options.map((o) => {
        const on = o.key === active;
        return (
          <button
            key={o.key}
            type="button"
            onClick={() => onChange(o.key)}
            className={`px-2.5 py-1 rounded-md text-[12px] font-medium border transition-colors ${
              on
                ? "bg-blue-600/20 text-blue-300 border-blue-600/40"
                : "bg-neutral-900 text-neutral-500 border-neutral-800 hover:text-neutral-300 hover:border-neutral-700"
            }`}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

// Modal shell shared by the editor + record-progress.
export function Modal({
  title,
  subtitle,
  onClose,
  children,
  wide = false,
}: {
  title: string;
  subtitle?: string;
  onClose: () => void;
  children: React.ReactNode;
  wide?: boolean;
}) {
  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/70 p-4 sm:p-8"
      onClick={onClose}
    >
      <div
        className={`my-auto w-full ${wide ? "max-w-2xl" : "max-w-lg"} rounded-xl border border-[#262626] bg-[#111111] shadow-2xl`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between border-b border-[#1f1f1f] px-5 py-4">
          <div>
            <h3 className="text-[15px] font-semibold text-neutral-100">{title}</h3>
            {subtitle && <p className="mt-0.5 text-[12px] text-neutral-500">{subtitle}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-neutral-500 hover:text-neutral-300 text-lg leading-none"
            aria-label="Close"
          >
            ×
          </button>
        </div>
        <div className="px-5 py-4">{children}</div>
      </div>
    </div>
  );
}
