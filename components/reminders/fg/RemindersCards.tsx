"use client";

// Property groups + reminder rows for the Future Glass Reminders workspace, rebuilt
// on the canonical Hub operational anatomy (.hw-row / .hw-req / .hw-urgency / .hw-actions
// + the quiet coral text action, circular icon control and overflow menu). This is the
// SAME material + row grammar as the redesigned Hub, so the two surfaces are one family
// by construction, not by resemblance.
//
// PRESENTATION ONLY. Every action is the real handler passed down from RemindersWorkspace
// (which calls the real server actions), and every control is a canonical sub-component
// (SnoozeMenu, AutoChaseCountdown, AutoChasePreviewModal, AddFirmModal, AddClientEmailModal,
// ChaseDrawer). The recipient / milestone / copy construction mirrors the Current list
// exactly so the chase drawer, affordances and modals behave identically.
//
// Grouping is content-aware: a file with one reminder renders a single property-led row
// (address · requirement · actions); a file with several renders an address-led group
// header (with bulk actions) over requirement-led rows — the address is stated once, not
// repeated down the column. Photos are intentionally dropped: when you're working a
// reminder the address is the identity, a thumbnail is noise.

import { useState, useTransition, type ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CaretRight, CheckCircle, ArrowsClockwise, Check, Warning, Clock, DotsThree, Info } from "@phosphor-icons/react";
import { ChaseDrawer } from "@/components/chase/ChaseDrawer";
import { SnoozeMenu, type SnoozeChoice } from "@/components/reminders/SnoozeMenu";
import { AutoChaseCountdown } from "@/components/reminders/AutoChaseCountdown";
import { AutoChasePreviewModal } from "@/components/reminders/AutoChasePreviewModal";
import { AddClientEmailModal } from "@/components/reminders/AddClientEmailModal";
import { AddFirmModal } from "@/components/solicitors/AddFirmModal";
import { FallbackPill } from "@/components/reminders/status-pills";
import { PositiveEmpty } from "@/app/dev/components/align/hub/states";
import { pickLiveChase } from "@/lib/reminders/pick-live-chase";
import { classifyReminder } from "@/lib/reminders/classify";
import { formatDate, toUKDateStr } from "@/lib/utils";
import { isActiveRoundContact } from "@/lib/contacts/round-scope";
import { withSolicitorRecipients, whoToChase, joinNames, type SolicitorRef, type ChaseContact } from "@/lib/services/chase-recipients";
import { renderChaseCardCopy } from "@/lib/chase/chase-card-copy";
import { saveSolicitorsAction } from "@/app/actions/transactions";
import { markEnquiriesRaisedAction, markRaiseChasedAction, snoozeEnquiryRaiseAction } from "@/app/actions/enquiries";
import type { AutopilotStatus } from "@/lib/services/reminder-autopilot";
import type { getAgentReminderLogs } from "@/lib/services/reminders";
import type { EnquiryEscalationReminder } from "@/lib/services/enquiry-escalations";

type AgentReminderLog = Awaited<ReturnType<typeof getAgentReminderLogs>>[number];
type ChaseTask = AgentReminderLog["chaseTasks"][number];
type MilestoneInfo = Record<string, { outstanding: string; responsible: "client" | "solicitor" | null; name?: string }>;
type AutopilotMap = Map<string, AutopilotStatus>;
type GroupKey = "overdue" | "upcoming" | "chased" | "autopilot";
type Urg = "attention" | "warn" | "info" | "pending" | "neutral" | "ok";

// ── pure helpers (identical logic to the Current list) ───────────────────────────
function reminderDisplayName(log: AgentReminderLog, mi?: MilestoneInfo): string {
  const code = log.reminderRule.targetMilestoneCode;
  return (code ? mi?.[code]?.name : undefined) ?? log.reminderRule.name.replace(/^Chase:\s*/i, "");
}
function splitAddress(address: string): { line: string; location: string } {
  const parts = address.split(",").map((p) => p.trim());
  if (parts.length <= 1) return { line: address, location: "" };
  return { line: parts.slice(0, -2).join(", ") || parts[0], location: parts.slice(-2).join(", ") };
}
function relativeDays(when: Date | string): string {
  const d = Math.floor((Date.now() - new Date(when).getTime()) / 86400000);
  return d <= 0 ? "today" : d === 1 ? "yesterday" : `${d} days ago`;
}
// Requirement urgency → the semantic treatment (dot hue + AA-safe ink via data-u),
// with the due date folded into the label the way an operator reads it.
function urgencyOf(log: AgentReminderLog, task: { priority?: string | null } | null, groupKey: GroupKey, now: Date, cutoff: string): { u: Urg; label: string } {
  if (groupKey === "autopilot") return { u: "ok", label: "On autopilot" };
  if (groupKey === "chased") return { u: "neutral", label: "Chased, awaiting reply" };
  const b = classifyReminder(log, now);
  if (task?.priority === "escalated" || b === "escalated") return { u: "attention", label: "Escalated" };
  if (b === "overdue") return { u: "warn", label: `Overdue · was due ${formatDate(log.nextDueDate)}` };
  if (b === "due_today") return { u: "info", label: "Due today" };
  if (b === "upcoming" && toUKDateStr(log.nextDueDate) <= cutoff) return { u: "pending", label: `Due ${formatDate(log.nextDueDate)}` };
  return { u: "neutral", label: `Due ${formatDate(log.nextDueDate)}` };
}

export type FileCardHandlers = {
  onComplete: (taskId: string, code: string | null) => void;
  onChased: (taskId: string) => void;
  onSnooze: (taskId: string, choice: SnoozeChoice) => void;
  onChasedAll: (taskIds: string[], logIds: string[]) => void;
  onSnoozeAll: (logIds: string[], taskIds: string[], choice: SnoozeChoice) => void;
  onCompleteAll: (tasks: { taskId: string; code: string | null }[]) => void;
};

type RowChase = { taskId: string; name: string; chaseCount: number; isBuyer: boolean; contacts: ChaseContact[]; responsible?: "client" | "solicitor" };
type MenuItem = { key: string; icon?: ReactNode; title: string; sub?: string; danger?: boolean; onClick?: () => void };

// ── overflow menu (canonical Hub .hw-of / .hw-menu) ──
function Overflow({ items, label = "More actions" }: { items: MenuItem[]; label?: string }) {
  const [open, setOpen] = useState(false);
  if (!items.length) return null;
  return (
    <div className="hw-of" onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setOpen(false); }}>
      <button type="button" className="hw-icbtn" aria-label={label} aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen((o) => !o)}><DotsThree size={18} weight="bold" /></button>
      {open && (
        <div className="hw-menu" role="menu">
          {items.map((it) => (
            <button key={it.key} type="button" role="menuitem" className="hw-menu-item" data-danger={it.danger || undefined} onClick={() => { setOpen(false); it.onClick?.(); }}>
              <span className="hw-menu-ic">{it.icon}</span>
              <span><span className="hw-menu-t">{it.title}</span>{it.sub ? <span className="hw-menu-s">{it.sub}</span> : null}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

// ═══ Section card — the .fg-surface container + collapsible, live-count header ═══
export function SectionCard({
  tone, icon, title, sub, count, open, onToggle, children,
}: { tone: "danger" | "warning" | "neutral" | "muted"; icon: ReactNode; title: string; sub?: string; count: number; open: boolean; onToggle: () => void; children: ReactNode }) {
  return (
    <section className="hw-card fg-surface rem-sec" data-tone={tone} id={`section-${title.toLowerCase().replace(/\s+/g, "-")}`} style={{ scrollMarginTop: 80 }}>
      <button type="button" className="rem-sechdr" aria-expanded={open} onClick={onToggle}>
        <span className="rem-caret" data-open={open || undefined}><CaretRight size={13} weight="bold" /></span>
        <span className="rem-sec-ic">{icon}</span>
        <span className="rem-sec-title">{title}</span>
        {sub && <span className="rem-sec-sub">{sub}</span>}
        <span className="rem-count" data-tone={tone}>{count}</span>
      </button>
      <div className="rem-secbody" data-open={open || undefined} aria-hidden={!open}>
        <div className="rem-secbody-inner">{open ? children : null}</div>
      </div>
    </section>
  );
}

// ═══ Property group — one file: a single property-led row, or an address-led group ═══
export function FileCard({
  group, groupKey = "overdue", milestoneInfo, autopilot, hideChase, currentUserId, loading, exitingIds, now, cutoff,
  onComplete, onChased, onSnooze, onChasedAll, onSnoozeAll, onCompleteAll,
}: {
  group: { txId: string; address: string; logs: AgentReminderLog[] };
  groupKey?: GroupKey; photoUrl?: string | null; milestoneInfo?: MilestoneInfo; autopilot?: AutopilotMap;
  hideChase?: boolean; currentUserId?: string | null; loading: string | null; exitingIds: Set<string>;
  now: Date; cutoff: string;
} & FileCardHandlers) {
  const { txId, address, logs } = group;
  const [drawerAll, setDrawerAll] = useState(false);
  const [rowChase, setRowChase] = useState<RowChase | null>(null);
  const [addSolFor, setAddSolFor] = useState<"vendor" | "purchaser" | null>(null);
  const [addEmailFor, setAddEmailFor] = useState<{ isBuyer: boolean; contacts: { id: string; name: string; roleType: string; email: string | null }[] } | null>(null);
  const [preview, setPreview] = useState<{ logId: string; pipeline: "client" | "solicitor"; sendLabel: string } | null>(null);
  const [expl, setExpl] = useState<Set<string>>(new Set());
  const router = useRouter();

  const tx = logs[0].transaction;
  const contacts = (tx.contacts ?? []).filter((c) => isActiveRoundContact(c, tx.activeBuyerRoundId ?? null)) as ChaseContact[];
  const vendorSolicitor: SolicitorRef | null = tx.vendorSolicitorContact ? { ...tx.vendorSolicitorContact, firm: tx.vendorSolicitorFirm ?? null } : null;
  const purchaserSolicitor: SolicitorRef | null = tx.purchaserSolicitorContact ? { ...tx.purchaserSolicitorContact, firm: tx.purchaserSolicitorFirm ?? null } : null;
  const contactsForSide = (isBuyer: boolean): ChaseContact[] => withSolicitorRecipients(
    contacts.filter((c) => (isBuyer ? ["purchaser", "broker", "solicitor"] : ["vendor", "solicitor"]).includes(c.roleType)),
    { vendorSolicitor, purchaserSolicitor, side: isBuyer ? "purchaser" : "vendor" },
  );
  const allRecipients = withSolicitorRecipients(contacts, { vendorSolicitor, purchaserSolicitor, side: null });

  const openTasks = logs
    .flatMap((log) => { const task = pickLiveChase(log.chaseTasks); return task ? [{ log, task }] : []; })
    .sort((a, b) => +new Date(a.task.dueDate) - +new Date(b.task.dueDate));
  const scheduled = logs.filter((l) => !pickLiveChase(l.chaseTasks));
  const milestones = openTasks.map(({ log, task }) => ({ chaseTaskId: task.id, name: log.reminderRule.name.replace(/^Chase:\s*/i, ""), chaseCount: task.chaseCount }));
  const maxChaseCount = milestones.length ? Math.max(...milestones.map((m) => m.chaseCount)) : 0;
  const allTaskIds = openTasks.map((x) => x.task.id);
  const allLogIds = logs.map((l) => l.id);
  const soleOpen = openTasks.length === 1 ? openTasks[0] : null;
  const soleIsBuyer = soleOpen ? !!soleOpen.log.reminderRule.targetMilestoneCode?.startsWith("PM") : false;
  const multiBulk = openTasks.length >= 2 && !hideChase;
  const { line, location } = splitAddress(address);
  const grouped = logs.length > 1;

  // One reminder row — property-led (ungrouped) or requirement-led (inside a group).
  const renderRow = (log: AgentReminderLog, task: ChaseTask | null) => {
    const name = reminderDisplayName(log, milestoneInfo);
    const code = log.reminderRule.targetMilestoneCode;
    const info = code ? milestoneInfo?.[code] : undefined;
    const isBuyer = !!code?.startsWith("PM");
    const side = isBuyer ? "purchaser" : "vendor";
    const auto = autopilot?.get(log.id);
    const isAuto = auto?.kind === "auto";
    const sol = isBuyer ? purchaserSolicitor : vendorSolicitor;
    const solFirmRec = isBuyer ? tx.purchaserSolicitorFirm : tx.vendorSolicitorFirm;
    // Side-aware generic fallbacks — mirrors the Current list, so a step whose copy
    // ends in "{Solicitor Firm}" / "{Client Names}" never renders truncated when that
    // side has no contact on file ("Welcome pack issued by", "Money on account paid to").
    const genericFirm = isBuyer ? "the buyer's solicitor" : "the seller's solicitor";
    const clientList = contacts.filter((c) => c.roleType === side).map((c) => c.name);
    const clientNames = clientList.length ? joinNames(clientList) : (isBuyer ? "the buyer" : "the seller");
    const copy = renderChaseCardCopy(code, clientNames, sol?.firm?.name ?? sol?.name ?? genericFirm, clientList.length <= 1);
    const title = copy?.step ?? name;
    const who = whoToChase({ side, responsible: info?.responsible ?? null, contacts, vendorSolicitor, purchaserSolicitor });
    const whoIsSolFirm = who?.role === "solicitor" && !!solFirmRec?.id;
    const { u, label } = urgencyOf(log, task ?? null, groupKey, now, cutoff);
    const chases = task?.manualChaseCount ?? 0;
    const lastComm = task?.communications?.[0];
    const actor = lastComm ? (lastComm.isAutomated ? "Autopilot" : lastComm.createdById && currentUserId && lastComm.createdById === currentUserId ? "you" : lastComm.createdBy?.name ?? null) : null;
    const escalated = task?.priority === "escalated";
    const fallback = task?.fallbackKind;
    const description = copy?.line ?? info?.outstanding ?? "";
    const isExiting = exitingIds.has(log.id);
    const flashing = loading === (task?.id ?? log.id);
    const showExpl = expl.has(log.id);

    // chase history, shown only once there's something to say
    const history = !task ? null : chases === 0 ? null : `Chased ${chases}×${actor ? `, last by ${actor} ${relativeDays(lastComm!.createdAt)}` : ""}`;

    const actions = !task ? null : hideChase ? (
      <>
        <button type="button" className="hw-quiet" onClick={() => onChased(task.id)} disabled={isExiting}>Chased</button>
        <button type="button" className="hw-quiet" data-t="coral" onClick={() => onComplete(task.id, code)} disabled={isExiting}>Done</button>
      </>
    ) : (
      <>
        <SnoozeMenu variant="row" onConfirm={(c) => onSnooze(task.id, c)} disabled={isExiting} />
        <button type="button" className="hw-quiet" data-t="coral" disabled={isExiting}
          onClick={() => setRowChase({ taskId: task.id, name, chaseCount: task.chaseCount, isBuyer, contacts: contactsForSide(isBuyer), responsible: info?.responsible ?? undefined })}>Chase</button>
        <Overflow items={[
          { key: "chased", icon: <ArrowsClockwise size={15} />, title: "Mark as chased", sub: "Advances the next chase date. No email is sent.", onClick: () => onChased(task.id) },
          { key: "done", icon: <Check size={15} />, title: "Confirm step done", sub: "Marks the step complete on the file.", onClick: () => onComplete(task.id, code) },
        ]} />
      </>
    );

    const reqCell = (
      <div className="hw-req">
        <span className="hw-req-line">{title}</span>
        <span className="hw-urgency" data-u={escalated ? "attention" : u}>
          <span className="hw-dot" aria-hidden />
          <span className="hw-status">{escalated ? "Escalated" : label}</span>
        </span>
        {who && (
          <span className="rem-meta">
            Chasing {whoIsSolFirm ? <Link href={`/agent/partners/solicitor/${solFirmRec!.id}`} className="rem-meta-link">{who.name}</Link> : who.name}
            {who.role ? ` (${who.role})` : ""}{history ? ` · ${history}` : ""}
          </span>
        )}
        {isAuto && auto && <div className="rem-auto"><AutoChaseCountdown iso={auto.nextSend} pausedUntil={auto.pausedUntil} onView={() => setPreview({ logId: log.id, pipeline: auto.pipeline, sendLabel: name })} /></div>}
        {escalated && <span className="rem-esc"><Warning size={12} weight="fill" /> Escalated{task?.escalatedBy?.name ? ` by ${task.escalatedBy.name}` : ""}{task?.escalationReason ? ` · ${task.escalationReason}` : ""}</span>}
        {fallback === "blocker_solicitor" && <button type="button" className="rem-fix" onClick={() => setAddSolFor(side)}>No solicitor on file yet — add one to chase</button>}
        {fallback === "blocker_client_email" && <button type="button" className="rem-fix" onClick={() => setAddEmailFor({ isBuyer, contacts: contacts.filter((c) => c.roleType === side).map((c) => ({ id: c.id, name: c.name, roleType: c.roleType, email: c.email ?? null })) })}>Add their email to chase them</button>}
        {fallback === "no_contact_on_side" && <span className="rem-fallback"><FallbackPill kind="no_contact_on_side" /></span>}
        {description && (
          <button type="button" className="rem-why" aria-expanded={showExpl} onClick={() => setExpl((s) => { const n = new Set(s); n.has(log.id) ? n.delete(log.id) : n.add(log.id); return n; })}>
            <Info size={12} weight="bold" /> {showExpl ? "Hide detail" : "Why this matters"}
          </button>
        )}
        {showExpl && description && <p className="rem-expl">{description}</p>}
      </div>
    );

    return (
      <div key={log.id} className={`hw-row rem-row${grouped ? " rem-row-grouped" : ""}${isExiting ? " rem-exit" : ""}${flashing ? " rem-flash" : ""}`} data-first={undefined}>
        <div className="hw-row-main">
          {!grouped && (
            <Link className="hw-prop" href={`/agent/transactions/${txId}`} title={address}>
              <span className="hw-prop-l1">{line}</span>
              {location && <span className="hw-prop-town">{location}</span>}
            </Link>
          )}
          {reqCell}
          <div className="hw-actions">{actions}</div>
        </div>
      </div>
    );
  };

  const body = (
    <>
      {grouped && (
        <div className="rem-group-head">
          <Link href={`/agent/transactions/${txId}`} className="rem-group-id" title={address}>
            <span className="rem-group-addr">{line}</span>
            {location && <span className="rem-group-loc">{location}</span>}
          </Link>
          {multiBulk && (
            <div className="rem-group-actions">
              <SnoozeMenu variant="all" count={openTasks.length} onConfirm={(c) => onSnoozeAll(allLogIds, allTaskIds, c)} />
              <button type="button" className="hw-quiet" data-t="coral" onClick={() => setDrawerAll(true)}>Chase all ({openTasks.length})</button>
              <Overflow label="Bulk actions" items={[
                { key: "allchased", icon: <ArrowsClockwise size={15} />, title: "Mark all as chased", sub: "Advances every chase date. No emails sent.", onClick: () => onChasedAll(allTaskIds, allLogIds) },
                { key: "alldone", icon: <Check size={15} />, title: "Confirm all steps done", sub: "Marks every step complete on the file.", onClick: () => onCompleteAll(openTasks.map((x) => ({ taskId: x.task.id, code: x.log.reminderRule.targetMilestoneCode }))) },
              ]} />
            </div>
          )}
        </div>
      )}
      <div className="hw-rows">
        {openTasks.map(({ log, task }) => renderRow(log, task))}
        {scheduled.map((l) => renderRow(l, null))}
      </div>
    </>
  );

  return (
    <article className={`rem-file${grouped ? " is-grouped" : ""}`}>
      {body}

      {/* Modals — same components + handlers as the Current list */}
      {addSolFor && (
        <AddFirmModal prefillName="" onClose={() => setAddSolFor(null)}
          onCreated={async (firm, handler) => {
            const sideKey = addSolFor;
            if (handler) {
              try {
                await saveSolicitorsAction(txId, sideKey === "vendor"
                  ? { vendorSolicitorFirmId: firm.id, vendorSolicitorContactId: handler.id }
                  : { purchaserSolicitorFirmId: firm.id, purchaserSolicitorContactId: handler.id });
              } catch { /* keep the add-solicitor nudge */ }
            }
            setAddSolFor(null);
            setTimeout(() => router.refresh(), 380);
          }} />
      )}
      {addEmailFor && (
        <AddClientEmailModal contacts={addEmailFor.contacts} isBuyer={addEmailFor.isBuyer} onClose={() => setAddEmailFor(null)} onSaved={() => { setAddEmailFor(null); router.refresh(); }} />
      )}
      {drawerAll && (
        <ChaseDrawer chaseTaskId={milestones[0]?.chaseTaskId ?? ""} transactionId={txId} propertyAddress={address}
          milestoneName={milestones[0]?.name ?? ""} chaseCount={maxChaseCount}
          contacts={soleOpen ? contactsForSide(soleIsBuyer) : allRecipients}
          defaultAddRole={soleOpen ? (soleIsBuyer ? "purchaser" : "vendor") : undefined}
          milestones={milestones.length > 1 ? milestones : undefined}
          onClose={() => setDrawerAll(false)} onChaseSent={() => onChasedAll(allTaskIds, allLogIds)} onSent={() => setDrawerAll(false)} />
      )}
      {rowChase && (
        <ChaseDrawer chaseTaskId={rowChase.taskId} transactionId={txId} propertyAddress={address}
          milestoneName={rowChase.name} chaseCount={rowChase.chaseCount} contacts={rowChase.contacts}
          defaultAddRole={rowChase.isBuyer ? "purchaser" : "vendor"} preferRole={rowChase.responsible}
          onClose={() => setRowChase(null)} onChaseSent={() => { const t = rowChase.taskId; setRowChase(null); onChased(t); }} onSent={() => setRowChase(null)} />
      )}
      {preview && (
        <AutoChasePreviewModal open onClose={() => setPreview(null)} logId={preview.logId} pipeline={preview.pipeline} transactionId={txId} sendLabel={preview.sendLabel} />
      )}
    </article>
  );
}

// ═══ Enquiry escalation (Needs-you only) — the canonical row anatomy ═══
export function EnquiryCard({ reminder }: { reminder: EnquiryEscalationReminder }) {
  const [pending, start] = useTransition();
  const [chaseOpen, setChaseOpen] = useState(false);
  const router = useRouter();
  const { line, location } = splitAddress(reminder.propertyAddress);
  const markRaised = () => start(async () => { await markEnquiriesRaisedAction({ transactionId: reminder.transactionId }); router.refresh(); });
  const markChased = () => start(async () => { await markRaiseChasedAction({ transactionId: reminder.transactionId }); router.refresh(); });
  const snooze = (c: SnoozeChoice) => start(async () => { await snoozeEnquiryRaiseAction({ transactionId: reminder.transactionId, hours: c.hours, untilISO: c.untilISO, reason: c.reason ?? undefined }); router.refresh(); });
  return (
    <article className="rem-file">
      <div className="hw-rows">
        <div className="hw-row rem-row">
          <div className="hw-row-main">
            <Link className="hw-prop" href={`/agent/transactions/${reminder.transactionId}`} title={reminder.propertyAddress}>
              <span className="hw-prop-l1">{line}</span>
              {location && <span className="hw-prop-town">{location}</span>}
            </Link>
            <div className="hw-req">
              <span className="hw-req-line">Initial enquiries</span>
              <span className="hw-urgency" data-u="attention"><span className="hw-dot" aria-hidden /><span className="hw-status">Escalated</span></span>
              <span className="rem-meta">Waiting on the buyer&rsquo;s solicitor · {reminder.nudgeCount} {reminder.nudgeCount === 1 ? "nudge" : "nudges"} sent, no reply yet</span>
            </div>
            <div className="hw-actions">
              <SnoozeMenu variant="row" disabled={pending} onConfirm={snooze} />
              <button type="button" className="hw-quiet" data-t="coral" disabled={pending} onClick={() => setChaseOpen(true)}>Chase</button>
              <Overflow items={[
                { key: "chased", icon: <ArrowsClockwise size={15} />, title: "Mark as chased", sub: "Re-arms the nudge. No email is sent.", onClick: markChased },
                { key: "raised", icon: <Check size={15} />, title: "Mark enquiries raised", sub: "Confirms the solicitor has raised them.", onClick: markRaised },
              ]} />
            </div>
          </div>
        </div>
      </div>
      {chaseOpen && (
        <ChaseDrawer chaseTaskId={reminder.chaseTaskId ?? ""} transactionId={reminder.transactionId} propertyAddress={reminder.propertyAddress}
          milestoneName={reminder.milestoneName} chaseCount={reminder.nudgeCount} contacts={reminder.contacts} preferRole="solicitor" defaultAddRole="purchaser" enquiry
          onClose={() => setChaseOpen(false)} onChaseSent={markChased} onSent={() => setChaseOpen(false)} />
      )}
    </article>
  );
}

// ═══ Snoozed view ═══
export function SnoozedView({
  groups, milestoneInfo, exitingIds, onWake, filtered,
}: {
  groups: { txId: string; address: string; logs: AgentReminderLog[] }[];
  photoByTx?: Map<string, string | null>; milestoneInfo?: MilestoneInfo; loading?: string | null; exitingIds: Set<string>;
  onWake: (logId: string) => void; onSnooze?: (taskId: string, c: SnoozeChoice) => void; onBack?: () => void; filtered: boolean;
}) {
  if (groups.length === 0) {
    return (
      <section className="hw-card fg-surface rem-sec">
        <div className="rem-secbody-inner"><PositiveEmpty heading={filtered ? "No matching snoozed reminders" : "Nothing snoozed"} text="When you park a reminder for later it waits here until its wake date." /></div>
      </section>
    );
  }
  return (
    <section className="hw-card fg-surface rem-sec" data-tone="neutral">
      <div className="rem-sechdr" aria-hidden>
        <span className="rem-sec-ic"><Clock size={15} /></span>
        <span className="rem-sec-title">Snoozed</span>
        <span className="rem-sec-sub">Waiting for their wake date</span>
        <span className="rem-count">{groups.reduce((n, g) => n + g.logs.length, 0)}</span>
      </div>
      <div className="rem-secbody" data-open>
        <div className="rem-secbody-inner">
          {groups.map((g) => {
            const sorted = [...g.logs].sort((a, b) => +new Date(a.snoozedUntil ?? a.nextDueDate) - +new Date(b.snoozedUntil ?? b.nextDueDate));
            const { line, location } = splitAddress(g.address);
            const grouped = sorted.length > 1;
            return (
              <article className={`rem-file${grouped ? " is-grouped" : ""}`} key={g.txId}>
                {grouped && (
                  <div className="rem-group-head">
                    <Link href={`/agent/transactions/${g.txId}`} className="rem-group-id" title={g.address}>
                      <span className="rem-group-addr">{line}</span>{location && <span className="rem-group-loc">{location}</span>}
                    </Link>
                    <div className="rem-group-actions"><button type="button" className="hw-quiet" data-t="coral" onClick={() => sorted.forEach((l) => onWake(l.id))}>Wake all ({sorted.length})</button></div>
                  </div>
                )}
                <div className="hw-rows">
                  {sorted.map((l) => (
                    <div key={l.id} className={`hw-row rem-row${grouped ? " rem-row-grouped" : ""}${exitingIds.has(l.id) ? " rem-exit" : ""}`}>
                      <div className="hw-row-main">
                        {!grouped && (
                          <Link className="hw-prop" href={`/agent/transactions/${g.txId}`} title={g.address}>
                            <span className="hw-prop-l1">{line}</span>{location && <span className="hw-prop-town">{location}</span>}
                          </Link>
                        )}
                        <div className="hw-req">
                          <span className="hw-req-line">{reminderDisplayName(l, milestoneInfo)}</span>
                          <span className="hw-urgency" data-u="neutral"><span className="hw-dot" aria-hidden /><span className="hw-status">Wakes {formatDate(l.snoozedUntil ?? l.nextDueDate)}</span></span>
                        </div>
                        <div className="hw-actions"><button type="button" className="hw-quiet" data-t="coral" onClick={() => onWake(l.id)}>Wake now</button></div>
                      </div>
                    </div>
                  ))}
                </div>
              </article>
            );
          })}
        </div>
      </div>
    </section>
  );
}
