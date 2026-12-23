"use client";

import { useLayoutEffect, useMemo, useRef, useState } from "react";
import { ArrowsLeftRight, ChatCircleText, Checks, ClockCounterClockwise, EnvelopeSimple, Note, Phone, Robot } from "@phosphor-icons/react";
import { GlassTabs } from "@/app/dev/futureglass/liquid-glass";
import { CompactEmpty, ErrorState } from "@/app/dev/components/align/hub/states";
import { ContactAvatar } from "@/components/ui/Avatar";
import { useReducedMotion } from "@/lib/motion/use-reduced-motion";
import { motion } from "@/design/tokens";
import type { EnquiryHistoryEntry as Event, OpenEnquiryRow } from "@/lib/services/enquiries";
import "./enquiry-timeline.css";

type Filter = "all" | "progress" | "chases";
const filters = [
  { value: "all", label: "All activity" },
  { value: "progress", label: "Progress & updates" },
  { value: "chases", label: "Chases" },
] as const;
const format = (options: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("en-GB", { ...options, timeZone: "Europe/London" });
const month = format({ month: "long", year: "numeric" });
const day = format({ day: "numeric", month: "short", weekday: "short" });
const full = format({ day: "numeric", month: "short", year: "numeric" });
const stamp = (date: Date) => +new Date(date);
const readable = (date: Date, formatter: Intl.DateTimeFormat) =>
  date != null && Number.isFinite(stamp(date)) ? formatter.format(stamp(date)) : "Date unavailable";

function collect(row: Pick<OpenEnquiryRow,"openedAt" | "lastMovement"> & { reminder?: boolean }, history: Event[]) {
  const entries = [...history];
  const m = row.lastMovement;
  if (m && !entries.some(e => e.detail === m.note && stamp(e.at) === stamp(m.occurredAt))) {
    entries.push({ id: "latest-movement", at: m.occurredAt, label: "Latest update", detail: m.note,
      by: m.byName, kind: m.kind, tone: m.kind === "chased" ? "chase" : "update", messageId: null });
  }
  if (row.openedAt && !entries.some(e => e.id === "raised" || (e.tone === "raised" && stamp(e.at) === stamp(row.openedAt)))) {
    entries.push({ id: "opened", at: row.openedAt, label: row.reminder ? "Reminder created" : "Enquiries opened", detail: null, by: null, tone: "raised", messageId: null });
  }
  return entries.sort((a,b) => stamp(b.at) - stamp(a.at));
}

function TimelineEvent({ event: e, preview }: { event: Event; preview: (id: string) => void }) {
  const chase = e.tone === "chase";
  const Icon = e.responsibility || e.kind === "correction" ? ArrowsLeftRight
    : e.messageId ? EnvelopeSimple : e.kind === "phone" || e.kind === "solicitors_spoken" ? Phone : e.tone === "reply" ? Checks
    : e.tone === "raised" ? ChatCircleText : chase ? ClockCounterClockwise : Note;
  const detail = e.detail && e.detail !== e.label ? e.detail : null;
  const recipient = e.kind === "phone" || e.messageId;
  const messageId = e.messageId;
  const owner = e.responsibility && (e.responsibility === "buyer_solicitor" ? "buyer’s solicitor" : "seller’s solicitor");
  const party = e.responsibility === "buyer_solicitor" ? "buyer" : "seller";
  const meta = (e.delivery || e.by || (recipient && detail) || e.messageId) && <div className="eqh-meta">
      {e.delivery ? <span><Robot size={15} aria-hidden />{e.delivery === "automated" ? "Automated" : "Sent via system"}</span> : e.by && <span>
        <ContactAvatar contact={{ name: e.by }} identityRole={e.actorRole ?? "other"} image={e.actorImage} art={false} size={chase ? 20 : 24} />
        {e.by}</span>}
      {recipient && detail && <span>{detail}</span>}
      {messageId && <button type="button" className="hw-quiet" data-t="coral" onClick={() => preview(messageId)}
        aria-label={"View email · " + readable(e.at, full) + (detail ? " · " + detail : "")}>View email</button>}
    </div>;
  return <li className="eqh-event" data-tone={e.tone}>
    <span className="eqh-marker" data-avatar-role={owner ? party : undefined}>
      <Icon size={chase ? 14 : 16} weight="bold" aria-hidden />
    </span>
    <div className="eqh-heading">
      <div className="eqh-title">
        <strong>{e.kind === "correction" && owner ? "Responsibility corrected" : e.label}</strong>
        {chase && meta}
      </div>
      <time title={readable(e.at, full)}>{readable(e.at, day)}</time>
    </div>
    {owner && <div className="eqh-owner">Now with the <strong data-avatar-role={party}>{owner}</strong></div>}
    {!recipient && detail && <p className="eqh-note">{detail}</p>}
    {!chase && meta}
  </li>;
}

export function EnquiryTimeline({ row, history, onOpenMessage, onRetry, initialFilter = "all" }: {
  row: Pick<OpenEnquiryRow,"openedAt" | "lastMovement"> & { reminder?: boolean }; history?: Event[] | "loading" | "error"; onOpenMessage: (id: string) => void;
  onRetry?: () => void; initialFilter?: Filter;
}) {
  const [filter, setFilter] = useState<Filter>(initialFilter);
  const reduce = useReducedMotion();
  const viewport = useRef<HTMLDivElement>(null);
  const previous = useRef<number | null>(null);
  const entries = useMemo(() => Array.isArray(history) ? collect(row, history) : [], [row, history]);
  const groups = useMemo(() => {
    const months = new Map<string, Event[]>();
    for (const e of entries) {
      if (filter !== "all" && (filter === "chases") !== (e.tone === "chase")) continue;
      const key = readable(e.at, month);
      if (!months.has(key)) months.set(key, []);
      months.get(key)!.push(e);
    }
    return [...months];
  }, [entries, filter]);

  const visibleCount = groups.reduce((total, [, events]) => total + events.length, 0);

  useLayoutEffect(() => {
    const box = viewport.current;
    const from = previous.current;
    previous.current = null;
    if (!box || reduce || from === null) return;
    const to = box.offsetHeight;
    const anim = box.animate([{height: from + "px", overflow: "clip"}, {height: to + "px", overflow: "clip"}],
      { duration: motion.speedBase, easing: motion.bloomEase });
    return () => anim.cancel();
  }, [filter, reduce]);

  return <section className="eqh" aria-label={row.reminder ? "Reminder activity" : "Enquiry activity"}>
    <header className="eqh-top">
      <div><h4>{row.reminder ? "Reminder activity" : "Enquiry activity"}</h4>
        <div className="eqh-summary"><span>Opened <b>{readable(row.openedAt, full)}</b></span>
          {entries.length > 0 && <span>Latest activity <b>{readable(entries[0].at, full)}</b></span>}
        </div>
      </div>
      {Array.isArray(history) && <GlassTabs<Filter> aria-label="Filter activity" size="sm" className="eqh-tabs"
        highlightClassName="eqh-highlight" options={filters} value={filter} onValueChange={next => {
          if (next === filter) return;
          previous.current = viewport.current?.getBoundingClientRect().height ?? null;
          setFilter(next);
        }} />}
    </header>
    {history === "error" ? <ErrorState onRetry={onRetry} /> : !Array.isArray(history)
      ? <p role="status">Loading activity…</p>
      : <div ref={viewport}>
        <span className="sr-only" role="status">{visibleCount} {visibleCount === 1 ? "event" : "events"}</span>
        <div key={filter} className="eqh-months">
          {groups.length === 0 && <CompactEmpty icon={<ClockCounterClockwise size={18} />} heading={filter === "chases" ? "No chases recorded" : "No activity recorded"} text={filter === "all" ? "There are no entries yet." : "Select All activity to see the full history."} />}
          {groups.map(([label, events]) => <div key={label}>
            <h5>{label}</h5>
            <ol aria-label={label}>{events.map(event => <TimelineEvent key={event.id} event={event} preview={onOpenMessage} />)}</ol>
          </div>)}
        </div>
      </div>}
  </section>;
}
