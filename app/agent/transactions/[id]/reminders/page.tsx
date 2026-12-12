// File-detail — Reminders tab (route segment). Identical to the /agent/work-queue
// Reminders page — same data pipeline (getAgentReminderLogs + resolveAutopilot) and
// the same AgentRemindersList (Needs you / Coming up / Chased / On autopilot, and
// every interaction) — scoped to this one property.
import { loadFilePageContext } from "@/lib/services/file-page-context";
import { resolveAgentVisibility, resolveInternalVisibility } from "@/lib/services/agent";
import { getAgentReminderLogs } from "@/lib/services/reminders";
import { getEscalatedEnquiryReminders } from "@/lib/services/enquiry-escalations";
import { AgentRemindersList } from "@/components/reminders/AgentRemindersList";
import { prisma } from "@/lib/prisma";
import { getSignedUrlMap } from "@/lib/supabase-storage";
import { getMilestoneContext, getMilestoneResponsible } from "@/lib/chase/milestone-glossary";
import { resolveAutopilot, type AutopilotFlags } from "@/lib/services/reminder-autopilot";
import { toUKDateStr } from "@/lib/utils";
import { addWorkingDays } from "@/lib/emails/working-hours";
import { classifyReminder, countActionable } from "@/lib/reminders/classify";
import { TabBadgeReporter } from "@/components/transaction/TabBadgeReporter";
import { TabEnter } from "@/components/transaction/TabEnter";
import { ExchangeToCompletionCard } from "@/components/transaction/ExchangeToCompletionCard";

export const unstable_dynamicStaleTime = 300;

// "Coming up in 3 working days" cutoff now uses the SHARED working-day helper
// (weekends + England & Wales bank holidays, Europe/London) so this file's
// reminders tab matches the work-queue / Future Glass reminders exactly — the
// previous local copy skipped Sunday only, so the same reminder could read as
// "coming up" on one screen but not another.

export default async function RemindersTabPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { session, transaction, isInternalStaff, isAdminRole } = await loadFilePageContext(id);

  // Same visibility resolution the work-queue Reminders page uses, then scope the
  // fetch to this one (already-authorised) file.
  const vis = isInternalStaff
    ? resolveInternalVisibility(session.user.id, session.user.role, isAdminRole, session.user.progressionBusinessId, session.user.progressionBusinessRole, session.user.canViewAllFiles)
    : await resolveAgentVisibility(session.user.id, session.user.agencyId);

  const reminderLogs = await getAgentReminderLogs(vis, { transactionId: transaction.id });
  const enquiryEscalations = await getEscalatedEnquiryReminders(vis, { transactionId: transaction.id });

  // Bespoke exchange→completion block: completion is no longer a reminder, so a
  // file that has exchanged but not yet completed shows this run-in block instead
  // of an empty tab. Shown only while the file is active and has an exchange date.
  const postExchange = await prisma.propertyTransaction.findUnique({
    where: { id: transaction.id },
    select: { exchangedAt: true, completionDate: true, status: true },
  });
  const showRunIn = postExchange?.status === "active" && postExchange.exchangedAt != null;

  // Property photo (one file), keyed by tx for the list header.
  const signedPhotos = await getSignedUrlMap(
    reminderLogs.map((l) => l.transaction.photoStoragePath).filter((p): p is string => !!p),
  );
  const photoByTx = new Map<string, string | null>();
  for (const l of reminderLogs) {
    const p = l.transaction.photoStoragePath;
    photoByTx.set(l.transaction.id, p ? signedPhotos.get(p) ?? null : null);
  }

  // Per-milestone-code glossary + full step names (server-only reads).
  const milestoneInfo: Record<string, { outstanding: string; responsible: "client" | "solicitor" | null; name?: string }> = {};
  const targetCodes = new Set(reminderLogs.map((l) => l.reminderRule.targetMilestoneCode).filter((c): c is string => !!c));
  const milestoneNames = targetCodes.size
    ? new Map(
        (await prisma.milestoneDefinition.findMany({
          where: { code: { in: [...targetCodes] } },
          select: { code: true, name: true },
        })).map((d) => [d.code, d.name]),
      )
    : new Map<string, string>();
  for (const code of targetCodes) {
    const ctx = getMilestoneContext(code);
    milestoneInfo[code] = {
      outstanding: ctx?.outstanding ?? "",
      responsible: ctx ? getMilestoneResponsible(code) : null,
      name: milestoneNames.get(code),
    };
  }

  // Autopilot split — needs the on/off state of both send pipelines for the file.
  const agencyIds = [...new Set(reminderLogs.map((l) => l.transaction.agencyId).filter((a): a is string => !!a))];
  const [solSettings, agencies] = await Promise.all([
    prisma.solicitorChaseSettings.findFirst({ select: { enabledByDefault: true } }),
    agencyIds.length
      ? prisma.agency.findMany({ where: { id: { in: agencyIds } }, select: { id: true, chaseEmailsEnabled: true, solicitorChaseEnabled: true } })
      : Promise.resolve([]),
  ]);
  const flags: AutopilotFlags = {
    clientChaseEnabled: process.env.CLIENT_CHASE_ENABLED === "true",
    solicitorGlobalEnabled: solSettings?.enabledByDefault ?? false,
    agencyClientChase: new Map(agencies.map((a) => [a.id, a.chaseEmailsEnabled])),
    agencySolicitorChase: new Map(agencies.map((a) => [a.id, a.solicitorChaseEnabled])),
  };
  const autopilot = resolveAutopilot(reminderLogs, flags);

  // Header stat pills — same three groups as the Reminders page.
  const now = new Date();
  const upcomingCutoffStr = toUKDateStr(addWorkingDays(now, 3));
  let needsYouCount = 0, comingUpCount = 0, autopilotCount = 0;
  for (const l of reminderLogs) {
    if (l.snoozedUntil && new Date(l.snoozedUntil) > now) continue;
    if (autopilot.get(l.id)?.kind === "auto") { autopilotCount++; continue; }
    const bucket = classifyReminder(l, now);
    if (bucket === "escalated" || bucket === "overdue" || bucket === "due_today") needsYouCount++;
    else if (bucket === "upcoming" && toUKDateStr(l.nextDueDate) <= upcomingCutoffStr) comingUpCount++;
  }

  // On-hold files pause everywhere, so the tab badge reads 0 (as before).
  const actionable = transaction.status === "on_hold" ? 0 : countActionable(reminderLogs, now);
  const hideChase = session.user.role === "admin";

  return (
    <TabEnter passthrough>
    <div className="space-y-4">
      <TabBadgeReporter tabKey="reminders" count={actionable} />
      {showRunIn && postExchange && (
        <div className="agent-bloom">
          <ExchangeToCompletionCard exchangedAt={postExchange.exchangedAt} completionDate={postExchange.completionDate} />
        </div>
      )}
      {/* Top summary pills moved INTO each section-header row (the sections are
          expand/collapse, so the pill carries the count + label there now). */}
      <AgentRemindersList
        logs={reminderLogs}
        photoByTx={photoByTx}
        milestoneInfo={milestoneInfo}
        autopilot={autopilot}
        hideChase={hideChase}
        currentUserId={session.user.id}
        enquiryEscalations={enquiryEscalations}
      />
    </div>
    </TabEnter>
  );
}
