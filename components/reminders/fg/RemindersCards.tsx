"use client";

// Section cards + property groups for the Future Glass Reminders workspace. Each file is
// grouped address-first; a one-reminder file renders a single property-led ReminderRow,
// a multi-reminder file renders an address header (with bulk actions kept beside the
// address) over requirement-led rows. Every row is the ONE canonical ReminderRow anatomy
// (see ReminderRow.tsx) in its bucket variant.
//
// PRESENTATION ONLY. Every action is the real handler passed down from the workspace
// (which calls the real server actions); every control is a canonical sub-component
// (SnoozeMenu, AutoChaseCountdown, AutoChasePreviewModal, AddFirmModal, AddClientEmailModal,
// ChaseDrawer). The recipient / milestone / copy construction mirrors the Current list
// exactly so the chase drawer, affordances and modals behave identically.

import { useState, useTransition, type ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CaretRight, ArrowsClockwise, Check, DotsThree } from "@phosphor-icons/react";
import { ChaseDrawer } from "@/components/chase/ChaseDrawer";
import { SnoozeMenu, type SnoozeChoice } from "@/components/reminders/SnoozeMenu";
import { AutoChasePreviewModal } from "@/components/reminders/AutoChasePreviewModal";
import { AddClientEmailModal } from "@/components/reminders/AddClientEmailModal";
import { AddFirmModal } from "@/components/solicitors/AddFirmModal";
import { FallbackPill } from "@/components/reminders/status-pills";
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
import { ReminderRow, type ReminderRowModel, type ReminderUrg } from "./ReminderRow";

type AgentReminderLog = Awaited<ReturnType<typeof getAgentReminderLogs>>[number];
type ChaseTask = AgentReminderLog["chaseTasks"][number];
type MilestoneInfo = Record<string, { outstanding: string; responsible: "client" | "solicitor" | null; name?: string }>;
type AutopilotMap = Map<string, AutopilotStatus>;
export type GroupKey = "overdue" | "upcoming" | "chased" | "autopilot";
const VARIANT: Record<GroupKey, ReminderRowModel["variant"]> = { overdue: "attention", upcoming: "upcoming", chased: "chased", autopilot: "autopilot" };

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
function urgencyOf(log: AgentReminderLog, task: ChaseTask | null, gk: GroupKey, now: Date, cutoff: string): { u: ReminderUrg; label: string } | null {
  if (gk === "autopilot" || gk === "chased") return null; // their specialised blocks carry status
  const b = classifyReminder(log, now);
  if (task?.priority === "escalated" || b === "escalated") return { u: "attention", label: "Escalated" };
  if (b === "overdue") return { u: "warn", label: `Overdue · was due ${formatDate(log.nextDueDate)}` };
  if (b === "due_today") return { u: "info", label: "Due today" };
  if (b === "upcoming" && toUKDateStr(log.nextDueDate) <= cutoff) return { u: "pending", label: `Due ${formatDate(log.nextDueDate)}` };
  return { u: "neutral", label: `Due ${formatDate(log.nextDueDate)}` };
}

type MenuItem = { key: string; icon?: ReactNode; title: string; sub?: string; danger?: boolean; onClick?: () => void };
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

// ═══ Section card — the .fg-surface container, always present, collapsible ═══
export function SectionCard({
  tone, icon, title, sub, count, open, onToggle, collapsible = true, children,
}: { tone: "danger" | "warning" | "neutral" | "muted"; icon: ReactNode; title: string; sub?: string; count: number; open: boolean; onToggle?: () => void; collapsible?: boolean; children: ReactNode }) {
  const id = `section-${title.toLowerCase().replace(/[^a-z]+/g, "-").replace(/^-|-$/g, "")}`;
  const Head = collapsible ? "button" : "div";
  return (
    <section className="hw-card fg-surface rem-sec" data-tone={tone} id={id} style={{ scrollMarginTop: 80 }}>
      <Head type={collapsible ? "button" : undefined} className="rem-sechdr" aria-expanded={collapsible ? open : undefined} onClick={collapsible ? onToggle : undefined}>
        {collapsible && <span className="rem-caret" data-open={open || undefined}><CaretRight size={13} weight="bold" /></span>}
        <span className="rem-sec-ic">{icon}</span>
        <span className="rem-sec-title">{title}</span>
        {sub && <span className="rem-sec-sub">{sub}</span>}
        <span className="rem-count" data-tone={tone}>{count}</span>
      </Head>
      <div className="rem-secbody" data-open={open || undefined} aria-hidden={!open}>
        <div className="rem-secbody-inner">{open ? children : null}</div>
      </div>
    </section>
  );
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

// ═══ Property group — one file, built into ReminderRow models + wired actions ═══
export function FileGroup({
  group, groupKey = "overdue", milestoneInfo, autopilot, hideChase, currentUserId, loading, exitingIds, now, cutoff,
  onComplete, onChased, onSnooze, onChasedAll, onSnoozeAll, onCompleteAll,
}: {
  group: { txId: string; address: string; logs: AgentReminderLog[] };
  groupKey?: GroupKey; milestoneInfo?: MilestoneInfo; autopilot?: AutopilotMap;
  hideChase?: boolean; currentUserId?: string | null; loading: string | null; exitingIds: Set<string>;
  now: Date; cutoff: string;
} & FileCardHandlers) {
  const { txId, address, logs } = group;
  const [drawerAll, setDrawerAll] = useState(false);
  const [rowChase, setRowChase] = useState<RowChase | null>(null);
  const [addSolFor, setAddSolFor] = useState<"vendor" | "purchaser" | null>(null);
  const [addEmailFor, setAddEmailFor] = useState<{ isBuyer: boolean; contacts: { id: string; name: string; roleType: string; email: string | null }[] } | null>(null);
  const [preview, setPreview] = useState<{ logId: string; pipeline: "client" | "solicitor"; sendLabel: string } | null>(null);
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

  const buildModel = (log: AgentReminderLog, task: ChaseTask | null): ReminderRowModel => {
    const name = reminderDisplayName(log, milestoneInfo);
    const code = log.reminderRule.targetMilestoneCode;
    const info = code ? milestoneInfo?.[code] : undefined;
    const isBuyer = !!code?.startsWith("PM");
    const side = isBuyer ? "purchaser" : "vendor";
    const auto = autopilot?.get(log.id);
    const isAuto = auto?.kind === "auto";
    const sol = isBuyer ? purchaserSolicitor : vendorSolicitor;
    const solFirmRec = isBuyer ? tx.purchaserSolicitorFirm : tx.vendorSolicitorFirm;
    const genericFirm = isBuyer ? "the buyer's solicitor" : "the seller's solicitor";
    const clientList = contacts.filter((c) => c.roleType === side).map((c) => c.name);
    const clientNames = clientList.length ? joinNames(clientList) : (isBuyer ? "the buyer" : "the seller");
    const copy = renderChaseCardCopy(code, clientNames, sol?.firm?.name ?? sol?.name ?? genericFirm, clientList.length <= 1);
    const who = whoToChase({ side, responsible: info?.responsible ?? null, contacts, vendorSolicitor, purchaserSolicitor });
    const chases = task?.manualChaseCount ?? 0;
    const lastComm = task?.communications?.[0];
    const actor = lastComm ? (lastComm.isAutomated ? "Autopilot" : lastComm.createdById && currentUserId && lastComm.createdById === currentUserId ? "you" : lastComm.createdBy?.name ?? null) : null;
    const escalated = task?.priority === "escalated";
    const fallback = task?.fallbackKind;

    const recipient = who ? { label: `${who.name}${who.role ? ` (${who.role})` : ""}`, href: who.role === "solicitor" && solFirmRec?.id ? `/agent/partners/solicitor/${solFirmRec.id}` : null } : null;
    const history = chases > 0 ? `Chased ${chases}×${actor ? `, last by ${actor} ${relativeDays(lastComm!.createdAt)}` : ""}` : null;
    const meta = groupKey === "chased" ? null : (groupKey === "overdue" ? [history, chases > 0 ? "no reply yet" : null].filter(Boolean).join(" · ") || null : history);
    const chased = groupKey === "chased" ? {
      sent: task?.lastChasedAt ? `Chase sent ${relativeDays(task.lastChasedAt)}` : null,
      count: chases > 0 ? `${chases} ${chases === 1 ? "chase" : "chases"} sent` : null,
      reply: "No reply yet",
      nextDue: `Next chase due ${formatDate(log.nextDueDate)}`,
    } : null;

    const affordance: ReactNode = fallback === "blocker_solicitor"
      ? <button type="button" className="rem-fix" onClick={() => setAddSolFor(side)}>No solicitor on file yet — add one to chase</button>
      : fallback === "blocker_client_email"
        ? <button type="button" className="rem-fix" onClick={() => setAddEmailFor({ isBuyer, contacts: contacts.filter((c) => c.roleType === side).map((c) => ({ id: c.id, name: c.name, roleType: c.roleType, email: c.email ?? null })) })}>Add their email to chase them</button>
        : fallback === "no_contact_on_side"
          ? <span className="rem-fallback"><FallbackPill kind="no_contact_on_side" /></span>
          : null;

    return {
      id: log.id, variant: VARIANT[groupKey],
      property: grouped ? null : { line, location, href: `/agent/transactions/${txId}` },
      requirement: copy?.step ?? name,
      urgency: urgencyOf(log, task, groupKey, now, cutoff),
      context: copy?.line ?? info?.outstanding ?? null,
      recipient,
      meta,
      chased,
      automation: isAuto && auto ? { iso: auto.nextSend, pausedUntil: auto.pausedUntil } : null,
      escalation: escalated ? `Escalated${task?.escalatedBy?.name ? ` by ${task.escalatedBy.name}` : ""}${task?.escalationReason ? ` · ${task.escalationReason}` : ""}` : null,
      affordance,
      exiting: exitingIds.has(log.id),
      flashing: loading === (task?.id ?? log.id),
    };
  };

  const buildActions = (log: AgentReminderLog, task: ChaseTask | null): ReactNode => {
    if (!task) return null; // scheduled (no live chase task) — display only, as in Current
    const code = log.reminderRule.targetMilestoneCode;
    const info = code ? milestoneInfo?.[code] : undefined;
    const name = reminderDisplayName(log, milestoneInfo);
    const isBuyer = !!code?.startsWith("PM");
    const isExiting = exitingIds.has(log.id);
    const chaseLabel = (task.manualChaseCount ?? 0) > 0 ? "Chase again" : "Chase";
    if (hideChase) {
      return (<>
        <button type="button" className="hw-quiet" onClick={() => onChased(task.id)} disabled={isExiting}>Chased</button>
        <button type="button" className="hw-quiet" data-t="coral" onClick={() => onComplete(task.id, code)} disabled={isExiting}>Done</button>
      </>);
    }
    return (<>
      <SnoozeMenu variant="row" onConfirm={(c) => onSnooze(task.id, c)} disabled={isExiting} />
      <button type="button" className="hw-quiet" data-t="coral" disabled={isExiting}
        onClick={() => setRowChase({ taskId: task.id, name, chaseCount: task.chaseCount, isBuyer, contacts: contactsForSide(isBuyer), responsible: info?.responsible ?? undefined })}>{chaseLabel}</button>
      <Overflow items={[
        { key: "chased", icon: <ArrowsClockwise size={15} />, title: "Mark as chased", sub: "Advances the next chase date. No email is sent.", onClick: () => onChased(task.id) },
        { key: "done", icon: <Check size={15} />, title: "Confirm step done", sub: "Marks the step complete on the file.", onClick: () => onComplete(task.id, code) },
      ]} />
    </>);
  };

  const rows: { log: AgentReminderLog; task: ChaseTask | null }[] = [
    ...openTasks.map((x) => ({ log: x.log, task: x.task })),
    ...scheduled.map((l) => ({ log: l, task: null })),
  ];

  return (
    <article className={`rem-file${grouped ? " is-grouped" : ""}`}>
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
        {rows.map(({ log, task }) => (
          <ReminderRow key={log.id} grouped={grouped} model={buildModel(log, task)} actions={buildActions(log, task)}
            onViewAutomation={task || autopilot?.get(log.id)?.kind === "auto" ? () => { const a = autopilot?.get(log.id); if (a?.kind === "auto") setPreview({ logId: log.id, pipeline: a.pipeline, sendLabel: reminderDisplayName(log, milestoneInfo) }); } : undefined} />
        ))}
      </div>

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

// ═══ Enquiry escalation (rides in Needs your attention) ═══
export function EnquiryCard({ reminder }: { reminder: EnquiryEscalationReminder }) {
  const [pending, start] = useTransition();
  const [chaseOpen, setChaseOpen] = useState(false);
  const router = useRouter();
  const { line, location } = splitAddress(reminder.propertyAddress);
  const markRaised = () => start(async () => { await markEnquiriesRaisedAction({ transactionId: reminder.transactionId }); router.refresh(); });
  const markChased = () => start(async () => { await markRaiseChasedAction({ transactionId: reminder.transactionId }); router.refresh(); });
  const snooze = (c: SnoozeChoice) => start(async () => { await snoozeEnquiryRaiseAction({ transactionId: reminder.transactionId, hours: c.hours, untilISO: c.untilISO, reason: c.reason ?? undefined }); router.refresh(); });
  const model: ReminderRowModel = {
    id: reminder.transactionId, variant: "attention",
    property: { line, location, href: `/agent/transactions/${reminder.transactionId}` },
    requirement: "Initial enquiries",
    urgency: { u: "attention", label: "Escalated" },
    context: "The buyer's solicitor needs to raise their enquiries so the sale can move forward.",
    recipient: { label: reminder.solicitorName ? `${reminder.solicitorName} (buyer's solicitor)` : "the buyer's solicitor", href: null },
    meta: `${reminder.nudgeCount} ${reminder.nudgeCount === 1 ? "nudge" : "nudges"} sent · no reply yet`,
  };
  return (
    <article className="rem-file">
      <div className="hw-rows">
        <ReminderRow model={model} actions={<>
          <SnoozeMenu variant="row" disabled={pending} onConfirm={snooze} />
          <button type="button" className="hw-quiet" data-t="coral" disabled={pending} onClick={() => setChaseOpen(true)}>Chase</button>
          <Overflow items={[
            { key: "chased", icon: <ArrowsClockwise size={15} />, title: "Mark as chased", sub: "Re-arms the nudge. No email is sent.", onClick: markChased },
            { key: "raised", icon: <Check size={15} />, title: "Mark enquiries raised", sub: "Confirms the solicitor has raised them.", onClick: markRaised },
          ]} />
        </>} />
      </div>
      {chaseOpen && (
        <ChaseDrawer chaseTaskId={reminder.chaseTaskId ?? ""} transactionId={reminder.transactionId} propertyAddress={reminder.propertyAddress}
          milestoneName={reminder.milestoneName} chaseCount={reminder.nudgeCount} contacts={reminder.contacts} preferRole="solicitor" defaultAddRole="purchaser" enquiry
          onClose={() => setChaseOpen(false)} onChaseSent={markChased} onSent={() => setChaseOpen(false)} />
      )}
    </article>
  );
}

// ═══ Snoozed group — the quiet deferred bucket ═══
export function SnoozedGroup({
  group, milestoneInfo, exitingIds, onWake,
}: { group: { txId: string; address: string; logs: AgentReminderLog[] }; milestoneInfo?: MilestoneInfo; exitingIds: Set<string>; onWake: (logId: string) => void }) {
  const { txId, address, logs } = group;
  const sorted = [...logs].sort((a, b) => +new Date(a.snoozedUntil ?? a.nextDueDate) - +new Date(b.snoozedUntil ?? b.nextDueDate));
  const { line, location } = splitAddress(address);
  const grouped = sorted.length > 1;
  return (
    <article className={`rem-file rem-file-snoozed${grouped ? " is-grouped" : ""}`}>
      {grouped && (
        <div className="rem-group-head">
          <Link href={`/agent/transactions/${txId}`} className="rem-group-id" title={address}>
            <span className="rem-group-addr">{line}</span>{location && <span className="rem-group-loc">{location}</span>}
          </Link>
          <div className="rem-group-actions"><button type="button" className="hw-quiet" data-t="coral" onClick={() => sorted.forEach((l) => onWake(l.id))}>Wake all ({sorted.length})</button></div>
        </div>
      )}
      <div className="hw-rows">
        {sorted.map((l) => {
          const code = l.reminderRule.targetMilestoneCode;
          const info = code ? milestoneInfo?.[code] : undefined;
          const model: ReminderRowModel = {
            id: l.id, variant: "snoozed",
            property: grouped ? null : { line, location, href: `/agent/transactions/${txId}` },
            requirement: reminderDisplayName(l, milestoneInfo),
            context: info?.outstanding || null,
            wake: `Wakes ${formatDate(l.snoozedUntil ?? l.nextDueDate)}`,
            exiting: exitingIds.has(l.id),
          };
          return <ReminderRow key={l.id} grouped={grouped} model={model} actions={<button type="button" className="hw-quiet" data-t="coral" onClick={() => onWake(l.id)}>Wake now</button>} />;
        })}
      </div>
    </article>
  );
}
