"use server";
import { prisma } from "@/lib/prisma";
import { requireSession } from "@/lib/session";
import { welcomeContext } from "@/lib/welcome/context";
import { isSetup, preferences, type WelcomeStep } from "@/lib/welcome/model";

export async function loadWelcome() {
  return welcomeContext(await requireSession());
}

// Check the live identity on every mutation. The client-supplied workspace
// only detects stale tabs. It never grants access or determines the write.
export async function checkpointWelcome(
  workspace: string,
  action: "draft" | "confirm" | "later" | "sale" | "client" | "complete",
  mask?: number,
) {
  const session = await requireSession();
  const context = await welcomeContext(session);
  if (!context || context.workspace !== workspace || context.step === "complete") return false;
  const setup = isSetup(context.kind),
    owner = context.kind === "owner";
  if (!setup && !["complete", "later"].includes(action)) return false;
  if (action === "client" && !owner) return false;
  if (action === "sale" && (context.firstClient || context.needsClientFee)) return false;
  if (!["draft", "confirm", "later", "sale", "client", "complete"].includes(action)) return false;
  if (
    (action === "confirm" || action === "draft" || mask !== undefined) &&
    (typeof mask !== "number" || !Number.isInteger(mask) || mask < 0 || mask > 31)
  )
    return false;
  const id = context.userId;
  return prisma.$transaction(async (db) => {
    const [row] = await db.$queryRaw<
      { state: { step?: WelcomeStep; draft?: number; workspace?: string; deferred?: boolean } | null }[]
    >`SELECT "agentPreferences"->'welcomeJourney' AS state FROM "User" WHERE id=${id} FOR UPDATE`;
    const user = await db.user.findUnique({
      where: { id },
      select: {
        role: true,
        agencyId: true,
        progressionBusinessId: true,
        progressionBusinessRole: true,
        hasSeenProgressorWelcome: true,
        hasSeenAgentWelcome: true,
      },
    });
    if (
      !user ||
      user.role !== session.user.role ||
      (user.agencyId || user.progressionBusinessId) !== workspace ||
      (user.progressionBusinessRole === "owner" ? user.hasSeenProgressorWelcome : user.hasSeenAgentWelcome)
    )
      return false;
    const previous = row?.state?.workspace === workspace ? row.state : null;
    if (previous?.step === "complete") return false;
    if (action === "later" && typeof mask === "number" && previous?.step === "start") return false;
    let step = previous?.step || context.step;
    if (action === "draft") {
      if (!["intro", "choices"].includes(step)) return false;
      step = "choices";
    }
    if (action === "confirm") {
      const p = preferences(mask!);
      if (owner && user.progressionBusinessId === workspace && user.progressionBusinessRole === "owner") {
        await db.progressionBusiness.update({
          where: { id: workspace, isTsp: false },
          data: {
            chaseClientsEnabled: p.client,
            chaseSolicitorsEnabled: p.solicitor,
            chaseEnquiriesEnabled: p.enquiries,
            weeklyClientUpdatesEnabled: p.weekly,
            chainUpdatesEnabled: p.chain,
          },
        });
      } else if (!owner && user.role === "director" && user.agencyId === workspace) {
        await db.agency.update({
          where: { id: workspace },
          data: {
            chaseEmailsEnabled: p.client,
            solicitorChaseEnabled: p.solicitor,
            enquiryRaiseChaseEnabled: p.enquiries,
            enquiryReplyChaseEnabled: p.enquiries,
            weeklyClientUpdatesEnabled: p.weekly,
            chainNeighbourUpdatesEnabled: p.chain,
          },
        });
      } else return false;
      step = "start";
    }
    if (action === "later" && setup && step === "intro" && mask !== undefined) step = "choices";
    if (action === "complete") step = "complete";
    if (action === "sale" || action === "client") {
      if (!["start", "client", "sale"].includes(step)) return false;
      step = action;
    }
    const state = JSON.stringify({
      workspace,
      step,
      deferred: action === "draft" ? !!previous?.deferred : ["later", "client", "sale"].includes(action),
      draft: step === "choices" ? (action === "later" ? (mask ?? previous?.draft) : mask) : undefined,
    });
    await db.$executeRaw`UPDATE "User" SET "agentPreferences" = jsonb_set(COALESCE("agentPreferences",'{}'::jsonb),'{welcomeJourney}',${state}::jsonb,true) WHERE id=${id}`;
    if (action === "complete")
      await db.user.update({
        where: { id },
        data: {
          hasSeenAgentWelcome: true,
          ...(user.progressionBusinessRole === "owner" ? { hasSeenProgressorWelcome: true } : {}),
        },
      });
    return true;
  });
}

/** Land Registry sales are suggestions, never a complete address directory. */
export async function welcomeAddresses(postcode: string) {
  const context = await loadWelcome();
  if (
    !context ||
    !isSetup(context.kind) ||
    !["sale", "start", "client"].includes(context.step) ||
    typeof postcode !== "string" ||
    postcode.length > 10
  )
    return [];
  const pc = postcode.toUpperCase().replace(/\s/g, "");
  if (!/^[A-Z]{1,2}\d[A-Z0-9]?\d[A-Z]{2}$/.test(pc)) return [];
  const { fetchPricePaid } = await import("@/lib/services/property-intel");
  const rows = await fetchPricePaid(pc.slice(0, -3) + " " + pc.slice(-3));
  return Array.from(
    new Set(
      rows
        .filter((r) => r.paon && r.street)
        .map((r) =>
          [r.saon, r.paon, r.street]
            .filter(Boolean)
            .join(" ")
            .toLowerCase()
            .replace(/\b[a-z]/g, (c) => c.toUpperCase()),
        ),
    ),
  ).sort((a, b) => a.localeCompare(b, "en-GB", { numeric: true }));
}
