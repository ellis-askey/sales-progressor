import vercelConfig from "@/vercel.json";
import { nextCronRun } from "@/lib/services/reminder-autopilot";
import { cockpitEnabledForRole, resolveAutomatedEmailTab } from "@/lib/agent/automated-email-navigation";
// Platform-wide automated emails feed.
//
// Visible to all roles. Scoped per role:
//   - admin / superadmin → all transactions platform-wide
//   - sales_progressor   → their assigned outsourced files
//   - negotiator         → files where they're the agentUser
//   - director           → all agency files by default; segment-pill toggle
//                          narrows to their own files
//
// Tabs: pending / sent (30d) / errored / upcoming (14d forecast).
// URL state: ?tab=...&mine=1&fileId=... — deep-linkable.

import { getExperimentalAppearanceState } from "@/lib/agent/experimental-appearance";
import { FloatingDock } from "@/components/agent/FloatingDock";
import { ExperimentalAppearanceSwitch } from "@/components/agent/ExperimentalAppearanceSwitch";
import { FutureGlassAutomation } from "@/components/automated-emails/FutureGlassAutomation";
import { signPhotosByTx } from "@/lib/services/property-photos";
import { buildTxWhere } from "@/lib/services/automated-emails-scope";
import { ErrorState } from "@/app/dev/components/align/hub/states";
import "@/app/dev/futureglass/futureglass.css";
import "@/app/dev/components/align/hub/hub.css";
import { notFound } from "next/navigation";
import { PageHeader } from "@/components/layout/PageHeader";
import { AutoEmailsEmptyState } from "@/components/agent/AutoEmailsEmptyState";
import { requireSession } from "@/lib/session";
import { hasAdminPowers } from "@/lib/agent-session";
import { agencyUserHasSelfManagedFiles } from "@/lib/agent/self-managed-nav";
import { listAutomatedEmails, getSendingToday, getSentTodayRows, type EmailListTab, type EmailDeliveryStatus } from "@/lib/services/automated-emails-list";
import { getAutomationOverview, getNeedsAttention } from "@/lib/services/automated-emails-overview";
import { getAutomationCoverage, getAutomationFiles } from "@/lib/services/automated-emails-coverage";
import { getChasePerformance, getEmailHealth } from "@/lib/services/automated-emails-analytics";
import { getScopedUpcomingForecast, getUpcomingForecastCached } from "@/lib/services/automated-emails-upcoming";
import { getBySaleCockpit } from "@/lib/services/automated-emails-cockpit";
import { getAccessScope, scopeOwnershipWhere } from "@/lib/security/access-scope";
import { prisma } from "@/lib/prisma";
import { AutomatedEmailsListView } from "./AutomatedEmailsListView";
import { AutomationActivityPanel } from "@/components/automated-emails/AutomationActivityPanel";
import { NeedsAttentionPanel } from "@/components/automated-emails/NeedsAttentionPanel";
import { AutomationBanner } from "@/components/automated-emails/AutomationBanner";
import { AutomationCoveragePanel } from "@/components/automated-emails/AutomationCoveragePanel";
import { SendingTodayPanel } from "@/components/automated-emails/SendingTodayPanel";
import { AutoRefresh } from "@/components/automated-emails/AutoRefresh";
import { BloomStage } from "@/components/agent/BloomStage";

// Four sections (upgrade phase 2). Old tab values deep-linked from emails /
// bookmarks map onto their new home rather than 404ing or defaulting blindly.
const VALID_PERIODS = [7, 30, 90];

function subtitleFor(role: string, mineOnly: boolean, fileLabel: string | null, isHybridAdmin: boolean): string {
  if (fileLabel) return `Automated emails for ${fileLabel}.`;
  // Honest scope (truth pass 2026-10-21): the admin view is deliberately walled
  // to the files our team runs (resolveEmailScope), not "every agency".
  if (role === "admin" || role === "superadmin" || isHybridAdmin) return "Automated emails across the files our team runs.";
  if (role === "sales_progressor") return "Automated emails for files assigned to you.";
  if (role === "negotiator") return "Automated emails for files assigned to you.";
  if (role === "director") {
    return mineOnly
      ? "Automated emails for files assigned to you."
      : "All automated emails for your agency's files.";
  }
  return "Automated emails.";
}

export default async function AutomatedEmailsPage({
  searchParams,
}: {
  searchParams: Promise<{
    tab?: string; mine?: string; fileId?: string; period?: string;
    q?: string; category?: string; role?: string; status?: string; from?: string; limit?: string;
  }>;
}) {
  const session = await requireSession();
  const appearance = await getExperimentalAppearanceState(session);
  const futureGlass = appearance.enabled;
  const dock = appearance.authorized ? (
    <FloatingDock storageKey="automatedEmailsDevCtl.pos.v1" title="Dev" label="Automated emails developer controls">
      <div className="fdock-row"><span className="fdock-l">Appearance</span><ExperimentalAppearanceSwitch enabled={futureGlass} /></div>
    </FloatingDock>
  ) : null;
  // Critique #298: an agency with no self-managed files (never self-progresses,
  // or brand new) gets the onboarding empty state here — not the real data, which
  // is TSP's/the outsourced progressor's to handle. The page flips to the live
  // feed once they have an in-house file. Non-agency roles (internal staff /
  // external progressors) pass the helper and always get the real page.
  if (!(await agencyUserHasSelfManagedFiles(session.user.role, session.user.id, session.user.agencyId))) {
    return (
      <div>
        {dock}
        {futureGlass ? <h1 className="sr-only">Automated emails</h1> : <PageHeader title="Automated emails" />}
        <div className="px-4 md:px-8 pb-6">
          <AutoEmailsEmptyState />
        </div>
      </div>
    );
  }
  const sp = await searchParams;

  const role = session.user.role as
    | "director" | "negotiator" | "sales_progressor" | "admin" | "superadmin" | "viewer";
  // The "By sale" cockpit is internal-staff-only for now (TSP). It's the default
  // landing tab for them; agencies / external SP never see it and keep the Outbox
  // until it's rolled out. Broadening later = relaxing cockpitEnabledForRole.
  const cockpitOn = cockpitEnabledForRole(role);

  const tab = resolveAutomatedEmailTab(sp.tab, cockpitOn, futureGlass);
  const snapshotAt = new Date();
  const mineOnly = sp.mine === "1";
  const fileId = sp.fileId || undefined;
  const period = VALID_PERIODS.includes(Number(sp.period)) ? Number(sp.period) : 30;

  // Feed search + filters (validated; passed to the service which applies them
  // server-side, ANDed on top of scope so they can only narrow).
  const DELIVERY_STATUSES = ["pending", "sent", "delivered", "deferred", "bounced", "blocked", "errored", "failed"];
  const RECIPIENT_ROLES = ["vendor", "purchaser", "solicitor", "broker"];
  // Multi-select filters: comma-joined in the URL, validated to the allowed set,
  // deduped. An empty result means "no filter" (all).
  const parseMulti = (raw: string | undefined, valid: readonly string[]): string[] =>
    [...new Set((raw?.split(",") ?? []).map((v) => v.trim()).filter((v) => valid.includes(v)))];
  const search = sp.q?.trim() || undefined;
  const categories = parseMulti(sp.category, ["chase", "notification"]) as ("chase" | "notification")[];
  const recipientRoles = parseMulti(sp.role, RECIPIENT_ROLES);
  const deliveryStatuses = parseMulti(sp.status, DELIVERY_STATUSES) as EmailDeliveryStatus[];
  const fromDate = sp.from && !Number.isNaN(Date.parse(sp.from)) ? new Date(sp.from) : undefined;
  const limit = Number(sp.limit) > 0 ? Number(sp.limit) : undefined;

  // Shared scope for every data module so counts, KPIs, issues and the feed
  // can never diverge on visibility.
  const scopeBase = {
    role,
    userId: session.user.id,
    agencyId: session.user.agencyId || null,
    hasAdminPowers: hasAdminPowers(session),
    mineOnly: role === "director" ? mineOnly : false,
    fileId,
    ...(futureGlass ? { accessScope: getAccessScope(session) } : {}),
  };

  // If a fileId was deep-linked, resolve the address up-front so the subtitle
  // can name it and the filter pill can show "Filtered to: <address>".
  // Scope the lookup: an out-of-scope fileId must NOT resolve an address, or
  // the subtitle leaks the property address of a file the viewer can't access
  // (a deep-linked cross-agency id would otherwise render "...for <address>").
  let fileLabel: string | null = null;
  if (fileId) {
    const tx = await prisma.propertyTransaction.findFirst({
      where: futureGlass ? buildTxWhere(scopeBase) : scopeOwnershipWhere(getAccessScope(session), fileId),
      select: { propertyAddress: true },
    });
    fileLabel = tx?.propertyAddress ?? null;
  }

  // Each module degrades independently — a failure in the overview or the
  // issues panel must not blank the whole page.
  // Section → underlying feed: Outbox lists the queue (predictions come from
  // the forecast), History lists sent, Problems lists problem emails. Insights
  // renders its own views, so the list only supplies counts there.
  const listTab: EmailListTab = tab === "history" ? "sent" : tab === "problems" ? "errored" : "pending";
  const [list, sentTodayRows, overview, needs, coverage, sendingToday, forecast, fileRows, chasePerformance, emailHealth] = await Promise.all([
    listAutomatedEmails({ ...scopeBase, tab: listTab, search, categories, recipientRoles, deliveryStatuses, fromDate, limit, periodDays: period }).catch(error => { if (!futureGlass) throw error; return null; }),
    tab === "outbox" ? getSentTodayRows(scopeBase).catch(() => []) : Promise.resolve([]),
    !futureGlass || tab === "outbox" || tab === "insights" || tab === "sale" ? getAutomationOverview({ ...scopeBase, periodDays: period }).catch(() => null) : Promise.resolve(null),
    !futureGlass || tab === "sale" || tab === "problems" ? getNeedsAttention({ ...scopeBase, periodDays: period }).catch(() => null) : Promise.resolve(null),
    !futureGlass || tab === "insights" ? getAutomationCoverage(scopeBase).catch(() => null) : Promise.resolve(null),
    !futureGlass ? getSendingToday(scopeBase).catch(() => null) : Promise.resolve(null),
    (!futureGlass ? getUpcomingForecastCached(scopeBase) : tab === "outbox" || tab === "sale"
      ? getScopedUpcomingForecast(scopeBase) : Promise.resolve(null)).catch(() => null),
    // Also fetched for the "By sale" cockpit — the per-file rollup is its backbone.
    (tab === "insights" || tab === "sale") ? getAutomationFiles(scopeBase, search, period).catch(() => null) : Promise.resolve(null),
    tab === "insights" ? getChasePerformance({ ...scopeBase, periodDays: period }).catch(() => null) : Promise.resolve(null),
    tab === "insights" ? getEmailHealth({ ...scopeBase, periodDays: period }).catch(() => null) : Promise.resolve(null),
  ]);

  if (sp.fileId && !fileLabel) {
    // fileId in URL but no matching transaction OR not in scope — show empty
    // page rather than 404, with explanatory copy via the empty state.
    notFound();
  }

  // The "By sale" cockpit (internal-only): re-group the per-file rollup + needs +
  // forecast the page already loaded, and sign the photos. Only on its own tab.
  const cockpit = tab === "sale" && cockpitOn
    ? await getBySaleCockpit(scopeBase, fileRows ?? [], needs?.items ?? [], forecast).catch(() => null)
    : null;

  // The Problems tab shows missing-email gaps as their own strip (they have no
  // email row to render). Mapped here so the client view stays presentational.
  const missingItems = (needs?.items ?? [])
    .filter((i) => i.status === "missing")
    .map((i) => ({ id: i.emailId, name: i.recipientName, role: i.recipientRole, transactionId: i.transactionId, address: i.transactionAddress }));

  const runs = futureGlass && tab === "outbox" && hasAdminPowers(session) ? await Promise.all(
    ([
      ["client-chase", "Client chase"],
      ["solicitor-chase", "Solicitor chase"],
      ["drain-outbound-email", "Email dispatch"],
    ] as const).map(async ([jobName, label]) => {
      const run = await prisma.jobRun.findFirst({
        where: { jobName },
        orderBy: [{ startedAt: "desc" }, { id: "desc" }],
        select: { startedAt: true, finishedAt: true, success: true },
      });
      return run ? { ...run, label } : null;
    }),
  ).then(rows => rows.filter(row => row !== null)).catch(() => null) : null;

  const forecastPhotos = futureGlass && tab === "outbox" && forecast && !search &&
    !categories.length && !recipientRoles.length && !deliveryStatuses.length && !fromDate
    ? await signPhotosByTx([...new Set(forecast.predicted.flatMap(batch => batch.items.map(item => item.txId)))])
      .then(photos => Object.fromEntries(photos)).catch(() => undefined)
    : undefined;

  // Fixed weekday jobs are derived from the deployed configuration. Other
  // cron forms are omitted here rather than approximating an invocation.
  const configuredChases = futureGlass && tab === "outbox" ? (
    [["/api/cron/client-chase", "Client chase"], ["/api/cron/solicitor-chase", "Solicitor chase"]] as const
  ).flatMap(([path, label]) => {
    const expression = vercelConfig.crons.find(job => job.path === path)?.schedule;
    const weekday = expression?.match(/^(\d{1,2}) (\d{1,2}) \* \* 1-5$/);
    if (!weekday || Number(weekday[1]) > 59 || Number(weekday[2]) > 23) return [];
    return [{ label, at: nextCronRun(snapshotAt, { minute: Number(weekday[1]), hour: Number(weekday[2]), days: [1, 2, 3, 4, 5] }) }];
  }) : [];
  const feed = list ? (<AutomatedEmailsListView
        futureGlass={futureGlass}
        snapshotAt={snapshotAt}
        clientChasingPaused={overview?.banner.automationPaused}
        rows={list.rows}
        sentTodayRows={sentTodayRows}
        counts={list.counts}
        tab={tab}
        cockpit={cockpit}
        showBySale={cockpitOn}
        mineOnly={mineOnly}
        fileId={fileId}
        fileLabel={fileLabel}
        showMineToggle={role === "director"}
        hasMore={list.hasMore}
        needsTotal={needs?.total ?? 0}
        needs={futureGlass ? needs : undefined}
        missingItems={missingItems}
        forecast={forecast}
        forecastPhotos={forecastPhotos}
        fileRows={fileRows}
        chasePerformance={chasePerformance}
        emailHealth={emailHealth}
      />) : <ErrorState />;

  if (futureGlass) return <>
    {dock}
    <AutoRefresh />
    <FutureGlassAutomation overview={overview} needs={needs} coverage={coverage}
      forecast={forecast} runs={runs} configuredChases={configuredChases} feed={feed} tab={tab} showBySale={cockpitOn} showTemplates={role === "director" || role === "negotiator"} />
  </>;

  // Standard agent-page chrome (founder feedback 2026-10-21): PageHeader owns
  // the header band full-width (compose button in its normal right-hand slot,
  // exactly where it sits on other pages) and the body uses the same content
  // pad as the hub/enquiries — no max-width cage, so the page stretches with
  // the window like every other agent page. AutoRefresh is invisible (silent
  // 2-minute re-pull).
  return (
    <div>
      {dock}
      <PageHeader
        title="Automated emails"
        subtitle={subtitleFor(role, mineOnly, fileLabel, hasAdminPowers(session))}
      >
      </PageHeader>
      <AutoRefresh />

      <div className="px-4 md:px-8 pb-6">
      <BloomStage>
      {overview && (
        <div data-bloom>
        <AutomationBanner
          banner={overview.banner}
          needsTotal={needs?.total ?? 0}
          queuedNow={overview.metrics.queuedNow}
        />
        </div>
      )}

      {/* Row A — what needs a person, what's about to go out, how well set up we are */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 mb-4">
        {needs && <div data-bloom><NeedsAttentionPanel data={needs} /></div>}
        {/* "Still to send today" = real queued sends due today, NOT the chase
            forecast. The forecast rolls overdue chases onto "today" and predicts
            ones that may never fire, which wildly over-counted (e.g. 46 shown
            when 0 were actually queued). The forecast still lives in the Outbox,
            labelled as a forecast. 2026-10-26. */}
        {sendingToday && <div data-bloom><SendingTodayPanel rows={sendingToday} sentToday={overview?.banner.sentToday ?? 0} stillToGo={overview?.banner.stillToGoToday ?? 0} /></div>}
        {coverage && <div data-bloom><AutomationCoveragePanel coverage={coverage} /></div>}
      </div>

      {/* The trend — full width so the chart has room */}
      {overview && (
        <div className="mb-4" data-bloom>
          <AutomationActivityPanel overview={overview} />
        </div>
      )}

      <div data-bloom>
        {feed}
      </div>
      </BloomStage>
      </div>
    </div>
  );
}
