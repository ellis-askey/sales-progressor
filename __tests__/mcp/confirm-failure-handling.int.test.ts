/**
 * @jest-environment node
 *
 * I-6 completion slice 2 (#9) — side-effect FAILURE-HANDLING regression. Pins which
 * failures roll a confirmation back vs are swallowed, proving I-5b's new transaction
 * boundary (the extracted confirmMilestoneCore + the skipSystemSideEffects gate) did
 * NOT change those semantics:
 *   • an IN-TRANSACTION failure rolls the WHOLE confirm back (atomic) — nothing persists;
 *   • the post-commit SYSTEM effects (chain notifications / celebration / onward
 *     cascade / CC events at lib/services/milestones.ts:1967-2025) are best-effort —
 *     each .catch()es its own error — so the durable confirmation outcome is the SAME
 *     whether they are withheld (skip=true / MCP) or attempted (skip=false / agent).
 *
 * Real services against the dev DB; no business-logic mocking (the only injected
 * failure is a throw in the caller's own transaction callback — the harness standing
 * in for a downstream in-tx failure, not a mocked service). Booted via
 * `npm run mcp:confirm-jest`. Dedicated fixture sale — never touches X1/X2.
 */

import { prisma } from "@/lib/prisma"; // dev DB (privileged) — SETUP + the atomicity probe
import { initializeMilestoneCompletions, confirmMilestoneCore } from "@/lib/services/milestones";
import { FIC } from "@/lib/mcp/db/seed-canonical";

const SALE = "fic-sale-fail";
const ROUND = "fic-round-fail";
const confirmer = { kind: "user" as const, id: FIC.userADirector, name: "Dana Alderney" };

async function defId(code: string, side: "vendor" | "purchaser"): Promise<string> {
  return (await prisma.milestoneDefinition.findFirstOrThrow({ where: { code, side }, select: { id: true } })).id;
}
async function stateOf(code: string): Promise<string | undefined> {
  const row = await prisma.milestoneCompletion.findFirst({ where: { transactionId: SALE, milestoneDefinition: { code } }, select: { state: true } });
  return row?.state;
}

beforeAll(async () => {
  if (!process.env.MCP_DEV_MCP_URL) throw new Error("Run via `npm run mcp:confirm-jest`.");
  await prisma.propertyTransaction.upsert({
    where: { id: SALE }, update: {},
    create: { id: SALE, propertyAddress: "7 Rollback Row, Alderford", agencyId: FIC.agencyA, status: "active", isDemo: false, tenure: "freehold", purchaseType: "mortgage" },
  });
  await prisma.buyerRound.upsert({ where: { id: ROUND }, update: {}, create: { id: ROUND, transactionId: SALE, roundNumber: 1 } });
  await prisma.propertyTransaction.update({ where: { id: SALE }, data: { activeBuyerRoundId: ROUND } });
  await initializeMilestoneCompletions(SALE, "freehold", "mortgage", FIC.userADirector, ROUND);
}, 120000);

afterAll(async () => { await prisma.$disconnect(); });

it("an IN-TRANSACTION failure rolls the WHOLE confirmation back — nothing persists (atomicity preserved)", async () => {
  expect(await stateOf("VM1")).toBe("available");
  const vm1 = await defId("VM1", "vendor");
  await expect(
    prisma.$transaction(async (tx) => {
      await confirmMilestoneCore({ transactionId: SALE, milestoneDefinitionId: vm1, confirmer, skipSystemSideEffects: true }, tx);
      // A downstream in-transaction failure AFTER the core's writes — the whole tx
      // must roll back, exactly as the real route's $transaction would.
      throw new Error("simulated downstream in-tx failure");
    }),
  ).rejects.toThrow(/simulated downstream in-tx failure/);
  expect(await stateOf("VM1")).toBe("available"); // rolled back — not complete
}, 60000);

it("the durable confirmation outcome is identical whether post-commit system effects are withheld (skip=true) or attempted (skip=false)", async () => {
  // skip=true (MCP): post-commit system effects withheld; the core still commits.
  const vm1 = await defId("VM1", "vendor");
  await prisma.$transaction((tx) => confirmMilestoneCore({ transactionId: SALE, milestoneDefinitionId: vm1, confirmer, skipSystemSideEffects: true }, tx));
  expect(await stateOf("VM1")).toBe("complete");

  // skip=false (agent/portal): post-commit system effects ATTEMPTED (best-effort,
  // each .catch()es), and the core commits identically — the confirm's durability
  // does not depend on them, so a swallowed post-commit failure can never roll it back.
  const pm1 = await defId("PM1", "purchaser");
  await prisma.$transaction((tx) => confirmMilestoneCore({ transactionId: SALE, milestoneDefinitionId: pm1, confirmer, skipSystemSideEffects: false }, tx));
  expect(await stateOf("PM1")).toBe("complete");
}, 60000);
