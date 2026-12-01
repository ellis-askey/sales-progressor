"use client";

import { useState } from "react";
import { Plus, NotePencil, House, PaperPlaneTilt, ListChecks, BookOpen, ArrowSquareOut } from "@phosphor-icons/react";
import { createManualTaskAction } from "@/app/actions/manual-tasks";
import { AddManualTaskForm } from "@/components/todos/AddManualTaskForm";
import { EmptyStateLayout, EmptyStateHero, EmptyStateCard } from "@/components/agent/empty-state/EmptyState";

// The "Learn more about to-dos" guide card is built below but hidden until its
// "View guide" target exists (logged in docs/active/TODO.md).
const SHOW_TODO_GUIDE = false;

type AddInput = {
  title: string;
  notes?: string;
  dueDate?: string;
  transactionId?: string;
  isAgentRequest?: boolean;
  isInternalSelfAssigned?: boolean;
};

// To-Do onboarding empty state (agency users, no tasks). Shares the /agent/*
// empty-state scaffold. The hero CTA reveals the add form inline; adding refreshes
// the page so the real list renders. The "Send to your progressor" card only shows
// when the agency has an outsourced file (there's a progressor to send to).
export function TodoEmptyState({ canUseProgressor, progressorName = null }: { canUseProgressor: boolean; progressorName?: string | null }) {
  const [adding, setAdding] = useState(false);

  async function handleAdd(input: AddInput) {
    try {
      await createManualTaskAction(input);
      // The action revalidates the /agent layout, which re-renders this page with
      // the real list in the same response (Phase 4, PERF-03).
    } catch {
      // Stay on the empty state on failure — matches the previous res.ok gate.
    }
  }

  if (adding) {
    return (
      <div style={{ maxWidth: 680 }}>
        <AddManualTaskForm showOwnership={canUseProgressor} onAdd={handleAdd} />
      </div>
    );
  }

  return (
    <EmptyStateLayout
      ghost="todo"
      hero={
        <EmptyStateHero
          title="Nothing on your list yet"
          subtext="Your tasks, reminders and requests will appear here."
          cta={
            <button type="button" onClick={() => setAdding(true)} className="agent-btn agent-btn-primary agent-btn-md">
              <Plus size={16} weight="bold" />
              Add a to-do
            </button>
          }
        />
      }
      aside={
        <>
          <EmptyStateCard tint="coral" icon={<NotePencil weight="regular" />} title="Keep your own notes" desc="Add quick notes and reminders for anything you need to revisit." />
          <EmptyStateCard tint="blue" icon={<House weight="regular" />} title="Tie tasks to a sale" desc="Link a to-do to a property, set a due date and see when it needs attention." />
          {canUseProgressor && (
            <EmptyStateCard tint="green" icon={<PaperPlaneTilt weight="regular" />} title="Send a task to your progressor" desc={`For sales managed by ${progressorName ?? "TSP"}, send tasks directly to them to pick up.`} />
          )}
        </>
      }
      footer={
        SHOW_TODO_GUIDE && (
          <div className="agent-glass" style={{ padding: "18px 20px", borderRadius: "var(--agent-radius-lg)", display: "flex", alignItems: "center", justifyContent: "space-between", gap: 16 }}>
            <div style={{ display: "flex", alignItems: "flex-start", gap: 12 }}>
              <span style={{ width: 40, height: 40, borderRadius: "50%", background: "rgba(var(--agent-coral-rgb), 0.12)", color: "var(--agent-coral-deep)", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
                <ListChecks size={20} weight="regular" />
              </span>
              <div>
                <p style={{ margin: "0 0 3px", fontSize: 14, fontWeight: 600, color: "var(--agent-text-primary)" }}>Learn more about to-dos</p>
                <p style={{ margin: 0, fontSize: 12.5, color: "var(--agent-text-secondary)", lineHeight: 1.5 }}>See how to-dos, reminders and requests help you and your team stay on top of every sale.</p>
              </div>
            </div>
            <button type="button" className="agent-btn agent-btn-secondary agent-btn-sm" style={{ gap: 8, flexShrink: 0 }}>
              <BookOpen size={14} weight="bold" />
              View guide
              <ArrowSquareOut size={13} weight="bold" />
            </button>
          </div>
        )
      }
    />
  );
}
