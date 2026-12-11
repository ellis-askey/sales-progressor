"use client";

// TodaysDiaryCard — today's exchanges + completions, with its own date-led identity:
// a reusable folded-corner calendar tile beside the title and a dynamically-worded
// event summary ("2 exchanges, 1 completion"). Completions lead, then exchanges.
// Property is the primary information; the event type is quiet semantic text + the
// restrained urgency dot, not a competing pill. Confirmation sits on the right, with
// the overflow menu. Every control + state preserved (confirm / not-ready / menu /
// done chip / neutral empty / skeleton / error). This is the exact reusable card the
// real Hub and the dev inspector share.

import { useEffect, useRef, useState } from "react";
import { DiaryRowView } from "./rows";
import { DiaryRowSkeleton, PositiveEmpty, ErrorState } from "./states";
import { readDiaryDismissals, writeDiaryDismissals } from "./diary-dismissals";
import { CalendarDateTile } from "./CalendarDateTile";
import type { DiaryEvent, WorkspaceCallbacks } from "./types";

function summarise(events: DiaryEvent[]): string {
  if (events.length === 0) return "Nothing scheduled";
  const ex = events.filter((e) => e.type === "exchange").length;
  const comp = events.filter((e) => e.type === "completion").length;
  const parts: string[] = [];
  if (ex) parts.push(`${ex} exchange${ex === 1 ? "" : "s"}`);
  if (comp) parts.push(`${comp} completion${comp === 1 ? "" : "s"}`);
  return parts.join(", ");
}

export function TodaysDiaryCard({ events, cb, loading, error, dateISO, persistDismissals = false, onRetry }: { events: DiaryEvent[]; cb: WorkspaceCallbacks; loading?: boolean; error?: boolean; dateISO?: string; persistDismissals?: boolean; onRetry?: () => void }) {
  const [removed, setRemoved] = useState<Set<string>>(new Set());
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
  const scheduled = events.filter((event) => !removed.has(event.transactionId));
  const hidden = scheduled.filter((event) => dismissed.has(event.transactionId));
  const live = scheduled.filter((event) => showDismissed || !dismissed.has(event.transactionId));
  const ordered = [...live].sort((a, b) => (a.type === b.type ? 0 : a.type === "completion" ? -1 : 1));
  const hasExchange = live.some((e) => e.type === "exchange");
  const accent = hasExchange ? "coral" : "ok";
  const resolve = (id: string) => setRemoved((r) => new Set(r).add(id));
  // Summary only when there's something to summarise — when empty, the PositiveEmpty
  // body carries the message, so the header doesn't repeat it. Null during load/error.
  const summary = loading || error ? null : live.length ? summarise(live) : null;

  return (
    <section className="hw-card fg-surface hw-diary" data-accent={accent} aria-label="Today's diary">
      <div className="hw-card-head hw-card-head-tight">
        <div className="hw-diary-head">
          <CalendarDateTile dateISO={dateISO} size="md" />
          <div className="hw-diary-head-text">
            <h3 className="hw-card-title">Today&rsquo;s diary</h3>
            {summary && <p className="hw-diary-summary">{summary}</p>}
          </div>
        </div>
      </div>
      <div className="hw-card-body">
        {error ? <ErrorState onRetry={onRetry} />
          : loading ? <DiaryRowSkeleton rows={2} />
            : ordered.length === 0 && hidden.length === 0 ? <PositiveEmpty heading="Nothing in the diary today" text="No exchanges or completions scheduled." />
              : <>
                <div className="hw-rows hw-reveal">{ordered.map((e, i) => <DiaryRowView
                  key={e.transactionId} ev={e} cb={cb} onResolve={resolve}
                  onSnooze={dismissed.has(e.transactionId) ? undefined : async () => {
                    await cb.onSnoozeDiary(e);
                    updateDismissals(new Set([...dismissedRef.current, e.transactionId]));
                  }} first={i === 0} />)}</div>
                {hidden.length > 0 && <div className="hw-panel-foot">
                  <button type="button" className="hw-more" aria-expanded={showDismissed} onClick={() => setShowDismissed(!showDismissed)}>
                    {showDismissed ? "Hide snoozed events" : `Show snoozed events (${hidden.length})`}
                  </button>
                  {showDismissed && <button type="button" className="hw-more" onClick={() => { updateDismissals(new Set()); setShowDismissed(false); }}>Restore snoozed events</button>}
                </div>}
              </>}
      </div>
    </section>
  );
}
