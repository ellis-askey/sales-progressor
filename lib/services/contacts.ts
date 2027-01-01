import { canAgentAccessFile } from "@/lib/security/agent-file-access";
// lib/services/contacts.ts
// Contact database access.
// Contacts are always validated against the parent transaction's agencyId
// to prevent cross-agency writes.

import { randomUUID } from "crypto";
import { prisma } from "@/lib/prisma";
import type { ContactRole, Prisma, PrismaClient } from "@prisma/client";
import { scopeOwnershipWhere, scopeTransactionWhere, TSP_ONLY_TX_WHERE, type AccessScope } from "@/lib/security/access-scope";
import { findContactConflict, type ContactConflict } from "@/lib/contacts/dedupe";

// Injectable client contract (Phase 2 I-1B / Phase 3): every DB access defaults to the app
// singleton, so the UI server actions call these with no `db` and write byte-identically; the
// MCP bridge passes the restricted `tsp_mcp` transaction so the SAME canonical logic runs under
// RLS. No parallel implementation.
type Db = Prisma.TransactionClient | PrismaClient;

export type CreateContactInput = {
  propertyTransactionId: string;
  name: string;
  phone?: string | null;
  email?: string | null;
  roleType: ContactRole;
  // Pass 3 B1: when creating a purchaser contact on a live file, the
  // action layer passes the active round's id so the new row is round-
  // attributed from birth. NULL-stamped purchaser rows are hidden by
  // scopeContactsToActiveRound on a relisted file (NULL ≠ activeRoundId),
  // which used to make purchaser contacts added via the file's Contacts
  // panel "vanish" the moment they were saved. Vendor / solicitor / broker
  // rows stay NULL — they're file-level by design.
  buyerRoundId?: string | null;
  // Note B: false = a helper/representative on the side (not the real client),
  // kept out of confirmation names. portalEligible drives portal + client
  // emails; principals default eligible, helpers only when a director opts in.
  isPrincipal?: boolean;
  portalEligible?: boolean;
  // Business/company client: `name` is the contact person we address, companyName
  // the company. For an individual both are omitted (critique 2026-10-05).
  isBusiness?: boolean;
  companyName?: string | null;
};

/**
 * Add a contact to a transaction.
 * scope enforces ownership: assignedUserId for SP, agencyId for agents, bare id for admin.
 */
export async function createContact(input: CreateContactInput, scope: AccessScope, db: Db = prisma) {
  const transaction = await db.propertyTransaction.findFirst({
    where: scopeOwnershipWhere(scope, input.propertyTransactionId),
    select: { id: true },
  });

  if (!transaction) {
    throw new Error("Transaction not found or access denied");
  }

  const isPrincipal = input.isPrincipal ?? true;
  return db.contact.create({
    data: {
      propertyTransactionId: input.propertyTransactionId,
      name: input.name,
      phone: input.phone ?? null,
      email: input.email ?? null,
      roleType: input.roleType,
      isBusiness: input.isBusiness ?? false,
      companyName: input.isBusiness ? (input.companyName?.trim() || null) : null,
      isPrincipal,
      // A principal is always portal-eligible; a helper only when opted in.
      portalEligible: isPrincipal ? true : (input.portalEligible ?? false),
      portalToken: randomUUID(),
      buyerRoundId: input.buyerRoundId ?? null,
    },
  });
}

// Use the same history check at review and inside the final transaction.
// Counts cover portal messages, native messages, documents, confirmations,
// scheduled email, quotes, visits and other dependent records. Activity
// stores the recipient ids in an array, without a Contact foreign key.
export const removalContactSelect = {
  id: true, propertyTransactionId: true, name: true, roleType: true, email: true, phone: true,
  isPrincipal: true, portalEligible: true, updatedAt: true,
  personGroupId: true, exchangeAuthorityGivenAt: true, lastVisitedPortalAt: true, welcomeSeenAt: true,
  pwaInstalledAt: true, pwaLastOpenedAt: true, unsubscribedAt: true, emailBouncedAt: true, emailsPausedAt: true,
  stepConfirmPausedAt: true, chasesPausedUntil: true, outsourceIntroSentAt: true, brokerCallbackRequestedAt: true,
  image: true, overviewLayout: true, portalSettings: true, _count: true,
} satisfies Prisma.ContactSelect;

export async function hasContactHistory(
  db: Prisma.TransactionClient, row: Prisma.ContactGetPayload<{ select: typeof removalContactSelect }>,
) {
  return Object.values(row._count).some(n => n > 0) || !!(
    row.image || row.overviewLayout != null || row.portalSettings != null || row.personGroupId || row.exchangeAuthorityGivenAt || row.lastVisitedPortalAt || row.welcomeSeenAt ||
    row.pwaInstalledAt || row.pwaLastOpenedAt || row.unsubscribedAt || row.emailBouncedAt || row.emailsPausedAt ||
    row.stepConfirmPausedAt || row.chasesPausedUntil || row.outsourceIntroSentAt || row.brokerCallbackRequestedAt
  ) || !!await db.outboundMessage.findFirst({
    where: { transactionId: row.propertyTransactionId, contactIds: { has: row.id } }, select: { id: true },
  });
}

export class ContactHistoryError extends Error {
  constructor() {
    super("This contact has linked records or file history. Keep them on the file to preserve it.");
  }
}

export async function deleteContact(
  contactId: string,
  scope: AccessScope,
  actor: { id: string; role: string; agencyId: string | null },
  transactionId?: string,
  client?: Prisma.TransactionClient,
) {
  const remove = async (db: Prisma.TransactionClient) => {
    const denied = () => new Error("Contact not found or access denied");
    if (actor.role === "viewer") throw denied();
    if (transactionId !== undefined && !transactionId) throw denied();
    const where = {
      id: contactId, transaction: transactionId ? scopeOwnershipWhere(scope, transactionId) :
        scope.kind === "all" ? TSP_ONLY_TX_WHERE : scope.kind === "platform" ? {} : scopeTransactionWhere(scope),
    };
    const found = await db.contact.findFirst({
      where, select: { propertyTransactionId: true, transaction: { select: { agentUserId: true, assignedUserId: true } } },
    });
    if (!found || !await canAgentAccessFile({ user: actor }, found.transaction)) throw denied();

    // Lock before reading history so a concurrent reply cannot be removed
    // by a cascade between that check and deletion. The assistant already
    // holds this lock for the complete preview and approval transaction.
    const locked = await db.$queryRaw<{ id: string }[]>
      `SELECT id FROM "Contact" WHERE id=${contactId} AND "propertyTransactionId"=${found.propertyTransactionId} FOR UPDATE`;
    if (locked.length !== 1) throw denied();
    const row = await db.contact.findFirst({
      where, select: { ...removalContactSelect, transaction: { select: { agentUserId: true, assignedUserId: true } } },
    });
    if (!row || row.propertyTransactionId !== found.propertyTransactionId ||
        !await canAgentAccessFile({ user: actor }, row.transaction)) throw denied();
    if (await hasContactHistory(db, row)) throw new ContactHistoryError();
    return db.contact.delete({ where: { id: row.id }, select: { id: true, name: true } });
  };
  return client ? remove(client) : prisma.$transaction(remove);
}

// ---------------------------------------------------------------------------
// Scope+db-injectable services (Phase 3 Batch 3A) — extracted verbatim from the
// server actions in app/actions/contacts.ts so BOTH the UI action (session -> scope)
// and the MCP contact tool (actor -> scope, restricted tx) run ONE implementation.
// The services do the scoped read + dedupe + write and RETURN; the CALLER owns the
// side effects that differ by entry point: the UI action keeps logActivity (with its
// god-mode branch) + revalidatePath; the MCP tool writes an inline audit note under the
// restricted tx + records the durable integration audit (the manage_chase precedent).
// No logActivity / revalidate here, so neither path's behaviour changes.
// ---------------------------------------------------------------------------

export type CreateContactActionInput = {
  propertyTransactionId: string;
  name: string;
  phone: string | null;
  email: string | null;
  roleType: ContactRole;
  isPrincipal?: boolean;
  portalEligible?: boolean;
  isBusiness?: boolean;
  companyName?: string | null;
};

/**
 * Create a contact with the same dedupe + purchaser round-stamping the UI action applies.
 * Returns the duplicate conflict (never throws it) so callers surface it intact.
 */
export async function createContactForScope(
  input: CreateContactActionInput,
  scope: AccessScope,
  db: Db = prisma,
): Promise<{ ok: true; contact: Awaited<ReturnType<typeof createContact>> } | { ok: false; duplicate: ContactConflict }> {
  // Dedupe: refuse if another contact on this transaction already has the same
  // canonical phone or lowercased email. Scoped so an out-of-scope tx reveals nothing.
  const others = await db.contact.findMany({
    where: {
      propertyTransactionId: input.propertyTransactionId,
      transaction: scopeOwnershipWhere(scope, input.propertyTransactionId),
    },
    select: { name: true, phone: true, email: true },
  });
  const conflict = findContactConflict(input, others);
  if (conflict) return { ok: false, duplicate: conflict };

  // Purchaser rows are stamped to the active round at insert; vendor / solicitor /
  // broker stay NULL (file-level), exactly as createContactAction does.
  let buyerRoundId: string | null = null;
  if (input.roleType === "purchaser") {
    const tx = await db.propertyTransaction.findFirst({
      where: scopeOwnershipWhere(scope, input.propertyTransactionId),
      select: { activeBuyerRoundId: true },
    });
    buyerRoundId = tx?.activeBuyerRoundId ?? null;
  }

  const contact = await createContact({ ...input, buyerRoundId }, scope, db);
  return { ok: true, contact };
}

export type UpdateContactActionInput = {
  id: string;
  transactionId: string;
  name: string;
  phone: string | null;
  email: string | null;
  isPrincipal?: boolean;
  portalEligible?: boolean;
  isBusiness?: boolean;
  companyName?: string | null;
};

/**
 * Edit a contact's details with the same existence + dedupe guard the UI action applies.
 * Returns the new name on success so the caller can log it. Never rotates the portal token.
 */
export async function updateContactForScope(
  input: UpdateContactActionInput,
  scope: AccessScope,
  db: Db = prisma,
): Promise<{ ok: true; name: string } | { ok: false; duplicate: ContactConflict }> {
  const txWhere = scopeOwnershipWhere(scope, input.transactionId);
  const existing = await db.contact.findFirst({
    where: { id: input.id, transaction: txWhere },
    select: { id: true },
  });
  if (!existing) throw new Error("Contact not found");

  const others = await db.contact.findMany({
    where: { propertyTransactionId: input.transactionId, transaction: txWhere, id: { not: input.id } },
    select: { name: true, phone: true, email: true },
  });
  const conflict = findContactConflict({ name: input.name, phone: input.phone, email: input.email }, others);
  if (conflict) return { ok: false, duplicate: conflict };

  const roleData =
    input.isPrincipal === undefined
      ? {}
      : { isPrincipal: input.isPrincipal, portalEligible: input.isPrincipal ? true : (input.portalEligible ?? false) };
  const bizData =
    input.isBusiness === undefined
      ? {}
      : { isBusiness: input.isBusiness, companyName: input.isBusiness ? (input.companyName?.trim() || null) : null };
  const name = input.name.trim();
  await db.contact.update({
    where: { id: input.id },
    data: { name, phone: input.phone?.trim() || null, email: input.email?.trim() || null, ...roleData, ...bizData },
  });
  return { ok: true, name };
}

/**
 * Rotate a contact's portal link: mints a fresh token so the previous link stops working
 * immediately. Returns the new token + the contact name. Scope-verified via the transaction.
 */
export async function reissuePortalTokenForScope(
  contactId: string,
  transactionId: string,
  scope: AccessScope,
  db: Db = prisma,
): Promise<{ portalToken: string; name: string }> {
  const contact = await db.contact.findFirst({
    where: { id: contactId, transaction: scopeOwnershipWhere(scope, transactionId) },
    select: { id: true, name: true },
  });
  if (!contact) throw new Error("Contact not found");
  const token = randomUUID();
  await db.contact.update({ where: { id: contactId }, data: { portalToken: token } });
  return { portalToken: token, name: contact.name };
}
