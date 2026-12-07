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

import { useEffect, useRef, useState, type ReactNode } from "react";
import { DotsThree, Clock, Check, ArrowsClockwise, CircleNotch, CalendarPlus, DesktopTower, EnvelopeSimpleOpen, Prohibit, UserPlus, Warning } from "@phosphor-icons/react";
import type { AttentionRow, SurveyRow, EnquiryRow, DiaryEvent, WorkspaceCallbacks, SnoozeChoice, ActionResult } from "./types";
import { SNOOZE_PRESETS } from "./types";

const todayISO = () => new Date().toISOString().slice(0, 10);
const splitAddr = (a: string) => { const [l1, ...rest] = a.split(","); return { l1: l1.trim(), town: rest.join(",").trim() }; };

// Urgency key → the semantic treatment (dot hue + AA-safe ink text). Driven in CSS by
// data-u so the tokens stay the single source (see hub.css).
type Urg = "attention" | "warn" | "info" | "hold" | "pending" | "neutral" | "ok";

// ── property group (address primary, town beneath) ──
function Property({ address, href }: { address: string; href: string }) {
  const { l1, town } = splitAddr(address);
  return (
    <a className="hw-prop" href={href} target="_blank" rel="noreferrer" title={address}>
      <span className="hw-prop-l1">{l1}</span>
      {town && <span className="hw-prop-town">{town}</span>}
    </a>
  );
}

// ── requirement group (outstanding line + urgency beneath) ──
function Requirement({ line, urgency, label, lineTitle }: { line: string; urgency: Urg; label: string; lineTitle?: string }) {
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
type MenuItem = { key: string; icon?: ReactNode; title: string; sub?: string; danger?: boolean; disabled?: boolean; onClick?: () => void };
function Overflow({ items, label = "More actions" }: { items: MenuItem[]; label?: string }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const h = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false); };
    const k = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("mousedown", h); document.addEventListener("keydown", k);
    return () => { document.removeEventListener("mousedown", h); document.removeEventListener("keydown", k); };
  }, [open]);
  if (!items.length) return null;
  return (
    <div className="hw-of" ref={ref}>
      <button className="hw-icbtn" aria-label={label} aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen((o) => !o)}><DotsThree size={18} weight="bold" /></button>
      {open && (
        <div className="hw-menu" role="menu">
          {items.map((it) => (
            <button key={it.key} role="menuitem" className="hw-menu-item" data-danger={it.danger || undefined} disabled={it.disabled} onClick={() => { if (it.disabled) return; setOpen(false); it.onClick?.(); }}>
              <span className="hw-menu-ic">{it.icon}</span>
              <span><span className="hw-menu-t">{it.title}</span>{it.sub ? <span className="hw-menu-s">{it.sub}</span> : null}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

// ── quiet inline text action with busy/result ──
function QuietAction({ label, busyLabel = "…", onRun, tone, ariaLabel }: { label: string; busyLabel?: string; onRun: () => Promise<ActionResult>; tone?: "coral" | "danger"; ariaLabel?: string }) {
  const [busy, setBusy] = useState(false); const [err, setErr] = useState<string | null>(null);
  return (
    <span className="hw-quiet-wrap">
      <button className="hw-quiet" data-t={tone === "coral" ? "coral" : undefined} data-tone={tone === "danger" ? "danger" : undefined} aria-label={ariaLabel} disabled={busy} onClick={async () => { setBusy(true); setErr(null); const r = await onRun(); setBusy(false); if (!r.ok) setErr(r.error ?? "Try again"); }}>
        {busy ? <><CircleNotch size={13} className="hw-spin" /> {busyLabel}</> : label}
      </button>
      {err && <button className="hw-retry" onClick={async () => { setBusy(true); setErr(null); const r = await onRun(); setBusy(false); if (!r.ok) setErr(r.error ?? "Try again"); }}>{err} · Retry</button>}
    </span>
  );
}

// ── snooze panel (reminders) ──
function SnoozePanel({ onPick, onClose }: { onPick: (c: SnoozeChoice) => void; onClose: () => void }) {
  const [date, setDate] = useState(""); const [reason, setReason] = useState("");
  return (
    <div className="hw-panel" role="dialog" aria-label="Snooze">
      <div className="hw-panel-row">
        {SNOOZE_PRESETS.map((p) => <button key={p.label} className="hw-chip" onClick={() => onPick({ hours: p.hours, reason: reason || undefined })}>{p.label}</button>)}
      </div>
      <div className="hw-panel-row">
        <input type="date" className="hw-input" min={todayISO()} value={date} onChange={(e) => setDate(e.target.value)} aria-label="Snooze until" />
        <input className="hw-input hw-grow" placeholder="Why? (optional)" value={reason} onChange={(e) => setReason(e.target.value)} />
      </div>
      <div className="hw-panel-foot">
        <button className="hw-btn hw-btn-ghost" onClick={onClose}>Cancel</button>
        <button className="hw-btn hw-btn-primary" disabled={!date} onClick={() => onPick({ untilISO: date, reason: reason || undefined })}>Snooze</button>
      </div>
    </div>
  );
}

// ── Attention row (reminder / hold / unassigned / relist / chain) ──
export function AttentionRowView({ row, cb, onResolve, first }: { row: AttentionRow; cb: WorkspaceCallbacks; onResolve: (id: string) => void; first?: boolean }) {
  const [panel, setPanel] = useState<null | "snooze" | "confirm-date" | "extend" | "assign" | "resume">(null);
  const [cdate, setCdate] = useState(todayISO());
  const [edate, setEdate] = useState(""); const [assignee, setAssignee] = useState("");
  const run = async (p: Promise<ActionResult>) => { const r = await p; if (r.ok) onResolve(row.id); return r; };

  // requirement line + urgency (semantic, AA)
  let line: string, urgency: Urg, label: string, lineTitle: string | undefined;
  if (row.kind === "reminder") {
    line = row.milestone; lineTitle = undefined;
    if (row.urgency === "escalated") { urgency = "attention"; label = "Escalated"; }
    else if (row.urgency === "overdue") { urgency = "warn"; label = "Overdue"; }
    else { urgency = "info"; label = "Due today"; }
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
      <div className="hw-row-main">
        <Property address={row.address} href={row.href} />
        {row.kind === "reminder" && row.needsContact
          ? <div className="hw-req"><span className="hw-req-line">{row.milestone}</span><span className="hw-urgency" data-u="neutral"><span className="hw-dot" aria-hidden /><span className="hw-status">Add a client to start chasing</span></span></div>
          : <Requirement line={line} urgency={urgency} label={label} lineTitle={lineTitle} />}
        <div className="hw-actions">
          {row.kind === "reminder" && !row.needsContact && <>
            <button className="hw-icbtn" aria-label="Snooze" onClick={() => setPanel(panel === "snooze" ? null : "snooze")}><Clock size={16} /></button>
            <QuietAction label="Chase" busyLabel="Opening" tone="coral" onRun={() => cb.onChase(row)} />
            <Overflow items={[
              { key: "chased", icon: <ArrowsClockwise size={15} />, title: "Mark as chased", sub: "Advances the next chase date. No email is sent.", onClick: () => run(cb.onMarkChased(row)) },
              { key: "done", icon: <Check size={15} />, title: "Confirm step done", sub: "Marks the step complete on the file.", onClick: () => setPanel("confirm-date") },
            ]} />
          </>}
          {row.kind === "reminder" && row.needsContact && <a className="hw-quiet" data-t="coral" href={row.href} target="_blank" rel="noreferrer">Add client</a>}
          {row.kind === "hold" && <>
            <QuietAction label="Take off hold" busyLabel="Resuming" tone="coral" onRun={() => run(cb.onTakeOffHold(row, false))} />
            <button className="hw-quiet" onClick={() => setPanel(panel === "extend" ? null : "extend")}>Extend</button>
            <Overflow items={[{ key: "paused", icon: <Check size={15} />, title: "Resume, keep emails paused", onClick: () => run(cb.onTakeOffHold(row, true)) }]} />
          </>}
          {row.kind === "unassigned" && cb.can?.assign !== false && <button className="hw-quiet" data-t="coral" onClick={() => setPanel(panel === "assign" ? null : "assign")}><UserPlus size={14} style={{ verticalAlign: "-2px", marginRight: 4 }} />Assign</button>}
          {row.kind === "relist" && <QuietAction label="Acknowledge" busyLabel="…" tone="coral" onRun={() => run(cb.onAcknowledgeRelist(row))} />}
          {row.kind === "chain" && <QuietAction label="Mark as done" busyLabel="…" tone="coral" onRun={() => run(cb.onDismissChain(row))} />}
        </div>
      </div>
      {panel === "snooze" && <SnoozePanel onClose={() => setPanel(null)} onPick={async (c) => { setPanel(null); await run(row.kind === "reminder" ? cb.onSnoozeReminder(row, c) : Promise.resolve({ ok: true } as ActionResult)); }} />}
      {panel === "confirm-date" && row.kind === "reminder" && (
        <div className="hw-panel"><div className="hw-panel-row"><label className="hw-lbl">Date</label><input type="date" className="hw-input" max={todayISO()} value={cdate} onChange={(e) => setCdate(e.target.value)} /></div>
          <div className="hw-panel-foot"><button className="hw-btn hw-btn-ghost" onClick={() => setPanel(null)}>Cancel</button><button className="hw-btn hw-btn-primary" onClick={async () => { setPanel(null); await run(cb.onConfirmStep(row, cdate)); }}>Confirm step</button></div></div>
      )}
      {panel === "extend" && row.kind === "hold" && (
        <div className="hw-panel"><div className="hw-panel-row"><input type="date" className="hw-input" value={edate} onChange={(e) => setEdate(e.target.value)} aria-label="Extend until" />
          <button className="hw-btn hw-btn-primary" disabled={!edate} onClick={async () => { setPanel(null); await run(cb.onExtendHold(row, edate)); }}>Set date</button>
          <button className="hw-btn hw-btn-ghost" onClick={async () => { setPanel(null); await run(cb.onExtendHold(row, null)); }}>Indefinitely</button>
          <button className="hw-btn hw-btn-ghost" onClick={() => setPanel(null)}>Cancel</button></div></div>
      )}
      {panel === "assign" && row.kind === "unassigned" && (
        <div className="hw-panel"><div className="hw-panel-row"><select className="hw-input hw-grow" value={assignee} onChange={(e) => setAssignee(e.target.value)} aria-label="Assign to"><option value="">Select…</option>{(cb.assignableUsers ?? []).map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}</select>
          <button className="hw-btn hw-btn-primary" disabled={!assignee} onClick={async () => { setPanel(null); await run(cb.onAssign(row, assignee)); }}>Save</button>
          <button className="hw-btn hw-btn-ghost" onClick={() => setPanel(null)}>Cancel</button></div></div>
      )}
    </div>
  );
}

// ── Survey row ──
export function SurveyRowView({ row, cb, onResolve, first }: { row: SurveyRow; cb: WorkspaceCallbacks; onResolve: (id: string) => void; first?: boolean }) {
  const [panel, setPanel] = useState(false); const [date, setDate] = useState(row.eventDateISO ?? ""); const [keys, setKeys] = useState(false);
  const noun = row.kind === "valuation" ? "Valuer" : "Surveyor";
  const run = async (p: Promise<ActionResult>) => { const r = await p; if (r.ok) onResolve(row.id); return r; };
  const items: MenuItem[] = [
    ...(row.kind === "valuation" ? [{ key: "desktop", icon: <DesktopTower size={15} />, title: "Desktop valuation (no visit)", sub: "Remote valuation. Buyer told; seller not notified.", onClick: () => run(cb.onBookingOutcome(row, "desktop")) }] : []),
    { key: "silent", icon: <EnvelopeSimpleOpen size={15} />, title: "Log it, don't email", sub: "Record it on the file. No emails.", onClick: () => run(cb.onBookingOutcome(row, "silent")) },
    ...(row.kind === "survey" ? [{ key: "nr", icon: <Prohibit size={15} />, title: "Not a real booking", sub: "Mark the survey not required (reversible).", danger: true, onClick: () => run(cb.onBookingOutcome(row, "not_required")) }] : []),
  ];
  return (
    <div className="hw-row" data-first={first || undefined}>
      <div className="hw-row-main">
        <Property address={row.address} href={row.href} />
        <Requirement line={`${row.bookedBy} booked this for ${row.dateLabel}`} urgency="pending" label={row.kind === "valuation" ? "Valuation to confirm" : "Survey to confirm"} />
        <div className="hw-actions">
          {row.isPast ? <QuietAction label="Log it" busyLabel="Logging" tone="coral" onRun={() => run(cb.onBookingOutcome(row, "silent"))} />
            : <><button className="hw-quiet" data-t="coral" onClick={() => setPanel((p) => !p)}>{panel ? "Close" : "Confirm"}</button><Overflow items={items} /></>}
        </div>
      </div>
      {panel && (
        <div className="hw-panel"><div className="hw-panel-row"><label className="hw-lbl">Date</label><input type="date" className="hw-input" value={date} onChange={(e) => setDate(e.target.value)} />
          <label className="hw-check"><input type="checkbox" checked={keys} onChange={(e) => setKeys(e.target.checked)} />{noun} collecting keys from us</label></div>
          <div className="hw-panel-foot"><button className="hw-btn hw-btn-ghost" onClick={() => setPanel(false)}>Cancel</button><button className="hw-btn hw-btn-primary" disabled={!date} onClick={async () => { setPanel(false); await run(cb.onConfirmBooking(row, keys, date || null)); }}>Confirm booking</button></div></div>
      )}
    </div>
  );
}

// ── Enquiry row ──
export function EnquiryRowView({ row, cb, onResolve, first }: { row: EnquiryRow; cb: WorkspaceCallbacks; onResolve: (id: string) => void; first?: boolean }) {
  return (
    <div className="hw-row" data-first={first || undefined}>
      <div className="hw-row-main">
        <Property address={row.address} href={row.href} />
        <Requirement line={row.withText} urgency={row.kind === "stalled" ? "warn" : "attention"} label={row.kind === "stalled" ? "Gone quiet" : "Chase again"} />
        <div className="hw-actions"><QuietAction label="Chase" busyLabel="Opening" tone="coral" onRun={() => cb.onChaseEnquiry(row)} /></div>
      </div>
    </div>
  );
}

// ── Diary row ── (same anatomy; the accent dot carries exchange/completion identity,
// status text stays neutral — diary's meaning differs from reminder urgency.)
export function DiaryRowView({ ev, cb, onResolve, first }: { ev: DiaryEvent; cb: WorkspaceCallbacks; onResolve: (id: string) => void; first?: boolean }) {
  const [panel, setPanel] = useState<null | "confirm" | "revise" | "setdate">(null);
  const [cdate, setCdate] = useState(""); const [informed, setInformed] = useState(false); const [gate, setGate] = useState<string | null>(null); const [busy, setBusy] = useState(false);
  const { l1 } = splitAddr(ev.address); const isEx = ev.type === "exchange"; const accent: Urg = isEx ? "attention" : "ok";
  const showConfirm = ev.status === "ready" || (ev.status === "not_ready" && ev.type === "completion");
  const confirmLabel = isEx ? "Confirm exchange" : "Confirm completion";
  const run = async (p: Promise<ActionResult>) => { const r = await p; if (r.ok) onResolve(ev.transactionId); return r; };
  const statusLabel = ev.status === "done" ? (isEx ? "Exchanged" : "Completed") : ev.status === "ready" ? "Ready" : "Not ready yet";

  const menu: MenuItem[] = [
    { key: "setdate", icon: <CalendarPlus size={15} />, title: "Set a new date", sub: isEx ? "Once you've spoken to both parties." : "Change the completion day.", onClick: () => setPanel(isEx ? "revise" : "setdate") },
    ...(isEx ? [ev.readyToExchange
      ? { key: "ready", icon: <Check size={15} />, title: "Ready to exchange", sub: "Set a date with both parties instead.", disabled: true }
      : { key: "recalc", icon: <ArrowsClockwise size={15} />, title: "Recalculate the date", sub: "Re-estimate from today.", onClick: () => run(cb.onRecalcDate(ev)) }] : []),
    { key: "snooze", icon: <Clock size={15} />, title: "Snooze for today", sub: "Hide it from today's diary.", onClick: async () => { await cb.onSnoozeDiary(ev); onResolve(ev.transactionId); } },
    ...(ev.status === "not_ready" && isEx ? [{ key: "cx", icon: <Check size={15} />, title: "Confirm exchange", sub: "If it's actually done.", onClick: () => setPanel("confirm") }] : []),
  ];

  return (
    <div className="hw-row hw-diary-row" data-first={first || undefined}>
      <div className="hw-row-main">
        <Property address={ev.address} href={ev.href} />
        <div className="hw-req">
          <span className="hw-req-line">{isEx ? "Exchange" : "Completion"}</span>
          <span className="hw-urgency" data-u={ev.status === "done" ? accent : "neutral"}><span className="hw-dot" aria-hidden /><span className="hw-status">{statusLabel}</span></span>
        </div>
        <div className="hw-actions">
          {ev.status === "done" ? null
            : showConfirm ? <><button className="hw-quiet" data-strong data-t="coral" aria-label={confirmLabel} onClick={() => { setGate(null); setCdate(""); setPanel("confirm"); }}>Confirm</button><Overflow items={menu} /></>
              : <Overflow items={menu} />}
        </div>
      </div>
      {panel === "confirm" && (
        <div className="hw-panel"><p className="hw-panel-copy">This marks {l1} as {isEx ? "exchanged" : "completed"} and lets the buyer and seller know.</p>
          {isEx && <div className="hw-panel-row"><label className="hw-lbl">Completion date *</label><input type="date" className="hw-input" min={todayISO()} value={cdate} onChange={(e) => setCdate(e.target.value)} /></div>}
          {gate && <div className="hw-gate"><Warning size={13} weight="fill" /> {gate}</div>}
          <div className="hw-panel-foot"><button className="hw-btn hw-btn-ghost" disabled={busy} onClick={() => setPanel(null)}>Cancel</button>
            <button className="hw-btn hw-btn-primary" disabled={busy || (isEx && !cdate)} onClick={async () => { setBusy(true); setGate(null); const r = await cb.onConfirmDiary(ev, isEx ? cdate : null); setBusy(false); if (r.ok) { setPanel(null); onResolve(ev.transactionId); } else setGate(r.missing?.length ? `Not ready yet. Confirm ${r.missing.join(", ")} first.` : (r.error ?? "This file isn't ready yet.")); }}>{busy ? "Confirming…" : confirmLabel}</button></div></div>
      )}
      {panel === "revise" && (
        <div className="hw-panel"><div className="hw-panel-row"><input type="date" className="hw-input" min={todayISO()} value={cdate} onChange={(e) => setCdate(e.target.value)} aria-label="New exchange date" /></div>
          <label className="hw-check"><input type="checkbox" checked={informed} onChange={(e) => setInformed(e.target.checked)} />I've spoken to both parties</label>
          <div className="hw-panel-foot"><button className="hw-btn hw-btn-ghost" onClick={() => setPanel(null)}>Cancel</button><button className="hw-btn hw-btn-primary" disabled={!cdate || !informed} onClick={async () => { setPanel(null); await cb.onReviseDate(ev, cdate, informed); }}>Save date</button></div></div>
      )}
      {panel === "setdate" && (
        <div className="hw-panel"><div className="hw-panel-row"><label className="hw-lbl">Completion date</label><input type="date" className="hw-input" min={todayISO()} value={cdate} onChange={(e) => setCdate(e.target.value)} /></div>
          <div className="hw-panel-foot"><button className="hw-btn hw-btn-ghost" onClick={() => setPanel(null)}>Cancel</button><button className="hw-btn hw-btn-primary" disabled={!cdate} onClick={async () => { setPanel(null); await cb.onSetCompletionDate(ev, cdate); }}>Set date</button></div></div>
      )}
    </div>
  );
}
