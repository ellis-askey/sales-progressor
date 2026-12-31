import "server-only";
import { prisma } from "@/lib/prisma";
import type { Prisma } from "@prisma/client";

type Tx = Prisma.TransactionClient;
type Kind = "solicitor" | "broker";
type Names = { firmName: string; personName: string; firmUpdated: Date; personUpdated: Date };
export type DirectoryChoice = {
  kind: Kind; firmId: string; handlerId: string; firmName: string; personName: string;
  firmUpdated: string; personUpdated: string;
};

// Global directory. Look up only the supplied pair. In a write transaction,
// shared row locks keep membership, demo flags and names stable until commit.
// Never grant the restricted MCP role general directory access.
export async function directoryChoice(kind: Kind, firmId: string, handlerId: string, db: Tx = prisma): Promise<DirectoryChoice> {
  if (!firmId || !handlerId) throw new Error("Choose a firm and a named contact.");
  const rows = kind === "solicitor"
    ? await db.$queryRaw<Names[]>`
        SELECT f.name AS "firmName", c.name AS "personName", f."updatedAt" AS "firmUpdated", c."updatedAt" AS "personUpdated"
        FROM "SolicitorFirm" f JOIN "SolicitorContact" c ON c."firmId" = f.id
        WHERE f.id = ${firmId} AND c.id = ${handlerId} AND NOT f."isDemo" AND NOT c."isDemo"
        FOR SHARE OF f, c`
    : await db.$queryRaw<Names[]>`
        SELECT f.name AS "firmName", c.name AS "personName", f."updatedAt" AS "firmUpdated", c."updatedAt" AS "personUpdated"
        FROM "BrokerFirm" f JOIN "BrokerContact" c ON c."firmId" = f.id
        WHERE f.id = ${firmId} AND c.id = ${handlerId} AND NOT f."isDemo" AND NOT c."isDemo"
        FOR SHARE OF f, c`;
  const row = rows[0];
  if (!row?.firmName.trim() || !row.personName.trim()) throw new Error("Choose a current contact at this firm.");
  return { kind, firmId, handlerId, firmName: row.firmName, personName: row.personName,
    firmUpdated: row.firmUpdated.toISOString(), personUpdated: row.personUpdated.toISOString() };
}

export async function checkSelection(db: Tx, kind: Kind, firm?: string | null, person?: string | null) {
  if (!firm && !person) return;
  if (!firm) throw new Error("Choose the contact’s firm.");
  if (person) {
    await directoryChoice(kind, firm, person, db);
    return;
  }
  // The sale form enforces named solicitors. Historical imports, unfinished
  // drafts and firm-only broker selections can still have an empty contact.
  const rows = kind === "solicitor"
    ? await db.$queryRaw<{ id: string }[]>`SELECT id FROM "SolicitorFirm" WHERE id = ${firm} AND NOT "isDemo" FOR SHARE`
    : await db.$queryRaw<{ id: string }[]>`SELECT id FROM "BrokerFirm" WHERE id = ${firm} AND NOT "isDemo" FOR SHARE`;
  if (!rows.length) throw new Error("Choose an available firm.");
}

type Selections = Partial<Record<
  "vendorSolicitorFirmId" | "vendorSolicitorContactId" | "purchaserSolicitorFirmId" | "purchaserSolicitorContactId" |
  "brokerFirmId" | "brokerContactId" | "onwardBrokerFirmId" | "onwardBrokerContactId", string | null>>;

export async function checkSaleSelections(db: Tx, file: Selections) {
  await checkSelection(db, "solicitor", file.vendorSolicitorFirmId, file.vendorSolicitorContactId);
  await checkSelection(db, "solicitor", file.purchaserSolicitorFirmId, file.purchaserSolicitorContactId);
  await checkSelection(db, "broker", file.brokerFirmId, file.brokerContactId);
  await checkSelection(db, "broker", file.onwardBrokerFirmId, file.onwardBrokerContactId);
}

// The restricted transaction stays responsible for the sale and approval.
// Hold only the two directory rows on the app connection while it commits.
export async function withSolicitorChoice<T>(firmId: string | null, handlerId: string | null,
  save: (choice: DirectoryChoice | null, directory: Tx) => Promise<T>) {
  if (!firmId && !handlerId) return save(null, prisma);
  if (!firmId || !handlerId) throw new Error("Choose a firm and a named case handler.");
  return prisma.$transaction(async tx => save(await directoryChoice("solicitor", firmId, handlerId, tx), tx),
    { timeout: 15000 });
}
