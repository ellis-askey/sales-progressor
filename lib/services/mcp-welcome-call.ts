import "server-only";
import { Prisma } from "@prisma/client";
import { DEFAULT_WELCOME_CALL_SCRIPT, readPersonalWelcomeCallScript, sanitiseWelcomeCallScript,
  type WelcomeCallPoint } from "@/lib/intro-call/script";
import type { AccountPlan, BusinessChange, PersonalChange } from "@/lib/mcp/actions/account-requests";
import type { Membership } from "@/lib/mcp/oauth/permissions";

type Actor = Membership & { id: string };
type Scope = "personal" | "agency";
type Change = Extract<PersonalChange | BusinessChange, { operation: "welcomeCall" }>;

// Match the intro drawer (personal, team, TSP) and the director page (team,
// TSP). A team request must never read a colleague's personal talking points.
async function current(db: Prisma.TransactionClient, user: Actor, scope: Scope) {
  const { agencyId } = user;
  if (scope === "agency" && (user.role !== "director" || !agencyId || user.progressionBusinessId)) throw new Error();
  const agency = agencyId ? await db.agency.findFirstOrThrow({ where: { id: agencyId, mcpEnabled: true },
    select: { introCallScript: true } }) : null;
  const team = sanitiseWelcomeCallScript(agency?.introCallScript);
  const row = scope === "personal" ? await db.user.findUniqueOrThrow({
    where: { id: user.id }, select: { agentPreferences: true },
  }) : null;
  const preferences = row?.agentPreferences;
  const custom = scope === "agency" ? team : readPersonalWelcomeCallScript(preferences);
  const useTeam = scope === "personal" && !!team;
  const fallback = useTeam ? team : DEFAULT_WELCOME_CALL_SCRIPT;
  const resetTo = useTeam ? "Agency script" : "TSP default";
  const source = custom ? scope === "agency" ? "Agency script" : "Your own script" : resetTo;
  return {
    preferences, view: { scope, source, points: custom ?? fallback, hasOverride: !!custom, resetTo, fallback },
  };
}

export async function welcomeCallSettings(db: Prisma.TransactionClient, user: Actor, scope: Scope) {
  return { welcomeCall: (await current(db, user, scope)).view };
}

export async function welcomeCallPlan(db: Prisma.TransactionClient, user: Actor,
  scope: Scope, change: Change): Promise<AccountPlan> {
  // The account service has already locked this user. Also bind the team
  // version so an approved reset cannot adopt a newer set of talking points.
  if (user.agencyId) await db.$queryRaw`SELECT id FROM "Agency" WHERE id = ${user.agencyId} FOR UPDATE`;
  const { preferences, view } = await current(db, user, scope);
  const reset = change.points === null;
  const points = reset ? view.fallback : sanitiseWelcomeCallScript(change.points);
  if (!points || (reset && !view.hasOverride) || (!reset && view.hasOverride &&
      JSON.stringify(points) === JSON.stringify(view.points))) throw new Error();
  const team = scope === "agency";
  const effect = team ? "The agency default changes. Personal copies stay in place." : "Only your own script changes.";
  const describe = (list: WelcomeCallPoint[]) => list.flatMap(({ title, body, note }, i) => [
    { label: "Point " + (i + 1), value: title || "(no title)" },
    ...(body ? [{ label: "Wording", value: body }] : []),
    ...(note ? [{ label: "Note", value: note }] : []),
  ]);
  return {
    heading: (reset ? "Reset " : "Save ") + (team ? "the agency welcome call script" : "your welcome call script"),
    state: view,
    rows: [{ label: "Current script", value: view.source },
      { label: "After saving", value: reset ? view.resetTo : team ? "Agency script" : "Your own script" },
      { label: "Effect", value: effect + " No call is recorded." }, ...describe(points)],
    apply: async () => {
      if (team) {
        if (!user.agencyId) throw new Error();
        await db.agency.update({ where: { id: user.agencyId }, data: { introCallScript: reset ? Prisma.DbNull : points } });
        return { paths: [["/agent/account/welcome-call"], ["/agent", "layout"]] };
      }
      const next: Prisma.JsonObject = preferences && typeof preferences === "object" && !Array.isArray(preferences) ? { ...preferences } : {};
      if (reset) delete next.introCallScript;
      else next.introCallScript = points;
      await db.user.update({ where: { id: user.id }, data: { agentPreferences: next }, select: { id: true } });
      return { paths: [["/agent", "layout"]] };
    },
  };
}
