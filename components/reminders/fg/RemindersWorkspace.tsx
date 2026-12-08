"use client";

// RemindersWorkspace — the Future Glass redesign of /agent/work-queue, composed on the
// same canonical system as the redesigned Hub (.fg-surface material, .hw-row anatomy via
// ReminderRow, GlassTabs travelling glass, SectionReveal bloom, semantic urgency tokens).
// Rendered ONLY in Future Glass appearance (gated in app/agent/work-queue/page.tsx);
// Current mode keeps AgentRemindersList unchanged.
//
// FIVE PERMANENT operational buckets — Needs your attention · Coming up · On autopilot ·
// Chased · Snoozed — always present (an empty bucket changes a card's STATE, never the
// architecture of the page, so the user builds spatial familiarity). Asymmetric ~60/40:
// the dominant Needs column leads; the four quieter buckets stack in the secondary column
// with content-driven heights. Secondary buckets cap their visible volume with a canonical
// "+N more" so five populated buckets never become one endless scroll.
//
// PRESENTATION ONLY. Same props, same server actions, same classification/grouping/
// autopilot logic as the Current list — only composition, surfaces, hierarchy and motion
// are reconsidered.

import { useState, useTransition, useEffect, useMemo, type ReactNode } from "react";
import { MagnifyingGlass, Warning, Clock, Robot, PaperPlaneTilt, CheckCircle, MoonStars, CaretRight } from "@phosphor-icons/react";
import { GlassTabs, GlassStyles } from "@/app/dev/futureglass/liquid-glass";
import { Client } from "@/app/dev/components/align/surfaces/shared";
import { PositiveEmpty, CompactEmpty, RowSkeleton, ErrorState } from "@/app/dev/components/align/hub/states";
import { SectionReveal } from "@/components/hub/SectionReveal";
import { type SnoozeChoice } from "@/components/reminders/SnoozeMenu";
import { ConfirmMilestoneDateModal, milestoneNeedsDatePrompt } from "@/components/milestones/ConfirmMilestoneDateModal";
import { useAgentToast } from "@/components/agent/AgentToaster";
import { completeTaskAction, snoozeTaskAction, snoozeManyAction, wakeupReminderAction, runReminderEngineAction, advanceChaseTaskAction, advanceManyChaseTasksAction } from "@/app/actions/tasks";
import { refreshNavBadges } from "@/lib/agent/nav-badges-client";
import { classifyReminder } from "@/lib/reminders/classify";
import { pickLiveChase } from "@/lib/reminders/pick-live-chase";
import { toUKDateStr } from "@/lib/utils";
import type { AutopilotStatus } from "@/lib/services/reminder-autopilot";
import type { getAgentReminderLogs } from "@/lib/services/reminders";
import type { EnquiryEscalationReminder } from "@/lib/services/enquiry-escalations";
import { SectionCard, FileGroup, EnquiryCard, SnoozedGroup, type GroupKey } from "./RemindersCards";
import "./reminders-fg.css";

type AgentReminderLog = Awaited<ReturnType<typeof getAgentReminderLogs>>[number];
type MilestoneInfo = Record<string, { outstanding: string; responsible: "client" | "solicitor" | null; name?: string }>;
type AutopilotMap = Map<string, AutopilotStatus>;
type UrgencyGroup = "escalated" | "overdue" | "due_today" | "upcoming";
type BucketKey = GroupKey | "snoozed";
const PATH = "/agent/work-queue";
const SECONDARY_CAP = 4; // property groups shown before "+N more" in a secondary bucket

// ── pure helpers (identical logic to the Current list) ───────────────────────────
function isSunday(d: Date) { return d.getDay() === 0; }
function addBusinessDays(from: Date, days: number): Date {
  const r = new Date(from); let added = 0;
  while (added < days) { r.setDate(r.getDate() + 1); if (!isSunday(r)) added++; }
  return r;
}
function classifyActive(log: AgentReminderLog, now: Date, cutoff: string): UrgencyGroup | null {
  const b = classifyReminder(log, now);
  if (b === "escalated") return "escalated";
  if (b === "overdue") return "overdue";
  if (b === "due_today") return "due_today";
  if (b === "upcoming") return toUKDateStr(log.nextDueDate) <= cutoff ? "upcoming" : null;
  return null;
}
function groupByFile(logs: AgentReminderLog[]) {
  const map = new Map<string, { txId: string; address: string; logs: AgentReminderLog[] }>();
  for (const log of logs) {
    const txId = log.transaction.id;
    if (!map.has(txId)) map.set(txId, { txId, address: log.transaction.propertyAddress, logs: [] });
    map.get(txId)!.logs.push(log);
  }
  return Array.from(map.values());
}
const rankOf: Record<UrgencyGroup, number> = { escalated: 0, overdue: 1, due_today: 2, upcoming: 3 };

type BucketDef = { key: BucketKey; tone: "danger" | "warning" | "neutral" | "muted"; icon: ReactNode; title: string; sub: string; empty: { positive?: boolean; icon: ReactNode; heading: string; text: string } };
const BUCKETS: Record<BucketKey, BucketDef> = {
  overdue: { key: "overdue", tone: "danger", icon: <Warning size={15} weight="fill" />, title: "Needs your attention", sub: "Due today or overdue", empty: { positive: true, icon: <CheckCircle size={22} weight="fill" />, heading: "You're all caught up", text: "Nothing needs your attention right now." } },
  upcoming: { key: "upcoming", tone: "warning", icon: <Clock size={15} />, title: "Coming up", sub: "Approaching their due date", empty: { icon: <Clock size={16} />, heading: "Nothing coming up", text: "Upcoming reminders will appear here." } },
  autopilot: { key: "autopilot", tone: "muted", icon: <Robot size={15} weight="fill" />, title: "On autopilot", sub: "We're chasing these for you", empty: { icon: <Robot size={16} />, heading: "Nothing scheduled", text: "No automated chases are currently scheduled." } },
  chased: { key: "chased", tone: "neutral", icon: <PaperPlaneTilt size={15} />, title: "Chased", sub: "Waiting on a reply", empty: { icon: <PaperPlaneTilt size={16} />, heading: "No chased reminders", text: "Chased reminders will appear here." } },
  snoozed: { key: "snoozed", tone: "neutral", icon: <MoonStars size={15} />, title: "Snoozed", sub: "Deferred for later", empty: { icon: <MoonStars size={16} />, heading: "Nothing snoozed", text: "Reminders you snooze will appear here." } },
};
const SECONDARY: BucketKey[] = ["upcoming", "autopilot", "chased", "snoozed"];

export function RemindersWorkspace({
  logs, milestoneInfo, autopilot, hideChase, currentUserId, enquiryEscalations = [], demo = false, previewOverlay = null,
}: {
  logs: AgentReminderLog[];
  photoByTx?: Map<string, string | null>;
  milestoneInfo?: MilestoneInfo;
  autopilot?: AutopilotMap;
  hideChase?: boolean;
  currentUserId?: string | null;
  enquiryEscalations?: EnquiryEscalationReminder[];
  /** dev specimen only — skips the mount freshness backstop (a server action). */
  demo?: boolean;
  /** dev specimen only — forces a loading or error presentation across the buckets. */
  previewOverlay?: "loading" | "error" | null;
}) {
  const [, startTransition] = useTransition();
  const [loading, setLoading] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [side, setSide] = useState<"all" | "seller" | "buyer">("all");
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({ overdue: false, upcoming: false, autopilot: false, chased: true, snoozed: true });
  const [expanded, setExpanded] = useState<Set<string>>(new Set());
  const [hiddenIds, setHiddenIds] = useState<Set<string>>(new Set());
  const [exitingIds, setExitingIds] = useState<Set<string>>(new Set());
  const [datePrompt, setDatePrompt] = useState<{ taskId: string; code: string | null } | null>(null);
  const [doneQueue, setDoneQueue] = useState<{ taskId: string; code: string | null }[]>([]);
  const { toast } = useAgentToast();

  const taskToLog = useMemo(() => {
    const m = new Map<string, string>();
    for (const l of logs) { const t = pickLiveChase(l.chaseTasks); if (t) m.set(t.id, l.id); }
    return m;
  }, [logs]);

  useEffect(() => { if (demo) return; startTransition(() => { runReminderEngineAction(PATH).catch(() => {}); }); }, [demo]);
  useEffect(() => { setHiddenIds(new Set()); setExitingIds(new Set()); }, [logs]);

  const now = useMemo(() => new Date(), [logs]);
  const cutoff = useMemo(() => toUKDateStr(addBusinessDays(now, 3)), [now]);

  const visibleLogs = logs.filter((l) => !hiddenIds.has(l.id));
  const snoozedLogs = visibleLogs.filter((l) => l.snoozedUntil && new Date(l.snoozedUntil) > now);
  const nonSnoozed = visibleLogs.filter((l) => !(l.snoozedUntil && new Date(l.snoozedUntil) > now));

  const q = search.trim().toLowerCase();
  const filtered = !!q || side !== "all";
  const matches = (l: AgentReminderLog) => {
    if (q && !(l.transaction.propertyAddress.toLowerCase().includes(q) || l.reminderRule.name.toLowerCase().includes(q))) return false;
    const code = l.reminderRule.targetMilestoneCode;
    if (side === "seller" && !code?.startsWith("VM")) return false;
    if (side === "buyer" && !code?.startsWith("PM")) return false;
    return true;
  };
  const activeFiltered = nonSnoozed.filter(matches);
  const snoozedFiltered = snoozedLogs.filter(matches);

  // ── action handlers (same server actions + optimistic pattern as Current) ──────
  const act = (id: string, fn: () => Promise<unknown>) => {
    setLoading(id);
    startTransition(async () => { try { await fn(); await refreshNavBadges(); } finally { setLoading(null); } });
  };
  const easeOut = (ids: string[], after: () => void) => {
    setExitingIds((s) => { const n = new Set(s); ids.forEach((i) => n.add(i)); return n; });
    setTimeout(after, 150);
  };
  const runComplete = (taskId: string, eventDate?: string) => {
    const lid = taskToLog.get(taskId);
    easeOut(lid ? [lid] : [], () => {
      if (lid) setHiddenIds((s) => new Set(s).add(lid));
      act(taskId, async () => {
        const r = await completeTaskAction(taskId, PATH, eventDate);
        if (r && "blocked" in r && r.blocked) {
          if (lid) setHiddenIds((s) => { const n = new Set(s); n.delete(lid); return n; });
          toast.error("Can't mark done yet", { description: `Finish ${r.missing.map((m) => m.name).join(", ")} first.` });
        }
      });
    });
  };
  const handleComplete = (taskId: string, code: string | null) => { if (code && milestoneNeedsDatePrompt(code)) setDatePrompt({ taskId, code }); else runComplete(taskId); };
  const handleChased = (taskId: string) => { const lid = taskToLog.get(taskId); easeOut(lid ? [lid] : [], () => { if (lid) setHiddenIds((s) => new Set(s).add(lid)); act(taskId, () => advanceChaseTaskAction(taskId, PATH)); }); };
  const handleChasedAll = (taskIds: string[], logIds: string[]) => { easeOut(logIds, () => { setHiddenIds((s) => { const n = new Set(s); logIds.forEach((i) => n.add(i)); return n; }); act(taskIds[0] ?? "all", () => advanceManyChaseTasksAction(taskIds, PATH)); }); };
  const handleSnooze = (taskId: string, choice: SnoozeChoice) => { const lid = taskToLog.get(taskId); easeOut(lid ? [lid] : [], () => { if (lid) setHiddenIds((s) => new Set(s).add(lid)); act(taskId, () => snoozeTaskAction(taskId, choice, PATH)); }); };
  const handleSnoozeAll = (logIds: string[], taskIds: string[], choice: SnoozeChoice) => { easeOut(logIds, () => { setHiddenIds((s) => { const n = new Set(s); logIds.forEach((i) => n.add(i)); return n; }); act(taskIds[0] ?? "all", () => snoozeManyAction(taskIds, choice, PATH)); }); };
  const handleCompleteAll = (tasks: { taskId: string; code: string | null }[]) => {
    const needDate = tasks.filter((t) => t.code && milestoneNeedsDatePrompt(t.code));
    tasks.filter((t) => !(t.code && milestoneNeedsDatePrompt(t.code))).forEach((t) => runComplete(t.taskId));
    if (needDate.length) { setDatePrompt(needDate[0]); setDoneQueue(needDate.slice(1)); }
  };
  const handleWakeup = (logId: string) => { easeOut([logId], () => { setHiddenIds((s) => new Set(s).add(logId)); act(logId, () => wakeupReminderAction(logId, PATH)); }); };

  // ── grouping (same logic as Current) ───────────────────────────────────────────
  const manual = activeFiltered.filter((l) => autopilot?.get(l.id)?.kind !== "auto");
  const auto = activeFiltered.filter((l) => autopilot?.get(l.id)?.kind === "auto");
  const isDueNow = (l: AgentReminderLog) => { const c = classifyActive(l, now, cutoff); return c === "escalated" || c === "overdue" || c === "due_today"; };
  const humanChased = (l: AgentReminderLog) => (pickLiveChase(l.chaseTasks)?.manualChaseCount ?? 0) > 0;
  const worstFirst = (arr: AgentReminderLog[]) => [...arr].sort((a, b) => {
    const ra = rankOf[classifyActive(a, now, cutoff) ?? "upcoming"]; const rb = rankOf[classifyActive(b, now, cutoff) ?? "upcoming"];
    return ra !== rb ? ra - rb : +new Date(a.nextDueDate) - +new Date(b.nextDueDate);
  });
  const groups: Record<GroupKey, AgentReminderLog[]> = {
    overdue: worstFirst(manual.filter(isDueNow)),
    upcoming: manual.filter((l) => classifyActive(l, now, cutoff) === "upcoming"),
    chased: manual.filter((l) => humanChased(l) && classifyActive(l, now, cutoff) === null).sort((a, b) => +new Date(a.nextDueDate) - +new Date(b.nextDueDate)),
    autopilot: worstFirst(auto),
  };
  const toggle = (k: BucketKey) => setCollapsed((c) => ({ ...c, [k]: !c[k] }));
  const expand = (k: BucketKey) => setExpanded((s) => new Set(s).add(k));

  const needsSub = useMemo(() => {
    let esc = 0, ovd = 0, due = 0;
    for (const l of groups.overdue) { const c = classifyActive(l, now, cutoff); if (c === "escalated") esc++; else if (c === "overdue") ovd++; else if (c === "due_today") due++; }
    const parts: string[] = [];
    if (esc) parts.push(`${esc} escalated`);
    if (ovd) parts.push(`${ovd} overdue`);
    if (due) parts.push(`${due} due today`);
    if (enquiryEscalations.length) parts.push(`${enquiryEscalations.length} enquiry ${enquiryEscalations.length === 1 ? "chase" : "chases"}`);
    return parts.slice(0, 3).join(", ") || BUCKETS.overdue.sub;
  }, [groups.overdue, enquiryEscalations.length, now, cutoff]);

  const fileProps = (gk: GroupKey) => ({
    groupKey: gk, milestoneInfo, autopilot, hideChase, currentUserId, loading, exitingIds, now, cutoff,
    onComplete: handleComplete, onChased: handleChased, onSnooze: handleSnooze,
    onChasedAll: handleChasedAll, onSnoozeAll: handleSnoozeAll, onCompleteAll: handleCompleteAll,
  });

  const sideOpts = [{ value: "all" as const, label: "All" }, { value: "seller" as const, label: "Seller" }, { value: "buyer" as const, label: "Buyer" }];

  // one bucket (permanent — empty state is a card STATE, not a removal)
  const renderBucket = (key: BucketKey, order: number) => {
    const def = BUCKETS[key];
    const primary = key === "overdue";
    const isSnoozed = key === "snoozed";
    const fileGroups = groupByFile(isSnoozed ? snoozedFiltered : groups[key as GroupKey]);
    const enq = primary ? enquiryEscalations : [];
    const count = fileGroups.reduce((n, g) => n + g.logs.length, 0) + enq.length;
    const sub = primary ? needsSub : def.sub;

    let body: ReactNode;
    if (previewOverlay === "error") {
      body = <ErrorState />;
    } else if (previewOverlay === "loading") {
      body = <RowSkeleton rows={primary ? 4 : 2} />;
    } else if (count === 0) {
      body = filtered
        ? <CompactEmpty icon={def.empty.icon} heading="No matches" text={`No ${def.title.toLowerCase()} match this view.`} />
        : primary
          ? <PositiveEmpty heading={def.empty.heading} text={def.empty.text} />
          : <CompactEmpty icon={def.empty.icon} heading={def.empty.heading} text={def.empty.text} tone={def.empty.positive ? "positive" : "neutral"} />;
    } else {
      const open = expanded.has(key);
      const shown = primary ? fileGroups : open ? fileGroups : fileGroups.slice(0, SECONDARY_CAP);
      const hiddenReminders = fileGroups.slice(shown.length).reduce((n, g) => n + g.logs.length, 0);
      body = (<>
        {isSnoozed
          ? shown.map((g) => <SnoozedGroup key={g.txId} group={g} milestoneInfo={milestoneInfo} exitingIds={exitingIds} onWake={handleWakeup} />)
          : shown.map((g) => <FileGroup key={`${key}-${g.txId}`} group={g} {...fileProps(key as GroupKey)} />)}
        {enq.map((e) => <EnquiryCard key={e.transactionId} reminder={e} />)}
        {hiddenReminders > 0 && <button type="button" className="hw-more" onClick={() => expand(key)}>{hiddenReminders} more <CaretRight size={12} /></button>}
      </>);
    }

    const collapsible = count > 0 && previewOverlay === null;
    return (
      <SectionReveal key={key} order={order}>
        <SectionCard tone={def.tone} icon={def.icon} title={def.title} sub={sub} count={previewOverlay ? 0 : count} open={collapsible ? !collapsed[key] : true} onToggle={() => toggle(key)} collapsible={collapsible}>
          {body}
        </SectionCard>
      </SectionReveal>
    );
  };

  return (
    <div className="rem">
      <h1 className="rem-sr-only">Reminders</h1>

      {/* Command bar — bounded search + travelling-glass side filter. The top nav owns the
          page title; no duplicate heading here. */}
      <div className="rem-toolbar">
        <label className="rem-search">
          <MagnifyingGlass size={15} weight="bold" />
          <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search address or reminder" aria-label="Search reminders" />
        </label>
        <div className="hw-tabs-wrap rem-tabs">
          <Client fallback={<div className="hw-tabs-fallback">{sideOpts.map((o) => <button key={o.value} type="button" className="hw-tab-fb" data-on={o.value === side || undefined} onClick={() => setSide(o.value)}>{o.label}</button>)}</div>}>
            <GlassStyles />
            <GlassTabs<typeof side> aria-label="Filter by side" value={side} onValueChange={setSide} options={sideOpts} size="md" highlightClassName="bg-white dark:bg-neutral-700" />
          </Client>
        </div>
      </div>

      <div className="rem-canvas">
        <div className="rem-col rem-col-primary">{renderBucket("overdue", 0)}</div>
        <div className="rem-col rem-col-secondary">{SECONDARY.map((k, i) => renderBucket(k, i + 1))}</div>
      </div>

      {datePrompt && (
        <ConfirmMilestoneDateModal open milestoneCode={datePrompt.code} onClose={() => { setDatePrompt(null); setDoneQueue([]); }}
          onConfirm={(eventDate) => { const t = datePrompt; setDatePrompt(null); runComplete(t.taskId, eventDate); if (doneQueue.length) { setDatePrompt(doneQueue[0]); setDoneQueue((qq) => qq.slice(1)); } }} />
      )}
    </div>
  );
}

export default RemindersWorkspace;
