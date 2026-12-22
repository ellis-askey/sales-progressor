'use client';

import Link from "next/link";
import { useRouter } from "next/navigation";
import { createPortal } from "react-dom";
import { useCallback, useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { AnimatePresence, motion, MotionConfig } from "framer-motion";
import { CalendarBlank, CaretDown, CheckCircle, ClipboardText, DotsThreeVertical, House, Tray, Plus } from "@phosphor-icons/react";
import { createFutureGlassManualTaskAction, updateFutureGlassManualTaskAction, type CreateManualTaskInput, type UpdateManualTaskData } from "@/app/actions/manual-tasks";
import { Button } from "@/components/arc/button/button";
import { GlassTabs } from "@/app/dev/futureglass/liquid-glass";
import { NeutralEmpty, PositiveEmpty, PromptEmpty } from "@/app/dev/components/align/hub/states";
import { ReviewAddContext } from "@/components/agent/ReviewsSection";
import { ContactAvatar } from "@/components/ui/Avatar";
import { AvatarIdentity } from "@/components/ui/AvatarIdentity";
import { Checkbox } from "@/components/ui/Checkbox";
import { DateField } from "@/components/ui/DateField";
import { GlassDrawer } from "@/components/ui/GlassDrawer";
import { SearchField } from "@/components/ui/SearchField";
import { TopBarActionButton } from "@/components/layout/futureglass/FutureGlassTopBar";
import { useShellFeedback } from "@/components/layout/futureglass/shell-feedback";
import type { ManualTaskWithRelations } from "@/lib/services/manual-tasks";
import { CollectionChoiceMenu, CollectionFilterChoice, CollectionFilterGroup, CollectionFilterMenu } from "@/components/ui/CollectionMenus";
import { Popover, PopoverMenuItem } from "@/components/ui/Popover";
import { toUKDateStr } from "@/lib/utils";
import { TaskPropertyPicker } from "./TaskPropertyPicker";
import { AnimatedNumber } from "@/components/ui/AnimatedNumber";
import { ProgressBar } from "@/components/ui/ProgressBar";
import { TimelineIcon } from "@/components/ui/TimelineIcon";
import { TaskAssigneePicker, taskIdentityRole, type TaskAssignee } from "./TaskAssigneePicker";
import { TaskScheduleMenu } from "./TaskScheduleMenu";
import "@/app/dev/futureglass/futureglass.css";
import "@/app/dev/components/align/hub/hub.css";
import { CalendarDateTile } from "@/app/dev/components/align/hub/CalendarDateTile";
import "./future-glass-todo.css";

type Task = ManualTaskWithRelations;
type View = "today" | "inbox" | "upcoming" | "all" | "requests" | "reviews" | "completed";
type Filter = "all" | "mine" | "team" | "property";
type Draft = { title: string; notes: string; progressNote: string; dueDate: string; transactionId: string; request: boolean };
const emptyDraft: Draft = { title: "", notes: "", progressNote: "", dueDate: "", transactionId: "", request: false };
const views: { value: View; label: string }[] = [
  { value: "today", label: "Today" }, { value: "inbox", label: "Inbox" },
  { value: "upcoming", label: "Upcoming" }, { value: "all", label: "All tasks" },
  { value: "requests", label: "Requests" }, { value: "reviews", label: "Reviews" },
  { value: "completed", label: "Completed" },
];
const dailyViews = views.slice(0, 4);
const collectionViews = views.slice(4);
const emptyHeadings: Record<View, string> = {
  today: "You’re all caught up", inbox: "Your inbox is empty", upcoming: "Nothing scheduled",
  all: "No open tasks", requests: "No requests yet", reviews: "No reviews scheduled", completed: "No completed tasks yet",
};
const emptyDescriptions: Record<View, string> = {
  today: "Nothing else needs your attention today.",
  inbox: "Tasks without a due date appear here.",
  upcoming: "Tasks with future due dates will appear here.",
  all: "New open tasks will appear here.",
  requests: "Requests and their history will appear here.",
  reviews: "Reviews with or without a return date will appear here.",
  completed: "Completed tasks will appear here and can be reopened.",
};
const filterOptions: { value: Filter; label: string }[] = [
  { value: "all", label: "All tasks" }, { value: "mine", label: "Mine" },
  { value: "team", label: "Team tasks" }, { value: "property", label: "Property tasks" },
];
const dateKey = (value: Date | string | null | undefined) => value ? toUKDateStr(new Date(value)) : "";
const shortDate = (value: string) => new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", timeZone: "Europe/London" }).format(new Date(value));

type Props = {
  tasks: Task[];
  files: { id: string; propertyAddress: string }[];
  viewerId: string;
  internal: boolean;
  canRequest: boolean;
  reviews?: ReactNode;
  reviewCount?: number;
  preview?: boolean;
  previewAssignees?: TaskAssignee[];
  failPreview?: boolean;
  previewInitialView?: View;
  previewCollectionOnly?: boolean;
};

export function TaskViewTabs({ view, selectView, wide }: { view: View; selectView: (value: View) => void; wide: boolean }) {
  return (
    <div className="fgtd-views"><GlassTabs futureGlass size="sm" aria-label="Task views"
      value={view} onValueChange={selectView} options={wide ? views : dailyViews} /></div>
  );
}

export function TaskCollectionsMenu({ view, selectView, reviewCount }: {
  view: View; selectView: (value: View) => void; reviewCount?: number;
}) {
  return <div className="fgtd-compact-nav">
    <CollectionChoiceMenu selected={view} onSelect={selectView}
      options={collectionViews.map(option => ({
        key: option.value,
        label: option.value === "reviews" && reviewCount ? `${option.label} (${reviewCount})` : option.label,
      }))}
      trigger={open => <Button variant="secondary" size="sm" aria-haspopup="menu" aria-expanded={open} aria-label="Task collections">
        {collectionViews.find(option => option.value === view)?.label ?? "Collections"} <CaretDown size={14} aria-hidden />
      </Button>} />
  </div>;
}

export function TaskFilterMenu({ filter, internal, onFilter }: {
  filter: Filter; internal: boolean; onFilter: (value: Filter) => void;
}) {
  return <CollectionFilterMenu title="Filter tasks" label={filterOptions.find(option => option.value === filter)?.label} active={filter !== "all"}>
    {close => <CollectionFilterGroup>{filterOptions.filter(option => internal || option.value !== "team").map(option =>
      <CollectionFilterChoice key={option.value} selected={option.value === filter}
        onSelect={() => { onFilter(option.value); close(); }}>{option.label}</CollectionFilterChoice>
    )}</CollectionFilterGroup>}
  </CollectionFilterMenu>;
}

export function FutureGlassTodo({ tasks, files, viewerId, internal, canRequest, reviews, reviewCount, preview, previewAssignees, failPreview, previewInitialView, previewCollectionOnly }: Props) {
  const feedback = useShellFeedback();
  const router = useRouter();
  const [local, setLocal] = useState(() => tasks.filter(task => !task.isReview && !task.isPossible));
  const [view, setView] = useState<View>(preview ? previewInitialView ?? "today" : "today");
  const [filter, setFilter] = useState<Filter>("all");
  const [query, setQuery] = useState("");
  const [edit, setEdit] = useState<Task | "new" | null>(null);
  const [editorOpen, setEditorOpen] = useState(false);
  const workspaceRef = useRef<HTMLElement>(null);
  const detailRef = useRef<HTMLElement>(null);
  const [wide, setWide] = useState(false);
  const drawerClosing = useRef(false);
  const detailIsInline = wide && edit !== null && edit !== "new" && !drawerClosing.current;
  useEffect(() => {
    const workspace = workspaceRef.current;
    if (!workspace) return;
    const observer = new ResizeObserver(([entry]) => {
      setWide(entry.contentRect.width >= 1170);
    });
    observer.observe(workspace);
    return () => observer.disconnect();
  }, []);
  useEffect(() => {
    if (detailIsInline && editorOpen) detailRef.current?.focus({ preventScroll: true });
  }, [detailIsInline, editorOpen]);
  const afterExit = useRef<(() => void) | null>(null);
  const editorSaving = useRef(false);
  const finishEditorClose = useCallback(() => {
    drawerClosing.current = false;
    setEdit(null);
    const notify = afterExit.current;
    afterExit.current = null;
    notify?.();
  }, []);
  const [draft, setDraft] = useState(emptyDraft);
  const [selectedAssignee, setSelectedAssignee] = useState<TaskAssignee | null>(null);
  const [showAssignees, setShowAssignees] = useState(false);
  const [error, setError] = useState("");
  const [pending, setPending] = useState<Set<string>>(() => new Set());
  const operations = useRef(new Set<string>());
  const listHeading = useRef<HTMLHeadingElement>(null);
  const [limit, setLimit] = useState(80);
  const [reviewOpen, setReviewOpen] = useState(false);
  const [actionSlot, setActionSlot] = useState<HTMLElement | null>(null);
  useEffect(() => { if (!preview) setActionSlot(document.getElementById("fg-todo-primary-action")); }, [preview]);
  const today = toUKDateStr(new Date());
  useEffect(() => { setLocal(tasks.filter(task => !task.isReview && !task.isPossible)); }, [tasks]);
  const open = local.filter(task => task.status !== "done");
  const done = local.filter(task => task.status === "done");
  const overdue = open.filter(task => dateKey(task.dueDate) && dateKey(task.dueDate) < today);
  const due = open.filter(task => dateKey(task.dueDate) === today);
  const upcoming = open.filter(task => dateKey(task.dueDate) > today);
  const inbox = open.filter(task => !task.dueDate);
  const requests = local.filter(task => task.isAgentRequest);
  const finishedToday = done.filter(task => dateKey(task.completedAt) === today);
  const dailyRemaining = overdue.length + due.length;
  const scheduledCompleted = finishedToday.filter(task => task.dueDate && dateKey(task.dueDate) <= today).length;
  const dailyTotal = dailyRemaining + scheduledCompleted;
  const matches = (task: Task) =>
    (filter === "all" || (filter === "mine" && (task.assignedTo ? task.assignedTo.id === viewerId : task.createdBy.id === viewerId)) ||
      (filter === "team" && task.isInternalSelfAssigned && (!!task.transactionId || !!task.assignedTo)) || (filter === "property" && !!task.transactionId)) &&
    (!query.trim() || [task.title, task.notes, task.transaction?.propertyAddress, task.assignedTo?.name].some(value => value?.toLowerCase().includes(query.trim().toLowerCase())));

  const selectView = useCallback((next: View) => {
    setView(next);
    setLimit(80);
  }, []);


  function openEditor(task: Task | "new") {
    if (edit || editorSaving.current) return;
    setError("");
    setSelectedAssignee(null);
    setShowAssignees(false);
    setDraft(task === "new" ? emptyDraft : {
      title: task.title, notes: task.notes ?? "", progressNote: task.progressorNote ?? "", dueDate: dateKey(task.dueDate),
      transactionId: task.transactionId ?? "", request: task.isAgentRequest,
    });
    setEdit(task);
    setEditorOpen(true);
  }

  async function save(key: string, success: string, operation: () => Promise<Task>, after?: () => void, closeOnSubmit = false) {
    if (operations.current.has(key)) return;
    operations.current.add(key);
    setPending(new Set(operations.current));
    setError("");
    const exited = closeOnSubmit && !detailIsInline ? new Promise<void>(resolve => { afterExit.current = resolve; }) : null;
    if (closeOnSubmit) {
      editorSaving.current = true;
      drawerClosing.current = !detailIsInline;
      setEditorOpen(false);
      if (detailIsInline) finishEditorClose();
    }
    const handle = feedback.publish({ kind: "pending", title: "Saving task", channel: "todo" });
    try {
      const result = await operation();
      setLocal(previous => previous.some(task => task.id === result.id)
        ? previous.map(task => task.id === result.id ? { ...task, ...result } : task)
        : [result, ...previous]);
      if (exited) await exited;
      handle.succeed(success);
      after?.();
    } catch {
      if (closeOnSubmit) {
        await exited;
        setEdit(edit);
        setEditorOpen(true);
      }
      setError("The task could not be saved. Try again.");
      handle.fail("Task could not be saved", undefined, [{ label: "Dismiss", run: () => handle.remove() }]);
    } finally {
      if (closeOnSubmit) editorSaving.current = false;
      operations.current.delete(key);
      setPending(new Set(operations.current));
    }
  }

  function changeStatus(task: Task, checked: boolean) {
    const status = checked ? "done" : "open";
    void save(task.id, checked ? "Task completed" : "Task reopened", () => patch(task, { status }), () => {
      requestAnimationFrame(() => {
        if (!document.activeElement || document.activeElement === document.body || document.activeElement.hasAttribute("disabled")) listHeading.current?.focus({ preventScroll: true });
      });
    });
  }

  async function simulate(task: Task) {
    await new Promise(resolve => setTimeout(resolve, 320));
    if (failPreview) throw new Error("Fixture");
    return task;
  }

  function patch(task: Task, update: UpdateManualTaskData) {
    if (!preview) return updateFutureGlassManualTaskAction(task.id, update);
    return simulate({
      ...task, ...update,
      assignedTo: update.assignedToId ? selectedAssignee ?? task.assignedTo : task.assignedTo,
      dueDate: update.dueDate === undefined ? task.dueDate : update.dueDate ? new Date(update.dueDate) : null,
      progressorNoteAt: update.progressorNote === undefined ? task.progressorNoteAt : update.progressorNote ? new Date() : null,
      completedAt: update.status === undefined ? task.completedAt : update.status === "done" ? new Date() : null,
    });
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    if (!editorOpen || !edit || !draft.title.trim()) return;
    if (edit !== "new") {
      const update: UpdateManualTaskData = { dueDate: draft.dueDate || null };
      if (draft.progressNote.trim() !== (edit.progressorNote ?? "")) update.progressorNote = draft.progressNote.trim() || null;
      if (edit.createdBy.id === viewerId) { update.title = draft.title.trim(); update.notes = draft.notes.trim() || null; }
      if (selectedAssignee && selectedAssignee.id !== edit.assignedTo?.id) update.assignedToId = selectedAssignee.id;
      void save(edit.id, update.assignedToId ? "Task assigned" : "Task updated", () => patch(edit, update), undefined, true);
      return;
    }
    const input: CreateManualTaskInput = {
      title: draft.title.trim(), notes: draft.notes.trim() || undefined,
      assignedToId: draft.request ? undefined : selectedAssignee?.id,
      dueDate: draft.dueDate || undefined, transactionId: draft.transactionId || undefined,
      isAgentRequest: canRequest && draft.request, isInternalSelfAssigned: internal,
    };
    void save("new", "Task added", () => {
      if (!preview) return createFutureGlassManualTaskAction(input);
      const file = files.find(item => item.id === draft.transactionId);
      return simulate({
        id: crypto.randomUUID(), title: input.title, notes: input.notes ?? null, status: "open",
        createdBy: { id: viewerId, name: "Preview user" }, transactionId: input.transactionId ?? null, isInternalSelfAssigned: internal,
        isAgentRequest: !!input.isAgentRequest, assignedTo: input.assignedToId ? selectedAssignee : null, dueDate: input.dueDate ? new Date(input.dueDate) : null,
        createdAt: new Date(), completedAt: null, isReview: false, isPossible: false, progressorNote: null, progressorNoteAt: null,
        transaction: file ? { propertyAddress: file.propertyAddress, photoStoragePath: null } : null,
      } as Task);
    }, undefined, true);
  }

  const schedule = new Map<string, Task[]>();
  for (const task of upcoming) {
    const key = dateKey(task.dueDate);
    const bucket = schedule.get(key);
    if (bucket) bucket.push(task);
    else schedule.set(key, [task]);
  }
  const history = done.slice().sort((a, b) => dateKey(b.completedAt).localeCompare(dateKey(a.completedAt)));
  const groups = view === "today" ? [
    { title: "Overdue", rows: overdue }, { title: "Due today", rows: due }, { title: "Completed today", rows: finishedToday },
  ] : view === "upcoming" ? [...schedule.keys()].sort().map(date => ({
    title: shortDate(date), rows: schedule.get(date) ?? [], hideDate: true,
  })) : [{
    title: views.find(option => option.value === view)?.label ?? "Tasks",
    rows: view === "inbox" ? inbox : view === "requests" ? requests : view === "completed" ? history : open,
  }];
  const hasFilters = query.trim() !== "" || filter !== "all";
  const nextTasks = view === "today" || view === "inbox" ? [...upcoming].sort((a, b) => dateKey(a.dueDate).localeCompare(dateKey(b.dueDate))).slice(0, 5) : [];
  const pendingRequests = view === "today" || view === "all" ? requests.filter(task => task.status !== "done").slice(0, 3) : [];
  const hasSupport = !(preview && previewCollectionOnly) && (nextTasks.length > 0 || pendingRequests.length > 0 || (view === "today" && dailyTotal > 0));
  const filtered = groups.map(group => ({ ...group, rows: group.rows.filter(matches) }));
  const total = filtered.reduce((count, group) => count + group.rows.length, 0);
  let renderedRows = 0;
  const isNew = edit === "new";
  const canEditText = isNew || (edit && edit.createdBy.id === viewerId);
  const activity = edit && edit !== "new" ? [
    { key: "created", at: edit.createdAt, text: `${edit.createdBy.name} created the task`, actor: edit.createdBy },
    ...(edit.progressorNoteAt ? [{ key: "progress", at: edit.progressorNoteAt, text: "Progress update recorded", actor: null }] : []),
    ...(edit.completedAt ? [{ key: "completed", at: edit.completedAt, text: "Task completed", actor: null }] : []),
  ].sort((a, b) => new Date(b.at).getTime() - new Date(a.at).getTime()) : [];
  const savingEditor = edit ? pending.has(edit === "new" ? "new" : edit.id) : false;
  const closeEditor = useCallback(() => {
    if (!edit || operations.current.has(edit === "new" ? "new" : edit.id)) return;
    drawerClosing.current = !detailIsInline;
    setEditorOpen(false);
    if (detailIsInline) {
      finishEditorClose();
      listHeading.current?.focus({ preventScroll: true });
    }
  }, [edit, detailIsInline, finishEditorClose]);
  const displayedAssignee = selectedAssignee ?? (edit && edit !== "new" ? edit.assignedTo : null);
  const editor = edit && <form onSubmit={submit} className="fgtd-form">
          {!isNew && <div className="fgtd-editor-meta"><strong>{edit.status === "done" ? "Completed" : "Open task"}</strong>
            {edit.dueDate && <time dateTime={dateKey(edit.dueDate)}>Due {shortDate(dateKey(edit.dueDate))}</time>}
          </div>}
          <label>Task title<input className="agent-input" value={draft.title} readOnly={!canEditText} onChange={event => setDraft({ ...draft, title: event.target.value })} required /></label>
          <label>Notes<textarea className="agent-input" value={draft.notes} readOnly={!canEditText} onChange={event => setDraft({ ...draft, notes: event.target.value })} /></label>
          {!isNew && <label>Progress update<textarea className="agent-input" value={draft.progressNote} onChange={event => setDraft({ ...draft, progressNote: event.target.value })} /></label>}
          <label>Due date<DateField className="agent-input" value={draft.dueDate} onChange={event => setDraft({ ...draft, dueDate: event.target.value })} /></label>
          {isNew && files.length > 0 && <fieldset>
            <legend>Link a property</legend>
            <TaskPropertyPicker files={files} value={draft.transactionId} onChange={transactionId => { setSelectedAssignee(null); setDraft({ ...draft, transactionId }); }} />
          </fieldset>}
          {!isNew && edit.transactionId && edit.transaction && <Link className="hw-quiet" href={`/agent/transactions/${edit.transactionId}`}>Open {edit.transaction.propertyAddress}</Link>}
          {!draft.request && <section className="fgtd-editor-assignee" aria-label="Assignment">
            <div className="fgtd-assignment">
              <span className="fgtd-assignment-label">Assigned to</span>
              <div className="fgtd-assignment-selection">
                {displayedAssignee ? <>
                  <ContactAvatar contact={{ name: displayedAssignee?.name ?? "" }} size={28}
                    image={displayedAssignee?.image}
                    identityRole={taskIdentityRole(displayedAssignee?.role ?? "")} />
                  <strong>{displayedAssignee?.name}</strong>
                </> : <span>Unassigned</span>}
              </div>
              {canEditText && <Button type="button" variant="secondary" size="sm" aria-expanded={showAssignees} onClick={() => setShowAssignees(!showAssignees)}>
                {showAssignees ? "Done" : "Change"}
              </Button>}
            </div>
            {showAssignees && <TaskAssigneePicker key={draft.transactionId} transactionId={draft.transactionId}
              value={selectedAssignee?.id ?? (!isNew ? edit.assignedTo?.id ?? "" : "")}
              preview={preview ? (previewAssignees ?? []).filter(person => draft.transactionId || person.id === viewerId) : undefined}
              onChange={person => { setSelectedAssignee(person); setShowAssignees(false); }} />}
          </section>}
          {isNew && canRequest && <Checkbox checked={draft.request} onChange={request => { setSelectedAssignee(null); setDraft({ ...draft, request }); }} label="Send to your progressor" />}
          {error && <p className="fgtd-error" role="alert">{error}</p>}
          <div className="fgtd-form-actions"><Button type="submit" variant="primary" disabled={savingEditor || !draft.title.trim()}>{isNew ? "Add task" : "Save changes"}</Button></div>
          {!isNew && <TaskActivity activity={activity} />}
        </form>;

  const actionLabel = view === "reviews" && reviews ? "Add review" : "Add task";
  const handlePrimaryAction = () => view === "reviews" && reviews ? setReviewOpen(true) : openEditor("new");
  const action = actionSlot
    ? <TopBarActionButton label={actionLabel} Icon={Plus} iconSize={16} iconWeight="regular" onAction={handlePrimaryAction} />
    : <Button variant="primary" size="md" aria-label={actionLabel} onClick={handlePrimaryAction}><Plus size={16} />{actionLabel}</Button>;
  return (
    <MotionConfig reducedMotion="user">
      <main ref={workspaceRef} className="fgtd" data-appearance="futureglass">
        <div className="fgtd-navigation">
          <TaskViewTabs view={view} selectView={selectView} wide={wide} />
          <TaskCollectionsMenu view={view} selectView={selectView} reviewCount={reviewCount} />
          {actionSlot ? createPortal(action, actionSlot) : action}
        </div>
        <div className="fgtd-workspace" data-support={hasSupport || detailIsInline}>
        <div className="fgtd-main">
        {view === "today" && <header className="fgtd-day">
          <div><h2>Today</h2><time dateTime={today}>{new Intl.DateTimeFormat("en-GB", { weekday: "long", day: "numeric", month: "long", timeZone: "Europe/London" }).format(new Date(today))}</time></div>

        </header>}
        {view === "reviews" ?  <section className="fgtd-reviews"><ReviewAddContext.Provider value={{ open: reviewOpen, setOpen: setReviewOpen }}>{reviews ?? <div className="fg-surface fgtd-empty"><NeutralEmpty icon={<CalendarBlank size={20} />} heading="No reviews scheduled" text={emptyDescriptions.reviews} /></div>}</ReviewAddContext.Provider></section> : <>
          <div className="fgtd-toolbar">
            <SearchField futureGlass value={query} onChange={value => { setQuery(value); setLimit(80); }} ariaLabel="Search tasks" placeholder="Search tasks" />
            <TaskFilterMenu filter={filter} internal={internal} onFilter={value => { setFilter(value); setLimit(80); }} />
          </div>
          <section className="fgtd-collection" aria-label="Task collection">
            <h2 tabIndex={-1} ref={listHeading} className="sr-only">{views.find(option => option.value === view)?.label}</h2>
            {error && !edit && <p role="alert" className="fgtd-error">{error}</p>}
            {view === "today" && !hasFilters && dailyRemaining === 0 && scheduledCompleted > 0 && <div className="fg-surface fgtd-empty">
              <PositiveEmpty heading={emptyHeadings.today} text={emptyDescriptions.today} />
            </div>}
            <AnimatePresence initial={false} mode="popLayout">
            {!total && <motion.div className="fg-surface fgtd-empty" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: .14 }} key={`${view}-${hasFilters}`}>
              {hasFilters ? <PromptEmpty icon={<ClipboardText size={20} />} heading="No matching tasks"
                text="Try adjusting your search or filters." actionLabel="Clear search and filters"
                onAction={() => { setQuery(""); setFilter("all"); setLimit(80); }} /> :
                view === "today" ? <NeutralEmpty icon={<CalendarBlank size={20} />} heading="No tasks scheduled today" text="Tasks due today or overdue will appear here." /> :
                view === "inbox" || view === "all" ? <PromptEmpty icon={<Tray size={20} />} heading={emptyHeadings[view]}
                  text={emptyDescriptions[view]} actionLabel="Add task" onAction={() => openEditor("new")} /> :
                <NeutralEmpty icon={view === "upcoming" ? <CalendarBlank size={20} /> : view === "completed" ? <CheckCircle size={20} /> : <Tray size={20} />}
                  heading={emptyHeadings[view]} text={emptyDescriptions[view]} />}
            </motion.div>}
            </AnimatePresence>
            {total > 0 && filtered.map(group => {
              const rows = group.rows.slice(0, Math.max(0, limit - renderedRows));
              renderedRows += rows.length;
              if (!rows.length) return null;
              return <TaskCollectionGroup key={group.title} title={group.title} count={group.rows.length} rows={rows}
                requests={view === "requests"} hideDate={"hideDate" in group && group.hideDate === true}
                pending={pending} today={today} preview={preview} onEdit={openEditor} onStatus={changeStatus}
                onDate={(task, date) => { if ((date ?? "") !== dateKey(task.dueDate)) void save(task.id, date ? "Task rescheduled" : "Due date removed", () => patch(task, { dueDate: date })); }}
                onProperty={preview ? undefined : task => router.push(`/agent/transactions/${task.transactionId}`)} />;
            })}
            {total > limit && <Button variant="secondary" onClick={() => setLimit(value => value + 80)}>Show more tasks</Button>}
          </section>
        </>}
        </div>
        {detailIsInline && editorOpen ? <aside ref={detailRef} tabIndex={-1} className="fg-surface fgtd-detail" data-fg-form aria-label="Task details">
          <header><h2>Task details</h2><Button type="button" variant="secondary" size="sm" onClick={closeEditor}>Close</Button></header>
          {editor}
        </aside> : hasSupport && <aside className="fgtd-support" aria-label="Related task work">
          {view === "today" && dailyTotal > 0 && <TaskDailyProgress dailyTotal={dailyTotal} scheduledCompleted={scheduledCompleted} dailyRemaining={dailyRemaining} />}
          {nextTasks.length > 0 && <TaskUpcoming nextTasks={nextTasks} preview={preview} onView={() => selectView("upcoming")} openEditor={openEditor} />}
          {pendingRequests.length > 0 && <TaskRequests pendingRequests={pendingRequests} onView={() => selectView("requests")} openEditor={openEditor} />}
        </aside>}
        </div>
      </main>
      {!detailIsInline && <GlassDrawer open={editorOpen} onAfterClose={finishEditorClose} title={isNew ? "Add task" : "Task details"} showUnderline={false} futureGlassForm onClose={closeEditor}>
        {editor}
      </GlassDrawer>}
    </MotionConfig>
  );
}

export function TaskCollectionGroup({ title, count, rows, requests, hideDate, pending, today, onEdit, onStatus, onDate, onProperty, preview }: {
  title: string; count: number; rows: Task[]; requests: boolean; hideDate: boolean;
  pending: ReadonlySet<string>; today: string; preview?: boolean;
  onEdit: (task: Task) => void; onStatus: (task: Task, checked: boolean) => void;
  onDate: (task: Task, date: string | null) => void; onProperty?: (task: Task) => void;
}) {
  return <section className="fg-surface fgtd-group">
                <h3>{title} <span>{count}</span></h3>
                <motion.ul layout>
                  <AnimatePresence initial={false}>
                    {rows.map(task => <motion.li layout key={task.id} exit={{ opacity: 0 }} className="fgtd-row" aria-busy={pending.has(task.id)}>
                      <div className="fgtd-check"><Checkbox checked={task.status === "done"} disabled={pending.has(task.id)} onChange={checked => onStatus(task, checked)} label={<span className="sr-only">{task.status === "done" ? "Reopen " : "Complete "}{task.title}</span>} /></div>
                      <div className="fgtd-row-main">
                        <button type="button" className="fgtd-row-title" onClick={() => onEdit(task)}>{task.title}</button>
                        {task.notes && <p>{task.notes}</p>}
                        {task.progressorNote && <p>{task.progressorNote}</p>}
                        {requests && <div className="fgtd-requester">
                          <AvatarIdentity people={[{ name: task.createdBy.name, image: task.createdBy.image, identityRole: taskIdentityRole(task.createdBy.role ?? ""), role: "Requester" }]} />
                          <span>Requested by {task.createdBy.name}<br />
                            <time dateTime={dateKey(task.createdAt)}>{shortDate(dateKey(task.createdAt))}</time>
                          </span>
                        </div>}
                        {task.transactionId && task.transaction && (preview
                          ? <span className="fgtd-property"><House size={13} /> {task.transaction.propertyAddress}</span>
                          : <Link href={`/agent/transactions/${task.transactionId}`} className="fgtd-property"><House size={13} /> {task.transaction.propertyAddress}</Link>)}
                      </div>
                      <div className="fgtd-meta">
                        {task.isAgentRequest && !requests && <span>Agent request</span>}
                        {task.status === "done" ? <div className="fgtd-history-dates">
                          {task.completedAt && <time dateTime={dateKey(task.completedAt)}>Completed {shortDate(dateKey(task.completedAt))}</time>}
                          {task.dueDate && <time dateTime={dateKey(task.dueDate)}>Due {shortDate(dateKey(task.dueDate))}</time>}
                        </div> : <TaskScheduleMenu today={today} value={dateKey(task.dueDate)}
                          label={`Change due date for ${task.title}`} disabled={pending.has(task.id)}
                          onSave={date => onDate(task, date)}>
                          {hideDate ? "Reschedule" :
                            task.dueDate ? <time dateTime={dateKey(task.dueDate)}>{shortDate(dateKey(task.dueDate))}</time> : "Set date"}
                        </TaskScheduleMenu>}
                        {task.assignedTo?.name && <AvatarIdentity people={[{ name: task.assignedTo.name, role: "Assignee", image: task.assignedTo.image, identityRole: taskIdentityRole(task.assignedTo.role ?? "") }]} />}
                        <Popover preset="menu" placement="bottom-end" width={176} focusFirstOnKeyboardOpen trigger={open => (
                          <button type="button" className="agent-icon-btn agent-icon-btn-md fgtd-row-menu" aria-label={`Actions for ${task.title}`} aria-haspopup="menu" aria-expanded={open}>
                            <DotsThreeVertical size={20} weight="bold" aria-hidden />
                          </button>
                        )}>
                          {close => <>
                            <PopoverMenuItem onClick={() => { close(); onEdit(task); }}>Edit task</PopoverMenuItem>
                            {task.transactionId && task.transaction && onProperty && <PopoverMenuItem onClick={() => { close(); onProperty(task); }}>Open property file</PopoverMenuItem>}
                            <PopoverMenuItem disabled={pending.has(task.id)} onClick={() => { close(); onStatus(task, task.status !== "done"); }}>
                              {task.status === "done" ? "Reopen task" : "Complete task"}
                            </PopoverMenuItem>
                          </>}
                        </Popover>
                      </div>
                    </motion.li>)}
                  </AnimatePresence>
                </motion.ul>
              </section>;
}

export function TaskProgressMeter({ dailyTotal, scheduledCompleted, dailyRemaining }: {
  dailyTotal: number; scheduledCompleted: number; dailyRemaining: number;
}) {
  return (
    <div className="fgtd-day-progress">
    <span><strong><AnimatedNumber value={scheduledCompleted} /></strong> of <AnimatedNumber value={dailyTotal} /> scheduled tasks complete</span>
    <div role="progressbar" aria-label="Scheduled tasks completed today" aria-valuemin={0} aria-valuemax={dailyTotal} aria-valuenow={scheduledCompleted}>
      <ProgressBar percent={100 * scheduledCompleted / dailyTotal} />
    </div>
    <small>{dailyRemaining ? <><AnimatedNumber value={dailyRemaining} /> remaining</> : <span className="fgtd-progress-complete"><CheckCircle size={14} aria-hidden /> Scheduled work complete</span>}</small>
  </div>
  );
}

export function TaskDailyProgress({ dailyTotal, scheduledCompleted, dailyRemaining }: {
  dailyTotal: number; scheduledCompleted: number; dailyRemaining: number;
}) {
  return (
    <section className="fg-surface fgtd-support-card">
            <h3>Today’s progress</h3>
            <TaskProgressMeter dailyTotal={dailyTotal} scheduledCompleted={scheduledCompleted} dailyRemaining={dailyRemaining} />
          </section>
  );
}

export function TaskUpcoming({ nextTasks, onView, openEditor, preview }: {
  nextTasks: Task[]; preview?: boolean; onView: () => void; openEditor: (task: Task) => void;
}) {
  return (
    <section className="fg-surface fgtd-support-card">
            <header><h3>Coming up</h3><button type="button" className="hw-quiet" data-t="coral" onClick={onView}>View upcoming</button></header>
            <ul>{nextTasks.map(task => <li key={task.id} className="fgtd-diary-entry">
              <CalendarDateTile size="sm" dateISO={dateKey(task.dueDate) + "T12:00:00Z"} />
              <div>
                <button className="fgtd-row-title" type="button" onClick={() => openEditor(task)}>{task.title}</button>
                {task.transaction && (preview ? <span className="fgtd-property">{task.transaction.propertyAddress}</span>
                  : <Link className="fgtd-property" href={`/agent/transactions/${task.transactionId}`}>{task.transaction.propertyAddress}</Link>)}
              </div>
            </li>)}</ul>
          </section>
  );
}

export function TaskRequests({ pendingRequests, onView, openEditor }: {
  pendingRequests: Task[]; onView: () => void; openEditor: (task: Task) => void;
}) {
  return (
    <section className="fg-surface fgtd-support-card">
            <header><h3>Outstanding requests</h3><button type="button" className="hw-quiet" onClick={onView}>View requests</button></header>
            <ul>{pendingRequests.map(task => <li key={task.id}><button className="hw-quiet" type="button" onClick={() => openEditor(task)}>{task.title}</button></li>)}</ul>
          </section>
  );
}

export function TaskActivity({ activity }: {
  activity: { key: string; at: string | Date; text: string; actor: Task["createdBy"] | null }[];
}) {
  return (
    <section className="fgtd-activity" aria-label="Task activity">
            <h3>Activity</h3>
            <ol>
              {activity.map(event => <li key={event.key}>
                {event.actor ? <AvatarIdentity people={[{ name: event.actor.name, image: event.actor.image, identityRole: taskIdentityRole(event.actor.role ?? ""), role: "Task creator" }]} /> : <TimelineIcon type="internal_note" size={24} />}
                <span>{event.text}<small><time dateTime={new Date(event.at).toISOString()}>{new Date(event.at).toLocaleString("en-GB", { timeZone: "Europe/London" })}</time></small></span>
              </li>)}
            </ol>
          </section>
  );
}

export function TodoLoading() {
  return <div className="fgtd" aria-label="Loading tasks" aria-busy="true">
    <div className="fgtd-skeleton fgtd-skeleton-navigation" />
    <div className="fgtd-skeleton fgtd-skeleton-toolbar" />
    <div className="fg-surface fgtd-group">{Array.from({ length: 5 }, (_, index) =>
      <div key={index} className="fgtd-skeleton fgtd-skeleton-row" />)}
    </div>
  </div>;
}
