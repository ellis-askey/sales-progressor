// lib/services/broker-directory.ts
//
// Canonical broker DIRECTORY discovery — the bounded, search-driven lookups the ordinary app
// exposes to agents (GET /api/broker-firms?q= and .../:id/handlers). BrokerFirm is a GLOBAL
// shared directory (no agencyId), exactly like SolicitorFirm. Returns only canonical shared
// fields (firm id/name; handler id/name) — never the agency CC override, preferred-broker flag
// or referral/fee relationships. Kept light so it loads anywhere.

import { prisma } from "@/lib/prisma";
import type { Prisma, PrismaClient } from "@prisma/client";

type Db = Prisma.TransactionClient | PrismaClient;

export type DirectoryBrokerFirm = { id: string; name: string };
export type DirectoryBrokerHandler = { id: string; name: string };

export const BROKER_DIRECTORY_LIMIT = 10;

/** Typeahead broker-firm search, exactly as GET /api/broker-firms?q=. Bounded; callers pass a query. */
export async function searchBrokerFirmsDirectory(query: string, limit = BROKER_DIRECTORY_LIMIT, db: Db = prisma): Promise<DirectoryBrokerFirm[]> {
  const q = query.trim();
  return db.brokerFirm.findMany({
    where: { isDemo: false, ...(q ? { name: { contains: q, mode: "insensitive" } } : {}) },
    orderBy: { name: "asc" },
    take: Math.min(Math.max(1, limit), BROKER_DIRECTORY_LIMIT),
    select: { id: true, name: true },
  });
}

/** The handlers (advisors) on a directory broker firm — canonical shared fields only (id / name). */
export async function listBrokerHandlersDirectory(firmId: string, db: Db = prisma): Promise<DirectoryBrokerHandler[]> {
  return db.brokerContact.findMany({
    where: { firmId, isDemo: false, firm: { isDemo: false } },
    orderBy: { name: "asc" },
    take: 50,
    select: { id: true, name: true },
  });
}
