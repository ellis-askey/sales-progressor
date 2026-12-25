"use client";

import { CalendarBlank, House, Plus, Tray } from "@phosphor-icons/react";
import { EmptyStateLayout, EmptyStateHero, EmptyStateCard } from "@/components/agent/empty-state/EmptyState";

export function TodoFirstLook({ onAdd, onBrowse, editor }: { editor?: React.ReactNode; onAdd: () => void; onBrowse: () => void }) {
  return (
    <EmptyStateLayout
      ghost="todo" inline={editor} interactive
      hero={
        <EmptyStateHero
          title="Start your to-do list"
          subtext="Add a task for yourself, like calling a buyer or checking a survey date. You can link it to a sale or keep it personal."
          cta={<>
            {!editor && <button type="button" className="agent-btn agent-btn-primary agent-btn-md" onClick={onAdd}>
              <Plus size={16} weight="bold" />
              Add your first task
            </button>}
            <button type="button" className="agent-btn agent-btn-secondary agent-btn-md" onClick={onBrowse}>
              View tasks
            </button>
          </>}
        />
      }
      aside={<>
        <EmptyStateCard tint="coral" icon={<Tray />} title="Capture a task now"
          desc="Leave the date blank and your task goes to Inbox. You can schedule it later." />
        <EmptyStateCard tint="blue" icon={<CalendarBlank />} title="Plan your day"
          desc="Today brings together overdue tasks and those due today. Later dates appear in Upcoming." />
        <EmptyStateCard tint="green" icon={<House />} title="Keep the file close"
          desc="Link a task to a sale to open the property file straight from your list." />
      </>}
    />
  );
}
