import "server-only";
import { z } from "zod";
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { hashPayload } from "@/lib/mcp/actions/persistence";
import { FileRefusal, fileReply } from "@/lib/mcp/actions/reviewed-file";
import { currentSale, liveWriter, reviewedState, reviewSaleChange, type SaleClient, type SaleDb } from "./mcp-reviewed-sale";
import { touchLastActivity } from "./activity";
import { isMcpDeliveryLive } from "./mcp-controls";
import { chaseUpdates, classifyChaseFromCode, pushSignedUpdate, signedUpdateData } from "./chase-echo";
import { applyChaseToTask, nextChaseDueDate, setUkChaseTime, startChaseFromLog } from "./reminders";

const ref = z.string().min(1);
const requestSchema = z.discriminatedUnion("action", [
  z.object({ saleRef: ref, action: z.literal("start_from_log"), logId: ref }).strict(),
  z.object({ saleRef: ref, action: z.literal("mark_chased"), taskIds: z.array(ref).nonempty() }).strict(),
  z.object({ saleRef: ref, action: z.literal("mark_steps"), milestoneCodes: z.array(ref).nonempty() }).strict(),
]);
export type ChaseReview = z.infer<typeof requestSchema>;
const unavailable = () => new FileRefusal("Choose an active reminder or open chase on this sale. Refresh get_sale_tasks.");
const snapshot = (state: unknown) => hashPayload(JSON.parse(JSON.stringify(state)));

async function plan(db: SaleDb, ctx: SaleClient, request: ChaseReview) {
  const { sale, who } = await currentSale(db, ctx, request.saleRef);
  if (sale.status !== "active") throw unavailable();
  const now = new Date();
  const early = request.action === "start_from_log";
  const byTask = request.action === "mark_chased";
  const taskIds = byTask ? [...new Set(request.taskIds)] : [];
  const codes = request.action === "mark_steps" ? [...new Set(request.milestoneCodes)] : [];
  const logs = await db.reminderLog.findMany({
    where: { transactionId: sale.id, status: "active",
      OR: [{ buyerRoundId: null }, { buyerRoundId: sale.activeBuyerRoundId }],
      ...(early ? { id: request.logId }
        : byTask ? { chaseTasks: { some: { id: { in: taskIds }, status: "pending", transactionId: sale.id } } }
        : { reminderRule: { targetMilestoneCode: { in: codes } } }) },
    select: { id: true, updatedAt: true, nextDueDate: true, buyerRoundId: true, snoozedUntil: true,
      reminderRule: { select: { name: true, targetMilestoneCode: true, repeatEveryDays: true } },
      chaseTasks: { where: { status: "pending" }, select: { id: true, transactionId: true, buyerRoundId: true,
        priority: true, chaseCount: true, manualChaseCount: true, lastChasedAt: true, dueDate: true, assignedToId: true } } },
    orderBy: { id: "asc" },
  });
  const done = await db.milestoneCompletion.findMany({
    where: { transactionId: sale.id, state: { in: ["complete", "not_required"] },
      OR: [{ buyerRoundId: null }, { buyerRoundId: sale.activeBuyerRoundId }] },
    select: { milestoneDefinition: { select: { code: true } } },
  });
  const completed = new Set(done.map(m => m.milestoneDefinition.code));
  const chosen = logs.filter(l => {
    const task = l.chaseTasks[0];
    const code = l.reminderRule.targetMilestoneCode;
    if ((code && completed.has(code)) || l.chaseTasks.length > 1) return false;
    if (!task) return early;
    return task.transactionId === sale.id && (!task.buyerRoundId || task.buyerRoundId === sale.activeBuyerRoundId) &&
      (!byTask || taskIds.includes(task.id));
  });
  if (!chosen.length) throw unavailable();
  const targets = chosen.map(l => ({
    logId: l.id, taskId: l.chaseTasks[0]?.id, name: l.reminderRule.name, code: l.reminderRule.targetMilestoneCode,
    next: early ? l.chaseTasks.length ? l.nextDueDate : setUkChaseTime(now)
      : nextChaseDueDate(l.nextDueDate, l.reminderRule.repeatEveryDays, now.getTime()),
  }));
  const skipped = byTask ? taskIds.filter(id => !targets.some(t => t.taskId === id))
    : codes.filter(c => !targets.some(t => t.code === c));

  // TSP's Mark chased can publish a signed client update on the first
  // chase. The manual check-in steps and early-start buttons never do.
  const updates: Array<{ update: ReturnType<typeof chaseUpdates>[number];
    contacts: Array<{ id: string; name: string; roleType: string; portalToken: string | null }> }> = [];
  if (byTask) {
    // Some file reminders predate the first buyer. Prisma's unique input
    // cannot compare a nullable unique column with null.
    const tx = await db.propertyTransaction.findFirstOrThrow({
      where: { id: sale.id, activeBuyerRoundId: sale.activeBuyerRoundId },
      select: { agencyId: true, activeBuyerRoundId: true, propertyAddress: true,
        vendorSolicitorFirm: { select: { name: true } }, purchaserSolicitorFirm: { select: { name: true } },
        contacts: { where: { OR: [{ roleType: "vendor" }, { roleType: "purchaser", buyerRoundId: sale.activeBuyerRoundId }] },
          select: { id: true, name: true, roleType: true, portalToken: true }, orderBy: { id: "asc" } } } });
    for (const log of chosen) {
      const code = log.reminderRule.targetMilestoneCode;
      if (!code || log.chaseTasks[0]?.chaseCount !== 0) continue;
      const side = classifyChaseFromCode(code);
      if (!side) continue;
      for (const update of chaseUpdates({ transactionId: sale.id, code, ...side, actorUserId: who.id }, tx)) {
        const contacts = tx.contacts.filter(c => c.roleType === update.side);
        if (contacts.length) updates.push({ update, contacts });
      }
    }
  }

  const live = updates.length === 0 || await isMcpDeliveryLive();
  const already = early && !!targets[0].taskId;
  const effect = early
    ? already ? "Use the existing open task without changing its date."
      : "Start this task now and clear any snooze. No chase is recorded."
    : "Count one manual chase per selected open task. Move its next reminder and clear any escalation.";
  const notice = !updates.length ? "No client message." : live
    ? "Clients listed below will receive a signed portal update. Installed devices may also get a notification."
    : "Testing only. Client updates and this change will be held.";
  const body = [
    ...targets.map(t => [t.name, "Next reminder " + t.next.toISOString()].join("\n")),
    ...(skipped.length ? [skipped.length + " unavailable selections will be skipped."] : []),
    ...updates.map(({ update, contacts }) => "Portal · " + contacts.map(c => c.name).join(", ") + "\n" + update.content),
  ].join("\n\n");
  return {
    updates, sale, heading: early ? "Start an early chase task" : byTask ? "Mark the selected tasks chased" : "Mark selected steps chased",
    rows: [{ label: "Property", value: sale.propertyAddress }, { label: "Effect", value: effect }, { label: "Client updates", value: notice }],
    bodyLabel: "Selected reminders and any portal wording", body,
    state: snapshot([sale, who.id, who.role, chosen, request, targets, skipped, live, updates]), chaseReview: request,
    save: async () => {
      if (!live) return { note: "Held for testing. No reminder or client update changed.", result: { saved: false, delivery: "intercepted_held" } };
      if (early) {
        const result = await startChaseFromLog(db, ctx.scope, request.logId);
        if (result.transactionId !== sale.id) throw unavailable();
        await touchLastActivity(sale.id, db);
        return { note: already ? "The existing task is ready. No new chase was recorded." :
          "The early task is ready. No message was sent or chase recorded.",
          result: { saved: true, ...result, created: !already } };
      }
      for (const t of targets) {
        if (!t.taskId || !await applyChaseToTask(t.taskId, { transaction: db, origin: "manual" })) throw unavailable();
        const actual = await db.reminderLog.findUniqueOrThrow({ where: { id: t.logId }, select: { nextDueDate: true } });
        if (+actual.nextDueDate !== +t.next) throw unavailable();
      }
      if (!byTask) await touchLastActivity(sale.id, db);
      for (const { update, contacts } of updates) {
        await db.outboundMessage.create({ data: signedUpdateData(update, contacts.map(c => c.id)), select: { id: true } });
      }
      return { note: "Marked the selected open chases and moved their reminders. " +
        (updates.length ? "Portal updates recorded. Device delivery is unconfirmed." : "No client message.") +
        (skipped.length ? " Check skipped selections." : ""),
        result: { saved: true, marked: chosen.length, skipped, targets, portalUpdates: updates.length } };
    },
  };
}

export async function currentChaseReview(ctx: SaleClient, request: ChaseReview) {
  return reviewedState(await plan(prisma, ctx, requestSchema.parse(request))).display;
}

export async function reviewChase(ctx: SaleClient, input: Record<string, unknown>, approvalRef?: string) {
  const request = requestSchema.safeParse(input);
  if (!request.success) return fileReply("Choose one sale. Pass only the log, pending tasks or selected step codes for that action.",
    { applicable: false });
  const pending: { review?: Awaited<ReturnType<typeof plan>> } = {};
  const response = await reviewSaleChange(ctx, "manage_chase", request.data, approvalRef, async (db, fresh) => {
    pending.review = await plan(db, fresh, request.data);
    return pending.review;
  });
  const review = pending.review;
  if (!approvalRef || !review || !JSON.parse(response.content[1].text).saved) return response;
  try {
    revalidatePath("/agent/work-queue");
    revalidatePath("/agent/transactions/" + review.sale.id);
  } catch { /* No Next cache on the isolated server. */ }
  await pushReviewedUpdates(ctx, review.sale, review.updates);
  return response;
}

export async function pushReviewedUpdates(
  ctx: SaleClient,
  reviewedSale: Awaited<ReturnType<typeof currentSale>>["sale"],
  updates: Array<{ update: Parameters<typeof pushSignedUpdate>[0]; contacts: Array<{ id: string; portalToken: string | null }> }>,
) {
  // The signed portal entries committed with the reviewed change. As in TSP, optional
  // device pushes are best-effort. Never use a newer buyer or device link.
  for (const { update, contacts } of updates) {
    try {
      const fresh = await liveWriter(ctx.mcp, ctx.actor.userId, ctx.actor.grantId!);
      const { sale } = await currentSale(prisma, fresh, reviewedSale.id);
      if (snapshot(sale) !== snapshot(reviewedSale) || !await isMcpDeliveryLive()) break;
      const recipients = await prisma.contact.findMany({
        where: { propertyTransactionId: sale.id, roleType: update.side, id: { in: contacts.map(c => c.id) },
          ...(update.side === "purchaser" ? { buyerRoundId: sale.activeBuyerRoundId } : {}) },
        select: { id: true, portalToken: true },
      });
      pushSignedUpdate(update, recipients.filter(c => contacts.some(t => t.id === c.id && t.portalToken === c.portalToken)));
    } catch { break; }
  }
}
