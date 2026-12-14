// Isolated e2e COMPLETIONS-audit fixtures — additive, run ONLY by the COMPLETIONS
// canonical-acceptance path (scripts/e2e-isolated.mjs, COMPLETIONS_CANONICAL_AUDIT=1),
// AFTER scripts/e2e-fixtures.ts. Kept SEPARATE from scripts/e2e-shell-fixtures.ts and
// scripts/e2e-enquiries-fixtures.ts so neither the ordinary isolated regression nor those
// workstreams are touched.
//
// Purpose: isolate the PURE Completions cutover (COMPLETIONS_FG_CUTOVER on, the per-account
// opt-in OFF). The Future Glass Completions page needs >= 1 EXCHANGED file with a completion
// date for the director's agency so the workspace renders POPULATED (overview + collection +
// the same-day section). To exercise that honestly we seed through the canonical builders +
// direct prisma the way the shell/enquiries fixtures do:
//   1. Resolves the seeded Hartwell director (alex@hartwellpartners.co.uk) and DEFENSIVELY
//      ensures their experimentalAppearance preference is NOT set to true — so the Completions
//      FG page renders PURELY from COMPLETIONS_FG_CUTOVER, not the opt-in (the whole point of
//      the cutover audit, mirroring scripts/e2e-shell-fixtures.ts).
//   2. Takes >= 1 self-managed Hartwell sale (created by scripts/e2e-fixtures.ts via the
//      canonical createTransaction builder), re-runs initializeMilestoneCompletions (idempotent)
//      to guarantee the milestone rows exist, then marks the vendor EXCHANGE milestone (VM19)
//      complete with a completedAt stamp (this is exactly what getAgentCompletions reads as the
//      file's exchangedAt / what makes it an active completion), and sets a completionDate on the
//      transaction. It never completes the COMPLETION milestone (VM20/PM27), so the file stays an
//      ACTIVE completion rather than being archived to the Completed tab.
//      • One file is dated TODAY (so the schedule "Completing today" + the same-day section show).
//      • One file is dated ~10 days out (so "Next scheduled" + a normal active row show).
//   3. Emits the director id for the orchestrator to pin as FUTUREGLASS_AUTHORIZED_USER_ID.
//
// SAFETY: refuses to run unless DATABASE_URL is a LOOPBACK (embedded) DB.

import { prisma } from "../lib/prisma";
import { createTransaction } from "../lib/services/transactions";
import { initializeMilestoneCompletions } from "../lib/services/milestones";
import { toUKDateStr } from "../lib/utils";

const say = (s: string) => console.log(s);

// Date at UK noon for a given YYYY-MM-DD so a completionDate never slips across a day boundary.
function ukNoon(dateStr: string): Date {
  return new Date(dateStr + "T12:00:00Z");
}

async function ensureExchanged(
  txId: string,
  agentUserId: string,
  completionDateStr: string,
  exchangedAt: Date,
): Promise<boolean> {
  // Idempotently (re)create the milestone rows for this file, then complete the vendor
  // exchange milestone (VM19) + stamp a completionDate. Vendor-side rows are file-level
  // (buyerRoundId NULL), so they satisfy getAgentCompletions' round-scoped OR cleanly.
  const tx = await prisma.propertyTransaction.findUnique({
    where: { id: txId },
    select: { tenure: true, purchaseType: true, activeBuyerRoundId: true },
  });
  if (!tx) throw new Error(`transaction ${txId} not found`);
  await initializeMilestoneCompletions(
    txId,
    (tx.tenure ?? "freehold") as Parameters<typeof initializeMilestoneCompletions>[1],
    (tx.purchaseType ?? "mortgage") as Parameters<typeof initializeMilestoneCompletions>[2],
    agentUserId,
    tx.activeBuyerRoundId ?? null,
  );

  const vm19 = await prisma.milestoneDefinition.findFirst({ where: { code: "VM19" }, select: { id: true } });
  if (!vm19) throw new Error("milestone definition VM19 (vendor exchange) not found — run prisma db seed first.");

  const row = await prisma.milestoneCompletion.findFirst({
    where: { transactionId: txId, milestoneDefinitionId: vm19.id },
    select: { id: true },
  });
  if (row) {
    await prisma.milestoneCompletion.update({
      where: { id: row.id },
      data: { state: "complete", completedById: agentUserId, completedAt: exchangedAt, buyerRoundId: null },
    });
  } else {
    await prisma.milestoneCompletion.create({
      data: { transactionId: txId, milestoneDefinitionId: vm19.id, state: "complete", completedById: agentUserId, completedAt: exchangedAt, buyerRoundId: null },
    });
  }
  await prisma.propertyTransaction.update({
    where: { id: txId },
    data: { completionDate: ukNoon(completionDateStr) },
  });
  return true;
}

async function main() {
  const url = process.env.DATABASE_URL ?? "";
  if (!/@(127\.0\.0\.1|localhost):/.test(url)) {
    throw new Error("REFUSED: e2e-completions-fixtures only runs against a loopback embedded DB.");
  }
  say("=== e2e COMPLETIONS-audit fixtures (pure completions cutover; opt-in OFF) ===");

  const agency = await prisma.agency.findFirst({ where: { name: "Hartwell & Partners" }, select: { id: true } });
  if (!agency) throw new Error("Hartwell & Partners agency not found — run prisma db seed first.");
  const director = await prisma.user.findUnique({
    where: { email: "alex@hartwellpartners.co.uk" },
    select: { id: true, agentPreferences: true },
  });
  if (!director) throw new Error("seeded director alex@hartwellpartners.co.uk not found.");

  // 1. Ensure the opt-in is NOT set (pure cutover — identical to the shell audit).
  const prefs = (director.agentPreferences && typeof director.agentPreferences === "object")
    ? { ...(director.agentPreferences as Record<string, unknown>) }
    : {};
  if ("experimentalAppearance" in prefs) {
    delete prefs.experimentalAppearance;
    await prisma.user.update({ where: { id: director.id }, data: { agentPreferences: prefs } });
    say("  stripped a stale experimentalAppearance pref (opt-in stays OFF for the completions cutover audit).");
  } else {
    say("  director has no experimentalAppearance pref (opt-in OFF, as required).");
  }

  // 2. Self-managed Hartwell sales created by scripts/e2e-fixtures.ts (canonical createTransaction).
  let sales = await prisma.propertyTransaction.findMany({
    where: { agencyId: agency.id, serviceType: "self_managed", status: "active", isDemo: false },
    select: { id: true, propertyAddress: true },
    orderBy: { propertyAddress: "asc" },
    take: 2,
  });
  // Defensive: if the ordinary fixtures didn't leave any self-managed sales, create one
  // through the canonical builder so the audit can still populate.
  if (sales.length === 0) {
    const tx = await createTransaction({
      propertyAddress: "50 Completion Close, Hartwell, ZZ4 5AA", agencyId: agency.id, agentUserId: director.id,
      assignedUserId: undefined, progressedBy: "agent", tenure: "freehold", purchaseType: "mortgage",
      purchasePrice: 42500000, notes: "e2e completions fixture.",
    } as Parameters<typeof createTransaction>[0]);
    await initializeMilestoneCompletions(tx.id, "freehold", "mortgage", director.id, tx.activeBuyerRoundId ?? null);
    sales = [{ id: tx.id, propertyAddress: "50 Completion Close, Hartwell, ZZ4 5AA" }];
    say(`  created a self-managed Hartwell sale "${sales[0].propertyAddress}" [${sales[0].id}].`);
  }

  const now = new Date();
  const todayStr = toUKDateStr(now);
  const in10Str = toUKDateStr(new Date(now.getTime() + 10 * 86_400_000));
  const exchangedAt = new Date(now.getTime() - 30 * 86_400_000); // exchanged ~30 days ago

  // File #1 → completing TODAY (schedule "Completing today" + the same-day section render).
  await ensureExchanged(sales[0].id, director.id, todayStr, exchangedAt);
  say(`  exchanged + dated TODAY: "${sales[0].propertyAddress}" [${sales[0].id}] (completion ${todayStr}).`);
  // File #2 (when present) → completing in ~10 days (a normal upcoming active completion row).
  if (sales[1]) {
    await ensureExchanged(sales[1].id, director.id, in10Str, exchangedAt);
    say(`  exchanged + dated +10d: "${sales[1].propertyAddress}" [${sales[1].id}] (completion ${in10Str}).`);
  }

  // Emit the director id for the orchestrator to pin as FUTUREGLASS_AUTHORIZED_USER_ID.
  say(`[completions-fixtures] DIRECTOR_ID=${director.id}`);
  say("=== e2e COMPLETIONS-audit fixtures ready ===");
}

main().then(() => prisma.$disconnect()).catch(async (e) => {
  console.error("[e2e-completions-fixtures] FATAL:", e.message);
  await prisma.$disconnect();
  process.exit(1);
});
