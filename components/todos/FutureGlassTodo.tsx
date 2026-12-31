'use client';

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useDirectBooking } from "@/components/appointments/DirectBooking";
import { outcomeTarget } from "@/app/actions/appointments";
import { createPortal } from "react-dom";
import { useCallback, useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { AnimatePresence, motion, MotionConfig } from "framer-motion";
import { ArrowRight, Info, LinkSimple, Bell, UserPlus, CalendarBlank, CaretDown, CheckCircle, ClipboardText, DotsThreeVertical, House, Tray, Plus } from "@phosphor-icons/react";
import { Modal, ModalBody, ModalHeader, ModalFooter } from "@/components/ui/Modal";
import { useFirstLookAccess } from "@/components/agent/first-look/Access";
import { TodoFirstLook } from "./TodoFirstLook";
import { deleteManualTaskAction, createFutureGlassManualTaskAction, updateFutureGlassManualTaskAction, type CreateManualTaskInput, type UpdateManualTaskData } from "@/app/actions/manual-tasks";
import { Button } from "@/components/arc/button/button";
import { GlassTabs } from "@/app/dev/futureglass/liquid-glass";
import { NeutralEmpty, PositiveEmpty, PromptEmpty } from "@/app/dev/components/align/hub/states";
import { ReviewAddContext } from "@/components/agent/ReviewsSection";
import { ContactAvatar } from "@/components/ui/Avatar";
import { AvatarIdentity } from "@/components/ui/AvatarIdentity";
import { Checkbox } from "@/components/ui/Checkbox";
import { Input } from "@/components/arc/input/input";
import { AccountPrimaryButton } from "@/components/ui/AccountPrimaryButton";
import { AgentTextarea } from "@/components/ui/AgentTextarea";
import { DateField } from "@/components/ui/DateField";
import { GlassDrawer } from "@/components/ui/GlassDrawer";
import { SearchField } from "@/components/ui/SearchField";
import { TopBarActionButton } from "@/components/layout/futureglass/FutureGlassTopBar";
import { useShellFeedback, type FeedbackHandle } from "@/components/layout/futureglass/shell-feedback";
import type { ManualTaskWithRelations } from "@/lib/services/manual-tasks";
import { CollectionChoiceMenu, CollectionFilterChoice, CollectionFilterGroup, CollectionFilterMenu } from "@/components/ui/CollectionMenus";
import { Popover, PopoverMenuItem, Tooltip } from "@/components/ui/Popover";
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

import {taskHistory,handoverTime,type HandoverEvent} from "@/lib/task-handover";
import {TaskHandover,HandoverDue} from "./TaskHandover";
import { HubAgenda } from "@/components/hub/HubAgenda";
import { agendaDestination, agendaGroups, taskOwnership } from "@/lib/hub-agenda";
type Task = ManualTaskWithRelations;
type View = "waiting" | "today" | "inbox" | "upcoming" | "all" | "requests" | "reviews" | "completed";
type Filter = "all" | "mine" | "team" | "property";
type Draft = { title: string; notes: string; progressNote: string; dueDate: string; transactionId: string; request: boolean };
const emptyDraft: Draft = { title: "", notes: "", progressNote: "", dueDate: "", transactionId: "", request: false };
const views: { value: View; label: string }[] = [
  { value: "today", label: "Today" }, { value: "inbox", label: "Inbox" },
  { value: "upcoming", label: "Upcoming" }, { value: "all", label: "All tasks" },
  { value: "requests", label: "Requests" }, {value:"waiting",label:"Waiting on others"}, { value: "reviews", label: "Reviews" },
  { value: "completed", label: "Completed" },
];
const dailyViews = views.slice(0, 4);
const collectionViews = views.slice(4);
const emptyHeadings: Record<View, string> = {
  waiting:"No outstanding handovers", today: "You’re all caught up", inbox: "Your inbox is empty", upcoming: "Nothing scheduled",
  all: "No open tasks", requests: "No requests yet", reviews: "No reviews scheduled", completed: "No completed tasks yet",
};
const emptyDescriptions: Record<View, string> = {
  waiting:"Tasks you hand to someone else appear here.", today: "Nothing else needs your attention today.",
  inbox: "Tasks without a due date appear here.",
  upcoming: "Tasks with future due dates will appear here.",
  all: "New open tasks will appear here.",
  requests: "Incoming requests without a due date appear here.",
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
  readOnly?: boolean;
  hub?:boolean;
  firstUse?:boolean;
  tasks: Task[];
  files: { id: string; propertyAddress: string; photoUrl?: string|null }[];
  viewer?:TaskAssignee;
  viewerId: string;
  internal: boolean;
  canRequest: boolean;
  reviews?: ReactNode;
  reviewCount?: number;
  preview?: boolean;
  previewAssignees?: TaskAssignee[];
  previewRecipients?: TaskAssignee[];
  failPreview?: boolean; nudgePreview?:"failure"|"changed";
  previewInitialView?: View;
  previewToday?: string;
  previewCollectionOnly?: boolean;
  /** A linked sample task may require a separate outcome before it can close. */
  previewOpenRelated?: (task: Task) => boolean;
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

export function FutureGlassTodo({ readOnly=false, hub=false, firstUse, tasks, files, viewerId, viewer, previewRecipients, internal, canRequest, reviews, reviewCount, preview, previewAssignees, failPreview, nudgePreview, previewToday, previewInitialView, previewCollectionOnly, previewOpenRelated }: Props) {
  const feedback = useShellFeedback();
  const video = useDirectBooking(true);
  function openOutcome(task:Task){
    if(preview||!task.id.startsWith("appointment:")||task.status!=="open")return false;
    void outcomeTarget(task.id.slice(12)).then(result=>{
      if(result.value)return video.open(result.value.target,result.value.address,"outcome");
      feedback.notify("Reopen the sale to check this appointment.");
    }).catch(()=>feedback.notify("Couldn’t check the appointment."));
    return true;
  }
  const router = useRouter();
  const [local, setLocal] = useState(() => tasks.filter(task => !task.isReview && !task.isPossible));
  const [view, setView] = useState<View>(preview ? previewInitialView ?? "today" : "today");
  const [filter, setFilter] = useState<Filter>("all");
  const [query, setQuery] = useState("");
  const [edit, setEdit] = useState<Task | "new" | null>(null);
  const [editHandover,setEditHandover]=useState(false);
  const [editorOpen, setEditorOpen] = useState(false);
  const workspaceRef = useRef<HTMLElement>(null);
  const detailRef = useRef<HTMLElement>(null);
  const [wide, setWide] = useState(false);
  const drawerClosing = useRef(false);
  const [browsing, setBrowsing] = useState(false);
  const firstLook = firstUse && !hub && !readOnly && !browsing && !tasks.length && !local.length && view === "today";
  const useInlineStart = useFirstLookAccess() && firstLook;
  const detailIsInline = hub || !!(useInlineStart && edit === "new") || (wide && edit !== null && edit !== "new" && !drawerClosing.current);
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
    if (detailIsInline && editorOpen) {
      if (useInlineStart) detailRef.current?.querySelector<HTMLInputElement>("input")?.focus();
      else detailRef.current?.focus({ preventScroll: true });
    }
  }, [detailIsInline, editorOpen, useInlineStart]);
  const afterExit = useRef<(() => void) | null>(null);
  const editorSaving = useRef(false);
  const finishEditorClose = useCallback(() => {
    drawerClosing.current = false;
    setEdit(null);
    const notify = afterExit.current;
    afterExit.current = null;
    notify?.();
  }, []);
  const initialDraft=useRef(emptyDraft);
  const submissionId=useRef("");
  const [discard,setDiscard]=useState<{run:()=>void}|null>(null);
  const [deleting,setDeleting]=useState<Task|null>(null);
  const [deleteError,setDeleteError]=useState("");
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
  const today = preview && previewToday ? previewToday : toUKDateStr(new Date());
  useEffect(()=>{
    if(hub || preview)return;
    const openReviews=()=>{if(window.location.hash==="#section-reviews")setView("reviews")};
    openReviews();
    window.addEventListener("hashchange",openReviews);
    return ()=>window.removeEventListener("hashchange",openReviews);
  },[hub,preview]);
  useEffect(() => { setLocal(tasks.filter(task => !task.isReview && !task.isPossible)); }, [tasks]);

  const open = local.filter(task => task.status !== "done");
  const done = local.filter(task => task.status === "done");
  const agenda = agendaGroups(local,viewerId,today);
  const {overdue,current:due,finished:finishedToday,completed:scheduledCompleted,remaining:dailyRemaining} = agenda;
  const [finishing,setFinishing]=useState(new Set<string>());
  const latestTasks=useRef(local);
  latestTasks.current=local;
  const [completing,setCompleting] = useState(new Set<string>());
  const {upcoming,inbox,requests}=agenda;
  const me=viewer ?? previewAssignees?.find(person=>person.id===viewerId) ?? {id:viewerId,name:"Me",role:internal?"sales_progressor":"director",image:null};
  const linkedRequest=draft.request && !!draft.transactionId;
  const previewPeople=previewRecipients ?? previewAssignees?.filter(p=>p.id!==viewerId && p.role==="sales_progressor");
  const openedNotice=useRef<string|null>(null);
  useEffect(()=>{
    if(preview || hub)return;
    const id=new URLSearchParams(window.location.search).get("task");
    if(!id || edit || id===openedNotice.current)return;
    const row=tasks.find(t=>t.id===id && !t.isReview && !t.isPossible);
    openedNotice.current=id;
    if(row){setView(row.status==="done"?"completed":"all");openEditor(row)}
    else feedback.error("This task is no longer available.");
  },[tasks,hub,preview,edit]);
  const dailyTotal = dailyRemaining + scheduledCompleted;
  const matches = (task: Task) =>
    (filter === "all" || (filter === "mine" && taskOwnership(task,viewerId)==="mine") ||
      (filter === "team" && taskOwnership(task,viewerId)==="team") || (filter === "property" && !!task.transactionId)) &&
    (!query.trim() || [task.title, task.notes, task.transaction?.propertyAddress, task.assignedTo?.name,task.createdBy.name].some(value => value?.toLowerCase().includes(query.trim().toLowerCase())));

  const dirty = !!edit && (selectedAssignee!==null || JSON.stringify(draft)!==JSON.stringify(initialDraft.current));
  function leaveEditor(run:()=>void){
    if(editorSaving.current)return;
    if(dirty){setDiscard({run});return;}
    run();
  }
  function selectView(next:View){
    leaveEditor(()=>{
      if(edit)closeEditor();
      changeView(next);
    });
  }
  const changeView = useCallback((next: View) => {
    setView(next); setFilter("all");
    setLimit(80);
  }, []);


  function openEditor(task: Task | "new") {
    if(task!=="new"&&openOutcome(task))return;
    if (editorSaving.current || (task==="new" && readOnly)) return;
    if (preview && task !== "new" && previewOpenRelated?.(task)) return;
    if(task!=="new" && operations.current.has(task.id)){feedback.notify("Wait for this task to finish saving.");return;}
    if(edit && task!=="new" && edit!=="new" && edit.id===task.id){detailRef.current?.focus();return;}
    leaveEditor(()=>beginEdit(task));
  }
  function beginEdit(task:Task|"new"){
    if(task==="new")submissionId.current=crypto.randomUUID();
    setError("");
    setSelectedAssignee(null);
    setShowAssignees(false);
    initialDraft.current=task === "new" ? {...emptyDraft,dueDate:hub?today:""} : {
      title: task.title, notes: task.notes ?? "", progressNote: task.progressorNote ?? "", dueDate: dateKey(task.dueDate),
      transactionId: task.transactionId ?? "", request: task.isAgentRequest,
    };
    setDraft(initialDraft.current);
    setEditHandover(false);
    setEdit(task);
    setEditorOpen(true);
  }

  async function save(key: string, success: string, operation: () => Promise<Task>, after?: (handle: FeedbackHandle, result:Task) => void, closeOnSubmit = false, failure?: {message:string; retry:()=>void}) {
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
      if (key === "new" && firstLook) {
        const date = dateKey(result.dueDate);
        setBrowsing(true);
        changeView(taskOwnership(result, viewerId) === "waiting" ? "waiting"
          : !date ? "inbox" : date > today ? "upcoming" : "today");
      }
      setLocal(previous => previous.some(task => task.id === result.id)
        ? previous.map(task => task.id === result.id ? { ...task, ...result } : task)
        : [result, ...previous]);
      if (exited) await exited;
      handle.succeed(success);
      after?.(handle,result);
    } catch {
      if (closeOnSubmit) {
        await exited;
        if(edit==="new" && draft.request)setSelectedAssignee(null);
        setEdit(edit);
        setEditorOpen(true);
      }
      const message=failure?.message ?? (key==="new" && draft.request?"Couldn’t send request":key==="new"?"Couldn’t add task":"Couldn’t save changes");
      if(closeOnSubmit)setError(message+". Review the details and try again.");
      handle.fail(message, undefined, [
        ...(failure?[{label:"Retry",run:()=>{handle.remove();failure.retry()}}]:[]),
        { label: "Dismiss", run: () => handle.remove() }
      ]);
    } finally {
      if (closeOnSubmit) editorSaving.current = false;
      operations.current.delete(key);
      setPending(new Set(operations.current));
    }
  }

  function changeStatus(task: Task, checked: boolean) {
    if(openOutcome(task))return;
    if (preview && previewOpenRelated?.(task)) return;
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
    if (!preview) return updateFutureGlassManualTaskAction(task.id, update, task.updatedAt && new Date(task.updatedAt).toISOString(),task.restoreDateKey);
    const changes:HandoverEvent[]=[];
    const at=new Date();
    if(update.assignedToId)changes.push({kind:selectedAssignee?.id===viewerId?"returned":"assigned",actor:me,to:selectedAssignee,at});
    if(update.progressorNote!==undefined)changes.push({kind:update.progressorNote?"progress":"cleared",actor:me,at});
    if(update.status)changes.push({kind:update.status==="done"?"completed":"reopened",actor:me,at});
    return simulate({
      ...task, ...update,handovers:[...changes,...task.handovers??[]],
      assignedTo: update.assignedToId ? selectedAssignee ?? task.assignedTo : task.assignedTo,
      ...(update.assignedToId?{routingIssue:false,isAgentRequest:false}:{}),
      dueDate: update.dueDate === undefined ? task.dueDate : update.dueDate ? new Date(update.dueDate) : null,
      progressorNoteAt: update.progressorNote === undefined ? task.progressorNoteAt : update.progressorNote ? at : null,
      completedAt: update.status === undefined ? task.completedAt : update.status === "done" ? at : null,
    });
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    if (!editorOpen || !edit || !draft.title.trim() || oversight || (issue && !selectedAssignee)) return;
    if(edit!=="new"){
      const live=latestTasks.current.find(t=>t.id===edit.id);
      if(!live || live.status!==edit.status || (live.updatedAt && edit.updatedAt && +new Date(live.updatedAt)!==+new Date(edit.updatedAt))){
        setError("This task changed. Close and reopen it before saving.");return;
      }
    }
    if(draft.dueDate && draft.dueDate<today && (edit==="new" || draft.dueDate!==dateKey(edit.dueDate))){
      setError("Choose today or a later date.");return;
    }
    if (draft.request && edit==="new" && !selectedAssignee)return;
    if (edit !== "new") {
      const update: UpdateManualTaskData = draft.dueDate===dateKey(edit.dueDate)?{}:{dueDate:draft.dueDate||null};
      if (taskOwnership(edit,viewerId)==="mine" && draft.progressNote.trim() !== (edit.progressorNote ?? "")) update.progressorNote = draft.progressNote.trim() || null;
      if (edit.createdBy.id === viewerId) { update.title = draft.title.trim(); update.notes = draft.notes.trim() || null; }
      if (selectedAssignee && (edit.routingIssue || selectedAssignee.id !== edit.assignedTo?.id)) update.assignedToId = selectedAssignee.id;
      void save(edit.id, update.assignedToId ? "Task assigned" : "Task updated", () => patch(edit, update), undefined, true);
      return;
    }
    const input: CreateManualTaskInput = {
      submissionId:submissionId.current,
      title: draft.title.trim(), notes: draft.notes.trim() || undefined,
      assignedToId: selectedAssignee?.id,
      dueDate: draft.dueDate || undefined, transactionId: draft.transactionId || undefined,
      isAgentRequest: !firstLook && canRequest && draft.request, isInternalSelfAssigned: internal,
    };
    const sent=selectedAssignee && selectedAssignee.id!==viewerId;
    void save("new", sent?(draft.request?"Sent to ":"Assigned to ")+selectedAssignee.name:"Task added", () => {
      if (!preview) return createFutureGlassManualTaskAction(input);
      const file = files.find(item => item.id === draft.transactionId);
      return simulate({
        id: crypto.randomUUID(), title: input.title, notes: input.notes ?? null, status: "open",
        handovers:sent?[{kind:"assigned",actor:me,to:selectedAssignee,at:new Date()}]:[],
        createdBy: me, transactionId: input.transactionId ?? null, isInternalSelfAssigned: internal,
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
    title: shortDate(date)+(date.slice(0,4)===today.slice(0,4)?"":" "+date.slice(0,4)), rows: schedule.get(date) ?? [], hideDate: true,
  })) : view==="waiting"?[
    {title:"Needs reassignment",rows:agenda.unrouted},{title:"Waiting on others",rows:agenda.delegated}
  ] : [{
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
  const canEditText = !readOnly && (isNew || (!!edit && edit.createdBy.id === viewerId));
  const activity=edit && edit!=="new"?taskHistory(edit):[];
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
  const existing=edit && edit!=="new"?edit:null;
  const issue=!!existing?.routingIssue;
  const oversight=readOnly || !!existing && taskOwnership(existing,viewerId)==="team";
  const displayedAssignee=selectedAssignee ?? (existing?existing.assignedTo ?? (existing.isAgentRequest || issue?null:existing.createdBy):me);
  const showRequest=isNew && draft.request;
  const recipient=showRequest?selectedAssignee:displayedAssignee;
  const destination=agendaDestination(draft.dueDate,today,draft.request && !issue);
  const delegated=canEditText && recipient && recipient.id!==viewerId && existing?.status!=="done";
  const canChange=canEditText && existing?.status!=="done" && (showRequest?!!selectedAssignee && !linkedRequest:
    !!(draft.transactionId || issue) && (!draft.request || issue));
  const [TipIcon,tipTitle,tipDetail]=delegated
    ? [Bell,"Waiting on others","You’ll be notified when it’s done."] as const
    : showRequest
      ? [UserPlus,"Send a request",linkedRequest?"It follows the file’s progressor.":"Choose a progressor to take it."] as const
      : isNew && !draft.transactionId
        ? [LinkSimple,"Assign to a colleague","Link a property first."] as const
        : canChange
          ? [UserPlus,"Hand this task over","Select a colleague with file access."] as const
          : [CheckCircle,"Task owner","The assignee marks it complete."] as const;
  const assignmentHelp=<span className="fgtd-owner-tip">
    <span aria-hidden="true"><TipIcon size={16} weight="bold"/></span>
    <span><strong>{tipTitle}</strong>{tipDetail}</span>
  </span>;
  const showHandover=!readOnly && existing && !editHandover && existing.createdBy.id===viewerId &&
    (taskOwnership(existing,viewerId)==="waiting" || (existing.status==="done" && existing.handovers?.some(e=>e.kind==="completed")));
  const editor = showHandover && existing ? <TaskHandover key={existing.id+existing.assignedTo?.id} task={existing} viewer={viewerId}
    preview={preview} fail={nudgePreview==="failure"} changed={nudgePreview==="changed" && existing.assignedTo?.id==="other"}
    onRefresh={()=>{
      if(preview){
        const sam={id:"sam",name:"Sam Lee",role:"sales_progressor"};
        const changed:Task={...existing,assignedTo:sam,handovers:[{kind:"assigned",actor:existing.createdBy,to:sam,at:new Date()},...existing.handovers??[]]};
        setLocal(rows=>rows.map(t=>t.id===changed.id?changed:t));
        setEdit(changed);
      }else{closeEditor();router.refresh()}
    }}
    onEdit={()=>setEditHandover(true)} onUpdate={next=>{
      setLocal(rows=>rows.map(t=>t.id===next.id?next:t));
      setEdit(current=>current && current!=="new" && current.id===next.id?next:current);
    }}>
      {existing.transactionId && existing.transaction && !preview && <Link className="hw-quiet" href={`/agent/transactions/${existing.transactionId}`}>Open property file</Link>}
      <TaskActivity activity={activity}/>
    </TaskHandover> : edit && <form noValidate onSubmit={submit} className="fgtd-form" onKeyDown={event=>{if(hub && !event.defaultPrevented && event.key==="Escape")closeEditor()}}>
          {!isNew && <div className="fgtd-editor-meta"><strong>{edit.status === "done" ? "Completed" : "Open task"}</strong>
            {edit.dueDate && <time dateTime={dateKey(edit.dueDate)}>Due {shortDate(dateKey(edit.dueDate))}</time>}
          </div>}
          <Input label="Task title" className="agent-input" value={draft.title} readOnly={!canEditText} onChange={event => setDraft({ ...draft, title: event.target.value })} required />
          <label>Notes<AgentTextarea rows={3} resizable value={draft.notes} readOnly={!canEditText} onChange={event => setDraft({ ...draft, notes: event.target.value })} /></label>
          {!isNew && <label>Progress update<AgentTextarea readOnly={oversight || !!existing && taskOwnership(existing,viewerId)!=="mine"} rows={3} resizable value={draft.progressNote} onChange={event => setDraft({ ...draft, progressNote: event.target.value })} /></label>}
          {!oversight && <div className="fgtd-schedule-fields">
            <div className="fgtd-schedule-row">
              <label>Due date<DateField className="agent-input" min={today} value={draft.dueDate} onChange={event => setDraft({ ...draft, dueDate: event.target.value })} /></label>
              {isNew && files.length > 0 && <fieldset>
                <legend>Link a property</legend>
                <TaskPropertyPicker files={files} value={draft.transactionId} onChange={transactionId => { setSelectedAssignee(null); setShowAssignees(false); setDraft({ ...draft, transactionId }); }} />
              </fieldset>}
            </div>
          </div>}
          {!isNew && !(preview && (hub || previewOpenRelated)) && edit.transactionId && edit.transaction && <Link className="hw-quiet" href={`/agent/transactions/${edit.transactionId}`}>Open {edit.transaction.propertyAddress}</Link>}
          {isNew && !firstLook && canRequest && <Checkbox checked={draft.request} onChange={request=>{
            setSelectedAssignee(null);setShowAssignees(false);setDraft({...draft,request});
          }} label="Send to your progressor"/>}
          <section className="fgtd-editor-assignee" aria-label="Assignment">
            <div className="fgtd-assignment">
              <span className="fgtd-assignment-label">
                {showRequest?"Send to":issue && !selectedAssignee?"Needs reassignment":"Assigned to"}
                <Tooltip neutral triggerLabel="How assignment works" content={assignmentHelp}><Info size={15}/></Tooltip>
              </span>
              {recipient && <div className="fgtd-assignment-selection" aria-live="polite" aria-atomic="true">
                <ContactAvatar shimmer contact={recipient} size={30} image={recipient.image}
                  identityRole={taskIdentityRole(recipient.role??"")}/>
                <div className="fgtd-route">
                  <span><strong>{recipient.id===viewerId?"Me":recipient.name}</strong>
                    {!oversight && existing?.status!=="done" && <><ArrowRight size={13} aria-hidden/><span className="sr-only"> goes to </span>
                      <span className="fgtd-destination" key={destination}>{destination}</span></>}
                  </span>
                  {delegated && <small>You <ArrowRight size={12} aria-hidden/><span className="sr-only"> can track it in </span> Waiting on others</small>}
                </div>
              </div>}
              {!recipient && !showRequest && <span className="task-routing-hint">{existing?.status==="done"?"Finisher not recorded":"No available recipient"}</span>}
              {!oversight && <div className="fgtd-form-actions">
                {useInlineStart && <Button type="button" variant="ghost" size="sm" disabled={savingEditor} onClick={requestClose}>Cancel</Button>}
                {canChange && <Button type="button" variant="secondary" size="sm" aria-expanded={showAssignees}
                  onClick={()=>setShowAssignees(!showAssignees)}>{showAssignees?"Done":"Change"}</Button>}
                <AccountPrimaryButton size="sm" type="submit" disabled={savingEditor || !draft.title.trim() || ((showRequest || issue) && !selectedAssignee)}>
                  {showRequest?"Send request":isNew ? "Add task" : "Save changes"}
                </AccountPrimaryButton>
              </div>}
            </div>
            {showRequest && (!selectedAssignee || showAssignees) && <TaskAssigneePicker request
              key={"request-"+draft.transactionId} transactionId={draft.transactionId} value={selectedAssignee?.id??""}
              preview={preview?(linkedRequest?previewPeople?.slice(0,1):previewPeople)??[]:undefined}
              onChange={person=>{setSelectedAssignee(person);setShowAssignees(false)}}/>}
            {!showRequest && showAssignees && <TaskAssigneePicker key={draft.transactionId} transactionId={draft.transactionId}
              value={displayedAssignee?.id??""} preview={preview?(previewAssignees??[me]).filter(person=>draft.transactionId || person.id===viewerId):undefined}
              onChange={person=>{setSelectedAssignee(person);setShowAssignees(false)}}/>}
            {issue && !selectedAssignee && <p className="task-routing-hint">Choose yourself or an eligible colleague.</p>}
            {showRequest && linkedRequest && selectedAssignee && <p className="task-routing-hint">This request follows the property if its progressor changes.</p>}
          </section>
          {error && <p className="fgtd-error" role="alert">{error}</p>}
          {!isNew && <TaskActivity activity={activity} />}
        </form>;

  // Retry only an explicit status/date patch. Never replay a task creation.
  function changeAgendaTask(task:Task, update:{dueDate:string|null}|{status:"done"|"open"}, undoing=false){
    const key=task.id;
    if(operations.current.has(key))return;
    const current=latestTasks.current.find(row=>row.id===key);
    if(!current || (current.updatedAt && task.updatedAt && +new Date(current.updatedAt)!==+new Date(task.updatedAt)) ||
      current.status!==task.status || dateKey(current.dueDate)!==dateKey(task.dueDate)){
      feedback.error("Task changed. Review it before trying again.");
      return;
    }
    const schedule="dueDate" in update;
    const complete=!schedule && update.status==="done";
    const tomorrow=new Date(today+"T12:00:00Z");
    tomorrow.setUTCDate(tomorrow.getUTCDate()+1);
    const destination=!schedule ? "" : !update.dueDate ? (current.isAgentRequest?"Requests":"Inbox")
      : update.dueDate===today?"today":update.dueDate===dateKey(tomorrow)?"tomorrow":shortDate(update.dueDate);
    const success=undoing?(schedule?"Previous date restored":"Task reopened"):schedule?"Moved to "+destination:"To-do completed";
    const message=undoing?(schedule?"Couldn’t restore date":"Couldn’t reopen task"):schedule?"Couldn’t move task":"Couldn’t complete task";
    if(complete)setCompleting(prev=>new Set(prev).add(key));
    void save(key,success,async()=>{
      const result=await patch(undoing?{...current,restoreDateKey:task.restoreDateKey}:current,update);
      if(complete && !window.matchMedia("(prefers-reduced-motion: reduce)").matches &&
        !document.documentElement.matches('[data-rm="1"],[data-hw-motion="reduced"]')){
        setFinishing(prev=>new Set(prev).add(key));
        await new Promise(resolve=>setTimeout(resolve,520));
      }
      return result;
    },undoing?undefined:(pill,result)=>{
      pill.patch({onUndoTimeout:pill.remove,actions:[{label:"Undo",run:()=>{
        pill.remove();
        changeAgendaTask(result,schedule?{dueDate:dateKey(current.dueDate)||null}:{status:"open"},true);
      }}]});
    },false,{message,retry:()=>changeAgendaTask(current,update,undoing)}).finally(()=>{
      if(complete){
        setCompleting(prev=>{const next=new Set(prev);next.delete(key);return next});
        setFinishing(prev=>{const next=new Set(prev);next.delete(key);return next});
      }
    });
  }

  function requestClose(){ leaveEditor(closeEditor); }
  useEffect(()=>{
    if(!detailIsInline || hub || !editorOpen || deleting || discard)return;
    function escape(event:KeyboardEvent){
      if(event.key==="Escape" && !event.defaultPrevented && !document.querySelector('[aria-modal="true"], [aria-expanded="true"].fgtd-row-menu'))requestClose();
    }
    window.addEventListener("keydown",escape);
    return ()=>window.removeEventListener("keydown",escape);
  });
  async function removeTask(task:Task){
    if(operations.current.has(task.id))return;
    operations.current.add(task.id);
    setPending(new Set(operations.current));
    setDeleteError("");
    try{
      if(preview)await simulate(task);
      else await deleteManualTaskAction(task.id,task.updatedAt && new Date(task.updatedAt).toISOString());
      setLocal(rows=>rows.filter(row=>row.id!==task.id));
      if(edit && edit!=="new" && edit.id===task.id)finishEditorClose();
      setDeleting(null);
      feedback.publish({kind:"success",title:"Task deleted",channel:"todo"});
      requestAnimationFrame(()=>listHeading.current?.focus({preventScroll:true}));
    }catch{setDeleteError("Couldn’t delete the task. Refresh to check for changes or try again.")}
    finally{operations.current.delete(task.id);setPending(new Set(operations.current))}
  }

  if(hub && readOnly)return null;
  if(hub) return <>{video.drawer}<HubAgenda viewerId={viewerId} groups={agenda} today={today} first={firstUse!==false && !local.length} editor={editorOpen?editor:null}
    onEdit={openEditor} onClose={closeEditor} preview={preview} pending={pending} completing={completing} finishing={finishing}
    onDate={(task,date)=>changeAgendaTask(task,{dueDate:date})}
    onComplete={task=>{ if (!openOutcome(task)&&!(preview && previewOpenRelated?.(task))) changeAgendaTask(task,{status:"done"}); }}/></>;

  function withRowChange(task:Task,run:()=>void){
    if(edit && edit!=="new" && edit.id===task.id)leaveEditor(()=>{closeEditor();run()});
    else run();
  }
  const actionLabel = view === "reviews" && reviews ? "Add review" : "Add task";
  const handlePrimaryAction = () => view === "reviews" && reviews ? setReviewOpen(true) : openEditor("new");
  const action = actionSlot
    ? <TopBarActionButton label={actionLabel} Icon={Plus} iconSize={16} iconWeight="regular" onAction={handlePrimaryAction} />
    : <Button variant="primary" size="md" aria-label={actionLabel} onClick={handlePrimaryAction}><Plus size={16} />{actionLabel}</Button>;
  return (
    <MotionConfig reducedMotion="user">
      {video.drawer}
      <main ref={workspaceRef} className="fgtd" data-appearance="futureglass" data-first-task={firstUse && !firstLook && local.length>0 || undefined}>
        {firstLook ? <TodoFirstLook
          editor={useInlineStart && editorOpen && edit === "new" ? (
            <aside className="est-inline" data-fg-form ref={detailRef} tabIndex={-1} aria-label="Your first task">
              <h2>Your first task</h2>{editor}

            </aside>
          ) : undefined}
          onAdd={handlePrimaryAction}
          onBrowse={() => leaveEditor(() => { if (edit) closeEditor(); setBrowsing(true); changeView("all"); })} /> : <>
        <div className="fgtd-navigation">
          <TaskViewTabs view={view} selectView={selectView} wide={wide} />
          <TaskCollectionsMenu view={view} selectView={selectView} reviewCount={reviewCount} />
          {!readOnly && (actionSlot ? createPortal(action, actionSlot) : action)}
        </div>
        <div className="fgtd-workspace" data-support={hasSupport || detailIsInline}>
        <div className="fgtd-main">
        {view === "today" && <header className="fgtd-day">
          <div><h2>Today</h2><time dateTime={today}>{new Intl.DateTimeFormat("en-GB", { weekday: "long", day: "numeric", month: "long", timeZone: "Europe/London" }).format(new Date(today))}</time></div>

        </header>}
        {view === "reviews" ?  <section className="fgtd-reviews"><ReviewAddContext.Provider value={{ open: reviewOpen, setOpen: setReviewOpen }}>{reviews ?? <div className="fg-surface fgtd-empty"><NeutralEmpty icon={<CalendarBlank size={20} />} heading="No reviews scheduled" text={emptyDescriptions.reviews} /></div>}</ReviewAddContext.Provider></section> : <>
          <div className="fgtd-toolbar">
            <SearchField futureGlass value={query} onChange={value => { setQuery(value); setLimit(80); }} ariaLabel="Search tasks" placeholder="Search tasks" />
            <TaskFilterMenu filter={filter} internal={internal} onFilter={value => { if(value==="team")leaveEditor(()=>{if(edit)closeEditor();setView("all");setFilter(value);setLimit(80)}); else {setFilter(value);setLimit(80)} }} />
          </div>
          {view==="requests" && requests.length>0 && <p className="fgtd-request-help">Only undated requests appear here. Dated requests are in Today or Upcoming.</p>}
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
                !readOnly && (view === "inbox" || view === "all") ? <PromptEmpty icon={<Tray size={20} />} heading={emptyHeadings[view]}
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
                viewerId={viewerId} readOnly={readOnly} pending={pending} today={today} preview={preview} onEdit={openEditor}
                onDelete={task=>{setDeleteError("");setDeleting(task)}}
                onStatus={(task,checked)=>withRowChange(task,()=>changeStatus(task,checked))}
                onDate={(task,date)=>withRowChange(task,()=>void save(task.id,date?"Task rescheduled":"Due date removed",()=>patch(task,{dueDate:date})))}
                onProperty={preview ? undefined : task => router.push(`/agent/transactions/${task.transactionId}`)} />;
            })}
            {total > limit && <Button variant="secondary" onClick={() => setLimit(value => value + 80)}>Show more tasks</Button>}
          </section>
        </>}
        </div>
        {detailIsInline && editorOpen ? <aside ref={detailRef} tabIndex={-1} className="fg-surface fgtd-detail" data-fg-form aria-label="Task details">
          <header><h2>Task details</h2><Button type="button" variant="secondary" size="sm" onClick={requestClose}>Close</Button></header>
          {editor}
        </aside> : hasSupport && <aside className="fgtd-support" aria-label="Related task work">
          {view === "today" && dailyTotal > 0 && <TaskDailyProgress dailyTotal={dailyTotal} scheduledCompleted={scheduledCompleted} dailyRemaining={dailyRemaining} />}
          {nextTasks.length > 0 && <TaskUpcoming nextTasks={nextTasks} preview={preview} onView={() => selectView("upcoming")} openEditor={openEditor} />}
          {pendingRequests.length > 0 && <TaskRequests pendingRequests={pendingRequests} onView={() => selectView("requests")} openEditor={openEditor} />}
        </aside>}
        </div>
        </>}
      </main>
      {!detailIsInline && <GlassDrawer open={editorOpen} onAfterClose={finishEditorClose} title={isNew ? "Add task" : "Task details"} showUnderline={false} futureGlassForm onClose={requestClose}>
        {editor}
      </GlassDrawer>}
      {discard && <Modal open size="sm" ariaLabel="Discard changes?" onClose={()=>setDiscard(null)}>
        <ModalHeader><strong>Discard unsaved changes?</strong></ModalHeader>
        <ModalFooter><Button variant="ghost" onClick={()=>setDiscard(null)}>Keep editing</Button>
          <AccountPrimaryButton onClick={()=>{setDiscard(null);discard.run()}}>Discard changes</AccountPrimaryButton></ModalFooter>
      </Modal>}
      {deleting && <Modal open size="sm" ariaLabel="Delete task?" onClose={()=>{if(!pending.has(deleting.id))setDeleting(null)}}>
        <ModalHeader><strong>Delete task?</strong></ModalHeader>
        <ModalBody><p className="fgtd-delete-copy">“{deleting.title}” will be removed for everyone. This can’t be undone.</p>
          {deleteError && <p role="alert" className="fgtd-error">{deleteError}</p>}</ModalBody>
        <ModalFooter><Button variant="ghost" disabled={pending.has(deleting.id)} onClick={()=>setDeleting(null)}>Cancel</Button>
          <Button variant="danger" disabled={pending.has(deleting.id)} onClick={()=>void removeTask(deleting)}>Delete task</Button></ModalFooter>
      </Modal>}
    </MotionConfig>
  );
}

export function TaskCollectionGroup({ viewerId, readOnly=false, onDelete, title, count, rows, requests, hideDate, pending, today, onEdit, onStatus, onDate, onProperty, preview }: {
  readOnly?:boolean; onDelete?:(task:Task)=>void; viewerId?:string; title: string; count: number; rows: Task[]; requests: boolean; hideDate: boolean;
  pending: ReadonlySet<string>; today: string; preview?: boolean;
  onEdit: (task: Task) => void; onStatus: (task: Task, checked: boolean) => void;
  onDate: (task: Task, date: string | null) => void; onProperty?: (task: Task) => void;
}) {
  return <section className="fg-surface fgtd-group">
                <h3>{title} <span>{count}</span></h3>
                <motion.ul layout>
                  <AnimatePresence initial={false}>
                    {rows.map(task => <motion.li layout key={task.id} exit={{ opacity: 0 }} className="fgtd-row" aria-busy={pending.has(task.id)}>
                      <div className="fgtd-check"><Checkbox checked={task.status === "done"} disabled={readOnly || pending.has(task.id) || (!!viewerId && taskOwnership(task,viewerId)!=="mine")} onChange={checked => onStatus(task, checked)} label={<span className="sr-only">{task.status === "done" ? "Reopen " : "Complete "}{task.title}</span>} /></div>
                      <div className="fgtd-row-main">
                        <button type="button" className="fgtd-row-title" onClick={() => onEdit(task)}>{task.title}</button>
                        {task.notes && <p>{task.notes}</p>}
                        {task.progressorNote && <p>{task.progressorNote}</p>}
                        {(requests || (viewerId && task.createdBy.id!==viewerId)) && <div className="fgtd-requester">
                          <AvatarIdentity shimmer people={[{ name: task.createdBy.name, image: task.createdBy.image, identityRole: taskIdentityRole(task.createdBy.role ?? ""), role: task.isAgentRequest?"Requester":"Created by" }]} />
                          <span>From {task.createdBy.name}<br />
                            <time dateTime={dateKey(task.createdAt)}>{shortDate(dateKey(task.createdAt))}</time>
                          </span>
                        </div>}
                        {task.transactionId && task.transaction && (preview
                          ? <span className="fgtd-property"><House size={13} /> {task.transaction.propertyAddress}</span>
                          : <Link href={`/agent/transactions/${task.transactionId}`} className="fgtd-property"><House size={13} /> {task.transaction.propertyAddress}</Link>)}
                      </div>
                      <div className="fgtd-meta">
                        {task.routingIssue && <span>Needs reassignment</span>}
                        {task.isAgentRequest && !requests && <span>Agent request</span>}
                        {task.status === "done" ? <div className="fgtd-history-dates">
                          {task.completedAt && <time dateTime={dateKey(task.completedAt)}>Completed {shortDate(dateKey(task.completedAt))}</time>}
                          {task.dueDate && <time dateTime={dateKey(task.dueDate)}>Due {shortDate(dateKey(task.dueDate))}</time>}
                        </div> : readOnly || (viewerId && taskOwnership(task,viewerId)!=="mine") ? <HandoverDue task={task} today={today}/> : <TaskScheduleMenu today={today} value={dateKey(task.dueDate)}
                          label={`Change due date for ${task.title}`} disabled={pending.has(task.id)}
                          onSave={date => onDate(task, date)}>
                          {hideDate ? "Reschedule" :
                            task.dueDate ? <time dateTime={dateKey(task.dueDate)}>{shortDate(dateKey(task.dueDate))}</time> : "Set date"}
                        </TaskScheduleMenu>}
                        {task.assignedTo?.name && <AvatarIdentity shimmer people={[{ name: task.assignedTo.name, role: "Assignee", image: task.assignedTo.image, identityRole: taskIdentityRole(task.assignedTo.role ?? "") }]} />}
                        <Popover preset="menu" placement="bottom-end" width={176} focusFirstOnKeyboardOpen trigger={open => (
                          <button type="button" className="agent-icon-btn agent-icon-btn-md fgtd-row-menu" aria-label={`Actions for ${task.title}`} aria-haspopup="menu" aria-expanded={open}>
                            <DotsThreeVertical size={20} weight="bold" aria-hidden />
                          </button>
                        )}>
                          {close => <>
                            <PopoverMenuItem onClick={() => { close(); onEdit(task); }}>{readOnly || viewerId && ["waiting","team"].includes(taskOwnership(task,viewerId))?"View task":"Edit task"}</PopoverMenuItem>
                            {task.transactionId && task.transaction && onProperty && <PopoverMenuItem onClick={() => { close(); onProperty(task); }}>Open property file</PopoverMenuItem>}
                            {!readOnly && (!viewerId || taskOwnership(task,viewerId)==="mine") && <PopoverMenuItem disabled={pending.has(task.id)} onClick={() => { close(); onStatus(task, task.status !== "done"); }}>
                              {task.status === "done" ? "Reopen task" : "Complete task"}
                            </PopoverMenuItem>}
                            {!readOnly && onDelete && task.createdBy.id===viewerId && <PopoverMenuItem disabled={pending.has(task.id)} onClick={()=>{close();onDelete(task)}}>Delete task</PopoverMenuItem>}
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
                <button className="fgtd-row-title" type="button" onClick={() => openEditor(task)}><ContactAvatar shimmer contact={task.createdBy} size={22} image={task.createdBy.image} identityRole={taskIdentityRole(task.createdBy.role??"")}/>{task.title}</button>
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
            <ul>{pendingRequests.map(task => <li key={task.id}><button className="hw-quiet" type="button" onClick={() => openEditor(task)}><ContactAvatar shimmer contact={task.createdBy} size={22} image={task.createdBy.image} identityRole={taskIdentityRole(task.createdBy.role??"")}/>{task.title}</button></li>)}</ul>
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
                {event.actor ? <AvatarIdentity shimmer people={[{ name: event.actor.name, image: event.actor.image, identityRole: taskIdentityRole(event.actor.role ?? ""), role: event.key==="created"?"Task creator":"Task activity" }]} /> : <TimelineIcon type="internal_note" size={24} />}
                <span>{event.text}<small><time dateTime={new Date(event.at).toISOString()}>{handoverTime(event.at)}</time></small></span>
              </li>)}
            </ol>
          </section>
  );
}

export function TodoLoading() {
  return <div className="fgtd" aria-label="Loading tasks" aria-busy="true">
    <div className="fgtd-skeleton fgtd-skeleton-navigation" />
    <div className="fgtd-skeleton fgtd-skeleton-toolbar" />
    <div className="fgtd-workspace" data-support="true"><div className="fg-surface fgtd-group">{Array.from({ length: 5 }, (_, index) =>
      <div key={index} className="fgtd-skeleton fgtd-skeleton-row" />)}
    </div>
    <div className="fgtd-support fgtd-loading-support" aria-hidden="true">
      <div className="fgtd-skeleton"/><div className="fgtd-skeleton"/>
    </div></div>
  </div>;
}
