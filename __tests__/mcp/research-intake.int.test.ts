/**
 * @jest-environment node
 *
 * Business OS Batch 3A — research intake: isolated-DB integration test.
 * Run via: npm run mcp:confirm-jest -- "__tests__/mcp/research-intake.int.test.ts"
 *
 * Proves the §4.7 acceptance list against real rows: valid import · invalid
 * rows identified · repeat imports deduplicated (idempotent + resumable) ·
 * archived matches recognised · existing customers protected · suppressed
 * contacts can't become eligible · unknown stays unknown · provenance
 * preserved · ZERO effect on active pipeline counts/metrics · no campaign or
 * email side-effects (the intake has no send path at all) · manual prospect
 * creation still works · 20k-row performance.
 */
import { prisma } from "@/lib/prisma";
import {
  RESEARCH_CSV_COLUMNS,
  previewResearchImport,
  commitResearchImport,
  promoteResearchContact,
} from "@/lib/command/research-intake";
import { getProspectSummary } from "@/lib/command/prospects";

const TAG = "RSRCHTEST-";
jest.setTimeout(300_000);

const H = RESEARCH_CSV_COLUMNS.join(",");
const line = (over: Record<string, string>) =>
  RESEARCH_CSV_COLUMNS.map((c) => {
    const v = over[c] ?? "";
    return /[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v;
  }).join(",");

async function cleanup() {
  await prisma.researchContact.deleteMany({ where: { agencyName: { startsWith: TAG } } });
  await prisma.researchImportBatch.deleteMany({ where: { fileName: { startsWith: TAG } } });
  const mine = await prisma.prospect.findMany({ where: { agencyName: { startsWith: TAG } }, select: { id: true } });
  const ids = mine.map((m) => m.id);
  if (ids.length) {
    await prisma.prospectActivity.deleteMany({ where: { prospectId: { in: ids } } });
    await prisma.prospectContact.deleteMany({ where: { prospectId: { in: ids } } });
    await prisma.prospect.deleteMany({ where: { id: { in: ids } } });
  }
}

let customerEmail: string;
let archivedProspectId: string;
let suppressedProspectId: string;

beforeAll(async () => {
  expect(process.env.DATABASE_URL ?? "").toMatch(/127\.0\.0\.1:546\d/);
  await cleanup();

  // A real seeded customer user email (agency-attached) to prove protection.
  const customer = await prisma.user.findFirst({ where: { agencyId: { not: null } }, select: { email: true } });
  if (!customer?.email) throw new Error("Seeded agency user missing");
  customerEmail = customer.email.toLowerCase();

  // An ARCHIVED prospect with a contact email (eligible for reuse).
  const archived = await prisma.prospect.create({
    data: { agencyName: TAG + "archived-match", source: "cold", archivedAt: new Date("2026-11-01") },
  });
  archivedProspectId = archived.id;
  await prisma.prospectContact.create({
    data: { prospectId: archived.id, name: "Archie", email: "rsrchtest-archived@example.com" },
  });

  // A SUPPRESSED (opted-out) archived prospect.
  const suppressed = await prisma.prospect.create({
    data: { agencyName: TAG + "suppressed-match", source: "cold", archivedAt: new Date("2026-11-01"), optedOutAt: new Date("2026-10-01") },
  });
  suppressedProspectId = suppressed.id;
  await prisma.prospectContact.create({
    data: { prospectId: suppressed.id, name: "Sue", email: "rsrchtest-suppressed@example.com" },
  });
});

afterAll(async () => {
  await cleanup();
  await prisma.$disconnect();
});

function mainCsv(): string {
  return [
    H,
    line({ agency_name: TAG + "Eligible Ltd", entity_type: "ltd", email: "rsrchtest-eligible@example.com", postcode: "LE1 1AA", source_name: "dot-batch-1", source_url: "https://example.com/src", verification_status: "verified" }),
    line({ agency_name: TAG + "Sole Trader Co", entity_type: "sole trader", email: "rsrchtest-sole@example.com", verification_status: "verified" }),
    line({ agency_name: TAG + "Mystery Agency", entity_type: "", email: "rsrchtest-mystery@example.com" }),
    line({ agency_name: TAG + "Customer Agency", entity_type: "ltd", email: customerEmail, verification_status: "verified" }),
    line({ agency_name: TAG + "Archived Match", entity_type: "ltd", email: "rsrchtest-archived@example.com", verification_status: "verified" }),
    line({ agency_name: TAG + "Suppressed Match", entity_type: "ltd", email: "rsrchtest-suppressed@example.com", verification_status: "verified" }),
    line({ agency_name: TAG + "Eligible Ltd", entity_type: "ltd", email: "rsrchtest-eligible@example.com", verification_status: "verified" }), // in-file dup
    line({ agency_name: "", email: "no-name@example.com" }), // invalid
  ].join("\n");
}

describe("import → screening → zero pipeline impact", () => {
  it("preview classifies every class correctly and writes nothing", async () => {
    const before = await prisma.researchContact.count();
    const p = await previewResearchImport(prisma, mainCsv());
    expect(p.totals.invalid).toBe(1);
    expect(p.totals.duplicatesInFile).toBe(1);
    expect(p.totals.customerMatches).toBe(1);
    expect(p.totals.suppressedMatches).toBe(1);
    expect(p.totals.archivedMatches).toBeGreaterThanOrEqual(1);
    expect(p.totals.eligible).toBe(2); // eligible + archived-match (both verified ltd, unsuppressed)
    expect(p.totals.ineligible).toBe(3); // sole trader + suppressed + customer
    expect(p.totals.unknownEligibility).toBe(1); // mystery
    expect(await prisma.researchContact.count()).toBe(before);
  });

  it("commit imports once; the active pipeline and its metrics are untouched", async () => {
    const summaryBefore = await getProspectSummary();
    const res = await commitResearchImport(prisma, { fileName: TAG + "main.csv", text: mainCsv(), importedById: null });
    expect(res.imported).toBe(6); // 8 data rows − 1 invalid − 1 in-file dup
    const summaryAfter = await getProspectSummary();
    expect(summaryAfter).toEqual(summaryBefore); // researched ≠ prospect

    // Provenance preserved verbatim.
    const eligible = await prisma.researchContact.findFirst({ where: { agencyName: TAG + "Eligible Ltd" } });
    expect(eligible?.sourceName).toBe("dot-batch-1");
    expect(eligible?.sourceUrl).toBe("https://example.com/src");
    expect(eligible?.eligibility).toBe("eligible");

    // Customer row excluded + linked; suppressed row ineligible + reason kept.
    const cust = await prisma.researchContact.findFirst({ where: { agencyName: TAG + "Customer Agency" } });
    expect(cust?.status).toBe("excluded");
    expect(cust?.matchedAgencyId).toBeTruthy();
    const sup = await prisma.researchContact.findFirst({ where: { agencyName: TAG + "Suppressed Match" } });
    expect(sup?.eligibility).toBe("ineligible");
    expect(sup?.suppressedReason).toBe("opted_out");
    expect(sup?.matchedProspectId).toBe(suppressedProspectId);
    const myst = await prisma.researchContact.findFirst({ where: { agencyName: TAG + "Mystery Agency" } });
    expect(myst?.eligibility).toBe("unknown");
  });

  it("repeating the exact import is a no-op; repeating CONTENT dedupes against the universe", async () => {
    const again = await commitResearchImport(prisma, { fileName: TAG + "main.csv", text: mainCsv(), importedById: null });
    expect(again.alreadyImported).toBe(true);
    expect(again.imported).toBe(0);

    // Same contacts in a DIFFERENT file → excluded as existing-universe dupes.
    const secondFile = [H, line({ agency_name: TAG + "Eligible Ltd", entity_type: "ltd", email: "rsrchtest-eligible@example.com", verification_status: "verified" })].join("\n");
    const res2 = await commitResearchImport(prisma, { fileName: TAG + "second.csv", text: secondFile, importedById: null });
    expect(res2.imported).toBe(1); // stored for audit…
    const dup = await prisma.researchContact.findFirst({ where: { batch: { fileName: TAG + "second.csv" } } });
    expect(dup?.status).toBe("excluded"); // …but excluded as a duplicate
    expect(dup?.duplicateOfId).toBeTruthy();
  });
});

describe("promotion — the ONLY path from research into the pipeline", () => {
  it("promoting an eligible row creates a prospect carrying provenance", async () => {
    const rc = await prisma.researchContact.findFirst({ where: { agencyName: TAG + "Eligible Ltd", status: "researched" } });
    const res = await promoteResearchContact(prisma, rc!.id, null);
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    const p = await prisma.prospect.findUnique({ where: { id: res.prospectId }, include: { contacts: true } });
    expect(p?.agencyName).toBe(TAG + "Eligible Ltd");
    expect((p?.research as { researchContactId?: string })?.researchContactId).toBe(rc!.id);
    expect(p?.contacts[0]?.email).toBe("rsrchtest-eligible@example.com");
    // Re-promoting is idempotent.
    const again = await promoteResearchContact(prisma, rc!.id, null);
    expect(again.ok && again.reused).toBe(true);
  });

  it("promoting an archived match REUSES and reactivates the existing record (no duplicate)", async () => {
    const rc = await prisma.researchContact.findFirst({ where: { agencyName: TAG + "Archived Match" } });
    const res = await promoteResearchContact(prisma, rc!.id, null);
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.prospectId).toBe(archivedProspectId);
    expect(res.reused).toBe(true);
    const p = await prisma.prospect.findUnique({ where: { id: archivedProspectId } });
    expect(p?.archivedAt).toBeNull();
  });

  it("a suppressed match can NEVER be promoted/reactivated", async () => {
    const rc = await prisma.researchContact.findFirst({ where: { agencyName: TAG + "Suppressed Match" } });
    const res = await promoteResearchContact(prisma, rc!.id, null);
    expect(res.ok).toBe(false);
    if (res.ok) return;
    expect(res.error).toMatch(/suppress/i);
    const p = await prisma.prospect.findUnique({ where: { id: suppressedProspectId } });
    expect(p?.archivedAt).not.toBeNull(); // still archived
    expect(p?.optedOutAt).not.toBeNull(); // opt-out untouched
  });

  it("a customer match can NEVER be promoted", async () => {
    const rc = await prisma.researchContact.findFirst({ where: { agencyName: TAG + "Customer Agency" } });
    const res = await promoteResearchContact(prisma, rc!.id, null);
    expect(res.ok).toBe(false);
    if (res.ok) return;
    expect(res.error).toMatch(/existing customer/i);
  });

  it("manual prospect creation alongside research stays functional", async () => {
    const p = await prisma.prospect.create({ data: { agencyName: TAG + "manual-direct", source: "other" } });
    expect(p.id).toBeTruthy(); // the CRM remains the authoritative relationship record
  });
});

describe("performance — realistic research-universe size", () => {
  it("imports 20,000 rows in bounded time, idempotently", async () => {
    const rows: string[] = [H];
    for (let i = 0; i < 20_000; i++) {
      rows.push(line({
        agency_name: `${TAG}Perf Agency ${i}`,
        branch: `Branch ${i % 7}`,
        entity_type: i % 3 === 0 ? "ltd" : i % 3 === 1 ? "sole trader" : "",
        email: `rsrchtest-perf-${i}@example.com`,
        postcode: `PE${i % 99} ${i % 9}AA`,
        verification_status: i % 2 === 0 ? "verified" : "unverified",
        source_name: "dot-perf",
      }));
    }
    const text = rows.join("\n");

    const t0 = Date.now();
    const res = await commitResearchImport(prisma, { fileName: TAG + "perf.csv", text, importedById: null });
    const elapsed = Date.now() - t0;
    expect(res.imported).toBe(20_000);
    expect(elapsed).toBeLessThan(120_000);

    const t1 = Date.now();
    const again = await commitResearchImport(prisma, { fileName: TAG + "perf.csv", text, importedById: null });
    expect(again.alreadyImported).toBe(true);
    expect(again.imported).toBe(0);
    expect(Date.now() - t1).toBeLessThan(60_000);

    // Still zero pipeline impact at scale.
    const count = await prisma.prospect.count({ where: { agencyName: { startsWith: TAG + "Perf" } } });
    expect(count).toBe(0);
  }, 300_000);
});
