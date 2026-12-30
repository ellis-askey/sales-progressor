import "server-only";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { sessionForIdentity, type McpIdentityRow } from "@/lib/mcp/oauth/identity";
import { WRITE, READ } from "@/lib/mcp/oauth/permissions";
import { canMigrateSale } from "@/lib/agency-features/migrate-sale";
import { consumeApprovalOnTx, hashPayload } from "@/lib/mcp/actions/persistence";
import type { ImportType, SaleImport } from "@/lib/mcp/actions/sale-import";
import { computeAutoNrCodes } from "@/lib/milestone-auto-nr";
import { DIRECT_PREREQUISITES } from "@/lib/milestone-prerequisites";
import { VENDOR_SECTIONS, PURCHASER_SECTIONS } from "@/lib/milestone-sections";
import { normaliseAddressString, saleAddressKey } from "@/lib/utils/address";
import { isMcpEnabledForUser } from "./mcp-controls";
import { MIRROR_PAIRS } from "./migrate-milestones";
import { importSale, validateSaleImport, type MigrateSaleInput } from "./sale-migration";

type Author = { identity: McpIdentityRow; grantId: string };
type Tx = Prisma.TransactionClient;
export class ImportRefusal extends Error {}

export function mayImport(identity: McpIdentityRow) {
  return (identity.role === "director" || identity.role === "negotiator") &&
    !!identity.agencyId && !identity.progressionBusinessId && canMigrateSale(sessionForIdentity(identity));
}

async function current(db: Tx, { identity, grantId }: Author, write: boolean, lock = false) {
  if (!mayImport(identity)) throw new Error();
  const agencyId = identity.agencyId!;
  if (lock) {
    await db.$queryRaw`SELECT id FROM "McpOAuthGrant" WHERE id = ${grantId} AND "userId" = ${identity.id} FOR SHARE`;
    await db.$queryRaw`SELECT id FROM "User" WHERE id = ${identity.id} AND "agencyId" = ${agencyId} FOR SHARE`;
    await db.$queryRaw`SELECT id FROM "Agency" WHERE id = ${agencyId} FOR SHARE`;
  }
  const grant = await db.mcpOAuthGrant.findFirstOrThrow({
    where: { id: grantId, userId: identity.id, revokedAt: null, realm: "tsp", status: "consumed", sessionVersion: identity.sessionVersion },
    select: { scopes: true },
  });
  if (!grant.scopes.includes(READ) || (write && !grant.scopes.includes(WRITE))) throw new Error();
  const user = await db.user.findFirstOrThrow({
    where: { id: identity.id, role: identity.role, agencyId, progressionBusinessId: null, isDemo: false,
      mcpEnabled: true, sessionVersion: identity.sessionVersion, deactivatedAt: null },
    select: { id: true, name: true, email: true, role: true },
  });
  const agency = await db.agency.findFirstOrThrow({ where: { id: agencyId, mcpEnabled: true },
    select: { name: true, id: true, inHouseProgressionEnabled: true } });
  return { agency, user };
}

async function steps(db: Tx, input: ImportType) {
  const skipped = computeAutoNrCodes(input.purchaseType, input.tenure);
  const codes = [...VENDOR_SECTIONS, ...PURCHASER_SECTIONS].flatMap(section => section.codes);
  const list = await db.milestoneDefinition.findMany({ where: { code: { in: codes } },
    select: { id: true, code: true, name: true, side: true, eventDateRequired: true }, orderBy: [{ orderIndex: "asc" }, { id: "asc" }] });
  return list.filter(row => !skipped.has(row.code)).map(row => ({ ...row,
    prerequisites: (DIRECT_PREREQUISITES[row.code] ?? []).filter(code => !skipped.has(code)),
    paired: MIRROR_PAIRS[row.code] || null }));
}

export async function importSteps(subject: Author, input: ImportType) {
  if (!await isMcpEnabledForUser(subject.identity.id)) throw new Error();
  await current(prisma, subject, false);
  return (await steps(prisma, input)).map(({ code, name, side, prerequisites, paired }) => ({ code, name, side, prerequisites, paired }));
}

export async function prepareImport(subject: Author, change: SaleImport, ref?: string) {
  if (!await isMcpEnabledForUser(subject.identity.id)) throw new Error();
  const owner = await current(prisma, subject, true);
  const session = sessionForIdentity(subject.identity);
  const definitions = await steps(prisma, change);
  const byCode = new Map(definitions.map(d => [d.code, d]));
  const chosen = new Map(change.history.map(h => [h.code, h.date]));
  if (chosen.size !== change.history.length) throw new ImportRefusal("Give one date per step.");
  if (change.isShareOfFreehold && change.tenure !== "leasehold") throw new ImportRefusal("Check the tenure and share of freehold.");
  const completions = change.history.map(({ code, date }) => {
    const def = byCode.get(code);
    if (!def) throw new ImportRefusal("Check the applicable steps for this sale.");
    if (def.paired && chosen.has(def.paired) && chosen.get(def.paired) !== date) {
      throw new ImportRefusal("Use the same date for both sides of the same event.");
    }
    return { milestoneDefinitionId: def.id, eventDate: date };
  });
  const input: MigrateSaleInput = {
    idempotencyKey: "mcp-import:" + (ref ?? "review"), propertyAddress: change.propertyAddress, tenure: change.tenure,
    purchaseType: change.purchaseType, purchasePrice: change.purchasePricePence, originalCreatedAt: change.originalCreatedAt,
    isShareOfFreehold: change.isShareOfFreehold ?? false, progressedBy: "agent", inHouseProgressorId: null,
    contacts: [...change.sellers.map(c => ({ ...c, roleType: "vendor" as const })),
      ...change.buyers.map(c => ({ ...c, roleType: "purchaser" as const }))], completions,
  };
  const checked = await validateSaleImport(session, input);
  if (!checked.ok) throw new ImportRefusal(checked.message);
  const propertyAddress = normaliseAddressString(input.propertyAddress);
  const address = saleAddressKey(propertyAddress);
  if (!address) throw new ImportRefusal("Check the property address.");
  const agencyId = owner.agency.id;
  // An agency-wide duplicate check may match an inaccessible file. Do not
  // disclose the reference, owner, case status or the matched address.
  const files = await prisma.propertyTransaction.findMany({ where: { agencyId, status: { in: ["active", "on_hold", "withdrawn"] } },
    select: { propertyAddress: true } });
  if (files.some(file => saleAddressKey(file.propertyAddress) === address)) {
    throw new ImportRefusal("Check for an existing file in TSP before trying to import this sale.");
  }
  const rows = [
    { label: "Agency", value: owner.agency.name },
    { label: "Managing agent", value: owner.user.name || owner.user.email },
    { label: "Progression", value: owner.agency.inHouseProgressionEnabled ? "Self-managed. Choose the in-house progressor later." : "Self-managed" },
    { label: "Original start", value: change.originalCreatedAt },
    { label: "Tenure", value: change.isShareOfFreehold ? "Leasehold with a share of freehold" : change.tenure },
    { label: "Purchase", value: ({ mortgage: "Mortgage", cash_buyer: "Cash buyer", cash_from_proceeds: "Cash from a sale" })[change.purchaseType] },
    { label: "Price", value: change.purchasePricePence === null ? "No price entered" :
      (change.purchasePricePence / 100).toLocaleString("en-GB", { style: "currency", currency: "GBP" }) },
    ...input.contacts.map(c => ({ label: c.roleType === "vendor" ? "Seller" : "Buyer",
      value: [c.name, c.companyName, c.email, c.phone].filter(Boolean).join(" · ") })),
    ...change.history.map(({ code, date }) => {
      const def = byCode.get(code)!;
      return { label: code + " · " + def.name, value: date + (def.paired && !chosen.has(def.paired) ? " (also records " + def.paired + ")" : "") };
    }),
    { label: "Effect", value: "Create an existing sale with " + change.history.length + " selected historical steps. Client emails stay paused. No invitations are sent." },
  ];
  const display = { kind: "account" as const, propertyAddress, heading: "Bring in an existing sale", rows, importReview: { change, state: hashPayload({ owner, definitions }) } };
  const state = display.importReview.state;
  const binding = { action: "import_existing_sale", agencyId, saleId: "import:" + hashPayload({ address }),
    payloadHash: hashPayload(display), stateVersion: state };
  if (!ref) return { display, binding };
  const result = await importSale(session, input, async (db, createdId) => {
    const live = await current(db, subject, true, true);
    if (hashPayload({ owner: live, definitions: await steps(db, change) }) !== state) throw new Error();
    const saved = await db.propertyTransaction.findFirstOrThrow({ where: { id: createdId, agencyId, isMigrated: true,
      agentUserId: subject.identity.id, clientEmailsPaused: true, migrationIdempotencyKey: input.idempotencyKey },
      select: { id: true } });
    const use = await consumeApprovalOnTx(db, { ref, expected: binding, actorUserId: subject.identity.id,
      executingGrantId: subject.grantId, idempotencyKey: "import:" + ref }, async () => saved.id);
    if ("replay" in use) throw new Error();
  });
  if (!result.ok && (result.kind !== "partial" || !result.id)) throw new Error();
  return { imported: { saleRef: result.id, setupComplete: result.ok, recorded: result.ok ? result.applied : null, clientEmailsPaused: true } };
}
