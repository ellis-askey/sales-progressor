import type { CustomerHealth, HealthState, OnboardingMilestone } from "@/lib/command/customer-health";
import { RetentionDraftBlock } from "./RetentionDraftBlock";

// Customer health card (Business OS Batch 8C) — rendered near the top of BOTH
// customer workspaces (agency/[agencyId] and businesses/[id]). State chip + the
// ACTUAL reasons with their evidence sentences + the onboarding checklist
// (optional items visually secondary), plus the founder-review draft block.
// Styling follows the Command Centre card system the host pages already use
// (bg-neutral-900 / border-neutral-800 / rounded-xl) — no new tokens (Law 14).

const STATE_META: Record<HealthState, { label: string; cls: string }> = {
  healthy: { label: "Healthy", cls: "bg-emerald-950/60 text-emerald-300 border-emerald-900/60" },
  needs_onboarding: { label: "Needs onboarding", cls: "bg-sky-950/60 text-sky-300 border-sky-900/60" },
  reduced_engagement: { label: "Reduced engagement", cls: "bg-amber-950/60 text-amber-300 border-amber-900/60" },
  technical_attention: { label: "Technical attention", cls: "bg-amber-950/60 text-amber-300 border-amber-900/60" },
  commercial_attention: { label: "Commercial attention", cls: "bg-red-950/60 text-red-300 border-red-900/60" },
  retention_risk: { label: "Retention risk", cls: "bg-red-950/60 text-red-300 border-red-900/60" },
  insufficient_data: { label: "Insufficient data", cls: "bg-neutral-800 text-neutral-400 border-neutral-700" },
};

const SEVERITY_DOT: Record<string, string> = {
  serious: "bg-red-400",
  attention: "bg-amber-400",
  info: "bg-neutral-500",
};

function fmtShort(d: Date): string {
  return new Date(d).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
}

function ChecklistRow({ m }: { m: OnboardingMilestone }) {
  // Optional items are visually secondary and NEVER read as a failure when
  // unused — an optional outstanding item is just "not used", muted.
  const tone = m.done
    ? "text-neutral-200"
    : m.mandatory
      ? "text-amber-200"
      : "text-neutral-500";
  return (
    <li className="flex items-start gap-2 text-xs">
      <span
        aria-hidden
        className={`mt-0.5 flex-shrink-0 inline-flex h-3.5 w-3.5 items-center justify-center rounded-full border text-[9px] leading-none ${
          m.done
            ? "border-emerald-700 bg-emerald-950/60 text-emerald-300"
            : m.mandatory
              ? "border-amber-800 bg-amber-950/40 text-amber-300"
              : "border-neutral-700 text-neutral-600"
        }`}
      >
        {m.done ? "✓" : ""}
      </span>
      <span className="min-w-0">
        <span className={tone}>{m.label}</span>
        {!m.mandatory && <span className="ml-1.5 text-[10px] uppercase tracking-wider text-neutral-600">optional</span>}
        {m.done && m.at != null && <span className="ml-1.5 text-neutral-600">{fmtShort(m.at)}</span>}
        {m.note && <span className="block text-[10px] text-neutral-600">{m.note}</span>}
      </span>
    </li>
  );
}

export function CustomerHealthCard({ health }: { health: CustomerHealth }) {
  const meta = STATE_META[health.state];
  const mandatory = health.onboarding.milestones.filter((m) => m.mandatory);
  const optional = health.onboarding.milestones.filter((m) => !m.mandatory);
  const mandatoryDone = mandatory.filter((m) => m.done).length;

  return (
    <section data-testid="customer-health-card">
      <div className="flex items-center gap-2.5 mb-3">
        <h2 className="text-[11px] font-semibold text-neutral-500 uppercase tracking-wider">Customer health</h2>
        <span
          data-testid="customer-health-state"
          className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-semibold ${meta.cls}`}
        >
          {meta.label}
        </span>
      </div>
      <div className="bg-neutral-900 border border-neutral-800 rounded-xl px-5 py-4 space-y-4">
        {/* The actual reasons, each with its evidence sentence. */}
        <ul className="space-y-2" data-testid="customer-health-reasons">
          {health.reasons.map((r) => (
            <li key={r.code} className="flex items-start gap-2.5">
              <span aria-hidden className={`mt-1.5 h-1.5 w-1.5 rounded-full flex-shrink-0 ${SEVERITY_DOT[r.severity]}`} />
              <span className="min-w-0 text-sm">
                <span className="text-neutral-200">{r.label}</span>
                <span className="block text-xs text-neutral-500">{r.evidence}</span>
              </span>
            </li>
          ))}
        </ul>

        {/* Onboarding checklist — mandatory first, optional visually secondary. */}
        <div className="border-t border-neutral-800 pt-3">
          <p className="text-[10px] font-semibold text-neutral-500 uppercase tracking-wider mb-2">
            Onboarding · {mandatoryDone}/{mandatory.length} essential
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-2">
            <ul className="space-y-2">
              {mandatory.map((m) => (
                <ChecklistRow key={m.key} m={m} />
              ))}
            </ul>
            <ul className="space-y-2">
              {optional.map((m) => (
                <ChecklistRow key={m.key} m={m} />
              ))}
            </ul>
          </div>
        </div>

        {/* Founder-review draft — never sent automatically. */}
        <div className="border-t border-neutral-800 pt-3">
          <RetentionDraftBlock org={health.org} />
        </div>
      </div>
    </section>
  );
}
