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

import { addWorkingDays } from "@/lib/emails/working-hours";
import { useLayoutEffect, useRef, useState, useTransition, useEffect, useMemo, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { SearchField } from "@/components/ui/SearchField";
import { Warning, Clock, Robot, PaperPlaneTilt, CheckCircle, MoonStars, CaretRight, MagnifyingGlass } from "@phosphor-icons/react";
import { GlassTabs, GlassStyles } from "@/app/dev/futureglass/liquid-glass";
import { Client } from "@/app/dev/components/align/surfaces/shared";
import { PositiveEmpty, CompactEmpty, RowSkeleton, ErrorState } from "@/app/dev/components/align/hub/states";
import { useHubRowFocus } from "@/app/dev/components/align/hub/useHubRowFocus";
import { SectionReveal } from "@/components/hub/SectionReveal";
import { type SnoozeChoice } from "@/components/reminders/SnoozeMenu";
import type { StepConfirmationResult } from "@/components/milestones/InlineStepConfirmation";
import { ConfirmMilestoneDateModal, milestoneNeedsDatePrompt } from "@/components/milestones/ConfirmMilestoneDateModal";
import { isActiveRoundContact } from "@/lib/contacts/round-scope";
import { fgReminderPresentation } from "@/lib/reminders/fg-presentation";
import { useShellFeedback } from "@/components/layout/futureglass/shell-feedback";
import { completeTaskAction, snoozeTaskAction, snoozeManyAction, extendReminderSnoozeAction, wakeupReminderAction, runReminderEngineAction, advanceChaseTaskAction, advanceManyChaseTasksAction } from "@/app/actions/tasks";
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
type MilestoneInfo = Record<string, { outstanding: string; responsible: "client" | "solicitor" | null; name?: string; eventDateRequired?: boolean }>;
type AutopilotMap = Map<string, AutopilotStatus>;
type UrgencyGroup = "escalated" | "overdue" | "due_today" | "upcoming";
export type BucketKey = GroupKey | "snoozed";
const PATH = "/agent/work-queue";
const SECONDARY_CAP = 4; // property groups shown before "+N more" in a secondary bucket
// #8: property groups shown in "Needs your attention" before "+N more". worst-first
// ordering means the most urgent files are always inside the cap; an active search or
// side filter bypasses it so every match stays reachable.
const PRIMARY_CAP = 8;

// ── pure helpers (identical logic to the Current list) ───────────────────────────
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
  autopilot: { key: "autopilot", tone: "muted", icon: <Robot size={15} weight="fill" />, title: "On autopilot", sub: "We're chasing these for you", empty: { icon: <Robot size={16} />, heading: "No reminders on autopilot", text: "" } },
  chased: { key: "chased", tone: "neutral", icon: <PaperPlaneTilt size={15} />, title: "Chased", sub: "Waiting on a reply", empty: { icon: <PaperPlaneTilt size={16} />, heading: "No chased reminders", text: "Chased reminders will appear here." } },
  snoozed: { key: "snoozed", tone: "neutral", icon: <MoonStars size={15} />, title: "Snoozed", sub: "Deferred for later", empty: { icon: <MoonStars size={16} />, heading: "No snoozed reminders", text: "" } },
};
const SECONDARY: BucketKey[] = ["upcoming", "autopilot", "chased", "snoozed"];

type ReminderSide = "all" | "seller" | "buyer";

export function ReminderSideFilter({ side, setSide }: { side: ReminderSide; setSide: (value: ReminderSide) => void }) {
  const sideOpts = [{ value: "all" as const, label: "All" }, { value: "seller" as const, label: "Seller" }, { value: "buyer" as const, label: "Buyer" }];
  return (
    <div className="hw-tabs-wrap rem-tabs">
      <Client fallback={<div className="hw-tabs-fallback">{sideOpts.map((o) => <button key={o.value} type="button" className="hw-tab-fb" data-on={o.value === side || undefined} onClick={() => setSide(o.value)}>{o.label}</button>)}</div>}>
        <GlassStyles />
        <GlassTabs<ReminderSide> aria-label="Filter by side" value={side} onValueChange={setSide} options={sideOpts} size="md" highlightClassName="rem-selection" />
      </Client>
    </div>
  );
}

export function RemindersWorkspace({
  logs, photoByTx, milestoneInfo, autopilot, hideChase, currentUserId, enquiryEscalations = [], demo = false, previewOverlay = null, previewCard,
  remindersUnavailable = false, enquiriesUnavailable = false, autopilotUnavailable = false,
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
  remindersUnavailable?: boolean;
  enquiriesUnavailable?: boolean;
  autopilotUnavailable?: boolean;
  /** Demo-only adapter for independently reviewing one actual bucket. */
  previewCard?: { bucket: BucketKey; collapsed?: boolean; noMatches?: boolean; showToolbar?: boolean };
}) {
  const [, startTransition] = useTransition();
  const [loading, setLoading] = useState<Set<string>>(new Set());
  const bulkInFlight = useRef(new Set<string>());
  const markBusy = (id: string, busy: boolean) => setLoading(previous => {
    const next = new Set(previous);
    if (busy) next.add(id);
    else next.delete(id);
    return next;
  });
  const searchBox = useRef<HTMLDivElement>(null);
  const [wideSearch, setWideSearch] = useState(false);
  useEffect(() => {
    const box = searchBox.current;
    if (!box) return;
    const observer = new ResizeObserver(([entry]) => setWideSearch(entry.contentRect.width >= 290));
    observer.observe(box);
    return () => observer.disconnect();
  }, []);
  const standalone = demo ? previewCard : undefined;
  const [search, setSearch] = useState(standalone?.noMatches ? "No property matches this preview" : "");
  const [side, setSide] = useState<ReminderSide>("all");
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({ overdue: false, upcoming: false, autopilot: false, chased: true, snoozed: true });
  // #3: property groups expand INDEPENDENTLY (multi-open) — opening one never collapses
  // another. Primary ("Needs your attention") files default open so the busiest column
  // shows its reminders without a click (Current parity, bounded by PRIMARY_CAP); the
  // quieter secondary buckets default closed. propToggles holds explicit per-file overrides.
  const [propToggles, setPropToggles] = useState<Map<string, boolean>>(new Map());
  const propertyOpen = (bucket: BucketKey, txId: string) => {
    const k = `${bucket}:${txId}`;
    return propToggles.has(k) ? propToggles.get(k)! : bucket === "overdue";
  };
  const togglePropertyOpen = (bucket: BucketKey, txId: string) => setPropToggles((previous) => {
    const k = `${bucket}:${txId}`;
    const next = new Map(previous);
    next.set(k, !(previous.has(k) ? previous.get(k)! : bucket === "overdue"));
    return next;
  });
  const [expanded, setExpanded] = useState<Set<string>>(new Set());
  const [hiddenIds, setHiddenIds] = useState<Set<string>>(new Set());
  const [exitingIds, setExitingIds] = useState<Set<string>>(new Set());
  const [datePrompt, setDatePrompt] = useState<{ taskId: string; code: string | null } | null>(null);
  const completing = useRef(new Set<string>());
  const [doneQueue, setDoneQueue] = useState<{ taskId: string; code: string | null }[]>([]);
  // Future Glass routes action confirmation to the integrated top-nav feedback pill
  // (not a toast — see the feedback hierarchy). The context no-ops outside the shell.
  const feedback = useShellFeedback();

  const taskToLog = useMemo(() => {
    const m = new Map<string, string>();
    for (const l of logs) { const t = pickLiveChase(l.chaseTasks); if (t) m.set(t.id, l.id); }
    return m;
  }, [logs]);
  const shortAddr = (a?: string) => (a ? a.split(",")[0].trim() : undefined);
  const addrOfLog = (logId?: string | null) => shortAddr(logId ? logs.find((l) => l.id === logId)?.transaction.propertyAddress : undefined);
  const addrOfTask = (taskId: string) => addrOfLog(taskToLog.get(taskId));

  useEffect(() => { if (demo) return; startTransition(() => { runReminderEngineAction(PATH).catch(() => {}); }); }, [demo]);
  useEffect(() => { setHiddenIds(new Set()); setExitingIds(new Set()); }, [logs]);

  const router = useRouter();
  const [clock, setClock] = useState(() => new Date());
  const now = clock;
  useEffect(() => {
    if (demo) return;
    const scheduleFrom = Date.now();
    const day = toUKDateStr(new Date(scheduleFrom));
    const utcTomorrow = +new Date(day + "T00:00:00Z") + 86_400_000;
    const midnight = toUKDateStr(new Date(utcTomorrow - 3_600_000)) === day ? utcTomorrow : utcTomorrow - 3_600_000;
    const nextWake = logs.reduce((next, log) => {
      const wake = log.snoozedUntil ? +new Date(log.snoozedUntil) : 0;
      return wake > scheduleFrom ? Math.min(next, wake) : next;
    }, midnight);
    function refresh() {
      const refreshedAt = new Date();
      const expired = logs.some((log) => {
        const wake = log.snoozedUntil ? +new Date(log.snoozedUntil) : 0;
        return wake > scheduleFrom && wake <= +refreshedAt;
      });
      setClock(refreshedAt);
      // #7: a snooze-expiry wake is a meaningful change — give one quiet cue. The routine
      // visibility/midnight refresh below stays silent (data is never replaced with
      // skeletons, so a background refresh must not distract).
      if (expired) void runReminderEngineAction(PATH, true).finally(() => { router.refresh(); feedback.notify("Reminders updated"); }).catch(() => {});
      else router.refresh();
    }
    const timer = window.setTimeout(refresh, Math.max(0, nextWake - Date.now()));
    let hidden = document.hidden ? Date.now() : null;
    function onVisibility() {
      if (document.hidden) hidden = Date.now();
      else if (hidden !== null) {
        const elapsed = Date.now() - hidden;
        hidden = null;
        if (elapsed >= 60_000 || Date.now() >= nextWake) refresh();
      }
    }
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [clock, demo, logs, router]);
  // #6: section deep-links (#section-…) from the Hub, nav badges and direct URLs. Reveal the
  // target bucket (it may be collapsed by default), then smooth-scroll to it; the section's
  // scroll-margin clears the sticky shell. Filters and permissions are untouched.
  useEffect(() => {
    if (demo || standalone) return;
    const idToBucket: Record<string, BucketKey> = {
      "section-needs-your-attention": "overdue", "section-coming-up": "upcoming",
      "section-on-autopilot": "autopilot", "section-chased": "chased", "section-snoozed": "snoozed",
    };
    const reveal = () => {
      const hash = decodeURIComponent(window.location.hash.slice(1));
      const bucket = idToBucket[hash];
      if (!bucket) return;
      setCollapsed((previous) => ({ ...previous, [bucket]: false, [`${bucket}-empty`]: false }));
      requestAnimationFrame(() => document.getElementById(hash)?.scrollIntoView({ behavior: "smooth", block: "start" }));
    };
    reveal();
    window.addEventListener("hashchange", reveal);
    return () => window.removeEventListener("hashchange", reveal);
  }, [demo, standalone]);
  const cutoff = useMemo(() => toUKDateStr(addWorkingDays(now, 3)), [now]);

  const visibleLogs = logs.filter((l) => !hiddenIds.has(l.id));
  const snoozedLogs = visibleLogs.filter((l) => l.snoozedUntil && new Date(l.snoozedUntil) > now);
  const nonSnoozed = visibleLogs.filter((l) => !(l.snoozedUntil && new Date(l.snoozedUntil) > now));

  const q = search.trim().toLowerCase();
  const filtered = !!q || side !== "all";
  const matches = (l: AgentReminderLog) => {
    const code = l.reminderRule.targetMilestoneCode;
    if (q) {
      const tx = l.transaction;
      const title = fgReminderPresentation(code, { milestoneName: code ? milestoneInfo?.[code]?.name : undefined }).title;
      const terms = [tx.propertyAddress, l.reminderRule.name, title, tx.vendorSolicitorFirm?.name,
        tx.purchaserSolicitorFirm?.name, ...tx.contacts.filter(contact => isActiveRoundContact(contact, tx.activeBuyerRoundId ?? null)).map(contact => contact.name)];
      if (!terms.some(term => term?.toLowerCase().includes(q))) return false;
    }
    if (side === "seller" && !code?.startsWith("VM")) return false;
    if (side === "buyer" && !code?.startsWith("PM")) return false;
    return true;
  };
  const activeFiltered = nonSnoozed.filter(matches);
  const snoozedFiltered = snoozedLogs.filter(matches);

  // ── action handlers (same server actions + optimistic pattern as Current) ──────
  // `act` runs the real server action and publishes coordinated feedback to the pill:
  // a brief pending, then a genuine success (never before the action resolves) or a
  // persistent error. The row's optimistic exit + the pill appearance read as one move.
  type Fb = { pending: string; success: string; detail?: string; error?: string };
  const act = (id: string, fn: () => Promise<unknown>, fb?: Fb, onFail?: () => void) => {
    markBusy(id, true);
    const h = fb ? feedback.publish({ title: fb.pending, detail: fb.detail, channel: "rem-action" }) : null;
    startTransition(async () => {
      try {
        const result = demo ? undefined : await fn();
        if (result && typeof result === "object" && "ok" in result && result.ok === false) {
          onFail?.();
          h?.fail("Reminder no longer available", "The queue has been refreshed.");
          refreshNavBadges();
          return;
        }
        h?.succeed(fb!.success, fb!.detail);
        if (!demo) refreshNavBadges();
      }
      catch { onFail?.(); h?.fail(fb?.error ?? "Something went wrong"); }
      finally { markBusy(id, false); }
    });
  };
  const rowFocus = useHubRowFocus<HTMLDivElement>();
  const region = rowFocus.region;
  const easeOut = (ids: string[], after: () => void) => {
    ids.forEach(rowFocus.beforeRemove);
    setExitingIds((s) => { const n = new Set(s); ids.forEach((i) => n.add(i)); return n; });
    const root = document.documentElement;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches || root.dataset.rm === "1" || root.dataset.hwMotion === "reduced") after();
    else setTimeout(after, 150);
  };
  const runComplete = async (taskId: string, dates?: { confirmationDate?: string; eventDate?: string }): Promise<StepConfirmationResult> => {
    if (completing.current.has(taskId)) return { ok: false, error: "This step is already being confirmed." };
    completing.current.add(taskId);
    const lid = taskToLog.get(taskId);
    const detail = addrOfTask(taskId);
    if (lid) rowFocus.beforeRemove(lid);
    markBusy(taskId, true);
    const h = feedback.publish({ title: "Confirming step", detail, channel: "rem-action" });
    try {
      const result = demo ? undefined : await completeTaskAction(taskId, PATH, dates?.eventDate, dates?.confirmationDate);
      if (!demo) refreshNavBadges();
      if (result && "blocked" in result && result.blocked) {
        const error = `Finish ${result.missing.map((milestone) => milestone.name).join(", ")} first.`;
        h.fail("Can't mark done yet", error);
        return { ok: false, error };
      }
      if (lid) easeOut([lid], () => setHiddenIds((ids) => new Set(ids).add(lid)));
      h.succeed("Milestone confirmed", detail);
      return { ok: true };
    } catch {
      const error = "Couldn’t confirm the step. Try again.";
      h.fail(error);
      return { ok: false, error };
    } finally {
      completing.current.delete(taskId);
      markBusy(taskId, false);
    }
  };
  const unhide = (ids: string[]) => {
    const removeIds = (previous: Set<string>) => {
      const next = new Set(previous);
      ids.forEach((id) => next.delete(id));
      return next;
    };
    setHiddenIds(removeIds);
    setExitingIds(removeIds);
  };
  const handleChased = (taskId: string) => { const lid = taskToLog.get(taskId); const d = addrOfTask(taskId); easeOut(lid ? [lid] : [], () => { if (lid) setHiddenIds((s) => new Set(s).add(lid)); act(taskId, () => advanceChaseTaskAction(taskId, PATH), { pending: "Marking as chased", success: "Marked as chased", detail: d, error: "Couldn't mark as chased" }, () => { if (lid) unhide([lid]); }); }); };
  const handleChaseSent = (taskId: string) => {
    const logId = taskToLog.get(taskId);
    if (logId) rowFocus.beforeRemove(logId);
    if (demo) {
      if (logId) setHiddenIds((previous) => new Set(previous).add(logId));
      feedback.notify("Chase sent");
    } else {
      router.refresh();
      refreshNavBadges();
    }
  };
  const runBulk = async (taskIds: string[], operation: "snooze" | "markChased",
    run: () => Promise<{ succeededTaskIds: string[] }>) => {
    const ids = [...new Set(taskIds)];
    if (!ids.length || ids.some((id) => bulkInFlight.current.has(id) || loading.has(id))) return false;
    ids.forEach((id) => { bulkInFlight.current.add(id); markBusy(id, true); });
    const total = ids.length;
    const snooze = operation === "snooze";
    const verb = snooze ? "snoozed" : "marked as chased";
    const failureTitle = snooze ? "Couldn't snooze reminders" : "Couldn't mark reminders as chased";
    const detail = addrOfTask(ids[0]);
    const handle = feedback.publish({
      title: snooze ? `Snoozing ${total} reminders` : `Marking ${total} reminders as chased`,
      detail, channel: "rem-action",
    });
    return new Promise<boolean>((resolve) => startTransition(async () => {
      try {
        const { succeededTaskIds } = demo ? { succeededTaskIds: ids } : await run();
        const succeeded = new Set(succeededTaskIds);
        const completed = ids.filter((id) => succeeded.has(id));
        const logIds = completed.flatMap((id) => {
          const logId = taskToLog.get(id);
          return logId ? [logId] : [];
        });
        if (logIds.length) {
          easeOut(logIds, () => setHiddenIds((previous) => new Set([...previous, ...logIds])));
        }
        const count = completed.length;
        if (count === total) handle.succeed(`${count} reminders ${verb}`, detail);
        else if (count > 0) {
          const remaining = total - count;
          handle.fail(`${count} of ${total} reminders ${verb}`, remaining === 1
            ? "One reminder still needs attention." : `${remaining} reminders still need attention.`);
        } else handle.fail(failureTitle, "The reminders are still visible. Refresh before trying again.");
        if (!demo) refreshNavBadges();
        resolve(count > 0);
      } catch {
        resolve(false);
        handle.fail("Couldn't confirm the bulk update", "Refresh before retrying to check what changed.");
      } finally {
        ids.forEach((id) => { bulkInFlight.current.delete(id); markBusy(id, false); });
      }
    }));
  };
  const handleChasedAll = (taskIds: string[]) =>
    runBulk(taskIds, "markChased", () => advanceManyChaseTasksAction(taskIds, PATH));
  const saveSnooze = async (save: () => Promise<unknown>) => {
    const handle = feedback.publish({ title: "Snoozing", channel: "rem-action" });
    try {
      const result = demo ? undefined : await save();
      if (result && typeof result === "object" && "ok" in result && result.ok === false) {
        handle.fail("Reminder no longer available");
        return false;
      }
      handle.succeed("Reminder snoozed");
      if (!demo) refreshNavBadges();
      return true;
    } catch {
      handle.fail("Unable to snooze");
      return false;
    }
  };
  const handleSnooze = async (taskId: string, choice: SnoozeChoice) => {
    const logId = taskToLog.get(taskId);
    if (logId) rowFocus.beforeRemove(logId);
    const saved = await saveSnooze(() => snoozeTaskAction(taskId, choice, PATH));
    if (demo && saved && logId) setHiddenIds((previous) => new Set(previous).add(logId));
    return saved;
  };
  const handleExtend = (logId: string, choice: SnoozeChoice) =>
    saveSnooze(() => extendReminderSnoozeAction(logId, choice, PATH));
  const handleSnoozeAll = (_logIds: string[], taskIds: string[], choice: SnoozeChoice) =>
    runBulk(taskIds, "snooze", () => snoozeManyAction(taskIds, choice, PATH));
  const handleCompleteAll = (tasks: { taskId: string; code: string | null }[]) => {
    const needDate = tasks.filter((t) => t.code && milestoneNeedsDatePrompt(t.code));
    tasks.filter((t) => !(t.code && milestoneNeedsDatePrompt(t.code))).forEach((t) => runComplete(t.taskId));
    if (needDate.length) { setDatePrompt(needDate[0]); setDoneQueue(needDate.slice(1)); }
  };
  const handleWakeup = (logId: string) => { const d = addrOfLog(logId); easeOut([logId], () => { setHiddenIds((s) => new Set(s).add(logId)); act(logId, () => wakeupReminderAction(logId, PATH), { pending: "Waking", success: "Reminder woken", detail: d, error: "Couldn't wake the reminder" }, () => unhide([logId])); }); };

  // ── grouping (same logic as Current) ───────────────────────────────────────────
  // #9: when the autopilot classification is degraded (chase-settings failed to load), the
  // auto/manual split is only untrustworthy for FLAG-DEPENDENT reminders (whether a pipeline
  // is on/off). Reminders that are the agent's regardless of those flags — escalated,
  // solicitor hand-over, blocked (no email/solicitor), exhausted, and other contact-driven
  // reasons — stay available and chaseable. The uncertain rest fall behind each bucket's
  // unavailable / partial-data treatment (never shown with a chase that could double-send),
  // instead of blanking every reminder as before.
  const flagIndependentManual = (l: AgentReminderLog) => {
    const a = autopilot?.get(l.id);
    return a?.kind === "manual" && a.category !== "autochase_off" && a.category !== "solicitor_autochase_off";
  };
  const safeActive = autopilotUnavailable ? activeFiltered.filter(flagIndependentManual) : activeFiltered;
  const manual = safeActive.filter((l) => autopilot?.get(l.id)?.kind !== "auto");
  const auto = safeActive.filter((l) => autopilot?.get(l.id)?.kind === "auto");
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

  const expand = (k: BucketKey) => setExpanded((s) => new Set(s).add(k));

  const filteredEnquiries = side !== "seller" ? enquiryEscalations.filter(e => !q || [e.propertyAddress, e.solicitorName, "Initial enquiries"].some(term => term?.toLowerCase().includes(q))) : [];
  const needsSub = (() => {
    let esc = 0, ovd = 0, due = 0;
    for (const l of groups.overdue) { const c = classifyActive(l, now, cutoff); if (c === "escalated") esc++; else if (c === "overdue") ovd++; else if (c === "due_today") due++; }
    const parts: string[] = [];
    if (esc) parts.push(`${esc} escalated`);
    if (ovd) parts.push(`${ovd} overdue`);
    if (due) parts.push(`${due} due today`);
    if (filteredEnquiries.length) parts.push(`${filteredEnquiries.length} enquiry ${filteredEnquiries.length === 1 ? "chase" : "chases"}`);
    return parts.join(", ") || BUCKETS.overdue.sub;
  })();

  const fileProps = (gk: GroupKey) => ({
    groupKey: gk, demo, milestoneInfo, autopilot, hideChase, currentUserId, loading, exitingIds, now, cutoff,
    onComplete: runComplete, onChased: handleChased, onChaseSent: handleChaseSent, onSnooze: handleSnooze,
    onChasedAll: handleChasedAll, onSnoozeAll: handleSnoozeAll, onCompleteAll: handleCompleteAll,
  });


  // one bucket (permanent — empty state is a card STATE, not a removal)
  const renderBucket = (key: BucketKey, order: number) => {
    const def = BUCKETS[key];
    const primary = key === "overdue";
    const isSnoozed = key === "snoozed";
    const fileGroups = groupByFile(isSnoozed ? snoozedFiltered : groups[key as GroupKey]);
    const enq = primary ? filteredEnquiries : [];
    const count = fileGroups.reduce((n, g) => n + g.logs.length, 0) + enq.length;
    const unavailable = remindersUnavailable || (!isSnoozed && autopilotUnavailable) || (primary && enquiriesUnavailable);
    const sub = unavailable ? undefined : primary ? needsSub : def.sub;
    // #10: the retry affordance is part of the genuine unavailable state, so it renders in
    // the specimen too (a no-op there — a demo can't re-fetch); in the live app it refreshes.
    const retry = unavailable ? (demo ? () => {} : () => router.refresh()) : undefined;

    let body: ReactNode;
    if (previewOverlay === "error") {
      body = <ErrorState />;
    } else if (previewOverlay === "loading") {
      body = <RowSkeleton rows={primary ? 4 : 2} />;
    } else if (unavailable && count === 0) {
      body = <ErrorState onRetry={retry} />;
    } else if (count === 0) {
      body = q
        // #7: a search with no results gets its own intentional treatment (the term echoed
        // back), distinct from a side-filter empty and from a genuinely empty bucket.
        ? <CompactEmpty icon={<MagnifyingGlass size={16} />} heading="No matching reminders" text={`Nothing matches "${search.trim()}".`} />
        : side !== "all"
          ? <CompactEmpty icon={def.empty.icon} heading={`No ${side === "seller" ? "seller" : "buyer"} reminders here`} text="" />
          : primary
            ? <PositiveEmpty heading={def.empty.heading} text={def.empty.text} />
            : <CompactEmpty icon={def.empty.icon} heading={def.empty.heading} text={def.empty.text} tone={def.empty.positive ? "positive" : "neutral"} />;
    } else {
      const open = expanded.has(key);
      // #8: cap the visible property GROUPS so a very busy book never becomes one endless
      // scroll. worst-first ordering keeps the most urgent files inside the cap; "+N more"
      // reveals the rest, and an active search/filter bypasses the cap so every match stays
      // reachable. The count badge always shows the true total, so nothing is silently hidden.
      const cap = primary ? PRIMARY_CAP : SECONDARY_CAP;
      const shown = open || filtered ? fileGroups : fileGroups.slice(0, cap);
      const disclosure = (id: string) => ({
        propertyOpen: propertyOpen(key, id),
        toggleProperty: () => togglePropertyOpen(key, id),
      });
      const hiddenReminders = fileGroups.slice(shown.length).reduce((n, g) => n + g.logs.length, 0);
      body = (<>
        {unavailable && <ErrorState onRetry={retry} />}
        {isSnoozed
          ? shown.map((g) => <SnoozedGroup key={g.txId} group={g} {...disclosure(g.txId)} milestoneInfo={milestoneInfo} exitingIds={exitingIds} onWake={handleWakeup} onExtend={handleExtend} demo={demo} />)
          : shown.map((g) => <FileGroup photoUrl={primary ? photoByTx?.get(g.txId) ?? null : undefined} key={`${key}-${g.txId}`} group={g} {...disclosure(g.txId)} {...fileProps(key as GroupKey)} />)}
        {enq.map((e) => <EnquiryCard photoUrl={photoByTx?.get(e.transactionId) ?? null} key={e.transactionId} reminder={e} demo={demo} />)}
        {hiddenReminders > 0 && <button type="button" className="hw-more" onClick={() => expand(key)}>{hiddenReminders} more <CaretRight size={12} /></button>}
      </>);
    }

    const collapsible = previewOverlay === null && !unavailable;
    const stateKey = count || primary ? key : key + "-empty";
    const closed = collapsed[standalone ? "preview:" + stateKey : stateKey]
      ?? (standalone ? standalone.collapsed === true : true);
    const disclosureKey = standalone ? "preview:" + stateKey : stateKey;
    return (
      <SectionReveal key={key} order={order}>
        <SectionCard tone={def.tone} icon={def.icon} title={def.title} sub={sub} count={previewOverlay || unavailable ? null : count} open={!collapsible || !closed} onToggle={() => setCollapsed(c => ({ ...c, [disclosureKey]: !closed }))} collapsible={collapsible}>
          {body}
        </SectionCard>
      </SectionReveal>
    );
  };

  // Measure each title pair at its natural width, even when already stacked.
  useLayoutEffect(() => {
    const root = region.current;
    if (!root) return;
    const labels = Array.from(root.querySelectorAll<HTMLElement>(".rem-sec-label"));
    const sync = () => {
      const stack = labels.some(label => {
        const [title, subtitle] = label.children;
        return subtitle && title.getBoundingClientRect().width + subtitle.getBoundingClientRect().width
          + parseFloat(getComputedStyle(label).columnGap) > label.getBoundingClientRect().width;
      });
      if (root.hasAttribute("data-stack-labels") !== stack) root.toggleAttribute("data-stack-labels", stack);
    };
    const observer = new ResizeObserver(sync);
    for (const label of labels) {
      observer.observe(label);
      for (const child of Array.from(label.children)) observer.observe(child);
    }
    sync();
    return () => observer.disconnect();
  }, [region, standalone?.bucket, needsSub, previewOverlay, remindersUnavailable, autopilotUnavailable, enquiriesUnavailable]);

  return (
    <div className="rem" ref={rowFocus.region} onFocusCapture={(event) => rowFocus.rememberFocus(event.target)}>
      {!standalone && <h1 className="rem-sr-only">Reminders</h1>}

      {/* Command bar — bounded search + travelling-glass side filter. The top nav owns the
          page title; no duplicate heading here. */}
      {(!standalone || standalone.showToolbar) && <div className="rem-toolbar">
        <div ref={searchBox} className="rem-search"><SearchField futureGlass value={search} onChange={setSearch} placeholder={wideSearch ? "Search address, reminder or name" : "Search reminders"} ariaLabel="Search reminders" /></div>
        <ReminderSideFilter side={side} setSide={setSide} />
      </div>}

      {standalone ? (
        <div className={standalone.bucket === "overdue" ? "rem-col rem-col-primary" : "rem-col rem-col-secondary"}>
          {renderBucket(standalone.bucket, 0)}
        </div>
      ) : <div className="rem-canvas">
        <div className="rem-col rem-col-primary">{renderBucket("overdue", 0)}</div>
        <div className="rem-col rem-col-secondary">{SECONDARY.map((k, i) => renderBucket(k, i + 1))}</div>
      </div>}

      {datePrompt && (
        <ConfirmMilestoneDateModal key={datePrompt.taskId} open milestoneCode={datePrompt.code}
          loading={loading.has(datePrompt.taskId)}
          onClose={() => { if (!completing.current.has(datePrompt.taskId)) { setDatePrompt(null); setDoneQueue([]); } }}
          onConfirm={async (eventDate) => {
            const result = await runComplete(datePrompt.taskId, { eventDate });
            if (!result.ok) return;
            setDatePrompt(doneQueue[0] ?? null);
            setDoneQueue((queue) => queue.slice(1));
          }} />
      )}
    </div>
  );
}

export default RemindersWorkspace;
