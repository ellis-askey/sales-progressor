"use client";

// Property + reminder cards for the Future Glass Reminders workspace. Presentation
// only — every action is the real handler passed down from RemindersWorkspace
// (which calls the real server actions), and every control is a canonical
// sub-component (ChaseSplitButton, SnoozeMenu, AutoChaseCountdown, the modals). The
// recipient / milestone / copy construction mirrors the Current list exactly so the
// chase drawer, affordances and modals behave identically.

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CaretRight, CheckCircle, CalendarBlank, ArrowClockwise, Warning } from "@phosphor-icons/react";
import { PropertyThumb } from "@/components/ui/PropertyThumb";
import { ChaseSplitButton } from "@/components/reminders/ChaseSplitButton";
import { SnoozeMenu, type SnoozeChoice } from "@/components/reminders/SnoozeMenu";
import { AutoChaseCountdown } from "@/components/reminders/AutoChaseCountdown";
import { AutoChasePreviewModal } from "@/components/reminders/AutoChasePreviewModal";
import { AddClientEmailModal } from "@/components/reminders/AddClientEmailModal";
import { AddFirmModal } from "@/components/solicitors/AddFirmModal";
import { ChaseDrawer } from "@/components/chase/ChaseDrawer";
import { FallbackPill } from "@/components/reminders/status-pills";
import { EmptyState } from "@/components/arc/empty-state/empty-state";
import { pickLiveChase } from "@/lib/reminders/pick-live-chase";
import { formatDate } from "@/lib/utils";
import { isActiveRoundContact } from "@/lib/contacts/round-scope";
import { withSolicitorRecipients, whoToChase, joinNames, type SolicitorRef, type ChaseContact } from "@/lib/services/chase-recipients";
import { renderChaseCardCopy } from "@/lib/chase/chase-card-copy";
import { saveSolicitorsAction } from "@/app/actions/transactions";
import { markEnquiriesRaisedAction, markRaiseChasedAction, snoozeEnquiryRaiseAction } from "@/app/actions/enquiries";
import type { AutopilotStatus } from "@/lib/services/reminder-autopilot";
import type { getAgentReminderLogs } from "@/lib/services/reminders";
import type { EnquiryEscalationReminder } from "@/lib/services/enquiry-escalations";

type AgentReminderLog = Awaited<ReturnType<typeof getAgentReminderLogs>>[number];
type MilestoneInfo = Record<string, { outstanding: string; responsible: "client" | "solicitor" | null; name?: string }>;
type AutopilotMap = Map<string, AutopilotStatus>;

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
function nextChaseLabel(due: Date): string {
  const days = Math.ceil((+new Date(due) - Date.now()) / 86400000);
  if (days < 0) return "Was due";
  if (days === 0) return "Chase today";
  if (days === 1) return "Chase tomorrow";
  return `Chase in ${days} days`;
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

// ── Property card: header (thumb + address + bulk actions) + reminder rows ────────
export function FileCard({
  group, photoUrl, milestoneInfo, autopilot, hideChase, currentUserId, loading, exitingIds,
  onComplete, onChased, onSnooze, onChasedAll, onSnoozeAll, onCompleteAll,
}: {
  group: { txId: string; address: string; logs: AgentReminderLog[] };
  groupKey?: string; photoUrl?: string | null; milestoneInfo?: MilestoneInfo; autopilot?: AutopilotMap;
  hideChase?: boolean; currentUserId?: string | null; loading: string | null; exitingIds: Set<string>;
} & FileCardHandlers) {
  const { txId, address, logs } = group;
  const [open, setOpen] = useState(true);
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
  const multi = openTasks.length >= 2;
  const { line, location } = splitAddress(address);

  return (
    <article className="rfg-card" data-open={open}>
      <header className="rfg-card-hdr">
        <Link href={`/agent/transactions/${txId}`} className="rfg-card-id" onClick={(e) => e.stopPropagation()}>
          <PropertyThumb photoUrl={photoUrl} size={40} />
          <span className="rfg-card-idtext">
            <span className="rfg-card-addr">{line}</span>
            {location && <span className="rfg-card-loc">{location}</span>}
          </span>
        </Link>
        <div className="rfg-card-hdr-r">
          {multi && !hideChase && (
            <>
              <SnoozeMenu variant="all" count={openTasks.length} onConfirm={(c) => onSnoozeAll(allLogIds, allTaskIds, c)} />
              <ChaseSplitButton label={`Chase all (${openTasks.length})`} markChasedLabel="Mark all chased" markDoneLabel="Mark all done"
                onChase={() => setDrawerAll(true)}
                onMarkChased={() => onChasedAll(allTaskIds, allLogIds)}
                onMarkDone={() => onCompleteAll(openTasks.map((x) => ({ taskId: x.task.id, code: x.log.reminderRule.targetMilestoneCode })))} />
            </>
          )}
          <button type="button" className={`rfg-card-collapse${open ? " is-open" : ""}`} aria-label={open ? "Collapse" : "Expand"} aria-expanded={open} onClick={() => setOpen((o) => !o)}><CaretRight size={14} weight="bold" /></button>
        </div>
      </header>

      {open && (
        <div className="rfg-card-rows">
          {openTasks.map(({ log, task }) => {
            const name = reminderDisplayName(log, milestoneInfo);
            const code = log.reminderRule.targetMilestoneCode;
            const info = code ? milestoneInfo?.[code] : undefined;
            const isBuyer = !!code?.startsWith("PM");
            const side = isBuyer ? "purchaser" : "vendor";
            const auto = autopilot?.get(log.id);
            const isAuto = auto?.kind === "auto";
            const who = whoToChase({ side, responsible: info?.responsible ?? null, contacts, vendorSolicitor, purchaserSolicitor });
            const sol = isBuyer ? purchaserSolicitor : vendorSolicitor;
            const clientNames = joinNames(contacts.filter((c) => c.roleType === side).map((c) => c.name));
            const singleClient = contacts.filter((c) => c.roleType === side).length <= 1;
            const copy = renderChaseCardCopy(code, clientNames, sol?.firm?.name ?? sol?.name ?? "", singleClient);
            const lastComm = task.communications?.[0];
            const chases = task.manualChaseCount ?? 0;
            const statusLine = chases === 0 ? "Not chased yet" : `Chased ${chases}×, no reply yet`;
            const actor = lastComm ? (lastComm.isAutomated ? "Autopilot" : lastComm.createdById && currentUserId && lastComm.createdById === currentUserId ? "you" : lastComm.createdBy?.name ?? null) : null;
            const escalated = task.priority === "escalated";
            const fallback = task.fallbackKind;
            const isExiting = exitingIds.has(log.id);
            const flashing = loading === task.id;

            return (
              <div key={log.id} className={`rfg-row${isAuto ? " is-auto" : ""}${isExiting ? " is-exit" : ""}${flashing ? " is-flash" : ""}`} data-escalated={escalated || undefined}>
                <div className="rfg-row-main">
                  <div className="rfg-row-title">{copy?.step ?? name}</div>
                  {who && <div className="rfg-row-who">Chasing {who.name}{who.role ? ` (${who.role})` : ""}</div>}
                  {(copy?.line || info?.outstanding) && <div className="rfg-row-expl">{copy?.line ?? info?.outstanding}</div>}
                  {!isAuto && (
                    <div className="rfg-row-status">
                      <ArrowClockwise size={12} /> {statusLine}
                      {actor && lastComm && <span className="rfg-row-actor"> · last by {actor} {relativeDays(lastComm.createdAt)}</span>}
                    </div>
                  )}
                  {escalated && <div className="rfg-row-esc"><Warning size={12} weight="fill" /> Escalated{task.escalatedBy?.name ? ` by ${task.escalatedBy.name}` : ""}{task.escalationReason ? ` · ${task.escalationReason}` : ""}</div>}
                  {fallback === "blocker_solicitor" && <button type="button" className="rfg-row-fix" onClick={() => setAddSolFor(side)}>No solicitor on file yet — add one to chase</button>}
                  {fallback === "blocker_client_email" && <button type="button" className="rfg-row-fix" onClick={() => setAddEmailFor({ isBuyer, contacts: contacts.filter((c) => c.roleType === side).map((c) => ({ id: c.id, name: c.name, roleType: c.roleType, email: c.email ?? null })) })}>Add their email to chase them</button>}
                  {fallback === "no_contact_on_side" && <div className="rfg-row-fallback"><FallbackPill kind="no_contact_on_side" /></div>}
                </div>
                <div className="rfg-row-side">
                  <div className="rfg-row-actions">
                    {hideChase ? (
                      <>
                        <button type="button" className="rfg-chip" onClick={() => onChased(task.id)}><ArrowClockwise size={13} /> Chased</button>
                        <button type="button" className="rfg-chip" onClick={() => onComplete(task.id, code)}><CheckCircle size={13} /> Done</button>
                      </>
                    ) : (
                      <>
                        <SnoozeMenu variant="row" onConfirm={(c) => onSnooze(task.id, c)} disabled={isExiting} />
                        <ChaseSplitButton disabled={isExiting}
                          onChase={() => setRowChase({ taskId: task.id, name, chaseCount: task.chaseCount, isBuyer, contacts: contactsForSide(isBuyer), responsible: info?.responsible ?? undefined })}
                          onMarkChased={() => onChased(task.id)}
                          onMarkDone={() => onComplete(task.id, code)} />
                      </>
                    )}
                  </div>
                  {isAuto && auto ? (
                    <AutoChaseCountdown iso={auto.nextSend} pausedUntil={auto.pausedUntil} onView={() => setPreview({ logId: log.id, pipeline: auto.pipeline, sendLabel: name })} />
                  ) : (
                    <div className="rfg-row-due"><span className="rfg-row-duelabel">{nextChaseLabel(log.nextDueDate)}</span><span className="rfg-row-date"><CalendarBlank size={12} /> {formatDate(log.nextDueDate)}</span></div>
                  )}
                </div>
              </div>
            );
          })}

          {scheduled.map((l) => {
            const auto = autopilot?.get(l.id);
            return (
              <div key={l.id} className="rfg-row rfg-row-sched">
                <div className="rfg-row-main"><div className="rfg-row-title">{reminderDisplayName(l, milestoneInfo)}</div></div>
                <div className="rfg-row-side">
                  {auto?.kind === "auto" ? <AutoChaseCountdown iso={auto.nextSend} pausedUntil={auto.pausedUntil} />
                    : <div className="rfg-row-due"><span className="rfg-row-date"><CalendarBlank size={12} /> Due {formatDate(l.nextDueDate)}</span></div>}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Modals — same components + handlers as Current */}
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
        <ChaseDrawer chaseTaskId={milestones[0]?.chaseTaskId ?? ""} transactionId={txId} propertyAddress={address} propertyPhotoUrl={photoUrl}
          milestoneName={milestones[0]?.name ?? ""} chaseCount={maxChaseCount}
          contacts={soleOpen ? contactsForSide(soleIsBuyer) : allRecipients}
          defaultAddRole={soleOpen ? (soleIsBuyer ? "purchaser" : "vendor") : undefined}
          milestones={milestones.length > 1 ? milestones : undefined}
          onClose={() => setDrawerAll(false)} onChaseSent={() => onChasedAll(allTaskIds, allLogIds)} onSent={() => setDrawerAll(false)} />
      )}
      {rowChase && (
        <ChaseDrawer chaseTaskId={rowChase.taskId} transactionId={txId} propertyAddress={address} propertyPhotoUrl={photoUrl}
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

// ── Enquiry escalation card (Needs-you only) ─────────────────────────────────────
export function EnquiryCard({ reminder, photoUrl }: { reminder: EnquiryEscalationReminder; photoUrl?: string | null }) {
  const [pending, start] = useTransition();
  const [chaseOpen, setChaseOpen] = useState(false);
  const router = useRouter();
  const { line, location } = splitAddress(reminder.propertyAddress);
  const markRaised = () => start(async () => { await markEnquiriesRaisedAction({ transactionId: reminder.transactionId }); router.refresh(); });
  const markChased = () => start(async () => { await markRaiseChasedAction({ transactionId: reminder.transactionId }); router.refresh(); });
  const snooze = (c: SnoozeChoice) => start(async () => { await snoozeEnquiryRaiseAction({ transactionId: reminder.transactionId, hours: c.hours, untilISO: c.untilISO, reason: c.reason ?? undefined }); router.refresh(); });
  return (
    <article className="rfg-card" data-open>
      <header className="rfg-card-hdr">
        <Link href={`/agent/transactions/${reminder.transactionId}`} className="rfg-card-id" onClick={(e) => e.stopPropagation()}>
          <PropertyThumb photoUrl={photoUrl} size={40} />
          <span className="rfg-card-idtext"><span className="rfg-card-addr">{line}</span>{location && <span className="rfg-card-loc">{location}</span>}</span>
        </Link>
      </header>
      <div className="rfg-card-rows">
        <div className="rfg-row" data-escalated>
          <div className="rfg-row-main">
            <div className="rfg-row-title">Initial enquiries</div>
            <div className="rfg-row-expl">Waiting for the buyer&rsquo;s solicitor to raise enquiries.</div>
            <div className="rfg-row-status"><ArrowClockwise size={12} /> {reminder.nudgeCount} {reminder.nudgeCount === 1 ? "nudge" : "nudges"} sent, no reply yet</div>
          </div>
          <div className="rfg-row-side">
            <div className="rfg-row-actions">
              <SnoozeMenu variant="row" disabled={pending} onConfirm={snooze} />
              <ChaseSplitButton disabled={pending} markDoneLabel="Mark raised" onChase={() => setChaseOpen(true)} onMarkChased={markChased} onMarkDone={markRaised} />
            </div>
            <div className="rfg-row-due"><span className="rfg-row-duelabel"><Warning size={12} weight="fill" /> Escalated</span><span className="rfg-row-date">{formatDate(reminder.escalatedAt)}</span></div>
          </div>
        </div>
      </div>
      {chaseOpen && (
        <ChaseDrawer chaseTaskId={reminder.chaseTaskId ?? ""} transactionId={reminder.transactionId} propertyAddress={reminder.propertyAddress} propertyPhotoUrl={photoUrl}
          milestoneName={reminder.milestoneName} chaseCount={reminder.nudgeCount} contacts={reminder.contacts} preferRole="solicitor" defaultAddRole="purchaser" enquiry
          onClose={() => setChaseOpen(false)} onChaseSent={markChased} onSent={() => setChaseOpen(false)} />
      )}
    </article>
  );
}

// ── Snoozed view ─────────────────────────────────────────────────────────────────
export function SnoozedView({
  groups, photoByTx, milestoneInfo, exitingIds, onWake, filtered,
}: {
  groups: { txId: string; address: string; logs: AgentReminderLog[] }[];
  photoByTx?: Map<string, string | null>; milestoneInfo?: MilestoneInfo; loading?: string | null; exitingIds: Set<string>;
  onWake: (logId: string) => void; onSnooze?: (taskId: string, c: SnoozeChoice) => void; onBack?: () => void; filtered: boolean;
}) {
  if (groups.length === 0) {
    return <div className="rfg-empty"><EmptyState icon={<CheckCircle size={22} weight="fill" />} title={filtered ? "No matching snoozed reminders" : "Nothing snoozed"} description="When you park a reminder for later it waits here until its wake date." /></div>;
  }
  return (
    <div className="rfg-snoozed">
      {groups.map((g) => {
        const sorted = [...g.logs].sort((a, b) => +new Date(a.snoozedUntil ?? a.nextDueDate) - +new Date(b.snoozedUntil ?? b.nextDueDate));
        const { line, location } = splitAddress(g.address);
        return (
          <article className="rfg-card" data-open key={g.txId}>
            <header className="rfg-card-hdr">
              <Link href={`/agent/transactions/${g.txId}`} className="rfg-card-id" onClick={(e) => e.stopPropagation()}>
                <PropertyThumb photoUrl={photoByTx?.get(g.txId) ?? null} size={40} />
                <span className="rfg-card-idtext"><span className="rfg-card-addr">{line}</span>{location && <span className="rfg-card-loc">{location}</span>}</span>
              </Link>
              {sorted.length >= 2 && <button type="button" className="rfg-chip" onClick={() => sorted.forEach((l) => onWake(l.id))}>Wake all ({sorted.length})</button>}
            </header>
            <div className="rfg-card-rows">
              {sorted.map((l) => (
                <div key={l.id} className={`rfg-row${exitingIds.has(l.id) ? " is-exit" : ""}`}>
                  <div className="rfg-row-main"><div className="rfg-row-title">{reminderDisplayName(l, milestoneInfo)}</div></div>
                  <div className="rfg-row-side">
                    <div className="rfg-row-actions"><button type="button" className="rfg-chip rfg-chip-coral" onClick={() => onWake(l.id)}>Wake now</button></div>
                    <div className="rfg-row-due"><span className="rfg-row-date"><CalendarBlank size={12} /> Wakes {formatDate(l.snoozedUntil ?? l.nextDueDate)}</span></div>
                  </div>
                </div>
              ))}
            </div>
          </article>
        );
      })}
    </div>
  );
}
