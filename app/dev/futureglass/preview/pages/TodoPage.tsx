"use client";

// To-do — a management task list, the counterpart to the automated reminder
// queue. Reminders chase the two sides of a sale; this is the agent's own list
// of things to do, derived from where the pipeline needs attention (a call to a
// buyer whose sale has gone quiet) plus the ordinary running of the desk. Tasks
// are grouped by when they're due, a checkbox moves one into Done, and a task
// tied to a sale opens that file. Everything is local and in-memory.

import { useMemo, useState } from "react";
import { ListChecks, CheckCircle, Plus, House } from "@phosphor-icons/react";
import { usePreview } from "../state/preview-context";
import { TODAY, displayAddress, type PropertyFile } from "../data/fixtures";
import { SxInput, SxCheckbox } from "../../studio/primitives";
import { PkPageHead, PkSection, PkCard, PkPill, PkEmpty, PxBtn, fmtRelative } from "../kit/PageKit";

type Task = {
  id: string;
  title: string;
  fileId?: string;
  priority: "high" | "normal";
  due: string; // ISO
  done: boolean;
};

const DAY = 86400000;
const T0 = Date.parse(TODAY);
const inDays = (d: number) => new Date(T0 + d * DAY).toISOString();
const dayDiff = (iso: string) => Math.round((Date.parse(iso) - T0) / DAY);
let localUid = 0;

function seedTasks(files: PropertyFile[]): Task[] {
  if (files.length === 0) return [];
  const riskFiles = files.filter((f) => f.status === "active" && (f.health.risk === "at_risk" || f.health.risk === "gone_quiet"));
  const spread = [-2, 0, 1, -1, 2];
  const fromFiles: Task[] = riskFiles.map((f, i) => ({
    id: `task-${f.ref}`,
    title: `Call ${f.purchasers[0]?.name ?? "the buyer"} about ${f.line1}`,
    fileId: f.id,
    priority: "high",
    due: inDays(spread[i % spread.length]),
    done: false,
  }));
  const generic: Task[] = [
    { id: "task-gen-1", title: "Review this week's expected exchanges", priority: "normal", due: inDays(0), done: false },
    { id: "task-gen-2", title: "Send the weekly pipeline summary to the team", priority: "normal", due: inDays(-1), done: false },
    { id: "task-gen-3", title: "Confirm completion funds with the lender", priority: "normal", due: inDays(3), done: false },
  ];
  return [...fromFiles, ...generic];
}

export function TodoPage() {
  const p = usePreview();
  const [tasks, setTasks] = useState<Task[]>(() => seedTasks(p.files));
  const [draft, setDraft] = useState("");

  const toggle = (id: string) => setTasks((ts) => ts.map((t) => (t.id === id ? { ...t, done: !t.done } : t)));
  const add = () => {
    const title = draft.trim();
    if (!title) return;
    setTasks((ts) => [{ id: `task-live-${++localUid}`, title, priority: "normal", due: inDays(0), done: false }, ...ts]);
    setDraft("");
  };

  const { overdue, today, upcoming, done } = useMemo(() => {
    const active = tasks.filter((t) => !t.done);
    return {
      overdue: active.filter((t) => dayDiff(t.due) < 0),
      today: active.filter((t) => dayDiff(t.due) === 0),
      upcoming: active.filter((t) => dayDiff(t.due) > 0),
      done: tasks.filter((t) => t.done),
    };
  }, [tasks]);

  const activeCount = overdue.length + today.length + upcoming.length;

  return (
    <div className="px-enter-stagger">
      <PkPageHead
        eyebrow="Your desk"
        title="To-do"
        sub="Your own list, alongside the reminders that chase each sale. Tick a task off when it's handled."
      />

      {/* Add a task */}
      <PkCard className="pad" style={{ marginBottom: "var(--sp-section)" }}>
        <form
          onSubmit={(e) => { e.preventDefault(); add(); }}
          style={{ display: "flex", gap: 10, alignItems: "center" }}
        >
          <div style={{ flex: 1, minWidth: 0 }}>
            <SxInput value={draft} onChange={setDraft} placeholder="Add a task" leftIcon={<ListChecks size={15} />} />
          </div>
          <PxBtn variant="primary" type="submit" icon={<Plus size={15} />} disabled={!draft.trim()}>Add</PxBtn>
        </form>
      </PkCard>

      {tasks.length === 0 ? (
        <PkCard soft>
          <PkEmpty
            icon={<ListChecks size={22} />}
            title="Nothing on your list"
            desc="Add a task above, or it'll fill in from the sales that need a personal touch."
          />
        </PkCard>
      ) : (
        <>
          {activeCount === 0 && (
            <PkCard soft style={{ marginBottom: "var(--sp-section)" }}>
              <PkEmpty icon={<CheckCircle size={22} weight="fill" />} title="All clear" desc="Every task on your list is handled." />
            </PkCard>
          )}

          <TaskGroup title="Overdue" tone="risk" tasks={overdue} onToggle={toggle} />
          <TaskGroup title="Today" tone="info" tasks={today} onToggle={toggle} />
          <TaskGroup title="Upcoming" tone="neutral" tasks={upcoming} onToggle={toggle} />
          <TaskGroup title="Done" tone="ok" tasks={done} onToggle={toggle} muted />
        </>
      )}
    </div>
  );
}

function TaskGroup({ title, tone, tasks, onToggle, muted }: {
  title: string; tone: "risk" | "info" | "neutral" | "ok"; tasks: Task[]; onToggle: (id: string) => void; muted?: boolean;
}) {
  if (tasks.length === 0) return null;
  return (
    <PkSection title={title} note={`${tasks.length}`}>
      <PkCard>
        <div className="pk-card-body" style={{ padding: 0 }}>
          <div className="pk-rows">
            {tasks.map((t) => <TaskRow key={t.id} t={t} tone={tone} onToggle={onToggle} muted={muted} />)}
          </div>
        </div>
      </PkCard>
    </PkSection>
  );
}

function TaskRow({ t, tone, onToggle, muted }: { t: Task; tone: "risk" | "info" | "neutral" | "ok"; onToggle: (id: string) => void; muted?: boolean }) {
  const p = usePreview();
  const f = t.fileId ? p.fileById(t.fileId) : undefined;
  const open = () => { if (f) p.navigate("file", f.id); };
  return (
    <div className="pk-row" data-interactive={f ? "true" : undefined} onClick={f ? open : undefined}>
      <span onClick={(e) => e.stopPropagation()} style={{ display: "inline-flex" }}>
        <SxCheckbox checked={t.done} onChange={() => onToggle(t.id)} />
      </span>
      <div style={{ minWidth: 0, flex: 1 }}>
        <div style={{ fontSize: 13.5, fontWeight: 520, color: muted ? "var(--sx-text-2)" : "var(--sx-text)", textDecoration: t.done ? "line-through" : undefined }}>{t.title}</div>
        {f && <div className="pk-metaline"><House size={12} /> {displayAddress(f)}</div>}
      </div>
      <div style={{ display: "flex", alignItems: "center", gap: 8, flexShrink: 0 }}>
        {t.priority === "high" && !t.done && <PkPill tone="warn">High priority</PkPill>}
        <span className="pk-stat-label" style={{ whiteSpace: "nowrap" }}>Due {fmtRelative(t.due)}</span>
      </div>
    </div>
  );
}
