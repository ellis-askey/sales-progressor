// Agent file-detail SHELL (layout).
//
// 2026-09-20 perf overhaul (Layer 1). The file page used to be one route that
// rendered every tab's async server component at once — opening a file fired
// ~9 tab queries + sidebar + Overview simultaneously and saturated the DB
// connection pool, so even the visible content crawled and each panel streamed
// in behind its own skeleton.
//
// Now the shell lives here and each tab is its own route segment (page.tsx =
// Overview, ./chain, ./milestones, ...). A layout is NOT re-rendered when you
// navigate between its child routes, so the hero / milestone strip / sidebar /
// tab bar mount once and never re-fetch or re-flash. Opening a file renders
// only this shell + the Overview segment; other tabs load on click and are
// cached client-side after.
//
// The shell resolves its trunk (session + transaction + flags) via the shared
// loadFilePageContext cache, so it and the active tab segment share a single
// transaction query on a cold load.

import { Suspense } from "react";
import { prisma } from "@/lib/prisma";
import { loadFilePageContext } from "@/lib/services/file-page-context";
import { getMilestonesCached } from "@/lib/services/cached-fetchers";
import { calculateProgress, computeEffectiveStartDate, detectPhase } from "@/lib/services/fees";
import { isExchangeOverdueStuck } from "@/lib/services/exchange-prediction";
import { isTerminalSale } from "@/lib/transactions/status";
import { totalHoldMs } from "@/lib/services/hold-duration";
import { fileProgressorLabel } from "@/lib/progression/identity";
import { getProgressorsForAgency, resolveBusinessOwner } from "@/lib/services/progression-clients";
import { progressionBusinessesEnabled, outsourcedIntakeEnabled } from "@/lib/progression/flags";
import { agencyOutsourcesToTsp } from "@/lib/agency/default-progressed-by";
import { ReviseExchangeBanner } from "@/components/transaction/ReviseExchangeBanner";
import { DemoFileMarker } from "@/components/transaction/DemoFileMarker";
import { AgentDemoHeroControls } from "@/components/transaction/AgentDemoHeroControls";

import { PropertyHero } from "@/components/transaction/PropertyHero";
import { FileProgressProvider } from "@/components/transaction/FileProgressContext";
import { FileTabsChrome } from "@/components/transaction/FileTabsChrome";
import { MilestoneTimelineStrip, type MilestoneStage } from "@/components/transaction/MilestoneTimelineStrip";
import { resolveDisplayStages, resolveExchangeDayGate } from "@/lib/milestones/display-stages";
import { EmailSettingsButton } from "@/components/transaction/EmailSettingsDrawer";
import { MosConfirmedNotice } from "@/components/transaction/MosConfirmedNotice";
import { RemindersReadyNotice } from "@/components/transaction/RemindersReadyNotice";
import { ClaimedToast } from "@/components/transaction/ClaimedToast";
import { ChainSetupFailedBanner } from "@/components/transaction/ChainSetupFailedBanner";
import { OnHoldBanner } from "@/components/transaction/OnHoldBanner";
import { RelistBanner } from "@/components/transaction/RelistBanner";
import { TransactionViewTracker } from "@/components/agent/TransactionViewTracker";
import { FileTimeTracker } from "@/components/transaction/FileTimeTracker";
import { ScrollTopOnFileChange } from "@/components/transaction/ScrollTopOnFileChange";

import { SidebarPanel } from "@/components/transaction/SidebarPanel";
import { ExchangeDayControl } from "@/components/transaction/ExchangeDayControl";
import { ExchangeDayReadyBanner } from "@/components/transaction/ExchangeDayReadyBanner";
import { getExchangeDayState, getExchangeDayAuthority } from "@/lib/services/exchange-day";
import { ClaimWelcomeAsync } from "@/components/transaction/ClaimWelcomeAsync";
import { ReconcileLaterAsync } from "@/components/transaction/ReconcileLaterAsync";
import { SidebarPanelSkeleton, FilePageSkeleton } from "@/components/transaction/PanelSkeletons";
import { TabBadgeCounts } from "@/components/transaction/TabBadgeCounts";
import { ReassignOwnerControl } from "@/components/transaction/ReassignOwnerControl";
import { AssignProgressorControl } from "@/components/transaction/AssignProgressorControl";
import { listAssignableAgentsForAgency, listInHouseProgressors } from "@/lib/services/agency-team";
import { GlassCard } from "@/components/glass/GlassCard";
import { ConfirmReviewTray } from "@/components/confirm-review/ConfirmReviewTray";
import { DemoTourMount } from "@/components/transaction/demo-tour/DemoTourMount";
import { ShellTimingBadge } from "@/components/transaction/ShellTimingBadge";
import { TabTimingBadge } from "@/components/transaction/TabTimingBadge";
import { getAccessScope } from "@/lib/security/access-scope";
import { canUseMessages, fileInMessagesPilot } from "@/lib/agency-features/messages";
import { getStickyNotesForFile } from "@/lib/services/sticky-notes";
import { StickyLayer } from "@/components/sticky/StickyLayer";

// Note: unstable_dynamicStaleTime is a page-only segment config (Next rejects it
// on layouts at build), so the 5-minute client-router reuse is set on each tab
// page.tsx instead — which is what actually gets cached per route anyway.

export default async function AgentTransactionFileLayout({
  params,
  children,
}: {
  params: Promise<{ id: string }>;
  children: React.ReactNode;
}) {
  const { id } = await params;
  // Fix (2026-09-21) — instant navigation feedback. The shell's data-fetching
  // sits BELOW the route's loading.tsx boundary (a loading.tsx only wraps the
  // page, not this layout), so while the shell fetched, clicking a file showed
  // no skeleton and the link never highlighted until everything resolved — the
  // "frozen click". This Suspense puts the file-shaped skeleton back in front of
  // the shell's work, so navigation paints the skeleton and commits the URL
  // (highlighting the clicked link) instantly, then streams the real shell in.
  // FileShell renders {children} in its tab-content slot, so it stays mounted
  // across tab navigations exactly like a layout — no re-fetch on tab switch.
  return (
    <Suspense fallback={<FilePageSkeleton />}>
      <FileShell id={id}>{children}</FileShell>
    </Suspense>
  );
}

async function FileShell({ id, children }: { id: string; children: React.ReactNode }) {
  const _t0 = Date.now();
  const ctx = await loadFilePageContext(id);
  const _trunkMs = Date.now() - _t0;
  const { session, transaction, isInternalStaff, isProgressor, isAdminRole, isEllis, isInternalTeam, isDirectorRole, isAgentRole } = ctx;

  const basePath = `/agent/transactions/${transaction.id}`;

  const showReassign = isDirectorRole && transaction.serviceType === "self_managed";

  // Perceived-performance (Layer 2 + Fix 2, 2026-09-21): the shell's independent
  // lookups run as ONE parallel barrier, and this barrier now holds ONLY what the
  // visible frame needs — milestones (hero % + strip), the agent user (hero
  // name), the reassign list, the hero photo, the exchange-day state (strip
  // control + banner + gate) and the demo-tour flag. file-setup was pulled out:
  // it only feeds the File setup tab's badge count, so it streams in after paint
  // via TabBadgeCounts instead of holding the tabs back. (spSenderIdentity is on
  // the Activity segment; exchangeAuthority stays below — it needs exchangeDay.)
  const _tBarrier = Date.now();
  const _mark: { label: string; ms: number }[] = [];
  const _timed = <T,>(label: string, p: Promise<T>): Promise<T> =>
    p.then(
      (r) => { _mark.push({ label, ms: Date.now() - _tBarrier }); return r; },
      (e) => { _mark.push({ label, ms: Date.now() - _tBarrier }); throw e; },
    );
  const [milestoneData, agentUser, assignableAgents, heroPhotoUrl, exchangeDay, demoTourUser, stickyNotes] = await Promise.all([
    _timed("ms", getMilestonesCached(id, session.user.agencyId).catch(() => null)),
    _timed("agent", transaction.agentUserId
      ? prisma.user.findUnique({
          where: { id: transaction.agentUserId },
          select: { id: true, name: true, email: true, firmName: true, image: true },
        })
      : Promise.resolve(null)),
    _timed("reassign", showReassign && session.user.agencyId
      ? listAssignableAgentsForAgency(session.user.agencyId).catch(() => [])
      : Promise.resolve([] as Awaited<ReturnType<typeof listAssignableAgentsForAgency>>)),
    _timed("photo", (async (): Promise<string | null> => {
      if (!transaction.photoStoragePath) return null;
      try {
        const { getSignedUrl, PROPERTY_PHOTO_URL_TTL } = await import("@/lib/supabase-storage");
        return await getSignedUrl(transaction.photoStoragePath, PROPERTY_PHOTO_URL_TTL);
      } catch (err) {
        console.warn("[file-detail] failed to sign property-photo URL", err);
        return null;
      }
    })()),
    _timed("exState", getExchangeDayState(transaction.id).catch(() => null)),
    _timed("demo", transaction.isDemo
      ? prisma.user
          .findUnique({ where: { id: session.user.id }, select: { demoTourCompletedAt: true, demoTourSkippedAt: true } })
          .catch(() => null)
      : Promise.resolve(null)),
    _timed("sticky", getStickyNotesForFile(id, getAccessScope(session)).catch(() => [])),
  ]);
  const _barrierMs = Date.now() - _tBarrier;

  // In-house progression: the agency's progressor pool + gate, for the file-page
  // "set/change progressor" control. Only for a self-managed agency file.
  const showProgressor = !isInternalStaff && transaction.serviceType === "self_managed" && !!session.user.agencyId;
  const [inHouseAgency, inHouseProgressors] = showProgressor
    ? await Promise.all([
        prisma.agency.findUnique({ where: { id: session.user.agencyId! }, select: { inHouseProgressionEnabled: true } }),
        listInHouseProgressors(session.user.agencyId!),
      ])
    : [null, [] as Awaited<ReturnType<typeof listInHouseProgressors>>];
  const inHouseEnabled = !!inHouseAgency?.inHouseProgressionEnabled;
  const currentProgressorName = transaction.assignedUserId
    ? (inHouseProgressors.find((p) => p.id === transaction.assignedUserId)?.name ?? null)
    : null;

  // ── Hero-level progress (derived from the critical-path milestones) ───
  const allMilestones = [
    ...(milestoneData?.vendor ?? []),
    ...(milestoneData?.purchaser ?? []),
  ];
  const completedMilestoneCodes = allMilestones.filter((m) => m.isComplete).map((m) => m.code);
  const progressSeed = allMilestones.map((m) => ({
    id: m.id,
    weight: Number(m.weight),
    isComplete: m.isComplete,
    isNotRequired: m.isNotRequired,
  }));
  const allCompletions = allMilestones
    .map((m) => m.completion)
    .filter((c): c is NonNullable<typeof c> => c != null);
  const progressAnchor = transaction.activeBuyerRound?.createdAt ?? transaction.createdAt;
  const effectiveStartDate = computeEffectiveStartDate(progressAnchor, allCompletions);
  const holdInput = { status: transaction.status, holdPeriods: transaction.holdPeriods };
  const progress = calculateProgress(
    (milestoneData?.vendor ?? []).map((m) => ({ weight: Number(m.weight), isComplete: m.isComplete, isNotRequired: m.isNotRequired })),
    (milestoneData?.purchaser ?? []).map((m) => ({ weight: Number(m.weight), isComplete: m.isComplete, isNotRequired: m.isNotRequired })),
    progressAnchor,
    transaction.overridePredictedDate ?? null,
    milestoneData ? {
      completedMilestoneCodes,
      purchaseType: transaction.purchaseType ?? null,
      tenure: transaction.tenure ?? null,
      isShareOfFreehold: transaction.isShareOfFreehold,
      effectiveStartDate,
    } : undefined,
    { status: transaction.status, holdMs: totalHoldMs(holdInput) },
  );
  if (milestoneData) {
    progress.fileLevelPhase = detectPhase(new Set(completedMilestoneCodes)).fileLevelPhase;
  }

  const lastMilestoneConfirmedAt = allCompletions
    .map((c) => c.completedAt)
    .filter((d): d is Date => d != null)
    .reduce<Date | null>((max, d) => (max && max > d ? max : d), null);
  const exchangeOverdueStuck = isExchangeOverdueStuck({
    exchangedAt: transaction.exchangedAt ?? null,
    expectedExchangeDate: transaction.expectedExchangeDate ?? null,
    overridePredictedDate: transaction.overridePredictedDate ?? null,
    lastMilestoneConfirmedAt,
  });
  const showExchangeOverdueBanner =
    !isTerminalSale(transaction.status) &&
    exchangeOverdueStuck.stuck &&
    !!exchangeOverdueStuck.passedDate &&
    (isInternalStaff || session.user.role === "superadmin" || transaction.serviceType === "self_managed");

  const assignedDisplayName = transaction.serviceType === "outsourced"
    ? ((transaction.assignedUser as { name?: string | null } | null)?.name ?? null)
    : (agentUser?.name ?? null);
  const assignedDisplayImage = transaction.serviceType === "outsourced"
    ? ((transaction.assignedUser as { image?: string | null } | null)?.image ?? null)
    : (agentUser?.image ?? null);

  // Who is progressing this file, agent-facing. Null for a TSP/legacy file — the
  // hero then keeps the unchanged "Managed by TSP" badge. For an external
  // progression business it carries the short display name (+ full name for the
  // tooltip) so the badge reads "Managed by {business}" instead of TSP.
  const fileProgressor = fileProgressorLabel(transaction.progressionBusiness);

  // The OWNER of an external progression business sees their own rate-card
  // earnings on files their business progresses (mirroring a TSP admin on a TSP
  // file). Regular team progressors do not. Gated to the owner of THIS file's
  // business, so it never affects TSP staff or TSP files.
  const businessOwner = isProgressor ? await resolveBusinessOwner(session) : null;
  const isBusinessOwnerOfFile =
    !!businessOwner && !!transaction.progressionBusinessId && businessOwner.businessId === transaction.progressionBusinessId;

  // A director may hand their OWN in-house file over to be progressed. When they
  // can, resolve the agency's inviting progressor so the handover modal reads
  // "Hand to {progressor}" and routes there; null (no progressor / flag off)
  // keeps the unchanged "hand to TSP" wording and routing.
  const canHandOverBase =
    session.user.role === "director" && transaction.serviceType === "self_managed" && transaction.status === "active";
  // All progressors the agency works with (for the handover picker when 2+). The
  // single-progressor name drives the unchanged "Hand to {name}" copy; a 2+ agency
  // leaves the name null (generic copy) and the modal shows a picker instead.
  const handoverProgressors =
    canHandOverBase && progressionBusinessesEnabled() && session.user.agencyId
      ? await getProgressorsForAgency(session.user.agencyId)
      : [];
  const handoverProgressorName = handoverProgressors.length === 1 ? handoverProgressors[0].name : null;
  // Handing a file to TSP's own team is offered ONLY when the outsourced-intake
  // master switch is on AND this agency is a legacy agency that may send to us
  // (agencyOutsourcesToTsp — the SAME gate the new-sale form + the server action
  // use, so the pill never offers a route the server would then refuse). Handing to
  // an EXTERNAL progressor (handoverProgressors) stays available regardless. The
  // server action re-checks; this only hides the pill a non-legacy agency shouldn't see.
  const handoverAgency = canHandOverBase && session.user.agencyId
    ? await prisma.agency.findUnique({ where: { id: session.user.agencyId }, select: { name: true, modeProfile: true } })
    : null;
  const agencyCanSendToTsp =
    outsourcedIntakeEnabled() &&
    agencyOutsourcesToTsp({ id: session.user.agencyId, name: handoverAgency?.name, modeProfile: handoverAgency?.modeProfile });
  const canAgentHandOver = canHandOverBase && (agencyCanSendToTsp || handoverProgressors.length > 0);

  // The progression business OWNER that runs this file can hand it back to the
  // agency (outsourced -> self-progress). Agents can't take a file back; only the
  // company progressing it can return it. isBusinessOwnerOfFile is true only for
  // the owner of THIS file's external business, so TSP-managed files (and non-owner
  // progressors) never see the control. The server action re-checks.
  const canOwnerHandBack =
    isBusinessOwnerOfFile && transaction.serviceType === "outsourced" && transaction.status === "active";

  // Chase timeline: the founder on every file; an agency on its own self-managed
  // files; and an internal viewer of an EXTERNAL progression-business file (the
  // progressor who runs it, or an admin overseeing them). `fileProgressor` is
  // non-null only for a non-TSP business, so TSP files and TSP's own team are
  // unaffected — their gate stays exactly as it was.
  const showChaseTimeline =
    isEllis
    || (!!session.user.agencyId && transaction.serviceType === "self_managed")
    || (isInternalStaff && !!fileProgressor);

  // (exchangeDay / demoTourUser resolved in the single barrier above. The File
  // setup badge streams in via TabBadgeCounts — it starts at 0 here.)

  // File setup is front-loaded work: it sits second (right after Overview) while a
  // file is young, then demotes toward the end once the file is 14+ days old and
  // setup is rarely revisited. Age is measured from when the file was created
  // (agents add a file once the sale is agreed). Everything else keeps a fixed
  // order that leads with the daily drivers: Overview, Steps, Reminders.
  const SETUP_DEMOTE_AFTER_MS = 14 * 24 * 60 * 60 * 1000;
  const setupMatured = Date.now() - transaction.createdAt.getTime() > SETUP_DEMOTE_AFTER_MS;
  const setupTab = { key: "setup", label: "File setup", badge: 0, icon: "setup" };

  // Native messaging (pilot): the Messages tab only renders for an allowlisted
  // pilot staff user on an allowlisted pilot file (both fail-closed). Invisible
  // to everyone else; the route itself also notFound()s off-pilot.
  const showMessages = canUseMessages(session) && fileInMessagesPilot(transaction.id);

  const tabs = [
    { key: "overview",   label: "Overview", icon: "house" },
    ...(setupMatured ? [] : [setupTab]),
    // Steps + the activity log are now one tab: the Steps panel renders at ~60%
    // with the activity feed as a ~40% column (milestones/page.tsx), so the
    // standalone Activity tab is gone and this one is labelled "Activity" (it
    // keeps the Steps icon, founder 2026-11-17). /activity redirects here.
    { key: "milestones", label: "Activity", icon: "steps" },
    // Chain sits right after Activity (founder 2026-12-02): it now carries the
    // same Steps rail, so the two read as a pair. Reminders follows.
    { key: "chain",      label: "Chain", icon: "chain" },
    { key: "reminders",  label: "Reminders", badge: 0, icon: "bell" },
    ...(showChaseTimeline ? [{ key: "chase", label: "Chase timeline", icon: "chase" }] : []),
    { key: "todos",      label: "To-Do", badge: 0, icon: "todo" },
    { key: "documents",  label: "Documents", icon: "documents" },
    ...(setupMatured ? [setupTab] : []),
    // WhatsApp tab for every file-access role (pivot 2026-10-18): capture is
    // per-connection now (agents + business members can link their own
    // numbers), so the conversations view is meaningful everywhere. The page
    // shows a guide-to-connect empty state when nothing's captured; the legacy
    // internal panel stays internal-only inside the page.
    ...(showMessages ? [{ key: "messages", label: "Messages", icon: "messages" }] : []),
    { key: "whatsapp", label: "WhatsApp", icon: "whatsapp" },
    // Client portal sits at the very end and STAYS there — even once File setup
    // demotes toward the end at 14 days, this remains the final tab (founder,
    // 2026-09-30). A read-only window onto exactly what each client sees.
    { key: "client-portal", label: "Client portal", icon: "portal" },
  ];

  const heroTopRightSlot = (() => {
    const internal =
      session.user.role === "sales_progressor" ||
      session.user.role === "admin" ||
      session.user.role === "superadmin";
    const agencySelfManaged = !internal && transaction.serviceType === "self_managed";
    if (!internal && !agencySelfManaged) return null;
    return <EmailSettingsButton transactionId={transaction.id} />;
  })();

  const sidebar = (
    <Suspense fallback={<SidebarPanelSkeleton />}>
      <SidebarPanel
        transaction={{
          id: transaction.id,
          propertyAddress: transaction.propertyAddress,
          purchasePrice: transaction.purchasePrice ?? null,
          tenure: transaction.tenure ?? null,
          purchaseType: transaction.purchaseType ?? null,
          isShareOfFreehold: transaction.isShareOfFreehold,
          hasManagementPack: transaction.hasManagementPack,
          isSharedOwnership: transaction.isSharedOwnership,
          status: transaction.status,
          chainLinkId: transaction.chainLinkId ?? null,
          overridePredictedDate: transaction.overridePredictedDate ?? null,
          completionDate: transaction.completionDate ?? null,
          createdAt: transaction.createdAt,
          lastActivityAt: transaction.lastActivityAt ?? null,
          serviceType: transaction.serviceType ?? null,
          progressionBusinessId: transaction.progressionBusinessId ?? null,
          progressionBusiness: transaction.progressionBusiness ?? null,
          freeOnExchange: transaction.freeOnExchange ?? null,
          firstOutsourcedFree: transaction.firstOutsourcedFree ?? null,
          agentFeeAmount: transaction.agentFeeAmount ?? null,
          agentFeePercent: transaction.agentFeePercent ? Number(transaction.agentFeePercent) : null,
          agentFeeIsVatInclusive: transaction.agentFeeIsVatInclusive ?? null,
          referralFee: transaction.referralFee ?? null,
          referredFirmId: transaction.referredFirmId ?? null,
          referredFirm: transaction.referredFirm ?? null,
          agentUserId: transaction.agentUserId ?? null,
          originalAgentUserId: transaction.originalAgentUserId ?? null,
          assignedUserId: transaction.assignedUserId ?? null,
          agencyId: transaction.agencyId,
          agency: transaction.agency ? { feeTier: transaction.agency.feeTier, legacyOutsourcedFeePence: transaction.agency.legacyOutsourcedFeePence } : null,
          holdPeriods: transaction.holdPeriods,
        }}
        isInternalStaff={isInternalStaff}
        isInternal={isInternalStaff}
        isDirectorRole={isDirectorRole}
        isProgressor={isProgressor}
        isAdminRole={isAdminRole}
        isBusinessOwnerOfFile={isBusinessOwnerOfFile}
        isAgentRole={isAgentRole}
        agencyId={session.user.agencyId}
        agentSlot={
          (showReassign && assignableAgents.length > 1) || inHouseEnabled ? (
            <span style={{ display: "inline-flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
              {showReassign && assignableAgents.length > 1 && (
                <ReassignOwnerControl
                  transactionId={transaction.id}
                  currentAgentUserId={transaction.agentUserId ?? null}
                  currentAgentName={assignedDisplayName}
                  currentUserId={session.user.id}
                  assignableAgents={assignableAgents}
                />
              )}
              {inHouseEnabled && (
                <AssignProgressorControl
                  transactionId={transaction.id}
                  currentAssignedUserId={transaction.assignedUserId ?? null}
                  currentAssignedName={currentProgressorName}
                  progressors={inHouseProgressors}
                />
              )}
            </span>
          ) : undefined
        }
      />
    </Suspense>
  );

  // Exchange-day control (under "View timeline" in the milestone strip).
  const exchangeDayActive = !!exchangeDay && exchangeDay.active && !exchangeDay.exchanged;
  const _tExch = Date.now();
  const exchangeAuthority = exchangeDayActive
    ? await getExchangeDayAuthority(transaction.id).catch(() => ({ seller: null, buyer: null }))
    : null;
  const _exchMs = Date.now() - _tExch;
  const _shellMs = Date.now() - _t0;
  const exchangeDayGate = resolveExchangeDayGate(allMilestones);
  const exchangeDayControl = exchangeDay && !exchangeDay.exchanged ? (
    <ExchangeDayControl
      transactionId={transaction.id}
      active={exchangeDay.active}
      completionDate={exchangeDay.completionDate ? exchangeDay.completionDate.toISOString() : null}
      authority={exchangeAuthority}
      locked={!exchangeDayGate.unlocked}
    />
  ) : null;

  const demoTourAutoStart =
    transaction.isDemo && !demoTourUser?.demoTourCompletedAt && !demoTourUser?.demoTourSkippedAt;

  return (
    <div className="glass-page agent-page pt-4 px-4 md:px-8" style={{ position: "relative" }}>
      <ScrollTopOnFileChange id={transaction.id} />
      {session.user.role === "superadmin" && (
        <div
          role="status"
          style={{
            display: "flex", alignItems: "center", gap: 10, marginBottom: 12,
            padding: "9px 14px", borderRadius: 12, fontSize: 13, fontWeight: 600,
            color: "#fff", background: "linear-gradient(90deg,#7c3aed,#4f46e5)",
            boxShadow: "0 4px 16px rgba(79,70,229,0.28)",
          }}
        >
          <span aria-hidden style={{ fontSize: 15 }}>⚡</span>
          <span>
            God mode: this is a live agency file. Anything you do here is invisible to them and recorded only in your private log.
          </span>
        </div>
      )}
      {isEllis && <ShellTimingBadge trunkMs={_trunkMs} barrierMs={_barrierMs} exchMs={_exchMs} shellMs={_shellMs} items={_mark} />}
      {isEllis && <TabTimingBadge enabled />}
      <TransactionViewTracker transactionId={id} propertyAddress={transaction.propertyAddress} userId={session.user.id} />
      <FileTimeTracker transactionId={id} isOnHold={transaction.status === "on_hold"} />
      <Suspense><MosConfirmedNotice /></Suspense>
      <Suspense><RemindersReadyNotice transactionId={id} /></Suspense>
      <Suspense><ClaimedToast address={transaction.propertyAddress} /></Suspense>
      <ClaimWelcomeAsync address={transaction.propertyAddress} transactionId={transaction.id} chainLinkId={transaction.chainLinkId ?? null} />
      <Suspense><ChainSetupFailedBanner /></Suspense>
      <OnHoldBanner
        show={transaction.status === "on_hold"}
        transactionId={transaction.id}
        previousPurchasePrice={transaction.purchasePrice}
        inChain={transaction.chainLinkId !== null}
      />
      {exchangeDayActive && !isTerminalSale(transaction.status) && !(exchangeDayGate.sellerReady && exchangeDayGate.buyerReady) && (
        <ExchangeDayReadyBanner sellerReady={exchangeDayGate.sellerReady} buyerReady={exchangeDayGate.buyerReady} />
      )}
      {transaction.isDemo && transaction.demoKind !== "agent_demo" && <DemoFileMarker transactionId={transaction.id} demoKind={transaction.demoKind} />}
      {showExchangeOverdueBanner && (
        <ReviseExchangeBanner
          transactionId={transaction.id}
          address={transaction.propertyAddress}
          passedDateIso={exchangeOverdueStuck.passedDate!.toISOString()}
        />
      )}
      <RelistBanner
        show={transaction.status === "withdrawn" && transaction.exchangedAt === null}
        transactionId={transaction.id}
        previousPurchasePrice={transaction.purchasePrice}
        inChain={transaction.chainLinkId !== null}
      />
      <ReconcileLaterAsync
        transactionId={id}
        chainLinkId={transaction.chainLinkId ?? null}
        tenure={transaction.tenure ?? null}
        purchaseType={transaction.purchaseType ?? null}
      />

      {/* Badge counts (Reminders + To-Do) stream in without blocking paint. */}
      <Suspense fallback={null}>
        <TabBadgeCounts
          transactionId={transaction.id}
          agencyId={session.user.agencyId ?? ""}
          transactionStatus={transaction.status}
          isInternalStaff={isInternalStaff}
        />
      </Suspense>

      <FileProgressProvider seed={progressSeed} fallbackPercent={progress.percent}>
        {/* ── Zone 1: Hero ── */}
        <div id="file-hero" className="agent-bloom" style={{ marginBottom: 20, scrollMarginTop: 12 }}>
          <PropertyHero
            demoControls={transaction.demoKind === "agent_demo" ? <AgentDemoHeroControls /> : undefined}
            address={transaction.propertyAddress}
            agencyName={transaction.agency.name}
            status={transaction.status}
            tenure={transaction.tenure ?? null}
            purchaseType={transaction.purchaseType ?? null}
            purchasePrice={transaction.purchasePrice ?? null}
            exchangeDate={transaction.expectedExchangeDate ?? null}
            percent={progress.percent}
            onTrack={progress.onTrack}
            serviceType={transaction.serviceType}
            hideServiceTypeBadge={false}
            managedByName={fileProgressor?.name ?? null}
            managedByFullName={fileProgressor?.fullName ?? null}
            backHref="/agent/transactions"
            assignedUserName={assignedDisplayName}
            assignedUserImage={assignedDisplayImage}
            inHouseProgressor={showProgressor && inHouseEnabled}
            inHouseProgressorName={(transaction.assignedUser as { name?: string | null } | null)?.name ?? null}
            inHouseProgressorImage={(transaction.assignedUser as { image?: string | null } | null)?.image ?? null}
            createdAt={transaction.createdAt}
            transactionId={transaction.id}
            inChain={!!transaction.chainLinkId}
            isAdminViewer={isAdminRole}
            canAgentHandOver={canAgentHandOver}
            canProgressorHandBack={canOwnerHandBack}
            handoverProgressorName={handoverProgressorName}
            handoverProgressors={handoverProgressors}
            photoUrl={heroPhotoUrl}
            overridePredictedDate={transaction.overridePredictedDate ?? null}
            topRightSlot={heroTopRightSlot}
            exchanged={transaction.exchangedAt !== null}
            exchangedDate={transaction.exchangedAt ?? null}
            isShareOfFreehold={transaction.isShareOfFreehold}
            hasManagementPack={transaction.hasManagementPack}
          />
        </div>

        {/* ── Zone 3: tab bar + Zone 4: milestone strip + Zone 5: active tab ── */}
        <FileTabsChrome
          tabs={tabs}
          sidebar={sidebar}
          basePath={basePath}
          heroConnected
          tourSlot={transaction.isDemo ? <DemoTourMount autoStart={demoTourAutoStart} demoKind={transaction.demoKind} /> : undefined}
          beforeContent={
            <GlassCard glassId="milestone-timeline" label="Milestone timeline strip" defaultVariant="v25" className="ms-timeline-lite agent-bloom" style={{
              borderRadius: 10,
              padding: "12px 18px",
              animationDelay: "80ms",
            }}>
              <MilestoneTimelineStrip
                stages={resolveDisplayStages(
                  [
                    ...(milestoneData?.vendor ?? []),
                    ...(milestoneData?.purchaser ?? []),
                  ],
                  {
                    expectedExchangeDate: transaction.expectedExchangeDate ?? null,
                    overridePredictedDate: transaction.overridePredictedDate ?? null,
                    targetCompletionDate: transaction.completionDate ?? null,
                  },
                  transaction.purchaseType ?? null,
                ) as MilestoneStage[]}
                exchangeDaySlot={exchangeDayControl}
                exchangeDayActive={exchangeDayActive}
              />
            </GlassCard>
          }
        >
          {children}
        </FileTabsChrome>
      </FileProgressProvider>

      <ConfirmReviewTray transactionId={transaction.id} />

      {/* Internal sticky-note layer — floats over the whole file, scrolls with it.
          The hero's post-it button spawns notes into this layer. */}
      <StickyLayer transactionId={transaction.id} initialNotes={stickyNotes} author={session.user.name ?? "You"} />
    </div>
  );
}
