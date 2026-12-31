// The agent hub. (Formerly "legacy-hub" from an abandoned "kinetic" redesign
// that was reverted twice for regressions and removed 2026-08-27 — this is now
// the one and only hub.) Metadata lives on the route page.tsx.
//
// 2026-08-10: rewritten from a single-Promise.all monolith into per-section
// async server components wrapped in Suspense. Shell (header + payment
// banners + empty-state gate) renders instantly from session data. Each
// downstream section fetches its OWN data and streams in independently
// with a SectionReveal fade-up + a per-section `order` prop so cascades
// stay visible on fast networks. Loading fallbacks use real card
// containers with a small "Loading X…" line — no grey skeleton blocks.
// See components/hub/SectionReveal.tsx + components/hub/SectionLoading.tsx.

import { WelcomeHub } from "@/components/welcome/WelcomeProvider";
import type React from "react";
import { Suspense } from "react";
import { extractFirstName } from "@/lib/contacts/displayName";

import { HubAgendaSlot, HubChainSlot } from "./workspace/HubWorkSlots";
import { HubClientCare } from "@/components/hub/HubClientCare";
import { clientCareSummary } from "@/components/hub/client-care-summary";
import { canUseClientCare, readCare } from "@/lib/services/client-care";
import { HubWorkState } from "@/components/hub/HubWorkState";
import { requireSession } from "@/lib/session";
import type { Session } from "next-auth";
import { hasAdminPowers } from "@/lib/agent-session";
import { resolveAgentVisibility, resolveInternalVisibility } from "@/lib/services/agent";
import type { AgentVisibility } from "@/lib/services/agent";
import {
  getHubPipelineStats, getHubPipelineHealth, getHubAttentionItems, getHubWins,
  getHubWeeklyForecast, getHubServiceSplit, getHubClientBreakdown, getHubRecentActivityFeed, getHubDiary,
  getHubUnassignedFiles, getHubRelistsToAcknowledge, getHubChainSetupPending,
  getHubPipelineStages, getUpcomingMortgageExpiries, getGoneQuietFiles, getBookingsToConfirm, getStalledEnquiries,
  getHubSubtitleSignals, hubHasFiles, getClaimedFirstSale, getFilesAtRisk, getCheckFileDetails,
} from "@/lib/services/hub";
import type { HubSubtitleSignals } from "@/lib/services/hub";
import { DiaryCard } from "@/components/hub/DiaryCard";
import { AgentFlagButton } from "@/components/agent/AgentFlagButton";
import { EmailSetupPrompt } from "@/components/agent/EmailSetupPrompt";
import { HubWelcome } from "./HubWelcome";
import { prisma as welcomeDb } from "@/lib/prisma";
import { directDiary } from "@/lib/services/appointments/direct";
import { work as appointmentWork } from "@/lib/services/appointments/work";
import { AppointmentWork } from "@/components/appointments/AppointmentWork";
import { todayInLondon as appointmentDay } from "@/lib/todo/recurrence";
import { scopeTransactionWhere } from "@/lib/security/access-scope";
import { HubEmptyState } from "@/components/agent/HubEmptyState";
import { ProgressionOwnerEmptyState } from "@/components/agent/ProgressionOwnerEmptyState";
import { isBusinessOwnerViewer, isExternalProgressorViewer, getProgressorCopy, businessHasClients, getBusinessClientStage } from "@/lib/services/progression-clients";
import { getFutureGlassClientPortfolio } from "@/lib/services/hub-client-portfolio";
import { ClientPortfolioCard } from "@/app/dev/components/align/hub/lower/ClientPortfolioCard";
import { agencyHasActiveOutsourcedFile } from "@/lib/agent/outsourcing";
import {
  ForecastHeatBand, ServiceSplitDonut,
} from "@/components/hub/HubCharts";
import { WinsCard } from "@/components/hub/WinsCard";
import { PipelineAtAGlance } from "@/components/hub/PipelineAtAGlance";
import { AttentionCard } from "@/components/hub/AttentionCard";
import { ExchangeSparkline } from "@/components/hub/ExchangeSparkline";
import { ExchangeOverdueCard } from "@/components/hub/ExchangeOverdueCard";
import { FirstSaleHero } from "@/components/hub/FirstSaleHero";
import {getSearchesOutstanding,SEARCH_OVERDUE_DAYS} from "@/lib/services/focus";
import { HubOperationalLive } from "@/app/agent/hub/workspace/HubOperationalLive";
import { HubChecksPipelineLayout, OperationalChecksSkeleton, type Item, type Queue, type QueueData } from "@/components/hub/HubOperationalSection";
import { groupThreads } from "@/lib/hub-filing-threads";
import { mortgageExpiryContext } from "@/lib/hub-mortgage-conflict";
import { HubListCard, type HubRowData, type HubRowTone } from "@/components/hub/HubListCard";
import { BookingsToConfirmCard, type BookingConfirmRow } from "@/components/hub/BookingsToConfirmCard";
import { StalledEnquiriesCard } from "@/components/hub/StalledEnquiriesCard";
import { NeedsFilingCard } from "@/components/hub/NeedsFilingCard";
import { getPendingInboundEmails } from "@/lib/services/pending-inbound";
import { AnimatedSection } from "@/components/hub/AnimatedSection";
import { SectionReveal } from "@/components/hub/SectionReveal";
import { listAttachableFiles } from "@/lib/services/work-queue";
import { getSignedUrlMap } from "@/lib/supabase-storage";
import { GlassCard } from "@/components/glass/GlassCard";
// Experimental: the redesigned operational workspace, gated to the authorised
// account only (server-enforced, default-deny, impersonation-safe). Rendered
// beneath the greeting, ABOVE the existing cards, which stay for comparison.
import { getExperimentalAppearanceState } from "@/lib/agent/experimental-appearance";
import { HubDevControls } from "@/app/dev/components/align/hub/HubDevControls";
import { HubWorkspaceLive } from "./workspace/HubWorkspaceLive";
import { toReminderRows, toUnassignedRows, toRelistRows, toSurveyRows, toEnquiryRows, toDiaryEvents, toReminderChasePayloads, toEnquiryChasePayloads } from "./workspace/adapter";
import { getHubWeatherState } from "@/lib/weather/resolve";
import { resolveWeatherPostcode } from "@/lib/weather/location";
import { PipelineLoading } from "@/app/dev/components/align/hub/lower/PipelinePerformance";
import { ClientPortfolioUnavailable, LowerWorkspace } from "@/app/dev/components/align/hub/lower/LowerWorkspace";
import { buildLowerData } from "@/app/dev/components/align/hub/lower/adapter";
// Server-safe import: hub-view is a server component, so it must build the arc
// button class string from the non-"use client" module (importing from
// button.tsx threw "buttonClasses from the server" and crashed the hub).
import { buttonClasses } from "@/components/arc/button/button-classes";
import { StatBlock } from "@/components/ui/StatBlock";
import { LegendItem } from "@/components/ui/LegendItem";
import { EmptyState } from "@/components/arc/empty-state/empty-state";
import { MiniTable } from "@/components/ui/MiniTable";
import { PaymentBlockBanner } from "@/components/billing/PaymentBlockBanner";
import { PaymentMethodNudge } from "@/components/billing/PaymentMethodNudge";
import Link from "next/link";
import { withFrom } from "@/lib/agent/back-nav";
import { Clock, CheckCircle, Envelope, ChatCircleText, Phone, ChatText, UserCircle, CalendarCheck, ArrowRight, TrendUp, TrendDown } from "@phosphor-icons/react/dist/ssr";
import { listReviews } from "@/lib/services/reviews";
import { ReviewsDueCard } from "@/components/hub/ReviewsDueCard";
import { toUKDateStr, fmtCurrencyPence } from "@/lib/utils";
import { estimateChaseHoursSaved } from "@/lib/hub-estimates";
import { getAccessScope } from "@/lib/security/access-scope";
import { PageHeader } from "@/components/layout/PageHeader";
import { SectionSkeleton } from "@/components/loading/PageSkeletons";
import { TypedText } from "@/components/agent/TypedText";

// ── Helpers ───────────────────────────────────────────────────────────────────

function getGreeting(name: string): string {
  try {
    const hourStr = new Date().toLocaleString("en-GB", {
      timeZone: "Europe/London", hour: "numeric", hour12: false,
    });
    const hour = parseInt(hourStr, 10);
    const prefix = hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";
    return `${prefix}, ${extractFirstName(name)} 👋`;
  } catch {
    return `Hello, ${extractFirstName(name)}`;
  }
}

// Journey-aware subtitle for agency users: onboarding stage sets the baseline;
// today's signals (a completion / exchange due, files needing attention) take
// priority once they have sales. Priority is top-to-bottom, first match wins.
// The generic line is the safe fallback (used on a signals-load error). Strings
// approved by Ellis 2026-08-30.
function buildAgencySubtitle(s: HubSubtitleSignals): string {
  // No real sales yet.
  if (s.realSales === 0) {
    return s.hasDemo
      ? "You’re exploring the demo. Ready to add your own?"
      : "Your pipeline starts with your first sale.";
  }
  // Today's signals (they have at least one real sale).
  if (s.completionsToday > 0) {
    return s.completionsToday === 1
      ? "One of your sales completes today."
      : `${s.completionsToday} of your sales complete today.`;
  }
  if (s.exchangesToday > 0) {
    return s.exchangesToday === 1
      ? "One of your sales is set to exchange today."
      : `${s.exchangesToday} of your sales are set to exchange today.`;
  }
  if (s.exchangingThisWeek > 0) {
    return s.exchangingThisWeek === 1
      ? "One sale is on track to exchange this week."
      : `${s.exchangingThisWeek} sales are on track to exchange this week.`;
  }
  if (s.attentionCount === 1) return "One sale needs your attention today.";
  if (s.attentionCount > 1)  return `${s.attentionCount} sales need your attention today.`;
  // Nothing urgent — baseline by pipeline size.
  if (s.realSales === 1) return "Your first sale is up and running.";
  if (s.realSales <= 4)  return "Your pipeline is taking shape.";
  return "Everything’s on track. Nothing needs your attention today.";
}

async function getSubtitle(
  vis: AgentVisibility,
  isAdmin: boolean,
  isProgressor: boolean,
  isExternalProgressor: boolean,
  isBusinessOwner: boolean,
  progressorHasClients: boolean,
): Promise<string> {
  if (isAdmin) return "Here's what's happening across the platform today.";
  if (isExternalProgressor) {
    // Situation-aware, like the agency hub: onboarding lines first (clients →
    // first sale), then the identical today/attention/baseline journey once sales
    // exist. Falls back to the standard pipeline line if signals fail to load.
    try {
      return buildProgressorSubtitle(await getHubSubtitleSignals(vis), { isOwner: isBusinessOwner, hasClients: progressorHasClients });
    } catch {
      return "Here's what's happening across your pipeline today.";
    }
  }
  if (isProgressor) return "Here's what's happening with your assigned files today.";
  try {
    return buildAgencySubtitle(await getHubSubtitleSignals(vis));
  } catch {
    // Safe fallback (the previous static agency line) if signals fail to load.
    return "Here's what's happening across your pipeline today.";
  }
}

// External progression-business subtitle. Before any sales: the owner is guided to
// add a client, then a first sale; a team member (who can't add clients) is told
// assigned work will appear. Once sales exist, the journey is identical to the
// agency hub, so we reuse buildAgencySubtitle (its realSales === 0 branch is never
// reached here).
function buildProgressorSubtitle(
  s: HubSubtitleSignals,
  ctx: { isOwner: boolean; hasClients: boolean },
): string {
  if (s.realSales === 0) {
    if (!ctx.isOwner) return "Sales assigned to you will show up here.";
    return ctx.hasClients
      ? "Add your first sale for a client to get going."
      : "Start by adding your first client agency.";
  }
  return buildAgencySubtitle(s);
}

// Promoted to lib/utils (fmtCurrencyPence) so WinsCard + the forecast band
// format money identically; alias keeps this file's call sites unchanged.
const fmtCurrency = fmtCurrencyPence;

function fmtCompact(pence: number): string {
  const p = pence / 100;
  if (p >= 1_000_000) return `£${(p / 1_000_000).toFixed(1).replace(/\.0$/, "")}M`;
  if (p >= 1_000)     return `£${Math.round(p / 1_000)}k`;
  return `£${Math.round(p)}`;
}

function pickActivityGlyph(kind: "comm" | "milestone", description: string): {
  Icon: typeof CheckCircle;
  color: string;
} {
  if (kind === "milestone") {
    return { Icon: CheckCircle, color: "var(--agent-success)" };
  }
  const d = description.toLowerCase();
  if (d.includes("whatsapp")) {
    return { Icon: ChatCircleText, color: "#128c7e" }; // WhatsApp brand teal (deliberate)
  }
  if (d.includes("call")) {
    return { Icon: Phone, color: "var(--agent-info)" };
  }
  if (d.includes("sms")) {
    return { Icon: ChatText, color: "var(--agent-indigo)" };
  }
  return { Icon: Envelope, color: "var(--agent-coral-deep)" };
}

function timeAgo(date: Date): string {
  const secs = Math.floor((Date.now() - new Date(date).getTime()) / 1000);
  if (secs < 60)  return "just now";
  const mins = Math.floor(secs / 60);
  if (mins < 60)  return `${mins} min${mins === 1 ? "" : "s"} ago`;
  const hrs  = Math.floor(mins / 60);
  if (hrs  < 24)  return `${hrs} hr${hrs === 1 ? "" : "s"} ago`;
  const days = Math.floor(hrs / 24);
  return days === 1 ? "yesterday" : `${days} days ago`;
}

// Shared context passed to inner slots — cheap to compute in the shell.
type Ctx = {
  session: Session;
  vis: AgentVisibility;
  role: string;
  isInternalStaff: boolean;
  isProgressor: boolean;
  // Member (owner or team) of an external, non-TSP progression business — sees
  // the whole business book. Drives business-book copy; TSP progressors are false.
  isExternalProgressor: boolean;
  isAdmin: boolean;
  canCreateSale: boolean;
  // True only for a progression-business OWNER (flag-gated), whose first-run
  // empty state nudges "add your first client" instead of the passive
  // "files assigned to you will appear here". TSP internal progressors and
  // non-owner members are false.
  isBusinessOwner: boolean;
  // The claimed first sale (or null). Fetched once in the shell so the header
  // can swap its CTA and FullBodyGate can render the hero without re-querying.
  claimedFirstSale: Awaited<ReturnType<typeof getClaimedFirstSale>>;
};

// ── Inline section fallback — instant-shell slice (2026-09-18). Sections
// now show their SILHOUETTE (SectionSkeleton) instead of a "Loading X…"
// line/dots, so a cold hub reads as the page filling in rather than the
// app thinking. The label is kept for screen readers.

// ── Page — shell renders instantly, body gated behind pipelineStats+attention ─

export default async function Hub() {
  const session = await requireSession();
  const role              = session.user.role;
  const isInternalStaff   = role === "admin" || role === "sales_progressor" || role === "viewer";
  const hasOutsourced     = await agencyHasActiveOutsourcedFile(session.user.agencyId);
  const isProgressor      = role === "sales_progressor";
  const isAdmin           = hasAdminPowers(session);
  // Flag-gated + DB-checked: only a genuine progression-business owner. The
  // helper short-circuits (no query) when the flag is off.
  const isBusinessOwner   = isProgressor ? await isBusinessOwnerViewer(session) : false;
  // External progression business member (owner or team): sees the whole business
  // book, not TSP's per-user "assigned files". Reframes hub copy for them; a TSP
  // progressor returns false and keeps the existing "assigned files" wording.
  const isExternalProgressor = isProgressor ? await isExternalProgressorViewer(session) : false;
  // Whether the business has ≥1 client. Gates the team-member "New sale" entry (they
  // can't add clients themselves) AND the owner's onboarding subtitle (add-a-client
  // vs add-a-sale). Queried once, only for an external progressor.
  const progressorHasClients = isExternalProgressor && !!session.user.progressionBusinessId
    ? await businessHasClients(session.user.progressionBusinessId)
    : false;
  // A progressor gets a "New sale" entry: the owner always; a team member only
  // once the business has ≥1 client.
  const progressorCanCreate = isExternalProgressor && (isBusinessOwner || progressorHasClients);
  const canCreateSale     = role === "director" || role === "negotiator" || role === "admin" || progressorCanCreate;

  const vis = isInternalStaff
    ? resolveInternalVisibility(session.user.id, role, isAdmin, session.user.progressionBusinessId, session.user.progressionBusinessRole, session.user.canViewAllFiles)
    : await resolveAgentVisibility(session.user.id, session.user.agencyId);

  const greeting = getGreeting(session.user.name ?? "there");
  const [subtitle, claimedFirstSale] = await Promise.all([
    getSubtitle(vis, isAdmin, isProgressor, isExternalProgressor, isBusinessOwner, progressorHasClients),
    // Agency users only; a claimed single sale flips the header CTA to a
    // profile nudge and drives the welcome hero further down.
    isInternalStaff ? Promise.resolve(null) : getClaimedFirstSale(vis).catch(() => null),
  ]);

  const ctx: Ctx = { session, vis, role, isInternalStaff, isProgressor, isExternalProgressor, isAdmin, canCreateSale, isBusinessOwner, claimedFirstSale };

  // Future Glass vs Current. Server-enforced, RAW-identity gate (default-deny,
  // impersonation-safe). When Future Glass is on we render ONLY the redesigned
  // components and hide the un-migrated legacy cards — progressively reassembled
  // as each component is redesigned. Everyone else sees the complete Current Hub.
  const appearance = await getExperimentalAppearanceState(session);
  // Restricted Hub cutover (founder-approved 2026-12-12): for the authorised
  // allowlist (not impersonating), Future Glass is the SOLE Hub appearance —
  // pref-independent — and the Current/Future Glass switch is removed on Hub (the
  // HubDevControls overlay below is hidden). Everyone else is unaffected; every
  // other page still uses the opt-in `enabled`. Reversible via HUB_FG_CUTOVER.
  const fgMode = appearance.hubFgCutover || appearance.enabled || appearance.coreUniversal;
  // A quiet pipeline, a personal filter or a failed read must never replace real work.
  const firstRun = fgMode && !claimedFirstSale && !session.user.viewAsOperatorId &&
    await readHubCard(hubHasFiles(vis)) === false &&
    await readHubCard(welcomeDb.propertyTransaction.count({where:{AND:[
      scopeTransactionWhere(getAccessScope(session)), {isDemo:false,status:{not:"draft"}}
    ]}})) === 0;
  const lowerWorkspace = fgMode && !firstRun ? readLowerWorkspace(ctx) : null;

  // The business progressing this agency's files (null = TSP-outsourced /
  // self-signup → keeps the "our team" framing). Names the "send a note" button.
  const noteCopy = !isInternalStaff && hasOutsourced ? await getProgressorCopy(session.user.agencyId) : { count: 0, name: null };
  const noteTeamLabel = noteCopy.count >= 2 ? "your progressors" : (noteCopy.name ?? "our team");

  return (
    <div className="agent-shell-aligned" data-hub-page={fgMode || undefined} data-testid={firstRun ? "hub-empty-state" : "hub-full-state"} style={{ display: "flex", flexDirection: "column", minHeight: "100vh" }}>
      <WelcomeHub />

      {/* Typed in on mount: the header only renders once the greeting + subtitle
          are known (the loader stays blank), so there's no name-pops-in-late or
          subtitle-changes flash — it types straight to the final text. */}
      {!firstRun && <PageHeader
        {...(fgMode
          // Future Glass shell rule: the top bar already names the page ("Hub"), so
          // the greeting only gets a lede when it adds account-specific context.
          ? { title: <TypedText text={greeting} speed={32} />, lede: isAdmin ? undefined : subtitle }
          // Current mode unchanged: typed greeting as the title.
          : { title: <TypedText text={greeting} speed={32} />, subtitle: <TypedText text={subtitle} speed={20} startDelay={Array.from(greeting).length * 32 + 200} showCaret={false} /> })}
      >
        {claimedFirstSale ? (
          // While the welcome hero is up, the hero carries "Add another sale",
          // so this points at the one thing they haven't done: their profile.
          <Link href="/agent/account/profile" className={buttonClasses({ variant: "outline", size: "sm" })} style={{ textDecoration: "none" }}>
            <UserCircle size={15} weight="regular" />
            Complete your profile
          </Link>
        ) : null}
        {/* "New sale" button removed from the hub header (critique #298) — sale
            creation stays in the sidebar / /agent/transactions/new. */}
        {/* General (not-attached-to-a-sale) note: only when there's ONE obvious
            recipient. A 2+-progressor agency has no single destination, so the
            button hides and those notes are sent from inside a specific sale. */}
        {!isInternalStaff && hasOutsourced && noteCopy.count < 2 && (
          <AgentFlagButton transactionId={null} address="general" label={`Send a note to ${noteTeamLabel}`} />
        )}
      </PageHeader>}

      <div className="hub-content-pad" style={{ padding: "0 32px 24px", display: "flex", flexDirection: "column", gap: 20 }}>

        {/* Developer controls (Current/Future Glass + diary preview) live in a
            FLOATING overlay outside the page flow — they never occupy layout space or
            shift the composition. Authorised account only. */}
        {appearance.authorized && !appearance.hubFgCutover && <HubDevControls enabled={appearance.enabled} fgMode={fgMode} />}

        {/* Future Glass: the redesigned operational workspace, rendered exclusively. */}
        {firstRun && <Suspense fallback={<SectionSkeleton label="Loading your Hub" />}><HubWelcome session={session} greeting={greeting} canCreateSale={canCreateSale}
          owner={isBusinessOwner} hasClients={progressorHasClients}
          agenda={role !== "viewer" && <Suspense fallback={<SectionSkeleton label="Loading to-dos" />}>
            <HubAgendaSlot firstRun session={session} vis={vis}/>
          </Suspense>}/></Suspense>}
        {fgMode && !firstRun && (
          <Suspense fallback={<SectionSkeleton minHeight={180} rows={3} label="Loading your workspace" />}>
            <OperationalWorkspaceSlot ctx={ctx} />
          </Suspense>
        )}
        {lowerWorkspace && (
          <>
            {canUseClientCare(role) &&
              <Suspense fallback={<HubClientCare/>}><HubCareSlot/></Suspense>}
            <HubChecksPipelineLayout
              agenda={role!=="viewer" && <Suspense fallback={<HubWorkState/>}>
                <HubAgendaSlot session={session} vis={vis}/>
              </Suspense>}
              chains={role!=="viewer" && <Suspense fallback={<HubWorkState chain/>}>
                <HubChainSlot session={session} vis={vis}/>
              </Suspense>}
              checks={<Suspense fallback={<OperationalChecksSkeleton />}>
                <FutureGlassTriageSlot ctx={ctx} />
              </Suspense>}
              pipeline={<Suspense fallback={<PipelineLoading />}>
                <LowerWorkspaceSlot result={lowerWorkspace} part="pipeline" />
              </Suspense>}
              activity={<Suspense fallback={<SectionSkeleton minHeight={300} rows={5} label="Loading recent activity" />}>
                <LowerWorkspaceSlot result={lowerWorkspace} part="activity" />
              </Suspense>}
              wins={<Suspense fallback={<SectionSkeleton minHeight={180} rows={2} label="Loading wins" />}>
                <LowerWorkspaceSlot result={lowerWorkspace} part="wins" />
              </Suspense>}
            />
            <Suspense fallback={null}>
              <LowerWorkspaceSlot result={lowerWorkspace} part="clients" />
            </Suspense>
          </>
        )}

        {/* Payments — account-state banners, kept in both modes (an account-blocked
            warning must never be hidden). Self-contained; own async internally. */}
        {role === "director" && session.user.agencyId && (
          <PaymentBlockBanner agencyId={session.user.agencyId} />
        )}
        {role === "director" && session.user.agencyId && (
          <PaymentMethodNudge agencyId={session.user.agencyId} />
        )}

        {/* Body gate — decides empty vs full. NO outer SectionReveal wrap here:
            wrapping the body would fade everything as one block and swallow
            the per-section cascade. Each slot below owns its own SectionReveal
            with an `order` prop so they cascade top-to-bottom.

            Fallback is null (a brief blank), not the loading card: a brand-new
            account (no files) resolves to the empty state directly, so it never
            sees a skeleton. Accounts that DO have files fall through to the
            inner boundary below, which keeps the loading card for the real load. */}
        {/* Legacy Hub body — hidden in Future Glass mode, where only redesigned
            components show. Reassembled progressively as each is migrated. */}
        {!fgMode && (
          <>
            <Suspense fallback={null}>
              <BodyGate ctx={ctx} />
            </Suspense>

            {/* Nudge directors still on the shared fallback to set up their own email.
                Sits below the body (hero + what-happens-next in the empty state) so
                it reads as a follow-on, not a header banner. */}
            {role === "director" && session.user.agencyId && (
              <EmailSetupPrompt userId={session.user.id} />
            )}
            {/* External progression-business OWNER: same nudge, business copy. Only
                an owner can set up the business's default sender (the sender API is
                owner-gated), so team members don't see it. Readiness + dismissal are
                self-gated inside the component against the business sender status. */}
            {isBusinessOwner && (
              <EmailSetupPrompt userId={session.user.id} audience="business" />
            )}
          </>
        )}
      </div>
    </div>
  );
}

// ── BodyGate — pipeline zero + attention zero → welcome empty state ─────────

async function BodyGate({ ctx }: { ctx: Ctx }) {
  // Cheap first: a brand-new account (no real files) goes straight to the empty
  // state, with no loading card — this runs behind the null fallback above, so
  // it's a brief blank, then the empty state. Only accounts that actually have
  // files pay for the heavier pipeline + attention load, which keeps its card.
  const hasFiles = await hubHasFiles(ctx.vis);
  if (!hasFiles) return <EmptyStateBody ctx={ctx} />;
  return (
    <Suspense fallback={<SectionSkeleton minHeight={140} rows={2} label="Loading your hub" />}>
      <FullBodyGate ctx={ctx} />
    </Suspense>
  );
}

async function FullBodyGate({ ctx }: { ctx: Ctx }) {
  const [pipelineStats, attentionItems] = await Promise.all([
    getHubPipelineStats(ctx.vis),
    getHubAttentionItems(ctx.vis),
  ]);
  // Already resolved in the shell (drives the header CTA too) — reuse it.
  const claimedFirstSale = ctx.claimedFirstSale;
  // Rare: has files but they're all e.g. completed/withdrawn, so nothing is
  // active or needs attention. Keep the exact original semantics — show the
  // empty state (this path has already shown the loading card).
  const isEmpty = pipelineStats.activeFiles === 0 && attentionItems.length === 0;
  if (isEmpty) return <EmptyStateBody ctx={ctx} />;

  // Sign the claimed sale's photo once for the welcome hero (house-glyph
  // fallback when absent or the sign fails).
  let heroPhotoUrl: string | null = null;
  if (claimedFirstSale?.photoStoragePath) {
    const signed = await getSignedUrlMap([claimedFirstSale.photoStoragePath]).catch(() => new Map<string, string>());
    heroPhotoUrl = signed.get(claimedFirstSale.photoStoragePath) ?? null;
  }

  return (
    <>
      {claimedFirstSale && (
        <FirstSaleHero sale={{ id: claimedFirstSale.id, address: claimedFirstSale.address }} photoUrl={heroPhotoUrl} />
      )}
      <FullHubBody ctx={ctx} initialPipelineStats={pipelineStats} initialAttentionItems={attentionItems} />
    </>
  );
}

// ── Empty state — verbatim from previous implementation, no fade ────────────

async function EmptyStateBody({ ctx }: { ctx: Ctx }) {
  const { isProgressor, isExternalProgressor, canCreateSale, isBusinessOwner } = ctx;

  // Progression-business owner: their pipeline starts with a client, so their
  // first-run state nudges "add your first client" rather than the passive
  // assigned-files copy below (which is right for a TSP internal progressor).
  if (isBusinessOwner) {
    // Stage-aware copy: no clients -> add first client; clients added, no sales
    // yet -> add their first sale (critique #188).
    const stage = ctx.session.user.progressionBusinessId
      ? await getBusinessClientStage(ctx.session.user.progressionBusinessId)
      : { total: 0, pending: 0, sampleName: null };
    return (
      <div data-testid="hub-empty-state">
        <ProgressionOwnerEmptyState stage={stage} />
      </div>
    );
  }

  // Agency users (director / negotiator / admin) get the onboarding empty state.
  if (!isProgressor) {
    const pc = await getProgressorCopy(ctx.session.user.agencyId);
    const progressorName = pc.count >= 2 ? "your progressors" : pc.name;
    return (
      <div data-testid="hub-empty-state">
        <HubEmptyState userId={ctx.session.user.id} canCreateSale={canCreateSale} progressorName={progressorName} />
      </div>
    );
  }

  // Progressor: no assigned files, plus the decorative ghost preview below.
  return (
    <div data-testid="hub-empty-state" style={{ display: "flex", flexDirection: "column", gap: 20 }}>
      <div className="agent-glass-strong" style={{ borderRadius: "var(--agent-radius-xl)", padding: "22px 24px" }}>
        <EmptyState
          title={isExternalProgressor ? "No active sales yet" : "No assigned files yet"}
          description={isExternalProgressor ? "When your business takes on sales, you'll see them here." : "Files assigned to you will appear here."}
        />
      </div>

    </div>
  );
}

// ── Full hub body — layout container with each section in its own Suspense ──

function FullHubBody({
  ctx, initialPipelineStats, initialAttentionItems,
}: {
  ctx: Ctx;
  initialPipelineStats: Awaited<ReturnType<typeof getHubPipelineStats>>;
  initialAttentionItems: Awaited<ReturnType<typeof getHubAttentionItems>>;
}) {
  return (
    <Suspense fallback={null}>
      {/* ONE Suspense boundary, not per-section: the hub gathers every section's
          data first, then mounts them all together so the load-in cascade flows
          without the streaming layout-shuffle (render-all-then-bloom, 2026-10-18).
          Quiet body during the wait; the greeting above stays. */}
      <DiarySlot vis={ctx.vis} />

      <AttentionSlot vis={ctx.vis} initialAttentionItems={initialAttentionItems} canSeeUnassigned={!(ctx.isExternalProgressor && !ctx.isBusinessOwner)} />

      {/* Triage cards — Bookings to confirm → Mortgage offers expiring →
          Needs filing → Files to review → Gone quiet. Order + the
          collapsed-by-default clutter rule live inside the slot. */}
      <TriageCardsSlot
        ctx={ctx}
        attentionTxIds={initialAttentionItems.map((i) => i.transaction.id)}
        attentionHasReminders={initialAttentionItems.some((i) => !i.id.startsWith("xovr-"))}
        hasExchangeOverdue={initialAttentionItems.some((i) => i.id.startsWith("xovr-"))}
      />

      {/* Pipeline at a glance — 5 stage tiles */}
      <PipelineStagesSlot vis={ctx.vis} />

      {/* Pipeline health + Wins grid */}
      <div className="hub-grid-main" style={{ display: "grid", gridTemplateColumns: "2fr 1fr", gap: 16 }}>
        <PipelineHealthCard ctx={ctx} initialPipelineStats={initialPipelineStats} initialAttentionItems={initialAttentionItems} />
        <WinsCardSlot vis={ctx.vis} />
      </div>

      {/* Exchange forecast + (service split / your clients) grid. An external
          progressor who sees the whole book (owner or granted see-all) gets the
          "Your clients" card in the second column instead of the TSP service-split
          card. A see-own member (or a TSP progressor) keeps a single column —
          their hub is scoped to their own files, so a cross-client breakdown
          doesn't apply. vis.businessId is set only for a whole-book viewer. */}
      {(() => {
        const showClientsCard = ctx.isExternalProgressor && !!ctx.vis.businessId;
        const twoCol = !(ctx.isProgressor && !ctx.isAdmin && !showClientsCard);
        return (
          <div className="hub-grid-half" style={{ display: "grid", gridTemplateColumns: twoCol ? "1fr 1fr" : "1fr", gap: 16 }}>
            <ExchangeForecastCard ctx={ctx} />
            {showClientsCard ? (
              <ClientsBreakdownCard ctx={ctx} />
            ) : (!ctx.isProgressor || ctx.isAdmin) && (
              <ServiceSplitCard ctx={ctx} />
            )}
          </div>
        );
      })()}

      {/* Recent activity feed */}
      <ActivityRibbonSlot vis={ctx.vis} />
    </Suspense>
  );
}

// ── Experimental operational-workspace gate + slot ──────────────────────────
// Data comes from the SAME services the existing cards use (one authoritative
// source), mapped to the presentation shapes in ./workspace/adapter. The gate that
// decides whether to render this (RAW identity, default-deny, impersonation-safe)
// lives in Hub() as `appearance`.
async function readHubCard<T>(request: Promise<T>): Promise<T | null> {
  try { return await request; } catch { return null; }
}

async function HubCareSlot() {
  try {
    return <HubClientCare data={clientCareSummary(await readCare({summary:true}))}/>;
  } catch {
    return <HubClientCare data={null}/>;
  }
}

async function OperationalWorkspaceSlot({ ctx }: { ctx: Ctx }) {
  const canSeeUnassigned = !(ctx.isExternalProgressor && !ctx.isBusinessOwner);
  const [reminders, diary, unassigned, relists, bookings, enquiries, weather, weatherPostcode, calls] = await Promise.all([
    readHubCard(getHubAttentionItems(ctx.vis)),
    readHubCard(getHubDiary(ctx.vis)),
    canSeeUnassigned ? readHubCard(getHubUnassignedFiles(ctx.vis)) : Promise.resolve([]),
    readHubCard(getHubRelistsToAcknowledge(ctx.vis)),
    readHubCard(getBookingsToConfirm(ctx.vis, [])),
    readHubCard(getStalledEnquiries(ctx.vis)),
    readHubCard(getHubWeatherState(ctx.session.user.id)), // personal (user-level) location; never throws
    readHubCard(resolveWeatherPostcode(ctx.session.user.id)), // the saved postcode, to prefill inline edit
    readHubCard(directDiary(welcomeDb,ctx.session)),
  ]);
  const signedPhotos = await getSignedUrlMap([
    ...(reminders ?? []).map((item) => item.transaction.photoStoragePath),
    ...(diary ?? []).map((item) => item.photoStoragePath),
    ...(calls ?? []).map((item) => item.photoStoragePath),
    ...[unassigned, relists, bookings, enquiries].flatMap((items) =>
      (items ?? []).map((item) => item.photoStoragePath)),
  ]);
  const attention = [
    ...toReminderRows(reminders ?? [], signedPhotos),
    ...toUnassignedRows(unassigned ?? [], signedPhotos),
    ...toRelistRows(relists ?? [], signedPhotos),
  ];
  return (
    <SectionReveal order={0}>
      <HubWorkspaceLive
        attention={attention}
        surveys={toSurveyRows(bookings ?? [], signedPhotos)}
        enquiries={toEnquiryRows(enquiries ?? [], signedPhotos)}
        diary={toDiaryEvents(diary ?? [], signedPhotos)}
        calls={(calls ?? []).map(({photoStoragePath,...c}) => ({ ...c, photoUrl: photoStoragePath ? signedPhotos.get(photoStoragePath) ?? null : null }))}
        reminderPayloads={toReminderChasePayloads(reminders ?? [])}
        enquiryPayloads={toEnquiryChasePayloads(enquiries ?? [])}
        canAssign={canSeeUnassigned}
        error={{ attention: !reminders || !relists, unassigned: !unassigned, surveys: !bookings, enquiries: !enquiries, diary: !diary || !calls }}
        weather={weather ?? { status: "error" }}
        weatherPostcode={weatherPostcode}
        dateISO={new Date().toISOString()}
      />
      <AppointmentWork entries={await readHubCard(appointmentWork(welcomeDb,ctx.session))??[]} today={appointmentDay(new Date())}/>
    </SectionReveal>
  );
}

// The redesigned lower Hub — pipeline + performance + insight, beneath the
// operational workspace, in Future Glass mode. Reuses the SAME services + role
// gating as the legacy cards (buildLowerData reshapes, never recomputes).
async function readLowerWorkspace(ctx: Ctx) {
  const { vis } = ctx;
  const showClients = ctx.isExternalProgressor && !!vis.businessId;
  const clientPortfolio = showClients ? readHubCard(getFutureGlassClientPortfolio(ctx.session, vis)) : null;
  const [stages, stats, wins, activity] = await Promise.all([
    getHubPipelineStages(vis).catch(() => null),
    getHubPipelineStats(vis, true).catch(() => null),
    readHubCard(getHubWins(vis)),
    readHubCard(getHubRecentActivityFeed(vis, 6)),
  ]);
  const samplePaths = Object.values(stages ?? {}).map((s) => s.sample?.photoStoragePath).filter((p): p is string => !!p);
  const upcomingPaths = Object.values(stats?.comingUp.previews ?? {}).flat()
    .map(file => file.photoStoragePath).filter((path): path is string => !!path);
  const signed = await getSignedUrlMap([...new Set([...samplePaths, ...upcomingPaths])]).catch(() => new Map<string, string>());
  const data = buildLowerData(
    { stages, stats, wins, activity, signedSamplePhotos: Object.fromEntries(signed) },
    { isAdmin: ctx.isAdmin },
  );
  return { data, clientPortfolio, businessOwner: ctx.isBusinessOwner };
}

async function LowerWorkspaceSlot({ result, part }: { result: ReturnType<typeof readLowerWorkspace>; part: "pipeline" | "activity" | "wins" | "clients" }) {
  const { data, clientPortfolio, businessOwner } = await result;
  if (part === "clients" && !clientPortfolio) return null;
  return (
    <SectionReveal order={1}>
      <LowerWorkspace data={data} part={part} showUnavailableCharts
        clientPortfolioSlot={part === "clients" && clientPortfolio ? (
          <Suspense fallback={<ClientPortfolioCard portfolio={null} loading loadingOwner={businessOwner} />}>
            <ClientPortfolioSlot result={clientPortfolio} />
          </Suspense>
        ) : undefined} />
    </SectionReveal>
  );
}

async function ClientPortfolioSlot({ result }: { result: ReturnType<typeof getFutureGlassClientPortfolio> }) {
  const portfolio = await result;
  return portfolio ? <ClientPortfolioCard portfolio={portfolio} /> : <ClientPortfolioUnavailable />;
}

// ── Per-section async slots ─────────────────────────────────────────────────
// Each SectionReveal gets an `order` prop for the top-to-bottom 40ms cascade
// when multiple sections resolve within the same frame.

async function DiarySlot({ vis }: { vis: AgentVisibility }) {
  const diaryItems = await getHubDiary(vis);
  if (diaryItems.length === 0) return null;
  const photoUrlMap = await getSignedUrlMap(diaryItems.map((i) => i.photoStoragePath));
  const withPhotos = diaryItems.map((i) => ({
    ...i,
    photoUrl: i.photoStoragePath ? photoUrlMap.get(i.photoStoragePath) ?? null : null,
  }));
  return (
    <SectionReveal order={0}>
      <DiaryCard items={withPhotos} />
    </SectionReveal>
  );
}

async function AttentionSlot({
  vis, initialAttentionItems, canSeeUnassigned = true,
}: {
  vis: AgentVisibility;
  initialAttentionItems: Awaited<ReturnType<typeof getHubAttentionItems>>;
  // Assigning files is owner-only for an external progression business, so a
  // non-owner team member never sees the "needs assigning" queue (they add a sale
  // and it's theirs; they aren't responsible for assigning agent-added files).
  // True for everyone else (owner, TSP admin, agency users) — unchanged.
  canSeeUnassigned?: boolean;
}) {
  // Expired holds moved OUT of "Needs your attention" (2026-09-09): files on
  // hold with a return date are reviews, not steps to chase, so they now live
  // in the "Reviews due" section on /agent/to-do (see lib/services/reviews.ts +
  // ReviewsDuePointerSlot below). Needs-you is now cleanly reminders +
  // exchange-passed + the internal assign/relist/chain-setup queues.
  const [unassignedFiles, relistsToAcknowledge, chainSetupPending] = await Promise.all([
    canSeeUnassigned ? getHubUnassignedFiles(vis) : Promise.resolve([] as Awaited<ReturnType<typeof getHubUnassignedFiles>>),
    getHubRelistsToAcknowledge(vis),
    getHubChainSetupPending(vis),
  ]);
  const photoUrlMap = await getSignedUrlMap([
    ...initialAttentionItems.map((i) => i.transaction.photoStoragePath),
    ...unassignedFiles.map((f) => f.photoStoragePath),
    ...relistsToAcknowledge.map((r) => r.photoStoragePath),
    ...chainSetupPending.map((f) => f.photoStoragePath),
  ]);
  const signed = (path: string | null) => (path ? photoUrlMap.get(path) ?? null : null);

  // Split (Ellis, 2026-09-18): the synthetic exchange-overdue items ("xovr-…")
  // get their own card, leaving Needs-your-attention for real reminders.
  const withPhotos = initialAttentionItems.map((i) => ({ ...i, photoUrl: signed(i.transaction.photoStoragePath) }));
  const exchangeOverdue = withPhotos.filter((i) => i.id.startsWith("xovr-"));
  const reminderItems = withPhotos.filter((i) => !i.id.startsWith("xovr-"));
  // One-open rule: "Exchange dates passed" is open only when "Needs your
  // attention" is empty (reminders + files to assign + relists + chain-setup all
  // clear). When attention has anything, it's the open section and this collapses.
  const attentionHasContent = reminderItems.length > 0 || unassignedFiles.length > 0 || relistsToAcknowledge.length > 0 || chainSetupPending.length > 0;

  return (
    <>
      {/* Needs-your-attention and Exchange-dates-passed reveal as separate beats
          (order 1 then 1.5) instead of together — they used to share one
          SectionReveal. */}
      <SectionReveal order={1}>
        <AnimatedSection>
          <AttentionCard
            holds={[]}
            reminders={reminderItems}
            unassigned={unassignedFiles.map((f) => ({ ...f, photoUrl: signed(f.photoStoragePath) }))}
            relists={relistsToAcknowledge.map((r) => ({ ...r, photoUrl: signed(r.photoStoragePath) }))}
            chainSetup={chainSetupPending.map((f) => ({ ...f, photoUrl: signed(f.photoStoragePath) }))}
          />
        </AnimatedSection>
      </SectionReveal>
      {exchangeOverdue.length > 0 && (
        <SectionReveal order={1.5}>
          <AnimatedSection>
            <ExchangeOverdueCard items={exchangeOverdue} defaultCollapsed={attentionHasContent} />
          </AnimatedSection>
        </SectionReveal>
      )}
    </>
  );
}

// "Files to review" — the pointer banner grown into a full row-group drawer
// (Ellis, 2026-09-18). Due reviews only (today or earlier — the pointer's old
// count); upcoming + done stay on /agent/to-do, linked from the card footer.
// Rendered by TriageCardsSlot below.

// ── Hub-card row formatting (shared by the two lightweight list cards) ───────

function fmtShortDate(d: Date): string {
  return new Date(d).toLocaleDateString("en-GB", { day: "numeric", month: "short" });
}

// The "how urgent" chip: an expiring/quiet file that's close to (or past)
// exchange is the real worry; one far off is routine.
function exchangeMeta(exchangeDate: Date | null): { text: string | null; tone: "muted" | "warning" } {
  if (!exchangeDate) return { text: null, tone: "muted" };
  const days = Math.floor((exchangeDate.getTime() - Date.now()) / 86400000);
  if (days < 0) return { text: "Past its exchange target", tone: "warning" };
  if (days <= 30) return { text: `Near exchange · around ${fmtShortDate(exchangeDate)}`, tone: "warning" };
  return { text: `Exchange around ${fmtShortDate(exchangeDate)}`, tone: "muted" };
}

// On a "gone quiet" row the useful context is WHEN the client last engaged, not
// the exchange date (which has nothing to do with them going quiet). Each trigger
// gets its own dated stamp; it turns warning-toned once it's been a while.
function daysAgo(d: Date): number {
  return Math.floor((Date.now() - new Date(d).getTime()) / 86400000);
}
function goneQuietMeta(i: {
  kind: string;
  lastPortalVisitAt: Date | null;
  lastContactAt: Date | null;
  portalSetupAt: Date | null;
}): { text: string | null; tone: "muted" | "warning" } {
  if (i.kind === "portal_gone_quiet" && i.lastPortalVisitAt) {
    return { text: `Last opened ${fmtShortDate(i.lastPortalVisitAt)}`, tone: daysAgo(i.lastPortalVisitAt) >= 21 ? "warning" : "muted" };
  }
  if (i.kind === "long_silence" && i.lastContactAt) {
    return { text: `Last contact ${fmtShortDate(i.lastContactAt)}`, tone: daysAgo(i.lastContactAt) >= 21 ? "warning" : "muted" };
  }
  if (i.kind === "no_portal_activity" && i.portalSetupAt) {
    return { text: `Set up ${fmtShortDate(i.portalSetupAt)}, never opened`, tone: daysAgo(i.portalSetupAt) >= 30 ? "warning" : "muted" };
  }
  return { text: null, tone: "muted" };
}

function buildGoneQuietRows(
  items: Awaited<ReturnType<typeof getGoneQuietFiles>>,
  photoMap: Map<string, string>,
): HubRowData[] {
  return items.map((i) => {
    const meta = goneQuietMeta(i);
    return {
      transactionId: i.transactionId,
      href: withFrom(`/agent/transactions/${i.transactionId}`, "/agent/hub"),
      photoUrl: i.photoStoragePath ? photoMap.get(i.photoStoragePath) ?? null : null,
      address: i.propertyAddress,
      // No pill: the card is already titled "Gone quiet" and the subtext says
      // what happened — a per-row pill repeated the title on every line.
      pillLabel: null,
      pillTone: "muted" as HubRowTone,
      subtext: i.subtext,
      meta: meta.text,
      metaTone: meta.tone,
      dismissSignature: "quiet",
    };
  });
}

function buildMortgageRows(
  items: Awaited<ReturnType<typeof getUpcomingMortgageExpiries>>,
  photoMap: Map<string, string>,
): HubRowData[] {
  const todayMs = new Date().setHours(0, 0, 0, 0);
  return items.map((i) => {
    const days = Math.floor((new Date(i.expiryDate).setHours(0, 0, 0, 0) - todayMs) / 86400000);
    const pillLabel = days < 0
      ? (days === -1 ? "Expired yesterday" : `Expired ${-days} days ago`)
      : days === 0 ? "Expires today"
      : days === 1 ? "Expires tomorrow"
      : `${days} days left`;
    const pillTone: HubRowTone = days < 0 || days <= 7 ? "danger" : days <= 21 ? "warning" : "coral";
    const meta = exchangeMeta(i.exchangeDate);
    return {
      transactionId: i.transactionId,
      href: withFrom(`/agent/transactions/${i.transactionId}`, "/agent/hub"),
      photoUrl: i.photoStoragePath ? photoMap.get(i.photoStoragePath) ?? null : null,
      address: i.propertyAddress,
      pillLabel,
      pillTone,
      subtext: `${i.clientLabel} ${i.side === "seller_onward" ? "onward offer" : "offer"} · expires ${i.approx ? "approx " : ""}${new Date(i.expiryDate).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}`,
      meta: meta.text,
      metaTone: meta.tone,
      dismissSignature: `${i.side}:${new Date(i.expiryDate).toISOString().slice(0, 10)}`,
    };
  });
}

// "Files at risk" rows (agent-advantage item 1, founder-approved 2026-10-12).
// Two kinds only — client-engagement signals stay off this card by design.
function buildFilesAtRiskRows(
  items: Awaited<ReturnType<typeof getFilesAtRisk>>,
  photoMap: Map<string, string>,
): HubRowData[] {
  return items.map((i) => ({
    transactionId: i.transactionId,
    href: withFrom(`/agent/transactions/${i.transactionId}`, "/agent/hub"),
    photoUrl: i.photoStoragePath ? photoMap.get(i.photoStoragePath) ?? null : null,
    address: i.propertyAddress,
    pillLabel: "Ready but frozen",
    pillTone: "danger" as HubRowTone,
    subtext: `Ready to exchange since ${fmtShortDate(i.readySince)}. Nothing has moved in ${i.daysStalled} days.`,
    meta: null,
    metaTone: "muted" as const,
    dismissSignature: "ready_frozen",
  }));
}

function buildBookingRows(
  items: Awaited<ReturnType<typeof getBookingsToConfirm>>,
  photoMap: Map<string, string>,
): BookingConfirmRow[] {
  return items.map((i) => {
    const dateLabel = i.eventDate
      ? new Date(i.eventDate).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" })
      : "a date to confirm";
    const who = i.bookedByName ?? "A client";
    return {
      transactionId: i.transactionId,
      milestoneDefinitionId: i.milestoneDefinitionId,
      href: withFrom(`/agent/transactions/${i.transactionId}`, "/agent/hub"),
      photoUrl: i.photoStoragePath ? photoMap.get(i.photoStoragePath) ?? null : null,
      address: i.propertyAddress,
      kind: i.kind,
      pillLabel: i.kind === "valuation" ? "Valuation" : "Survey",
      subtext: `${who} booked this for ${dateLabel}`,
      eventDateISO: i.eventDate ? new Date(i.eventDate).toISOString().slice(0, 10) : null,
    };
  });
}

// The triage group below Needs-attention + Exchange-dates-passed. Order +
// default-open rules (Ellis, 2026-09-18), ranked by "costs you money or
// credibility today" down to "signal":
//   1. Surveys & valuations to confirm — a client is waiting, real date attached
//   2. Mortgage offers expiring        — dated, real consequence
//   3. Needs filing                    — emails sitting unmatched
//   4. Files to review                 — parked files whose date arrived
//   5. Gone quiet                      — signal only, dismissible
// Clutter rule: when MORE THAN ONE of these is on show, they all start
// collapsed (header, icon + count stay visible — one click to open). A lone
// card opens itself. Needs filing is exempt (small always-open tray, no
// drawer anatomy) but still counts toward "more than one".
//
// Dedup unchanged from the old LowerHubCards: mortgage excludes
// attention+bookings; gone-quiet excludes all three. Bookings are deliberately
// NOT deduped against attention — confirming a client's booking is a distinct
// action from an overdue chase, so a file legitimately appears in both.
async function FutureGlassTriageSlot({ ctx }: { ctx: Ctx }) {
  const { vis } = ctx;
  const hasFiles = await readHubCard(hubHasFiles(vis));
  if (hasFiles === false) return null;
  const showSearches=["sales_progressor","admin","superadmin"].includes(ctx.session.user.role);
  const [attention, stats, bookings, filing, reviews, searches] = await Promise.all([
    readHubCard(getHubAttentionItems(vis)),
    readHubCard(getHubPipelineStats(vis)),
    readHubCard(getBookingsToConfirm(vis)),
    readHubCard(getPendingInboundEmails()),
    readHubCard(listReviews(getAccessScope(ctx.session),
      (ctx.session.user.role === "director" || ctx.session.user.role === "negotiator") && !vis.seeAll ? ctx.session.user.id : undefined, ctx.session.user.id)),
    showSearches?readHubCard(getSearchesOutstanding(vis).then(rows=>rows.filter(r=>r.daysAgo>=SEARCH_OVERDUE_DAYS))):[],
  ]);
  if (stats?.activeFiles === 0 && attention?.length === 0 && reviews && !reviews.items.some(row=>row.reviewDate && toUKDateStr(row.reviewDate)<=toUKDateStr(new Date())) && filing?.length===0) return null;
  const attentionIds = attention?.map((row) => row.transaction.id) ?? [];
  const bookingIds = bookings?.map((row) => row.transactionId) ?? [];
  const exclusions = [...attentionIds, ...bookingIds];
  const [risk, mortgage] = await Promise.all([
    attention && readHubCard(getFilesAtRisk(vis, attentionIds)),
    attention && bookings && readHubCard(getUpcomingMortgageExpiries(vis, exclusions)),
  ]);
  const quiet = mortgage && await readHubCard(getGoneQuietFiles(
    vis, [...exclusions, ...mortgage.map((row) => row.transactionId)],
    { isExternalProgressor: ctx.isExternalProgressor },
  ));
  const now = new Date();
  const today = toUKDateStr(now);
  const [photos, files, details] = await Promise.all([
    getSignedUrlMap([...(risk ?? []), ...(mortgage ?? []), ...(reviews?.items ?? []), ...(quiet ?? []), ...(searches ?? [])]
      .map(row => row.photoStoragePath)).catch(() => new Map<string, string>()),
    filing?.length ? readHubCard(listAttachableFiles(vis)) : [],
    readHubCard(getCheckFileDetails(vis, [...(risk ?? []), ...(mortgage ?? []), ...(quiet ?? []), ...(searches ?? [])].map(row => row.transactionId))),
  ]);
  const detailMap = new Map(details?.map(row => [row.id, row]));
  function property(id: string, address: string, path: string | null | undefined) {
    const photoUrl = path ? photos.get(path) : null;
    const [title, ...tail] = address.split(",");
    const info = detailMap.get(id);
    const exchange = info?.expectedExchangeDate ?? info?.overridePredictedDate ?? info?.predictedExchangeDate;
    const fileDetails = info ? [
      info.status === "active" ? "Active sale" : info.status.replaceAll("_", " "),
      info.assignedUser?.name && "Progressor · " + info.assignedUser.name,
      exchange && (info.expectedExchangeDate ? "Expected exchange " : "Predicted exchange ") + fmtShortDate(exchange),
    ].filter(Boolean).join("\n") : undefined;
    return { photoUrl, fileDetails, transactionId: id, title: title.trim(), secondary: tail.join(",").trim(), href: withFrom(`/agent/transactions/${id}`, "/agent/hub") };
  }
  function data(queue: Queue, rows: Item[] | null, title?: string): QueueData {
    return { queue, title, availability: rows ? "ready" : "unavailable", rows: rows ?? [] };
  }
  const queues = [
    data("risk", risk?.map((row) => ({
      ...property(row.transactionId, row.propertyAddress, row.photoStoragePath), id: row.transactionId, signature: "ready_frozen",
      reason: "", duration: `${row.daysStalled} ${row.daysStalled === 1 ? "day" : "days"} without progress`, timing: `Ready to exchange since ${fmtShortDate(row.readySince)}`,
    })) ?? null),
    ...(showSearches?[data("searches", searches?.map(row=>({
      ...property(row.transactionId,row.address,row.photoStoragePath),id:row.transactionId,
      reason:"Search results outstanding",timing:"Ordered "+fmtShortDate(row.orderedAt),
      duration:row.daysAgo+" days waiting",timingTone:"warning" as const,
    }))??null)]:[]),
    data("mortgage", mortgage?.map((row) => {
      const { expired, conflict } = mortgageExpiryContext(row.expiryDate, row.exchangeDate, row.approx, now);
      const signature = `${row.side}:${row.expiryDate.toISOString().slice(0, 10)}`;
      const days = (Date.parse(toUKDateStr(row.expiryDate)) - Date.parse(today)) / 86_400_000;
      const duration = days < 0 ? `${-days} ${days === -1 ? "day" : "days"} ${row.approx ? "past estimate" : "expired"}`
        : days === 0 ? row.approx ? "Estimated today" : "Due today"
        : `${days} ${days === 1 ? "day" : "days"} ${row.approx ? "to estimate" : "left"}`;
      return {
        ...property(row.transactionId, row.propertyAddress, row.photoStoragePath), id: `${row.transactionId}:${signature}`, signature, conflict, duration,
        timingTone: days <= 7 ? "warning" : "muted",
        reason: `${row.clientLabel} ${row.side === "seller_onward" ? "onward mortgage offer" : "mortgage offer"}`,
        timing: `${row.approx ? "Estimated expiry" : expired ? "Expired" : "Expires"} ${fmtShortDate(row.expiryDate)}`,
        exchange: row.exchangeDate ? `Expected exchange ${fmtShortDate(row.exchangeDate)}` : "Exchange date unknown",
      };
    }) ?? null),
    data("filing", filing && groupThreads(filing).map((thread) => ({
      id: thread.rows[0].id, title: thread.latest.subject || "No subject", secondary: [thread.uniformDirection === "outbound" ? "To" : thread.uniformDirection === "inbound" ? "From" : "", thread.parties.join(", ")].filter(Boolean).join(" "),
      reason: thread.candidates.length === 1 && thread.candidates[0].address
        ? `Suggested file: ${thread.candidates[0].address}`
        : thread.candidates.length ? `${thread.candidates.length} suggested files` : "No suggested file",
      timing: `${thread.uniformDirection === "outbound" ? "Sent" : thread.uniformDirection === "inbound" ? "Received" : "Latest email"} ${fmtShortDate(thread.latest.receivedAt)}`,
      filing: {
        ids: thread.rows.map((email) => email.id),
        preview: thread.rows.map((email) => email.preview).filter(Boolean).join("\n\n"),
        candidates: [...thread.candidates].sort((a, b) => Number(b.status === "active") - Number(a.status === "active")).map((candidate) => ({
          id: candidate.transactionId, label: [candidate.address || "Property file", candidate.status?.replaceAll("_", " "), candidate.priceLabel].filter(Boolean).join(", "),
        })),
      },
    }))),
    data("reviews", reviews?.items.flatMap((row) => {
      if (!row.reviewDate || toUKDateStr(row.reviewDate) > today) return [];
      const hold = row.kind === "hold";
      return [{
        ...(row.transactionId ? property(row.transactionId, row.address ?? "Property file", row.photoStoragePath) : { title: row.kind === "manual" ? row.title : (row.address ?? "Property file"), secondary: "" }),
        id: row.key, hold, reviewId: row.kind === "manual" ? row.id : undefined,
        signal: hold ? row.origin === "chain_wait" ? "Chain wait" : row.origin === "remarketing" ? "Remarketing" : "On hold" : "Manual review",
        reason: row.kind === "hold" ? row.reason ?? "Review the hold before deciding what to do next." : [row.address ? row.title : null, row.notes].filter(Boolean).join(". "),
        timing: `Review due ${fmtShortDate(row.reviewDate)}`,
      }];
    }) ?? null),
    data("quiet", quiet?.map((row) => {
      const meta = goneQuietMeta(row);
      const event = row.kind === "portal_gone_quiet" ? row.lastPortalVisitAt
        : row.kind === "long_silence" ? row.lastContactAt
        : row.kind === "no_portal_activity" ? row.portalSetupAt : null;
      const days = event ? daysAgo(event) : null;
      return {
        ...property(row.transactionId, row.propertyAddress, row.photoStoragePath), id: row.transactionId, signature: "quiet",
        reason: row.subtext, timing: meta.text ?? "", timingTone: meta.tone,
        duration: days != null && days > 0 ? `${days} ${days === 1 ? "day" : "days"} ago` : undefined,
      };
    }) ?? null, vis.internalMode ? "Files gone quiet" : "Worth a nudge"),
  ];
  const first = queues.find((entry) => entry.rows.length > 0);
  return <HubOperationalLive key={`${vis.userId}:${vis.seeAll}:${vis.internalMode ?? ""}:${vis.agencyId ?? ""}`}
    files={files?.map(file => ({ id: file.id, label: file.propertyAddress }))}
    queues={queues.map((entry) => ({ ...entry, initiallyOpen: entry.queue === first?.queue }))} />;
}

async function TriageCardsSlot({ ctx, attentionTxIds, attentionHasReminders, hasExchangeOverdue }: { ctx: Ctx; attentionTxIds: string[]; attentionHasReminders: boolean; hasExchangeOverdue: boolean }) {
  const vis = ctx.vis;
  const canSeeUnassigned = !(ctx.isExternalProgressor && !ctx.isBusinessOwner);
  // Provisional buyer bookings awaiting our confirmation — agency (self-managed)
  // and internal (outsourced) both see their own, scoped inside the service.
  const bookings = await getBookingsToConfirm(vis);
  const bookingTxIds = bookings.map((b) => b.transactionId);
  const [mortgage, needsFiling, reviewsResult, filesAtRisk, unassigned, relists, chainSetup] = await Promise.all([
    getUpcomingMortgageExpiries(vis, [...attentionTxIds, ...bookingTxIds]),
    getPendingInboundEmails(),
    // Honour the viewer's "Just mine" toggle on the reviews card, like every
    // other hub card (which already read `vis`) — it alone used the toggle-blind
    // getAccessScope, so it leaked the whole agency's reviews in "mine".
    listReviews(
      getAccessScope(ctx.session),
      (ctx.session.user.role === "director" || ctx.session.user.role === "negotiator") && !vis.seeAll ? ctx.session.user.id : undefined,
      ctx.session.user.id,
    ).catch(() => ({ items: [] as Awaited<ReturnType<typeof listReviews>>["items"] })),
    // Files at risk dedupes against attention only — like bookings, a frozen
    // file with a provisional survey booking is two distinct actions.
    getFilesAtRisk(vis, attentionTxIds),
    // Re-read the "Needs your attention" queues (also fetched in AttentionSlot)
    // so the one-open rule below knows whether anything above the triage group
    // has content. Cheap list queries; kept here to preserve per-slot streaming.
    canSeeUnassigned ? getHubUnassignedFiles(vis) : Promise.resolve([] as Awaited<ReturnType<typeof getHubUnassignedFiles>>),
    getHubRelistsToAcknowledge(vis),
    getHubChainSetupPending(vis),
  ]);
  const mortgageTxIds = mortgage.map((m) => m.transactionId);
  // Gone quiet shows for self-managed agencies and internal staff alike
  // (getGoneQuietFiles scopes by agency vs assigned inside). Which signals it
  // returns depends on the audience (critique 2026-10-05) — isExternalProgressor
  // tells it an external, paying progression business from TSP's own team.
  const goneQuiet = await getGoneQuietFiles(
    vis,
    [...attentionTxIds, ...bookingTxIds, ...mortgageTxIds],
    { isExternalProgressor: ctx.isExternalProgressor },
  );
  // Enquiry loops silent past the escalation threshold — the safety net that shows
  // even when auto-chasing is off for the agency (getStalledEnquiries computes it).
  const stalledEnquiries = await getStalledEnquiries(vis);

  const todayStr = toUKDateStr(new Date());
  const reviewsDue = reviewsResult.items.filter((i) => i.reviewDate && toUKDateStr(i.reviewDate) <= todayStr);

  const presentCount =
    (filesAtRisk.length > 0 ? 1 : 0) +
    (bookings.length > 0 ? 1 : 0) +
    (mortgage.length > 0 ? 1 : 0) +
    (needsFiling.length > 0 ? 1 : 0) +
    (reviewsDue.length > 0 ? 1 : 0) +
    (goneQuiet.length > 0 ? 1 : 0) +
    (stalledEnquiries.length > 0 ? 1 : 0);
  if (presentCount === 0) return null;

  // One-open rule (Ellis, 2026-10-18): exactly one hub section is open by
  // default — the first non-empty in priority order. "Needs your attention"
  // (reminders + files to assign + relists + chain-setup) ranks first; "Exchange
  // dates passed" second (always shown, not collapsible); then these triage
  // cards. So if anything above is present, every triage card starts collapsed;
  // otherwise the first present triage card opens and the rest collapse.
  const attentionHasContent = attentionHasReminders || unassigned.length > 0 || relists.length > 0 || chainSetup.length > 0;
  const anythingAbove = attentionHasContent || hasExchangeOverdue;
  const triagePresent = [
    filesAtRisk.length > 0, bookings.length > 0, mortgage.length > 0,
    needsFiling.length > 0, reviewsDue.length > 0, goneQuiet.length > 0, stalledEnquiries.length > 0,
  ];
  const openIdx = anythingAbove ? -1 : triagePresent.indexOf(true);
  const collapsedAt = (idx: number) => idx !== openIdx;

  const photoMap = await getSignedUrlMap([
    ...filesAtRisk.map((i) => i.photoStoragePath),
    ...bookings.map((i) => i.photoStoragePath),
    ...mortgage.map((i) => i.photoStoragePath),
    ...reviewsDue.map((i) => i.photoStoragePath),
    ...goneQuiet.map((i) => i.photoStoragePath),
    ...stalledEnquiries.map((i) => i.photoStoragePath),
  ]);
  const reviewsWithPhotos = reviewsDue.map((i) => ({
    ...i,
    photoUrl: i.photoStoragePath ? photoMap.get(i.photoStoragePath) ?? null : null,
  }));

  return (
    <>
      {/* Files at risk leads the triage group — a frozen near-exchange sale or
          an unreachable solicitor outranks everything below it on the "costs
          you money or credibility today" scale. Subtitle copy LOCKED by the
          founder, 2026-10-12. */}
      {filesAtRisk.length > 0 && (
        <SectionReveal order={2}>
          <HubListCard
            cardKind="files_at_risk"
            iconName="warning"
            headerTone="danger"
            title="Files at risk"
            countWord={{ one: "file at risk", many: "files at risk" }}
            subtitle="Our overnight checks have flagged sales that may have stalled or need a follow-up."
            rows={buildFilesAtRiskRows(filesAtRisk, photoMap)}
            defaultCollapsed={collapsedAt(0)}
          />
        </SectionReveal>
      )}
      {bookings.length > 0 && (
        <SectionReveal order={3}>
          <BookingsToConfirmCard rows={buildBookingRows(bookings, photoMap)} defaultCollapsed={collapsedAt(1)} />
        </SectionReveal>
      )}
      {mortgage.length > 0 && (
        <SectionReveal order={4}>
          <HubListCard
            cardKind="mortgage_expiry"
            iconName="bank"
            headerTone="warning"
            title="Mortgage offers expiring"
            countWord={{ one: "mortgage offer expiring", many: "mortgage offers expiring" }}
            subtitle="Client mortgage offers nearing their expiry."
            rows={buildMortgageRows(mortgage, photoMap)}
            defaultCollapsed={collapsedAt(2)}
          />
        </SectionReveal>
      )}
      {needsFiling.length > 0 && (
        <SectionReveal order={5}>
          <NeedsFilingCard rows={needsFiling} defaultCollapsed={collapsedAt(3)} />
        </SectionReveal>
      )}
      {reviewsDue.length > 0 && (
        <SectionReveal order={6}>
          <ReviewsDueCard items={reviewsWithPhotos} defaultCollapsed={collapsedAt(4)} />
        </SectionReveal>
      )}
      {goneQuiet.length > 0 && (
        <SectionReveal order={7}>
          <HubListCard
            cardKind="gone_quiet"
            iconName="clock"
            headerTone="muted"
            // Floating agents (self-managed) only ever see the "a client who
            // was engaged went quiet" signal, framed as an action not a verdict.
            // Internal team + external progression businesses keep the work-queue
            // framing (critique 2026-10-05).
            title={vis.internalMode ? "Gone quiet" : "Worth a nudge"}
            countWord={vis.internalMode
              ? { one: "file gone quiet", many: "files gone quiet" }
              : { one: "to nudge", many: "to nudge" }}
            subtitle={vis.internalMode
              ? "Quiet for a while and may need a personal nudge."
              : "A client who was previously engaged has gone quiet. A quick personal check-in can help re-engage them."}
            rows={buildGoneQuietRows(goneQuiet, photoMap)}
            defaultCollapsed={collapsedAt(5)}
          />
        </SectionReveal>
      )}
      {stalledEnquiries.length > 0 && (
        <SectionReveal order={8}>
          <StalledEnquiriesCard rows={stalledEnquiries} signedPhotos={Object.fromEntries(photoMap)} defaultCollapsed={collapsedAt(6)} />
        </SectionReveal>
      )}
    </>
  );
}

async function PipelineStagesSlot({ vis }: { vis: AgentVisibility }) {
  const pipelineStages = await getHubPipelineStages(vis);
  // Sign the one sample photo per stage in a single batch; the card falls back
  // to the coral placeholder for any path that's absent or fails to sign.
  const samplePaths = [
    pipelineStages.new.sample, pipelineStages.onboarding.sample, pipelineStages.searches.sample,
    pipelineStages.enquiries.sample, pipelineStages.ready.sample, pipelineStages.exchanging.sample,
    pipelineStages.completed.sample,
  ].map((s) => s?.photoStoragePath).filter((p): p is string => !!p);
  const signed = await getSignedUrlMap(samplePaths).catch(() => new Map<string, string>());
  return (
    <SectionReveal order={9}>
      <PipelineAtAGlance stages={pipelineStages} signedPhotos={Object.fromEntries(signed)} />
    </SectionReveal>
  );
}

async function PipelineHealthCard({
  ctx, initialPipelineStats, initialAttentionItems,
}: {
  ctx: Ctx;
  initialPipelineStats: Awaited<ReturnType<typeof getHubPipelineStats>>;
  initialAttentionItems: Awaited<ReturnType<typeof getHubAttentionItems>>;
}) {
  const pipelineStats = initialPipelineStats;
  const attentionItems = initialAttentionItems;
  const health = await getHubPipelineHealth(ctx.vis);
  const escalatedCount    = attentionItems.filter((i) => i.urgency === "escalated").length;
  const attentionFileCount = new Set(attentionItems.map((i) => i.transaction.id)).size;
  const { isAdmin, isProgressor, isExternalProgressor } = ctx;

  // Momentum: last 30 days vs the previous 30 (fair like-for-like, unlike a
  // month-to-date comparison). Only shown with a real base (avoids "↑100%" off
  // one exchange from zero).
  const mom = health.exchangesPrev30 > 0
    ? Math.round(((health.exchangesLast30 - health.exchangesPrev30) / health.exchangesPrev30) * 100)
    : null;
  const momText = mom == null ? null : `${Math.abs(mom)}%`;
  // SLA colour by how good it actually is — never dress a low hit-rate as green.
  const slaColor = health.within12WeekPct == null
    ? "var(--agent-text-primary)"
    : health.within12WeekPct >= 70
      ? "var(--agent-success)"
      : health.within12WeekPct >= 40
        ? "var(--agent-warning)"
        : "var(--agent-text-secondary)";
  const showHealthStrip =
    health.medianDaysToExchange != null || health.within12WeekPct != null || health.exchangesLast30 > 0;

  // 8-week exchange series — drawn by <ExchangeSparkline/> (real-pixel, hover +
  // touch-scrub). Only the "has any data" check stays here.
  const spark = health.weeklyExchanges ?? [];
  const sparkHasData = spark.some((v) => v > 0);
  const hasHealthStats = health.medianDaysToExchange != null || health.within12WeekPct != null;

  return (
    <SectionReveal order={10}>
      <GlassCard glassId="hub-pipeline-health" label="Hub · Pipeline health" defaultVariant="v05" style={{ padding: "20px 24px", borderRadius: "var(--agent-radius-xl)" }}>
        <div className="agent-card-hdr-internal" style={{ marginBottom: 20, display: "flex", alignItems: "flex-start", justifyContent: "space-between" }}>
          <div>
            <p className="agent-eyebrow" style={{ marginBottom: 2 }}>Pipeline health</p>
            <p className="agent-card-subtitle">
              {isAdmin ? "Platform-wide pipeline at a glance." : isExternalProgressor ? "Your pipeline at a glance." : isProgressor ? "Your assigned files at a glance." : "Where your business stands today."}
            </p>
          </div>
        </div>

        <div className="hub-stats-grid" style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)" }}>
          {(
            [
              {
                value: pipelineStats.activeFiles.toLocaleString(),
                label: "Active files",
                // Demo drill-down reconciliation: link to the demo-excluded active
                // filter so the destination list matches this (demo-excluded) count.
                color: "var(--agent-coral-deep)",
                href: "/agent/transactions?filter=active",
                delta: pipelineStats.newThisMonth > 0 ? `+${pipelineStats.newThisMonth} this month` : null,
                deltaTone: "up" as const,
                sub: null,
                subTone: "muted" as const,
              },
              {
                value: pipelineStats.exchangingSoon.toLocaleString(),
                label: "Exchanging soon",
                color: "var(--agent-success)",
                href: pipelineStats.exchangingSoon > 0 ? "/agent/transactions?filter=exchanging-next-30-days" : null,
                delta: pipelineStats.comingUp.exchangingThisWeek > 0
                  ? `${pipelineStats.comingUp.exchangingThisWeek} this week`
                  : null,
                deltaTone: "up" as const,
                sub: null,
                subTone: "muted" as const,
              },
              {
                value: attentionFileCount.toLocaleString(),
                label: "Need attention",
                color: escalatedCount > 0 ? "var(--agent-danger)" : attentionFileCount > 0 ? "var(--agent-warning)" : "var(--agent-text-primary)",
                href: attentionFileCount > 0 ? "/agent/work-queue" : null,
                delta: escalatedCount > 0
                  ? `${escalatedCount} escalated`
                  : attentionFileCount === 0 ? "all clear" : null,
                deltaTone: (escalatedCount > 0 ? "down" : "flat") as "up" | "down" | "flat",
                sub: null,
                subTone: "muted" as const,
              },
              {
                value: fmtCurrency(pipelineStats.pipelineValuePence),
                label: "Pipeline value",
                color: "var(--agent-text-primary)",
                href: null,
                delta: null,
                deltaTone: "up" as const,
                // One sub-line: our forecast revenue (internal), or what's closing
                // this month (agency). Financial honesty: when files have no price
                // yet they contribute £0 to the total, so append "N without a price"
                // (only when > 0) so the figure never reads as a complete total when
                // it isn't. Counting only — the £ total itself is unchanged.
                sub: (() => {
                  const base = isAdmin
                    ? (pipelineStats.pipelineFeesPence > 0 ? `≈ ${fmtCurrency(pipelineStats.pipelineFeesPence)} our fees` : null)
                    : (pipelineStats.comingUp.closingThisMonth.total > 0 ? `${fmtCurrency(pipelineStats.comingUp.closingThisMonth.total)} closing` : null);
                  const missing = pipelineStats.pipelineUnpricedCount > 0
                    ? `${pipelineStats.pipelineUnpricedCount} without a price yet`
                    : null;
                  return [base, missing].filter(Boolean).join(", ") || null;
                })(),
                subTone: (isAdmin ? "fees" : "muted") as "fees" | "muted",
              },
            ] as { value: string; label: string; color: string; href: string | null; delta: string | null; deltaTone: "up" | "down" | "flat"; sub: string | null; subTone: "fees" | "muted" }[]
          ).map(({ value, label, color, href, delta, deltaTone, sub }, i) => {
            const inner = (
              <StatBlock
                eyebrow={label}
                value={value}
                numberSize="sm"
                valueColor={color}
                delta={delta ? (
                  <span style={{ fontSize: 10.5, fontWeight: 600, color: deltaTone === "down" ? "var(--agent-warning)" : deltaTone === "flat" ? "var(--agent-text-muted)" : "var(--agent-success)" }}>{delta}</span>
                ) : undefined}
                sub={sub ?? undefined}
              />
            );
            const cellStyle: React.CSSProperties = {
              display: "flex", flexDirection: "column", alignItems: "flex-start",
              padding: i === 0 ? "0 16px 0 0" : "0 16px",
              borderLeft: i > 0 ? "1px solid var(--agent-border-subtle)" : undefined,
            };
            return href ? (
              <Link key={i} href={href} style={{ ...cellStyle, textDecoration: "none" }} aria-label={label}>{inner}</Link>
            ) : (
              <div key={i} style={cellStyle} aria-label={label}>{inner}</div>
            );
          })}
        </div>

        {/* Health strip — speed + SLA as supporting stats, then the 30-day
            exchange count paired with its own 8-week trend as one unit. The
            trend draws to real pixels (never stretches) and reads each week on
            hover / touch-scrub. Reflows across three widths via the container
            query on .hub-health-cq. Hidden until there's an exchange to read. */}
        {showHealthStrip && (
          <div className="hub-health-cq">
            <div className="hub-health">
              {hasHealthStats && (
                <>
                  <div className="hub-health-stats">
                    {health.medianDaysToExchange != null && (
                      <div className="hub-health-stat">
                        <span className="hub-health-stat-n">{health.medianDaysToExchange}d</span>
                        <span className="hub-health-stat-l">Median to exch.</span>
                      </div>
                    )}
                    {health.within12WeekPct != null && (
                      <div className="hub-health-stat">
                        <span className="hub-health-stat-n" style={{ color: slaColor }}>{health.within12WeekPct}%</span>
                        <span className="hub-health-stat-l">Within 12 wks</span>
                      </div>
                    )}
                  </div>
                  <div className="hub-health-divider" aria-hidden />
                </>
              )}
              <div className="hub-health-hero">
                <div className="hub-health-hero-head">
                  <span className="hub-health-hero-n">
                    {health.exchangesLast30}
                    {momText && (
                      <span style={{ fontSize: 12, fontWeight: 600, marginLeft: 5, color: (mom ?? 0) >= 0 ? "var(--agent-success)" : "var(--agent-text-muted)", display: "inline-flex", alignItems: "center", gap: 2 }}>{(mom ?? 0) >= 0 ? <TrendUp size={12} weight="bold" /> : <TrendDown size={12} weight="bold" />}{momText}</span>
                    )}
                  </span>
                  <span className="hub-health-stat-l">Exchanges · last 30 days</span>
                </div>
                {sparkHasData && (
                  <div className="hub-health-trend">
                    <ExchangeSparkline weeks={spark} />
                    <span className="hub-health-trend-tag">8-week<br />trend</span>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* Coming up strip */}
        <div style={{
          borderTop: "1px solid var(--agent-border-subtle)",
          marginTop: 14, paddingTop: 10, paddingBottom: 2,
          display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap",
        }}>
          <span style={{ fontSize: 13, fontWeight: 600, color: "var(--agent-text-secondary)", whiteSpace: "nowrap" }}>
            Coming up:
          </span>

          <Link
            href="/agent/transactions?filter=exchanging-this-week"
            style={{
              fontSize: 13,
              color: pipelineStats.comingUp.exchangingThisWeek === 0
                ? "var(--agent-text-muted)"
                : "var(--agent-text-secondary)",
              textDecoration: "none",
              whiteSpace: "nowrap",
            }}
            className="coming-up-link"
          >
            {pipelineStats.comingUp.exchangingThisWeek} exchanging this week
          </Link>
          <span style={{ color: "var(--agent-border-subtle)", fontSize: 13, userSelect: "none" }}>·</span>
          <Link
            href="/agent/transactions?filter=completing-this-week"
            style={{
              fontSize: 13,
              color: pipelineStats.comingUp.completingThisWeek === 0
                ? "var(--agent-text-muted)"
                : "var(--agent-text-secondary)",
              textDecoration: "none",
              whiteSpace: "nowrap",
            }}
            className="coming-up-link"
          >
            {pipelineStats.comingUp.completingThisWeek} completing this week
          </Link>
          {isAdmin && pipelineStats.comingUp.feesThisWeekPence > 0 && (
            <>
              <span style={{ color: "var(--agent-border-subtle)", fontSize: 13, userSelect: "none" }}>·</span>
              <span style={{ fontSize: 13, fontWeight: 600, color: "var(--agent-coral-deep)", whiteSpace: "nowrap" }}>
                {fmtCurrency(pipelineStats.comingUp.feesThisWeekPence)} fees this week
              </span>
            </>
          )}
          <span style={{ color: "var(--agent-border-subtle)", fontSize: 13, userSelect: "none" }}>·</span>
          <Link
            href="/agent/transactions?filter=closing-this-month"
            style={{
              fontSize: 13,
              color: pipelineStats.comingUp.closingThisMonth.total === 0
                ? "var(--agent-text-muted)"
                : "var(--agent-text-secondary)",
              textDecoration: "none",
              whiteSpace: "nowrap",
            }}
            className="coming-up-link"
          >
            {fmtCompact(pipelineStats.comingUp.closingThisMonth.total)} closing this month
          </Link>
        </div>

        {/* "N files need chasing / nothing logged in 14+ days" pointer removed
            (critique #294): the count disagreed with the work queue it linked to,
            so it read as a false alarm. A follow-up critique is logged to put
            something trustworthy back in this slot. */}
      </GlassCard>
    </SectionReveal>
  );
}

async function WinsCardSlot({ vis }: { vis: AgentVisibility }) {
  const wins = await getHubWins(vis);
  return (
    <SectionReveal order={11}>
      <GlassCard glassId="hub-wins" label="Hub · Wins this month" defaultVariant="v05" style={{ padding: "20px 24px", borderRadius: "var(--agent-radius-xl)" }}>
        <WinsCard wins={wins} />
      </GlassCard>
    </SectionReveal>
  );
}

async function ExchangeForecastCard({ ctx }: { ctx: Ctx }) {
  const weeklyForecast = await getHubWeeklyForecast(ctx.vis);
  const next7Days  = weeklyForecast[0]?.count ?? 0;
  const next30Days = weeklyForecast.reduce((s, w) => s + w.count, 0);
  // Financial honesty: files in the forecast whose fee can't be computed (no price
  // / unset fee). Surfaced below so the fee figures never read as complete totals.
  const forecastUnknown = weeklyForecast.reduce((s, w) => s + (w.feeUnknownCount ?? 0), 0);
  // Busiest-week insight under the band: the count is printed on the cells,
  // so this adds the read ("where's the crunch, and how much is riding on it").
  const busiest = weeklyForecast.reduce((a, b) => (b.count > a.count ? b : a), weeklyForecast[0]);
  const busiestWeeksOut = busiest ? parseInt(busiest.label.replace(/\D/g, ""), 10) || 0 : 0;
  const busiestWhen = busiest?.isCurrentWeek
    ? "this week"
    : busiestWeeksOut === 1 ? "next week" : `${busiestWeeksOut} weeks out`;
  const { isAdmin, isProgressor, isExternalProgressor, isBusinessOwner } = ctx;
  // A progression business's own fee is shown only to the OWNER. Team members
  // don't see fee figures (their per-sale pay is a separate, not-yet-built model).
  const showForecastFee = !isExternalProgressor || isBusinessOwner;
  return (
    <SectionReveal order={12}>
      <GlassCard glassId="hub-exchange-forecast" label="Hub · Exchange forecast" defaultVariant="v05" style={{ padding: "20px 24px", borderRadius: "var(--agent-radius-xl)" }}>
        <div className="agent-card-hdr-internal">
          <p className="agent-eyebrow" style={{ marginBottom: 2 }}>Exchange forecast</p>
          <p className="agent-card-subtitle">
            {isAdmin ? "Platform-wide exchange forecast." : isExternalProgressor ? "Exchange forecast across your pipeline." : isProgressor ? "Exchange forecast for your assigned files." : "When your files are due to exchange."}
          </p>
        </div>

        {next30Days === 0 ? (
          <p style={{ fontSize: 13, color: "var(--agent-text-muted)", margin: "0 0 16px", lineHeight: 1.6 }}>
            No exchange dates in the next 5 weeks. Add expected exchange dates to your files to see them here.
          </p>
        ) : (
          <>
            <ForecastHeatBand data={weeklyForecast} />
            {busiest && busiest.count > 0 && (
              <p style={{ margin: "10px 0 4px", fontSize: 11, color: "var(--agent-text-muted)" }}>
                Your biggest week is {busiestWhen}: {busiest.count} {busiest.count === 1 ? "exchange" : "exchanges"}
                {showForecastFee && busiest.feesPence > 0 && `, ${fmtCurrency(busiest.feesPence)} in fees`}.
              </p>
            )}
            {showForecastFee && forecastUnknown > 0 && (
              <p style={{ margin: "2px 0 4px", fontSize: 11, color: "var(--agent-text-muted)" }}>
                Fees exclude {forecastUnknown} {forecastUnknown === 1 ? "sale" : "sales"} without a price yet.
              </p>
            )}
          </>
        )}

        <div style={{
          borderTop: "0.5px solid var(--agent-border-subtle)",
          paddingTop: 12,
          marginTop: next30Days === 0 ? 4 : 8,
        }}>
          {[
            { label: "This week", count: next7Days },
            { label: "Next 5 weeks", count: next30Days },
          ].map(({ label, count }) => (
            <div
              key={label}
              style={{ display: "flex", justifyContent: "space-between", marginBottom: 4 }}
            >
              <p style={{ margin: 0, fontSize: 12, color: "var(--agent-text-secondary)" }}>
                {label}
              </p>
              <p style={{
                margin: 0, fontSize: 12, fontWeight: 600,
                color: label === "This week" && count > 0 ? "var(--agent-coral-deep)" : "var(--agent-text-primary)",
              }}>
                {count} {count === 1 ? "exchange" : "exchanges"}
              </p>
            </div>
          ))}
          {next7Days > 0 && (
            <p style={{ margin: "8px 0 0", fontSize: 11, color: "var(--agent-coral-deep)", fontWeight: 500 }}>
              {next7Days === 1 ? "1 exchange this week. Check files are ready." : `${next7Days} exchanges this week. Check all files are ready.`}
            </p>
          )}
        </div>
      </GlassCard>
    </SectionReveal>
  );
}

// External progression business "Your clients" card — one row per client agency
// they're actively progressing sales for: active-sale count + pipeline value for
// everyone, plus the business's own fee income per client for the OWNER only.
async function ClientsBreakdownCard({ ctx }: { ctx: Ctx }) {
  const clients = await getHubClientBreakdown(ctx.vis);
  const showFee = ctx.isBusinessOwner;
  // Financial honesty: sales across all clients with no price recorded yet, so the
  // pipeline/fee totals understate. Surfaced as a footnote only when > 0 (mirrors
  // the already-honest Future Glass ClientPortfolioCard).
  const missingPrice = clients.reduce((s, c) => s + (c.activeSales - c.pricedSales), 0);
  return (
    <SectionReveal order={13}>
      <GlassCard glassId="hub-your-clients" label="Hub · Your clients" defaultVariant="v05" data-testid="hub-your-clients" style={{ padding: "20px 24px", borderRadius: "var(--agent-radius-xl)" }}>
        <div className="agent-card-hdr-internal">
          <p className="agent-eyebrow" style={{ marginBottom: 2 }}>Your clients</p>
          <p className="agent-card-subtitle">Active sales you&rsquo;re progressing for each client.</p>
        </div>
        {clients.length === 0 ? (
          <p style={{ margin: "16px 0 4px", fontSize: 13, color: "var(--agent-text-muted)" }}>No active sales with your clients yet.</p>
        ) : (
          <div style={{ marginTop: 6 }}>
            <MiniTable
              columns={[
                { key: "client", header: "Client", flex: true },
                { key: "active", header: "Active", width: 54 },
                { key: "pipeline", header: "Pipeline", width: 64 },
                ...(showFee ? [{ key: "fee", header: "Your fee", width: 56 }] : []),
              ]}
              rows={clients.map((c) => ({
                key: c.agencyId,
                client: c.agencyName,
                active: c.activeSales,
                pipeline: fmtCompact(c.pipelinePence),
                ...(showFee ? {
                  fee: c.feeSet
                    ? <span style={{ fontWeight: 600, color: "var(--agent-coral-deep)" }}>{fmtCompact(c.feePence)}</span>
                    : <Link href={`/agent/clients/${c.agencyId}`} className="agent-link" style={{ fontSize: 12, fontWeight: 600 }}>Set fee <ArrowRight size={11} weight="bold" className="agent-arrow-i" /></Link>,
                } : {}),
              }))}
            />
            {missingPrice > 0 && (
              <p style={{ margin: "8px 0 0", fontSize: 11, color: "var(--agent-text-muted)" }}>
                {missingPrice} {missingPrice === 1 ? "sale" : "sales"} without a price yet, so these totals may understate.
              </p>
            )}
          </div>
        )}
      </GlassCard>
    </SectionReveal>
  );
}

async function ServiceSplitCard({ ctx }: { ctx: Ctx }) {
  const serviceSplit = await getHubServiceSplit(ctx.vis);
  const savedHours = estimateChaseHoursSaved(serviceSplit.outsourced);
  const { isAdmin } = ctx;
  // For an invited agency, "our team" is actually the external business that
  // progresses their files; name it. Null (TSP-outsourced / self-signup) keeps
  // "our team" / "Our team" unchanged. Admins never see these (they get the
  // internal "us"/"we're progressing" copy below).
  const pc = isAdmin ? { count: 0, name: null } : await getProgressorCopy(ctx.session.user.agencyId);
  const multiProg = pc.count >= 2;
  const team = multiProg ? "your progressors" : (pc.name ?? "our team");
  const Team = multiProg ? "Your progressors" : (pc.name ?? "Our team");
  return (
    <SectionReveal order={13}>
      <GlassCard glassId="hub-service-split" label="Hub · Service split" defaultVariant="v05" data-testid="hub-service-split" style={{ padding: "20px 24px", borderRadius: "var(--agent-radius-xl)" }}>
        <div className="agent-card-hdr-internal">
          <p className="agent-eyebrow" style={{ marginBottom: 2 }}>{isAdmin ? "Service split" : "Who's managing"}</p>
          <p className="agent-card-subtitle">{isAdmin ? "Self-managed by agencies vs. outsourced to us." : `Files you manage and files ${team} ${multiProg ? "handle" : "handles"}.`}</p>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: 20, marginBottom: 4 }}>
          <ServiceSplitDonut
            selfManaged={serviceSplit.selfManaged}
            outsourced={serviceSplit.outsourced}
          />
          <div style={{ display: "flex", flexDirection: "column", gap: 10, flex: 1 }}>
            {(() => {
              const total = serviceSplit.selfManaged + serviceSplit.outsourced;
              return [
                { label: isAdmin ? "Self-managed" : "Managed by you", count: serviceSplit.selfManaged, color: "var(--agent-coral)" },
                { label: isAdmin ? "Outsourced to us" : Team,   count: serviceSplit.outsourced,  color: "var(--agent-warning)" },
              ].map(({ label, count, color }) => {
                const pct = total > 0 ? Math.round((count / total) * 100) : 0;
                return (
                  <div
                    key={label}
                    style={{ display: "flex", alignItems: "center", gap: 8 }}
                  >
                    <LegendItem color={color} label={label} style={{ flex: 1 }} />
                    <span style={{ fontSize: 13, fontWeight: 600, color: "var(--agent-text-primary)" }}>
                      {count}
                    </span>
                    <span style={{ fontSize: 11, color: "var(--agent-text-muted)", minWidth: 30, textAlign: "right" }}>
                      {pct}%
                    </span>
                  </div>
                );
              });
            })()}
          </div>
        </div>

        {/* Internal-only: where the fee income sits + who's on the platform.
            Agencies never see our pricing or a cross-agency breakdown. */}
        {isAdmin && (serviceSplit.feeSelfPence ?? 0) + (serviceSplit.feeOutsourcedPence ?? 0) > 0 && (
          <div style={{ borderTop: "0.5px solid var(--agent-border-subtle)", marginTop: 12, paddingTop: 12 }}>
            <p className="agent-eyebrow" style={{ marginBottom: 5 }}>
              By our fee income
            </p>
            {(() => {
              const self = serviceSplit.feeSelfPence ?? 0;
              const out = serviceSplit.feeOutsourcedPence ?? 0;
              const total = self + out;
              const selfPct = total > 0 ? (self / total) * 100 : 0;
              return (
                <>
                  <div style={{ height: 11, borderRadius: 999, overflow: "hidden", display: "flex", background: "var(--agent-border-subtle)" }}>
                    <div style={{ width: `${selfPct}%`, background: "var(--agent-coral)" }} />
                    <div style={{ width: `${100 - selfPct}%`, background: "var(--agent-warning)" }} />
                  </div>
                  <div style={{ display: "flex", justifyContent: "space-between", fontSize: 11, marginTop: 5, color: "var(--agent-text-secondary)" }}>
                    <span>Self-managed {fmtCurrency(self)}</span>
                    <span>Outsourced {fmtCurrency(out)}</span>
                  </div>
                </>
              );
            })()}
          </div>
        )}

        {isAdmin && (serviceSplit.feeOutsourcedUnknownCount ?? 0) > 0 && (
          <p style={{ margin: "6px 0 0", fontSize: 11, color: "var(--agent-text-muted)", lineHeight: 1.5 }}>
            Outsourced fees exclude {serviceSplit.feeOutsourcedUnknownCount} {serviceSplit.feeOutsourcedUnknownCount === 1 ? "sale" : "sales"} without a price yet.
          </p>
        )}

        {isAdmin && serviceSplit.topAgencies && serviceSplit.topAgencies.length > 0 && (
          <p style={{ margin: "10px 0 0", fontSize: 11, color: "var(--agent-text-muted)", lineHeight: 1.5 }}>
            Top: {serviceSplit.topAgencies.map((a) => `${a.name} (${a.count})`).join(" · ")}
            {serviceSplit.agencyCount ? ` · across ${serviceSplit.agencyCount} ${serviceSplit.agencyCount === 1 ? "agency" : "agencies"}` : ""}
          </p>
        )}

        <div style={{
          borderTop: "0.5px solid var(--agent-border-subtle)",
          paddingTop: 12, marginTop: 12,
        }}>
          {serviceSplit.outsourced > 0 ? (
            <div style={{
              display: "flex", alignItems: "center", gap: 10,
              padding: "10px 12px",
              border: "0.5px solid rgba(var(--agent-coral-base-rgb),0.20)",
              borderRadius: 10,
            }}>
              {/* Icon + its faded square removed (critique 2026-10-15) — text only. */}
              <p style={{
                margin: 0, fontSize: 12,
                color: "var(--agent-text-secondary)", lineHeight: 1.5,
              }}>
                {isAdmin ? (
                  <>We&apos;re progressing{" "}
                    <strong style={{ color: "var(--agent-text-primary)" }}>
                      {serviceSplit.outsourced} {serviceSplit.outsourced === 1 ? "file" : "files"}
                    </strong>
                    {" "}across all client agencies.
                  </>
                ) : (
                  <>{Team} is handling{" "}
                    <strong style={{ color: "var(--agent-text-primary)" }}>
                      {serviceSplit.outsourced} {serviceSplit.outsourced === 1 ? "file" : "files"}
                    </strong>
                    {savedHours > 0 && (
                      <>, saving you around{" "}
                        <strong style={{ color: "var(--agent-coral-deep)" }}>
                          {savedHours} hours
                        </strong>{" "}
                        this week
                      </>
                    )}
                    .
                  </>
                )}
              </p>
            </div>
          ) : (
            <p style={{ margin: 0, fontSize: 12, color: "var(--agent-text-muted)", lineHeight: 1.6 }}>
              {isAdmin
                ? "All files are self-managed by their agencies."
                : `You're managing all ${serviceSplit.selfManaged} ${serviceSplit.selfManaged === 1 ? "file" : "files"} yourself. Hand any over to ${team} any time.`}
            </p>
          )}
        </div>
      </GlassCard>
    </SectionReveal>
  );
}

async function ActivityRibbonSlot({ vis }: { vis: AgentVisibility }) {
  const feed = await getHubRecentActivityFeed(vis, 5);
  if (feed.length === 0) return null;
  return (
    <SectionReveal order={14}>
      <GlassCard
        glassId="hub-activity-ribbon"
        label="Hub · Recent activity"
        defaultVariant="v05"
        style={{ padding: "16px 20px", borderRadius: "var(--agent-radius-xl)" }}
      >
        <div className="agent-card-hdr-internal" style={{ marginBottom: 10 }}>
          <p className="agent-eyebrow" style={{ marginBottom: 2 }}>Recent activity</p>
          <p className="agent-card-subtitle">The latest across your files.</p>
        </div>
        <div style={{ display: "flex", flexDirection: "column" }}>
          {feed.map((a, i) => {
            const { Icon, color } = pickActivityGlyph(a.kind, a.description);
            // Every Recent Activity row opens the file's Activity tab — where all
            // of these updates (comms AND milestone events) live. The activity
            // feed now lives beside Steps on the merged tab (route still
            // /milestones), so point there directly rather than bouncing through
            // the /activity redirect (critique #272). The ?activity=<id> marker
            // scrolls the timeline to and highlights the exact entry on arrival,
            // since it can sit well below Steps (critique #268).
            const target = `/agent/transactions/${a.transactionId}/milestones?activity=${a.id}`;
            return (
              <Link
                key={`${a.transactionId}-${a.id}-${i}`}
                href={withFrom(target, "/agent/hub")}
                className="agent-hover-row"
                style={{
                  display: "flex", alignItems: "center", gap: 11,
                  padding: "9px 8px", borderRadius: 10, textDecoration: "none",
                  borderTop: i > 0 ? "0.5px solid var(--agent-border-subtle)" : undefined,
                }}
              >
                {/* Icon only — no faded backer (critique #242). */}
                <div style={{
                  width: 22, flexShrink: 0, color,
                  display: "flex", alignItems: "center", justifyContent: "center",
                }}>
                  <Icon size={19} weight="fill" />
                </div>
                <div style={{ minWidth: 0, flex: 1 }}>
                  <p style={{ margin: 0, fontSize: 13, fontWeight: 600, color: "var(--agent-text-primary)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                    {a.description}
                  </p>
                  <p style={{ margin: "1px 0 0", fontSize: 11, color: "var(--agent-text-muted)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                    {a.context}
                  </p>
                </div>
                <span style={{ fontSize: 11, color: "var(--agent-text-muted)", whiteSpace: "nowrap", flexShrink: 0 }}>
                  {timeAgo(a.at)}
                </span>
              </Link>
            );
          })}
        </div>
      </GlassCard>
    </SectionReveal>
  );
}

