"use client";

import { useState } from "react";
import type { ReactNode } from "react";
import { CaretDown } from "@/components/icons/ph";
import { ManualTaskCard } from "./ManualTaskCard";
import { AddManualTaskForm } from "./AddManualTaskForm";
import { useTabBadge } from "@/components/transaction/TabBadgeContext";
import { useAgentToast } from "@/components/agent/AgentToaster";
import { createManualTaskAction, updateManualTaskAction, deleteManualTaskAction } from "@/app/actions/manual-tasks";
import { Card } from "@/components/ui/Card";
import { AccordionBody } from "@/components/ui/AccordionBody";
import type { ManualTaskWithRelations } from "@/lib/services/manual-tasks";

// Canonical disclosure bar for the done/resolved tails of each card
// (2026-08-11 drawer-consistency pass). Whole bar clickable, rotating
// chevron, agent-acc slide — replaces the three "Show N done / Hide
// done" text links this component used to carry.
function DoneDisclosure({
  label, count, open, onToggle, children,
}: {
  label: string;
  count: number;
  open: boolean;
  onToggle: () => void;
  children: ReactNode;
}) {
  return (
    <>
      <div
        className="agent-acc-hdr"
        role="button"
        tabIndex={0}
        aria-expanded={open}
        onClick={onToggle}
        onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onToggle(); } }}
        style={{ borderTop: "0.5px solid var(--agent-border-default)", borderBottom: "none" }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <span className="agent-acc-title" style={{ color: "var(--agent-text-muted)" }}>{label}</span>
          <span className="agent-badge">{count}</span>
        </div>
        <CaretDown
          size={12}
          weight="bold"
          aria-hidden
          style={{
            flexShrink: 0,
            color: "var(--agent-text-muted)",
            transition: "transform 200ms cubic-bezier(0.4, 0, 0.2, 1)",
            transform: open ? "rotate(180deg)" : "rotate(0deg)",
          }}
        />
      </div>
      <AccordionBody open={open}>{children}</AccordionBody>
    </>
  );
}

function timeAgo(date: Date): string {
  const secs = Math.floor((Date.now() - new Date(date).getTime()) / 1000);
  if (secs < 60) return "just now";
  const mins = Math.floor(secs / 60);
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  if (days < 7) return `${days}d ago`;
  return new Date(date).toLocaleDateString("en-GB", { day: "numeric", month: "short" });
}

function AgentRequestRow({ task, progressorName }: { task: ManualTaskWithRelations; progressorName?: string | null }) {
  const isDone = task.status === "done";
  return (
    <div
      className={`px-4 py-2.5 flex items-start gap-3 ${isDone ? "opacity-70" : ""}`}
      style={{ borderBottom: "0.5px solid var(--agent-border-default)" }}
    >
      <div className={`mt-0.5 w-4 h-4 rounded-full flex-shrink-0 flex items-center justify-center ${
        isDone ? "bg-emerald-500" : "bg-amber-100 border border-amber-300"
      }`}>
        {isDone ? (
          <svg className="w-2.5 h-2.5 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={3}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M4.5 12.75l6 6 9-13.5" />
          </svg>
        ) : (
          <div className="w-1.5 h-1.5 rounded-full bg-amber-400" />
        )}
      </div>
      <div className="flex-1 min-w-0">
        <p style={{
          fontSize: 12, fontWeight: 600,
          color: isDone ? "var(--agent-text-muted)" : "var(--agent-text-primary)",
          textDecoration: isDone ? "line-through" : "none",
          lineHeight: 1.4,
        }}>
          {task.title}
        </p>

        {task.notes && (
          <div className="mt-1.5 space-y-0.5">
            <p style={{ fontSize: 10, fontWeight: 600, color: "var(--agent-text-muted)", textTransform: "uppercase", letterSpacing: "0.06em" }}>
              Your note · {timeAgo(task.createdAt)}
            </p>
            <p style={{ fontSize: 11, color: "var(--agent-text-secondary)", lineHeight: 1.45 }}>{task.notes}</p>
          </div>
        )}

        {task.progressorNote && (
          <div className="mt-1.5 space-y-0.5">
            <p style={{ fontSize: 10, fontWeight: 600, color: "#059669", textTransform: "uppercase", letterSpacing: "0.06em" }}>
              {progressorName ?? "Sales Progressor"} · {task.progressorNoteAt ? timeAgo(task.progressorNoteAt) : ""}
            </p>
            <p style={{ fontSize: 11, color: "var(--agent-text-secondary)", lineHeight: 1.45 }}>{task.progressorNote}</p>
          </div>
        )}

        {isDone && !task.progressorNote && (
          <p style={{ fontSize: 11, color: "#059669", fontWeight: 500, marginTop: 4 }}>✓ Taken care of</p>
        )}
      </div>
    </div>
  );
}

export function ManualTaskList({ viewerId, readOnly=false,
  initialTasks,
  initialInternalTasks = [],
  transactionId,
  transactionAddress,
  showDone = true,
  showOwnership = false,
  perspective = "progressor",
  progressorName = null,
}: {
  viewerId?:string; readOnly?:boolean;
  initialTasks: ManualTaskWithRelations[];
  // Internal-self-assigned tasks for this transaction, visible to all
  // internal staff. Only passed when the viewer is internal.
  initialInternalTasks?: ManualTaskWithRelations[];
  transactionId?: string;
  transactionAddress?: string;
  showDone?: boolean;
  showOwnership?: boolean;
  perspective?: "agent" | "progressor";
  // External progressor's name, when this file is progressor-managed. Names the
  // note author on agent-request rows instead of the generic "Sales Progressor".
  progressorName?: string | null;
}) {
  const [tasks, setTasks] = useState(initialTasks);
  const [internalTasks, setInternalTasks] = useState(initialInternalTasks);
  const [filter, setFilter] = useState<"open" | "all">("open");
  const [showAgentDone, setShowAgentDone] = useState(false);
  const [showInternalDone, setShowInternalDone] = useState(false);
  const updateBadge = useTabBadge();
  const { toast } = useAgentToast();

  function rights(task:ManualTaskWithRelations){
    const author=task.createdBy.id===viewerId;
    const responsible=task.assignedTo ? task.assignedTo.id===viewerId : author && !task.routingIssue && !task.isAgentRequest;
    const blocked=readOnly || task.id.startsWith("temp-") || (!task.isInternalSelfAssigned && !task.isAgentRequest && perspective==="progressor");
    return {readOnly:blocked || (!responsible && !task.isReview),canDelete:!blocked && author,canSchedule:!blocked && (author || responsible || task.isReview)};
  }

  function countForBadge(all: ManualTaskWithRelations[]) {
    return perspective === "progressor"
      ? all.filter((t) => t.status === "open" && t.isAgentRequest).length
      : all.filter((t) => t.status === "open").length;
  }

  async function handleAdd(data: {
    title: string;
    notes?: string;
    dueDate?: string;
    transactionId?: string;
    isAgentRequest?: boolean;
    isReview?: boolean;
  }) {
    const tempId = `temp-${Date.now()}`;
    const optimistic: ManualTaskWithRelations = {
      id: tempId,
      title: data.title,
      notes: data.notes ?? null,
      progressorNote: null,
      progressorNoteAt: null,
      status: "open",
      dueDate: data.dueDate ? new Date(data.dueDate) : null,
      createdAt: new Date(),
      isAgentRequest: data.isAgentRequest ?? false,
      isInternalSelfAssigned: false,
      isReview: data.isReview ?? false,
      isPossible: false,
      transactionId: data.transactionId ?? null,
      transaction: null,
      assignedTo: null,
      createdBy: { id: "", name: "" },
    };
    setTasks((prev) => [optimistic, ...prev]);
    updateBadge?.("todos", countForBadge(tasks) + (data.isAgentRequest ? 1 : 0));

    try {
      const saved = await createManualTaskAction(data);
      setTasks((prev) => prev.map((t) => (t.id === tempId ? saved : t)));
      toast.success("To-do added");
    } catch (err) {
      console.error("Failed to save to-do:", err);
      setTasks((prev) => prev.filter((t) => t.id !== tempId));
      updateBadge?.("todos", countForBadge(tasks));
    }
  }

  async function handleToggle(id: string, newStatus: "open" | "done") {
    try {
      const updated = await updateManualTaskAction(id, { status: newStatus });
      if (updated.isInternalSelfAssigned) {
        setInternalTasks((prev) => prev.map((t) => (t.id === id ? updated : t)));
      } else {
        const newTasks = tasks.map((t) => (t.id === id ? updated : t));
        setTasks(newTasks);
        updateBadge?.("todos", countForBadge(newTasks));
      }
      if (newStatus === "done") toast.success("To-do completed");
    } catch {
      toast.error("Couldn’t update this task. Refresh and try again.");
    }
  }

  async function handleDelete(id: string) {
    try {
      await deleteManualTaskAction(id);
    } catch {
      toast.error("Couldn’t delete this task. Refresh and try again.");
      return;
    }
    // Try both task lists — the row could be in either.
    setInternalTasks((prev) => prev.filter((t) => t.id !== id));
    const newTasks = tasks.filter((t) => t.id !== id);
    setTasks(newTasks);
    updateBadge?.("todos", countForBadge(newTasks));
    toast.success("To-do removed");
  }

  async function handleAddInternal(data: {
    title: string;
    notes?: string;
    dueDate?: string;
    transactionId?: string;
    isAgentRequest?: boolean;
    isReview?: boolean;
  }) {
    const tempId = `temp-${Date.now()}`;
    const optimistic: ManualTaskWithRelations = {
      id: tempId,
      title: data.title,
      notes: data.notes ?? null,
      progressorNote: null,
      progressorNoteAt: null,
      status: "open",
      dueDate: data.dueDate ? new Date(data.dueDate) : null,
      createdAt: new Date(),
      isAgentRequest: false,
      isInternalSelfAssigned: true,
      isReview: data.isReview ?? false,
      isPossible: false,
      transactionId: data.transactionId ?? null,
      transaction: null,
      assignedTo: null,
      createdBy: { id: "", name: "" },
    };
    setInternalTasks((prev) => [optimistic, ...prev]);

    try {
      const saved = await createManualTaskAction({ ...data, isInternalSelfAssigned: true });
      setInternalTasks((prev) => prev.map((t) => (t.id === tempId ? saved : t)));
      toast.success("Internal to-do added");
    } catch (err) {
      console.error("Failed to save internal to-do:", err);
      setInternalTasks((prev) => prev.filter((t) => t.id !== tempId));
    }
  }

  const myTasks    = tasks.filter((t) => !t.isAgentRequest);
  const agentTasks = tasks.filter((t) => t.isAgentRequest);

  const myOpen  = myTasks.filter((t) => t.status === "open");
  const myDone  = myTasks.filter((t) => t.status === "done");

  const agentOpen = agentTasks.filter((t) => t.status === "open");
  const agentDone = agentTasks.filter((t) => t.status === "done");

  const myTasksCard = (
    <Card glassId="todo-main" glassLabel="To-Do · Main list" glassDefault="v05" padding="none" data-bloom>
      <div
        className="flex items-center justify-between px-4 py-3"
        style={{ borderBottom: "0.5px solid var(--agent-border-default)" }}
      >
        <div className="flex items-center gap-2">
          <h3 style={{ fontSize: 12, fontWeight: 600, color: "var(--agent-text-secondary)", margin: 0 }}>
            {perspective === "progressor" ? "Agent's to-do" : "To-Do"}
          </h3>
          {myOpen.length > 0 && <span className="agent-badge">{myOpen.length}</span>}
        </div>
        {!readOnly && perspective !== "progressor" && (
          <AddManualTaskForm
            transactionId={transactionId}
            transactionAddress={transactionAddress}
            showOwnership={showOwnership}
            allowReview
            onAdd={handleAdd}
          />
        )}
      </div>

      {myOpen.length === 0 && (
        <div style={{ padding: "20px 16px", textAlign: "center" }}>
          <p style={{ fontSize: 12, color: "var(--agent-text-muted)", fontStyle: "italic" }}>
            {myDone.length > 0
              ? "Nothing to do. Nice."
              : perspective === "progressor"
                ? "No agent issued to-dos on this file yet."
                : "No tasks yet."}
          </p>
        </div>
      )}
      {myOpen.length > 0 && (
        <div>
          {myOpen.map((task) => (
            <div data-bloom key={task.id}>
              <ManualTaskCard {...rights(task)} task={task} isNew={task.id.startsWith("temp-")} onToggle={handleToggle} onDelete={handleDelete} />
            </div>
          ))}
        </div>
      )}
      {showDone && myDone.length > 0 && (
        <DoneDisclosure
          label="Done"
          count={myDone.length}
          open={filter === "all"}
          onToggle={() => setFilter(filter === "open" ? "all" : "open")}
        >
          {myDone.map((task) => (
            <ManualTaskCard {...rights(task)} key={task.id} task={task} onToggle={handleToggle} onDelete={handleDelete} />
          ))}
        </DoneDisclosure>
      )}
    </Card>
  );

  const agentRequestsCard = agentTasks.length > 0 ? (
    <Card glassId="todo-agent-requests" glassLabel="To-Do · Agent requests" glassDefault="v05" padding="none" data-bloom>
      <div
        className="flex items-center justify-between px-4 py-3"
        style={{ borderBottom: "0.5px solid var(--agent-border-default)" }}
      >
        <div className="flex items-center gap-2">
          <h3 style={{ fontSize: 12, fontWeight: 600, color: "var(--agent-text-secondary)", margin: 0 }}>
            {perspective === "agent" ? "Managed by TSP" : "Agent requests"}
          </h3>
          {agentOpen.length > 0 && <span className="agent-badge">{agentOpen.length}</span>}
        </div>
      </div>

      <div>
        {agentOpen.map((task) => (
          <div data-bloom key={task.id}>
            {perspective === "agent" && task.createdBy.id===viewerId
              ? <AgentRequestRow task={task} progressorName={progressorName} />
              : <ManualTaskCard {...rights(task)} task={task} onToggle={handleToggle} onDelete={handleDelete} />}
          </div>
        ))}
        {agentOpen.length === 0 && (
          <div style={{ padding: "24px 16px", textAlign: "center" }}>
            <p style={{ fontSize: 12, color: "var(--agent-text-muted)", fontStyle: "italic" }}>
              {perspective === "agent" ? "Nothing pending with us." : "All agent requests resolved."}
            </p>
          </div>
        )}
        {agentDone.length > 0 && (
          <DoneDisclosure
            label="Resolved"
            count={agentDone.length}
            open={showAgentDone}
            onToggle={() => setShowAgentDone((v) => !v)}
          >
            {agentDone.map((task) => (
              perspective === "agent" && task.createdBy.id===viewerId
                ? <AgentRequestRow key={task.id} task={task} progressorName={progressorName} />
                : <ManualTaskCard {...rights(task)} key={task.id} task={task} onToggle={handleToggle} onDelete={handleDelete} />
            ))}
          </DoneDisclosure>
        )}
      </div>
    </Card>
  ) : null;

  const internalOpen = internalTasks.filter((t) => t.status === "open");
  const internalDone = internalTasks.filter((t) => t.status === "done");

  // Internal-self-assigned tasks card. Only rendered when the viewer is
  // internal staff (perspective="progressor" is used as the internal-staff
  // signal — see app/agent/transactions/[id]/page.tsx where perspective is
  // derived from isInternalStaff).
  const internalTasksCard = perspective === "progressor" ? (
    <Card glassId="todo-internal" glassLabel="To-Do · Internal list" glassDefault="v05" padding="none" data-bloom>
      <div
        className="flex items-center justify-between px-4 py-3"
        style={{ borderBottom: "0.5px solid var(--agent-border-default)" }}
      >
        <div className="flex items-center gap-2">
          <h3 style={{ fontSize: 12, fontWeight: 600, color: "var(--agent-text-secondary)", margin: 0 }}>
            Internal to-do
          </h3>
          {internalOpen.length > 0 && <span className="agent-badge">{internalOpen.length}</span>}
        </div>
        {!readOnly && <AddManualTaskForm
          transactionId={transactionId}
          transactionAddress={transactionAddress}
          internalMode
          allowReview
          onAdd={handleAddInternal}
        />}
      </div>

      {internalOpen.length === 0 && internalDone.length === 0 ? (
        <div style={{ padding: "20px 16px", textAlign: "center" }}>
          <p style={{ fontSize: 12, color: "var(--agent-text-muted)", fontStyle: "italic" }}>
            No internal to-dos on this file yet.
          </p>
        </div>
      ) : (
        <div>
          {internalOpen.map((task) => (
            <div data-bloom key={task.id}>
              <ManualTaskCard {...rights(task)} task={task} isNew={task.id.startsWith("temp-")} onToggle={handleToggle} onDelete={handleDelete} />
            </div>
          ))}
          {internalDone.length > 0 && (
            <DoneDisclosure
              label="Done"
              count={internalDone.length}
              open={showInternalDone}
              onToggle={() => setShowInternalDone((v) => !v)}
            >
              {internalDone.map((task) => (
                <ManualTaskCard {...rights(task)} key={task.id} task={task} onToggle={handleToggle} onDelete={handleDelete} />
              ))}
            </DoneDisclosure>
          )}
        </div>
      )}
    </Card>
  ) : null;

  return (
    <div className="space-y-4">
      {perspective === "progressor" ? (
        <>
          {internalTasksCard}
          {agentRequestsCard}
          {myTasksCard}
        </>
      ) : (
        <>
          {myTasksCard}
          {agentRequestsCard}
        </>
      )}
    </div>
  );
}
