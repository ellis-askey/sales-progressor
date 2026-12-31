"use client";

import { AnimatePresence, motion, useIsPresent } from "framer-motion";
import { useReducedMotion } from "@/lib/motion/use-reduced-motion";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { DiaryRowView } from "./rows";
import { DiaryRowSkeleton, PositiveEmpty, ErrorState } from "./states";
import { readDiaryDismissals, writeDiaryDismissals } from "./diary-dismissals";
import { useHubRowFocus } from "./useHubRowFocus";
import type { DiaryEvent, WorkspaceCallbacks } from "./types";

function summary(events: DiaryEvent[]) {
  const ready = events.filter(e => e.status === "ready").length;
  const waiting = events.filter(e => e.status === "not_ready").length;
  return [ready && `${ready} to confirm`, waiting && `${waiting} not ready`].filter(Boolean).join(" · ") || "All confirmed";
}

function EventSlot({ id, reduced, children }: { id: string; reduced: boolean; children: ReactNode }) {
  const present = useIsPresent();
  return <motion.div data-hub-row={id} inert={!present} initial={{ height: 0, opacity: 0 }}
    animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }}
    style={{ overflow: present ? "visible" : "hidden" }}
    transition={{ duration: reduced ? 0 : .22, ease: "easeOut" }}>{children}</motion.div>;
}

type AppointmentRows = { title?: string; rows: { id: string; content: ReactNode }[] };
type DiaryProps = {
  loading?: boolean; error?: boolean; dateISO?: string; reducedMotion?: boolean;
  persistDismissals?: boolean; onRetry?: () => void;
} & (
  | { events: DiaryEvent[]; cb: WorkspaceCallbacks; appointments?: AppointmentRows }
  | { events?: never; cb?: never; appointments: AppointmentRows }
);

export function TodaysDiaryCard({ events = [], cb, appointments, loading, error, reducedMotion, persistDismissals = false, onRetry }: DiaryProps) {
  const calls = appointments?.rows ?? [];
  const title = appointments?.title ?? "Today’s diary";
  const systemReduced = useReducedMotion();
  const reduced = !!(systemReduced || reducedMotion);
  const [confirmed, setConfirmed] = useState<Set<string>>(new Set());
  const [dismissed, setDismissed] = useState<Set<string>>(new Set());
  const dismissedRef = useRef(dismissed);
  const [showDismissed, setShowDismissed] = useState(false);
  const day = new Date().toLocaleDateString("en-CA");
  useEffect(() => {
    dismissedRef.current = persistDismissals ? readDiaryDismissals(day) : new Set();
    setDismissed(dismissedRef.current);
    setShowDismissed(false);
  }, [day, persistDismissals]);
  function updateDismissals(next: Set<string>) {
    dismissedRef.current = next;
    setDismissed(next);
    if (persistDismissals) writeDiaryDismissals(day, next);
  }
  const [undoId, setUndoId] = useState<string>();
  const { region, beforeRemove, rememberFocus } = useHubRowFocus();
  // Hold a successful confirmation only while waiting for the refreshed event.
  useEffect(() => {
    setConfirmed(previous => {
      const pending = new Set(events.filter(e => e.status !== "done").map(e => e.type + e.transactionId));
      const next = new Set([...previous].filter(key => pending.has(key)));
      return next.size === previous.size ? previous : next;
    });
  }, [events]);
  const scheduled = events.map(e => confirmed.has(e.type + e.transactionId) ? { ...e, status: "done" as const } : e);
  const hidden = scheduled.filter(e => dismissed.has(e.transactionId));
  const ordered = scheduled.filter(e => showDismissed || !dismissed.has(e.transactionId))
    .sort((a, b) => a.type === b.type ? 0 : a.type === "completion" ? -1 : 1);
  function restore(id?: string) {
    const next = new Set(dismissedRef.current);
    if (id) next.delete(id); else next.clear();
    updateDismissals(next);
    setShowDismissed(false);
    setUndoId(undefined);
    requestAnimationFrame(() => {
      const row = Array.from(region.current?.querySelectorAll<HTMLElement>("[data-hub-row]") ?? [])
        .find(node => node.dataset.hubRow === (id ?? hidden[0]?.transactionId));
      (row?.querySelector<HTMLElement>("a,button") ?? region.current?.querySelector<HTMLElement>("h3"))?.focus({ preventScroll: true });
    });
  }

  return (
    <section ref={region} onFocusCapture={event => rememberFocus(event.target)} className="hw-card fg-surface hw-diary"
      data-reduced={reduced || undefined} aria-label={appointments?.title ?? "Today's diary"} aria-busy={loading || undefined}>
      <div className="hw-diary-head">
        <h3 className="hw-card-title" data-hub-focus-fallback tabIndex={-1}>{title}</h3>
        {!error && !loading && ordered.length + calls.length > 0 && <span className="hw-diary-summary" aria-live="polite">
          {[ordered.length ? summary(ordered) : "", calls.length ? calls.length + (calls.length === 1 ? " call" : " calls") : ""].filter(Boolean).join(" · ")}
        </span>}
      </div>
      <div className="hw-card-body">
        {error ? <ErrorState onRetry={onRetry} /> : loading ? <DiaryRowSkeleton rows={2} /> :
          !ordered.length && !hidden.length && !calls.length ? <PositiveEmpty
            heading={appointments ? "No calls scheduled" : "Nothing in the diary today"}
            text={appointments ? "There are no appointments for this date." : "No exchanges or completions scheduled."} /> :
          <>
            <div className="hw-rows" data-has-events={ordered.length + calls.length > 0 || undefined}>
              <AnimatePresence initial={false}>
                {calls.map(call => <EventSlot key={call.id} id={call.id} reduced={reduced}>{call.content}</EventSlot>)}
                {cb && ordered.map((e, i) => <EventSlot key={e.type + e.transactionId} id={e.transactionId} reduced={reduced}>
                  <DiaryRowView ev={e} cb={cb} first={i === 0 && !calls.length} reduced={reduced}
                    onConfirmed={() => setConfirmed(prev => new Set(prev).add(e.type + e.transactionId))}
                    onSnooze={dismissed.has(e.transactionId) ? undefined : async () => {
                      await cb.onSnoozeDiary(e);
                      if (!showDismissed) beforeRemove(e.transactionId);
                      updateDismissals(new Set(dismissedRef.current).add(e.transactionId));
                      setUndoId(e.transactionId);
                    }} />
                </EventSlot>)}
              </AnimatePresence>
            </div>
            {hidden.length > 0 && <div className="hw-diary-hidden">
              <span role="status">{hidden.length} snoozed for today</span>
              <button type="button" className="hw-more" aria-expanded={showDismissed} aria-label={showDismissed ? "Hide snoozed events" : `Show snoozed events (${hidden.length})`} onClick={() => setShowDismissed(!showDismissed)}>
                {showDismissed ? "Hide" : "Show"}
              </button>
              {showDismissed ? <button type="button" className="hw-more" aria-label="Restore snoozed events" onClick={() => restore()}>Restore all</button>
                : undoId && hidden.some(e => e.transactionId === undoId) && <button type="button" className="hw-more" onClick={() => restore(undoId)}>Undo</button>}
            </div>}
          </>}
      </div>
    </section>
  );
}
