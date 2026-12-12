"use client";

import { Plus } from "@phosphor-icons/react";
import { useEffect, useRef, useState } from "react";
import { AgentBellButton } from "@/components/layout/AgentBell";
import { TopBarActionButton, TopBarRefreshButton } from "@/components/layout/futureglass/FutureGlassTopBar";

import { useShellFeedback } from "@/components/layout/futureglass/shell-feedback";
import { Button } from "@/components/arc/button/button";
import { StatePicker } from "./HubCardSpecimens";

export function RefreshSpecimen() {
  const [refreshing, setRefreshing] = useState(false);
  function previewRefresh() {
    setRefreshing(true);
    window.setTimeout(() => setRefreshing(false), 1400);
  }

  return <div>
    <TopBarRefreshButton refreshing={refreshing} onRefresh={previewRefresh} />
    <p className="text-xs" role="status">{refreshing ? "Refreshing" : "Ready"}</p>
  </div>;
}

export function NotificationsSpecimen() {
  const [count, setCount] = useState(2);
  const triggerClassName = "agent-icon-btn agent-icon-btn-md fgsh-tbx-refresh";
  return <div className="flex flex-wrap gap-4">
    <div><p className="text-xs">No unread updates</p><AgentBellButton count={0} onClick={() => setCount(2)} triggerClassName={triggerClassName} /></div>
    <div><p className="text-xs">{count ? "Unread updates" : "Updates read"}</p><AgentBellButton count={count} onClick={() => setCount(0)} triggerClassName={triggerClassName} /></div>
  </div>;
}


const actions = {
  Hub: "New sale",
  Files: "New sale",
  "To-Do": "Add task",
  Reviews: "Add review",
} as const;

export function TopBarPrimaryActionSpecimen() {
  const [page, setPage] = useState("Hub");
  const [compact, setCompact] = useState(false);
  const [activated, setActivated] = useState(false);
  const label = actions[page as keyof typeof actions];
  const taskAction = page === "To-Do" || page === "Reviews";
  return <div className="space-y-3">
    <StatePicker label="Primary action by page" options={Object.keys(actions)} value={page}
      onChange={value => { setPage(value); setActivated(false); }} />
    <StatePicker label="Primary action layout" options={["Labelled", "Icon only"]} value={compact ? "Icon only" : "Labelled"}
      onChange={value => setCompact(value === "Icon only")} />
    <div data-canonical-compact-action={compact || undefined}>
      <TopBarActionButton label={label} Icon={Plus} iconSize={taskAction ? 16 : 15}
        iconWeight={taskAction ? "regular" : "bold"} onAction={() => setActivated(true)} />
    </div>
    {activated && <p className="text-xs" role="status">Preview action: {label}.</p>}
  </div>;
}

type Outcome = [label: string, pending: string, kind: "success" | "error" | "info" | "pending", result: string, detail?: string];

const outcomes: Record<string, Outcome[]> = {
  Hub: [
    ["Confirm exchange", "Confirming exchange", "success", "Exchange confirmed"],
    ["Confirm completion", "Confirming completion", "success", "Completion confirmed"],
    ["Operational action failed", "Updating operational check", "error", "Action unsuccessful", "The file still needs attention."],
  ],
  Reminders: [
    ["Confirm step", "Confirming step", "success", "Milestone confirmed"],
    ["Blocked step", "Confirming step", "error", "Can't mark done yet", "Confirm the mortgage offer first."],
    ["Partial success", "Snoozing reminders", "error", "2 of 3 reminders snoozed", "One reminder still needs attention."],
    ["Chase sent", "Sending chase", "success", "Chase sent"],
    ["Email handoff", "Opening your email", "info", "Opened in your email"],
    ["WhatsApp handoff", "Opening WhatsApp", "info", "Opened in WhatsApp"],
  ],
  Enquiries: [
    ["Saving enquiry update", "Saving enquiry update", "pending", ""],
    ["Solicitor assignment", "Saving solicitor assignment", "success", "Solicitor assignment saved"],
    ["Solicitor contact details", "Saving contact details", "success", "Solicitor contact details saved"],
  ],
  Completions: [["Complete sale", "Confirming completion", "success", "Sale completed", "5 Broker Way"]],
  "To-Do": [
    ["Add task", "Saving task", "success", "Task added"],
    ["Update task", "Saving task", "success", "Task updated"],
    ["Assign task", "Saving task", "success", "Task assigned"],
    ["Complete task", "Saving task", "success", "Task completed"],
    ["Reopen task", "Saving task", "success", "Task reopened"],
    ["Reschedule task", "Saving task", "success", "Task rescheduled"],
    ["Remove due date", "Saving task", "success", "Due date removed"],
  ],
  Files: [["Change review date", "Saving review date", "success", "Review date updated"]],
  Chains: [
    ["Confirm no chain", "Saving chain status", "success", "No chain confirmed"],
    ["Reopen setup", "Reopening chain setup", "success", "Back in chain setup"],
  ],
  "Automated emails": [
    ["Queue resend", "Queueing email", "success", "Email queued to resend"],
    ["Update email", "Saving email", "success", "Email updated"],
  ],
  Analytics: [
    ["Save fee", "Saving fee", "success", "Fee saved"],
    ["Fee save failed", "Saving fee", "error", "Fee could not be saved", "Your entries are still available to retry."],
  ],
};

export function TopBarFeedbackSpecimen() {
  const [page, setPage] = useState("Reminders");
  const feedback = useShellFeedback();
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const item = useRef<ReturnType<typeof feedback.publish> | null>(null);

  function clear() {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    item.current?.remove();
    item.current = null;
  }
  useEffect(() => clear, []);

  function simulate([, pending, kind, title, detail]: Outcome) {
    clear();
    const operation = feedback.publish({ kind: "pending", title: pending, channel: "canonical-top-bar" });
    item.current = operation;
    if (kind === "pending") return;
    timer.current = setTimeout(() => {
      if (kind === "error") operation.fail(title, detail);
      else if (kind === "info") operation.info(title, detail);
      else operation.succeed(title, detail);
      timer.current = null;
    }, 650);
  }

  return <div className="space-y-3">
    <StatePicker label="Feedback by page" options={Object.keys(outcomes)} value={page}
      onChange={value => { clear(); setPage(value); }} />
    <div className="flex flex-wrap gap-2">
      {outcomes[page].map(outcome => <Button key={outcome[0]} size="xs" variant="secondary" onClick={() => simulate(outcome)}>{outcome[0]}</Button>)}
      {page === "Enquiries" && <Button size="xs" variant="ghost" onClick={clear}>Clear preview feedback</Button>}
    </div>
  </div>;
}
