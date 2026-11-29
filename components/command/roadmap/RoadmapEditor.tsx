"use client";

import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  X,
  Plus,
  Trash2,
  Flag,
  Check,
  Link2,
  Archive,
  ArchiveRestore,
  AlertCircle,
} from "lucide-react";
import {
  CATEGORIES,
  PRIORITIES,
  STATUSES,
  CATEGORY_LABEL,
  PRIORITY_LABEL,
  STATUS_LABEL,
  COMMAND_HREF_SUGGESTIONS,
  inputCls,
  labelCls,
  dateCls,
  btnPrimary,
  btnSecondary,
  toDateInput,
  fmtDateShort,
  StatusChip,
  type InitiativeVM,
  type SubtaskVM,
  type DependencyVM,
  type ObjectiveLinkVM,
  type MetricOption,
  type ObjectiveOption,
  type Category,
  type Priority,
  type Status,
} from "./shared";
import {
  saveInitiative,
  archiveInitiativeAction,
  addSubtaskAction,
  updateSubtaskAction,
  removeSubtaskAction,
  addDependencyAction,
  removeDependencyAction,
  linkObjectiveAction,
  unlinkObjectiveAction,
} from "@/app/command/(protected)/roadmap/actions";

const DONE_LIKE: Status[] = ["done", "cancelled"];

export function RoadmapEditor({
  initiative,
  allInitiatives,
  metricOptions,
  objectiveOptions,
  onClose,
}: {
  initiative: InitiativeVM | null;
  allInitiatives: Array<{ id: string; title: string; status: Status }>;
  metricOptions: MetricOption[];
  objectiveOptions: ObjectiveOption[];
  onClose: () => void;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  const [currentId, setCurrentId] = useState<string | null>(initiative?.id ?? null);

  // Core form fields.
  const [title, setTitle] = useState(initiative?.title ?? "");
  const [description, setDescription] = useState(initiative?.description ?? "");
  const [category, setCategory] = useState<Category>(initiative?.category ?? "product");
  const [priority, setPriority] = useState<Priority>(initiative?.priority ?? "medium");
  const [status, setStatus] = useState<Status>(initiative?.status ?? "planned");
  const [startDate, setStartDate] = useState(toDateInput(initiative?.startDate ?? null));
  const [targetDate, setTargetDate] = useState(toDateInput(initiative?.targetDate ?? null));
  const [successCriteria, setSuccessCriteria] = useState(initiative?.successCriteria ?? "");
  const [notes, setNotes] = useState(initiative?.notes ?? "");
  const [linkedHref, setLinkedHref] = useState(initiative?.linkedCommandHref ?? "");

  // Progress mode.
  const [metricKey, setMetricKey] = useState(initiative?.metricKey ?? "");
  const [metricBaseline, setMetricBaseline] = useState(
    initiative?.metricBaseline != null ? String(initiative.metricBaseline) : "",
  );
  const [metricTarget, setMetricTarget] = useState(
    initiative?.metricTarget != null ? String(initiative.metricTarget) : "",
  );
  const [progressPct, setProgressPct] = useState(initiative?.progressPct ?? 0);

  // Child collections (authoritative local copy; page refreshes alongside).
  const [subtasks, setSubtasks] = useState<SubtaskVM[]>(initiative?.subtasks ?? []);
  const [deps, setDeps] = useState<DependencyVM[]>(initiative?.dependsOn ?? []);
  const [objectives, setObjectives] = useState<ObjectiveLinkVM[]>(initiative?.objectives ?? []);

  // Reset everything when a different initiative is opened.
  useEffect(() => {
    setCurrentId(initiative?.id ?? null);
    setTitle(initiative?.title ?? "");
    setDescription(initiative?.description ?? "");
    setCategory(initiative?.category ?? "product");
    setPriority(initiative?.priority ?? "medium");
    setStatus(initiative?.status ?? "planned");
    setStartDate(toDateInput(initiative?.startDate ?? null));
    setTargetDate(toDateInput(initiative?.targetDate ?? null));
    setSuccessCriteria(initiative?.successCriteria ?? "");
    setNotes(initiative?.notes ?? "");
    setLinkedHref(initiative?.linkedCommandHref ?? "");
    setMetricKey(initiative?.metricKey ?? "");
    setMetricBaseline(initiative?.metricBaseline != null ? String(initiative.metricBaseline) : "");
    setMetricTarget(initiative?.metricTarget != null ? String(initiative.metricTarget) : "");
    setProgressPct(initiative?.progressPct ?? 0);
    setSubtasks(initiative?.subtasks ?? []);
    setDeps(initiative?.dependsOn ?? []);
    setObjectives(initiative?.objectives ?? []);
    setError(null);
  }, [initiative]);

  const isDataDriven = !!metricKey;
  const selectedMetric = metricOptions.find((m) => m.key === metricKey);

  function handleSaveCore() {
    if (!title.trim()) {
      setError("A title is required.");
      return;
    }
    setError(null);
    startTransition(async () => {
      const res = await saveInitiative({
        id: currentId ?? undefined,
        title,
        description,
        category,
        priority,
        status,
        startDate: startDate || null,
        targetDate: targetDate || null,
        progressPct: isDataDriven ? undefined : progressPct,
        metricKey: metricKey || null,
        metricBaseline: isDataDriven && metricBaseline !== "" ? Number(metricBaseline) : null,
        metricTarget: isDataDriven && metricTarget !== "" ? Number(metricTarget) : null,
        successCriteria,
        notes,
        linkedCommandHref: linkedHref,
      });
      if (res.ok) {
        setCurrentId(res.id);
        router.refresh();
      } else {
        setError(res.error);
      }
    });
  }

  function handleArchive(archived: boolean) {
    if (!currentId) return;
    startTransition(async () => {
      const res = await archiveInitiativeAction(currentId, archived);
      if (res.ok) {
        router.refresh();
        onClose();
      } else setError(res.error);
    });
  }

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/70 p-4 sm:p-8">
      <div
        className="relative w-full max-w-2xl rounded-2xl border border-[#262626] bg-[#0d0d0d] shadow-2xl"
        role="dialog"
        aria-modal="true"
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#1e1e1e] px-5 py-4">
          <h2 className="text-[15px] font-semibold text-neutral-100">
            {currentId ? "Edit initiative" : "New initiative"}
          </h2>
          <button
            onClick={onClose}
            className="rounded-md p-1.5 text-neutral-500 hover:bg-[#1a1a1a] hover:text-neutral-300 transition-colors"
            aria-label="Close"
          >
            <X size={16} />
          </button>
        </div>

        <div className="max-h-[calc(100vh-10rem)] space-y-6 overflow-y-auto px-5 py-5">
          {error && (
            <div className="flex items-center gap-2 rounded-md border border-rose-900/60 bg-rose-950/30 px-3 py-2 text-[12px] text-rose-300">
              <AlertCircle size={14} /> {error}
            </div>
          )}

          {/* Core fields */}
          <div className="space-y-4">
            <div>
              <label className={labelCls}>Title</label>
              <input
                className={inputCls}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Launch Connected Intelligence v1"
              />
            </div>
            <div>
              <label className={labelCls}>Description</label>
              <textarea
                className={inputCls}
                rows={2}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="What this initiative delivers"
              />
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div>
                <label className={labelCls}>Category</label>
                <select className={inputCls} value={category} onChange={(e) => setCategory(e.target.value as Category)}>
                  {CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {CATEGORY_LABEL[c]}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className={labelCls}>Priority</label>
                <select className={inputCls} value={priority} onChange={(e) => setPriority(e.target.value as Priority)}>
                  {PRIORITIES.map((p) => (
                    <option key={p} value={p}>
                      {PRIORITY_LABEL[p]}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className={labelCls}>Status</label>
                <select className={inputCls} value={status} onChange={(e) => setStatus(e.target.value as Status)}>
                  {STATUSES.map((s) => (
                    <option key={s} value={s}>
                      {STATUS_LABEL[s]}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className={labelCls}>Start date</label>
                <input type="date" className={dateCls} value={startDate} onChange={(e) => setStartDate(e.target.value)} />
              </div>
              <div>
                <label className={labelCls}>Target date</label>
                <input type="date" className={dateCls} value={targetDate} onChange={(e) => setTargetDate(e.target.value)} />
              </div>
            </div>
          </div>

          {/* Progress */}
          <div className="rounded-xl border border-[#1e1e1e] bg-[#0a0a0a] p-4 space-y-3">
            <div>
              <label className={labelCls}>Progress source</label>
              <select className={inputCls} value={metricKey} onChange={(e) => setMetricKey(e.target.value)}>
                <option value="">Manual progress (qualitative)</option>
                {metricOptions.map((m) => (
                  <option key={m.key} value={m.key} disabled={m.availability === "unavailable"}>
                    {m.label} — {m.availability === "live" ? "live metric" : m.availability}
                  </option>
                ))}
              </select>
            </div>

            {isDataDriven ? (
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className={labelCls}>Baseline {selectedMetric ? `(${selectedMetric.unit})` : ""}</label>
                  <input
                    type="number"
                    className={inputCls}
                    value={metricBaseline}
                    onChange={(e) => setMetricBaseline(e.target.value)}
                    placeholder="Starting value"
                  />
                </div>
                <div>
                  <label className={labelCls}>Target {selectedMetric ? `(${selectedMetric.unit})` : ""}</label>
                  <input
                    type="number"
                    className={inputCls}
                    value={metricTarget}
                    onChange={(e) => setMetricTarget(e.target.value)}
                    placeholder="Goal value"
                  />
                </div>
                <p className="col-span-2 text-[11px] text-neutral-600">
                  Progress tracks the live {selectedMetric?.label ?? "metric"} value against baseline → target. The
                  current figure appears on the roadmap once saved.
                </p>
              </div>
            ) : (
              <div>
                <label className={labelCls}>Manual progress — {progressPct}%</label>
                <input
                  type="range"
                  min={0}
                  max={100}
                  step={5}
                  value={progressPct}
                  onChange={(e) => setProgressPct(Number(e.target.value))}
                  className="w-full accent-[#2563eb]"
                />
              </div>
            )}
          </div>

          {/* Success criteria + notes + link */}
          <div className="space-y-4">
            <div>
              <label className={labelCls}>Success criteria</label>
              <textarea
                className={inputCls}
                rows={2}
                value={successCriteria}
                onChange={(e) => setSuccessCriteria(e.target.value)}
                placeholder="How we'll know this is done"
              />
            </div>
            <div>
              <label className={labelCls}>Notes</label>
              <textarea className={inputCls} rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} />
            </div>
            <div>
              <label className={labelCls}>Linked Command Centre page</label>
              <input
                className={inputCls}
                value={linkedHref}
                onChange={(e) => setLinkedHref(e.target.value)}
                placeholder="/command/…"
                list="roadmap-href-suggestions"
              />
              <datalist id="roadmap-href-suggestions">
                {COMMAND_HREF_SUGGESTIONS.map((h) => (
                  <option key={h} value={h} />
                ))}
              </datalist>
              <div className="mt-1.5 flex flex-wrap gap-1">
                {COMMAND_HREF_SUGGESTIONS.map((h) => (
                  <button
                    key={h}
                    type="button"
                    onClick={() => setLinkedHref(h)}
                    className="rounded border border-[#2e2e2e] px-1.5 py-0.5 text-[10px] text-neutral-500 hover:border-[#2563eb] hover:text-neutral-300 transition-colors"
                  >
                    {h.replace("/command/", "")}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Save core — gates the child sections below for new initiatives */}
          <div className="flex items-center gap-2">
            <button className={btnPrimary} onClick={handleSaveCore} disabled={pending}>
              <Check size={14} /> {currentId ? "Save changes" : "Create initiative"}
            </button>
            {currentId && (
              <button
                className={btnSecondary}
                onClick={() => handleArchive(true)}
                disabled={pending}
                title="Archive (not deleted — recoverable)"
              >
                <Archive size={14} /> Archive
              </button>
            )}
          </div>

          {!currentId ? (
            <p className="flex items-center gap-1.5 text-[11px] text-neutral-600">
              <ArchiveRestore size={12} /> Create the initiative first to add subtasks, milestones and dependencies.
            </p>
          ) : (
            <>
              <SubtasksSection
                initiativeId={currentId}
                subtasks={subtasks}
                setSubtasks={setSubtasks}
                pending={pending}
                startTransition={startTransition}
                onError={setError}
                router={router}
              />
              <DependenciesSection
                initiativeId={currentId}
                deps={deps}
                setDeps={setDeps}
                allInitiatives={allInitiatives.filter((i) => i.id !== currentId)}
                pending={pending}
                startTransition={startTransition}
                onError={setError}
                router={router}
              />
              <ObjectivesSection
                initiativeId={currentId}
                objectives={objectives}
                setObjectives={setObjectives}
                objectiveOptions={objectiveOptions}
                pending={pending}
                startTransition={startTransition}
                onError={setError}
                router={router}
              />
            </>
          )}
        </div>

        {/* Footer */}
        <div className="flex justify-end gap-2 border-t border-[#1e1e1e] px-5 py-3">
          <button className={btnSecondary} onClick={onClose} disabled={pending}>
            Close
          </button>
        </div>
      </div>
    </div>
  );
}

// ─── Subtasks & milestones ────────────────────────────────────────────────────
type Refresher = ReturnType<typeof useRouter>;
type Tx = ReturnType<typeof useTransition>[1];

function SectionHead({ title, children }: { title: string; children?: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between">
      <h3 className="text-[11px] font-semibold uppercase tracking-wider text-neutral-500">{title}</h3>
      {children}
    </div>
  );
}

function SubtasksSection({
  initiativeId,
  subtasks,
  setSubtasks,
  pending,
  startTransition,
  onError,
  router,
}: {
  initiativeId: string;
  subtasks: SubtaskVM[];
  setSubtasks: React.Dispatch<React.SetStateAction<SubtaskVM[]>>;
  pending: boolean;
  startTransition: Tx;
  onError: (s: string | null) => void;
  router: Refresher;
}) {
  const [draft, setDraft] = useState("");
  const [isMilestone, setIsMilestone] = useState(false);
  const [due, setDue] = useState("");

  function add() {
    if (!draft.trim()) return;
    startTransition(async () => {
      const res = await addSubtaskAction(initiativeId, draft, isMilestone, due || null);
      if (res.ok) {
        setSubtasks((xs) => [
          ...xs,
          {
            id: res.id,
            title: draft.trim(),
            done: false,
            isMilestone,
            dueDate: due ? new Date(due).toISOString() : null,
            sortOrder: xs.length,
          },
        ]);
        setDraft("");
        setIsMilestone(false);
        setDue("");
        router.refresh();
      } else onError(res.error);
    });
  }

  function toggle(s: SubtaskVM) {
    startTransition(async () => {
      const res = await updateSubtaskAction(s.id, { done: !s.done });
      if (res.ok) {
        setSubtasks((xs) => xs.map((x) => (x.id === s.id ? { ...x, done: !x.done } : x)));
        router.refresh();
      } else onError(res.error);
    });
  }

  function toggleMilestone(s: SubtaskVM) {
    startTransition(async () => {
      const res = await updateSubtaskAction(s.id, { isMilestone: !s.isMilestone });
      if (res.ok) {
        setSubtasks((xs) => xs.map((x) => (x.id === s.id ? { ...x, isMilestone: !x.isMilestone } : x)));
        router.refresh();
      } else onError(res.error);
    });
  }

  function remove(id: string) {
    startTransition(async () => {
      const res = await removeSubtaskAction(id);
      if (res.ok) {
        setSubtasks((xs) => xs.filter((x) => x.id !== id));
        router.refresh();
      } else onError(res.error);
    });
  }

  const doneCount = subtasks.filter((s) => s.done).length;

  return (
    <div className="space-y-2.5">
      <SectionHead title={`Subtasks & milestones${subtasks.length ? ` (${doneCount}/${subtasks.length})` : ""}`} />
      {subtasks.length > 0 && (
        <div className="rounded-lg border border-[#1e1e1e] divide-y divide-neutral-900">
          {subtasks.map((s) => (
            <div key={s.id} className="flex items-center gap-2.5 px-3 py-2">
              <button
                onClick={() => toggle(s)}
                disabled={pending}
                className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border transition-colors ${
                  s.done ? "border-emerald-600 bg-emerald-600/80" : "border-neutral-600 hover:border-neutral-400"
                }`}
                aria-label={s.done ? "Mark not done" : "Mark done"}
              >
                {s.done && <Check size={11} className="text-white" />}
              </button>
              <span className={`flex-1 text-[13px] ${s.done ? "text-neutral-600 line-through" : "text-neutral-200"}`}>
                {s.title}
              </span>
              {s.dueDate && <span className="text-[11px] text-neutral-600">{fmtDateShort(s.dueDate)}</span>}
              <button
                onClick={() => toggleMilestone(s)}
                disabled={pending}
                title={s.isMilestone ? "Milestone" : "Mark as milestone"}
                className={`rounded p-1 transition-colors ${
                  s.isMilestone ? "text-amber-400" : "text-neutral-600 hover:text-neutral-400"
                }`}
              >
                <Flag size={13} />
              </button>
              <button
                onClick={() => remove(s.id)}
                disabled={pending}
                className="rounded p-1 text-neutral-600 hover:text-rose-400 transition-colors"
                aria-label="Remove subtask"
              >
                <Trash2 size={13} />
              </button>
            </div>
          ))}
        </div>
      )}
      <div className="flex flex-wrap items-center gap-2">
        <input
          className={`${inputCls} flex-1 min-w-[180px]`}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              add();
            }
          }}
          placeholder="Add a subtask or milestone"
        />
        <input type="date" className={`${dateCls} w-[150px]`} value={due} onChange={(e) => setDue(e.target.value)} />
        <button
          type="button"
          onClick={() => setIsMilestone((v) => !v)}
          className={`inline-flex items-center gap-1 rounded-md border px-2.5 py-2 text-[12px] transition-colors ${
            isMilestone
              ? "border-amber-600/50 text-amber-400"
              : "border-[#2e2e2e] text-neutral-500 hover:text-neutral-300"
          }`}
          title="Flag the new item as a milestone"
        >
          <Flag size={13} /> Milestone
        </button>
        <button className={btnSecondary} onClick={add} disabled={pending || !draft.trim()}>
          <Plus size={14} /> Add
        </button>
      </div>
    </div>
  );
}

// ─── Dependencies ─────────────────────────────────────────────────────────────
function DependenciesSection({
  initiativeId,
  deps,
  setDeps,
  allInitiatives,
  pending,
  startTransition,
  onError,
  router,
}: {
  initiativeId: string;
  deps: DependencyVM[];
  setDeps: React.Dispatch<React.SetStateAction<DependencyVM[]>>;
  allInitiatives: Array<{ id: string; title: string; status: Status }>;
  pending: boolean;
  startTransition: Tx;
  onError: (s: string | null) => void;
  router: Refresher;
}) {
  const [picked, setPicked] = useState("");
  const existing = new Set(deps.map((d) => d.dependsOnId));
  const available = allInitiatives.filter((i) => !existing.has(i.id));

  function add() {
    if (!picked) return;
    const prereq = allInitiatives.find((i) => i.id === picked);
    if (!prereq) return;
    startTransition(async () => {
      const res = await addDependencyAction(initiativeId, picked);
      if (res.ok) {
        setDeps((xs) => [
          ...xs,
          {
            id: res.id,
            dependsOnId: prereq.id,
            title: prereq.title,
            status: prereq.status,
            satisfied: DONE_LIKE.includes(prereq.status),
          },
        ]);
        setPicked("");
        router.refresh();
      } else onError(res.error);
    });
  }

  function remove(id: string) {
    startTransition(async () => {
      const res = await removeDependencyAction(id);
      if (res.ok) {
        setDeps((xs) => xs.filter((x) => x.id !== id));
        router.refresh();
      } else onError(res.error);
    });
  }

  return (
    <div className="space-y-2.5">
      <SectionHead title="Depends on" />
      {deps.length > 0 && (
        <div className="space-y-1.5">
          {deps.map((d) => (
            <div
              key={d.id}
              className="flex items-center gap-2.5 rounded-lg border border-[#1e1e1e] px-3 py-2"
            >
              <Link2 size={13} className={d.satisfied ? "text-emerald-400" : "text-amber-400"} />
              <span className="flex-1 text-[13px] text-neutral-200">{d.title}</span>
              <StatusChip status={d.status} />
              <button
                onClick={() => remove(d.id)}
                disabled={pending}
                className="rounded p-1 text-neutral-600 hover:text-rose-400 transition-colors"
                aria-label="Remove dependency"
              >
                <Trash2 size={13} />
              </button>
            </div>
          ))}
        </div>
      )}
      {available.length === 0 ? (
        <p className="text-[11px] text-neutral-600">No other initiatives available to depend on.</p>
      ) : (
        <div className="flex items-center gap-2">
          <select className={`${inputCls} flex-1`} value={picked} onChange={(e) => setPicked(e.target.value)}>
            <option value="">Select a prerequisite initiative…</option>
            {available.map((i) => (
              <option key={i.id} value={i.id}>
                {i.title}
              </option>
            ))}
          </select>
          <button className={btnSecondary} onClick={add} disabled={pending || !picked}>
            <Plus size={14} /> Link
          </button>
        </div>
      )}
    </div>
  );
}

// ─── Objective links (read + optional link/unlink) ────────────────────────────
function ObjectivesSection({
  initiativeId,
  objectives,
  setObjectives,
  objectiveOptions,
  pending,
  startTransition,
  onError,
  router,
}: {
  initiativeId: string;
  objectives: ObjectiveLinkVM[];
  setObjectives: React.Dispatch<React.SetStateAction<ObjectiveLinkVM[]>>;
  objectiveOptions: ObjectiveOption[];
  pending: boolean;
  startTransition: Tx;
  onError: (s: string | null) => void;
  router: Refresher;
}) {
  const [picked, setPicked] = useState("");
  const existing = new Set(objectives.map((o) => o.objectiveId));
  const available = objectiveOptions.filter((o) => !existing.has(o.id));

  function add() {
    if (!picked) return;
    const obj = objectiveOptions.find((o) => o.id === picked);
    if (!obj) return;
    startTransition(async () => {
      const res = await linkObjectiveAction(initiativeId, picked);
      if (res.ok) {
        setObjectives((xs) => [...xs, { id: res.id, objectiveId: obj.id, name: obj.name }]);
        setPicked("");
        router.refresh();
      } else onError(res.error);
    });
  }

  function remove(id: string) {
    startTransition(async () => {
      const res = await unlinkObjectiveAction(id);
      if (res.ok) {
        setObjectives((xs) => xs.filter((x) => x.id !== id));
        router.refresh();
      } else onError(res.error);
    });
  }

  return (
    <div className="space-y-2.5">
      <SectionHead title="Linked objectives" />
      {objectives.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {objectives.map((o) => (
            <span
              key={o.id}
              className="inline-flex items-center gap-1.5 rounded-full border border-[#2e2e2e] bg-[#111111] px-2.5 py-1 text-[12px] text-neutral-300"
            >
              {o.name}
              <button
                onClick={() => remove(o.id)}
                disabled={pending}
                className="text-neutral-600 hover:text-rose-400 transition-colors"
                aria-label="Unlink objective"
              >
                <X size={12} />
              </button>
            </span>
          ))}
        </div>
      )}
      {objectiveOptions.length === 0 ? (
        <p className="text-[11px] text-neutral-600">No objectives yet. Create them in the Objectives workspace.</p>
      ) : available.length === 0 ? (
        <p className="text-[11px] text-neutral-600">All objectives already linked.</p>
      ) : (
        <div className="flex items-center gap-2">
          <select className={`${inputCls} flex-1`} value={picked} onChange={(e) => setPicked(e.target.value)}>
            <option value="">Link to an objective…</option>
            {available.map((o) => (
              <option key={o.id} value={o.id}>
                {o.name}
              </option>
            ))}
          </select>
          <button className={btnSecondary} onClick={add} disabled={pending || !picked}>
            <Plus size={14} /> Link
          </button>
        </div>
      )}
    </div>
  );
}
