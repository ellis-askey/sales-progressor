import "server-only";
import { hashPayload } from "@/lib/mcp/actions/persistence";
import { FileRefusal } from "@/lib/mcp/actions/reviewed-file";
import { prisma } from "@/lib/prisma";
import { currentSale, type SaleClient } from "./mcp-reviewed-sale";
import { plainMailCopy } from "./mcp-mail-preview";
import { mcpActivityScope } from "./mcp-bell";
import { getAgentReminderLogs } from "./reminders";
import { resolveAutopilot } from "./reminder-autopilot";
import { renderAutoChasePreview } from "./auto-chase-preview";

const unavailable = () => new FileRefusal("Check the current sale and active reminders.");

async function reminderRows(ctx: SaleClient, saleRef: string) {
  const { vis } = await mcpActivityScope(ctx.mcp, ctx.scope, ctx.actor.userId);
  const { sale } = await currentSale(prisma, ctx, saleRef);
  if (sale.status !== "active") throw unavailable();
  const [logs, settings, agency] = await Promise.all([
    getAgentReminderLogs(vis, { transactionId: saleRef, readOnly: true }),
    prisma.solicitorChaseSettings.findFirst({ select: { enabledByDefault: true } }),
    sale.agencyId ? prisma.agency.findUnique({ where: { id: sale.agencyId },
      select: { id: true, chaseEmailsEnabled: true, solicitorChaseEnabled: true } }) : null,
  ]);
  if (logs.some(l => l.transaction.id !== sale.id || l.transaction.activeBuyerRoundId !== sale.activeBuyerRoundId)) throw unavailable();
  const auto = resolveAutopilot(logs, {
    clientChaseEnabled: process.env.CLIENT_CHASE_ENABLED === "true",
    solicitorGlobalEnabled: settings?.enabledByDefault ?? false,
    agencyClientChase: new Map(agency ? [[agency.id, agency.chaseEmailsEnabled]] : []),
    agencySolicitorChase: new Map(agency ? [[agency.id, agency.solicitorChaseEnabled]] : []),
  });
  const now = new Date();
  const entries = logs.flatMap(l => {
    const a = auto.get(l.id);
    const code = l.reminderRule.targetMilestoneCode;
    if (a?.kind !== "auto" || !code || (l.snoozedUntil && l.snoozedUntil > now)) return [];
    const side = code.startsWith("PM") ? "purchaser" : "vendor";
    const tx = l.transaction;
    const label = l.reminderRule.name;
    const data = { logId: l.id, code, label, side, pipeline: a.pipeline, nextSend: a.nextSend,
      pausedUntil: a.pausedUntil ?? null, dueAt: l.nextDueDate };
    if (a.pipeline === "solicitor") {
      const firm = side === "vendor" ? tx.vendorSolicitorFirm : tx.purchaserSolicitorFirm;
      const person = side === "vendor" ? tx.vendorSolicitorContact : tx.purchaserSolicitorContact;
      return [{ ...data, contactId: person?.id, recipient: firm?.name ?? person?.name ?? "Solicitor" }];
    }
    return tx.contacts.filter(c => c.roleType === side && (side === "vendor" || c.buyerRoundId === sale.activeBuyerRoundId) &&
      c.portalToken && c.email && !c.emailBouncedAt && !c.unsubscribedAt &&
      (!c.chasesPausedUntil || c.chasesPausedUntil <= new Date(a.nextSend))).map(c => ({ ...data, contactId: c.id as string | undefined, recipient: c.name }));
  });
  const rows = entries.map(row => {
    const parts = row.pipeline === "client" ? entries.filter(item => item.pipeline === row.pipeline &&
      item.side === row.side && item.contactId === row.contactId && item.nextSend === row.nextSend) : [row];
    const logIds = parts.map(p => p.logId).sort();
    const steps = [...new Set(parts.map(p => p.label))];
    const emailRef = hashPayload(["reminder", sale.id, sale.activeBuyerRoundId, row, logIds, steps]);
    return { logIds, contactId: row.contactId, code: row.code, side: row.side,
      view: { emailRef, saleRef: sale.id, step: row.label, recipient: row.recipient, pipeline: row.pipeline,
        estimatedAt: row.nextSend, pausedUntil: row.pausedUntil, logId: row.logId, steps } };
  });
  return { rows, sale };
}

// This is the reminder card's grouped projection, distinct from the Outbox
// estimates. Refresh it before releasing a single preview. Never sign the
// assistant into a portal, advance a reminder or materialise a pending task.
export async function readReminderForecast(ctx: SaleClient, saleRef: string, emailRef?: string, offset = 0, limit = 25) {
  const { rows, sale } = await reminderRows(ctx, saleRef);
  if (!emailRef) {
    const again = await currentSale(prisma, ctx, saleRef);
    if (again.sale.status !== "active" || again.sale.activeBuyerRoundId !== sale.activeBuyerRoundId) throw unavailable();
    return { available: true, saleRef, total: rows.length, items: rows.slice(offset, offset + limit).map(row => row.view),
      nextOffset: offset + limit < rows.length ? offset + limit : null };
  }
  const entry = rows.find(r => r.view.emailRef === emailRef);
  if (!entry) throw unavailable();
  const { view, contactId, logIds } = entry;
  if (view.pipeline === "solicitor" && sale.activeBuyerRound && sale.activeBuyerRound.roundNumber > 1) {
    const old = await prisma.chaseEmailOverride.findFirst({
      where: { transactionId: sale.id, targetKey: "sol:" + entry.side, milestoneCode: entry.code,
        updatedAt: { lt: sale.activeBuyerRound.createdAt } }, select: { id: true },
    });
    if (old) throw unavailable();
  }
  const rendered = await renderAutoChasePreview(ctx.scope, view.logId, view.pipeline, {
    transactionId: sale.id, activeBuyerRoundId: sale.activeBuyerRoundId, contactId, logIds,
  });
  if (!rendered.ok || !(await reminderRows(ctx, saleRef)).rows.some(r => r.view.emailRef === emailRef)) throw unavailable();
  return { available: true, ...view, source: "reminder", subject: plainMailCopy(rendered.subject),
    text: plainMailCopy(rendered.html), recipient: rendered.recipientName, role: rendered.recipientRole };
}
