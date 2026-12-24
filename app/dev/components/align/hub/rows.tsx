"use client";

import { AttentionUserPlus } from "@/components/ui/AttentionUserPlus";

// rows.tsx — the canonical operational row for the Future Glass Hub (Reminders,
// Surveys, Enquiries and Today's diary share it). Three deliberately composed groups,
// not table columns:
//   • Property      — address on one line, town/postcode beneath (medium weight).
//   • Requirement   — the outstanding thing on its primary line, with its urgency
//                     DIRECTLY beneath it: a small semantic dot + quiet, AA-coloured,
//                     regular-weight status text. The urgency belongs to the
//                     requirement, never the property.
//   • Actions       — snooze bell · chase envelope · overflow,
//                     vertically centred against the whole row.
// Relationships come from typography, spacing, alignment and proximity — no vertical
// dividers. The whole row gets a single canonical hover tint (see hub.css). Every
// audited action, panel, busy / success / error / retry / row-removal state is
// preserved. Urgency is informational: no pills, no tint, no pointer, no hover.

import { useId, useLayoutEffect, useRef, useState, type KeyboardEventHandler, type ReactNode } from "react";
import { AnimatePresence, motion, useIsPresent, useReducedMotion } from "framer-motion";
import { DotsThreeVertical, Clock, Check, ArrowsClockwise, CircleNotch, CalendarPlus, DesktopTower, EnvelopeSimpleOpen, Prohibit, Warning, Pen, X, Play, ThumbsUp, CheckCircle } from "@phosphor-icons/react";
import { InlineStepConfirmation } from "@/components/milestones/InlineStepConfirmation";
import { Checkbox } from "@/components/ui/Checkbox";
import { normalizePhone, titleCaseKeepAcronyms } from "@/lib/utils";
import { LabelInput } from "@/components/ui/LabelInput";
import { InlinePanelDate } from "@/components/ui/InlinePanelDate";
import { PersonPicker } from "@/components/ui/PersonPicker";
import { PropertyThumb } from "@/components/ui/PropertyThumb";
import { Popover, Tooltip } from "@/components/ui/Popover";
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
    <div className="hw-panel hw-panel-compact">
      <div className="hw-exchange-date-fields">
        <InlinePanelDate label="New expected exchange date" min={todayISO()}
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

export function splitAttentionAddress(address: string) {
  const [line, ...rest] = address.split(",");
  return { line: line.trim(), location: rest.join(",").trim() };
}

// Urgency key → the semantic treatment (dot hue + AA-safe ink text). Driven in CSS by
// data-u so the tokens stay the single source (see hub.css).
type Urg = "attention" | "warn" | "info" | "hold" | "pending" | "neutral" | "ok";

// ── property group (address primary, town beneath) ──
export function AttentionPropertyLink({ address, href, photoUrl }: { address: string; href?: string; photoUrl?: string | null }) {
  const { line: l1, location: town } = splitAttentionAddress(address);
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

export function Overflow({ items, label = "More actions", disabled }: { items: MenuItem[]; label?: string; disabled?: boolean }) {
  const trigger = useRef<HTMLButtonElement>(null);
  if (!items.length) return null;
  const navigable = items.some((item) => !!item.renderPanel);
  const restoreFocus = () => trigger.current?.focus({ preventScroll: true });
  return (
    <Popover placement="bottom-end" width={260} bare observeSize={navigable} preset={navigable ? "popover" : "menu"} focusFirstOnKeyboardOpen trigger={(open) =>
      <button ref={trigger} disabled={disabled} type="button" className="hw-icbtn hw-action-circle hw-overflow-trigger"
        aria-label={label} aria-haspopup={navigable ? "dialog" : "menu"} aria-expanded={open}><DotsThreeVertical size={18} weight="bold" className="hw-dots-vertical" aria-hidden /></button>
    }>
      {(close) => navigable
        ? <div role="dialog" aria-label={label}><OverflowContent items={items} close={close} restoreFocus={restoreFocus} navigable /></div>
        : <OverflowContent items={items} close={close} restoreFocus={restoreFocus} navigable={false} />}
    </Popover>
  );
}

// ── Compact actions for the Needs your attention card ──
export function AttentionAction({ label, hint, expanded, disabled, onClick, children }: {
  label: string; hint: string; expanded?: boolean; disabled?: boolean; onClick: () => void; children: ReactNode;
}) {
  return (
    <Tooltip passive content={hint}>
      <button type="button" className="hw-icbtn hw-action-circle" aria-label={label}
        aria-expanded={expanded} disabled={disabled} onClick={onClick}>
        {disabled ? <CircleNotch size={16} className="hw-spin" aria-hidden /> : children}
      </button>
    </Tooltip>
  );
}

// Match the bold Check geometry and trace the same stroke over the resting tick.
export function AttentionConfirmTick() {
  const tick = "M40 144l56 56L224 72";
  return (
    <svg className="hw-confirm" width="17" height="17" viewBox="0 0 256 256" fill="none"
      stroke="currentColor" strokeWidth="24" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={tick} />
      <path className="hw-confirm-fill" d={tick} pathLength="1" strokeDasharray="1.1 1.1" strokeDashoffset="1.1" />
    </svg>
  );
}

const envelopePath = "M11 19H4a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2h15a2 2 0 0 1 2 2v5M3 6l8.5 6.5L20 6M14 18h8m-3.5-3.5L22 18l-3.5 3.5";

export function AccountChaseButton({ label, ariaLabel, disabled, onClick, compactSecondary, variant = "ghost" }: {
  label: ReactNode; ariaLabel?: string; disabled?: boolean; onClick: () => void; compactSecondary?: boolean; variant?: "ghost" | "secondary";
}) {
  if (variant === "ghost" && compactSecondary) {
    return (
      <Tooltip passive content={ariaLabel ?? "Chase"}>
        <button type="button" className="hw-icbtn hw-action-circle hw-chase-ghost"
          aria-label={ariaLabel ?? "Chase"} disabled={disabled} onClick={onClick}>
          {disabled ? <CircleNotch size={16} className="hw-spin" aria-hidden /> : (
            <svg className="hw-send" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor"
              strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path className="hw-send-rest" d={envelopePath} />
              <path className="hw-send-streaks" d="M1 12l6-3M4 17l4-2" strokeWidth="1.4" />
              <path className="hw-send-flight" d={envelopePath} />
            </svg>
          )}
        </button>
      </Tooltip>
    );
  }
  return <Button variant={variant} size="sm" className="hw-chase-ghost" data-compact-secondary={compactSecondary || undefined} aria-label={ariaLabel} disabled={disabled} onClick={onClick}>{label}</Button>;
}

const rowActions = {
  "Log it": { Icon: Pen, motion: "hw-writing-pen", hint: "Log it without sending an email" },
  "Take off hold": { Icon: Play, motion: "hw-resume", hint: "Take off hold" },
  "Acknowledge": { Icon: ThumbsUp, motion: "hw-acknowledge", hint: "Acknowledge relisting" },
  "Mark as done": { Icon: CheckCircle, motion: "hw-complete", hint: "Mark as done" },
};

function QuietAction({ label, onRun }: { label: keyof typeof rowActions | "Chase"; onRun: () => Promise<ActionResult> }) {
  const [busy, setBusy] = useState(false); const [err, setErr] = useState<string | null>(null);
  const run = async () => {
    setBusy(true); setErr(null);
    const result = await onRun();
    setBusy(false);
    if (!result.ok) setErr(result.error ?? "Try again");
  };
  const action = label === "Chase" ? null : rowActions[label];
  return (
    <span className="hw-quiet-wrap">
      {action ? (
        <AttentionAction label={label} hint={action.hint} disabled={busy} onClick={run}>
          <action.Icon size={17} className={action.motion} aria-hidden />
        </AttentionAction>
      ) : (
        <AccountChaseButton compactSecondary label={label} disabled={busy} onClick={run} />
      )}
      {err && <button className="hw-retry" onClick={run}>{err} · Retry</button>}
    </span>
  );
}

function InlineClient({ side, onSave, close }: {
  side: "vendor" | "purchaser";
  onSave: (details: { name: string; email: string; phone: string | null }) => Promise<ActionResult>;
  close: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const lock = useRef(false);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const field = { fullWidth: true, size: "app", density: "compact", locked: busy } as const;
  const cleanEmail = (value: string) => value.trim().toLowerCase();
  const role = side === "purchaser" ? "buyer" : "seller";
  return (
    <form aria-label={`Add ${role}`} className="hw-panel hw-panel-compact hw-client-panel" aria-busy={busy}
      onKeyDown={e => { if (e.key === "Escape" && !lock.current) { e.preventDefault(); e.stopPropagation(); close(); } }}
      onSubmit={async e => {
        e.preventDefault();
        if (lock.current) return;
        if (!name.trim() || !email.trim()) { setError("Enter a name and email address."); return; }
        lock.current = true;
        setBusy(true);
        setError("");
        try {
          // Enter can submit without triggering blur on the last field.
          const result = await onSave({ name: titleCaseKeepAcronyms(name), email: cleanEmail(email), phone: normalizePhone(phone) || null });
          if (!result.ok) setError(result.error ?? "Couldn’t save this contact. Try again.");
        } catch { setError("Couldn’t save this contact. Try again."); }
        finally { lock.current = false; setBusy(false); }
      }}>
      <div className="hw-client-fields">
        <LabelInput {...field} label={side === "purchaser" ? "Buyer’s name" : "Seller’s name"}
          name="name" type="text" autoFocus required autoCapitalize="words" value={name}
          onChange={e => setName(e.target.value)} onBlur={e => setName(titleCaseKeepAcronyms(e.target.value))} />
        <LabelInput {...field} label="Email" name="email" type="email" inputMode="email" required
          autoCapitalize="none" value={email} onChange={e => setEmail(e.target.value)}
          onBlur={e => setEmail(cleanEmail(e.target.value))} />
        <LabelInput {...field} label="Phone (optional)" name="phone" type="tel" inputMode="tel"
          value={phone} onChange={e => setPhone(e.target.value)} onBlur={e => setPhone(normalizePhone(e.target.value))} />
      </div>
      {error && <p className="hw-error-s" role="alert">{error}</p>}
      <div className="hw-panel-foot">
        <Button type="button" size="sm" variant="ghost" disabled={busy} onClick={close}>Cancel</Button>
        <Button type="submit" size="sm" disabled={busy}>{busy ? "Saving…" : `Save ${role}`}</Button>
      </div>
    </form>
  );
}

// ── Attention row (reminder / hold / unassigned / relist / chain) ──
export function AttentionRowView({ row, cb, onResolve, first }: { row: AttentionRow; cb: WorkspaceCallbacks; onResolve: (id: string) => void; first?: boolean }) {
  const [panel, setPanel] = useState<null | "add-client" | "confirm-date" | "extend" | "assign" | "resume" | "revise-exchange">(null);
  const [stepError, setStepError] = useState<string | null>(null);
  const [exchangeDate, setExchangeDate] = useState("");
  const [partiesInformed, setPartiesInformed] = useState(false);
  const [exchangeBusy, setExchangeBusy] = useState(false);
  const [assigning, setAssigning] = useState(false);
  const [edate, setEdate] = useState(""); const [assignee, setAssignee] = useState("");
  const run = async (p: Promise<ActionResult>) => { const r = await p; if (r.ok) onResolve(row.id); return r; };

  const missing = row.kind === "reminder" && row.needsContact;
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
        {row.kind === "reminder" && missing
          ? <div className="hw-req"><span className="hw-req-line">{row.milestone}</span><span className="hw-urgency" data-u="neutral"><span className="hw-dot" aria-hidden /><span className="hw-status">{row.clientSide === "purchaser" ? "Add a buyer to start chasing" : row.clientSide === "vendor" ? "Add a seller to start chasing" : "Check contacts on file"}</span></span></div>
          : <AttentionRequirement line={line} urgency={urgency} label={label} lineTitle={lineTitle} />}
        <div className="hw-actions">
          {row.kind === "reminder" && row.exchangeOverdue && <>
            <div className="hw-attention-controls"><SnoozeMenu variant="hub-icon" showReason={false}
              onConfirm={async (choice) => (await run(cb.onSnoozeReminder(row, { ...choice, reason: undefined }))).ok}
              disabled={exchangeBusy} /></div>
            <div className="hw-attention-overflow"><Overflow label="Exchange date actions" items={[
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
          {row.kind === "reminder" && !row.exchangeOverdue && <ReminderRowActions
            contactAction={missing ? row.clientSide ? (
              <AttentionAction label="Add client" hint="Add client" expanded={panel === "add-client"}
                onClick={() => setPanel(panel === "add-client" ? null : "add-client")}>
                <AttentionUserPlus />
              </AttentionAction>
            ) : (
              <a className="hw-icbtn hw-action-circle" aria-label="View file" href={row.href}><AttentionUserPlus /></a>
            ) : undefined}
            onSnooze={async (choice) => (await run(cb.onSnoozeReminder(row, { ...choice, reason: choice.reason ?? undefined }))).ok}
            onChase={() => cb.onChase(row)}
            onMarkChased={() => run(cb.onMarkChased(row))}
            onConfirm={() => { setStepError(null); setPanel("confirm-date"); }}
          />}
          {row.kind === "hold" && <>
            <div className="hw-attention-controls">
              <QuietAction label="Take off hold" onRun={() => run(cb.onTakeOffHold(row, false))} />
              <AttentionAction label="Extend" hint={panel === "extend" ? "Close hold details" : "Extend hold"}
                expanded={panel === "extend"} onClick={() => setPanel(panel === "extend" ? null : "extend")}>
                <CalendarPlus className="hw-extend" size={17} aria-hidden />
              </AttentionAction>
            </div>
            <div className="hw-attention-overflow"><Overflow items={[{ key: "paused", icon: <Check size={15} />, title: "Resume, keep emails paused", onClick: () => run(cb.onTakeOffHold(row, true)) }]} /></div>
          </>}
          {row.kind === "unassigned" && cb.can?.assign !== false && (
            <div className="hw-attention-controls">
              <AttentionAction label="Assign" hint={panel === "assign" ? "Close assignment" : "Assign this file"}
                expanded={panel === "assign"} disabled={assigning}
                onClick={() => { setStepError(null); setPanel(panel === "assign" ? null : "assign"); }}>
                <AttentionUserPlus />
              </AttentionAction>
            </div>
          )}
          {row.kind === "relist" && <QuietAction label="Acknowledge" onRun={() => run(cb.onAcknowledgeRelist(row))} />}
          {row.kind === "chain" && <QuietAction label="Mark as done" onRun={() => run(cb.onDismissChain(row))} />}
        </div>
      </div>
      {panel === "add-client" && missing && row.kind === "reminder" && row.clientSide && (
        <InlineClient side={row.clientSide} close={() => setPanel(null)} onSave={async details => {
          const result = await cb.onAddClient(row, details);
          if (result.ok) setPanel(null);
          return result;
        }} />
      )}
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
        <InlineStepConfirmation onCancel={() => setPanel(null)} onConfirm={async (confirmationDate) => {
          const result = await run(cb.onConfirmStep(row, confirmationDate));
          if (result.ok) {
            setPanel(null);
            return { ok: true };
          }
          return { ok: false, error: result.missing?.length ? `Confirm ${result.missing.join(", ")} first.` : result.error ?? "Could not confirm the step." };
        }} />
      )}
      {panel === "extend" && row.kind === "hold" && (
        <div className="hw-panel hw-panel-compact">
          <InlinePanelDate label="Extend until" value={edate} onChange={(e) => setEdate(e.target.value)} />
          <div className="hw-panel-foot">
            <Button type="button" size="sm" variant="ghost" onClick={() => setPanel(null)}>Cancel</Button>
            <Button type="button" size="sm" variant="secondary" onClick={async () => { if ((await run(cb.onExtendHold(row, null))).ok) setPanel(null); }}>Indefinitely</Button>
            <Button type="button" size="sm" disabled={!edate} onClick={async () => { if ((await run(cb.onExtendHold(row, edate))).ok) setPanel(null); }}>Set date</Button>
          </div>
        </div>
      )}
      {panel === "assign" && row.kind === "unassigned" && (
        <div className="hw-panel hw-panel-compact hw-assignment-panel">
          <div className="hw-assignment-controls">
            <span className="hw-panel-label">Assign to</span>
            {cb.assigneesStatus === "loading" ? <span role="status">Loading assignees…</span>
              : cb.assigneesStatus === "error" ? (
                <><span role="alert">Couldn’t load assignees.</span><Button type="button" size="sm" variant="secondary" onClick={cb.onRetryAssignees}>Retry</Button></>
              ) : cb.assignableUsers?.length ? (
                <PersonPicker people={cb.assignableUsers} value={assignee} onChange={setAssignee} disabled={assigning} />
              ) : <span role="status">No assignees available.</span>}
          </div>
          <div className="hw-panel-foot">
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
          {row.isPast ? <QuietAction label="Log it" onRun={() => run(cb.onBookingOutcome(row, "silent"))} />
            : <>
              <div className="hw-attention-controls">
                <AttentionAction label={panel ? "Close" : "Confirm"} hint={panel ? "Close booking details" : "Confirm booking"}
                  expanded={panel} disabled={saving} onClick={() => { setSaveError(null); setPanel((open) => !open); }}>
                  {panel ? <X size={16} aria-hidden /> : <AttentionConfirmTick />}
                </AttentionAction>
              </div>
              <div className="hw-attention-overflow"><Overflow items={items.map((item) => ({ ...item, disabled: saving || item.disabled }))} /></div>
            </>}
        </div>
      </div>
      {panel && (
        <div className="hw-panel hw-panel-compact">
          <div className="hw-exchange-date-fields">
            <InlinePanelDate label="Booking date" value={date} disabled={saving} onChange={(e) => setDate(e.target.value)} />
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
        <div className="hw-actions"><QuietAction label="Chase" onRun={() => cb.onChaseEnquiry(row)} /></div>
      </div>
    </div>
  );
}

// ── Today's diary ──
type DiaryPanel = "confirm" | "revise" | "setdate";
function DiaryDisclosure({ id, label, busy, duration, children }: {
  id: string; label: string; busy: boolean; duration: number; children: ReactNode;
}) {
  const present = useIsPresent();
  return <motion.div id={id} role="group" tabIndex={-1} className="hw-diary-details"
    inert={!present} aria-label={label} aria-busy={busy}
    initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }}
    transition={{ duration, ease: [0.22, 1, 0.36, 1] }}>{children}</motion.div>;
}
const diaryStatus = {
  completion: { ready: "Ready to complete", done: "Completed", not_ready: "Completion not ready" },
  exchange: { ready: "Ready to exchange", done: "Exchanged", not_ready: "Exchange not ready" },
};

export function DiaryRowView({ ev, cb, onConfirmed, onSnooze, first, reduced }: {
  ev: DiaryEvent; cb: WorkspaceCallbacks; onConfirmed: () => void;
  onSnooze?: () => Promise<void>; first: boolean; reduced: boolean;
}) {
  const [panel, setPanel] = useState<DiaryPanel | null>(null);
  const [date, setDate] = useState("");
  const [informed, setInformed] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const lock = useRef(false);
  const row = useRef<HTMLDivElement>(null);
  const opener = useRef<HTMLElement | null>(null);
  const panelId = useId();
  const isEx = ev.type === "exchange";
  const done = ev.status === "done";
  const showConfirm = ev.status === "ready" || (!isEx && !done);
  const confirmLabel = isEx ? "Confirm exchange" : "Confirm completion";
  const { line: l1 } = splitAttentionAddress(ev.address);
  const active = done ? null : panel;
  const duration = reduced ? 0 : .2;

  function open(next: DiaryPanel) {
    if (lock.current) return;
    opener.current = document.activeElement as HTMLElement | null;
    setDate(""); setInformed(false); setError(""); setPanel(next);
  }
  function close() {
    setPanel(null); setError("");
    requestAnimationFrame(() => opener.current?.focus({ preventScroll: true }));
  }
  useLayoutEffect(() => {
    if (active) document.getElementById(panelId)?.focus({ preventScroll: true });
  }, [active, panelId]);

  async function perform(task: () => Promise<ActionResult>, confirm = false) {
    if (lock.current) return;
    lock.current = true;
    setBusy(true); setError("");
    try {
      const result = await task();
      if (!result.ok) {
        setError(result.missing?.length ? `Not ready yet. Confirm ${result.missing.join(", ")} first.` : result.error || "Couldn’t save this change. Try again.");
        return;
      }
      if (confirm) {
        if (document.activeElement === document.body || row.current?.contains(document.activeElement))
          row.current?.querySelector<HTMLElement>(".hw-diary-status")?.focus({ preventScroll: true });
        setPanel(null);
        onConfirmed();
      } else if (panel) {
        setPanel(null);
        requestAnimationFrame(() => opener.current?.focus({ preventScroll: true }));
      }
    } catch {
      setError("Couldn’t save this change. Try again.");
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  const changeDate = (value: string) => { setDate(value); setError(""); };
  const needsDate = active === "setdate" || (active === "confirm" && isEx);
  const validDate = !!date && date >= todayISO();
  function submit() {
    if (needsDate && !validDate) return;
    if (active === "confirm") return perform(() => cb.onConfirmDiary(ev, isEx ? date : null), true);
    if (active === "setdate") return perform(() => cb.onSetCompletionDate(ev, date));
  }

  const menu: MenuItem[] = [
    { key: "setdate", icon: <CalendarPlus size={15} />, title: "Set a new date", sub: isEx ? "Once you've spoken to both parties." : "Change the completion day.", onClick: () => open(isEx ? "revise" : "setdate") },
    ...(isEx ? [ev.readyToExchange
      ? { key: "ready", icon: <Check size={15} />, title: "Ready to exchange", sub: "Set a date with both parties instead.", disabled: true }
      : { key: "recalc", icon: <ArrowsClockwise size={15} />, title: "Recalculate the date", sub: "Re-estimate from today.", onClick: () => perform(() => cb.onRecalcDate(ev)) }] : []),
    ...(onSnooze ? [{ key: "snooze", icon: <Clock size={15} />, title: "Snooze for today", sub: "Hide it from today's diary.", onClick: () => perform(async () => { await onSnooze(); return { ok: true }; }) }] : []),
    ...(ev.status === "not_ready" && isEx ? [{ key: "cx", icon: <Check size={15} />, title: "Confirm exchange", sub: "If it's actually done.", onClick: () => open("confirm") }] : []),
  ];

  return (
    <div ref={row} className="hw-row hw-diary-row" data-first={first || undefined} data-status={ev.status}
      onKeyDown={event => {
        if (event.key === "Escape" && active && !busy && !event.defaultPrevented && event.currentTarget.contains(event.target as Node)) {
          event.stopPropagation(); close();
        }
      }}>
      <div className="hw-row-main">
        <AttentionPropertyLink address={ev.address} href={ev.href} photoUrl={ev.photoUrl ?? null} />
        <span className="hw-diary-status" tabIndex={-1} aria-live="polite">
          <motion.span key={ev.status} initial={{ opacity: .65 }} animate={{ opacity: 1 }} transition={{ duration }}>
            {diaryStatus[ev.type][ev.status]}
          </motion.span>
        </span>
        <div className="hw-actions">
          <AnimatePresence initial={false}>
            {!done && <motion.div className="hw-diary-tools" exit={{ opacity: 0 }} transition={{ duration: duration * .7 }}>
              {showConfirm && (
                <motion.span initial={false} animate={{ opacity: active ? 0 : 1 }}
                  transition={{ duration: duration * .7 }} inert={!!active} aria-hidden={!!active} style={{ display: "inline-flex" }}>
                  <Button type="button" variant="secondary" size="xs" className="hw-diary-confirm"
                    aria-label={confirmLabel} aria-expanded={active === "confirm"} aria-controls={active === "confirm" ? panelId : undefined} disabled={busy}
                    onClick={() => open("confirm")}>Confirm</Button>
                </motion.span>
              )}
              <Overflow items={menu} disabled={busy} />
            </motion.div>}
          </AnimatePresence>
        </div>
      </div>
      {!active && busy && <p className="hw-diary-note" role="status">Updating…</p>}
      {!active && error && <p className="hw-diary-note hw-error-s" role="alert">{error}</p>}
      <AnimatePresence initial={false}>
        {active && <DiaryDisclosure id={panelId} key="details" busy={busy} duration={duration}
          label={active === "confirm" ? confirmLabel : "Set a new date"}>
          {active === "revise" ? (
            <ExchangeDateEditor date={date} informed={informed} busy={busy} error={error}
              onDateChange={changeDate} onInformedChange={setInformed} onCancel={close}
              onSave={() => perform(() => cb.onReviseDate(ev, date, informed))} />
          ) : (
            <div className="hw-panel hw-panel-compact">
              {active === "confirm" && <p className="hw-panel-copy">This marks {l1} as {isEx ? "exchanged" : "completed"} and lets the buyer and seller know.</p>}
              {needsDate && <InlinePanelDate label="Completion date" min={todayISO()} value={date}
                disabled={busy} onChange={event => changeDate(event.target.value)} />}
              {error && <p className="hw-gate" role="alert"><Warning size={14} aria-hidden />{error}</p>}
              <div className="hw-panel-foot">
                <Button type="button" variant="ghost" size="sm" disabled={busy} onClick={close}>Cancel</Button>
                <Button type="button" variant="primary" size="sm" disabled={busy || (needsDate && !validDate)} onClick={submit}>
                  {active === "confirm" ? busy ? "Confirming…" : confirmLabel : busy ? "Saving…" : "Set date"}
                </Button>
              </div>
            </div>
          )}
        </DiaryDisclosure>}
      </AnimatePresence>
    </div>
  );
}

export function ReminderRowActions({ onSnooze, onChase, onMarkChased, onConfirm, contactAction }: {
  contactAction?: ReactNode;
  onSnooze: (choice: SnoozeChoice) => void | boolean | Promise<void | boolean>;
  onChase: () => Promise<ActionResult>;
  onMarkChased: () => void;
  onConfirm: () => void;
}) {
  return (
    <>
      <div className="hw-attention-controls">
        <SnoozeMenu variant="hub-icon" onConfirm={onSnooze} />
        {contactAction ?? <QuietAction label="Chase" onRun={onChase} />}
      </div>
      <div className="hw-attention-overflow">
        <ReminderActionsPopover onMarkChased={onMarkChased} onConfirm={onConfirm} />
      </div>
    </>
  );
}

export function ReminderActionsPopover({ onMarkChased, onConfirm }: {
  onMarkChased: () => void;
  onConfirm: () => void;
}) {
  return <Overflow items={[
    { key: "chased", icon: <ArrowsClockwise size={15} />, title: "Mark as chased", sub: "Log a chase and move the next chase date. No email is sent.", onClick: onMarkChased },
    { key: "done", icon: <Check size={15} />, title: "Confirm step complete", sub: "Record the date this step was completed.", onClick: onConfirm },
  ]} />;
}
