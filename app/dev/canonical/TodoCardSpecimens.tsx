"use client";

import { useState, type ComponentProps, type ReactNode } from "react";
import { CalendarBlank, Tray } from "@phosphor-icons/react";
import { MotionConfig } from "framer-motion";
import {
  FutureGlassTodo, TaskActivity, TaskCollectionGroup, TaskCollectionsMenu, TaskDailyProgress, TaskFilterMenu,
  TaskProgressMeter, TaskRequests, TaskUpcoming, TaskViewTabs,
} from "@/components/todos/FutureGlassTodo";
import { TaskScheduleMenu } from "@/components/todos/TaskScheduleMenu";
import { CompactEmpty, ErrorState, RowSkeleton } from "@/app/dev/components/align/hub/states";
import { GlassDrawer } from "@/components/ui/GlassDrawer";
import { ShellFeedbackIsland, ShellFeedbackProvider } from "@/components/layout/futureglass/shell-feedback";
import { todoFixtureTasks, TodoReviewsSpecimen } from "@/app/dev/todo-next/TodoSpecimen";
import type { ManualTaskWithRelations as Task } from "@/lib/services/manual-tasks";
import { toUKDateStr } from "@/lib/utils";
import { StatePicker } from "./HubCardSpecimens";

function States({ label, options, children }: {
  label: string; options: readonly string[]; children: (state: string, reset: () => void) => ReactNode;
}) {
  const [state, setState] = useState(options[0]);
  return <div className="space-y-3">
    <StatePicker label={label} options={options} value={state} onChange={setState} />
    <div key={state} className="fgtd !pb-0" data-appearance="futureglass">
      <MotionConfig reducedMotion="user">{children(state, () => setState(options[0]))}</MotionConfig>
    </div>
  </div>;
}

export function TodoTabsExample() {
  const [view, selectView] = useState<ComponentProps<typeof TaskViewTabs>["view"]>("today");
  return <div className="fgtd !pb-0"><TaskViewTabs view={view} selectView={selectView} wide={false} /></div>;
}

export function TodoCollectionsExample() {
  const [view, selectView] = useState<ComponentProps<typeof TaskCollectionsMenu>["view"]>("today");
  return <div className="fgtd !pb-0" style={{ maxWidth: 350 }}><TaskCollectionsMenu view={view} reviewCount={2} selectView={selectView} /></div>;
}

export function TodoFilterExample() {
  return <States label="Task filter audience" options={["Team workspace", "Estate agency"]}>
    {state => <Filter internal={state === "Team workspace"} />}
  </States>;
}

function Filter({ internal }: { internal: boolean }) {
  const [filter, onFilter] = useState<ComponentProps<typeof TaskFilterMenu>["filter"]>("all");
  return <TaskFilterMenu filter={filter} internal={internal} onFilter={onFilter} />;
}

export function TodoScheduleExample() {
  return <States label="Task due date states" options={["Overdue", "Today", "No due date", "Pending"]}>
    {state => <Schedule state={state} />}
  </States>;
}

function Schedule({ state }: { state: string }) {
  const today = toUKDateStr(new Date());
  const yesterday = new Date(today + "T12:00:00Z");
  yesterday.setUTCDate(yesterday.getUTCDate() - 1);
  const [value, setValue] = useState(state === "Overdue" ? toUKDateStr(yesterday) : state === "No due date" ? "" : today);
  return <TaskScheduleMenu today={today} value={value} label="Change fixture task due date" disabled={state === "Pending"}
    onSave={date => setValue(date ?? "")}>
    {value ? <time dateTime={value}>{new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", timeZone: "Europe/London" }).format(new Date(value))}</time> : "Set date"}
  </TaskScheduleMenu>;
}

const progressStates = ["Not started", "In progress", "Complete"] as const;
const doneCount = (state: string) => state === "Not started" ? 0 : state === "In progress" ? 1 : 2;

export function TodoProgressMeterSpecimen() {
  return <States label="Task progress meter states" options={progressStates}>
    {state => <TaskProgressMeter dailyTotal={2} scheduledCompleted={doneCount(state)} dailyRemaining={2 - doneCount(state)} />}
  </States>;
}

function pendingOrError(state: string, reset: () => void) {
  if (state === "Loading") return <div className="fg-surface fgtd-support-card" aria-busy="true"><RowSkeleton rows={3} /></div>;
  if (state === "Unavailable") return <div className="fg-surface fgtd-support-card"><ErrorState onRetry={reset} /></div>;
  return null;
}

export function TodoProgressCardSpecimen() {
  return <States label="Today’s progress card states" options={[...progressStates, "No scheduled tasks", "Loading", "Unavailable"]}>
    {(state, reset) => pendingOrError(state, reset) ?? (state === "No scheduled tasks"
      ? <div className="fg-surface fgtd-support-card"><CompactEmpty icon={<CalendarBlank size={19} />} heading="No tasks scheduled today" text="The workspace hides the progress card when nothing is scheduled." /></div>
      : <TaskDailyProgress dailyTotal={2} scheduledCompleted={doneCount(state)} dailyRemaining={2 - doneCount(state)} />)}
  </States>;
}

const viewFor = { "Task list": "all", "Today": "today", "Inbox": "inbox", "Upcoming": "upcoming", "Requests": "requests", "Completed": "completed" } as const;
const fixtureFiles = todoFixtureTasks.flatMap(task => task.transactionId && task.transaction
  ? [{ id: task.transactionId, propertyAddress: task.transaction.propertyAddress }] : []);
const files = [...new Map(fixtureFiles.map(file => [file.id, file])).values()];

export function TodoTaskCollectionCardSpecimen() {
  return <States label="Task collection states" options={[...Object.keys(viewFor), "One task", "Many tasks", "Empty", "Loading", "Unavailable", "Failed save"]}>
    {(state, reset) => pendingOrError(state, reset) ?? <TaskWorkspace state={state} />}
  </States>;
}

function TaskWorkspace({ state }: { state: string }) {
  const rows = state === "Empty" ? [] : state === "One task" ? todoFixtureTasks.slice(0, 1) : state === "Many tasks"
    ? Array.from({ length: 92 }, (_, index) => ({ ...todoFixtureTasks[index % todoFixtureTasks.length], id: "preview-" + index }))
    : todoFixtureTasks;
  return <ShellFeedbackProvider>
    <ShellFeedbackIsland />
    <FutureGlassTodo tasks={rows} files={files} viewerId="viewer" internal canRequest={false} preview previewCollectionOnly
      previewAssignees={[{ id: "viewer", name: "Alex Morgan", role: "sales_progressor", image: null }]}
      failPreview={state === "Failed save"} previewInitialView={viewFor[state as keyof typeof viewFor] ?? "all"} />
  </ShellFeedbackProvider>;
}

function events(task: Task): ComponentProps<typeof TaskActivity>["activity"] {
  return [
    { key: "created", at: task.createdAt, text: task.createdBy.name + " created the task", actor: task.createdBy },
    ...(task.progressorNoteAt ? [{ key: "note", at: task.progressorNoteAt, text: "Progress update recorded", actor: null }] : []),
    ...(task.completedAt ? [{ key: "completed", at: task.completedAt, text: "Task completed", actor: null }] : []),
  ].sort((a, b) => +new Date(b.at) - +new Date(a.at));
}

export function TodoActivityExample() {
  return <States label="Task activity states" options={["Progress update", "Completed", "Created"]}>
    {state => <TaskActivity activity={events(state === "Completed" ? todoFixtureTasks.find(task => task.status === "done")!
      : state === "Created" ? todoFixtureTasks[2] : todoFixtureTasks[0])} />}
  </States>;
}

function SupportCard({ kind, state }: { kind: "upcoming" | "requests"; state: string }) {
  const [tasks, setTasks] = useState(() => todoFixtureTasks.filter(task => task.status !== "done" && (kind === "requests" ? task.isAgentRequest : !!task.dueDate && toUKDateStr(task.dueDate) > toUKDateStr(new Date()))));
  const [open, setOpen] = useState(false);
  const [selected, setSelected] = useState<Task>();
  const list = state === "One task" ? tasks.slice(0, 1) : tasks;
  const title = kind === "requests" ? "Outstanding requests" : "Coming up";
  if (state === "Empty") return <div className="fg-surface fgtd-support-card">
    <CompactEmpty icon={<Tray size={19} />} heading={kind === "requests" ? "No outstanding requests" : "Nothing scheduled"} text="The workspace hides this card when it has no items." />
  </div>;
  const callbacks = { onView: () => setOpen(true), openEditor: setSelected };
  return <>
    {kind === "requests" ? <TaskRequests pendingRequests={list} {...callbacks} /> : <TaskUpcoming nextTasks={list} preview {...callbacks} />}
    <GlassDrawer open={open && !selected} title={title} onClose={() => setOpen(false)}>
      {open && !selected && <TaskCollectionGroup title={title} count={list.length} rows={list} requests={kind === "requests"} hideDate={false}
        pending={new Set()} today={toUKDateStr(new Date())} preview onEdit={setSelected}
        onStatus={(task, checked) => setTasks(previous => previous.map(row => row.id === task.id ? { ...row, status: checked ? "done" : "open" } : row))}
        onDate={(task, date) => setTasks(previous => previous.map(row => row.id === task.id ? { ...row, dueDate: date ? new Date(date + "T12:00:00Z") : null } : row))} />}
    </GlassDrawer>
    <GlassDrawer open={!!selected} title={selected?.title ?? "Task details"} onClose={() => setSelected(undefined)}>
      {selected && <TaskActivity activity={events(selected)} />}
    </GlassDrawer>
  </>;
}

export function TodoUpcomingCardSpecimen() {
  return <States label="Coming up card states" options={["Populated", "One task", "Empty", "Loading", "Unavailable"]}>
    {(state, reset) => pendingOrError(state, reset) ?? <SupportCard kind="upcoming" state={state} />}
  </States>;
}

export function TodoRequestsCardSpecimen() {
  return <States label="Outstanding requests card states" options={["Populated", "One task", "Empty", "Loading", "Unavailable"]}>
    {(state, reset) => pendingOrError(state, reset) ?? <SupportCard kind="requests" state={state} />}
  </States>;
}

export function TodoReviewsCardSpecimen() {
  return <States label="Reviews card states" options={["Manual and hold reviews", "Completed reviews", "Empty", "Loading", "Unavailable"]}>
    {(state, reset) => pendingOrError(state, reset) ?? <TodoReviewsSpecimen empty={state === "Empty"} completed={state === "Completed reviews"} />}
  </States>;
}
