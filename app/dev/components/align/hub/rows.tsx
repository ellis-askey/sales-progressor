"use client";

// rows.tsx — the canonical operational row for the Future Glass Hub (Reminders,
// Surveys, Enquiries and Today's diary share it). Three deliberately composed groups,
// not table columns:
//   • Property      — address on one line, town/postcode beneath (medium weight).
//   • Requirement   — the outstanding thing on its primary line, with its urgency
//                     DIRECTLY beneath it: a small semantic dot + quiet, AA-coloured,
//                     regular-weight status text. The urgency belongs to the
//                     requirement, never the property.
//   • Actions       — snooze (icon) · Chase (quiet coral-ink text) · overflow (icon),
//                     vertically centred against the whole row.
// Relationships come from typography, spacing, alignment and proximity — no vertical
// dividers. The whole row gets a single canonical hover tint (see hub.css). Every
// audited action, panel, busy / success / error / retry / row-removal state is
// preserved. Urgency is informational: no pills, no tint, no pointer, no hover.

import { useLayoutEffect, useRef, useState, type KeyboardEventHandler, type ReactNode } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { DotsThree, DotsThreeVertical, Clock, Check, ArrowsClockwise, CircleNotch, CalendarPlus, DesktopTower, EnvelopeSimpleOpen, Prohibit, UserPlus, Warning } from "@phosphor-icons/react";
import { InlineStepConfirmation } from "@/components/milestones/InlineStepConfirmation";
import { Checkbox } from "@/components/ui/Checkbox";
import { DateField } from "@/components/ui/DateField";
import { PersonPicker } from "@/components/ui/PersonPicker";
import { PropertyThumb } from "@/components/ui/PropertyThumb";
import { Popover } from "@/components/ui/Popover";
import { Button } from "@/components/arc/button/button";
import { SnoozeMenu, type SnoozeChoice } from "@/components/reminders/SnoozeMenu";
import type { AttentionRow, SurveyRow, EnquiryRow, DiaryEvent, WorkspaceCallbacks, ActionResult } from "./types";


const todayISO = () => new Date().toISOString().slice(0, 10);
export function ExchangeDateEditor({ date, informed, busy, error, onDateChange, onInformedChange, onCancel, onSave }: {
  date: string;
  informed: boolean;
  busy: boolean;
  error?: string | null;
  onDateChange: (date: string) => void;
  onInformedChange: (informed: boolean) => void;
  onCancel: () => void;
  onSave: () => Promise<void>;
}) {
  return (
    <div className="hw-panel hw-exchange-date-panel">
      <div className="hw-exchange-date-fields">
        <DateField className="agent-input" aria-label="New expected exchange date" min={todayISO()}
          value={date} disabled={busy} onChange={(event) => onDateChange(event.target.value)} />
        <Checkbox checked={informed} disabled={busy} label="I've spoken to both parties" onChange={onInformedChange} />
      </div>
      <div className="hw-panel-foot">
        <Button type="button" variant="ghost" size="sm" disabled={busy} onClick={onCancel}>Cancel</Button>
        <Button type="button" size="sm" disabled={busy || !date || !informed} onClick={onSave}>
          {busy ? "Saving…" : "Save date"}
        </Button>
      </div>
      {error && <p role="alert" className="hw-error-s">{error}</p>}
    </div>
  );
}

const splitAddr = (a: string) => { const [l1, ...rest] = a.split(","); return { l1: l1.trim(), town: rest.join(",").trim() }; };

// Urgency key → the semantic treatment (dot hue + AA-safe ink text). Driven in CSS by
// data-u so the tokens stay the single source (see hub.css).
type Urg = "attention" | "warn" | "info" | "hold" | "pending" | "neutral" | "ok";

// ── property group (address primary, town beneath) ──
export function AttentionPropertyLink({ address, href, photoUrl }: { address: string; href?: string; photoUrl?: string | null }) {
  const { l1, town } = splitAddr(address);
  const content = <>
    {photoUrl !== undefined && <span className="hw-prop-thumb"><PropertyThumb photoUrl={photoUrl} size={36} /></span>}
    <span className="hw-prop-copy"><span className="hw-prop-l1">{l1}</span>{town && <span className="hw-prop-town">{town}</span>}</span>
  </>;
  if (!href) return <span className="hw-prop">{content}</span>;
  return (
    <a className="hw-prop" href={href} target={href.startsWith("#") ? undefined : "_blank"} rel="noreferrer" title={address}>
      {content}
    </a>
  );
}

// ── requirement group (outstanding line + urgency beneath) ──
export function AttentionRequirement({ line, urgency, label, lineTitle }: { line: string; urgency: Urg; label: string; lineTitle?: string }) {
  return (
    <div className="hw-req">
      <span className="hw-req-line" title={lineTitle}>{line}</span>
      <span className="hw-urgency" data-u={urgency}>
        <span className="hw-dot" aria-hidden />
        <span className="hw-status">{label}</span>
      </span>
    </div>
  );
}

// ── overflow menu ──
type PanelControls = { back: () => void; close: () => void };
type MenuItem = { renderPanel?: (controls: PanelControls) => ReactNode; key: string; icon?: ReactNode; title: string; sub?: string; danger?: boolean; disabled?: boolean; onClick?: () => void };
export function ActionPopoverSurface({ children, inline = false, onKeyDown, role }: { children?: ReactNode; inline?: boolean; onKeyDown?: KeyboardEventHandler<HTMLDivElement>; role?: 'menu' }) {
  return <div className={inline ? "hw-menu !static min-h-16 max-w-full" : "hw-menu hw-menu-portalled"} role={role} onKeyDown={onKeyDown}>{children}</div>;
}

function OverflowContent({ items, close, restoreFocus, navigable }: {
  items: MenuItem[];
  close: () => void;
  restoreFocus: () => void;
  navigable: boolean;
}) {
  const [panelKey, setPanelKey] = useState<string>();
  const panel = items.find((item) => item.key === panelKey);
  const content = useRef<HTMLDivElement>(null);
  const returnTo = useRef<string | undefined>(undefined);
  const [height, setHeight] = useState<number>();
  const reduced = useReducedMotion();

  useLayoutEffect(() => {
    const node = content.current;
    if (!node) return;
    const measure = () => setHeight(node.offsetHeight);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(node);
    return () => observer.disconnect();
  }, [navigable, panelKey]);

  useLayoutEffect(() => {
    if (panelKey) content.current?.querySelector<HTMLElement>("[data-panel-focus]")?.focus({ preventScroll: true });
    else if (returnTo.current) {
      Array.from(content.current?.querySelectorAll<HTMLButtonElement>("[data-overflow-key]") ?? [])
        .find((button) => button.dataset.overflowKey === returnTo.current)?.focus({ preventScroll: true });
      returnTo.current = undefined;
    }
  }, [panelKey]);

  function back() {
    returnTo.current = panelKey;
    setPanelKey(undefined);
  }

  const menu = <ActionPopoverSurface role={navigable && !panel ? "menu" : undefined} onKeyDown={(event) => {
    if (event.key === "Escape") {
      restoreFocus();
      return;
    }
    if (panel || !["ArrowDown", "ArrowUp", "Home", "End"].includes(event.key)) return;
    const options = Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>("button:not(:disabled)"));
    if (!options.length) return;
    const active = options.indexOf(document.activeElement as HTMLButtonElement);
    const next = event.key === "Home" ? 0 : event.key === "End" ? options.length - 1
      : (active + (event.key === "ArrowDown" ? 1 : -1) + options.length) % options.length;
    event.preventDefault();
    options[next].focus();
  }}>
    {panel?.renderPanel ? panel.renderPanel({ back, close }) : items.map((it) => (
        <button key={it.key} type="button" role="menuitem" className="hw-menu-item" data-danger={it.danger || undefined}
          data-overflow-key={it.key} aria-haspopup={it.renderPanel ? "dialog" : undefined}
          disabled={it.disabled} onClick={() => {
            if (it.renderPanel) setPanelKey(it.key);
            else { close(); restoreFocus(); it.onClick?.(); }
          }}>
          <span className="hw-menu-ic" aria-hidden>{it.icon}</span>
          <span><span className="hw-menu-t">{it.title}</span>{it.sub ? <span className="hw-menu-s">{it.sub}</span> : null}</span>
        </button>
      ))}
  </ActionPopoverSurface>;
  if (!navigable) return menu;
  return <motion.div initial={false} animate={{ height: height ?? "auto" }}
    transition={{ duration: reduced ? 0 : 0.2, ease: "easeOut" }} style={{ overflow: "hidden" }}>
    <motion.div key={panelKey ?? "menu"} ref={content} initial={reduced ? false : { opacity: 0.65, x: panelKey ? 5 : -5 }}
      animate={{ opacity: 1, x: 0 }} transition={{ duration: reduced ? 0 : 0.18, ease: "easeOut" }}>
      {menu}
    </motion.div>
  </motion.div>;
}

export function Overflow({ items, label = "More actions", circular = false, direction = "horizontal" }: { items: MenuItem[]; label?: string; circular?: boolean; direction?: "horizontal" | "vertical" | "responsive" }) {
  const trigger = useRef<HTMLButtonElement>(null);
  if (!items.length) return null;
  const navigable = items.some((item) => !!item.renderPanel);
  const restoreFocus = () => trigger.current?.focus({ preventScroll: true });
  return (
    <Popover placement="bottom-end" width={260} bare observeSize={navigable} preset={navigable ? "popover" : "menu"} focusFirstOnKeyboardOpen trigger={(open) =>
      <button ref={trigger} type="button" className={circular ? "agent-icon-btn agent-icon-btn-md" : "hw-icbtn"}
        aria-label={label} aria-haspopup={navigable ? "dialog" : "menu"} aria-expanded={open}>{direction !== "vertical" && <DotsThree size={18} weight="bold" className={direction === "responsive" ? "hw-dots-wide" : undefined} aria-hidden />}{direction !== "horizontal" && <DotsThreeVertical size={18} weight="bold" className={direction === "responsive" ? "hw-dots-narrow" : undefined} aria-hidden />}</button>
    }>
      {(close) => navigable
        ? <div role="dialog" aria-label={label}><OverflowContent items={items} close={close} restoreFocus={restoreFocus} navigable /></div>
        : <OverflowContent items={items} close={close} restoreFocus={restoreFocus} navigable={false} />}
    </Popover>
  );
}

// ── quiet inline text action with busy/result ──
export function AccountChaseButton({ label, ariaLabel, disabled, onClick, compactSecondary, variant = "ghost" }: {
  label: ReactNode; ariaLabel?: string; disabled?: boolean; onClick: () => void; compactSecondary?: boolean; variant?: "ghost" | "secondary";
}) {
  return <Button variant={variant} size="sm" className="hw-chase-ghost" data-compact-secondary={compactSecondary || undefined} aria-label={ariaLabel} disabled={disabled} onClick={onClick}>{label}</Button>;
}

function QuietAction({ label, busyLabel = "…", onRun, tone, ariaLabel, ghost = false, compactSecondary }: { label: string; busyLabel?: string; onRun: () => Promise<ActionResult>; tone?: "coral" | "danger"; ariaLabel?: string; ghost?: boolean; compactSecondary?: boolean }) {
  const [busy, setBusy] = useState(false); const [err, setErr] = useState<string | null>(null);
  const run = async () => {
    setBusy(true); setErr(null);
    const result = await onRun();
    setBusy(false);
    if (!result.ok) setErr(result.error ?? "Try again");
  };
  const content = busy ? <><CircleNotch size={13} className="hw-spin" /> {busyLabel}</> : label;
  return (
    <span className="hw-quiet-wrap">
      {ghost ? (
        <AccountChaseButton compactSecondary={compactSecondary} label={content} ariaLabel={ariaLabel} disabled={busy} onClick={run} />
      ) : (
        <button className="hw-quiet" data-t={tone === "coral" ? "coral" : undefined} data-tone={tone === "danger" ? "danger" : undefined} aria-label={ariaLabel} disabled={busy} onClick={run}>
          {content}
        </button>
      )}
      {err && <button className="hw-retry" onClick={run}>{err} · Retry</button>}
    </span>
  );
}

// ── Attention row (reminder / hold / unassigned / relist / chain) ──
export function AttentionRowView({ row, cb, onResolve, first }: { row: AttentionRow; cb: WorkspaceCallbacks; onResolve: (id: string) => void; first?: boolean }) {
  const [panel, setPanel] = useState<null | "confirm-date" | "extend" | "assign" | "resume" | "revise-exchange">(null);
  const [stepError, setStepError] = useState<string | null>(null);
  const [exchangeDate, setExchangeDate] = useState("");
  const [partiesInformed, setPartiesInformed] = useState(false);
  const [exchangeBusy, setExchangeBusy] = useState(false);
  const [assigning, setAssigning] = useState(false);
  const [edate, setEdate] = useState(""); const [assignee, setAssignee] = useState("");
  const run = async (p: Promise<ActionResult>) => { const r = await p; if (r.ok) onResolve(row.id); return r; };

  // requirement line + urgency (semantic, AA)
  let line: string, urgency: Urg, label: string, lineTitle: string | undefined;
  if (row.kind === "reminder") {
    line = row.milestone; lineTitle = undefined;
    if (row.urgency === "escalated") { urgency = "attention"; label = "Escalated"; }
    else if (row.urgency === "overdue") { urgency = "warn"; label = "Overdue"; }
    else { urgency = "info"; label = "Due today"; }
    if (row.exchangeContext) {
      const { date, daysPast } = row.exchangeContext;
      label = `Expected ${date}, ${daysPast} ${daysPast === 1 ? "day" : "days"} overdue`;
    }
    if (row.escalationTip) lineTitle = row.escalationTip;
  } else if (row.kind === "hold") {
    line = row.dueBack + (row.reason ? ` · ${row.reason}` : ""); urgency = "hold"; label = "On hold"; lineTitle = row.tip;
  } else if (row.kind === "unassigned") {
    line = `${row.agencyName ? row.agencyName + " · " : ""}Unclaimed ${row.waitText}`;
    urgency = row.level === "red" ? "attention" : row.level === "amber" ? "warn" : "pending"; label = "Needs assigning";
  } else if (row.kind === "relist") {
    line = row.detail; urgency = "info"; label = "New buyer";
  } else {
    line = row.detail; urgency = "pending"; label = "Chain setup";
  }

  return (
    <div className="hw-row" data-first={first || undefined}>
      <div className="hw-row-main" data-attention-row>
        <AttentionPropertyLink address={row.address} href={row.href} photoUrl={row.photoUrl ?? null} />
        {row.kind === "reminder" && row.needsContact
          ? <div className="hw-req"><span className="hw-req-line">{row.milestone}</span><span className="hw-urgency" data-u="neutral"><span className="hw-dot" aria-hidden /><span className="hw-status">Add a client to start chasing</span></span></div>
          : <AttentionRequirement line={line} urgency={urgency} label={label} lineTitle={lineTitle} />}
        <div className="hw-actions">
          {row.kind === "reminder" && row.exchangeOverdue && <>
            <div className="hw-attention-controls"><SnoozeMenu variant="hub-icon" showReason={false}
              onConfirm={async (choice) => (await run(cb.onSnoozeReminder(row, { ...choice, reason: undefined }))).ok}
              disabled={exchangeBusy} /></div>
            <div className="hw-attention-overflow"><Overflow circular direction="responsive" label="Exchange date actions" items={[
              { key: "set-date", icon: <CalendarPlus size={15} />, title: "Set a new date", sub: "Once you've spoken to both parties.", disabled: exchangeBusy, onClick: () => { setStepError(null); setPanel("revise-exchange"); } },
              row.readyToExchange
                ? { key: "ready", icon: <Check size={15} />, title: "Ready to exchange", sub: "Set a date with both parties instead.", disabled: true }
                : { key: "recalibrate", icon: <ArrowsClockwise size={15} />, title: "Recalibrate estimate", sub: "Re-estimate from today based on what's left.", disabled: exchangeBusy || panel === "revise-exchange", onClick: async () => {
                    setExchangeBusy(true);
                    try { await run(cb.onRecalcDate(row)); }
                    finally { setExchangeBusy(false); }
                  } },
            ]} /></div>
          </>}
          {row.kind === "reminder" && !row.exchangeOverdue && !row.needsContact && <ReminderRowActions
            onSnooze={async (choice) => (await run(cb.onSnoozeReminder(row, { ...choice, reason: choice.reason ?? undefined }))).ok}
            onChase={() => cb.onChase(row)}
            onMarkChased={() => run(cb.onMarkChased(row))}
            onConfirm={() => { setStepError(null); setPanel("confirm-date"); }}
          />}
          {row.kind === "reminder" && row.needsContact && <a className="hw-quiet" data-t="coral" href={row.href} target="_blank" rel="noreferrer">Add client</a>}
          {row.kind === "hold" && <>
            <div className="hw-attention-controls"><QuietAction label="Take off hold" busyLabel="Resuming" tone="coral" onRun={() => run(cb.onTakeOffHold(row, false))} />
            <button className="hw-quiet" onClick={() => setPanel(panel === "extend" ? null : "extend")}>Extend</button></div>
            <div className="hw-attention-overflow"><Overflow direction="responsive" items={[{ key: "paused", icon: <Check size={15} />, title: "Resume, keep emails paused", onClick: () => run(cb.onTakeOffHold(row, true)) }]} /></div>
          </>}
          {row.kind === "unassigned" && cb.can?.assign !== false && <Button type="button" variant="ghost" size="sm" className="hw-attention-editor-trigger" data-compact-secondary aria-expanded={panel === "assign"} disabled={assigning} onClick={() => { setStepError(null); setPanel(panel === "assign" ? null : "assign"); }}><UserPlus size={14} aria-hidden />Assign</Button>}
          {row.kind === "relist" && <QuietAction label="Acknowledge" busyLabel="…" tone="coral" onRun={() => run(cb.onAcknowledgeRelist(row))} />}
          {row.kind === "chain" && <QuietAction label="Mark as done" busyLabel="…" tone="coral" onRun={() => run(cb.onDismissChain(row))} />}
        </div>
      </div>
      {panel === "revise-exchange" && row.kind === "reminder" && row.exchangeOverdue && (
        <ExchangeDateEditor date={exchangeDate} informed={partiesInformed} busy={exchangeBusy} error={stepError}
          onDateChange={setExchangeDate} onInformedChange={setPartiesInformed} onCancel={() => setPanel(null)}
          onSave={async () => {
              setStepError(null);
              setExchangeBusy(true);
              try {
                const result = await run(cb.onReviseDate(row, exchangeDate, partiesInformed));
                if (result.ok) setPanel(null);
                else setStepError(result.error ?? "Could not save the exchange date.");
              } finally { setExchangeBusy(false); }
          }} />
      )}
      {panel === "confirm-date" && row.kind === "reminder" && (
        <InlineStepConfirmation onCancel={() => setPanel(null)} onConfirm={async (date) => {
          const result = await run(cb.onConfirmStep(row, date));
          if (result.ok) {
            setPanel(null);
            return { ok: true };
          }
          return { ok: false, error: result.missing?.length ? `Confirm ${result.missing.join(", ")} first.` : result.error ?? "Could not confirm the step." };
        }} />
      )}
      {panel === "extend" && row.kind === "hold" && (
        <div className="hw-panel"><div className="hw-panel-row"><DateField className="agent-input" value={edate} onChange={(e) => setEdate(e.target.value)} aria-label="Extend until" />
          <Button type="button" size="sm" disabled={!edate} onClick={async () => { if ((await run(cb.onExtendHold(row, edate))).ok) setPanel(null); }}>Set date</Button>
          <Button type="button" size="sm" variant="ghost" onClick={async () => { if ((await run(cb.onExtendHold(row, null))).ok) setPanel(null); }}>Indefinitely</Button>
          <Button type="button" size="sm" variant="ghost" onClick={() => setPanel(null)}>Cancel</Button></div></div>
      )}
      {panel === "assign" && row.kind === "unassigned" && (
        <div className="hw-panel hw-assignment-panel">
          <div className="hw-assignment-controls">
            {cb.assigneesStatus === "loading" ? <span role="status">Loading assignees…</span>
              : cb.assigneesStatus === "error" ? (
                <><span role="alert">Couldn’t load assignees.</span><Button type="button" size="sm" variant="secondary" onClick={cb.onRetryAssignees}>Retry</Button></>
              ) : cb.assignableUsers?.length ? (
                <PersonPicker people={cb.assignableUsers} value={assignee} onChange={setAssignee} disabled={assigning} />
              ) : <span role="status">No assignees available.</span>}
            <Button type="button" size="sm" variant="ghost" disabled={assigning} onClick={() => setPanel(null)}>Cancel</Button>
            <Button type="button" size="sm" disabled={assigning || cb.assigneesStatus === "loading" || cb.assigneesStatus === "error" || !cb.assignableUsers?.some((person) => person.id === assignee)}
              onClick={async () => {
                setStepError(null);
                setAssigning(true);
                try {
                  const result = await run(cb.onAssign(row, assignee));
                  if (result.ok) setPanel(null);
                  else setStepError(result.error ?? "Couldn’t assign. Try again.");
                } finally { setAssigning(false); }
              }}>{assigning ? "Saving…" : "Save"}</Button>
          </div>
          {stepError && <p className="hw-error-s" role="alert">{stepError}</p>}
        </div>
      )}
    </div>
  );
}

// ── Survey row ──
export function SurveyRowView({ row, cb, onResolve, first }: { row: SurveyRow; cb: WorkspaceCallbacks; onResolve: (id: string) => void; first?: boolean }) {
  const [panel, setPanel] = useState(false); const [date, setDate] = useState(row.eventDateISO ?? ""); const [keys, setKeys] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const noun = row.kind === "valuation" ? "Valuer" : "Surveyor";
  const run = async (p: Promise<ActionResult>) => { const r = await p; if (r.ok) onResolve(row.id); return r; };
  const items: MenuItem[] = [
    ...(row.kind === "valuation" ? [{ key: "desktop", icon: <DesktopTower size={15} />, title: "Desktop valuation (no visit)", sub: "Remote valuation. Buyer told; seller not notified.", onClick: () => run(cb.onBookingOutcome(row, "desktop")) }] : []),
    { key: "silent", icon: <EnvelopeSimpleOpen size={15} />, title: "Log it, don't email", sub: "Record it on the file. No emails.", onClick: () => run(cb.onBookingOutcome(row, "silent")) },
    ...(row.kind === "survey" ? [{ key: "nr", icon: <Prohibit size={15} />, title: "Not a real booking", sub: "Mark the survey not required (reversible).", danger: true, onClick: () => run(cb.onBookingOutcome(row, "not_required")) }] : []),
  ];
  return (
    <div className="hw-row" data-first={first || undefined}>
      <div className="hw-row-main" data-attention-row>
        <AttentionPropertyLink address={row.address} href={row.href} photoUrl={row.photoUrl ?? null} />
        <AttentionRequirement line={`${row.bookedBy} booked this for ${row.dateLabel}`} urgency="pending" label={row.kind === "valuation" ? "Valuation to confirm" : "Survey to confirm"} />
        <div className="hw-actions">
          {row.isPast ? <QuietAction label="Log it" busyLabel="Logging" tone="coral" onRun={() => run(cb.onBookingOutcome(row, "silent"))} />
            : <><Button type="button" variant="ghost" size="sm" className="hw-attention-editor-trigger" data-compact-secondary={panel ? undefined : true} aria-expanded={panel} disabled={saving} onClick={() => { setSaveError(null); setPanel((open) => !open); }}>{panel ? "Close" : "Confirm"}</Button><div className="hw-attention-overflow"><Overflow direction="responsive" items={items.map((item) => ({ ...item, disabled: saving || item.disabled }))} /></div></>}
        </div>
      </div>
      {panel && (
        <div className="hw-panel hw-exchange-date-panel">
          <div className="hw-exchange-date-fields">
            <DateField aria-label="Booking date" className="agent-input" value={date} disabled={saving} onChange={(e) => setDate(e.target.value)} />
            <Checkbox checked={keys} onChange={setKeys} disabled={saving} label={noun + " collecting keys from us"} />
          </div>
          <div className="hw-panel-foot">
            <Button type="button" size="sm" variant="ghost" disabled={saving} onClick={() => setPanel(false)}>Cancel</Button>
            <Button type="button" size="sm" disabled={saving || !date} onClick={async () => {
              setSaveError(null);
              setSaving(true);
              try {
                const result = await run(cb.onConfirmBooking(row, keys, date));
                if (result.ok) setPanel(false);
                else setSaveError(result.error ?? "Couldn’t confirm the booking. Try again.");
              } catch { setSaveError("Couldn’t confirm the booking. Try again."); }
              finally { setSaving(false); }
            }}>{saving ? "Confirming…" : "Confirm booking"}</Button>
          </div>
          {saveError && <p className="hw-error-s" role="alert">{saveError}</p>}
        </div>
      )}
    </div>
  );
}

// ── Enquiry row ──
export function EnquiryRowView({ row, cb, onResolve, first }: { row: EnquiryRow; cb: WorkspaceCallbacks; onResolve: (id: string) => void; first?: boolean }) {
  return (
    <div className="hw-row" data-first={first || undefined}>
      <div className="hw-row-main" data-attention-row>
        <AttentionPropertyLink address={row.address} href={row.href} photoUrl={row.photoUrl ?? null} />
        <AttentionRequirement line={row.withText} urgency={row.kind === "stalled" ? "warn" : "attention"} label={row.kind === "stalled" ? "Gone quiet" : "Chase again"} />
        <div className="hw-actions"><QuietAction label="Chase" busyLabel="Opening" tone="coral" ghost compactSecondary onRun={() => cb.onChaseEnquiry(row)} /></div>
      </div>
    </div>
  );
}

// ── Diary row ── (same anatomy; the accent dot carries exchange/completion identity,
// status text stays neutral — diary's meaning differs from reminder urgency.)
export function DiaryRowView({ ev, cb, onResolve, onSnooze, first }: { ev: DiaryEvent; cb: WorkspaceCallbacks; onResolve: (id: string) => void; onSnooze?: () => Promise<void>; first?: boolean }) {
  const [panel, setPanel] = useState<null | "confirm" | "revise" | "setdate">(null);
  const [cdate, setCdate] = useState(""); const [informed, setInformed] = useState(false); const [gate, setGate] = useState<string | null>(null); const [busy, setBusy] = useState(false);
  const { l1 } = splitAddr(ev.address); const isEx = ev.type === "exchange"; const accent: Urg = isEx ? "attention" : "ok";
  const showConfirm = ev.status === "ready" || (ev.status === "not_ready" && ev.type === "completion");
  const confirmLabel = isEx ? "Confirm exchange" : "Confirm completion";
  const run = async (p: Promise<ActionResult>) => { const r = await p; if (r.ok) onResolve(ev.transactionId); return r; };
  async function saveDiaryDate(pending: Promise<ActionResult>) {
    setBusy(true);
    try { if ((await pending).ok) setPanel(null); }
    finally { setBusy(false); }
  }
  async function confirmDiary() {
    setBusy(true);
    setGate(null);
    const result = await cb.onConfirmDiary(ev, isEx ? cdate : null);
    setBusy(false);
    if (result.ok) {
      setPanel(null);
      onResolve(ev.transactionId);
    } else {
      setGate(result.missing?.length ? `Not ready yet. Confirm ${result.missing.join(", ")} first.` : (result.error ?? "This file isn't ready yet."));
    }
  }
  const statusLabel = ev.status === "done" ? (isEx ? "Exchanged" : "Completed") : ev.status === "ready" ? "Ready" : "Not ready yet";

  const menu: MenuItem[] = [
    { key: "setdate", icon: <CalendarPlus size={15} />, title: "Set a new date", sub: isEx ? "Once you've spoken to both parties." : "Change the completion day.", onClick: () => setPanel(isEx ? "revise" : "setdate") },
    ...(isEx ? [ev.readyToExchange
      ? { key: "ready", icon: <Check size={15} />, title: "Ready to exchange", sub: "Set a date with both parties instead.", disabled: true }
      : { key: "recalc", icon: <ArrowsClockwise size={15} />, title: "Recalculate the date", sub: "Re-estimate from today.", onClick: () => run(cb.onRecalcDate(ev)) }] : []),
    ...(onSnooze ? [{ key: "snooze", icon: <Clock size={15} />, title: "Snooze for today", sub: "Hide it from today’s diary.", onClick: onSnooze }] : []),
    ...(ev.status === "not_ready" && isEx ? [{ key: "cx", icon: <Check size={15} />, title: "Confirm exchange", sub: "If it's actually done.", onClick: () => setPanel("confirm") }] : []),
  ];

  const overflow = ev.status !== "done" && <div className="hw-attention-overflow"><Overflow direction="responsive" items={menu} /></div>;

  return (
    <div className="hw-row hw-diary-row" data-first={first || undefined}>
      <div className="hw-row-main">
        <AttentionPropertyLink address={ev.address} href={ev.href} photoUrl={ev.photoUrl ?? null} />
        <div className="hw-req">
          <span className="hw-req-line">{isEx ? "Exchange" : "Completion"}</span>
          <span className="hw-urgency" data-u={ev.status === "done" ? accent : "neutral"}><span className="hw-dot" aria-hidden /><span className="hw-status">{statusLabel}</span></span>
        </div>
        <div className="hw-actions">
          {ev.status !== "done" && showConfirm && <button className="hw-quiet" data-strong data-t="coral" aria-label={confirmLabel} onClick={() => { setGate(null); setCdate(""); setPanel("confirm"); }}>Confirm</button>}
          {overflow}
        </div>
      </div>
      {panel === "confirm" && (
        <div className="hw-panel"><p className="hw-panel-copy">This marks {l1} as {isEx ? "exchanged" : "completed"} and lets the buyer and seller know.</p>
          {isEx && <div className="hw-panel-row"><DateField aria-label="Completion date" className="agent-input" min={todayISO()} value={cdate} onChange={(e) => setCdate(e.target.value)} /></div>}
          {gate && <div className="hw-gate" role="alert"><Warning size={13} weight="fill" /> {gate}</div>}
          {isEx ? (
            <div className="hw-panel-foot">
              <Button type="button" variant="ghost" size="sm" disabled={busy} onClick={() => setPanel(null)}>Cancel</Button>
              <Button type="button" size="sm" disabled={busy || !cdate} onClick={confirmDiary}>
                {busy ? "Confirming…" : confirmLabel}
              </Button>
            </div>
          ) : <div className="hw-panel-foot"><button className="hw-btn hw-btn-ghost" disabled={busy} onClick={() => setPanel(null)}>Cancel</button>
            <button className="hw-btn hw-btn-primary" disabled={busy || (isEx && !cdate)} onClick={confirmDiary}>{busy ? "Confirming…" : confirmLabel}</button></div>}</div>
      )}
      {panel === "revise" && (
        <ExchangeDateEditor date={cdate} informed={informed} busy={busy}
          onDateChange={setCdate} onInformedChange={setInformed} onCancel={() => setPanel(null)}
          onSave={() => saveDiaryDate(cb.onReviseDate(ev, cdate, informed))} />
      )}
      {panel === "setdate" && (
        <div className="hw-panel hw-panel-compact"><div className="hw-panel-row"><span className="hw-lbl" aria-hidden>Completion date</span><DateField aria-label="Completion date" className="agent-input" min={todayISO()} value={cdate} onChange={(e) => setCdate(e.target.value)} /></div>
          <div className="hw-panel-foot"><Button type="button" size="sm" variant="ghost" onClick={() => setPanel(null)}>Cancel</Button><Button type="button" size="sm" disabled={busy || !cdate} onClick={async () => { await saveDiaryDate(cb.onSetCompletionDate(ev, cdate)); }}>Set date</Button></div></div>
      )}
    </div>
  );
}

export function ReminderRowActions({ onSnooze, onChase, onMarkChased, onConfirm }: {
  onSnooze: (choice: SnoozeChoice) => void | boolean | Promise<void | boolean>;
  onChase: () => Promise<ActionResult>;
  onMarkChased: () => void;
  onConfirm: () => void;
}) {
  return (
    <>
      <div className="hw-attention-controls">
        <SnoozeMenu variant="hub-icon" onConfirm={onSnooze} />
        <QuietAction label="Chase" busyLabel="Opening" tone="coral" ghost compactSecondary onRun={onChase} />
      </div>
      <div className="hw-attention-overflow">
        <ReminderActionsPopover direction="responsive" onMarkChased={onMarkChased} onConfirm={onConfirm} />
      </div>
    </>
  );
}

export function ReminderActionsPopover({ onMarkChased, onConfirm, direction }: {
  direction?: "horizontal" | "vertical" | "responsive";
  onMarkChased: () => void;
  onConfirm: () => void;
}) {
  return <Overflow circular direction={direction} items={[
    { key: "chased", icon: <ArrowsClockwise size={15} />, title: "Mark as chased", sub: "Log a chase and move the next chase date. No email is sent.", onClick: onMarkChased },
    { key: "done", icon: <Check size={15} />, title: "Confirm step complete", sub: "Record the date this step was completed.", onClick: onConfirm },
  ]} />;
}
