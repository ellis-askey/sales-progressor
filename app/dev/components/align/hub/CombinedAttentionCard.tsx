"use client";

// CombinedAttentionCard — one card, four sections (Reminders / Surveys / Enquiries / Unassigned)
// switched by the GENUINE travelling-glass control. The heading + a dynamic, segment-
// specific subheading group on the LEFT; the segmented control sits top-RIGHT and
// drops beneath only when the card's own width can't hold both (container query). The
// subheading breaks down the selected segment's real operational counts ("24 overdue,
// 8 due today") — context the control's total doesn't give. Counts + urgency dots stay
// on every tab so urgent items in an unselected section are never invisible. A preview
// of each section caps with a "+N more"; a failed request shows the error state.

import { useEffect, useId, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { Bell, CaretRight, Chats, ClipboardText, UserPlus } from "@phosphor-icons/react";
import { GlassTabs, GlassStyles } from "../../../futureglass/liquid-glass";
import { Client } from "../surfaces/shared";
import { AttentionRowView, SurveyRowView, EnquiryRowView } from "./rows";
import { useHubRowFocus } from "./useHubRowFocus";
import { PositiveEmpty, ErrorState, RowSkeleton, EMPTY_COPY } from "./states";
import type { AttentionRow, SurveyRow, EnquiryRow, WorkspaceCallbacks } from "./types";

export type AttentionSection = "attention" | "surveys" | "enquiries" | "unassigned";
type Section = AttentionSection;
const PREVIEW: Record<Section, number> = { attention: 4, surveys: 5, enquiries: 5, unassigned: 5 };
const MORE_HREF: Partial<Record<Section, string>> = { attention: "/agent/work-queue" };
const EMPTY_KEY: Record<Section, keyof typeof EMPTY_COPY> = { attention: "reminders", surveys: "surveys", enquiries: "enquiries", unassigned: "unassigned" };

// Dynamic subheading for the selected segment — real counts, singular/plural, capped.
function subFor(section: Section, A: AttentionRow[], S: SurveyRow[], E: EnquiryRow[], unassignedCount: number, loading?: Partial<Record<Section, boolean>>, error?: Partial<Record<Section, boolean>>): string | null {
  if (error?.[section]) return "Couldn’t load";
  if (loading?.[section]) return "Checking…";
  if (section === "attention") {
    const c = (p: (r: AttentionRow) => boolean) => A.filter(p).length;
    const parts: string[] = [];
    const esc = c((r) => r.kind === "reminder" && r.urgency === "escalated");
    const ovd = c((r) => r.kind === "reminder" && r.urgency === "overdue");
    const due = c((r) => r.kind === "reminder" && r.urgency === "due_today");
    const hold = c((r) => r.kind === "hold");
    const rel = c((r) => r.kind === "relist");
    const chn = c((r) => r.kind === "chain");
    if (esc) parts.push(`${esc} escalated`);
    if (ovd) parts.push(`${ovd} overdue`);
    if (due) parts.push(`${due} due today`);
    if (hold) parts.push(`${hold} on hold`);
    if (rel) parts.push(`${rel} new ${rel === 1 ? "buyer" : "buyers"}`);
    if (chn) parts.push(`${chn} chain ${chn === 1 ? "setup" : "setups"}`);
    return parts.length ? parts.slice(0, 3).join(", ") : null;
  }
  if (section === "surveys") return S.length ? `${S.length} awaiting confirmation` : null;
  if (section === "unassigned") return unassignedCount ? `${unassignedCount} to assign` : null;
  if (!E.length) return null;
  const stalled = E.filter((r) => r.kind === "stalled").length;
  const again = E.filter((r) => r.kind === "chase_again").length;
  if (stalled && again) return `${stalled} gone quiet, ${again} to chase again`;
  return `${E.length} awaiting follow-up`;
}

export function CombinedAttentionCard({ attention, surveys, enquiries, cb, loading, error, onRetry, preview = false, previewHeight = 0 }: {
  attention: AttentionRow[]; surveys: SurveyRow[]; enquiries: EnquiryRow[]; cb: WorkspaceCallbacks;
  onRetry?: () => void;
  preview?: boolean;
  previewHeight?: number;
  loading?: Partial<Record<Section, boolean>>; error?: Partial<Record<Section, boolean>>;
}) {
  const [removed, setRemoved] = useState<Set<string>>(new Set());
  const live = <T extends { id: string }>(xs: T[]) => xs.filter((x) => !removed.has(x.id));
  const canAssign = cb.can?.assign !== false;
  // Share the result across reminders on this file and side, including after switching tabs.
  // A fresh server snapshot takes precedence over the temporary saved state.
  const [added, setAdded] = useState<Set<AttentionRow>>(new Set());
  const rowCallbacks: WorkspaceCallbacks = { ...cb, onAddClient: async (row, details) => {
    const result = await cb.onAddClient(row, details);
    if (result.ok) setAdded(previous => new Set(attention.filter(candidate =>
      previous.has(candidate) || (candidate.kind === "reminder" && candidate.transactionId === row.transactionId &&
        candidate.clientSide === row.clientSide && candidate.needsContact))));
    return result;
  }};
  const activeAttention = live(attention).map(row => row.kind === "reminder" && added.has(row)
    ? { ...row, needsContact: false } : row);
  const A = activeAttention.filter((row) => row.kind !== "unassigned");
  const U = canAssign ? activeAttention.filter((row) => row.kind === "unassigned") : [];
  const S = live(surveys), E = live(enquiries);
  const [selected, setSection] = useState<Section>(() => {
    if (A.length) return "attention";
    if (U.length || (canAssign && error?.unassigned)) return "unassigned";
    if (S.length) return "surveys";
    return E.length ? "enquiries" : "attention";
  });
  const section = selected === "unassigned" && !canAssign ? "attention" : selected;
  const { region: card, beforeRemove, rememberFocus } = useHubRowFocus();
  const [keepQueueLayout, setKeepQueueLayout] = useState(false);
  const resolve = (id: string) => {
    const movingFocus = beforeRemove(id);
    if (!card.current?.hasAttribute("data-short-queue") && (movingFocus || card.current?.contains(document.activeElement) || card.current?.matches(":hover"))) {
      setKeepQueueLayout(true);
    }
    setRemoved((rows) => new Set(rows).add(id));
  };

  const dotA = A.some((r) => (r.kind === "reminder" && r.urgency === "escalated") || r.kind === "hold") ? "danger" : A.length ? "coral" : null;
  const dotU = U.some((r) => r.level === "red") ? "danger" : U.length ? "coral" : null;
  const dotE = E.some((r) => r.kind === "stalled") ? "danger" : E.length ? "coral" : null;

  const opts = useMemo(() => [
    { value: "attention" as const, label: <AttentionTabLabel section="attention" label="Reminders" count={loading?.attention || error?.attention ? null : A.length} />, indicator: dotA && <span className="hw-tab-dot" data-t={dotA} aria-hidden="true" /> },
    { value: "surveys" as const, label: <AttentionTabLabel section="surveys" label="Surveys" count={loading?.surveys || error?.surveys ? null : S.length} />, indicator: S.length ? <span className="hw-tab-dot" data-t="coral" aria-hidden="true" /> : null },
    { value: "enquiries" as const, label: <AttentionTabLabel section="enquiries" label="Enquiries" count={loading?.enquiries || error?.enquiries ? null : E.length} />, indicator: dotE && <span className="hw-tab-dot" data-t={dotE} aria-hidden="true" /> },
    ...(canAssign ? [{
      value: "unassigned" as const,
      label: <AttentionTabLabel section="unassigned" label="Unassigned" count={loading?.unassigned || error?.unassigned ? null : U.length} />,
      indicator: !loading?.unassigned && !error?.unassigned && dotU && <span className="hw-tab-dot" data-t={dotU} aria-hidden="true" />,
    }] : []),
  ], [A.length, S.length, E.length, U.length, dotA, dotE, dotU, canAssign, loading, error]);

  const items = { attention: A, surveys: S, enquiries: E, unassigned: U }[section];
  const [extraShown, setExtraShown] = useState({ surveys: 0, enquiries: 0, unassigned: 0 });
  const [isPhone, setIsPhone] = useState(false);
  const [fit, setFit] = useState<{ section: Section; count: number } | null>(null);
  const scrollArea = useRef<HTMLDivElement>(null);
  const collectionId = useId();
  const base = PREVIEW[section];
  const cap = previewHeight && fit?.section === section ? fit.count : base;
  const extra = section === "attention" ? 0 : extraShown[section];
  const expanded = extra > 0;
  const scrollable = expanded && !isPhone;
  const visibleCount = scrollable ? items.length : cap + extra;
  const shown = items.slice(0, visibleCount);
  const isLoading = loading?.[section]; const isError = error?.[section];
  useEffect(() => {
    const panel = card.current;
    const list = scrollArea.current;
    if (!previewHeight || !panel || !list || isLoading || isError) return;
    const sample = Array.from(list.children).slice(0, base);
    if (sample.length < base) return;

    const observer = new ResizeObserver(() => {
      const rowHeights = sample.map((row) => row.getBoundingClientRect().height);
      const rowHeight = Math.max(...rowHeights);
      if (rowHeight === 0) return;
      const chrome = panel.offsetHeight - list.offsetHeight;
      const remaining = previewHeight - chrome - rowHeights.reduce((sum, height) => sum + height, 0);
      const count = Math.min(9, base + Math.max(0, Math.floor(remaining / rowHeight)));
      setFit((current) => current?.section === section && current.count === count ? current : { section, count });
    });
    observer.observe(panel);
    sample.forEach((row) => observer.observe(row));
    return () => observer.disconnect();
  }, [base, section, previewHeight, items.length, isLoading, isError]);
  useEffect(() => {
    const phone = window.matchMedia("(max-width: 640px)");
    const sync = () => setIsPhone(phone.matches);
    sync();
    phone.addEventListener("change", sync);
    return () => phone.removeEventListener("change", sync);
  }, []);
  useEffect(() => {
    const root = scrollArea.current;
    if (!scrollable || !root) return;

    const updateFade = () => {
      const remaining = Math.max(0, root.scrollHeight - root.clientHeight - root.scrollTop);
      root.style.setProperty("--hw-scroll-edge-alpha", String(1 - Math.min(1, remaining / 36)));
      root.style.setProperty("--hw-scroll-gutter", `${root.offsetWidth - root.clientWidth}px`);
    };
    const observer = new ResizeObserver(updateFade);
    observer.observe(root);
    for (const row of root.children) observer.observe(row);
    root.addEventListener("scroll", updateFade, { passive: true });
    updateFade();
    return () => {
      observer.disconnect();
      root.removeEventListener("scroll", updateFade);
      root.style.removeProperty("--hw-scroll-edge-alpha");
      root.style.removeProperty("--hw-scroll-gutter");
    };
  }, [scrollable, section, shown.length, isLoading]);
  const more = items.length - cap;
  const moreHref = MORE_HREF[section] && (preview ? "#hub-card-attention" : MORE_HREF[section]);
  const sub = subFor(section, A, S, E, U.length, loading, error);

  return (
    <section ref={card} className="hw-card fg-surface" data-short-queue={!keepQueueLayout && !isLoading && !isError && items.length <= 2 ? "" : undefined}
      aria-label="Needs your attention"
      onFocusCapture={(event) => rememberFocus(event.target)}
      onBlur={(event) => { if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget) && !event.currentTarget.matches(":hover")) setKeepQueueLayout(false); }}
      onPointerLeave={(event) => { if (!event.currentTarget.contains(document.activeElement)) setKeepQueueLayout(false); }}>
      <div className="hw-card-head hw-attn-head">
        <div className="hw-attn-head-text">
          <h3 className="hw-card-title" data-hub-focus-fallback tabIndex={-1}>Needs your attention</h3>
          {sub && <p className="hw-attn-sub" aria-live="polite">{sub}</p>}
        </div>
        <AttentionTabs section={section} onSelect={(next) => { if (next !== section) setKeepQueueLayout(false); setSection(next); }} options={opts} />
      </div>

      <div className="hw-card-body hw-card-body-min">
        {isError && <ErrorState onRetry={onRetry} />}
        {isLoading ? <RowSkeleton rows={3} />
            : items.length === 0 && isError ? null : items.length === 0 ? <PositiveEmpty heading={EMPTY_COPY[EMPTY_KEY[section]].t} text={EMPTY_COPY[EMPTY_KEY[section]].s} />
              : <>
                <div className="hw-attention-list">
                <div id={collectionId} ref={scrollArea} className="hw-rows hw-reveal" key={section} data-section={section}
                  data-scrollable={scrollable ? "" : undefined} tabIndex={scrollable ? 0 : undefined}
                  role={scrollable ? "region" : undefined} aria-label={scrollable ? (section === "surveys" ? "Surveys and valuations" : section === "unassigned" ? "Unassigned files" : "Enquiries") : undefined}>
                  {(section === "attention" || section === "unassigned") && (shown as AttentionRow[]).map((r, i) => <div key={r.id} data-hub-row={r.id} className={expanded && isPhone && i >= cap ? "hw-additional-row" : undefined}><AttentionRowView row={r} cb={rowCallbacks} onResolve={resolve} first={i === 0} /></div>)}
                  {section === "surveys" && (shown as SurveyRow[]).map((r, i) => <div key={r.id} data-hub-row={r.id} className={expanded && isPhone && i >= cap ? "hw-additional-row" : undefined}><SurveyRowView row={r} cb={cb} onResolve={resolve} first={i === 0} /></div>)}
                  {section === "enquiries" && (shown as EnquiryRow[]).map((r, i) => <div key={r.id} data-hub-row={r.id} className={expanded && isPhone && i >= cap ? "hw-additional-row" : undefined}><EnquiryRowView row={r} cb={cb} onResolve={resolve} first={i === 0} /></div>)}
                </div>
                </div>
                {more > 0 && (moreHref
                  ? <AttentionMoreLink count={more} href={moreHref} />
                  : <>
                      {(!expanded || (isPhone && shown.length < items.length)) && (
                        <button type="button" className="hw-more" aria-controls={collectionId} aria-expanded={expanded}
                          onClick={() => {
                            setExtraShown((current) => ({ ...current, [section]: extra + base }));
                            if (!isPhone) requestAnimationFrame(() => scrollArea.current?.focus({ preventScroll: true }));
                          }}>
                          {isPhone ? `Show ${Math.min(base, items.length - shown.length)} more` : `Show all (${items.length})`}
                        </button>
                      )}
                      {expanded && <button type="button" className="hw-more" aria-controls={collectionId} aria-expanded
                        onClick={() => { setExtraShown((current) => ({ ...current, [section]: 0 })); requestAnimationFrame(() => card.current?.querySelector<HTMLElement>("[data-hub-focus-fallback]")?.focus({ preventScroll: true })); }}>Show fewer</button>}
                    </>)}
              </>}
      </div>
    </section>
  );
}

const ATTENTION_ICONS = { attention: Bell, surveys: ClipboardText, enquiries: Chats, unassigned: UserPlus };

export function AttentionTabLabel({ label, count, section }: { label: string; count: number | null; section: Section }) {
  const Icon = ATTENTION_ICONS[section];
  return <span className="hw-tab-inner">
    <span className="hw-tab-name">{label}</span>
    <span className="hw-tab-metrics">
      <Icon className="hw-tab-icon" size={18} aria-hidden />
      {count != null && count > 0 && <span className="hw-tab-count">{count}</span>}
    </span>
  </span>;
}

export function AttentionTabs({ section, onSelect, options }: {
  section: Section;
  onSelect: (section: Section) => void;
  options: { value: Section; label: React.ReactNode; indicator?: React.ReactNode }[];
}) {
  return (
    <div className="hw-tabs-wrap hw-attention-tabs" data-four-tabs={options.length > 3 || undefined}>
      <Client fallback={<div className="hw-tabs-fallback">{options.map((o) => <button key={o.value} className="hw-tab-fb" data-on={o.value === section || undefined} onClick={() => onSelect(o.value)}>{o.label}{o.indicator}</button>)}</div>}>
        <GlassStyles />
        <GlassTabs<Section> aria-label="Section" value={section} onValueChange={onSelect} options={options} size="md" futureGlass />
      </Client>
    </div>
  );
}

export function AttentionMoreLink({ count, href }: { count: number; href: string }) {
  return <Link className="hw-more hw-attention-more" href={href}>
    {count} more <CaretRight size={12} aria-hidden />
  </Link>;
}
