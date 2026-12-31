import "server-only";
import { prisma } from "@/lib/prisma";
import { toUKDateStr } from "@/lib/utils";
import { isLondonWeekday } from "@/lib/emails/working-hours";
import { hashPayload } from "@/lib/mcp/actions/persistence";
import { FileRefusal, type FileContext } from "@/lib/mcp/actions/reviewed-file";
import { buildTxWhere, emailScopeForFiles, type EmailScopeInput } from "./automated-emails-scope";
import { getUpcomingForecast, type PredictedItem } from "./automated-emails-upcoming";
import { buildChasePreview } from "./chase-preview";
import { targetKeyFor } from "./chase-overrides";
import { plainMailCopy } from "./mcp-mail-preview";
import { mcpActivityScope } from "./mcp-bell";
import { forRound, milestoneScopeWhere } from "./milestone-scope";

type Viewer = Pick<FileContext, "scope" | "actor" | "mcp" | "canOpen">;
type Options = {
  saleRef?: string; mineOnly?: boolean; search?: string; fromDate?: string;
  recipientRoles?: string[]; limit?: number; offset?: number; emailRef?: string;
};
const deny = () => new FileRefusal("Check the current Auto emails forecast and file access.");

async function visibleBook(ctx: Viewer, options: Options) {
  const { live, files } = await mcpActivityScope(ctx.mcp, ctx.scope, ctx.actor.userId);
  const { role, id: userId, agencyId } = live;
  if (role !== "director" && role !== "negotiator" && role !== "sales_progressor") throw deny();
  const input: EmailScopeInput = { role, userId, agencyId, fileId: options.saleRef,
    mineOnly: role === "director" && !!options.mineOnly, accessScope: ctx.scope };
  const sales = await ctx.mcp.withScopeAndActor(ctx.scope, userId, tx => tx.propertyTransaction.findMany({
    where: { AND: [files, buildTxWhere(input), { status: "active", isDemo: false }] },
    select: { id: true, propertyAddress: true, agentUserId: true, assignedUserId: true, activeBuyerRoundId: true },
    orderBy: { id: "asc" },
  }));
  if (options.saleRef && (!sales.length || !await ctx.canOpen(sales[0]))) throw deny();
  return { sales, input };
}

// Do not use the navigation cache. A shared forecast may have been populated
// before reassignment. Only pass files returned by the restricted connection.
async function calculate(ctx: Viewer, options: Options) {
  const { sales, input } = await visibleBook(ctx, options);
  const scoped = emailScopeForFiles(sales);
  const forecast = await getUpcomingForecast(input, scoped);
  const predicted = forecast.predicted.flatMap(batch => batch.items);
  const ids = [...new Set([...predicted, ...forecast.exhausted].map(row => row.txId))];
  const used = new Set(ids);
  const targets = sales.filter(s => used.has(s.id));
  const valid = await prisma.propertyTransaction.findMany({
    where: { AND: [buildTxWhere(input), { id: { in: ids }, status: "active", isDemo: false }] },
    select: { id: true, activeBuyerRoundId: true, activeBuyerRound: { select: { roundNumber: true, createdAt: true } },
      contacts: { where: { roleType: { in: ["vendor", "purchaser"] } },
        select: { id: true, name: true, roleType: true, buyerRoundId: true } } },
  });
  const files = new Map(valid.map(f => [f.id, f]));
  if (valid.length !== targets.length || targets.some(s => files.get(s.id)?.activeBuyerRoundId !== s.activeBuyerRoundId)) throw deny();
  const stateIds = forecast.exhausted.filter(i => i.kind === "client").map(i => i.id.slice("client-".length));
  const [steps, clients, solicitors] = await Promise.all([
    ids.length ? prisma.milestoneCompletion.findMany({
      where: { state: "available", OR: targets.map(t => ({
        transactionId: t.id, ...milestoneScopeWhere(forRound(t.activeBuyerRoundId, t.id)),
      })) },
      select: { transactionId: true, milestoneDefinition: { select: { code: true } } },
    }) : [],
    stateIds.length ? prisma.clientChaseState.findMany({
      where: { id: { in: stateIds }, transactionId: { in: ids } },
      select: { id: true, transactionId: true, contactId: true, milestoneCode: true, buyerRoundId: true },
    }) : [],
    ids.length ? prisma.solicitorChaseState.findMany({
      where: { transactionId: { in: ids }, chaseCount: { gt: 0 } },
      select: { id: true, transactionId: true, milestoneCode: true, lastChasedAt: true },
    }) : [],
  ]);
  const available = new Set(steps.map(s => s.transactionId + ":" + s.milestoneDefinition.code));
  const states = new Map(clients.map(c => ["client-" + c.id, c]));
  const allowedSolicitor = new Set(solicitors.filter(s => {
    const round = files.get(s.transactionId)?.activeBuyerRound;
    return available.has(s.transactionId + ":" + s.milestoneCode) &&
      (!round || round.roundNumber === 1 || (s.lastChasedAt && s.lastChasedAt >= round.createdAt));
  }).map(s => "sol-" + s.id));
  const contact = (id: string, contactId: string | null) => {
    const file = files.get(id);
    return file?.contacts.find(c => c.id === contactId && (c.roleType === "vendor" || c.buyerRoundId === file.activeBuyerRoundId));
  };
  const eligible = predicted.filter(p => {
    if (p.kind === "solicitor") return allowedSolicitor.has(p.id);
    const person = contact(p.txId, p.contactId);
    return person && person.name === p.recipientName && person.roleType === p.recipientRole &&
      available.has(p.txId + ":" + p.milestoneCode);
  });
  const handovers = forecast.exhausted.flatMap(row => {
    const state = states.get(row.id);
    const recipient = state && state.transactionId === row.txId ? contact(row.txId, state.contactId) : null;
    if (row.kind === "client" ? !recipient || !state || !available.has(row.txId + ":" + state.milestoneCode) ||
      (state.buyerRoundId !== null && state.buyerRoundId !== files.get(row.txId)?.activeBuyerRoundId)
      : !allowedSolicitor.has(row.id)) return [];
    return [{ saleRef: row.txId, address: row.address, recipient: recipient?.name ?? row.recipientLabel,
      role: recipient?.roleType ?? "solicitor", step: row.milestoneLabel, kind: "needs_team" as const,
      chasesSent: row.chasesSent, cap: row.cap, daysOutstanding: row.daysOutstanding, lastChaseAt: row.lastChaseAt }];
  });
  const reference = (p: PredictedItem) => hashPayload(["outbox", p.id, files.get(p.txId)?.activeBuyerRoundId,
    p.milestoneCode, p.recipientName, p.chaseNumber, toUKDateStr(p.predictedFor)]);
  return { sales, eligible, handovers, files, reference, truncated: forecast.truncated, incomplete: !!forecast.incomplete };
}

async function preview(p: PredictedItem, round?: { roundNumber: number; createdAt: Date } | null) {
  const target = p.kind === "client" && p.contactId ? { kind: "client" as const, contactId: p.contactId }
    : p.kind === "solicitor" && p.side ? { kind: "solicitor" as const, side: p.side } : null;
  if (!target) throw deny();
  const key = { transactionId: p.txId, targetKey: targetKeyFor(target), milestoneCode: p.milestoneCode };
  const edit = await prisma.chaseEmailOverride.findUnique({
    where: { transactionId_targetKey_milestoneCode: key }, select: { skipNext: true, updatedAt: true },
  });
  if (edit && round && round.roundNumber > 1 && edit.updatedAt < round.createdAt) throw deny();
  const message = await buildChasePreview({ transactionId: p.txId, milestoneCode: p.milestoneCode, target });
  if (!message.ok) throw deny();
  return { recipient: message.recipientName, role: message.recipientRole, step: p.milestoneLabel,
    subject: plainMailCopy(message.subject), text: plainMailCopy(message.text), skipped: !!edit?.skipNext,
    estimatedDay: toUKDateStr(p.predictedFor), copy: "One forecast step. Other steps may share the same email." };
}

// The MCP role deliberately cannot read account preferences. Check the
// signed-in actor through its own-row policy first. The app service tests
// one appearance flag and returns only configured times, never preferences.
export async function outboxChaseTimes(ctx: Viewer) {
  const { resolveAuthorizedUserIds, EXPERIMENTAL_APPEARANCE_PREF_KEY } = await import("@/lib/agent/experimental-appearance");
  const { configuredChaseRuns } = await import("./configured-chases");
  const id = ctx.actor.userId;
  if (!(await resolveAuthorizedUserIds()).has(id)) return;
  const live = await ctx.mcp.readIdentity(id);
  if (!live || live.id !== id || live.deactivatedAt) throw deny();
  const enabled = await prisma.user.findFirst({
    where: {
      id, role: live.role, agencyId: live.agencyId, progressionBusinessId: live.progressionBusinessId,
      progressionBusinessRole: live.progressionBusinessRole, sessionVersion: live.sessionVersion, deactivatedAt: null,
      agentPreferences: { path: [EXPERIMENTAL_APPEARANCE_PREF_KEY], equals: true },
    },
    select: { id: true },
  });
  if (enabled) return configuredChaseRuns(new Date());
}

export async function readOutboxForecast(ctx: Viewer, options: Options) {
  if (options.emailRef && !options.saleRef) throw deny();
  const data = await calculate(ctx, options);
  const { eligible, reference } = data;
  const chosen = options.emailRef ? eligible.find(p => p.txId === options.saleRef && reference(p) === options.emailRef) : null;
  if (options.emailRef && !chosen) throw deny();
  const message = chosen && await preview(chosen, data.files.get(chosen.txId)?.activeBuyerRound);
  // Reconnect the projection to today's permitted book after the slower
  // per-sale render. A changed buyer or assignment invalidates the read.
  if (hashPayload((await visibleBook(ctx, options)).sales) !== hashPayload(data.sales)) throw deny();
  if (message) return { available: true, saleRef: options.saleRef, source: "forecast", emailRef: options.emailRef, ...message };
  const match = (r: { address: string; step: string; recipient: string; role: string }) =>
    (!options.recipientRoles || options.recipientRoles.includes(r.role)) &&
    (!options.search || [r.address, r.step, r.recipient].some(s => s.toLowerCase().includes(options.search!.toLowerCase())));
  const predictions = eligible.map(p => ({ saleRef: p.txId, emailRef: reference(p), kind: "estimate" as const,
    address: p.address, recipient: p.recipientName, role: p.recipientRole, step: p.milestoneLabel,
    chaseNumber: p.chaseNumber, cap: p.chaseMax, estimatedDay: toUKDateStr(p.predictedFor),
  })).filter(p => match(p) && (!options.fromDate || p.estimatedDay >= options.fromDate));
  const attention = data.handovers.filter(r => match(r) && !options.fromDate);
  const now = new Date();
  const dueToday = isLondonWeekday(now) ? predictions.filter(r => r.estimatedDay <= toUKDateStr(now)).length : 0;
  const start = options.offset ?? 0;
  const end = start + (options.limit ?? 25);
  const items = [...predictions, ...attention];
  return { available: true, source: "forecast", predicted: predictions.length, dueToday,
    needsTeam: attention.length, truncated: data.truncated, incomplete: data.incomplete,
    items: items.slice(start, end), nextOffset: end < items.length ? end : null };
}
