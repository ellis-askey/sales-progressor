"use client";

import { useRouter } from "next/navigation";

// Left navigation for the canonical review surface.
//  • Library  — the individual, reusable components (the source of truth). Landing view.
//  • Pages    — each page's REAL cards laid out as the live page, for in-context review.
//  • Overlays — modals, drawers, popovers and feedback (triggered, so a launcher list).
//  • Governance — the design rules and the acceptance records.
// Each item is a plain route change (?view=…), so views are deep-linkable.
const PAGE_VIEWS = [
  { value: "hub", label: "Hub" },
  { value: "reminders", label: "Reminders" },
  { value: "enquiries", label: "Enquiries" },
  { value: "completions", label: "Completions" },
  { value: "todo", label: "To-Do" },
  { value: "updates", label: "Updates" },
  { value: "automated-emails", label: "Automated emails" },
  { value: "files", label: "Files" },
  { value: "chains", label: "Chains" },
  { value: "analytics", label: "Analytics" },
  { value: "clients", label: "Clients" },
] as const;

export const CANONICAL_PAGE_VIEWS = PAGE_VIEWS.map((v) => v.value);

export type CanonicalView =
  | "components"
  | "foundations"
  | "overlays"
  | "design-rules"
  | "acceptance"
  | (typeof PAGE_VIEWS)[number]["value"];

const GROUPS: { heading: string | null; items: readonly { value: string; label: string }[] }[] = [
  { heading: null, items: [{ value: "components", label: "Library" }, { value: "foundations", label: "Foundations" }] },
  { heading: "Pages", items: PAGE_VIEWS },
  { heading: "Review", items: [{ value: "overlays", label: "Overlays" }] },
  { heading: "Governance", items: [{ value: "design-rules", label: "Design rules" }, { value: "acceptance", label: "Acceptance" }] },
];

export function CanonicalViews({ view }: { view: CanonicalView }) {
  const router = useRouter();
  const go = (next: string) => {
    if (next === view) return;
    // Switch page but keep the presentation knobs (theme/accent/width) deep-linked.
    const params = typeof window !== "undefined" ? new URLSearchParams(window.location.search) : new URLSearchParams();
    params.delete("view");
    params.delete("discipline"); params.delete("source"); params.delete("report"); params.delete("inspect");
    if (next !== "components") params.set("view", next);
    const qs = params.toString();
    router.push(qs ? `/dev/canonical?${qs}` : "/dev/canonical");
  };
  return (
    <nav aria-label="Canonical views" className="shrink-0 w-[172px] space-y-4 text-sm lg:sticky lg:top-4 lg:self-start">
      {GROUPS.map((group, i) => (
        <div key={i} className="space-y-1">
          {group.heading && (
            <p className="px-2.5 text-[11px] font-semibold uppercase tracking-wide text-[var(--agent-text-muted)]">{group.heading}</p>
          )}
          {group.items.map((item) => (
            <button
              key={item.value}
              type="button"
              onClick={() => go(item.value)}
              aria-current={view === item.value ? "page" : undefined}
              className="block w-full rounded-lg px-2.5 py-1.5 text-left font-medium transition-colors"
              style={
                view === item.value
                  ? { background: "var(--agent-surface-elevated)", color: "var(--agent-text-primary)" }
                  : { color: "var(--agent-text-secondary)" }
              }
            >
              {item.label}
            </button>
          ))}
        </div>
      ))}
    </nav>
  );
}
