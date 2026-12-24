import { Suspense } from "react";
import { PipelineReports } from "@/components/analytics/PipelineReports";
import { SectionSkeleton } from "@/components/loading/PageSkeletons";
import { getHubPipelineHealth, getHubWeeklyForecast, getHubServiceSplit } from "@/lib/services/hub";
import { buildPipelineReports } from "@/app/dev/components/align/hub/lower/adapter";
import type { AgentVisibility } from "@/lib/services/agent";
import { getExperimentalAppearanceState } from "@/lib/agent/experimental-appearance";
import Link from "next/link";
import { PageHeader } from "@/components/layout/PageHeader";
import { Card } from "@/components/ui/Card";
import { requireSession } from "@/lib/session";
import { hasAdminPowers } from "@/lib/agent-session";
import { resolveAgentVisibility, resolveInternalVisibility, getAgentTransactions, getAgencyTeam } from "@/lib/services/agent";
import { isExternalProgressorViewer, isBusinessOwnerViewer, businessHasClients } from "@/lib/services/progression-clients";
import { getSolicitorExchangeStats, getMonthlyActivity, getKpiTrendsForAgency, getFilesAtRisk, getReferralStats, getBrokerReferralStats } from "@/lib/services/analytics";
import { AnalyticsFilterClient } from "@/components/agent/AnalyticsFilterClient";
import { AnalyticsClientShell } from "@/components/agent/AnalyticsClientShell";
import { AnalyticsNotifCta } from "@/components/analytics/AnalyticsNotifCta";
import { AnalyticsEmptyState } from "@/components/analytics/AnalyticsEmptyState";

// ── Helpers ───────────────────────────────────────────────────────────────────

const ROLE_LABEL: Record<string, string> = {
  director:        "Director",
  negotiator:      "Negotiator",
  sales_progressor: "Progressor",
};

function fmtNameShort(name: string): string {
  const parts = name.trim().split(/\s+/);
  if (parts.length === 1) return parts[0];
  return `${parts[0]} ${parts[parts.length - 1][0]}.`;
}

function fmtOwnerLine(t: { serviceType: string | null; agentUser: { name: string; role: string } | null; assignedUser: { name: string; role: string } | null }): { line: string; awaiting: boolean } {
  if (t.serviceType === "self_managed" || t.serviceType === null) {
    if (!t.agentUser) return { line: "", awaiting: false };
    return { line: `${fmtNameShort(t.agentUser.name)} · ${ROLE_LABEL[t.agentUser.role] ?? t.agentUser.role}`, awaiting: false };
  }
  if (t.assignedUser) {
    return { line: `${fmtNameShort(t.assignedUser.name)} · ${ROLE_LABEL[t.assignedUser.role] ?? t.assignedUser.role}`, awaiting: false };
  }
  return { line: "Not yet assigned", awaiting: true };
}

function calcFeeIncVat(t: { agentFeeAmount: number | null; agentFeePercent: unknown; agentFeeIsVatInclusive: boolean | null; purchasePrice: number | null }): number | null {
  let feeEx: number | null = null;
  if (t.agentFeeAmount != null) {
    feeEx = t.agentFeeAmount;
  } else if (t.agentFeePercent != null && t.purchasePrice != null) {
    feeEx = Math.round(t.purchasePrice * Number(t.agentFeePercent) / 100);
  }
  if (feeEx == null) return null;
  return t.agentFeeIsVatInclusive ? feeEx : Math.round(feeEx * 1.2);
}

// Keep the same commercial scope and permissions as the Future Glass Hub.
async function PipelineOutlook({ session, vis, isBusinessOwner }: {
  session: Awaited<ReturnType<typeof requireSession>>;
  vis: AgentVisibility;
  isBusinessOwner: boolean;
}) {
  const isProgressor = session.user.role === "sales_progressor";
  const isAdmin = hasAdminPowers(session);
  const isExternalProgressor = isProgressor && await isExternalProgressorViewer(session);
  const showServiceSplit = (!isProgressor || isAdmin) && !(isExternalProgressor && vis.businessId);
  const [health, forecast, serviceSplit] = await Promise.all([
    getHubPipelineHealth(vis).catch(() => null),
    getHubWeeklyForecast(vis).catch(() => null),
    showServiceSplit ? getHubServiceSplit(vis).catch(() => null) : null,
  ]);
  const reports = buildPipelineReports(
    { health, forecast, serviceSplit },
    { isAdmin, isExternalProgressor, isBusinessOwner, showServiceSplit },
  );
  return <PipelineReports reports={reports} />;
}

// ── Page ──────────────────────────────────────────────────────────────────────

export default async function AgentAnalyticsPage({
  searchParams,
}: {
  searchParams: Promise<{ user?: string; period?: string }>;
}) {
  const session = await requireSession();
  const appearance = await getExperimentalAppearanceState(session);
  const { user: filterUserId, period: rawPeriod } = await searchParams;
  const isDirector = session.user.role === "director";
  const isInternalStaff = session.user.role === "admin" || session.user.role === "sales_progressor" || session.user.role === "viewer";
  const isBusinessOwner = session.user.role === "sales_progressor" ? await isBusinessOwnerViewer(session) : false;
  // Whether the owner has added a client yet, so the empty-state CTA flips from
  // "Add your first client" to "Add a sale" once they have one (critique #188).
  const ownerHasClients = isBusinessOwner && session.user.progressionBusinessId
    ? await businessHasClients(session.user.progressionBusinessId)
    : false;

  const period = (["week", "month", "year", "all"] as string[]).includes(rawPeriod ?? "")
    ? rawPeriod!
    : "month";

  const vis = isInternalStaff
    ? resolveInternalVisibility(session.user.id, session.user.role, hasAdminPowers(session), session.user.progressionBusinessId, session.user.progressionBusinessRole, session.user.canViewAllFiles)
    : await resolveAgentVisibility(session.user.id, session.user.agencyId);
  // Drill-down (?user=) from a leaderboard row. Directors always; see-all
  // non-directors too, so the board they can now see is clickable. Guarded to
  // agency viewers (agencyId present) — the constructed scope ANDs agencyId, so
  // a foreign ?user= matches nothing outside the tenant (Law 7 backstop).
  const effectiveVis = (isDirector || vis.seeAll) && filterUserId && session.user.agencyId
    ? { userId: filterUserId, agencyId: session.user.agencyId, seeAll: false, firmName: null }
    : vis;

  // Team roster powers the Sales leaderboard. Fetch it for directors (as before)
  // and for any non-director who can see the whole agency book (canViewAllFiles)
  // — the board only ever shows files that viewer can already see, so no new data
  // exposure. The Progression board needs no team (its roster comes from the
  // files' assignedUser), so external progression owners don't need this.
  const canSeeTeamBoard = (isDirector || vis.seeAll) && !!session.user.agencyId;
  const pageNow = new Date();
  const [transactions, team, solicitorStats, monthlyActivity, kpiSparklines, filesAtRisk, referralStats, brokerReferralStats] = await Promise.all([
    getAgentTransactions(effectiveVis),
    canSeeTeamBoard ? getAgencyTeam(session.user.agencyId, vis.firmName) : Promise.resolve([]),
    appearance.enabled ? getSolicitorExchangeStats(effectiveVis).catch(() => null) : getSolicitorExchangeStats(effectiveVis),
    getMonthlyActivity(effectiveVis),
    getKpiTrendsForAgency(effectiveVis, { start: new Date(0), end: pageNow }),
    appearance.enabled ? getFilesAtRisk(effectiveVis).catch(() => null) : getFilesAtRisk(effectiveVis),
    isDirector ? getReferralStats(session.user.agencyId).catch(() => []) : Promise.resolve([]),
    isDirector ? getBrokerReferralStats(session.user.agencyId).catch(() => []) : Promise.resolve([]),
  ]);

  const selectedName = filterUserId
    ? (team.find((m) => m.id === filterUserId)?.name ?? "Unknown")
    : "All team";

  // noFeeFiles computed server-side (doesn't change with period)
  const noFeeTransactions = transactions.filter((t) => calcFeeIncVat(t) === null && t.status === "active");
  const noFeeFiles = noFeeTransactions.map((t) => {
    const { line, awaiting } = fmtOwnerLine(t);
    return { id: t.id, propertyAddress: t.propertyAddress, ownerLine: line || null, awaitingAssignment: awaiting };
  });

  // ── Full empty state (zero files ever) ───────────────────────────────────
  if (transactions.length === 0) {
    // Agency users AND progression-business owners get the onboarding hero (the
    // owner variant points its CTA at Clients). Other internal staff (TSP
    // progressors, admin, viewer) keep the simple card + ghost preview below.
    if (!isInternalStaff || isBusinessOwner) {
      return (
        <>
          <PageHeader title="Analytics" />
          <div className="px-4 md:px-8 pb-5">
            <AnalyticsEmptyState audience={isBusinessOwner ? "progressor" : "agency"} hasClients={ownerHasClients} />
          </div>
        </>
      );
    }
    return (
      <>
        <PageHeader title="Analytics" subtitle="Performance and revenue across your pipeline." />
        <div className="px-4 md:px-8 pb-5 flex flex-col" style={{ gap: 18 }}>
          <Card padding="none" style={{ padding: "48px 24px", textAlign: "center" }}>
            <svg width="32" height="32" viewBox="0 0 48 48" fill="none" style={{ margin: "0 auto 16px", display: "block", opacity: 0.45 }} aria-hidden="true">
              <rect x="6"  y="30" width="10" height="12" rx="2" fill="var(--agent-coral)" />
              <rect x="19" y="20" width="10" height="22" rx="2" fill="var(--agent-coral)" />
              <rect x="32" y="10" width="10" height="32" rx="2" fill="var(--agent-coral)" />
            </svg>
            <p style={{ margin: "0 0 6px", fontSize: 15, fontWeight: 600, color: "var(--agent-text-primary)" }}>
              Analytics will appear here as you submit sales.
            </p>
            <p style={{ margin: "0 auto 20px", fontSize: 13, color: "var(--agent-text-muted)", maxWidth: 340, lineHeight: 1.5 }}>
              After you submit your first file, this page shows pipeline value, fee tracking, conversion rates and monthly trends.
            </p>
            {session.user.role !== "sales_progressor" && session.user.role !== "viewer" && (
              <Link
                href="/agent/transactions/new"
                className="agent-btn agent-btn-primary"
                style={{ display: "inline-flex", alignItems: "center", gap: 6, padding: "10px 22px", fontSize: 13 }}
              >
                + Submit your first sale
              </Link>
            )}
          </Card>

          {/* Ghost analytics preview */}
          <div style={{ opacity: 0.3, pointerEvents: "none", display: "flex", flexDirection: "column", gap: 18 }}>
            <div style={{ display: "flex", gap: 6 }}>
              {["Week", "Month", "Year", "All time"].map((l) => (
                <div key={l} style={{ height: 34, padding: "0 18px", borderRadius: 99, background: "rgba(255,255,255,0.55)", border: "1px solid rgba(0,0,0,0.06)", display: "flex", alignItems: "center", fontSize: 13, fontWeight: 500, color: "var(--agent-text-secondary)" }}>{l}</div>
              ))}
            </div>
            <div className="agent-glass" style={{ padding: "16px 20px" }}>
              <div className="grid grid-cols-3 gap-3">
                {["Active files", "Exchanged", "Completed"].map((label) => (
                  <div key={label}>
                    <p style={{ margin: "0 0 8px", fontSize: 10, color: "var(--agent-text-muted)", textTransform: "uppercase", letterSpacing: "0.06em" }}>{label}</p>
                    <p style={{ margin: "0 0 5px", fontSize: 28, fontWeight: 700, color: "var(--agent-text-primary)", lineHeight: 1 }}>—</p>
                  </div>
                ))}
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {[
                { label: "Pipeline funnel", widths: [85, 55, 35] },
                { label: "Speed to exchange", widths: [70, 45, 25] },
              ].map(({ label, widths }) => (
                <div key={label} className="agent-glass" style={{ padding: "16px 20px" }}>
                  <p style={{ margin: "0 0 14px", fontSize: 10, color: "var(--agent-text-muted)", textTransform: "uppercase", letterSpacing: "0.06em" }}>{label}</p>
                  {widths.map((w, j) => (
                    <div key={j} style={{ height: 9, width: `${w}%`, borderRadius: 3, background: "var(--agent-text-tertiary)", marginBottom: 10 }} />
                  ))}
                </div>
              ))}
            </div>
          </div>
        </div>
      </>
    );
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", minHeight: "100vh" }}>

      <PageHeader title={appearance.enabled ? null : "Analytics"} subtitle="Performance and revenue across your pipeline.">
        {isDirector && team.length > 0 && (
          <AnalyticsFilterClient
            futureGlass={appearance.enabled}
            team={team.map((m) => ({ id: m.id, name: m.name, role: m.role }))}
            currentUserId={filterUserId ?? null}
            basePath="/agent/analytics"
          />
        )}
        {isDirector && (
          <a
            href={`/api/agent/analytics-export?period=${period}${filterUserId ? `&user=${filterUserId}` : ""}`}
            style={{
              display: "inline-flex", alignItems: "center", gap: 4,
              fontSize: 12, fontWeight: 500, padding: "6px 12px", borderRadius: 8,
              color: "var(--agent-text-secondary)",
              background: "var(--agent-surface-glass)",
              border: "1px solid var(--agent-border-default)",
              textDecoration: "none", whiteSpace: "nowrap",
            }}
          >
            <svg width="12" height="12" viewBox="0 0 12 12" fill="none" aria-hidden="true">
              <path d="M6 1v7M3 5.5l3 3 3-3M1 10h10" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
            </svg>
            Export CSV
          </a>
        )}
        <div className="hidden md:block">
          <AnalyticsNotifCta />
        </div>
      </PageHeader>

      {/* ── Client shell — manages period state, all stats ────────────────── */}
      <AnalyticsClientShell
        outlook={(appearance.hubFgCutover || appearance.enabled || appearance.coreUniversal) && (
          <Suspense key={effectiveVis.userId} fallback={<SectionSkeleton minHeight={300} rows={4} label="Loading pipeline outlook" />}>
            <PipelineOutlook session={session} vis={effectiveVis} isBusinessOwner={isBusinessOwner} />
          </Suspense>
        )}
        futureGlass={appearance.enabled}
        canEditFees={session.user.role !== "sales_progressor"}
        transactions={transactions.map(t => ({ ...t, agentFeePercent: t.agentFeePercent != null ? Number(t.agentFeePercent) : null }))}
        team={team.map((m) => ({ id: m.id, name: m.name, role: m.role }))}
        solicitorStats={solicitorStats}
        referralStats={referralStats}
        brokerReferralStats={brokerReferralStats}
        monthlyActivity={monthlyActivity}
        kpiSparklines={kpiSparklines}
        filesAtRisk={filesAtRisk}
        noFeeFiles={noFeeFiles}
        isDirector={isDirector}
        currentUserId={session.user.id}
        filterUserId={filterUserId ?? null}
        selectedName={selectedName}
        initialPeriod={period}
      />

    </div>
  );
}

// Perceived-performance (2026-09-18): let the client router reuse this
// page for 5 minutes after a visit — moving around a working burst never
// re-renders a page you just saw. Per-page opt-in rather than a global
// staleTimes so buyer/seller portal navigation keeps its default
// always-fresh behaviour. Every mutation still purges this via its
// revalidatePath calls, and the "As of" button force-refreshes.
export const unstable_dynamicStaleTime = 300;
