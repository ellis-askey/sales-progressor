// lib/services/solicitor-directory.ts
//
// Canonical solicitor DIRECTORY discovery — the bounded, search-driven lookups that the
// ordinary app exposes to agents (GET /api/solicitor-firms?q= and .../:id/handlers). Kept in
// its own light module (no milestones/storage imports) so it is cheap to load anywhere,
// including the MCP directory bridge. Returns ONLY canonical, shared professional-directory
// fields (firm id/name; handler id/name/role) — never the agency-private CC override,
// recommendation flags, intel/turnaround stats, or transaction relationships (those stay in
// the agency-scoped surfaces). Matches the ordinary app's capability + permissions.

import { prisma } from "@/lib/prisma";
import type { Prisma, PrismaClient } from "@prisma/client";

type Db = Prisma.TransactionClient | PrismaClient;

export type DirectoryFirm = { id: string; name: string };
export type DirectoryHandler = { id: string; name: string; role: string | null };

export const DIRECTORY_SEARCH_LIMIT = 10;

/**
 * Typeahead firm search over the shared directory, exactly as GET /api/solicitor-firms?q=.
 * Non-demo only; case-insensitive name match; bounded to DIRECTORY_SEARCH_LIMIT. An empty
 * query returns the first page (the app's behaviour) — MCP callers pass a required query so
 * this is never used for unbounded enumeration.
 */
export async function searchSolicitorFirmsDirectory(query: string, limit = DIRECTORY_SEARCH_LIMIT, db: Db = prisma): Promise<DirectoryFirm[]> {
  const q = query.trim();
  return db.solicitorFirm.findMany({
    where: { isDemo: false, ...(q ? { name: { contains: q, mode: "insensitive" } } : {}) },
    orderBy: { name: "asc" },
    take: Math.min(Math.max(1, limit), DIRECTORY_SEARCH_LIMIT),
    select: { id: true, name: true },
  });
}

/**
 * The handlers (case managers) on a directory firm — canonical shared fields only
 * (id / name / role). Business contact details land when the handler is assigned to a sale
 * and are then read through the sale-scoped get_sale_contacts (with the agency-effective
 * override precedence), not here.
 */
export async function listSolicitorHandlersDirectory(firmId: string, db: Db = prisma): Promise<DirectoryHandler[]> {
  return db.solicitorContact.findMany({
    where: { firmId, isDemo: false, firm: { isDemo: false } },
    orderBy: { name: "asc" },
    take: 50,
    select: { id: true, name: true, role: true },
  });
}
