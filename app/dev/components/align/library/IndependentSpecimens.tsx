"use client";

import { useRef, useState } from "react";
import { useReducedMotion } from "framer-motion";
import { Button } from "@/components/arc/button/button";
import { SearchField } from "@/components/ui/SearchField";
import type { FilterRailGroup } from "@/components/ui/FilterRail";
import { toUKDateStr } from "@/lib/utils";
import { ShellFeedbackIsland, ShellFeedbackProvider } from "@/components/layout/futureglass/shell-feedback";
import { FileGroup, SnoozedGroup, EnquiryCard } from "@/components/reminders/fg/RemindersCards";
import { CompletionDetailPanel } from "@/components/completions/CompletionDetailPanel";
import { CompletingTodayCard, type TodayFile } from "@/components/completions/CompletingTodayCard";
import { CompletionJourney } from "@/components/completions/FutureGlassCompletions";
import { PropertyContext, UpdatesAppliedFilters, UpdatesFilterPanel, UpdatesProgressionDrawer, UpdatesPropertyCard, updatesCheckbox } from "@/components/comms/UpdatesWorkspace";
import { buildReminderFixture } from "@/app/dev/reminders-fg/RemindersFgSpecimen";
import { completionFixtureFiles, completionFixtureContacts } from "@/app/dev/completions-fg/CompletionsSpecimen";
import { updatesFixtureDays } from "./UpdatesSpecimen";

import { EnquirySummary, EnquiryQueue, EnquiryCompactQueue, EnquiryQueueNavigation, ExpandedDetail } from "@/components/enquiries/EnquiriesTriageList";
import { enquiryFixtureRow, enquiryFixtureHistory } from "@/app/dev/enquiries-fg/EnquiriesSpecimen";
import { TaskActivity, TaskCollectionGroup, TaskDailyProgress, TaskRequests, TaskUpcoming } from "@/components/todos/FutureGlassTodo";
import { todoFixtureTasks } from "@/app/dev/todo-next/TodoSpecimen";
import { GlassDrawer } from "@/components/ui/GlassDrawer";


export function ReminderGroupSpecimen({ kind }: { kind: "file" | "snoozed" | "enquiry" }) {
  const [fixture] = useState(() => buildReminderFixture("populated"));
  const [open, setOpen] = useState(true);
  const [removed, setRemoved] = useState<Set<string>>(new Set());
  const [chaseCounts, setChaseCounts] = useState<Record<string, number>>({});
  const [now] = useState(() => new Date());
  const txId = kind === "snoozed" ? "txS" : "txA";
  const original = fixture.logs.filter(log => log.transaction.id === txId);
  const logs = original.filter(log => !removed.has(log.id) && !log.chaseTasks.some(task => removed.has(task.id)))
    .map(log => ({ ...log, chaseTasks: log.chaseTasks.map(task => ({
      ...task, manualChaseCount: task.manualChaseCount + (chaseCounts[task.id] ?? 0),
    })) }));
  const group = { txId, address: original[0].transaction.propertyAddress, logs };
  const remove = (...ids: string[]) => setRemoved(previous => new Set([...previous, ...ids]));
  const chase = (ids: string[]) => setChaseCounts(previous => {
    const next = { ...previous };
    for (const id of ids) next[id] = (next[id] ?? 0) + 1;
    return next;
  });
  const toggle = () => setOpen(value => !value);
  return <ShellFeedbackProvider>
    <ShellFeedbackIsland />
    {kind === "enquiry" ? <EnquiryCard reminder={fixture.enq[0]} demo />
      : logs.length === 0 ? <Button variant="ghost" onClick={() => setRemoved(new Set())}>Reset reminder group</Button>
      : kind === "snoozed"
        ? <SnoozedGroup propertyOpen={open} toggleProperty={toggle} group={group} exitingIds={new Set()} onWake={remove} />
        : <FileGroup propertyOpen={open} toggleProperty={toggle} group={group} demo loading={new Set()} exitingIds={new Set()}
            now={now} cutoff={toUKDateStr(now)} currentUserId="me"
            onComplete={async (id) => { remove(id); return { ok: true }; }} onChased={id => chase([id])} onChaseSent={id => chase([id])}
            onSnooze={id => remove(id)} onChasedAll={chase} onSnoozeAll={ids => remove(...ids)}
            onCompleteAll={items => remove(...items.map(item => item.taskId))} />}
  </ShellFeedbackProvider>;
}

export function CompletionDetailSpecimen() {
  const today = "2026-12-09";
  const [files, setFiles] = useState(() => completionFixtureFiles(2, today));
  const [index, setIndex] = useState(0);
  const [open, setOpen] = useState(false);
  const [completed, setCompleted] = useState<Record<string, boolean>>({});
  const file = files[index];
  return <ShellFeedbackProvider>
    <ShellFeedbackIsland />
    <Button variant="secondary" onClick={() => setOpen(true)}>Open completion details</Button>
    <CompletionDetailPanel file={file} open={open} completed={!!completed[file.id]} futureGlass ukToday={today}
      fixtureContacts={completionFixtureContacts} onClose={() => setOpen(false)}
      hasPrev={index > 0} hasNext={index + 1 < files.length}
      onPrev={() => setIndex(value => Math.max(0, value - 1))}
      onNext={() => setIndex(value => Math.min(files.length - 1, value + 1))}
      preview={async id => { setCompleted(values => ({ ...values, [id]: true })); return { ok: true }; }}
      previewDate={(id, date) => setFiles(rows => rows.map(row => row.id === id ? { ...row, completionDateIso: date + "T12:00:00Z" } : row))}
      previewFee={({ transactionId, ...fee }) => setFiles(rows => rows.map(row => row.id === transactionId ? { ...row, ...fee } : row))}
    />
  </ShellFeedbackProvider>;
}

export function CompletionTodaySpecimen() {
  const [done, setDone] = useState<string[]>([]);
  const files: TodayFile[] = completionFixtureFiles(2, "2026-12-09").filter(file => !done.includes(file.id)).map(file => ({
    id: file.id, propertyAddress: file.propertyAddress, purchasers: file.purchasers, purchasePrice: file.purchasePrice,
    chainSize: file.chainSize ?? 1, solsOk: !!file.vendorSolicitorName && !!file.purchaserSolicitorName,
    fundsStatus: file.fundsInPlace === "yes" ? "available" : "awaiting", keysReleased: false,
  }));
  return <ShellFeedbackProvider>
    <ShellFeedbackIsland />
    {files.length ? <CompletingTodayCard files={files} futureGlass preview={async id => {
      setDone(ids => [...ids, id]);
      return { ok: true };
    }} /> : <Button variant="ghost" onClick={() => setDone([])}>Reset completions</Button>}
  </ShellFeedbackProvider>;
}

export function CompletionJourneySpecimen() {
  return <CompletionJourney milestones={[
    { label: "Instructed", iso: "2026-09-14T12:00:00Z", state: "achieved" },
    { label: "Exchanged", iso: "2026-11-19T12:00:00Z", state: "achieved" },
    { label: "Completion", iso: "2026-12-14T12:00:00Z", state: "scheduled" },
  ]} durations={[null, "66 days", "25 days"]} />;
}

export function UpdatesCompositionSpecimen({ kind }: { kind: "filters" | "applied" | "card" | "context" | "drawer" }) {
  const root = useRef<HTMLDivElement | null>(null);
  const [query, setQuery] = useState("");
  const focusSearch = () => root.current?.querySelector("input")?.focus();
  const [selected, setSelected] = useState(new Set(["milestone"]));
  const [compact, setCompact] = useState(false);
  const [open, setOpen] = useState(false);
  const [propertyIndex, setPropertyIndex] = useState(0);
  const reduced = !!useReducedMotion();
  const reference = Date.parse("2026-12-09T12:00:00Z");
  const tx = updatesFixtureDays[0].txGroups[propertyIndex];
  const totalCount = tx.updates.length;
  const visibleCount = tx.updates.filter(event => (!selected.size || selected.has(event.kind)) && tx.transactionAddress.toLowerCase().includes(query.trim().toLowerCase())).length;
  const group: FilterRailGroup = {
    key: "type", heading: "Update type",
    options: [{ key: "milestone", label: "Milestones" }, { key: "document", label: "Documents" }],
    renderOption: updatesCheckbox, selected,
    onToggle: key => setSelected(values => {
      const next = new Set(values);
      if (next.has(key)) next.delete(key); else next.add(key);
      return next;
    }),
  };
  const active = group.options.filter(option => selected.has(option.key)).map(option => ({ group, option }));
  const change = { duration: reduced ? 0 : 0.15 };
  const drawer = <UpdatesProgressionDrawer open={open} drawerProperty={tx} onClose={() => setOpen(false)}
    onAfterClose={focusSearch} reduced={reduced} reference={reference} />;
  return <div className="upd-shell" data-appearance="futureglass" data-upd-reduced={reduced || undefined}
    style={{ maxWidth: kind === "filters" && compact ? 390 : undefined }}>
    {kind === "filters" ? <>
      <Button variant="ghost" onClick={() => setCompact(value => !value)}>{compact ? "Desktop filter rail" : "Compact filter disclosure"}</Button>
      <div className="upd-layout"><UpdatesFilterPanel compact={compact} railGroups={[group]} activeCount={active.length} reduced={reduced} /></div>
    </> : kind === "applied" ? <>
      <div ref={root}><SearchField futureGlass value={query} onChange={setQuery} ariaLabel="Search updates by address" placeholder="Search by address" /></div>
      <UpdatesAppliedFilters active={active} totalCount={totalCount} visibleCount={visibleCount} filterActive={!!active.length || !!query.trim()}
        clear={() => { setSelected(new Set()); setQuery(""); }} change={change} reduced={reduced} focusSearch={focusSearch} />
      <Button variant="ghost" onClick={() => setSelected(new Set(["milestone"]))}>Reset applied filters</Button>
    </> : kind === "card" ? <>
      <UpdatesPropertyCard tx={tx} events={tx.updates} selected={open} reduced={reduced} open change={change} onSelect={() => setOpen(true)} />
      {drawer}
    </> : kind === "context" ? <div className="fg-surface">
      <Button variant="ghost" onClick={() => setPropertyIndex(index => (index + 1) % updatesFixtureDays[0].txGroups.length)}>Next property</Button>
      <PropertyContext property={tx} reference={reference} reduced={reduced} />
    </div> : <>
      <Button variant="secondary" onClick={() => setOpen(true)}>View progress</Button>
      {drawer}
    </>}
  </div>;
}

export function EnquiryCompositionSpecimen({ kind }: { kind: "summary" | "queue" | "compact" | "activity" }) {
  const [rows] = useState(() => [0, 1, 2, 3].map(enquiryFixtureRow));
  const [selectedId, setSelectedId] = useState(rows[0].transactionId);
  const [queueOpen, setQueueOpen] = useState(false);
  const [q, setQ] = useState("");
  const [summary, setSummary] = useState<"all" | "needChecking" | "awaiting" | "expected" | "onHold">("all");
  const [expectedDate, setExpectedDate] = useState<Date | null>(null);
  const [history, setHistory] = useState(enquiryFixtureHistory);
  const shown = rows.filter(row => row.address.toLowerCase().includes(q.trim().toLowerCase()));
  const selected = shown.find(row => row.transactionId === selectedId) ?? shown[0];
  const index = shown.indexOf(selected);
  const navigation = <EnquiryQueueNavigation selectedIndex={index} count={shown.length} previous={shown[index - 1]}
    next={shown[index + 1]} setSelectedId={setSelectedId} />;
  const log = (mode: "phone" | "email") => setHistory(previous => [{
    id: String(previous.length), at: new Date(), label: mode === "phone" ? "Chased by phone" : "Chased by email",
    by: "Fixture agent", detail: null, tone: "chase", messageId: null,
  }, ...previous]);
  return <div className="fge" style={kind === "compact" ? { maxWidth: 420 } : undefined}>
    {kind === "summary" ? <EnquirySummary tiles={{ total: 4, needChecking: 1, awaiting: 2, expected: 1, withSellers: 3, withBuyers: 1 }}
      summary={summary} onChange={setSummary} />
      : kind === "queue" ? <EnquiryQueue rows={shown} selected={selected} onSelect={setSelectedId} navigation={navigation} />
      : kind === "compact" ? <EnquiryCompactQueue rows={shown} selected={selected} navigation={navigation} q={q} queueOpen={queueOpen}
        onSearch={setQ} onOpen={() => setQueueOpen(true)} onClose={() => setQueueOpen(false)}
        onSelect={id => { setSelectedId(id); setQueueOpen(false); }} />
      : <div className="enq-card fg-surface"><ExpandedDetail futureGlass expanded row={{ ...rows[0], expectedDate }} history={history}
        emailConnected={false} busy={false} onChase={log} onLog={log} onExpected={date => setExpectedDate(date ? new Date(date + "T12:00:00Z") : null)} onSnooze={() => {}} /></div>}
  </div>;
}

type FixtureTask = typeof todoFixtureTasks[number];
export function TodoCompositionSpecimen({ kind }: { kind: "daily" | "collection" | "upcoming" | "requests" | "history" }) {
  const [tasks, setTasks] = useState(todoFixtureTasks);
  const [selected, setSelected] = useState<FixtureTask>();
  const [showGroup, setShowGroup] = useState(false);
  const today = toUKDateStr(new Date());
  const next = tasks.filter(task => task.dueDate && toUKDateStr(new Date(task.dueDate)) > today);
  const requests = tasks.filter(task => task.isAgentRequest && task.status !== "done");
  const history = selected ?? tasks[0];
  const events = [
    { key: "created", at: history.createdAt, text: history.createdBy.name + " created the task", actor: history.createdBy },
    ...(history.progressorNoteAt ? [{ key: "progress", at: history.progressorNoteAt, text: "Progress update recorded", actor: null }] : []),
    ...(history.completedAt ? [{ key: "completed", at: history.completedAt, text: "Task completed", actor: null }] : []),
  ].sort((a, b) => +new Date(b.at) - +new Date(a.at));
  const rows = kind === "upcoming" ? next : kind === "requests" ? requests : tasks;
  const completed = tasks.filter(task => task.status === "done").length;
  return <div className="fgtd" data-appearance="futureglass">
    {kind === "daily" ? <TaskDailyProgress dailyTotal={tasks.length} scheduledCompleted={completed} dailyRemaining={tasks.length - completed} />
      : kind === "history" ? <TaskActivity activity={events} />
      : kind === "upcoming" && !showGroup ? <TaskUpcoming nextTasks={next.slice(0, 5)} onView={() => setShowGroup(true)} openEditor={setSelected} />
      : kind === "requests" && !showGroup ? <TaskRequests pendingRequests={requests} onView={() => setShowGroup(true)} openEditor={setSelected} />
      : <TaskCollectionGroup title={kind === "collection" ? "All tasks" : kind === "upcoming" ? "Upcoming" : "Requests"} count={rows.length} rows={rows}
          requests={kind === "requests"} hideDate={kind === "upcoming"} pending={new Set()} today={today} onEdit={setSelected}
          onStatus={(row, checked) => setTasks(values => values.map(task => task.id === row.id ? {
            ...task, status: checked ? "done" : "open", completedAt: checked ? new Date() : null,
          } : task))}
          onDate={(row, date) => setTasks(values => values.map(task => task.id === row.id ? {
            ...task, dueDate: date ? new Date(date + "T12:00:00Z") : null,
          } : task))}
        />}
    <GlassDrawer open={!!selected} title={selected?.title ?? "Task details"} mode="sheet" onClose={() => setSelected(undefined)}>
      {selected && <TaskActivity activity={events} />}
    </GlassDrawer>
  </div>;
}
