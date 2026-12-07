"use client";

// CombinedAttentionCard — one card, three sections (Reminders / Surveys / Enquiries)
// switched by the GENUINE travelling-glass control. The heading + a dynamic, segment-
// specific subheading group on the LEFT; the segmented control sits top-RIGHT and
// drops beneath only when the card's own width can't hold both (container query). The
// subheading breaks down the selected segment's real operational counts ("24 overdue,
// 8 due today") — context the control's total doesn't give. Counts + urgency dots stay
// on every tab so urgent items in an unselected section are never invisible. A preview
// of each section caps with a "+N more"; a failed request shows the error state.

import { useMemo, useState } from "react";
import { CaretRight } from "@phosphor-icons/react";
import { GlassTabs, GlassStyles } from "../../../futureglass/liquid-glass";
import { Client } from "../surfaces/shared";
import { AttentionRowView, SurveyRowView, EnquiryRowView } from "./rows";
import { PositiveEmpty, ErrorState, RowSkeleton, EMPTY_COPY } from "./states";
import type { AttentionRow, SurveyRow, EnquiryRow, WorkspaceCallbacks } from "./types";

type Section = "attention" | "surveys" | "enquiries";
const PREVIEW: Record<Section, number> = { attention: 4, surveys: 5, enquiries: 5 };
const MORE_HREF: Partial<Record<Section, string>> = { attention: "/agent/work-queue", enquiries: "/agent/enquiries" };
const EMPTY_KEY: Record<Section, keyof typeof EMPTY_COPY> = { attention: "reminders", surveys: "surveys", enquiries: "enquiries" };

// Dynamic subheading for the selected segment — real counts, singular/plural, capped.
function subFor(section: Section, A: AttentionRow[], S: SurveyRow[], E: EnquiryRow[], loading?: Partial<Record<Section, boolean>>, error?: Partial<Record<Section, boolean>>): string | null {
  if (error?.[section]) return "Couldn’t load";
  if (loading?.[section]) return "Checking…";
  if (section === "attention") {
    const c = (p: (r: AttentionRow) => boolean) => A.filter(p).length;
    const parts: string[] = [];
    const esc = c((r) => r.kind === "reminder" && r.urgency === "escalated");
    const ovd = c((r) => r.kind === "reminder" && r.urgency === "overdue");
    const due = c((r) => r.kind === "reminder" && r.urgency === "due_today");
    const hold = c((r) => r.kind === "hold");
    const unas = c((r) => r.kind === "unassigned");
    const rel = c((r) => r.kind === "relist");
    const chn = c((r) => r.kind === "chain");
    if (esc) parts.push(`${esc} escalated`);
    if (ovd) parts.push(`${ovd} overdue`);
    if (due) parts.push(`${due} due today`);
    if (hold) parts.push(`${hold} on hold`);
    if (unas) parts.push(`${unas} to assign`);
    if (rel) parts.push(`${rel} new ${rel === 1 ? "buyer" : "buyers"}`);
    if (chn) parts.push(`${chn} chain ${chn === 1 ? "setup" : "setups"}`);
    return parts.length ? parts.slice(0, 3).join(", ") : null;
  }
  if (section === "surveys") return S.length ? `${S.length} awaiting confirmation` : null;
  if (!E.length) return null;
  const stalled = E.filter((r) => r.kind === "stalled").length;
  const again = E.filter((r) => r.kind === "chase_again").length;
  if (stalled && again) return `${stalled} gone quiet, ${again} to chase again`;
  return `${E.length} awaiting follow-up`;
}

export function CombinedAttentionCard({ attention, surveys, enquiries, cb, loading, error }: {
  attention: AttentionRow[]; surveys: SurveyRow[]; enquiries: EnquiryRow[]; cb: WorkspaceCallbacks;
  loading?: Partial<Record<Section, boolean>>; error?: Partial<Record<Section, boolean>>;
}) {
  const [removed, setRemoved] = useState<Set<string>>(new Set());
  const live = <T extends { id: string }>(xs: T[]) => xs.filter((x) => !removed.has(x.id));
  const A = live(attention), S = live(surveys), E = live(enquiries);
  const [section, setSection] = useState<Section>(() => (attention.length ? "attention" : surveys.length ? "surveys" : enquiries.length ? "enquiries" : "attention"));
  const resolve = (id: string) => setRemoved((r) => new Set(r).add(id));

  const dotA = A.some((r) => r.kind === "reminder" && r.urgency === "escalated") || A.some((r) => r.kind === "hold") || A.some((r) => r.kind === "unassigned" && r.level === "red") ? "danger" : A.length ? "coral" : null;
  const dotE = E.some((r) => r.kind === "stalled") ? "danger" : E.length ? "coral" : null;

  const opts = useMemo(() => [
    { value: "attention" as const, label: <Tab label="Reminders" count={loading?.attention || error?.attention ? null : A.length} dot={dotA} /> },
    { value: "surveys" as const, label: <Tab label="Surveys" count={loading?.surveys || error?.surveys ? null : S.length} dot={S.length ? "coral" : null} /> },
    { value: "enquiries" as const, label: <Tab label="Enquiries" count={loading?.enquiries || error?.enquiries ? null : E.length} dot={dotE} /> },
  ], [A.length, S.length, E.length, dotA, dotE, loading, error]);

  const items = section === "attention" ? A : section === "surveys" ? S : E;
  const cap = PREVIEW[section]; const shown = items.slice(0, cap); const more = items.length - shown.length;
  const isLoading = loading?.[section]; const isError = error?.[section];
  const sub = subFor(section, A, S, E, loading, error);

  return (
    <section className="hw-card fg-surface" aria-label="Needs your attention">
      <div className="hw-card-head hw-attn-head">
        <div className="hw-attn-head-text">
          <h3 className="hw-card-title">Needs your attention</h3>
          {sub && <p className="hw-attn-sub" aria-live="polite">{sub}</p>}
        </div>
        <div className="hw-tabs-wrap">
          <Client fallback={<div className="hw-tabs-fallback">{opts.map((o) => <button key={o.value} className="hw-tab-fb" data-on={o.value === section || undefined} onClick={() => setSection(o.value)}>{o.label}</button>)}</div>}>
            <GlassStyles />
            <GlassTabs<Section> aria-label="Section" value={section} onValueChange={setSection} options={opts} size="md" highlightClassName="bg-white dark:bg-neutral-700" />
          </Client>
        </div>
      </div>

      <div className="hw-card-body hw-card-body-min">
        {isError ? <ErrorState />
          : isLoading ? <RowSkeleton rows={3} />
            : items.length === 0 ? <PositiveEmpty heading={EMPTY_COPY[EMPTY_KEY[section]].t} text={EMPTY_COPY[EMPTY_KEY[section]].s} />
              : <>
                <div className="hw-rows hw-reveal" key={section} data-section={section}>
                  {section === "attention" && (shown as AttentionRow[]).map((r, i) => <AttentionRowView key={r.id} row={r} cb={cb} onResolve={resolve} first={i === 0} />)}
                  {section === "surveys" && (shown as SurveyRow[]).map((r, i) => <SurveyRowView key={r.id} row={r} cb={cb} onResolve={resolve} first={i === 0} />)}
                  {section === "enquiries" && (shown as EnquiryRow[]).map((r, i) => <EnquiryRowView key={r.id} row={r} cb={cb} onResolve={resolve} first={i === 0} />)}
                </div>
                {more > 0 && (MORE_HREF[section]
                  ? <a className="hw-more" href={MORE_HREF[section]} target="_blank" rel="noreferrer">{more} more <CaretRight size={12} /></a>
                  : <span className="hw-more" style={{ color: "var(--agent-text-muted)" }}>{more} more below</span>)}
              </>}
      </div>
    </section>
  );
}

function Tab({ label, count, dot }: { label: string; count: number | null; dot: string | null }) {
  return <span className="hw-tab-inner">{label}{count != null && count > 0 && <span className="hw-tab-count">{count}</span>}{dot && <span className="hw-tab-dot" data-t={dot} />}</span>;
}
