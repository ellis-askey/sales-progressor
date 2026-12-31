import { requireSession } from "@/lib/session";
import { hasAdminPowers } from "@/lib/agent-session";
import { agencyUserHasSelfManagedFiles } from "@/lib/agent/self-managed-nav";
import { resolveAgentVisibility, resolveInternalVisibility } from "@/lib/services/agent";
import { isBusinessOwnerViewer, isExternalProgressorViewer, businessHasClients } from "@/lib/services/progression-clients";
import { RemindersEmptyState } from "@/components/agent/RemindersEmptyState";
import { txWhereWorkQueue } from "@/lib/services/work-queue";
import { getAgentReminderLogs } from "@/lib/services/reminders";
import { getEscalatedEnquiryReminders } from "@/lib/services/enquiry-escalations";
import { AgentRemindersList } from "@/components/reminders/AgentRemindersList";
import { RemindersWorkspace } from "@/components/reminders/fg/RemindersWorkspace";
import { getExperimentalAppearanceState } from "@/lib/agent/experimental-appearance";
import { ExperimentalAppearanceSwitch } from "@/components/agent/ExperimentalAppearanceSwitch";
import { FloatingDock } from "@/components/agent/FloatingDock";
import { prisma } from "@/lib/prisma";
import { work } from "@/lib/services/appointments/work";
import { AppointmentWork } from "@/components/appointments/AppointmentWork";
import { getSignedUrlMap } from "@/lib/supabase-storage";
import { getMilestoneContext, getMilestoneResponsible } from "@/lib/chase/milestone-glossary";
import { resolveAutopilot, type AutopilotFlags } from "@/lib/services/reminder-autopilot";
import { Bell } from "@phosphor-icons/react/dist/ssr";
import { PageHeader } from "@/components/layout/PageHeader";

export default async function WorkQueuePage() {
  const session = await requireSession();
  // Critique #298: an agency with no self-managed files (outsources everything,
  // or brand new) gets the onboarding empty state here rather than a 404 — header
  // hidden, the hero is the page. It flips to the live reminders feed once they
  // have an in-house file. Non-agency roles pass the helper and keep the feed.
  if (!(await agencyUserHasSelfManagedFiles(session.user.role, session.user.id, session.user.agencyId))) {
    return (
      <>
        <PageHeader title="Reminders" subtitle="What needs chasing, today and ahead." />
        <div className="px-4 md:px-8 pb-4">
          <RemindersEmptyState isOwner={false} hasClients={false} isAgency />
        </div>
      </>
    );
  }
  const isInternalStaff = session.user.role === "admin" || session.user.role === "sales_progressor" || session.user.role === "viewer";
  const isProgressor = session.user.role === "sales_progressor";
  const isBusinessOwner = isProgressor ? await isBusinessOwnerViewer(session) : false;
  // External progression business (the only user who reaches the empty state — an
  // agency agent is gated out of Reminders until they have active self-progressed
  // sales). Drives the polished hero empty state + its client/sale CTA.
  const isExternalProgressor = isProgressor ? await isExternalProgressorViewer(session) : false;
  const progressorHasClients = isExternalProgressor && !!session.user.progressionBusinessId
    ? await businessHasClients(session.user.progressionBusinessId)
    : false;
  const vis = isInternalStaff
    ? resolveInternalVisibility(session.user.id, session.user.role, hasAdminPowers(session), session.user.progressionBusinessId, session.user.progressionBusinessRole, session.user.canViewAllFiles)
    : await resolveAgentVisibility(session.user.id, session.user.agencyId);
  const appearance = await getExperimentalAppearanceState(session);
  // Future Glass applies when: the universal core cutover is on for EVERYONE
  // (coreUniversal — FG_CORE_UNIVERSAL, which also selects the Future Glass shell so the
  // operational-feedback island is always present); OR the restricted per-surface cutover is
  // on for this authorised, non-impersonating identity (REMINDERS_FG_CUTOVER); OR they've
  // opted in via the switch. Everyone else keeps Current. Mirrors the Hub (hub-view.tsx).
  // Reminders rolls back independently of the Hub/shell by removing coreUniversal here.
  const fg = appearance.remindersFgCutover || appearance.enabled || appearance.coreUniversal;
  const [remindersResult, filesResult, enquiriesResult] = await Promise.allSettled([
    getAgentReminderLogs(vis),
    prisma.propertyTransaction.count({ where: { ...txWhereWorkQueue(vis), status: { in: ["active", "on_hold"] } } }),
    getEscalatedEnquiryReminders(vis),
  ]);

  if (!fg) {
    for (const result of [remindersResult, filesResult, enquiriesResult]) {
      if (result.status === "rejected") throw result.reason;
    }
  }
  const reminderLogs = remindersResult.status === "fulfilled" ? remindersResult.value : [];
  const activeFileCount = filesResult.status === "fulfilled" ? filesResult.value : null;
  const enquiryEscalations = enquiriesResult.status === "fulfilled" ? enquiriesResult.value : [];

  // Sign the property photos once, keyed by transaction, for the per-file
  // headers in the list. PropertyThumb handles missing and failed images.
  const signedPhotos = await getSignedUrlMap([
    ...reminderLogs.map(l => l.transaction.photoStoragePath),
    ...(fg ? enquiryEscalations.map(e => e.photoStoragePath) : []),
  ]);
  const photoByTx = new Map<string, string | null>();
  for (const l of reminderLogs) {
    const p = l.transaction.photoStoragePath;
    photoByTx.set(l.transaction.id, p ? signedPhotos.get(p) ?? null : null);
  }

  if (fg) for (const enquiry of enquiryEscalations) {
    if (enquiry.photoStoragePath) photoByTx.set(enquiry.transactionId, signedPhotos.get(enquiry.photoStoragePath) ?? null);
  }

  // Per-milestone-code glossary (plain-English meaning + who owes the action).
  // Resolved here because the glossary reads from disk (server only); passed to
  // the client list keyed by code.
  const milestoneInfo: Record<string, { outstanding: string; responsible: "client" | "solicitor" | null; name?: string; eventDateRequired?: boolean }> = {};
  const targetCodes = new Set(reminderLogs.map((l) => l.reminderRule.targetMilestoneCode).filter((c): c is string => !!c));
  // Full-sentence step names for the reminder headline. The headline is the
  // reminder's OWN target step ("…the sale has completed"), not the anchor step
  // it fires after ("…contracts have exchanged"), so a completion chase no
  // longer prints as an exchange one. Resolved from the DB by code.
  // Carries the full-sentence name AND the authoritative eventDateRequired flag
  // (survey/valuation/exchange/completion) so the Future Glass confirm prompt
  // knows which steps need a separate event date — read from the definitions, not
  // a hardcoded list.
  const milestoneDefs = targetCodes.size
    ? await prisma.milestoneDefinition.findMany({
        where: { code: { in: [...targetCodes] } },
        select: { code: true, name: true, eventDateRequired: true },
      }).then((defs) => new Map(defs.map((item) => [item.code, { name: item.name, eventDateRequired: item.eventDateRequired }]))).catch((error: unknown) => {
        if (!fg) throw error;
        return new Map<string, { name: string; eventDateRequired: boolean }>();
      })
    : new Map<string, { name: string; eventDateRequired: boolean }>();
  for (const code of targetCodes) {
    const ctx = getMilestoneContext(code);
    milestoneInfo[code] = {
      outstanding: ctx?.outstanding ?? "",
      responsible: ctx ? getMilestoneResponsible(code) : null,
      name: milestoneDefs.get(code)?.name,
      eventDateRequired: milestoneDefs.get(code)?.eventDateRequired ?? false,
    };
  }

  // Autopilot split: is the system chasing this row, and when next — or is it the
  // agent's? Needs the on/off state of both send pipelines for the files involved.
  const agencyIds = [...new Set(reminderLogs.map((l) => l.transaction.agencyId).filter((a): a is string => !!a))];
  const [solResult, agencyResult] = await Promise.allSettled([
    prisma.solicitorChaseSettings.findFirst({ select: { enabledByDefault: true } }),
    agencyIds.length
      ? prisma.agency.findMany({ where: { id: { in: agencyIds } }, select: { id: true, chaseEmailsEnabled: true, solicitorChaseEnabled: true } })
      : Promise.resolve([]),
  ]);
  if (!fg) {
    if (solResult.status === "rejected") throw solResult.reason;
    if (agencyResult.status === "rejected") throw agencyResult.reason;
  }
  const solSettings = solResult.status === "fulfilled" ? solResult.value : null;
  const agencies = agencyResult.status === "fulfilled" ? agencyResult.value : [];
  const autopilotUnavailable = solResult.status === "rejected" || agencyResult.status === "rejected";
  const flags: AutopilotFlags = {
    clientChaseEnabled: process.env.CLIENT_CHASE_ENABLED === "true",
    solicitorGlobalEnabled: solSettings?.enabledByDefault ?? false,
    agencyClientChase: new Map(agencies.map((a) => [a.id, a.chaseEmailsEnabled])),
    agencySolicitorChase: new Map(agencies.map((a) => [a.id, a.solicitorChaseEnabled])),
  };
  const autopilot = resolveAutopilot(reminderLogs, flags);

  // Future Glass appearance — gated to the authorised account, opt-in. When on, the
  // redesigned RemindersWorkspace renders; everyone else keeps AgentRemindersList.
  // `authorized` controls the Current/Future Glass switch (same control as the Hub
  // and Updates pages); `enabled` applies the redesign.
  return (
    <>
      {!fg && (
        <PageHeader
          title="Reminders"
          subtitle={isProgressor
            ? "What needs chasing across your files."
            : "What needs chasing, today and ahead."}
        />
      )}

      {/* Moveable Current/Future Glass switch — floating (out of document flow, never
          shifts the page), same control + behaviour as the Hub's dev dock. Account-gated. */}
      {appearance.authorized && !appearance.remindersFgCutover && (
        <FloatingDock storageKey={"remindersDevCtl.pos.v1" /* gitleaks:allow — localStorage key name */} title="Dev" label="Reminders developer controls">
          <div className="fdock-row"><span className="fdock-l">Appearance</span><ExperimentalAppearanceSwitch enabled={fg} /></div>
        </FloatingDock>
      )}

      <div className={fg ? "fgsh-clear-dock" : "px-4 md:px-8 pb-4 space-y-6"}>
        {fg&&<AppointmentWork entries={await work(prisma,session)}/>}
        {remindersResult.status === "fulfilled" && enquiriesResult.status === "fulfilled" && reminderLogs.length === 0 && enquiryEscalations.length === 0 && activeFileCount === 0 ? (
          isExternalProgressor ? (
            // Polished hero empty state — the only audience that reaches this fresh.
            <RemindersEmptyState isOwner={isBusinessOwner} hasClients={progressorHasClients} />
          ) : (
          <>
            <div className="agent-glass-strong agent-empty-card" style={{ padding: "48px 24px", textAlign: "center", borderRadius: "var(--agent-radius-xl)" }}>
              <Bell weight="regular" style={{ width: 32, height: 32, color: "var(--agent-text-muted)", margin: "0 auto 16px", display: "block", opacity: 0.45 }} />
              <p style={{ margin: "0 0 6px", fontSize: 15, fontWeight: 600, color: "var(--agent-text-primary)" }}>
                {isProgressor ? "No files assigned yet" : "Your reminders will appear here"}
              </p>
              <p style={{ margin: "0 auto", fontSize: 13, color: "var(--agent-text-muted)", maxWidth: 340, lineHeight: 1.5 }}>
                {/* OLD: "Once you create a sale, we'll surface chases and follow-ups as files progress." — Rule 1 (VOICE_GUIDELINES.md pre-catalogued) */}
                {isProgressor
                  ? "Reminders for your assigned files will appear here."
                  : "Chases and follow-ups appear here as your files move forward."}
              </p>
            </div>

          </>
          )
        ) : (
          fg ? (
            <RemindersWorkspace remindersUnavailable={remindersResult.status === "rejected"} enquiriesUnavailable={enquiriesResult.status === "rejected"} autopilotUnavailable={autopilotUnavailable} logs={reminderLogs} photoByTx={photoByTx} milestoneInfo={milestoneInfo} autopilot={autopilot} hideChase={session.user.role === "admin"} currentUserId={session.user.id} enquiryEscalations={enquiryEscalations} />
          ) : (
            <AgentRemindersList logs={reminderLogs} photoByTx={photoByTx} milestoneInfo={milestoneInfo} autopilot={autopilot} hideChase={session.user.role === "admin"} currentUserId={session.user.id} enquiryEscalations={enquiryEscalations} />
          )
        )}
      </div>
    </>
  );
}

// Perceived-performance (2026-09-18): let the client router reuse this
// page for 5 minutes after a visit — moving around a working burst never
// re-renders a page you just saw. Per-page opt-in rather than a global
// staleTimes so buyer/seller portal navigation keeps its default
// always-fresh behaviour. Every mutation still purges this via its
// revalidatePath calls, and the "As of" button force-refreshes.
export const unstable_dynamicStaleTime = 300;
