import "server-only";
import { revalidatePath } from "next/cache";
import { planAction, type ExchangePlanAction } from "@/lib/mcp/actions/exchange-plan";
import { isExchangeDayActive } from "./exchange-day";
import { EXCHANGE_DAY_GATE_CODE, EXCHANGE_READY_CODES, resolveExchangeDayGate } from "@/lib/milestones/display-stages";
import { isWorkingDay } from "@/lib/emails/working-hours";
import { prisma } from "@/lib/prisma";
import { scopeTransactionWhere } from "@/lib/security/access-scope";
import { hashPayload } from "@/lib/mcp/actions/persistence";
import { FileRefusal } from "@/lib/mcp/actions/reviewed-file";
import { currentSale, reviewedState, reviewSaleChange, type SaleDb, type SaleClient, type SaleReview } from "./mcp-reviewed-sale";
import { mcpActivityScope } from "./mcp-bell";
import { getManagedChainSiblingIds } from "./chains";
import { forRound, milestoneScopeWhere } from "./milestone-scope";
import { isExchangeOverdueStuck, projectExpectedExchangeDate, refreshExpectedExchangeDate } from "./exchange-prediction";
import { recordPredictionChangeIfMoved, predictionChanged } from "./exchange-prediction-history";
import { buildTxWhere, exchangeReadyMap } from "./hub";
import { rollToBusinessDay } from "./fees";
import { logActivity } from "./activity";
import { exchangeDatePortalNote } from "./portal";
import { reminderWakeTime } from "@/lib/reminders/snooze-time";
import { toUKDateStr } from "@/lib/utils";

const refuse = () => new FileRefusal("Check the active sale, linked files and current expected exchange date in TSP.");
const day = (value?: Date | null) => value?.toISOString().slice(0,10) ?? null;
const format = (date: Date) => date.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "Europe/London" });


async function details(db: SaleDb, ctx: SaleClient, saleRef: string) {
  const { sale, who } = await currentSale(db, ctx, saleRef);
  if (sale.status !== "active") throw refuse();
  const dates = await db.propertyTransaction.findFirstOrThrow({
    where: { AND: [scopeTransactionWhere(ctx.scope), { id: saleRef, status: "active", isDemo: false }] },
    select: { overridePredictedDate: true, expectedExchangeDate: true, exchangeReminderSnoozedUntil: true,
      exchangedAt: true, exchangeDayStartedAt: true, exchangeDayCancelledAt: true, chainLink: { select: { chainId: true } }, updatedAt: true },
  });
  if (dates.exchangedAt) throw refuse();
  const progress = await db.milestoneCompletion.aggregate({
    where: { transactionId: saleRef, ...milestoneScopeWhere(forRound(sale.activeBuyerRoundId, saleRef)), state: "complete" },
    _max: { completedAt: true },
  });
  const effective = dates.overridePredictedDate ?? dates.expectedExchangeDate;
  const lastMilestoneConfirmedAt = progress._max.completedAt;
  const overdue = isExchangeOverdueStuck({ ...dates, lastMilestoneConfirmedAt }).stuck;
  return { sale, who, dates, effective, overdue, lastMilestoneConfirmedAt };
}

async function primary(db: SaleDb, ctx: SaleClient, saleRef: string) {
  const main = await details(db, ctx, saleRef);
  const { sale, dates, overdue } = main;
  const snoozed = dates.exchangeReminderSnoozedUntil;
  const { vis, files } = await mcpActivityScope(ctx.mcp, ctx.scope, ctx.actor.userId);
  const handles = sale.serviceType === (vis.internalMode ? "outsourced" : "self_managed") &&
    !!await db.propertyTransaction.findFirst({
      where: { AND: [files, buildTxWhere(vis), { id: sale.id }] }, select: { id: true },
    });
  const reminder = handles && overdue && (!snoozed || snoozed <= new Date());
  const ready = reminder ? (await exchangeReadyMap([sale.id], vis, db, files)).get(sale.id) === true : null;
  return { ...main, reminder, ready };
}

// Match the file header's current-round milestone view. This is separate from
// the Hub's overdue reminder and from clients giving authority to solicitors.
async function exchangeReadiness(ctx: SaleClient, sale: Awaited<ReturnType<typeof currentSale>>["sale"]) {
  const row = await prisma.propertyTransaction.findFirst({
    where: { AND: [scopeTransactionWhere(ctx.scope), {
      id: sale.id, activeBuyerRoundId: sale.activeBuyerRoundId, isDemo: false, status: "active", exchangedAt: null,
    }] },
    select: {
      completionDate: true, exchangeDayStartedAt: true, exchangeDayCancelledAt: true, exchangedAt: true,
      milestoneCompletions: {
        where: {
          AND: [milestoneScopeWhere(forRound(sale.activeBuyerRoundId, sale.id)),
            { milestoneDefinition: { code: { in: [EXCHANGE_DAY_GATE_CODE, ...EXCHANGE_READY_CODES] } } }],
        },
        select: { state: true, milestoneDefinition: { select: { code: true } } },
      },
    },
  });
  if (!row) throw refuse();
  const now = new Date();
  const steps = row.milestoneCompletions.map(m => ({
    code: m.milestoneDefinition.code, isComplete: m.state === "complete", isNotRequired: m.state === "not_required",
  }));
  const gate = resolveExchangeDayGate(steps);
  const completionDate = row.completionDate ? toUKDateStr(row.completionDate) : null;
  return {
    exchangeDayActive: isExchangeDayActive(row, now),
    exchangeReadiness: {
      ...gate,
      enquiriesSettled: steps.some(step => step.code === EXCHANGE_DAY_GATE_CODE && (step.isComplete || step.isNotRequired)),
      workingDay: isWorkingDay(now), asOfUK: toUKDateStr(now), completionDate,
      completionDateNeeded: !completionDate || completionDate < toUKDateStr(now),
      nextStepInTsp: true,
    },
  };
}

export async function readExchangePlan(ctx: SaleClient, saleRef: string) {
  try {
    const main = await primary(prisma, ctx, saleRef);
    const readiness = await exchangeReadiness(ctx, main.sale);
    const fresh = await currentSale(prisma, ctx, saleRef);
    if (hashPayload(main.sale) !== hashPayload(fresh.sale)) return null;
    return {
      storedEstimate: day(main.dates.expectedExchangeDate), manualDate: day(main.dates.overridePredictedDate),
      overdue: main.overdue, reminder: main.reminder, snoozedUntil: main.dates.exchangeReminderSnoozedUntil,
      ...readiness,
      canRecalculateReminder: main.reminder && !main.ready, readyOnHub: main.ready,
    };
  } catch (error) {
    if (error instanceof FileRefusal) return null;
    throw error;
  }
}

function versionOf(item: Awaited<ReturnType<typeof details>>) {
  const { sale, dates, lastMilestoneConfirmedAt } = item;
  return { sale, override: dates.overridePredictedDate?.toISOString() ?? null,
    estimate: dates.expectedExchangeDate?.toISOString() ?? null, snoozed: dates.exchangeReminderSnoozedUntil?.toISOString() ?? null,
    lastMilestone: lastMilestoneConfirmedAt?.toISOString() ?? null,
    edited: dates.updatedAt.toISOString(), chain: dates.chainLink?.chainId ?? null };
}

async function prepare(db: SaleDb, ctx: SaleClient, request: ExchangePlanAction): Promise<SaleReview> {
  const { saleRef, change } = request;
  const main = await primary(db, ctx, saleRef);
  const { who } = main;
  const start = new Date();
  const today = toUKDateStr(start);
  const readout = { label: "File", value: main.sale.propertyAddress };
  if (change.operation === "snooze") {
    if (!main.reminder) throw refuse();
    // Classic uses four elapsed days. The dated Hub choice uses the normal
    // reminder calendar, including the UK 6am wake-up and non-working days.
    const until = change.until ? reminderWakeTime({ untilISO: change.until }, start)
      : new Date(start.getTime() + 4 * 86400000);
    if (until <= start) throw refuse();
    return {
      heading: "Snooze the exchange reminder?",
      rows: [readout, { label: "Expected exchange", value: day(main.effective) ?? "None" },
        { label: "Snooze", value: change.until ? "Until 6am UK time on " + toUKDateStr(until) : "Four days from saving" }],
      body: "Hide the overdue exchange reminder on the Hub for this file. The expected date and other sales stay the same.",
      state: { file: versionOf(main), today, until: change.until ? until.toISOString() : null },
      exchangePlan: request,
      save: async () => {
        await db.propertyTransaction.update({ where: { id: saleRef }, data: { exchangeReminderSnoozedUntil: until } });
        return { note: "The Hub reminder was snoozed. No dates changed.", result: { snoozedUntil: until.toISOString() } };
      },
    };
  }
  const recalc = change.operation === "recalculate";
  const clear = change.operation === "clear";
  if ((recalc && (!main.reminder || main.ready)) || (clear && !main.dates.overridePredictedDate) ||
      (change.operation === "set" && main.overdue) ||
      (change.operation === "revise" && !main.overdue)) throw refuse();

  const related = clear ? [] : (await getManagedChainSiblingIds(saleRef, ctx.scope, db)).sort();
  const items: Awaited<ReturnType<typeof details>>[] = [main];
  for (const id of related) {
    const linked = await details(db, ctx, id);
    if (linked.sale.agencyId !== main.sale.agencyId || !main.dates.chainLink ||
        main.dates.chainLink.chainId !== linked.dates.chainLink?.chainId) throw refuse();
    items.push(linked);
  }
  const forecasts = new Map<string,Date>();
  if (recalc) {
    for (const item of items) {
      const projection = await projectExpectedExchangeDate(item.sale.id, db);
      if (!projection) throw refuse();
      forecasts.set(item.sale.id, projection.predicted);
    }
  }
  const group = items.length > 1;
  const proposed = "date" in change ? rollToBusinessDay(new Date(change.date)) :
    recalc ? rollToBusinessDay(new Date(Math.max(...[...forecasts.values()].map(d => +d)))) : null;
  const override = !recalc || group ? proposed : null;
  const after = proposed ?? main.dates.expectedExchangeDate;
  const summary = [readout,
    { label: "Expected now", value: day(main.effective) ?? "No stored date" },
    ...("date" in change && day(proposed) !== change.date ? [{ label: "Requested", value: change.date + " (moved to the next business day)" }] : []),
    { label: clear ? "Stored estimate" : "Proposed date", value: day(after) ?? "No stored estimate" },
    ...(change.operation === "revise" ? [{ label: "You confirmed", value: "Both parties have been told." }] : []),
    { label: "Files", value: group ? String(items.length) + " eligible sales in this chain" : "This sale only" },
  ];
  const changes: Array<{
    current: ReturnType<typeof versionOf>;
    dates: typeof main.dates;
    reset: boolean;
    note: Awaited<ReturnType<typeof exchangeDatePortalNote>>;
    audience: Array<{ id: string; name: string; roleType: string }>;
    caption: string;
    estimate: string | null;
  }> = [];
  for (const item of items) {
    const { sale, dates, effective } = item;
    const next = clear ? item.dates.expectedExchangeDate : proposed;
    const note = proposed && effective && predictionChanged(effective, proposed)
      ? await exchangeDatePortalNote(db, sale.id, proposed, who.id) : undefined;
    const audience = note ? await db.contact.findMany({
      where: { propertyTransactionId: sale.id, id: { in: note.contactIds } },
      select: { id: true, name: true, roleType: true }, orderBy: { id: "asc" },
    }) : [];
    if (note && audience.length !== note.contactIds.length) throw refuse();
    // A contact with no round cannot establish a current buyer when the
    // active round is missing. Do not confirm this audience on anyone's behalf.
    if (!sale.activeBuyerRoundId && audience.some(person => person.roleType === "purchaser")) throw refuse();
    const reset = recalc || sale.id !== saleRef;
    const caption = [sale.propertyAddress, (day(effective) ?? "No date") + " to " + (day(next) ?? "no stored date"),
      reset && dates.exchangeReminderSnoozedUntil ? "Clear the reminder snooze." : "",
      note ? "Portal update for " + audience.map(p => p.name + (p.roleType === "vendor" ? " (seller)" : " (buyer)")).join(", ") : "No portal message."];
    changes.push({ current: versionOf(item), dates, reset, note, audience, caption: caption.filter(Boolean).join("\n"),
      estimate: day(forecasts.get(sale.id)) });
  }
  const posted = changes.find(row => row.note)?.note;
  const explanation = clear ? "Remove this file’s manual date and use the system estimate." :
    recalc ? group ? "Update each forecast and set all the listed sales to the latest estimate."
      : "Remove the manual date and calculate a new estimate from current progress." :
      "Use this date as the expected exchange date. This does not confirm exchange.";
  const body = [explanation, ...changes.map(c => c.caption), posted ? "Client portal wording\n" + posted.content : ""].filter(Boolean).join("\n\n");
  return {
    heading: clear ? "Remove the expected date override?" : recalc ? "Recalculate expected exchange?" : "Change expected exchange?",
    rows: summary, body, bodyLabel: "Changes and portal messages", exchangePlan: request,
    state: { today, change, proposed: day(proposed), after: day(after), overdue: main.overdue,
      files: changes.map(({ current, audience, reset, estimate }) => ({ current, audience, reset, estimate })) },
    save: async () => {
      for (const row of changes) {
        const id = row.current.sale.id;
        if (recalc) {
          const estimate = await refreshExpectedExchangeDate(id, db);
          if (!estimate || day(estimate) !== row.estimate) throw refuse();
        }
        await db.propertyTransaction.update({ where: { id },
          data: { overridePredictedDate: override, ...(row.reset ? { exchangeReminderSnoozedUntil: null } : {}) } });
        if (!recalc || group) await recordPredictionChangeIfMoved(db, {
          transactionId: id, field: "overridePredictedDate", previousDate: row.dates.overridePredictedDate,
          predictedDate: override, source: override ? "manual_override" : "override_cleared",
          isOverride: true, changedByUserId: who.id,
        });
        if (row.note) await db.outboundMessage.create({ data: row.note });
        const verb = recalc ? "recalculated" : change.operation === "revise" ? "updated" : "set";
        const text = proposed ? "Expected exchange date " + verb + " to " + format(proposed) +
          (id !== saleRef ? " and synced across the chain." : ".") : "Expected exchange date removed.";
        await logActivity(id, text, who.id, db);
      }
      return { note: "Expected dates saved. No exchange was confirmed.", result: { files: items.length,
        storedDate: day(after), manualDate: day(override), portalMessages: changes.filter(c => c.note).length } };
    },
  };
}

export async function currentExchangeReview(ctx: SaleClient, request: ExchangePlanAction) {
  return reviewedState(await prepare(prisma, ctx, planAction.parse(request))).display;
}

export async function changeExchangePlan(ctx: SaleClient, request: ExchangePlanAction, approvalRef?: string) {
  const input = planAction.parse(request);
  const result = await reviewSaleChange(ctx, "change_exchange_plan", input, approvalRef, (db, fresh) => prepare(db, fresh, input));
  if (approvalRef && JSON.parse(result.content[1].text).executed === true) {
    try {
      revalidatePath("/agent/hub", "page");
      revalidatePath("/agent/transactions/[id]", "layout");
    } catch { /* No Next request in acceptance checks. */ }
  }
  return result;
}
