import { CompletionError } from "@/components/completions/FutureGlassCompletions";
import { getExperimentalAppearanceState } from "@/lib/agent/experimental-appearance";
import { FloatingDock } from "@/components/agent/FloatingDock";
import { ExperimentalAppearanceSwitch } from "@/components/agent/ExperimentalAppearanceSwitch";
import Link from "next/link";
import { ClockCountdown, Plus, ListChecks, UserCircle, Buildings, UsersThree, Handshake } from "@phosphor-icons/react/dist/ssr";
import { EmptyStateLayout, EmptyStateHero, EmptyStateCard } from "@/components/agent/empty-state/EmptyState";
import { requireSession } from "@/lib/session";
import { hasAdminPowers } from "@/lib/agent-session";
import { getAgentCompletions, getAgentCompletedFiles, countAgentCompletedFiles, getCompletionsMomentum, resolveAgentVisibility, resolveInternalVisibility } from "@/lib/services/agent";
import { isBusinessOwnerViewer, businessHasClients } from "@/lib/services/progression-clients";
import {
  CompletionsGroupList,
  type CompletionGroup,
  type CompletionFileRow,
} from "@/components/completions/CompletionsGroupList";
import { CompletionsMomentum } from "@/components/completions/CompletionsMomentum";
import { CompletionsTimeline, type TimelineDay } from "@/components/completions/CompletionsTimeline";
import { CompletingTodayCard, type TodayFile } from "@/components/completions/CompletingTodayCard";
import { CompletedSection } from "@/components/completions/CompletedSection";
import { CompletionsWorkspace, type CompletedCompletionRow } from "@/components/completions/CompletionsWorkspace";
import { CompletionsReviewTrayProvider } from "@/components/completions/CompletionsReviewTray";
import { PageHeader } from "@/components/layout/PageHeader";
import { StatPill } from "@/components/layout/StatPill";
import type { PillColor } from "@/components/layout/StatPill";
import { getSignedUrlMap } from "@/lib/supabase-storage";
import { toUKDateStr } from "@/lib/utils";

const GROUP_STYLES_STAT = {
  overdue:   { statColor: "#dc2626", pillColor: "danger"  as PillColor },
  this_week: { statColor: "#d97706", pillColor: "warning" as PillColor },
  next_week: { statColor: "#3b82f6", pillColor: "muted"   as PillColor },
  later:     { statColor: "rgba(15,23,42,0.5)", pillColor: "muted" as PillColor },
  no_date:   { statColor: "rgba(15,23,42,0.4)", pillColor: "muted" as PillColor },
} as const;

const STAT_LABELS: Record<string, string> = {
  overdue:   "overdue",
  this_week: "this week",
  next_week: "next week",
  later:     "later",
  no_date:   "no date",
};

const ALL_GROUPS = [
  { key: "overdue"   as const, label: "Overdue" },
  { key: "this_week" as const, label: "Completing this week" },
  { key: "next_week" as const, label: "Completing next week" },
  { key: "later"     as const, label: "Later" },
  { key: "no_date"   as const, label: "No completion date set" },
];

// The bottom "Track your setup progress" guide card is built below but hidden
// until its "View all steps" modal exists (logged in docs/active/TODO.md).
const SHOW_SETUP_GUIDE = false;

export default async function AgentCompletionsPage() {
  const session = await requireSession();
  const appearance = await getExperimentalAppearanceState(session);
  // Future Glass applies when the restricted Completions cutover is on for this authorised,
  // non-impersonating identity (COMPLETIONS_FG_CUTOVER — defaults OFF) OR when they've opted in
  // via the switch. Everyone else keeps Current. Mirrors the Hub/Reminders/Enquiries cutovers.
  // Universal cutover: Future Glass Completions is the default for everyone via
  // FG_CORE_UNIVERSAL (coreUniversal), exactly like the Hub and Reminders. coreUniversal
  // is identity-independent and does NOT grant `authorized`, so developer tooling stays
  // allowlist-only. Independent rollback: remove `|| appearance.coreUniversal` here (or
  // unset FG_CORE_UNIVERSAL) and Completions falls back to the Current grouped layout.
  const fg = appearance.completionsFgCutover || appearance.enabled || appearance.coreUniversal;
  // The moveable Current/Future Glass switch is removed once the cutover is on (FG is then the
  // sole appearance for the authorised allowlist), exactly like Enquiries.
  const dock = appearance.authorized && !appearance.completionsFgCutover ? (
    <FloatingDock storageKey={"completions" + "DevCtl.pos.v1"} title="Dev" label="Completions developer controls">
      <div className="fdock-row"><span className="fdock-l">Appearance</span><ExperimentalAppearanceSwitch enabled={fg} /></div>
    </FloatingDock>
  ) : null;
  const isInternalStaff = session.user.role === "admin" || session.user.role === "sales_progressor" || session.user.role === "viewer";
  const isProgressor = session.user.role === "sales_progressor";
  const isAdmin = hasAdminPowers(session);
  // Founder-gated redesign (Completions master-detail). On prod only ellis sees
  // the new workspace; everyone else keeps the current grouped layout until the
  // wider release. Gate widens by editing this one check (mirrors AgentShell).
  const isFounder = (session.user.email ?? "").toLowerCase().trim() === "ellis@thesalesprogressor.co.uk";
  const isBusinessOwner = isProgressor ? await isBusinessOwnerViewer(session) : false;
  // Owner with a client already added -> empty-state CTA flips to "Add a sale" (#188).
  const ownerHasClients = isBusinessOwner && session.user.progressionBusinessId
    ? await businessHasClients(session.user.progressionBusinessId)
    : false;
  const ownerNeedsSale = isBusinessOwner && ownerHasClients;
  const vis = isInternalStaff
    ? resolveInternalVisibility(session.user.id, session.user.role, isAdmin, session.user.progressionBusinessId, session.user.progressionBusinessRole, session.user.canViewAllFiles)
    : await resolveAgentVisibility(session.user.id, session.user.agencyId);
  const data = await Promise.all([
    getAgentCompletions(vis),
    // audit 6: load a deep archive (not just 25) so the Completed tab's search
    // reaches historical files, and report the true total alongside it.
    getAgentCompletedFiles(vis, 250),
    getCompletionsMomentum(vis),
    countAgentCompletedFiles(vis),
  ]).catch(error => {
    if (!fg) throw error;
    console.error("[Completions] Could not load workspace", error);
    return null;
  });
  if (!data) return <>{dock}<CompletionError /></>;
  const [completions, completedFiles, momentum, completedTotal] = data;
  const files = completions.files;
  const feeAudience = completions.feeAudience;

  // Sign every property photo (pending + completed) in one round trip.
  const photoMap = await getSignedUrlMap([
    ...files.map((f) => f.photoStoragePath),
    ...completedFiles.map((f) => f.photoStoragePath),
  ]);
  const signed = (p: string | null) => (p ? photoMap.get(p) ?? null : null);

  const now = new Date();
  const todayStr = toUKDateStr(now);
  const in7Str  = toUKDateStr(new Date(now.getTime() + 7 * 86400000));
  const in14Str = toUKDateStr(new Date(now.getTime() + 14 * 86400000));

  function urgencyFor(date: Date | null) {
    if (!date) return "no_date";
    const dStr = toUKDateStr(date);
    if (dStr < todayStr) return "overdue";
    if (dStr < in7Str)   return "this_week";
    if (dStr < in14Str)  return "next_week";
    return "later";
  }

  const counts = { overdue: 0, this_week: 0, next_week: 0, later: 0, no_date: 0 };
  for (const f of files) counts[urgencyFor(f.completionDate)]++;

  const statSegments = (["overdue", "this_week", "next_week", "later", "no_date"] as const)
    .filter((k) => counts[k] > 0)
    .map((k) => ({ key: k, label: `${counts[k]} ${STAT_LABELS[k]}`, pillColor: GROUP_STYLES_STAT[k].pillColor, anchor: `#section-${k}` }));

  const totalValue = files.reduce((sum, f) => sum + (f.purchasePrice ?? 0), 0);

  // Audience-aware fees due on the in-flight completions. The viewer only ever
  // loaded their own files, and viewerFeePence is already the fee THEY earn, so
  // this total is theirs alone — no one else's fees are in scope. The caption
  // names whose fees these are; there is no switcher.
  const totalFeesPence = files.reduce((sum, f) => sum + (f.viewerFeePence ?? 0), 0);
  const feesCopy = {
    agency:   { label: "Your fees due",  note: "Your commission on the files you manage." },
    tsp:      { label: "TSP fees due",   note: "Our progression fee across every outsourced completion heading to the line." },
    business: { label: "Your fees due",  note: "Your rate-card fee, combined across every agency you progress." },
  }[feeAudience];

  // Week-ahead timeline: days (today..+14) that have completions, chain-flagged.
  const timelineDays: TimelineDay[] = (() => {
    const byDay = new Map<string, { dateObj: Date; count: number; chainCount: number }>();
    for (const f of files) {
      if (!f.completionDate) continue;
      const d = new Date(f.completionDate);
      const dStr = toUKDateStr(d);
      if (dStr < todayStr || dStr > in14Str) continue;
      const cur = byDay.get(dStr) ?? { dateObj: d, count: 0, chainCount: 0 };
      cur.count++;
      if ((f.chainSize ?? 1) > 1) cur.chainCount++;
      byDay.set(dStr, cur);
    }
    return [...byDay.entries()]
      .sort((a, b) => (a[0] < b[0] ? -1 : 1))
      .slice(0, 7)
      .map(([key, v]) => ({
        key,
        dow: v.dateObj.toLocaleDateString("en-GB", { weekday: "short" }),
        dayNum: v.dateObj.getDate(),
        count: v.count,
        chainCount: v.chainCount,
        isToday: key === todayStr,
      }));
  })();

  // Files completing today → the command card.
  const todayFiles: TodayFile[] = files
    .filter((f) => f.completionDate && toUKDateStr(new Date(f.completionDate)) === todayStr)
    .map((f) => ({
      id: f.id,
      propertyAddress: f.propertyAddress,
      purchasers: f.purchasers,
      purchasePrice: f.purchasePrice ?? null,
      chainSize: f.chainSize ?? 1,
      solsOk: !!f.vendorSolicitorName && !!f.purchaserSolicitorName,
      // 1.2: never collapse "buyer has the money" and "buyer sent it" into one
      // "funds with solicitor" — those mean different things and neither is receipt.
      fundsStatus: !isInternalStaff ? null : f.completionFundsSent === true ? "sent" : f.fundsInPlace === "yes" ? "available" : "awaiting",
      keysReleased: f.keysReleased,
      agencyKey: f.agencyKey,
    }));

  // Brand-new agency user OR progression-business owner (no pending, no completed
  // history): show the onboarding empty state (hero + "getting set up" cards).
  // Other internal staff (TSP progressors, admin, viewer) never see it.
  const isBrandNew = files.length === 0 && completedFiles.length === 0 && (!isInternalStaff || isBusinessOwner);

  // One mapping from a loaded file to the serialisable client row — shared by the
  // founder workspace (flat list) and the current grouped list, so they never drift.
  const toCompletionRow = (f: typeof files[number]): CompletionFileRow => ({
    id:                    f.id,
    ...(fg ? { viewerFeePence: f.viewerFeePence } : {}),
    propertyAddress:       f.propertyAddress,
    purchasePrice:         f.purchasePrice ?? null,
    agentFeeAmount:        f.agentFeeAmount ?? null,
    agentFeePercent:       f.agentFeePercent ?? null,
    agentFeeIsVatInclusive: f.agentFeeIsVatInclusive ?? null,
    purchasers:            f.purchasers,
    assignedUserName:      f.assignedUserName ?? null,
    assignedUserImage:     f.assignedUserImage ?? null,
    assignedUserJobTitle:  f.assignedUserJobTitle ?? null,
    agentUserName:         f.agentUserName ?? null,
    agentUserImage:        f.agentUserImage ?? null,
    agentUserJobTitle:     f.agentUserJobTitle ?? null,
    exchangedAtIso:        f.exchangedAt ? new Date(f.exchangedAt).toISOString() : null,
    completionDateIso:     f.completionDate ? new Date(f.completionDate).toISOString() : null,
    vendorSolicitorName:   f.vendorSolicitorName ?? null,
    purchaserSolicitorName: f.purchaserSolicitorName ?? null,
    ...(fg && feeAudience === "business" ? { agencyKey: f.agencyKey } : {}),
    agencyName:            isInternalStaff ? (f.agencyName ?? null) : undefined,
    photoUrl:              signed(f.photoStoragePath),
    internal:              isInternalStaff,
    hideFeeEdit:           isProgressor,
    chainSize:             f.chainSize,
    instructedAtIso:       f.instructedAt ? new Date(f.instructedAt).toISOString() : null,
    firstTimeBuyer:        f.firstTimeBuyer,
    sellingRelated:        f.sellingRelated,
    mortgageOfferExpiryIso: f.mortgageOfferExpiry ? new Date(f.mortgageOfferExpiry).toISOString() : null,
    ...(isInternalStaff ? {
      fundsInPlace:        f.fundsInPlace,
      depositPence:        f.depositPence,
      mortgagePence:       f.mortgagePence,
      otherFundsPence:     f.otherFundsPence,
      completionFundsSent: f.completionFundsSent,
    } : {}),
  });

  // Founder workspace inputs: a flat list of active rows + the completed rows.
  const activeRows: CompletionFileRow[] = files.map(toCompletionRow);
  const completedRows: CompletedCompletionRow[] = completedFiles.map((f) => ({
    id:                f.id,
    propertyAddress:   f.propertyAddress,
    completionDateIso: f.completionDate ? new Date(f.completionDate).toISOString() : null,
    exchangedAtIso:    f.exchangedAt ? new Date(f.exchangedAt).toISOString() : null,
    instructedAtIso:   f.createdAt ? new Date(f.createdAt).toISOString() : null,
    purchasePrice:     f.purchasePrice ?? null,
    agentFeeAmount:    f.agentFeeAmount ?? null,
    agentFeePercent:   f.agentFeePercent ?? null,
    agentFeeIsVatInclusive: f.agentFeeIsVatInclusive ?? null,
    purchasers:        f.purchasers,
    vendorSolicitorName:    f.vendorSolicitorName ?? null,
    purchaserSolicitorName: f.purchaserSolicitorName ?? null,
    ...(fg && feeAudience === "business" ? { agencyKey: f.agencyKey } : {}),
    agencyName:        isInternalStaff ? (f.agencyName ?? null) : undefined,
    assignedUserName:     f.assignedUserName ?? null,
    assignedUserImage:    f.assignedUserImage ?? null,
    assignedUserJobTitle: f.assignedUserJobTitle ?? null,
    agentUserName:        f.agentUserName ?? null,
    agentUserImage:       f.agentUserImage ?? null,
    agentUserJobTitle:    f.agentUserJobTitle ?? null,
    photoUrl:             signed(f.photoStoragePath),
  }));

  const onboarding = isBrandNew ? (
          <EmptyStateLayout
            ghost="completions"
            hero={
              <EmptyStateHero
                title="No completions yet"
                subtext={isBusinessOwner
                  ? "Once your clients' sales exchange, they'll appear here so you can track them through to completion."
                  : "Once a sale exchanges, it'll appear here so you can track it through to completion."}
                cta={
                  <Link href={!isBusinessOwner || ownerNeedsSale ? "/agent/transactions/new" : "/agent/clients"} className="agent-btn agent-btn-primary agent-btn-md" style={{ textDecoration: "none" }}>
                    <Plus size={16} weight="bold" />
                    {!isBusinessOwner ? "Add your first sale" : ownerNeedsSale ? "Add a sale" : "Add your first client"}
                  </Link>
                }
              />
            }
            aside={isBusinessOwner ? (
              <>
                <EmptyStateCard tint="coral" icon={<Handshake weight="regular" />} title="Add your clients" desc="Add the estate agents you work with. Each gets their own login and access to their sales." cta={<Link href="/agent/clients" className="agent-btn agent-btn-secondary agent-btn-sm">Add a client</Link>} />
                <EmptyStateCard tint="blue" icon={<UserCircle weight="regular" />} title="Complete your profile" desc="Add your contact details and photo so buyers and sellers know who they're dealing with." cta={<Link href="/agent/settings/profile" className="agent-btn agent-btn-secondary agent-btn-sm">Set up profile</Link>} />
              </>
            ) : (
              <>
                <EmptyStateCard tint="coral" icon={<UserCircle weight="regular" />} title="Complete your profile" desc="Add your contact details and photo so clients know who they're dealing with." cta={<Link href="/agent/account/profile" className="agent-btn agent-btn-secondary agent-btn-sm">Set up profile</Link>} />
                <EmptyStateCard tint="blue" icon={<Buildings weight="regular" />} title="Set up your agency" desc="Add your branding and contact details to personalise the client experience." cta={<Link href="/agent/account/profile" className="agent-btn agent-btn-secondary agent-btn-sm">Set up branding</Link>} />
                <EmptyStateCard tint="green" icon={<UsersThree weight="regular" />} title="Invite your team" desc="Give your negotiators access so they're ready when your first sales come in." cta={<Link href="/agent/account/team" className="agent-btn agent-btn-secondary agent-btn-sm">Invite team</Link>} />
              </>
            )}
            footer={SHOW_SETUP_GUIDE && (
              <div className="agent-glass" style={{ padding: "18px 20px", borderRadius: "var(--agent-radius-lg)", display: "flex", alignItems: "center", justifyContent: "space-between", gap: 16 }}>
                <div style={{ display: "flex", alignItems: "flex-start", gap: 12 }}>
                  <span style={{ width: 40, height: 40, borderRadius: "50%", background: "rgba(var(--agent-coral-rgb), 0.12)", color: "var(--agent-coral-deep)", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
                    <ListChecks size={20} weight="regular" />
                  </span>
                  <div>
                    <p style={{ margin: "0 0 3px", fontSize: 15, fontWeight: 500, lineHeight: 1.35, color: "var(--agent-text-primary)" }}>Track your setup progress</p>
                    <p style={{ margin: 0, fontSize: 13, color: "var(--agent-text-secondary)", lineHeight: 1.5 }}>Follow the Getting started guide to make sure you&apos;re ready to go.</p>
                  </div>
                </div>
                {/* TODO: opens the "View all steps" modal (see docs/active/TODO.md). */}
                <button type="button" className="agent-btn agent-btn-secondary agent-btn-sm" style={{ gap: 8, flexShrink: 0 }}>
                  <ListChecks size={14} weight="bold" />
                  View all steps
                </button>
              </div>
            )}
          />
  ) : null;

  if (fg) {
    return (
      <CompletionsReviewTrayProvider>
        {dock}
        {onboarding}
        <CompletionsWorkspace
          active={activeRows}
          completed={completedRows}
          completedTotal={completedTotal}
          internal={isInternalStaff}
          hideFeeEdit={isProgressor}
          todayFiles={todayFiles}
          overview={{
            today: todayStr,
            activeCount: activeRows.length,
            activeValue: totalValue,
            fees: totalFeesPence,
            feeAudience,
            feeLabel: feeAudience === "tsp" ? "Expected TSP progression fees" : feeAudience === "business" ? "Expected client fees" : "Expected net agency fees",
            feesUnpriced: files.filter(file => file.viewerFeePence == null).length,
            completedCount: momentum.completed30dCount,
            completedValue: momentum.completed30dValuePence,
            completedUnpriced: momentum.completed30dUnpriced,
            trend: momentum.completedTrend,
            averageDays: momentum.avgExchangeToCompletionDays,
            avgSampleSize: momentum.avgSampleSize,
            onTime: momentum.onTimePct,
            onTimeSampleSize: momentum.onTimeSampleSize,
          }}
        />
      </CompletionsReviewTrayProvider>
    );
  }

  // Pre-compute groups with serialisable per-file data for the client component
  const completionGroups: CompletionGroup[] = ALL_GROUPS.flatMap(({ key, label }) => {
    const group = files.filter((f) => urgencyFor(f.completionDate) === key);
    if (group.length === 0) return [];

    const groupValue      = group.reduce((sum, f) => sum + (f.purchasePrice  ?? 0), 0);
    // Audience-aware: the fee THIS viewer earns on the group (null = not set,
    // e.g. a business with no rate card — surfaced as the "fees TBC" state).
    const groupFeeTotal   = group.reduce((sum, f) => sum + (f.viewerFeePence ?? 0), 0);
    const missingFeeCount = group.filter((f) => f.viewerFeePence == null).length;

    /* OLD: server computed daysRel, daysLabel, daysColor (hex strings) and serialised into row.
       Now computed client-side in CompletionFileRowView via computeDays() using CSS var tokens.
       Row shape now comes from the shared toCompletionRow() above (deduped with the workspace). */
    const fileRows: CompletionFileRow[] = group.map(toCompletionRow);

    return [{ key, label, files: fileRows, groupValue, groupFeeTotal, missingFeeCount }];
  });

  return (
    <>
      {dock}
      {/* Header always shows — it matches the loading skeleton's title, so the
          onboarding empty state no longer flashes the header away on paint. */}
      <PageHeader
        title="Completions"
        subtitle={
          isAdmin      ? "All exchanged files across every agency." :
          isProgressor ? "Your outsourced files, tracking to completion." :
                         "Exchanged files, tracking to completion."
        }
      >
        {!isFounder && statSegments.map(s => (
          <StatPill key={s.key} href={s.anchor} label={s.label} color={s.pillColor} />
        ))}
      </PageHeader>

      {/* ── Body ─────────────────────────────────────────────────────────────── */}
      <CompletionsReviewTrayProvider>
      <div className="px-4 md:px-8 pb-4 space-y-7 agent-bloom-stagger">

        {/* Empty state — brand-new agency users get the onboarding layout. */}
        {files.length === 0 && isBrandNew && onboarding}

        {/* Empty state — has completed history, or internal staff: the simpler card.
            Founder skips it: the workspace's own Active-tab empty + Completed tab cover it. */}
        {files.length === 0 && !isBrandNew && !isFounder && (
          <div className="agent-glass-strong agent-empty-card" style={{ padding: "48px 24px", textAlign: "center" }}>
            <ClockCountdown
              size={32}
              weight="regular"
              style={{ color: "var(--agent-text-muted)", margin: "0 auto 16px", display: "block", opacity: 0.45 }}
            />
            <p style={{ margin: "0 0 6px", fontSize: 15, fontWeight: 600, color: "var(--agent-text-primary)" }}>
              {completedFiles.length > 0 ? "Nothing heading to completion right now" : "No completions"}
            </p>
            <p style={{ margin: "0 auto", fontSize: 13, color: "var(--agent-text-muted)", maxWidth: 340, lineHeight: 1.5 }}>
              {completedFiles.length > 0
                ? "Exchanged sales will appear here. You can find your completed sales below."
                : "Sales will appear here once they exchange."}
            </p>
          </div>
        )}

        {/* Finish-line band — the payoff (completed, turnaround, on-time, in flight) */}
        {files.length > 0 && (
          <CompletionsMomentum
            completed30dCount={momentum.completed30dCount}
            completed30dValuePence={momentum.completed30dValuePence}
            avgExchangeToCompletionDays={momentum.avgExchangeToCompletionDays}
            onTimePct={momentum.onTimePct}
            inFlightCount={files.length}
            inFlightValuePence={totalValue}
            feesPence={totalFeesPence}
            feeLabel={feesCopy.label}
            feeNote={feesCopy.note}
          />
        )}

        {/* Completing today — command card (only on days there are completions) */}
        {todayFiles.length > 0 && <CompletingTodayCard files={todayFiles} />}

        {/* ── Founder redesign: master-detail workspace (Active / Completed tabs,
            sort, filters, neutral-shaded selection + floating detail panel). It
            replaces the grouped list, the week-ahead timeline and the completed
            section below. Everyone else keeps those unchanged. ───────────────── */}
        {isFounder && <CompletionsWorkspace active={activeRows} completed={completedRows} internal={isInternalStaff} />}

        {/* Week-ahead timeline */}
        {!isFounder && timelineDays.length > 0 && <CompletionsTimeline days={timelineDays} />}

        {/* ── Groups (collapsible, all start collapsed) ───────────────────── */}
        {!isFounder && completionGroups.length > 0 && (
          <CompletionsGroupList groups={completionGroups} />
        )}

        {/* ── Completed history (collapsed, 3 most recent) ─────────────────── */}
        {!isFounder && (
        <CompletedSection
          files={completedFiles.map((f) => ({
            id: f.id,
            propertyAddress: f.propertyAddress,
            completionDateIso: f.completionDate ? new Date(f.completionDate).toISOString() : null,
            exchangedAtIso: f.exchangedAt ? new Date(f.exchangedAt).toISOString() : null,
            purchasePrice: f.purchasePrice ?? null,
            agentFeeAmount: f.agentFeeAmount ?? null,
            purchasers: f.purchasers,
            agencyName: isInternalStaff ? (f.agencyName ?? null) : undefined,
            assignedUserName: f.assignedUserName ?? null,
            photoUrl: signed(f.photoStoragePath),
          }))}
        />
        )}
      </div>
      </CompletionsReviewTrayProvider>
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
