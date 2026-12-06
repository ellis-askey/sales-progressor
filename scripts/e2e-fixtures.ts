// Isolated e2e browser-regression FIXTURES — test-specific data, kept OUT of the normal app seed
// (prisma/seed.ts stays accounts/definitions/directory only). Run by scripts/e2e-isolated.mjs AFTER
// `prisma db seed`, against the DISPOSABLE embedded Postgres. Builds the Hartwell & Partners dataset
// the Phase 2/3 behavioural specs need — active files, a chain, a to-do, and the dedicated
// playwright-baseline director — entirely through the CANONICAL builders (createTransaction +
// initializeMilestoneCompletions + createChainV2 + canonical Contact rows), so every fixture is a
// legitimate application state, never a hand-assembled shortcut.
//
// SAFETY: refuses to run unless DATABASE_URL is a LOOPBACK (embedded) DB — it can never touch
// staging or production. Idempotent: create-if-missing by address.
import { prisma } from "../lib/prisma";
import { createTransaction } from "../lib/services/transactions";
import { initializeMilestoneCompletions } from "../lib/services/milestones";
import { createChainV2 } from "../lib/services/chains";
import { hashSync } from "bcryptjs";
import { randomUUID } from "node:crypto";

const say = (s: string) => console.log(s);
const norm = (a: string) => a.toLowerCase().replace(/\s+/g, " ").trim();

async function ensureSale(label: string, address: string, agencyId: string, agentUserId: string, withContacts: boolean): Promise<{ id: string; roundId: string | null }> {
  const rows = await prisma.propertyTransaction.findMany({ where: { agencyId }, select: { id: true, propertyAddress: true, activeBuyerRoundId: true } });
  const found = rows.find((r) => norm(r.propertyAddress) === norm(address));
  let id: string, roundId: string | null;
  if (found) { id = found.id; roundId = found.activeBuyerRoundId; say(`  sale "${label}" exists [${id}]`); }
  else {
    const tx = await createTransaction({
      propertyAddress: address, agencyId, agentUserId, assignedUserId: undefined, progressedBy: "agent",
      tenure: "freehold", purchaseType: "mortgage", purchasePrice: 39500000, notes: "e2e isolated fixture.",
    } as Parameters<typeof createTransaction>[0]);
    id = tx.id; roundId = tx.activeBuyerRoundId; say(`  created sale "${label}" [${id}]`);
  }
  await initializeMilestoneCompletions(id, "freehold", "mortgage", agentUserId, roundId);
  if (withContacts && (await prisma.contact.count({ where: { propertyTransactionId: id, roleType: { in: ["vendor", "purchaser"] } } })) === 0) {
    await prisma.contact.createMany({ data: [
      { propertyTransactionId: id, name: "Val Vendor", email: "ellisaskey+e2e-vendor@googlemail.com", phone: "07700900401", roleType: "vendor", isPrincipal: true, portalEligible: true, portalToken: randomUUID() },
      { propertyTransactionId: id, name: "Baz Buyer", email: "ellisaskey+e2e-buyer@googlemail.com", phone: "07700900402", roleType: "purchaser", isPrincipal: true, portalEligible: true, portalToken: randomUUID(), buyerRoundId: roundId },
    ] });
  }
  return { id, roundId };
}

async function main() {
  const url = process.env.DATABASE_URL ?? "";
  if (!/@(127\.0\.0\.1|localhost):/.test(url)) throw new Error(`REFUSED: e2e-fixtures only runs against a loopback embedded DB (DATABASE_URL is not loopback).`);
  say("=== e2e isolated fixtures (canonical builders) ===");

  const agency = await prisma.agency.findFirst({ where: { name: "Hartwell & Partners" }, select: { id: true } });
  if (!agency) throw new Error("Hartwell & Partners agency not found — run prisma db seed first.");
  const HARTWELL = agency.id;
  const byEmail = async (email: string) => (await prisma.user.findUnique({ where: { email }, select: { id: true } }))?.id ?? null;
  const director = await byEmail("alex@hartwellpartners.co.uk");
  if (!director) throw new Error("seeded director alex@hartwellpartners.co.uk not found.");

  // Dedicated Playwright baseline director (USERS.phase3Director) — created HERE for the isolated
  // harness (scripts/seed-playwright-director.ts is staging-only). Password matches the harness
  // TEST_PASSWORD so baseline-file-detail can log in. Idempotent (upsert).
  await prisma.user.upsert({
    where: { email: "playwright-baseline@thesalesprogressor.test" },
    update: { password: hashSync("Hartwell2024!", 12), role: "director", agencyId: HARTWELL },
    create: { name: "Playwright Baseline", email: "playwright-baseline@thesalesprogressor.test", role: "director", agencyId: HARTWELL, password: hashSync("Hartwell2024!", 12), firmName: "Hartwell & Partners" },
  });
  say("  ensured playwright-baseline director (Hartwell).");

  // Active files (agency-scoped → visible to every Hartwell account incl. the baseline director).
  say("[files]");
  const f1 = await ensureSale("alpha", "10 Alpha Avenue, Hartwell, ZZ4 1AA", HARTWELL, director, true);
  await ensureSale("bravo", "20 Bravo Boulevard, Hartwell, ZZ4 2AA", HARTWELL, director, true);
  await ensureSale("charlie", "30 Charlie Court, Hartwell, ZZ4 3AA", HARTWELL, director, true);
  const chainFile = await ensureSale("chain-root", "40 Chain Court, Hartwell, ZZ4 4AA", HARTWELL, director, true);

  // A chain on one file (chain-tab.spec.ts needs a file with a Chain tab rendering a real chain).
  say("[chain]");
  const hasChain = !!(await prisma.propertyTransaction.findUnique({ where: { id: chainFile.id }, select: { chainLinkId: true } }))?.chainLinkId;
  if (!hasChain) {
    const chain = await createChainV2({ transactionId: chainFile.id, agencyId: HARTWELL, userId: director, stubs: [
      { direction: "above", stubPropertyAddress: "Onward Placeholder, ZZ4 7AA", stubAgencyName: "Neighbour Estates", stubAgentName: "Nadia Neighbour", stubAgentEmail: "ellisaskey+e2e-neighbour@googlemail.com", stubAgentPhone: "07700900410", stubNotes: "e2e chain stub" },
      { direction: "below", stubPropertyAddress: "", stubAgencyName: "", stubAgentName: null, stubAgentEmail: null, stubAgentPhone: null, stubNotes: "e2e bottom stub" },
    ] });
    say(`  created chain ${chain.id} on the chain-root file.`);
  } else say("  chain already present.");

  // A manual to-do on the first file (surface-agent-todo.spec.ts exercises the to-do surface).
  say("[todo]");
  if ((await prisma.manualTask.count({ where: { transactionId: f1.id } })) === 0) {
    await prisma.manualTask.create({ data: { transactionId: f1.id, agencyId: HARTWELL, title: "Chase the mortgage offer", createdById: director, status: "open" } });
    say("  created a manual to-do on the alpha file.");
  } else say("  to-do already present.");

  say("=== e2e fixtures ready ===");
}

main().then(() => prisma.$disconnect()).catch(async (e) => { console.error("[e2e-fixtures] FATAL:", e.message); await prisma.$disconnect(); process.exit(1); });
