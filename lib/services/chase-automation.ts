// lib/services/chase-automation.ts
//
// Canonical per-file email pause/resume writes, extracted from the automation.ts
// server actions so the UI and the MCP write path share ONE implementation. Three
// DISTINCT scopes, each with its exact blast radius preserved:
//   - file master  (clientEmailsPaused)                     -> the whole file's client chasing
//   - party/audience (vendor/purchaser/*Solicitor EmailsPaused) -> one side only
//   - per-contact  (Contact.emailsPausedAt)                 -> one person only
// None derives or clobbers another: the file master is independent of the per-party
// and per-contact flags (pausing every side/contact never flips the master, and the
// master never undoes a side/contact flag). Pause stamps the file's audit columns
// (pausedAt/pausedById); resume leaves them (they are the last-pause trail, not the
// current state). Scope-guarded (scopeOwnershipWhere) on both paths; `db` defaults
// to the app singleton (UI byte-identical) and is the scoped restricted tx under MCP.

import { prisma } from "@/lib/prisma";
import type { Prisma, PrismaClient } from "@prisma/client";
import { scopeOwnershipWhere, type AccessScope } from "@/lib/security/access-scope";

type InjectableDb = Prisma.TransactionClient | PrismaClient;

export type EmailAudience = "vendor" | "purchaser" | "vendorSolicitor" | "purchaserSolicitor";

const AUDIENCE_FIELD: Record<
  EmailAudience,
  "vendorEmailsPaused" | "purchaserEmailsPaused" | "vendorSolicitorEmailsPaused" | "purchaserSolicitorEmailsPaused"
> = {
  vendor: "vendorEmailsPaused",
  purchaser: "purchaserEmailsPaused",
  vendorSolicitor: "vendorSolicitorEmailsPaused",
  purchaserSolicitor: "purchaserSolicitorEmailsPaused",
};

// File-wide "Automatic chasing" master. paused=true mirrors pauseClientEmails
// (sets the flag + stamps pausedAt/pausedById); paused=false mirrors
// resumeClientEmails (clears the flag only, leaving the audit trail).
export async function setFileClientEmailsPaused(
  transactionId: string,
  paused: boolean,
  scope: AccessScope,
  actorUserId: string,
  db: InjectableDb = prisma,
): Promise<{ ok: boolean; error?: string }> {
  const tx = await db.propertyTransaction.findFirst({ where: scopeOwnershipWhere(scope, transactionId), select: { id: true } });
  if (!tx) return { ok: false, error: "Not found" };
  await db.propertyTransaction.update({
    where: { id: tx.id },
    data: paused ? { clientEmailsPaused: true, pausedAt: new Date(), pausedById: actorUserId } : { clientEmailsPaused: false },
  });
  return { ok: true };
}

// Per-party (audience) pause. Sets exactly one of the four side flags; never
// touches the file master (clientEmailsPaused).
export async function setAudienceEmailsPaused(
  transactionId: string,
  audience: EmailAudience,
  paused: boolean,
  scope: AccessScope,
  actorUserId: string,
  db: InjectableDb = prisma,
): Promise<{ ok: boolean; error?: string }> {
  const tx = await db.propertyTransaction.findFirst({
    where: scopeOwnershipWhere(scope, transactionId),
    select: {
      id: true,
      vendorEmailsPaused: true,
      purchaserEmailsPaused: true,
      vendorSolicitorEmailsPaused: true,
      purchaserSolicitorEmailsPaused: true,
    },
  });
  if (!tx) return { ok: false, error: "Not found" };
  const next = {
    vendorEmailsPaused: tx.vendorEmailsPaused,
    purchaserEmailsPaused: tx.purchaserEmailsPaused,
    vendorSolicitorEmailsPaused: tx.vendorSolicitorEmailsPaused,
    purchaserSolicitorEmailsPaused: tx.purchaserSolicitorEmailsPaused,
  };
  next[AUDIENCE_FIELD[audience]] = paused;
  await db.propertyTransaction.update({
    where: { id: tx.id },
    // clientEmailsPaused is NOT derived here — a per-side toggle must never clobber
    // the independent master. Pause stamps the audit columns; resume leaves them.
    data: { ...next, ...(paused ? { pausedAt: new Date(), pausedById: actorUserId } : {}) },
  });
  return { ok: true };
}

// Per-contact chase-email pause. Independent of the file master. The contact must
// belong to THIS transaction and be a client-side contact (solicitor firms pause
// via their own party flags).
export async function setContactChaseEmailsPaused(
  transactionId: string,
  contactId: string,
  paused: boolean,
  scope: AccessScope,
  db: InjectableDb = prisma,
): Promise<{ ok: boolean; error?: string }> {
  const tx = await db.propertyTransaction.findFirst({ where: scopeOwnershipWhere(scope, transactionId), select: { id: true } });
  if (!tx) return { ok: false, error: "Not found" };
  const contact = await db.contact.findFirst({
    where: { id: contactId, propertyTransactionId: tx.id, roleType: { in: ["vendor", "purchaser"] } },
    select: { id: true },
  });
  if (!contact) return { ok: false, error: "Not found" };
  await db.contact.update({ where: { id: contact.id }, data: { emailsPausedAt: paused ? new Date() : null } });
  return { ok: true };
}
