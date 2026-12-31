import "server-only";
import type { Prisma } from "@prisma/client";
import { visibleAudiencesFor } from "@/lib/platform-updates/feed";
import { isLikelyPostcode, normalisePostcode } from "@/lib/weather/postcode";
import type { PersonalChange, AccountPlan } from "@/lib/mcp/actions/account-requests";

type Tx = Prisma.TransactionClient;
type HubChange = Extract<PersonalChange, { operation: "weatherPostcode" | "markUpdatesSeen" | "markBellRead" }>;

async function preferences(db: Tx, id: string) {
  const { agentPreferences } = await db.user.findUniqueOrThrow({ where: { id }, select: { agentPreferences: true } });
  return agentPreferences && typeof agentPreferences === "object" && !Array.isArray(agentPreferences)
    ? agentPreferences : {} as Prisma.JsonObject;
}

export async function hubPostcode(db: Tx, id: string) {
  const { weatherPostcode } = await preferences(db, id);
  return typeof weatherPostcode === "string" && isLikelyPostcode(weatherPostcode) ? normalisePostcode(weatherPostcode) : null;
}

export async function productUpdates(db: Tx, id: string, business: boolean) {
  const { whatsNewSeenAt } = await preferences(db, id);
  const seen = typeof whatsNewSeenAt === "string" ? whatsNewSeenAt : null;
  const audience = visibleAudiencesFor({ isBusinessMember: business, isInternalStaff: false });
  const latest = await db.platformUpdate.findFirst({
    where: { status: "published", audience: { in: audience } },
    orderBy: [{ publishedAt: "desc" }, { createdAt: "desc" }],
    select: { id: true, publishedAt: true, title: true, updatedAt: true },
  });
  const visible = !!latest?.publishedAt;
  return { seen, latest, view: { visible,
    unread: !!latest?.publishedAt && (!seen || latest.publishedAt.getTime() > new Date(seen).getTime()),
    latestTitle: visible ? latest.title : null, publishedAt: latest?.publishedAt?.toISOString() ?? null } };
}

// Called with the current user's row locked by the account service. Only the
// requested key changes, including when another preference was saved after preview.
export async function hubPlan(db: Tx, id: string, business: boolean, change: HubChange): Promise<AccountPlan> {
  const save = async (entry: Prisma.JsonObject) => {
    await db.user.update({ where: { id }, data: { agentPreferences: { ...await preferences(db, id), ...entry } },
      select: { id: true } });
  };
  if (change.operation === "weatherPostcode") {
    const current = await hubPostcode(db, id);
    const value = change.postcode?.trim() || null;
    if (value && !isLikelyPostcode(value)) throw new Error();
    const next = value ? normalisePostcode(value) : null;
    if (current === next) throw new Error();
    return {
      heading: next ? "Change your Hub weather location" : "Clear your Hub weather location",
      rows: [{ label: "Current", value: current ?? "No postcode" }, { label: "Proposed", value: next ?? "No postcode" },
        { label: "Effect", value: next ? "For your forecast only. Availability depends on the weather service."
          : "Your Hub will have no saved weather location." }],
      state: current,
      apply: async () => {
        await save({ weatherPostcode: next });
        return { paths: [["/agent/hub"]] };
      },
    };
  }
  if (change.operation === "markBellRead") {
    const { getMcpDb } = await import("@/lib/mcp/db/restricted");
    const { resolveMcpIdentity } = await import("@/lib/mcp/oauth/identity");
    const { readMcpBell } = await import("./mcp-bell");
    const me = await db.user.findUniqueOrThrow({ where: { id }, select: { sessionVersion: true } });
    const mcp = getMcpDb();
    const { scope } = await resolveMcpIdentity(mcp, id, me.sessionVersion);
    const { clear, unread } = await readMcpBell(mcp, scope, id, { unreadOnly: true, limit: 1 });
    if (!clear || clear.reviewRef !== change.reviewRef || unread === 0) throw new Error();
    const { through } = clear;
    const previous = (await preferences(db, id)).agentBellClearedAt;
    if (typeof previous !== "string" || !(Date.parse(previous) < Date.parse(through))) throw new Error();
    return {
      heading: "Mark my TSP bell as read",
      rows: [{ label: "Unread alerts", value: String(unread) }, { label: "Through", value: through },
        { label: "Effect", value: "Clear the entire reviewed bell across your devices, including alerts outside the first page. Keep history, tasks and What’s new unchanged." }],
      state: { previous, through, unread, reviewRef: clear.reviewRef },
      apply: async () => {
        await save({ agentBellClearedAt: through });
        return { paths: [["/agent", "layout"]] };
      },
    };
  }
  const { latest, seen, view } = await productUpdates(db, id, business);
  if (!latest?.publishedAt || !view.unread || latest.publishedAt.getTime() > Date.now()) throw new Error();
  return {
    heading: "Mark What’s new as seen",
    rows: [{ label: "Through", value: latest.title }, { label: "Published", value: latest.publishedAt.toISOString() },
      { label: "Effect", value: "Clear your What’s new dot across devices. The bell and outstanding work stay as they are." }],
    state: { latest, seen },
    apply: async () => {
      await save({ whatsNewSeenAt: new Date().toISOString() });
      return { paths: [["/agent", "layout"]] };
    },
  };
}
