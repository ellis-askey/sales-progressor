import { taskOwnership } from "@/lib/hub-agenda";
import { toUKDateStr } from "@/lib/utils";

export type TaskChange = Partial<{
  status: "open" | "done";
  assignedToId: string | null;
  title: string;
  notes: string | null;
  dueDate: string | null;
  progressorNote: string | null;
}>;

export function validateTaskDay(day: string) {
  const date = new Date(day);
  if (!Number.isFinite(date.getTime()) || date.toISOString().slice(0,10) !== day || day < toUKDateStr(new Date())) {
    throw new Error("Choose today or later");
  }
}

// Applies after the caller has established file visibility and the effective recipient.
export function checkTaskChange(
  task: Parameters<typeof taskOwnership>[0] & { status: string; isReview?: boolean },
  userId: string, data: TaskChange,
) {
  if(data.assignedToId!==undefined && (task.isReview || task.status==="done" || data.status!==undefined))throw new Error("Reopen before assigning");
  // File reviews are shared checks. Only the creator can rewrite or remove one.
  const owner=task.isReview?"mine":taskOwnership(task,userId);
  if(task.isReview && data.progressorNote!==undefined && task.createdBy.id!==userId)throw new Error("Read only");
  const author=task.createdBy.id===userId;
  const changing=data.assignedToId!==undefined;
  if(!author && owner!=="mine")throw new Error("Read only");
  if(changing && (!author || (task.isAgentRequest && !task.routingIssue)))throw new Error("Cannot reassign this task");
  if(owner!=="mine" && data.progressorNote!==undefined)throw new Error("Only the person responsible can update progress");
  if(owner!=="mine" && data.status!==undefined)throw new Error("Only the person responsible can complete this task");
  if(!author && (data.title!==undefined || data.notes!==undefined))throw new Error("Only the creator can edit text");
  if(data.title!==undefined && !data.title.trim())throw new Error("Title required");
  return { author, changing };
}
