"use client";

import { useId, useLayoutEffect, useRef, useState, useTransition, type ReactNode } from "react";
import { ArrowLeft, CalendarBlank, Clock, Prohibit, X, CheckCircle } from "@phosphor-icons/react";
import type { WithdrawalReason } from "@prisma/client";
import { Button } from "@/components/arc/button/button";
import { CountBadge } from "@/components/ui/CountBadge";
import { DateField } from "@/components/ui/DateField";
import { GlassDrawer } from "@/components/ui/GlassDrawer";
import { Accordion } from "@/components/ui/Accordion";
import { AttentionPropertyLink, Overflow } from "@/app/dev/components/align/hub/rows";
import { ResumeFileModal } from "@/components/transaction/ResumeFileModal";
import { WithdrawFileModal } from "@/components/transaction/WithdrawFileModal";
import { useShellFeedback } from "@/components/layout/futureglass/shell-feedback";
import { useHubRowFocus } from "@/app/dev/components/align/hub/useHubRowFocus";
import { CompactEmpty, ErrorState, RowSkeleton } from "@/app/dev/components/align/hub/states";
import { useAutoAnimate } from "@formkit/auto-animate/react";
import "@/components/reminders/fg/reminders-fg.css";
import "./hub-operational.css";

export type Queue = "risk" | "mortgage" | "filing" | "reviews" | "quiet";
export type Availability = "ready" | "loading" | "unavailable";
export type Item = {
  id: string; title: string; secondary: string; reason: string; timing: string;
  exchange?: string; signal?: string; duration?: string; timingTone?: "warning" | "muted"; hold?: boolean; href?: string;
  conflict?: "confirmed" | "potential";
  transactionId?: string; signature?: string; reviewId?: string;
  filing?: { ids: string[]; candidates: { id: string; label: string }[]; preview: string };
};
export type QueueOperation =
  | { kind: "dismiss" | "done" }
  | { kind: "file"; candidate: string }
  | { kind: "defer"; value: string | number | null }
  | { kind: "resume"; keepPaused: boolean }
  | { kind: "withdraw"; reason: WithdrawalReason; note: string | null };
export type QueueResult = { ok: true; warning?: string } | { ok: false; error?: string; remainingIds?: string[] };
export type QueueData = { queue: Queue; title?: string; availability: Availability; rows: Item[]; initiallyOpen?: boolean };
export type QueueHandler = (queue: Queue, item: Item, operation: QueueOperation) => Promise<QueueResult>;
function todayInputDate() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
}

type Detail = { item: Item; action: "file" | "property" | "resume" | "withdraw" };

function queueItemCount(items: Item[]) {
  return items.reduce((total, item) => total + (item.filing?.ids.length ?? 1), 0);
}

function ReviewDatePanel({ item, back, save, pending, error }: {
  item: Item;
  back: () => void;
  save: (date: string) => void;
  pending: boolean;
  error?: string;
}) {
  const [date, setDate] = useState("");
  const min = todayInputDate();
  const heading = useId();
  return <form className="hop-date-panel" aria-labelledby={heading} aria-busy={pending}
    onSubmit={(event) => {
      event.preventDefault();
      if (date && date >= min && !pending) save(date);
    }}>
    <div className="hop-date-heading">
      <Button type="button" variant="ghost" size="sm" aria-label="Back to actions" data-panel-focus
        aria-disabled={pending} onClick={() => { if (!pending) back(); }}><ArrowLeft size={16} aria-hidden /></Button>
      <h4 id={heading}>{item.hold ? "Set a hold review date" : "Pick a new review date"}</h4>
    </div>
    <div className="hop-date-context">
      <p>{item.title}</p>
      {item.timing && <p className="hop-meta">{item.timing}</p>}
    </div>
    <DateField aria-label="New review date" className="agent-input" style={{ width: "100%" }}
      min={min} value={date} required readOnly={pending} onChange={(event) => setDate(event.target.value)} />
    {error && <p className="hop-row-error" role="alert">{error}</p>}
    <div className="hop-date-actions">
      <Button type="button" variant="ghost" size="sm" disabled={pending} onClick={back}>Back</Button>
      <Button type="submit" size="sm" disabled={!date || date < min || pending}>{pending ? "Saving date…" : "Save date"}</Button>
    </div>
  </form>;
}
export const ORDER: Queue[] = ["risk", "mortgage", "filing", "reviews", "quiet"];
export const TITLES: Record<Queue, string> = {
  risk: "Files at risk", mortgage: "Mortgage offers expiring", filing: "Needs filing",
  reviews: "Files to review", quiet: "Files gone quiet",
};
const EMPTY: Record<Queue, string> = {
  risk: "No stalled sales flagged", mortgage: "No offers flagged for expiry", filing: "No emails to file",
  reviews: "No reviews due", quiet: "No engagement follow-ups flagged",
};

export function OperationalQueueCard({ queue, title: titleOverride, rows, availability, initiallyOpen = false, onAction, onRetry, onResolved, reviewsHref, simulateNavigation, focusRequest, onPartialFiling }: QueueData & {
  onAction: QueueHandler;
  onRetry: (queue: Queue) => void;
  onResolved: (queue: Queue, id: string) => void;
  reviewsHref?: string;
  simulateNavigation?: boolean;
  focusRequest?: number;
  onPartialFiling?: (id: string, remainingIds: string[]) => void;
}) {
  const id = useId();
  const title = titleOverride ?? TITLES[queue];
  const feedback = useShellFeedback();
  const [remainingById, setRemainingById] = useState<Record<string, string[]>>({});
  const items = rows.map((item) => item.filing && remainingById[item.id]
    ? { ...item, filing: { ...item.filing, ids: item.filing.ids.filter((id) => remainingById[item.id].includes(id)) } }
    : item);
  const [pending, startTransition] = useTransition();
  const count = queueItemCount(items);
  const [open, setOpen] = useState(initiallyOpen);
  const [limit, setLimit] = useState(3);
  const [itemsRef] = useAutoAnimate<HTMLUListElement>();
  const [detail, setDetail] = useState<Detail | null>(null);
  const [file, setFile] = useState("");
  const card = useRef<HTMLElement>(null);
  const [error, setError] = useState<{ id: string; message: string; inline?: boolean } | null>(null);
  const expandable = availability === "ready" && items.length > 0;
  useLayoutEffect(() => {
    if (!focusRequest) return;
    setOpen(true);
    card.current?.focus();
  }, [focusRequest]);

  function show(item: Item, action: Detail["action"]) {
    setError(null);
    setFile("");
    setDetail({ item, action });
  }

  function resolve(item: Item, operation: QueueOperation, message: string, onSuccess?: () => void) {
    if (pending) return;
    setError(null);
    const status = feedback.publish({ title: "Updating " + (queue === "filing" ? "filing queue" : "operational check") });
    startTransition(async () => {
      try {
        const result = await onAction(queue, item, operation);
        if (!result.ok) {
          const remainingIds = result.remainingIds;
          if (remainingIds) {
            if (onPartialFiling) onPartialFiling(item.id, remainingIds);
            else setRemainingById((previous) => ({ ...previous, [item.id]: remainingIds }));
          }
          const message = result.error ?? "Couldn’t complete this action. Try again.";
          setError({ id: item.id, message, inline: !!onSuccess });
          status.fail("Action unsuccessful", message);
          return;
        }
        onSuccess?.();
        onResolved(queue, item.id);
        setError(null);
        setDetail(null);
        if (result.warning) status.fail(message, result.warning);
        else status.succeed(message);
      } catch {
        const message = "Couldn’t complete this action. Try again.";
        setError({ id: item.id, message, inline: !!onSuccess });
        status.fail("Action unsuccessful", message);
      }
    });
  }

  function menu(item: Item): Parameters<typeof Overflow>[0]["items"] {
    if (queue === "reviews") return [
      ...(item.hold ? [
        { key: "week", icon: <Clock size={15} />, title: "Wait another week", onClick: () => resolve(item, { kind: "defer", value: 7 }, "Hold extended") },
        { key: "fortnight", icon: <Clock size={15} />, title: "Wait two more weeks", onClick: () => resolve(item, { kind: "defer", value: 14 }, "Hold extended") },
      ] : [{ key: "week", icon: <Clock size={15} />, title: "Snooze for a week", onClick: () => resolve(item, { kind: "defer", value: 7 }, "Review snoozed") }]),
      { key: "date", icon: <CalendarBlank size={15} />, title: "Pick a new date",
        renderPanel: ({ back, close }) => <ReviewDatePanel item={item} pending={pending}
          error={error?.id === item.id && error.inline ? error.message : undefined}
          back={() => { setError(null); back(); }}
          save={(date) => resolve(item, { kind: "defer", value: date }, item.hold ? "Hold extended" : "Review rescheduled", () => {
            close();
            card.current?.focus({ preventScroll: true });
          })} /> },
      ...(item.hold ? [
        { key: "indefinite", icon: <Clock size={15} />, title: "Hold indefinitely", onClick: () => resolve(item, { kind: "defer", value: null }, "Hold extended") },
        { key: "withdraw", icon: <Prohibit size={15} />, title: "Withdraw the file", danger: true, onClick: () => show(item, "withdraw") },
      ] : []),
    ];
    return [{ key: "dismiss", icon: <X size={15} />, title: "Dismiss", sub: queue === "filing" ? "Remove this suggestion from the filing queue." : "Hide for two weeks if the same alert still applies.", onClick: () => resolve(item, { kind: "dismiss" }, queue === "filing" ? "Email dismissed" : "Alert dismissed") }];
  }

  function openProperty(item: Item) {
    if (item.href) window.location.assign(item.href);
    else show(item, "property");
  }

  function primaryAction(item: Item) {
    if (queue === "filing") return show(item, "file");
    if (item.hold) return show(item, "resume");
    resolve(item, { kind: "done" }, "Review done");
  }

  const statusText = availability === "loading" ? "Checking…" : availability === "unavailable" ? "Unavailable" : !items.length ? EMPTY[queue] : undefined;
  return (
    <section ref={card} tabIndex={-1} className="hw-card fg-surface hop-card" data-queue={queue} aria-labelledby={id + "-title"}>
      <Accordion open={open && expandable} onOpenChange={setOpen}>
        {expandable ? <Accordion.Header className="hop-card-header"
          aria-label={`${open ? "Collapse" : "Expand"} ${title}`}>
          <div className="hop-card-title">
            <h3 id={id + "-title"} className="hw-card-title">{title}</h3>
            {!open && <span className="hop-meta hop-summary">{items[0].title}</span>}
          </div>
          <CountBadge variant="reminders" value={count} tone={queue === "risk" ? "danger" : queue === "mortgage" ? "warning" : "neutral"} />
        </Accordion.Header> : <header className="hop-card-header">
          <h3 id={id + "-title"} className="hw-card-title">{title}</h3>
          <span role="status" className="hop-meta">{statusText}</span>
        </header>}
        {availability === "loading" && <div aria-busy="true"><RowSkeleton rows={2} /></div>}
        {availability === "unavailable" && <ErrorState onRetry={() => { onRetry(queue); setOpen(true); }} />}
        <Accordion.Body inert={!open || !expandable}>
          <ul className="hop-items" ref={itemsRef}>
          {items.slice(0, limit).map((item) => {
            const label = queue === "filing" ? "Review email" : item.hold ? "Take off hold" : "Mark done";
            const property = item.href || !simulateNavigation
              ? <AttentionPropertyLink address={[item.title, item.secondary].filter(Boolean).join(", ")} href={item.href} />
              : <button type="button" className="hw-prop hop-fixture-property" onClick={() => openProperty(item)}>
                  <span className="hw-prop-l1">{item.title}</span>
                  {item.secondary && <span className="hw-prop-town">{item.secondary}</span>}
                </button>;
            const action = <Button type="button" size="sm" variant="ghost" disabled={pending}
              aria-label={`${label}: ${item.title}`} onClick={() => primaryAction(item)}>{label}</Button>;
            const overflow = <Overflow circular items={menu(item).map((entry) => ({ ...entry, disabled: pending || entry.disabled }))}
              label={`More actions: ${item.title}`} />;
            return <li key={item.id} className="hop-item" data-hub-row={queue + ":" + item.id}>
              {queue === "risk" && <>
                <div className="hop-row-main">
                  {property}
                  <p className={item.duration ? "hop-duration hop-risk-duration" : "hop-emphasis"}>{item.duration ?? item.reason}</p>
                  <div className="hop-meta-line">
                    {item.duration && <span>{item.reason}</span>}
                    <span>{item.timing}</span>
                  </div>
                </div>
                <div className="hop-row-tools">{overflow}</div>
              </>}
              {queue === "mortgage" && <>
                <div className="hop-row-main">
                  {property}
                  {item.conflict && <p className="hop-mortgage-warning" data-tone={item.conflict === "confirmed" ? "danger" : "warning"}>
                    {item.conflict === "confirmed" ? "Offer expires before expected exchange" : "Potential conflict with expected exchange"}
                  </p>}
                  <p className="hop-mortgage-party">{item.reason}</p>
                  <div className="hop-mortgage-dates">
                    <span className="hop-expiry">{item.timing}</span>
                    {item.exchange && <span>{item.exchange}</span>}
                  </div>
                </div>
                <div className="hop-row-tools">
                  {item.duration && <span className="hop-duration" data-tone={item.timingTone}>{item.duration}</span>}
                  {overflow}
                </div>
              </>}
              {queue === "filing" && <>
                <div className="hop-row-main">
                  <p className="hop-emphasis">{item.title}</p>
                  {item.secondary && <p className="hop-meta">{item.secondary}</p>}
                  <div className="hop-filing-match">
                    <span className="hop-mortgage-party">{item.reason}</span>
                    <span className="hop-meta">{item.timing}</span>
                  </div>
                </div>
                <div className="hop-row-tools">{action}{overflow}</div>
              </>}
              {queue === "reviews" && <>
                <div className="hop-row-main">
                  <div className="hop-meta-line">
                    <span className="hop-review-type" data-hold={item.hold || undefined}>{item.signal}</span>
                    <span>{item.timing}</span>
                  </div>
                  {item.reason && <p className="hop-emphasis">{item.reason}</p>}
                  {property}
                </div>
                <div className="hop-row-tools">{action}{overflow}</div>
              </>}
              {queue === "quiet" && <>
                <div className="hop-row-main">
                  <p className="hop-emphasis">{item.reason}</p>
                  {property}
                  {(item.timing || item.duration) && <div className="hop-meta-line">
                    <span>{item.timing}</span>
                    {item.duration && <span className="hop-duration" data-tone={item.timingTone}>{item.duration}</span>}
                  </div>}
                </div>
                <div className="hop-row-tools">{overflow}</div>
              </>}
              {error?.id === item.id && !error.inline && <p className="hop-row-error" role="alert">{error.message}</p>}
            </li>;
          })}
        </ul>
        {items.length > 3 && <div className="hop-footer">
          <span className="hop-meta">{Math.min(items.length, limit)} of {items.length} shown</span>
          {limit < items.length && <button type="button" className="hw-more hw-attention-more"
            onClick={() => setLimit((value) => value + 5)}>Show {Math.min(5, items.length - limit)} more</button>}
          {limit > 3 && <button type="button" className="hw-more hw-attention-more"
            onClick={() => setLimit(3)}>Show fewer</button>}
        </div>}
        {queue === "reviews" && <div className="hop-footer"><button type="button" className="hw-more hw-attention-more"
          onClick={() => openProperty({ ...items[0], href: reviewsHref, title: "Reviews in To-Do", secondary: "Reviews destination", reason: "Open the full Reviews collection.", timing: "" })}>All reviews on To-Do</button></div>}
        </Accordion.Body>
      </Accordion>
      {detail && (detail.action === "resume" ?
        <ResumeFileModal glass address={detail.item.title} onCancel={() => setDetail(null)} onResume={(keepPaused) => resolve(detail.item, { kind: "resume", keepPaused }, "File active again")} />
        : detail.action === "withdraw" ?
          <WithdrawFileModal glass onCancel={() => setDetail(null)} onConfirm={(reason, note) => resolve(detail.item, { kind: "withdraw", reason, note }, "File withdrawn")} />
        : <GlassDrawer open mode="modal" futureGlassForm title={detail.action === "file" ? "Review email" : "Destination preview"}
          subtitle={detail.item.title} onClose={() => setDetail(null)}
          footer={<>
            <Button variant="ghost" onClick={() => setDetail(null)}>{detail.action === "property" ? "Close" : "Cancel"}</Button>
            {detail.action === "file" && !!detail.item.filing?.candidates.length &&
              <Button disabled={!file || pending} onClick={() => resolve(items.find((row) => row.id === detail.item.id) ?? detail.item, { kind: "file", candidate: file }, "Email filed")}>File email</Button>}
          </>}>
          <div className="hop-detail">
            <p>{detail.item.secondary}</p>
            <p>{detail.action === "file" ? detail.item.filing?.preview : detail.item.reason}</p>
            <p className="hop-meta">{detail.item.timing}</p>
            {detail.item.exchange && <p className="hop-meta">{detail.item.exchange}</p>}
            {detail.action === "file" && !!detail.item.filing?.candidates.length && <fieldset>
              <legend>File to</legend>
              {detail.item.filing?.candidates.map((option) =>
                <label className="hop-choice" key={option.id}><input type="radio" name={id + "-file"} value={option.id} checked={file === option.id}
                  onChange={() => setFile(option.id)} />{option.label}</label>)}
            </fieldset>}
            {detail.action === "file" && !detail.item.filing?.candidates.length &&
              <p>Open the sale to file this email, or dismiss the suggestion from the queue.</p>}
            {error?.id === detail.item.id && <p className="hop-row-error" role="alert">{error.message}</p>}
          </div>
        </GlassDrawer>)}
    </section>
  );
}

export function HubOperationalSection({ queues, onAction, onRetry, reviewsHref, simulateNavigation, compact = false, initiallyShowDetails = false }: {
  queues: QueueData[];
  onAction: QueueHandler;
  onRetry: (queue: Queue) => void;
  reviewsHref?: string;
  simulateNavigation?: boolean;
  compact?: boolean;
  initiallyShowDetails?: boolean;
}) {
  const [dismissed, setDismissed] = useState<Partial<Record<Queue, Set<string>>>>({});
  const [sectionRef] = useAutoAnimate<HTMLElement>();
  const [detailsOpen, setDetailsOpen] = useState(initiallyShowDetails);
  const [remainingFiling, setRemainingFiling] = useState<Record<string, string[]>>({});
  const detailsId = useId();
  const { region, beforeRemove, rememberFocus } = useHubRowFocus();
  const [requestedQueue, setRequestedQueue] = useState<{ queue: Queue; request: number } | null>(null);
  const visible = queues.map(({ rows, ...entry }) => ({
    ...entry,
    rows: rows.filter((item) => !dismissed[entry.queue]?.has(item.id)).map((item) => {
      const remaining = remainingFiling[item.id];
      return entry.queue === "filing" && item.filing && remaining
        ? { ...item, filing: { ...item.filing, ids: item.filing.ids.filter((id) => remaining.includes(id)) } }
        : item;
    }),
  }));
  if (!visible.length) return null;
  const allClear = visible.every((entry) => entry.availability === "ready" && entry.rows.length === 0);
  function onResolved(queue: Queue, id: string) {
    if (compact) beforeRemove(queue + ":" + id);
    setDismissed((current) => ({ ...current, [queue]: new Set([...current[queue] ?? [], id]) }));
  }
  const categories = visible.map(({ title, queue }) => title ?? TITLES[queue]).join(", ");
  const cards = <div className="hop-grid">
    {visible.map((entry) => <OperationalQueueCard key={entry.queue} {...entry} focusRequest={requestedQueue?.queue === entry.queue ? requestedQueue.request : undefined} reviewsHref={reviewsHref} simulateNavigation={simulateNavigation}
      onAction={onAction} onRetry={onRetry} onResolved={onResolved}
      onPartialFiling={compact && entry.queue === "filing" ? (id, ids) => setRemainingFiling((current) => ({ ...current, [id]: ids })) : undefined} />)}
  </div>;

  if (compact) {
    const showDetails = !allClear && detailsOpen;
    return (
      <section ref={region} onFocusCapture={(event) => rememberFocus(event.target)} className="hop-section hop-pipeline-checks" data-details-open={showDetails || undefined} aria-label="Operational checks">
        <div className="hw-card fg-surface">
          <div className="hw-card-head"><h2 className="hw-card-title" data-hub-focus-fallback tabIndex={-1}>Operational checks</h2></div>
          {allClear ? (
            <CompactEmpty icon={<CheckCircle size={15} weight="fill" />} heading="No follow-up needed"
              text={categories} tone="positive" />
          ) : (
            <div className="hop-pipeline-summary">
              <dl className="hop-pipeline-counts">
                {visible.map(({ queue, title, availability, rows }) => (
                  <div key={queue}>
                    <dt>{availability === "unavailable" || rows.length > 0 ? (
                        <Button type="button" size="xs" variant="ghost" className="hop-pipeline-queue-link"
                          aria-controls={detailsId} onClick={() => {
                            setDetailsOpen(true);
                            setRequestedQueue((current) => ({ queue, request: (current?.request ?? 0) + 1 }));
                          }}>{title ?? TITLES[queue]}</Button>
                      ) : title ?? TITLES[queue]}</dt>
                    <dd data-availability={availability}>
                      {availability === "loading" ? "Checking…" : availability === "unavailable" ? "Unavailable" : queueItemCount(rows)}
                    </dd>
                  </div>
                ))}
              </dl>
              <Button type="button" size="sm" variant="ghost" aria-expanded={showDetails} aria-controls={detailsId}
                onClick={() => { if (showDetails) setRequestedQueue(null); setDetailsOpen((open) => !open); }}>
                {showDetails ? "Hide checks" : "Show checks"}
              </Button>
            </div>
          )}
        </div>
        <div id={detailsId} hidden={!showDetails}>{!allClear && cards}</div>
      </section>
    );
  }

  return <section ref={sectionRef} className="hop-section" aria-label="Operational checks">
    <h2 className="hw-card-title hop-section-title">Operational checks</h2>
    {allClear ? <div className="hw-card fg-surface">
      <CompactEmpty icon={<CheckCircle size={15} weight="fill" />} heading="No follow-up needed"
        text={categories} tone="positive" />
    </div> : cards}
  </section>;
}

export function HubChecksPipelineLayout({ checks, pipeline }: { checks: ReactNode; pipeline: ReactNode }) {
  return <div className="hop-pipeline-composition">
    <div className="hop-pipeline-layout">
      <div className="hop-pipeline-slot">{checks}</div>
      <div className="hop-pipeline-chart">{pipeline}</div>
    </div>
  </div>;
}
