import "server-only";
import type { McpPrisma } from "@/lib/mcp/db/canonical-client";
import type { AccessScope } from "@/lib/security/access-scope";
import { getChaseTimeline, type ChaseThread } from "@/lib/services/chase-timeline";
import { mcpActivityScope } from "@/lib/services/mcp-bell";

// Use only fields visible on the file. Neither email drafts, message bodies,
// note contents, avatar URLs nor the recipient routing keys cross this boundary.
function threadSummary(t: ChaseThread, manualIds: Set<string>) {
  return {
    id: t.id, title: t.title, track: t.track, trackLabel: t.trackLabel, side: t.side,
    waitingOn: t.waitingOn, state: t.state, startedAt: t.startedAt, escalated: t.escalated,
    totalChases: t.totalChases, manualChases: t.manualChases, autoChases: t.autoChases,
    lastChasedAt: t.lastChasedAt, snoozedUntil: t.snoozedUntil, nextDueAt: t.nextDueAt,
    nextIsAutomated: t.nextIsAutomated, nextEdited: t.overrideEdited, nextSkipped: t.overrideSkipped,
    events: t.events.map(e => {
      const manual = e.sentEmailId && manualIds.has(e.sentEmailId);
      return {
        at: e.at, kind: e.kind, category: manual ? "team" : e.category,
        title: manual ? "Manual chase recorded" : e.delivery === "sent" ? "Chase activity recorded" : e.title,
        actor: e.actor?.kind === "person" ? { name: e.actor.name, role: e.actor.role } : e.actor?.kind ?? null,
        delivery: manual ? null : e.delivery === "sent" ? "recorded" : e.delivery ?? null,
      };
    }),
    planned: t.nextSends.map(p => ({
      lane: p.lane, recipientLabel: p.recipientLabel, dueAt: p.dueAt, automated: p.isAutomated,
      handedToTeam: p.handedToTeam, chaseNumber: p.chaseNumber, capOf: p.capOf,
      edited: p.edited, skipped: p.skipped, escalatesAt: p.escalatesAt ?? null,
    })),
  };
}

export async function readChaseTimeline(
  mcp: McpPrisma, scope: AccessScope, userId: string, ref: string, offset: number, limit: number,
) {
  // The hosted professional connector excludes privileged TSP staff. Of its
  // remaining users only an agency viewing a self-managed file has this tab.
  async function eligible() {
    const { live, files } = await mcpActivityScope(mcp, scope, userId);
    const agencyId = live.agencyId;
    if (!agencyId || !["director", "negotiator"].includes(live.role)) return null;
    return mcp.withScopeAndActor(scope, userId, tx => tx.propertyTransaction.findFirst({
      where: { ...files, id: ref, agencyId, serviceType: "self_managed" },
      select: { id: true, agencyId: true, activeBuyerRoundId: true },
    }));
  }

  const before = await eligible();
  if (!before?.agencyId) return null;
  // The application service also scopes its first lookup to this agency.
  // Re-check assignment, tab availability and buyer round after its reads.
  const timeline = await getChaseTimeline(before.id, before.agencyId);
  const page = timeline.threads.slice(offset, offset + limit);
  // The manual record has no email or delivery. Match the exact internal marker
  // used by the activity reader without loading any message bodies into chat.
  const ids = page.flatMap(t => t.events.flatMap(e => e.kind === "manual_chase" && e.sentEmailId ? [e.sentEmailId] : []));
  const manual = ids.length ? await mcp.withScopeAndActor(scope, userId, tx => tx.outboundMessage.findMany({
    where: { transactionId: ref, id: { in: ids }, type: "outbound", chaseTaskId: { not: null },
      content: "Manual chase recorded.", sentAt: null, deliveredAt: null, openedAt: null, failedAt: null },
    select: { id: true },
  })) : [];
  const manualIds = new Set(manual.map(m => m.id));
  const after = await eligible();
  if (!after || before.agencyId !== after.agencyId || before.activeBuyerRoundId !== after.activeBuyerRoundId) return null;
  const next = offset + page.length;
  return {
    available: true, stats: timeline.stats, pause: timeline.pause, total: timeline.threads.length,
    threads: page.map(t => threadSummary(t, manualIds)), nextOffset: next < timeline.threads.length ? next : null,
  };
}
