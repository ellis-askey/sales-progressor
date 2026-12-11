import { requireSession } from "@/lib/session";
import { hasAdminPowers } from "@/lib/agent-session";
import { isBusinessOwnerViewer, getProgressorCopy } from "@/lib/services/progression-clients";
import {
  getAgentUpdatesFeed,
  getFileSnapshots,
  resolveAgentVisibility,
  resolveInternalVisibility,
  type UpdateFeedEntry,
} from "@/lib/services/agent";
import { Tray } from "@phosphor-icons/react/dist/ssr";
import { EmptyState } from "@/components/arc/empty-state/empty-state";
import { PageHeader } from "@/components/layout/PageHeader";
import { CommsEmptyState } from "@/components/agent/CommsEmptyState";
import { MarkBellReadOnView } from "@/components/agent/MarkBellReadOnView";
import {
  CommsActivityFeed,
  type DayBucket,
  type TxGroup,
  type UpdateRow,
} from "@/components/comms/CommsActivityFeed";
import { toUKDateStr } from "@/lib/utils";
import { getSignedUrlMap } from "@/lib/supabase-storage";
import { getExperimentalAppearanceState } from "@/lib/agent/experimental-appearance";
import { FloatingDock } from "@/components/agent/FloatingDock";
import { ExperimentalAppearanceSwitch } from "@/components/agent/ExperimentalAppearanceSwitch";

// Static placeholder fill for the empty-state ghost preview (settled, not loading).
const GHOST = "var(--agent-border-subtle, rgba(15,23,42,0.08))";

function dayLabel(d: Date | string) {
  const date = new Date(d);
  const todayStr = toUKDateStr(new Date());
  const yesterdayStr = toUKDateStr(new Date(Date.now() - 86_400_000));
  const dStr = toUKDateStr(date);
  if (dStr >= todayStr) return "Today";
  if (dStr >= yesterdayStr) return "Yesterday";
  return date.toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" });
}

// Map a service entry to the client render row, resolving the document's signed
// link from the batch-signed map.
function toRow(e: UpdateFeedEntry, signed: Map<string, string>, futureGlass: boolean): UpdateRow {
  const base = { id: e.id, atIso: e.at.toISOString(), who: e.who, side: e.side, ...(futureGlass ? { actorRole: e.actorRole, actorImage: e.actorImage } : {}) };
  switch (e.kind) {
    case "milestone":
      return { ...base, kind: "milestone", code: e.code, stageKey: e.stageKey, sentence: e.sentence, byName: e.byName, byImage: e.byImage, ...(futureGlass && e.presentation ? { presentation: e.presentation, actorRole: e.presentationRole, actorImage: e.presentationImage } : {}) };
    case "price":
      return { ...base, kind: "price", oldPrice: e.oldPrice, newPrice: e.newPrice, reason: e.reason, byName: e.byName };
    case "note":
      return { ...base, kind: "note", content: e.content, byName: e.byName, byImage: e.byImage };
    case "reply":
      return { ...base, kind: "reply", content: e.content };
    case "document":
      return { ...base, kind: "document", filename: e.filename, mimeType: e.mimeType, docUrl: e.storagePath ? signed.get(e.storagePath) ?? null : null, byName: e.byName };
    case "notification":
      return { ...base, kind: "notification", sentence: e.sentence, pill: e.pill };
  }
}

export default async function AgentCommsPage() {
  const session = await requireSession();

  // Experimental "Future Glass" appearance — strictly gated, server-enforced on
  // the RAW authenticated identity (see lib/agent/experimental-appearance.ts).
  // `authorized` controls the switch; `enabled` applies the proposed presentation.
  // For every other user this resolves to { authorized:false, enabled:false } and
  // the page renders exactly as it does today.
  const appearance = await getExperimentalAppearanceState(session);
  const fg = appearance.enabled;

  const isInternalStaff = session.user.role === "admin" || session.user.role === "sales_progressor" || session.user.role === "viewer";
  const isProgressor = session.user.role === "sales_progressor";
  const isAdmin = hasAdminPowers(session);
  const isBusinessOwner = isProgressor ? await isBusinessOwnerViewer(session) : false;
  const vis = isInternalStaff
    ? resolveInternalVisibility(session.user.id, session.user.role, isAdmin, session.user.progressionBusinessId, session.user.progressionBusinessRole, session.user.canViewAllFiles)
    : await resolveAgentVisibility(session.user.id, session.user.agencyId);

  let failed = false;
  const entries = await getAgentUpdatesFeed(vis, fg).catch(error => {
    if (!fg) throw error;
    failed = true;
    console.error("Unable to load Updates feed", error);
    return [];
  });

  // Sign every property photo AND document link in one round trip.
  const signPaths: (string | null)[] = [
    ...entries.map((e) => e.transaction.photoStoragePath),
    ...entries.flatMap((e) => (e.kind === "document" ? [e.storagePath] : [])),
  ];
  const signedMap = await getSignedUrlMap(signPaths);

  // Per-file snapshot (progress %, stage, next step) for the right column.
  let partial = false;
  const snapshotMap = await getFileSnapshots(vis, entries.map((e) => e.transaction.id)).catch(error => {
    if (!fg) throw error;
    partial = !failed && entries.length > 0;
    console.error("Unable to load Updates property snapshots", error);
    return new Map();
  });

  // Group into day buckets, each day grouped by transaction.
  const dayOrder: string[] = [];
  const dayLabels = new Map<string, string>();
  const dayTxMap = new Map<string, Map<string, TxGroup>>();

  for (const e of entries) {
    const relativeLabel = dayLabel(e.at);
    const label = fg && relativeLabel !== "Today" && relativeLabel !== "Yesterday"
      ? e.at.toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "Europe/London" })
      : relativeLabel;
    const key = fg ? toUKDateStr(e.at) : label;
    dayLabels.set(key, label);
    if (!dayTxMap.has(key)) {
      dayTxMap.set(key, new Map());
      dayOrder.push(key);
    }
    const txMap = dayTxMap.get(key)!;
    if (!txMap.has(e.transaction.id)) {
      txMap.set(e.transaction.id, {
        transactionId: e.transaction.id,
        transactionAddress: e.transaction.propertyAddress,
        photoUrl: e.transaction.photoStoragePath ? signedMap.get(e.transaction.photoStoragePath) ?? null : null,
        expectedExchangeIso: e.transaction.expectedExchangeDate ? e.transaction.expectedExchangeDate.toISOString() : null,
        status: e.transaction.status,
        snapshot: snapshotMap.get(e.transaction.id) ?? null,
        updates: [],
      });
    }
    txMap.get(e.transaction.id)!.updates.push(toRow(e, signedMap, fg));
  }

  const days: DayBucket[] = dayOrder.map((key, index) => {
    const label = dayLabels.get(key)!;
    return {
      ...(fg ? { id: key } : {}),
      label,
      txGroups: Array.from(dayTxMap.get(key)!.values()),
      defaultOpen: label === "Today" || label === "Yesterday" || (fg && index === 0),
    };
  });

  const dock = appearance.authorized ? <FloatingDock label="Updates developer controls" storageKey="updatesDevCtl.pos.v1">
    <ExperimentalAppearanceSwitch enabled={fg} />
  </FloatingDock> : null;

  if (fg) return <>
    <MarkBellReadOnView />
    {dock}
    <CommsActivityFeed days={days} appearance="futureglass" failed={failed} partial={partial} reference={Date.now()} />
  </>;

  // Only the empty state reads this, so resolve it only when we'll show it.
  const progressorCopy = entries.length === 0 ? await getProgressorCopy(session.user.agencyId) : { count: 0, name: null };
  const progressorName = progressorCopy.count >= 2 ? "your progressors" : progressorCopy.name;

  // Hide the canonical header while the brand-new onboarding hero shows.
  const showOnboardingHero = entries.length === 0 && (!isInternalStaff || isBusinessOwner);

  return (
    <>
      {/* Reading the Updates page clears the notification bell. */}
      <MarkBellReadOnView />
      <PageHeader title="Updates" />

      {dock}
      <div className="px-4 md:px-8 pb-4 space-y-4">

        {/* Agency users AND progression-business owners get the onboarding hero
            (its copy reads for a progressor as-is). Other internal staff (TSP
            progressors, admin, viewer) keep the simple card below. */}
        {showOnboardingHero && <CommsEmptyState progressorName={progressorName} />}

        {entries.length === 0 && isInternalStaff && !isBusinessOwner && (
          <>
            <div className="agent-glass-strong agent-bloom" style={{ borderRadius: "var(--agent-radius-lg)", padding: "20px 24px 28px" }}>
              <EmptyState
                icon={<Tray size={24} weight="regular" />}
                title="No updates yet"
                description={isAdmin
                  ? "Confirmed steps, price changes, shared notes, replies, and uploads appear here as they happen across every agency."
                  : isProgressor
                    ? "Confirmed steps, price changes, shared notes, replies, and uploads on your assigned files appear here."
                    : "Confirmed steps, price changes, shared notes, replies, and uploads appear here as they happen."}
              />
            </div>

            {/* Ghost day-bucket preview — STATIC placeholder shapes. This is a
                settled empty state, not loading, so the bars must NOT shimmer
                (that falsely reads as "still loading"). */}
            <div style={{ opacity: 0.35, pointerEvents: "none" }}>
              <div className="agent-glass" style={{ overflow: "hidden" }}>
                <div className="agent-acc-hdr">
                  <div style={{ width: 56, height: 11, borderRadius: 4, background: GHOST }} />
                  <div style={{ width: 68, height: 11, borderRadius: 4, background: GHOST }} />
                </div>
                <div className="agent-acc open">
                  <div className="agent-acc-in">
                    <div className="agent-acc-body">
                      <div className="glass-card overflow-hidden">
                        <div className="px-4 py-2.5" style={{ borderBottom: "0.5px solid var(--agent-border-subtle)" }}>
                          <div style={{ width: 156, height: 10, borderRadius: 4, background: GHOST }} />
                        </div>
                        {([148, 190] as const).map((w, i) => (
                          <div key={i} className="flex items-start gap-3 px-4 py-3" style={{
                            borderTop: i > 0 ? "0.5px solid var(--agent-border-subtle)" : undefined,
                          }}>
                            <div className="mt-0.5 flex-shrink-0" style={{ width: 20, height: 20, borderRadius: "50%", background: GHOST }} />
                            <div className="flex-1 space-y-2">
                              <div style={{ height: 12, maxWidth: w, borderRadius: 4, background: GHOST }} />
                              <div style={{ height: 10, maxWidth: 52, borderRadius: 4, background: GHOST }} />
                            </div>
                            <div className="flex-shrink-0" style={{ height: 10, width: 32, borderRadius: 4, background: GHOST }} />
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </>
        )}

        {days.length > 0 && <CommsActivityFeed days={days} />}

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
