import "server-only";
import type { Prisma } from "@prisma/client";
import { nudgeWindow } from "@/lib/task-handover";
import { withHandovers } from "./task-handover";
import { resolveTaskRoutes } from "./task-routing";
import type { AccessScope } from "@/lib/security/access-scope";
import type { ManualTaskWithRelations } from "./manual-tasks";

type Db = Prisma.TransactionClient;
type Alert = "task_assigned" | "task_completed" | "task_nudge" | "task_progress" |
  "task_cleared" | "task_reopened" | "task_returned";

export async function taskAlert(db: Db, session: { user: { id: string } }, task: Pick<ManualTaskWithRelations, "id" | "transactionId">,
  userId: string | undefined, type: Alert, at = new Date()) {
  if (!userId || (userId === session.user.id && type !== "task_returned")) return;
  await db.notification.create({ data: { userId, type, createdAt: at, readAt: type === "task_returned" ? at : null,
    transactionId: task.transactionId, payload: {taskId: task.id, actorId: session.user.id} } });
}

export const relations = {
  createdBy: { select: { id: true, name: true, image: true, role: true } },
  assignedTo: { select: { id: true, name: true, image: true, role: true } },
  transaction: { select: { propertyAddress: true, photoStoragePath: true } },
} as const;

export async function sendTaskNudge(db: Db, viewer: string, scope: AccessScope, id: string, expectedRecipient: string) {
  // Serialise double-clicks and concurrent tabs before reading the last nudge.
  await db.$queryRaw`SELECT id FROM "ManualTask" WHERE id=${id} AND "createdById"=${viewer} FOR UPDATE`;
  const task = await db.manualTask.findFirst({
    where: { id, createdById: viewer, isReview: false, isPossible: false, status: "open" },
    include: relations,
  });
  if (!task) return { status: "changed" as const };
  if (task.transactionId) await db.$queryRaw`SELECT id FROM "PropertyTransaction" WHERE id=${task.transactionId} FOR SHARE`;
  const [routed] = await resolveTaskRoutes([task], scope, viewer, db);
  if (!routed || routed.assignedTo?.id !== expectedRecipient) return { status: "changed" as const };
  const [current] = await withHandovers([routed], db);
  const at = new Date();
  const window = nudgeWindow(current, viewer, +at);
  if (!window) return { status: "changed" as const };
  if (!window.ready) return { status: "recent" as const, at: new Date(window.last) };
  // An assistant may already have a serializable snapshot taken before
  // this lock. A row lock alone does not invalidate that stale snapshot.
  // Write a new PostgreSQL row version with the same user-visible data,
  // so the competing reader must refresh before creating another alert.
  const claimed = await db.$executeRaw`
    UPDATE "ManualTask" SET "updatedAt" = "updatedAt"
    WHERE id = ${id} AND "createdById" = ${viewer} AND status = 'open'`;
  if (claimed !== 1) return { status: "changed" as const };
  await taskAlert(db, {user: {id: viewer}}, current, expectedRecipient, "task_nudge", at);
  return { status: "sent" as const, at };
}
