"use client";

// Section cards + property groups for the Future Glass Reminders workspace. Each file is
// grouped under a disclosure, including files with just one reminder.
//
// PRESENTATION ONLY. Every action is the real handler passed down from the workspace
// (which calls the real server actions); every control is a canonical sub-component
// (SnoozeMenu, AutoChaseCountdown, AutoChasePreviewModal, AddFirmModal, AddClientEmailModal,
// ChaseDrawer). The recipient / milestone / copy construction mirrors the Current list
// exactly so the chase drawer, affordances and modals behave identically.

import { Collapse } from "@/components/ui/Collapse";
import { PropertyThumb } from "@/components/ui/PropertyThumb";
import { AccountPrimaryButton } from "@/components/ui/AccountPrimaryButton";
import { AccountChaseButton } from "@/app/dev/components/align/hub/rows";
import { useId, useRef, useState, useTransition, type ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CaretRight, ArrowsClockwise, Check, DotsThreeVertical } from "@phosphor-icons/react";
import { ChaseDrawer } from "@/components/chase/ChaseDrawer";
import { SnoozeMenu, type SnoozeChoice } from "@/components/reminders/SnoozeMenu";
import { AutoChasePreviewModal } from "@/components/reminders/AutoChasePreviewModal";
import { AddClientEmailModal } from "@/components/reminders/AddClientEmailModal";
import { AddFirmModal } from "@/components/solicitors/AddFirmModal";
import { FallbackPill } from "@/components/reminders/status-pills";
import { Popover, PopoverMenuItem } from "@/components/ui/Popover";
import { InlineStepConfirmation, type StepConfirmationResult } from "@/components/milestones/InlineStepConfirmation";
import { getEventDateLabel } from "@/lib/portal-copy";
import { CountBadge } from "@/components/ui/CountBadge";
import { useShellFeedback } from "@/components/layout/futureglass/shell-feedback";
import { pickLiveChase } from "@/lib/reminders/pick-live-chase";
import { classifyReminder } from "@/lib/reminders/classify";
import { formatDate, toUKDateStr } from "@/lib/utils";
import { isActiveRoundContact } from "@/lib/contacts/round-scope";
import { withSolicitorRecipients, whoToChase, type SolicitorRef, type ChaseContact } from "@/lib/services/chase-recipients";
import { fgReminderPresentation, chaseCountPhrase } from "@/lib/reminders/fg-presentation";
import { saveSolicitorsAction } from "@/app/actions/transactions";
import { markEnquiriesRaisedAction, markRaiseChasedAction, snoozeEnquiryRaiseAction } from "@/app/actions/enquiries";
import type { AutopilotStatus } from "@/lib/services/reminder-autopilot";
import type { getAgentReminderLogs } from "@/lib/services/reminders";
import type { EnquiryEscalationReminder } from "@/lib/services/enquiry-escalations";
import { ReminderRow, type ReminderRowModel, type ReminderUrg } from "./ReminderRow";

type AgentReminderLog = Awaited<ReturnType<typeof getAgentReminderLogs>>[number];
type ChaseTask = AgentReminderLog["chaseTasks"][number];
type MilestoneInfo = Record<string, { outstanding: string; responsible: "client" | "solicitor" | null; name?: string; eventDateRequired?: boolean }>;
type AutopilotMap = Map<string, AutopilotStatus>;
export type GroupKey = "overdue" | "upcoming" | "chased" | "autopilot";
const VARIANT: Record<GroupKey, ReminderRowModel["variant"]> = { overdue: "attention", upcoming: "upcoming", chased: "chased", autopilot: "autopilot" };

// ── pure helpers (identical logic to the Current list) ───────────────────────────
function reminderDisplayName(log: AgentReminderLog, mi?: MilestoneInfo): string {
  const code = log.reminderRule.targetMilestoneCode;
  return (code ? mi?.[code]?.name : undefined) ?? log.reminderRule.name.replace(/^Chase:\s*/i, "");
}
function splitAddress(address: string): { line: string; location: string } {
  const parts = address.split(",").map(part => part.trim()).filter(Boolean);
  if (parts.length < 2) return { line: address, location: "" };
  const postcodeOnly = /^[a-z]{1,2}\d[a-z\d]?\s*\d[a-z]{2}(?:\s*\(demo\))?$/i;
  const split = parts.length > 2 && postcodeOnly.test(parts[parts.length - 1]) ? parts.length - 2 : parts.length - 1;
  return { line: parts.slice(0, split).join(", "), location: parts.slice(split).join(", ") };
}

export function ReminderPropertyHeader({ address, photoUrl, href, count, status, statusTone, notices, open, toggle, children }: {
  address: string; photoUrl?: string | null; href?: string; count: number; status: string; statusTone?: "attention" | "warn"; notices?: readonly string[]; open: boolean; toggle: () => void; children?: ReactNode;
}) {
  const noticeId = useId();
  const { line, location } = splitAddress(address);
  return <div className="rem-group-head">
    <button type="button" className="hw-icbtn rem-property-toggle" aria-expanded={open} aria-describedby={notices?.length ? noticeId : undefined}
      aria-label={[address, count + (count === 1 ? " reminder" : " reminders"), status].filter(Boolean).join(", ")} onClick={toggle}>
      <span className="rem-caret" data-open={open || undefined}><CaretRight size={14} weight="bold" /></span>
    </button>
    <div className="rem-group-info">
      {photoUrl !== undefined && <span className="rem-property-thumb"><PropertyThumb photoUrl={photoUrl} size={36} /></span>}
      <div className="rem-group-id">
        {href ? <Link href={href} className="rem-group-addr" title={address}>{line}</Link>
          : <span className="rem-group-addr" title={address}>{line}</span>}
        {location && <span className="rem-group-loc">{location}</span>}
      </div>
    </div>
    <span className="rem-summary"><span>{count} {count === 1 ? "reminder" : "reminders"}</span>{status && <strong data-tone={statusTone}>{status}</strong>}</span>
    {children}
    {!!notices?.length && <div id={noticeId} className="rem-file-notices">
      {notices.map(reason => <span key={reason}>{reason}</span>)}
    </div>}
  </div>;
}

function groupStatus(logs: AgentReminderLog[], key: GroupKey, now: Date) {
  if (key === "autopilot") return { status: "" };
  const states = logs.map(log => pickLiveChase(log.chaseTasks)?.priority === "escalated" ? "escalated" : classifyReminder(log, now));
  for (const state of ["escalated", "overdue", "due_today"] as const) {
    const count = states.filter(value => value === state).length;
    if (count) return { status: count + " " + (state === "due_today" ? "due today" : state),
      statusTone: state === "escalated" ? "attention" : state === "overdue" ? "warn" : undefined } as const;
  }
  const earliest = Math.min(...logs.map(log => +new Date(log.nextDueDate)));
  return { status: "Next due " + formatDate(new Date(earliest)) };
}
function relativeDays(when: Date | string): string {
  const d = Math.floor((Date.now() - new Date(when).getTime()) / 86400000);
  return d <= 0 ? "today" : d === 1 ? "yesterday" : `${d} days ago`;
}
// Who sent the last chase (mirrors the Current list): Autopilot for an automated
// send, "you" for the viewer, otherwise the colleague's name. The actor fields are
// present on the work-queue query (optional on the shared type, omitted by the
// file-detail query), so this safely returns null when they're absent.
function lastChaseActor(
  comm: { isAutomated?: boolean; createdById?: string | null; createdBy?: { name: string | null } | null },
  currentUserId?: string | null,
): string | null {
  if (comm.isAutomated) return "Autopilot";
  if (comm.createdById && currentUserId && comm.createdById === currentUserId) return "you";
  return comm.createdBy?.name ?? null;
}
function urgencyOf(log: AgentReminderLog, task: ChaseTask | null, gk: GroupKey, now: Date, cutoff: string): { u: ReminderUrg; label: string } | null {
  if (gk === "autopilot" || gk === "chased") return null; // their specialised blocks carry status
  const b = classifyReminder(log, now);
  if (task?.priority === "escalated" || b === "escalated") return { u: "attention", label: "Escalated" };
  if (b === "overdue") return { u: "warn", label: `Overdue since ${formatDate(log.nextDueDate)}` };
  if (b === "due_today") return { u: "info", label: "Due today" };
  if (b === "upcoming" && toUKDateStr(log.nextDueDate) <= cutoff) return { u: "pending", label: `Due ${formatDate(log.nextDueDate)}` };
  return { u: "neutral", label: `Due ${formatDate(log.nextDueDate)}` };
}

type MenuItem = { key: string; icon?: ReactNode; title: string; sub?: string; danger?: boolean; onClick?: () => void };
function Overflow({ items, label = "More actions", disabled }: { items: MenuItem[]; label?: string; disabled?: boolean }) {
  if (!items.length) return null;
  if (disabled) return <button type="button" className="hw-icbtn" aria-label={label} disabled><DotsThreeVertical size={18} weight="bold" /></button>;
  return (
    <Popover placement="bottom-end" width={260} focusFirstOnKeyboardOpen restoreTriggerFocus menuArrowNavigation trigger={open => (
      <button type="button" className="hw-icbtn" aria-label={label} aria-haspopup="menu" aria-expanded={open}>
        <DotsThreeVertical size={18} weight="bold" />
      </button>
    )}>
      {close => items.map(item => (
        <PopoverMenuItem key={item.key} icon={item.icon} description={item.sub}
          tone={item.danger ? "danger" : "default"} onClick={() => {
            close();
            item.onClick?.();
          }}>
          {item.title}
        </PopoverMenuItem>
      ))}
    </Popover>
  );
}

// ═══ Section card — the .fg-surface container, always present, collapsible ═══
export function SectionCard({
  tone, icon, title, sub, count, open, onToggle, collapsible = true, children,
}: { tone: "danger" | "warning" | "neutral" | "muted"; icon: ReactNode; title: string; sub?: string; count: number | null; open: boolean; onToggle?: () => void; collapsible?: boolean; children: ReactNode }) {
  const id = `section-${title.toLowerCase().replace(/[^a-z]+/g, "-").replace(/^-|-$/g, "")}`;
  const Head = collapsible ? "button" : "div";
  return (
    <section className="hw-card fg-surface rem-sec" data-tone={tone} data-hub-focus-scope id={id} style={{ scrollMarginTop: 80 }}>
      <Head type={collapsible ? "button" : undefined} className="rem-sechdr" data-hub-focus-fallback tabIndex={collapsible ? undefined : -1} aria-expanded={collapsible ? open : undefined} onClick={collapsible ? onToggle : undefined}>
        {collapsible && <span className="hw-icbtn rem-section-toggle"><span className="rem-caret" data-open={open || undefined}><CaretRight size={13} weight="bold" /></span></span>}
        <span className="rem-sec-ic">{icon}</span>
        <span className="rem-sec-label">
          <span className="rem-sec-title">{title}</span>
          {sub && <span className="rem-sec-sub">{sub}</span>}
        </span>
        {count !== null && <CountBadge value={count} variant="reminders" tone={tone} blurOnChange />}
      </Head>
      <Collapse className="rem-secbody" open={open}>
        <div className="rem-secbody-inner" inert={!open}>{children}</div>
      </Collapse>
    </section>
  );
}

export type FileCardHandlers = {
  onComplete: (taskId: string, dates: { confirmationDate: string; eventDate?: string }) => Promise<StepConfirmationResult>;
  onChased: (taskId: string) => void;
  onChaseSent: (taskId: string) => void;
  onSnooze: (taskId: string, choice: SnoozeChoice) => void | Promise<boolean>;
  onChasedAll: (taskIds: string[], logIds: string[]) => void;
  onSnoozeAll: (logIds: string[], taskIds: string[], choice: SnoozeChoice) => void | Promise<boolean>;
  onCompleteAll: (tasks: { taskId: string; code: string | null }[]) => void;
};

type RowChase = { taskId: string; name: string; chaseCount: number; isBuyer: boolean; contacts: ChaseContact[]; responsible?: "client" | "solicitor" };

// ═══ Property group — one file, built into ReminderRow models + wired actions ═══
export function ReminderBulkActions({ count, groupSize, disabled, onSnooze, onChase, onMarkChased, onComplete }: {
  count: number; groupSize: number; disabled?: boolean; onSnooze: (choice: SnoozeChoice) => void | boolean | Promise<void | boolean>;
  onChase: () => void; onMarkChased: () => void; onComplete: () => void;
}) {
  return <>
    <span className="rem-bulk-menu">
      <Overflow label="Bulk actions" disabled={disabled} items={[
        { key: "allchased", icon: <ArrowsClockwise size={15} />, title: "Mark all as chased", sub: "Advances every chase date. No emails sent.", onClick: onMarkChased },
        { key: "alldone", icon: <Check size={15} />, title: "Confirm all steps done", sub: "Marks every step complete on the file.", onClick: onComplete },
      ]} />
    </span>
    <div className="rem-group-actions">
      <SnoozeMenu variant="all" groupSize={groupSize} count={count} disabled={disabled} onConfirm={onSnooze} />
      <AccountPrimaryButton size="sm" onClick={onChase} disabled={disabled}>{count === groupSize ? "Chase all" : `Chase all (${count})`}</AccountPrimaryButton>
    </div>
  </>;
}

export function ReminderActiveActions({ disabled, onSnooze, onChase, onMarkChased, onComplete }: {
  disabled?: boolean; onSnooze: (choice: SnoozeChoice) => void | boolean | Promise<void | boolean>;
  onChase: () => void; onMarkChased: () => void; onComplete: () => void;
}) {
  return <>
    <SnoozeMenu variant="icon-circle" onConfirm={onSnooze} disabled={disabled} />
    <AccountChaseButton variant="secondary" disabled={disabled} onClick={onChase} label="Chase" />
    <Overflow disabled={disabled} items={[
      { key: "chased", icon: <ArrowsClockwise size={15} />, title: "Mark as chased", sub: "Advances the next chase date. No email is sent.", onClick: onMarkChased },
      { key: "done", icon: <Check size={15} />, title: "Confirm step done", sub: "Marks the step complete on the file.", onClick: onComplete },
    ]} />
  </>;
}

export function FileGroup({
  propertyOpen, toggleProperty, group, photoUrl, groupKey = "overdue", demo = false, milestoneInfo, autopilot, hideChase, currentUserId, loading, exitingIds, now, cutoff,
  onComplete, onChased, onChaseSent, onSnooze, onChasedAll, onSnoozeAll, onCompleteAll,
}: {
  photoUrl?: string | null; propertyOpen: boolean; toggleProperty: () => void; group: { txId: string; address: string; logs: AgentReminderLog[] };
  groupKey?: GroupKey; demo?: boolean; milestoneInfo?: MilestoneInfo; autopilot?: AutopilotMap;
  hideChase?: boolean; currentUserId?: string | null; loading: ReadonlySet<string>; exitingIds: Set<string>;
  now: Date; cutoff: string;
} & FileCardHandlers) {
  const { txId, address, logs } = group;
  const [drawerAll, setDrawerAll] = useState(false);
  const [confirmingTask, setConfirmingTask] = useState<string | null>(null);
  const confirmTrigger = useRef<HTMLElement | null>(null);
  function openConfirmation(taskId: string) {
    confirmTrigger.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    setConfirmingTask(taskId);
  }
  function closeConfirmation() {
    setConfirmingTask(null);
    requestAnimationFrame(() => {
      if (confirmTrigger.current?.isConnected && confirmTrigger.current !== document.body) {
        confirmTrigger.current.focus({ preventScroll: true });
      }
    });
  }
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
  const allLogIds = openTasks.map(({ log }) => log.id);
  const bulkBusy = openTasks.some(({ task, log }) => loading.has(task.id) || exitingIds.has(log.id));
  const soleOpen = openTasks.length === 1 ? openTasks[0] : null;
  const soleIsBuyer = soleOpen ? !!soleOpen.log.reminderRule.targetMilestoneCode?.startsWith("PM") : false;
  const multiBulk = openTasks.length >= 2 && !hideChase;
  // #2: "client / solicitor auto-chase is off (or paused)" is a FILE-level fact, so
  // state it once in the property header rather than repeating it on every row (the
  // autochase_off / solicitor_autochase_off categories from reminder-autopilot.ts).
  const offReasons = [...new Set(logs
    .map((l) => autopilot?.get(l.id))
    .filter((a) => a?.kind === "manual" && (a.category === "autochase_off" || a.category === "solicitor_autochase_off"))
    .map((a) => (a?.kind === "manual" ? a.reason : null))
    .filter((r): r is string => !!r))];

  const buildModel = (log: AgentReminderLog, task: ChaseTask | null): ReminderRowModel => {
    const name = reminderDisplayName(log, milestoneInfo);
    const code = log.reminderRule.targetMilestoneCode;
    const info = code ? milestoneInfo?.[code] : undefined;
    const isBuyer = !!code?.startsWith("PM");
    const side = isBuyer ? "purchaser" : "vendor";
    const auto = autopilot?.get(log.id);
    const isAuto = auto?.kind === "auto";
    const solFirmRec = isBuyer ? tx.purchaserSolicitorFirm : tx.vendorSolicitorFirm;
    // FG presentation: generic requirement title + role-based context (NO person names;
    // the person is shown on the recipient). Current list output is unchanged.
    const pres = fgReminderPresentation(code, { milestoneName: info?.name || log.reminderRule.name.replace(/^Chase:\s*/i, ""), responsible: info?.responsible ?? null });
    const who = whoToChase({ side, responsible: info?.responsible ?? null, contacts, vendorSolicitor, purchaserSolicitor });
    const chases = task?.manualChaseCount ?? 0;
    const totalChases = task?.chaseCount ?? 0;
    const escalated = task?.priority === "escalated";
    const fallback = task?.fallbackKind;
    // #1: the inline fix affordances key off the AUTHORITATIVE autopilot category
    // (reminder-autopilot.ts), NOT the raw fallbackKind column. fallbackKind never
    // holds "blocker_solicitor"/"blocker_client_email" (those are ManualCategory
    // values derived in resolveAutopilot), so the old fallbackKind condition never
    // fired for real data — the fix buttons only appeared against fabricated fixtures.
    const manualCat = auto?.kind === "manual" ? auto.category : null;
    // #5: last-chase attribution (who + when) from the real outbound comm, mirroring
    // the Current list. Actor: Autopilot (automated) / you / the colleague's name.
    const lastComm = task?.communications?.[0];
    const lastActor = lastComm ? lastChaseActor(lastComm, currentUserId) : null;
    const lastChased = lastComm ? `Last chased ${relativeDays(lastComm.createdAt)}${lastActor ? ` by ${lastActor}` : ""}` : null;
    // #2: the honest "why this is manual" reason, for the info / solicitor-handover
    // categories. "exhausted" is suppressed (the chase line already states it); the
    // blocker categories render as the add-affordances above; off/paused are stated
    // once per file in the footer, not per row.
    const manualReason = auto?.kind === "manual" && (auto.category === "info" || auto.category === "solicitor_handover") && auto.reason ? auto.reason : null;

    // Recipient = the actual person/firm being chased (avatar + name), distinct from the
    // responsible role stated in the context. No redundant Buyer/Seller label.
    const recipientRole = who?.role === "solicitor" ? "solicitor" : who?.role === "mortgage broker" ? "broker" : side;
    const recipientContact = tx.contacts.find((contact) =>
      contact.roleType === recipientRole && contact.name === who?.name && isActiveRoundContact(contact, tx.activeBuyerRoundId ?? null),
    );
    const principals = who?.role === null ? tx.contacts.filter(contact =>
      contact.roleType === side && isActiveRoundContact(contact, tx.activeBuyerRoundId ?? null),
    ) : [];
    const recipient = who ? { people: principals, name: who.name, roleType: recipientRole, image: recipientContact?.image, href: !demo && who.role === "solicitor" && solFirmRec?.id ? `/agent/partners/solicitor/${solFirmRec.id}` : null } : null;
    // #5: an open, never-chased row reads "Not chased yet" (Current parity) rather than
    // a blank; a chased-at-least-once row shows the count phrase.
    const chaseHistory = groupKey === "chased" ? null : totalChases === 0 && !lastComm ? "Not chased yet" : chases > 0 ? chaseCountPhrase(chases) : null;
    const chased = groupKey === "chased" ? {
      sent: task?.lastChasedAt ? `Chase sent ${relativeDays(task.lastChasedAt)}${lastActor ? ` by ${lastActor}` : ""}` : null,
      count: chases > 0 ? chaseCountPhrase(chases) : null,
      nextDue: `Next chase due ${formatDate(log.nextDueDate)}`,
    } : null;
    const sideContacts = contacts.filter((c) => c.roleType === side);

    const affordance: ReactNode = manualCat === "blocker_solicitor"
      ? <button type="button" className="rem-fix" onClick={() => setAddSolFor(side)}>No solicitor on file yet, add one to chase</button>
      : manualCat === "blocker_client_email"
        ? <button type="button" className="rem-fix" onClick={() => setAddEmailFor({ isBuyer, contacts: sideContacts.map((c) => ({ id: c.id, name: c.name, roleType: c.roleType, email: c.email ?? null })) })}>{sideContacts.some((c) => c.email) ? "Update their email to chase them" : "Add their email to chase them"}</button>
        : fallback === "no_contact_on_side"
          ? <span className="rem-fallback"><FallbackPill kind="no_contact_on_side" /></span>
          : null;

    return {
      id: log.id, variant: VARIANT[groupKey],
      property: null,
      requirement: pres.title || name,
      urgency: urgencyOf(log, task, groupKey, now, cutoff),
      context: pres.context || info?.outstanding || null,
      recipient,
      chaseHistory,
      lastChased,
      manualReason,
      chased,
      automation: isAuto && auto ? { iso: auto.nextSend, pausedUntil: auto.pausedUntil } : null,
      escalation: escalated ? `Escalated${task?.escalatedBy?.name ? ` by ${task.escalatedBy.name}` : ""}${task?.escalatedAt ? ` on ${formatDate(task.escalatedAt)}` : ""}${task?.escalationReason ? `, ${task.escalationReason}` : ""}` : null,
      affordance,
      exiting: exitingIds.has(log.id),
      flashing: loading.has(task?.id ?? log.id),
    };
  };

  const buildActions = (log: AgentReminderLog, task: ChaseTask | null): ReactNode => {
    if (!task) return null; // scheduled (no live chase task) — display only, as in Current
    const code = log.reminderRule.targetMilestoneCode;
    const info = code ? milestoneInfo?.[code] : undefined;
    const name = reminderDisplayName(log, milestoneInfo);
    const isBuyer = !!code?.startsWith("PM");
    const isExiting = exitingIds.has(log.id) || loading.has(task.id);
    if (hideChase) {
      // #4: admins keep Snooze (Current parity — SnoozeMenu is rendered for every
      // row there, before the admin Chased/Done pair). Chasing stays hidden; deferring
      // a reminder is a valid admin action and grants no additional chase permission.
      return (<>
        <SnoozeMenu variant="icon-circle" onConfirm={(c) => onSnooze(task.id, c)} disabled={isExiting} />
        <button type="button" className="hw-quiet" onClick={() => onChased(task.id)} disabled={isExiting}>Chased</button>
        <button type="button" className="hw-quiet" data-t="coral" onClick={() => openConfirmation(task.id)} disabled={isExiting}>Done</button>
      </>);
    }
    return <ReminderActiveActions disabled={isExiting}
      onSnooze={(c) => onSnooze(task.id, c)}
      onChase={() => demo ? onChaseSent(task.id) : setRowChase({ taskId: task.id, name, chaseCount: task.chaseCount, isBuyer, contacts: contactsForSide(isBuyer), responsible: info?.responsible ?? undefined })}
      onMarkChased={() => onChased(task.id)} onComplete={() => openConfirmation(task.id)} />;
  };

  const rows: { log: AgentReminderLog; task: ChaseTask | null }[] = [
    ...openTasks.map((x) => ({ log: x.log, task: x.task })),
    ...scheduled.map((l) => ({ log: l, task: null })),
  ];

  return (
    <article className="rem-file is-grouped">
        <ReminderPropertyHeader notices={offReasons} photoUrl={photoUrl} address={address} href={demo ? undefined : "/agent/transactions/" + txId} count={logs.length} open={propertyOpen} toggle={toggleProperty} {...groupStatus(logs, groupKey, now)}>
          {multiBulk && <ReminderBulkActions count={openTasks.length} groupSize={logs.length} disabled={bulkBusy}
            onSnooze={(c) => onSnoozeAll(allLogIds, allTaskIds, c)}
            onChase={() => demo ? onChasedAll(allTaskIds, allLogIds) : setDrawerAll(true)}
            onMarkChased={() => onChasedAll(allTaskIds, allLogIds)}
            onComplete={() => onCompleteAll(openTasks.map((x) => ({ taskId: x.task.id, code: x.log.reminderRule.targetMilestoneCode })))} />}
        </ReminderPropertyHeader>
      <Collapse className="rem-secbody rem-property-body" open={propertyOpen}><div className="rem-property-inner" inert={!propertyOpen}>
      <div className="hw-rows">
        {rows.map(({ log, task }) => (
          <div key={log.id} className="rem-row-slot" data-hub-row={log.id}><ReminderRow grouped model={buildModel(log, task)} actions={buildActions(log, task)}
            onViewAutomation={task || autopilot?.get(log.id)?.kind === "auto" ? () => { const a = autopilot?.get(log.id); if (a?.kind === "auto") setPreview({ logId: log.id, pipeline: a.pipeline, sendLabel: reminderDisplayName(log, milestoneInfo) }); } : undefined} />
            {task && confirmingTask === task.id && propertyOpen && (() => {
              // Authoritative: the milestone definition's eventDateRequired drives
              // whether a separate event date is captured (survey/valuation have a
              // future booking date; exchange/completion their real date). Ordinary
              // steps record only the confirmation date.
              const code = log.reminderRule.targetMilestoneCode;
              const needsEvent = !!(code && milestoneInfo?.[code]?.eventDateRequired);
              return (
                <InlineStepConfirmation
                  eventDateLabel={needsEvent && code ? getEventDateLabel(code) : undefined}
                  onCancel={closeConfirmation}
                  onConfirm={async (confirmationDate, eventDate) => {
                    const result = await onComplete(task.id, { confirmationDate, eventDate });
                    if (result.ok) setConfirmingTask(null);
                    return result;
                  }} />
              );
            })()}
          </div>
        ))}
      </div>
      </div></Collapse>

      {/* Modals — same components + handlers as the Current list */}
      {addSolFor && (
        <AddFirmModal prefillName="" demo={demo} onClose={() => setAddSolFor(null)}
          onCreated={async (firm, handler) => {
            const sideKey = addSolFor;
            // Specimen: the modal already simulated the create; skip the file write + refresh.
            if (!demo && handler) {
              try {
                await saveSolicitorsAction(txId, sideKey === "vendor"
                  ? { vendorSolicitorFirmId: firm.id, vendorSolicitorContactId: handler.id }
                  : { purchaserSolicitorFirmId: firm.id, purchaserSolicitorContactId: handler.id });
              } catch { /* keep the add-solicitor nudge */ }
            }
            setAddSolFor(null);
            if (!demo) setTimeout(() => router.refresh(), 380);
          }} />
      )}
      {addEmailFor && (
        <AddClientEmailModal contacts={addEmailFor.contacts} isBuyer={addEmailFor.isBuyer} demo={demo} variant="futureglass" onClose={() => setAddEmailFor(null)} onSaved={() => { setAddEmailFor(null); if (!demo) router.refresh(); }} />
      )}
      {!demo && drawerAll && (
        <ChaseDrawer shellSendFeedback chaseTaskId={milestones[0]?.chaseTaskId ?? ""} transactionId={txId} propertyAddress={address}
          milestoneName={milestones[0]?.name ?? ""} chaseCount={maxChaseCount}
          contacts={soleOpen ? contactsForSide(soleIsBuyer) : allRecipients}
          defaultAddRole={soleOpen ? (soleIsBuyer ? "purchaser" : "vendor") : undefined}
          milestones={milestones.length > 1 ? milestones : undefined}
          onClose={() => setDrawerAll(false)} onChaseSent={() => onChaseSent(milestones[0]?.chaseTaskId ?? "")} onSent={() => setDrawerAll(false)} />
      )}
      {!demo && rowChase && (
        <ChaseDrawer shellSendFeedback chaseTaskId={rowChase.taskId} transactionId={txId} propertyAddress={address}
          milestoneName={rowChase.name} chaseCount={rowChase.chaseCount} contacts={rowChase.contacts}
          defaultAddRole={rowChase.isBuyer ? "purchaser" : "vendor"} preferRole={rowChase.responsible}
          onClose={() => setRowChase(null)} onChaseSent={() => { const t = rowChase.taskId; setRowChase(null); onChaseSent(t); }} onSent={() => setRowChase(null)} />
      )}
      {preview && (
        <AutoChasePreviewModal open onClose={() => setPreview(null)} logId={preview.logId} pipeline={preview.pipeline} transactionId={txId} sendLabel={preview.sendLabel}
          specimenData={demo ? { ok: true, pipeline: preview.pipeline, recipientName: "Demo recipient", recipientRole: preview.pipeline === "client" ? "Client" : "Solicitor", subject: "Update on your sale", html: "<p>Hello,</p><p>Are you able to share an update on the outstanding step?</p><p>Thanks,<br>The Sales Progressor</p>" } : undefined} />
      )}
    </article>
  );
}

// ═══ Enquiry escalation (rides in Needs your attention) ═══
export function EnquiryCard({ reminder, photoUrl = null, demo = false }: { photoUrl?: string | null; reminder: EnquiryEscalationReminder; demo?: boolean }) {
  const [pending, start] = useTransition();
  const [chaseOpen, setChaseOpen] = useState(false);
  const router = useRouter();
  const { line, location } = splitAddress(reminder.propertyAddress);
  const feedback = useShellFeedback();
  const update = (title: string, action: () => Promise<{ ok: boolean }>) => new Promise<boolean>((resolve) => start(async () => {
    const handle = feedback.publish({ title: "Updating enquiry", detail: line });
    try {
      const result = demo ? { ok: true } : await action();
      if (!result.ok) {
        handle.fail("Unable to update enquiry", line);
        resolve(false);
        return;
      }
      handle.succeed(title, line);
      if (!demo) router.refresh();
      resolve(true);
    } catch {
      handle.fail("Unable to update enquiry", line);
      resolve(false);
    }
  }));  const transactionId = reminder.transactionId;
  const markRaised = () => update("Enquiries marked as raised", () => markEnquiriesRaisedAction({ transactionId }));
  const markChased = () => update("Chase recorded", () => markRaiseChasedAction({ transactionId }));
  const snooze = (choice: SnoozeChoice) => update("Enquiry snoozed", () => snoozeEnquiryRaiseAction({
    transactionId, hours: choice.hours, untilISO: choice.untilISO, reason: choice.reason ?? undefined,
  }));
  const model: ReminderRowModel = {
    id: reminder.transactionId, variant: "attention",
    property: { line, location, photoUrl, href: demo ? undefined : `/agent/transactions/${reminder.transactionId}` },
    requirement: "Initial enquiries",
    urgency: { u: "attention", label: "Escalated" },
    context: "The buyer's solicitor needs to raise their enquiries so the sale can move forward.",
    recipient: { name: reminder.solicitorName || "the buyer's solicitor", roleType: "solicitor", href: null },
    chaseHistory: `${reminder.nudgeCount} ${reminder.nudgeCount === 1 ? "nudge" : "nudges"} sent`,

  };
  return (
    <article className="rem-file">
      <div className="hw-rows">
        <ReminderRow model={model} actions={<>
          <SnoozeMenu variant="icon-circle" disabled={pending} onConfirm={snooze} />
          <AccountChaseButton variant="secondary" disabled={pending || demo} onClick={() => setChaseOpen(true)} label="Chase" />
          <Overflow items={[
            { key: "chased", icon: <ArrowsClockwise size={15} />, title: "Mark as chased", sub: "Re-arms the nudge. No email is sent.", onClick: markChased },
            { key: "raised", icon: <Check size={15} />, title: "Mark enquiries raised", sub: "Confirms the solicitor has raised them.", onClick: markRaised },
          ]} />
        </>} />
      </div>
      {chaseOpen && (
        <ChaseDrawer shellSendFeedback chaseTaskId={reminder.chaseTaskId ?? ""} transactionId={reminder.transactionId} propertyAddress={reminder.propertyAddress}
          milestoneName={reminder.milestoneName} chaseCount={reminder.nudgeCount} contacts={reminder.contacts} preferRole="solicitor" defaultAddRole="purchaser" enquiry
          onClose={() => setChaseOpen(false)} onChaseSent={markChased} onSent={() => setChaseOpen(false)} />
      )}
    </article>
  );
}

// ═══ Snoozed group — the quiet deferred bucket ═══
export function SnoozedGroup({
  propertyOpen, toggleProperty, group, milestoneInfo, exitingIds, onWake, onExtend, demo = false,
}: { propertyOpen: boolean; toggleProperty: () => void; group: { txId: string; address: string; logs: AgentReminderLog[] }; milestoneInfo?: MilestoneInfo; exitingIds: Set<string>; onWake: (logId: string) => void; onExtend?: (logId: string, choice: SnoozeChoice) => Promise<boolean>; demo?: boolean }) {
  const { txId, address, logs } = group;
  const sorted = [...logs].sort((a, b) => +new Date(a.snoozedUntil ?? a.nextDueDate) - +new Date(b.snoozedUntil ?? b.nextDueDate));
  return (
    <article className="rem-file rem-file-snoozed is-grouped">
        <ReminderPropertyHeader address={address} href={demo ? undefined : "/agent/transactions/" + txId} count={logs.length} open={propertyOpen} toggle={toggleProperty} status={"Next wake " + formatDate(sorted[0].snoozedUntil ?? sorted[0].nextDueDate)}>
          {sorted.length > 1 && <div className="rem-group-actions"><button type="button" className="hw-quiet" data-t="coral" onClick={() => sorted.forEach((l) => onWake(l.id))}>Wake all</button></div>}
        </ReminderPropertyHeader>
      <Collapse className="rem-secbody rem-property-body" open={propertyOpen}><div className="rem-property-inner" inert={!propertyOpen}>
      <div className="hw-rows">
        {sorted.map((l) => {
          const code = l.reminderRule.targetMilestoneCode;
          const info = code ? milestoneInfo?.[code] : undefined;
          const model: ReminderRowModel = {
            id: l.id, variant: "snoozed",
            property: null,
            requirement: fgReminderPresentation(code, { milestoneName: reminderDisplayName(l, milestoneInfo) }).title,
            context: info?.outstanding || null,
            wake: `Wakes ${formatDate(l.snoozedUntil ?? l.nextDueDate)}`,
            exiting: exitingIds.has(l.id),
          };
          const firm = info?.responsible === "solicitor"
            ? (code?.startsWith("PM") ? l.transaction.purchaserSolicitorFirm : l.transaction.vendorSolicitorFirm)
            : null;
          if (firm) model.recipient = { name: firm.name, roleType: "solicitor", href: demo ? null : `/agent/partners/solicitor/${firm.id}` };
          return <div key={l.id} className="rem-row-slot" data-hub-row={l.id}><ReminderRow grouped model={model} actions={<>{onExtend && <SnoozeMenu variant="all" groupSize={1} label="Extend snooze" onConfirm={(choice) => onExtend(l.id, choice)} />}<button type="button" className="hw-quiet" data-t="coral" onClick={() => onWake(l.id)}>Wake now</button></>} /></div>;
        })}
      </div>
      </div></Collapse>
    </article>
  );
}
