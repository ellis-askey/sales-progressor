import "server-only";
import { isDeepStrictEqual } from "node:util";
import { canUseMessages, fileInMessagesPilot } from "@/lib/agency-features/messages";
import { prisma } from "@/lib/prisma";
import { fileProgressorLabel } from "@/lib/progression/identity";
import { countActionable } from "@/lib/reminders/classify";
import { getFileSetup } from "./file-setup";
import { mcpActivityScope } from "./mcp-bell";
import { currentSale, type SaleClient } from "./mcp-reviewed-sale";
import { linkedTaskWhere } from "./mcp-tasks";
import { forRound, milestoneScopeWhere } from "./milestone-scope";

// getReminderLogsForTransaction also repairs orphaned logs and chase tasks.
// A navigation request must only count, even on an inconsistent file.
async function counts(ctx: SaleClient, sale: Awaited<ReturnType<typeof currentSale>>["sale"]) {
  const { files, live, session } = await mcpActivityScope(ctx.mcp, ctx.scope, ctx.actor.userId);
  const transactionId = sale.id;
  const active = sale.activeBuyerRoundId;
  const round = { OR: [{ buyerRoundId: null }, ...(active ? [{ buyerRoundId: active }] : [])] };
  const data = await ctx.mcp.withScopeAndActor(ctx.scope, ctx.actor.userId, async db => {
    const file = await db.propertyTransaction.findFirstOrThrow({
      where: { ...files, id: transactionId, activeBuyerRoundId: active, status: sale.status },
      select: { createdAt: true },
    });
    const todos = await db.manualTask.count({
      where: { ...linkedTaskWhere(ctx.scope, live.id), transactionId, status: "open",
        isInternalSelfAssigned: false, sourceMessageId: null,
        ...(live.role === "sales_progressor" && { isAgentRequest: true }) },
    });
    if (sale.status === "on_hold") return { ...file, todos, reminders: 0 };
    const logs = await db.reminderLog.findMany({
      where: { transactionId, status: "active", ...round },
      select: { status: true, nextDueDate: true, snoozedUntil: true,
        reminderRule: { select: { targetMilestoneCode: true } },
        chaseTasks: { where: { transactionId, status: "pending", ...round }, orderBy: { createdAt: "desc" }, take: 1,
          select: { status: true, priority: true, chaseCount: true } },
      },
    });
    const done = await db.milestoneCompletion.findMany({
      where: { transactionId, state: { in: ["complete", "not_required"] },
        ...milestoneScopeWhere(forRound(active, transactionId)) },
      select: { milestoneDefinition: { select: { code: true } } },
    });
    const satisfied = new Set(done.map(item => item.milestoneDefinition.code));
    const reminders = countActionable(logs.filter(log => {
      const target = log.reminderRule.targetMilestoneCode;
      return !target || !satisfied.has(target);
    }));
    return { ...file, todos, reminders };
  });
  return { ...data, live, session };
}

// Mirror the file layout for connected professionals. Link to authenticated
// file pages only. Neither document contents nor a client's portal URL belong here.
export async function readFileSections(ctx: SaleClient, saleRef: string) {
  try {
    if (!ctx.baseUrl || saleRef === "." || saleRef === "..") return null;
    const base = new URL(ctx.baseUrl);
    if (base.username || base.password || (base.protocol !== "https:" &&
      !(base.protocol === "http:" && ["localhost", "127.0.0.1", "[::1]"].includes(base.hostname)))) return null;
    const initial = await currentSale(prisma, ctx, saleRef);
    const { sale, who } = initial;
    const { live, session, createdAt, todos, reminders } = await counts(ctx, sale);
    if (!isDeepStrictEqual(live, who)) return null;
    const business = live.role === "sales_progressor" && sale.progressionBusinessId &&
      live.progressionBusinessId === sale.progressionBusinessId
      ? await prisma.progressionBusiness.findFirst({
        where: { id: sale.progressionBusinessId }, select: { name: true, shortName: true, isTsp: true },
      }) : null;
    const chase = (!!session.user.agencyId && sale.serviceType === "self_managed") || !!fileProgressorLabel(business);
    const messages = canUseMessages(session) && fileInMessagesPilot(sale.id);
    const setup = await getFileSetup(sale.id, { scope: ctx.scope, buyerRoundId: sale.activeBuyerRoundId });
    if (!setup.values || !isDeepStrictEqual(initial, await currentSale(prisma, ctx, saleRef))) return null;

    const mature = Date.now() - createdAt.getTime() > 14 * 24 * 60 * 60 * 1000;
    const file = "/agent/transactions/" + encodeURIComponent(sale.id);
    const section = (key: string, label: string, count?: number) => ({
      key, label, url: new URL(key === "overview" ? file : file + "/" + key, base.origin).href,
      ...(count !== undefined && { count }),
    });
    const setupTab = section("setup", "File setup", setup.remaining);
    return { saleRef, sections: [
      section("overview", "Overview"),
      ...(mature ? [] : [setupTab]),
      section("milestones", "Activity"),
      section("chain", "Chain"),
      section("reminders", "Reminders", reminders),
      ...(chase ? [section("chase", "Chase timeline")] : []),
      section("todos", "To-Do", todos),
      section("documents", "Documents"),
      ...(mature ? [setupTab] : []),
      ...(messages ? [section("messages", "Messages")] : []),
      section("client-portal", "Client portal"),
    ] };
  } catch {
    return null;
  }
}
