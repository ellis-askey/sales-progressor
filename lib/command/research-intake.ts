// Dot research intake (Business OS Batch 3A, G1).
//
// Structured CSV batches of researched estate agencies land in the RESEARCH
// UNIVERSE (ResearchImportBatch/ResearchContact) — explicitly NOT the active
// prospect pipeline and NOT archive misuse: researched ≠ contacted ≠ archived.
// A research row becomes a Prospect only on first confirmed outreach or manual
// promotion. Screening (duplicates, existing customers, archived matches,
// suppression, entity type) happens at import and is recomputable; UNKNOWN
// eligibility is never silently upgraded to eligible.
//
// Safety properties:
// - Idempotent commits: the batch is keyed by a sha256 of the file content;
//   contacts are keyed by (batchId, rowIndex) with skipDuplicates — repeating
//   or resuming an import can never duplicate a row.
// - Chunked inserts (500/chunk) — a 20k-row file never holds one giant
//   transaction open or blocks ordinary requests.
// - No campaign activation, no scheduling, no email of any kind in here.

import { createHash } from "crypto";
import type { PrismaClient, Prisma } from "@prisma/client";

export type IntakeDb = Pick<
  PrismaClient,
  "researchImportBatch" | "researchContact" | "prospect" | "prospectContact" | "prospectActivity" | "user"
>;

// ---------------------------------------------------------------------------
// CSV template / parsing (hand-rolled; quotes + commas + CRLF; no new deps)
// ---------------------------------------------------------------------------

export const RESEARCH_CSV_COLUMNS = [
  "agency_name",
  "branch",
  "legal_name",
  "entity_type", // ltd | llp | sole_trader | partnership | unknown
  "website",
  "email",
  "contact_name",
  "contact_role",
  "phone",
  "address",
  "town",
  "postcode",
  "source_name",
  "source_url",
  "research_date", // ISO yyyy-mm-dd
  "eligibility_evidence",
  "verification_status", // verified | unverified
] as const;

export function researchCsvTemplate(): string {
  const example = [
    "Harborough & Finch", "Market Square", "Harborough & Finch Estates Ltd", "ltd",
    "https://harboroughfinch.example", "hello@harboroughfinch.example", "Jane Finch", "Director",
    "01858 000000", "4 Market Square", "Market Harborough", "LE16 7PA",
    "Companies House + website", "https://find-and-update.company-information.service.gov.uk/company/00000000",
    "2026-12-01", "Active company, 2 branches, private limited", "verified",
  ];
  return [RESEARCH_CSV_COLUMNS.join(","), example.map(csvEscape).join(",")].join("\n");
}

function csvEscape(v: string): string {
  return /[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v;
}

/** Minimal RFC-4180 parser: quoted fields, escaped quotes, CRLF/LF. */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let field = "";
  let row: string[] = [];
  let inQuotes = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (inQuotes) {
      if (c === '"') {
        if (text[i + 1] === '"') { field += '"'; i++; }
        else inQuotes = false;
      } else field += c;
    } else if (c === '"') inQuotes = true;
    else if (c === ",") { row.push(field); field = ""; }
    else if (c === "\n" || c === "\r") {
      if (c === "\r" && text[i + 1] === "\n") i++;
      row.push(field); field = "";
      if (row.length > 1 || row[0] !== "") rows.push(row);
      row = [];
    } else field += c;
  }
  row.push(field);
  if (row.length > 1 || row[0] !== "") rows.push(row);
  return rows;
}

export type ResearchRow = {
  rowIndex: number; // 1-based data row (header excluded)
  agencyName: string;
  branch: string | null;
  legalName: string | null;
  entityType: "ltd" | "llp" | "sole_trader" | "partnership" | "unknown";
  website: string | null;
  email: string | null;
  contactName: string | null;
  contactRole: string | null;
  phone: string | null;
  address: string | null;
  town: string | null;
  postcode: string | null;
  sourceName: string | null;
  sourceUrl: string | null;
  researchedAt: Date | null;
  eligibilityEvidence: string | null;
  verificationStatus: "verified" | "unverified";
};

export type RowError = { rowIndex: number; error: string };

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export function normaliseEntityType(raw: string | null): ResearchRow["entityType"] {
  const v = (raw ?? "").trim().toLowerCase().replace(/[\s-]+/g, "_");
  if (["ltd", "limited", "limited_company", "ltd.", "plc"].includes(v)) return "ltd";
  if (v === "llp") return "llp";
  if (["sole_trader", "soletrader", "sole_proprietor"].includes(v)) return "sole_trader";
  if (["partnership", "general_partnership"].includes(v)) return "partnership";
  return "unknown";
}

export function parseResearchFile(text: string): { rows: ResearchRow[]; errors: RowError[] } {
  const raw = parseCsv(text.replace(/^﻿/, ""));
  const errors: RowError[] = [];
  const rows: ResearchRow[] = [];
  if (raw.length === 0) return { rows, errors: [{ rowIndex: 0, error: "Empty file" }] };

  const header = raw[0].map((h) => h.trim().toLowerCase().replace(/\s+/g, "_"));
  const col = (name: (typeof RESEARCH_CSV_COLUMNS)[number]) => header.indexOf(name);
  if (col("agency_name") === -1) {
    return { rows, errors: [{ rowIndex: 0, error: 'Missing required column "agency_name" — download the template for the expected header row' }] };
  }
  const get = (r: string[], name: (typeof RESEARCH_CSV_COLUMNS)[number]): string | null => {
    const i = col(name);
    const v = i >= 0 ? (r[i] ?? "").trim() : "";
    return v === "" ? null : v;
  };

  for (let i = 1; i < raw.length; i++) {
    const r = raw[i];
    const rowIndex = i; // 1-based data row
    const agencyName = get(r, "agency_name");
    if (!agencyName) { errors.push({ rowIndex, error: "agency_name is required" }); continue; }
    const emailRaw = get(r, "email");
    const email = emailRaw ? emailRaw.toLowerCase() : null;
    if (email && !EMAIL_RE.test(email)) { errors.push({ rowIndex, error: `invalid email "${emailRaw}"` }); continue; }
    const dateRaw = get(r, "research_date");
    let researchedAt: Date | null = null;
    if (dateRaw) {
      const d = new Date(dateRaw);
      if (Number.isNaN(d.getTime())) { errors.push({ rowIndex, error: `invalid research_date "${dateRaw}"` }); continue; }
      researchedAt = d;
    }
    rows.push({
      rowIndex,
      agencyName,
      branch: get(r, "branch"),
      legalName: get(r, "legal_name"),
      entityType: normaliseEntityType(get(r, "entity_type")),
      website: get(r, "website"),
      email,
      contactName: get(r, "contact_name"),
      contactRole: get(r, "contact_role"),
      phone: get(r, "phone"),
      address: get(r, "address"),
      town: get(r, "town"),
      postcode: get(r, "postcode")?.toUpperCase() ?? null,
      sourceName: get(r, "source_name"),
      sourceUrl: get(r, "source_url"),
      researchedAt,
      eligibilityEvidence: get(r, "eligibility_evidence"),
      verificationStatus: get(r, "verification_status")?.toLowerCase() === "verified" ? "verified" : "unverified",
    });
  }
  return { rows, errors };
}

// ---------------------------------------------------------------------------
// Identity + screening
// ---------------------------------------------------------------------------

const normName = (s: string) => s.toLowerCase().replace(/\b(estate agents?|estates|lettings?|properties|property|ltd|llp|limited)\b/g, "").replace(/[^a-z0-9]/g, "");

/**
 * Branch-aware identity: email is the strongest key; otherwise name+branch+
 * postcode — two branches of the same brand (same name/domain, different
 * branch/postcode) are DIFFERENT identities and are never collapsed.
 */
export function identityKeys(r: { agencyName: string; branch?: string | null; postcode?: string | null; email?: string | null }): {
  emailKey: string | null;
  nameKey: string;
} {
  return {
    emailKey: r.email ? r.email.toLowerCase() : null,
    nameKey: `${normName(r.agencyName)}|${(r.branch ?? "").toLowerCase().trim()}|${(r.postcode ?? "").toUpperCase().replace(/\s/g, "")}`,
  };
}

export type ScreeningContext = {
  /** existing ResearchContact identities → id */
  existingResearchByEmail: Map<string, string>;
  existingResearchByNameKey: Map<string, string>;
  /** Prospect matches (INCLUDING archived — that's the point) */
  prospectByEmail: Map<string, { id: string; archived: boolean; suppressed: "opted_out" | "bounced" | null; convertedAgencyId: string | null }>;
  /** customer user emails → agencyId (existing customers are protected) */
  customerEmailToAgencyId: Map<string, string>;
};

export type ScreenResult = {
  eligibility: "eligible" | "ineligible" | "unknown";
  eligibilityReason: string;
  status: "researched" | "excluded";
  matchedProspectId: string | null;
  matchedAgencyId: string | null;
  suppressedReason: string | null;
  duplicateOfId: string | null;
};

export function screenRow(row: ResearchRow, ctx: ScreeningContext, seenInFile: Map<string, number>): ScreenResult & { duplicateInFileOfRow?: number } {
  const { emailKey, nameKey } = identityKeys(row);

  // In-file duplicate (first occurrence wins).
  const fileKey = emailKey ?? nameKey;
  const firstRow = seenInFile.get(fileKey);
  if (firstRow !== undefined) {
    return {
      eligibility: "unknown", eligibilityReason: "duplicate row in this file",
      status: "excluded", matchedProspectId: null, matchedAgencyId: null,
      suppressedReason: null, duplicateOfId: null, duplicateInFileOfRow: firstRow,
    };
  }
  seenInFile.set(fileKey, row.rowIndex);

  // Existing research duplicate → excluded (the earlier row remains the record).
  const dupResearch = (emailKey && ctx.existingResearchByEmail.get(emailKey)) || ctx.existingResearchByNameKey.get(nameKey) || null;

  // Existing CUSTOMER (by contact email) → hard exclusion from cold outreach.
  const customerAgencyId = emailKey ? ctx.customerEmailToAgencyId.get(emailKey) ?? null : null;

  // Existing prospect (active or archived) match.
  const prospectMatch = emailKey ? ctx.prospectByEmail.get(emailKey) ?? null : null;
  const convertedCustomerId = prospectMatch?.convertedAgencyId ?? null;

  if (customerAgencyId || convertedCustomerId) {
    return {
      eligibility: "ineligible", eligibilityReason: "existing customer — protected from cold outreach",
      status: "excluded", matchedProspectId: prospectMatch?.id ?? null,
      matchedAgencyId: customerAgencyId ?? convertedCustomerId, suppressedReason: null,
      duplicateOfId: dupResearch,
    };
  }

  const suppressed = prospectMatch?.suppressed ?? null;
  if (suppressed) {
    return {
      eligibility: "ineligible", eligibilityReason: `suppressed (${suppressed}) — opt-outs are permanent`,
      status: "researched", matchedProspectId: prospectMatch?.id ?? null, matchedAgencyId: null,
      suppressedReason: suppressed, duplicateOfId: dupResearch,
    };
  }

  if (dupResearch) {
    return {
      eligibility: "unknown", eligibilityReason: "already in the research universe",
      status: "excluded", matchedProspectId: prospectMatch?.id ?? null, matchedAgencyId: null,
      suppressedReason: null, duplicateOfId: dupResearch,
    };
  }

  // Entity screening (PECR): only VERIFIED ltd/llp are email-eligible; sole
  // traders / partnerships are individual subscribers (consent required);
  // anything unverified or unknown STAYS unknown — never auto-approved.
  if (row.entityType === "sole_trader" || row.entityType === "partnership") {
    return {
      eligibility: "ineligible", eligibilityReason: "individual subscriber (PECR) — consent required for email",
      status: "researched", matchedProspectId: prospectMatch?.id ?? null, matchedAgencyId: null,
      suppressedReason: null, duplicateOfId: null,
    };
  }
  if (row.entityType === "unknown" || row.verificationStatus !== "verified") {
    return {
      eligibility: "unknown",
      eligibilityReason: row.entityType === "unknown" ? "entity type unknown — needs verification" : "entity type unverified — needs verification",
      status: "researched", matchedProspectId: prospectMatch?.id ?? null, matchedAgencyId: null,
      suppressedReason: null, duplicateOfId: null,
    };
  }
  if (!row.email) {
    return {
      eligibility: "unknown", eligibilityReason: "no email address researched",
      status: "researched", matchedProspectId: prospectMatch?.id ?? null, matchedAgencyId: null,
      suppressedReason: null, duplicateOfId: null,
    };
  }
  return {
    eligibility: "eligible", eligibilityReason: `verified ${row.entityType} (corporate subscriber)`,
    status: "researched", matchedProspectId: prospectMatch?.id ?? null, matchedAgencyId: null,
    suppressedReason: null, duplicateOfId: null,
  };
}

export async function buildScreeningContext(db: IntakeDb, emails: string[], nameKeys: string[]): Promise<ScreeningContext> {
  const uniqueEmails = [...new Set(emails.filter(Boolean))];
  const [research, prospectsByGeneral, prospectContacts, customers, researchAll] = await Promise.all([
    uniqueEmails.length
      ? db.researchContact.findMany({ where: { email: { in: uniqueEmails } }, select: { id: true, email: true } })
      : Promise.resolve([]),
    uniqueEmails.length
      ? db.prospect.findMany({
          where: { generalEmail: { in: uniqueEmails } },
          select: { id: true, generalEmail: true, archivedAt: true, optedOutAt: true, bouncedAt: true, convertedAgencyId: true },
        })
      : Promise.resolve([]),
    uniqueEmails.length
      ? db.prospectContact.findMany({
          where: { email: { in: uniqueEmails }, prospectId: { not: null } },
          select: { email: true, prospect: { select: { id: true, archivedAt: true, optedOutAt: true, bouncedAt: true, convertedAgencyId: true } } },
        })
      : Promise.resolve([]),
    uniqueEmails.length
      ? db.user.findMany({
          where: { email: { in: uniqueEmails }, agencyId: { not: null } },
          select: { email: true, agencyId: true },
        })
      : Promise.resolve([]),
    // nameKey matches: fetch candidate research rows by (agencyName,postcode)
    // index via raw name list is impractical in SQL — load the keys for the
    // candidate names only.
    nameKeys.length
      ? db.researchContact.findMany({
          select: { id: true, agencyName: true, branch: true, postcode: true, email: true },
          take: 50_000,
        })
      : Promise.resolve([]),
  ]);

  const prospectByEmail = new Map<string, { id: string; archived: boolean; suppressed: "opted_out" | "bounced" | null; convertedAgencyId: string | null }>();
  for (const p of prospectsByGeneral) {
    if (p.generalEmail) {
      prospectByEmail.set(p.generalEmail.toLowerCase(), {
        id: p.id, archived: !!p.archivedAt,
        suppressed: p.optedOutAt ? "opted_out" : p.bouncedAt ? "bounced" : null,
        convertedAgencyId: p.convertedAgencyId,
      });
    }
  }
  for (const c of prospectContacts) {
    if (c.email && c.prospect) {
      prospectByEmail.set(c.email.toLowerCase(), {
        id: c.prospect.id, archived: !!c.prospect.archivedAt,
        suppressed: c.prospect.optedOutAt ? "opted_out" : c.prospect.bouncedAt ? "bounced" : null,
        convertedAgencyId: c.prospect.convertedAgencyId,
      });
    }
  }

  const existingResearchByEmail = new Map<string, string>();
  for (const r of research) if (r.email) existingResearchByEmail.set(r.email, r.id);
  const existingResearchByNameKey = new Map<string, string>();
  const wanted = new Set(nameKeys);
  for (const r of researchAll) {
    const k = identityKeys(r).nameKey;
    if (wanted.has(k) && !existingResearchByNameKey.has(k)) existingResearchByNameKey.set(k, r.id);
  }

  const customerEmailToAgencyId = new Map<string, string>();
  for (const u of customers) if (u.email && u.agencyId) customerEmailToAgencyId.set(u.email.toLowerCase(), u.agencyId);

  return { existingResearchByEmail, existingResearchByNameKey, prospectByEmail, customerEmailToAgencyId };
}

// ---------------------------------------------------------------------------
// Preview + commit
// ---------------------------------------------------------------------------

export type ImportPreview = {
  contentHash: string;
  alreadyImported: boolean;
  totals: {
    rows: number;
    valid: number;
    invalid: number;
    duplicatesInFile: number;
    duplicatesExisting: number;
    customerMatches: number;
    archivedMatches: number;
    suppressedMatches: number;
    eligible: number;
    ineligible: number;
    unknownEligibility: number;
  };
  errors: RowError[]; // row-level, capped for display
};

export function contentHashOf(text: string): string {
  return createHash("sha256").update(text.replace(/\r\n/g, "\n")).digest("hex");
}

export type ScreenedRow = ResearchRow & ScreenResult & { duplicateInFileOfRow?: number };

export async function previewResearchImport(db: IntakeDb, text: string): Promise<ImportPreview & { screened: ScreenedRow[] }> {
  const contentHash = contentHashOf(text);
  const existingBatch = await db.researchImportBatch.findUnique({ where: { contentHash }, select: { id: true } });
  const { rows, errors } = parseResearchFile(text);

  const ctx = await buildScreeningContext(
    db,
    rows.map((r) => r.email ?? "").filter(Boolean),
    rows.map((r) => identityKeys(r).nameKey),
  );
  const seen = new Map<string, number>();
  const screened = rows.map((r) => ({ ...r, ...screenRow(r, ctx, seen) }));

  // Eligibility tallies are computed over the rows that would actually be
  // stored — in-file duplicates are reported separately, not double-counted.
  const stored = screened.filter((s) => s.duplicateInFileOfRow === undefined);
  const t = {
    rows: rows.length + errors.length,
    valid: stored.filter((s) => !s.duplicateOfId).length,
    invalid: errors.length,
    duplicatesInFile: screened.filter((s) => s.duplicateInFileOfRow !== undefined).length,
    duplicatesExisting: stored.filter((s) => s.duplicateOfId).length,
    customerMatches: stored.filter((s) => s.matchedAgencyId).length,
    archivedMatches: stored.filter((s) => s.matchedProspectId && ctx.prospectByEmail.get(s.email ?? "")?.archived).length,
    suppressedMatches: stored.filter((s) => s.suppressedReason).length,
    eligible: stored.filter((s) => s.eligibility === "eligible").length,
    ineligible: stored.filter((s) => s.eligibility === "ineligible").length,
    unknownEligibility: stored.filter((s) => s.eligibility === "unknown").length,
  };
  return { contentHash, alreadyImported: !!existingBatch, totals: t, errors: errors.slice(0, 100), screened };
}

const CHUNK = 500;

export async function commitResearchImport(
  db: IntakeDb,
  args: { fileName: string; text: string; importedById: string | null },
): Promise<{ batchId: string; imported: number; skipped: number; resumed: boolean; alreadyImported: boolean }> {
  const preview = await previewResearchImport(db, args.text);
  const { contentHash, screened, errors } = { ...preview, errors: preview.errors };

  // Rows that get stored: everything screened EXCEPT in-file duplicates
  // (existing-universe duplicates ARE stored as excluded rows for audit).
  const toStore = screened.filter((s) => s.duplicateInFileOfRow === undefined);

  let batch = await db.researchImportBatch.findUnique({ where: { contentHash } });
  let resumed = false;
  if (batch) {
    const have = await db.researchContact.count({ where: { batchId: batch.id } });
    if (have >= toStore.length) {
      return { batchId: batch.id, imported: 0, skipped: toStore.length, resumed: false, alreadyImported: true };
    }
    resumed = true; // partial earlier import — skipDuplicates below completes it
  } else {
    batch = await db.researchImportBatch.create({
      data: {
        fileName: args.fileName.slice(0, 200),
        contentHash,
        importedById: args.importedById,
        totalRows: screened.length + errors.length,
        importedRows: toStore.length,
        skippedRows: errors.length + preview.totals.duplicatesInFile,
      },
    });
  }

  let imported = 0;
  for (let i = 0; i < toStore.length; i += CHUNK) {
    const chunk = toStore.slice(i, i + CHUNK);
    const res = await db.researchContact.createMany({
      skipDuplicates: true,
      data: chunk.map((s) => ({
        batchId: batch.id,
        rowIndex: s.rowIndex,
        agencyName: s.agencyName,
        branch: s.branch,
        legalName: s.legalName,
        entityType: s.entityType,
        website: s.website,
        email: s.email,
        contactName: s.contactName,
        contactRole: s.contactRole,
        phone: s.phone,
        address: s.address,
        town: s.town,
        postcode: s.postcode,
        sourceName: s.sourceName,
        sourceUrl: s.sourceUrl,
        researchedAt: s.researchedAt,
        eligibilityEvidence: s.eligibilityEvidence,
        verificationStatus: s.verificationStatus,
        eligibility: s.eligibility,
        eligibilityReason: s.eligibilityReason,
        matchedProspectId: s.matchedProspectId,
        matchedAgencyId: s.matchedAgencyId,
        suppressedReason: s.suppressedReason,
        duplicateOfId: s.duplicateOfId,
        status: s.status,
      })),
    });
    imported += res.count;
  }
  return { batchId: batch.id, imported, skipped: toStore.length - imported + errors.length, resumed, alreadyImported: false };
}

// ---------------------------------------------------------------------------
// Promotion — research → active prospect (manual, guarded)
// ---------------------------------------------------------------------------

export async function promoteResearchContact(
  db: IntakeDb,
  researchId: string,
  actorUserId: string | null,
): Promise<{ ok: true; prospectId: string; reused: boolean } | { ok: false; error: string }> {
  const r = await db.researchContact.findUnique({ where: { id: researchId } });
  if (!r) return { ok: false, error: "Research contact not found." };
  if (r.status === "promoted" && r.promotedProspectId) return { ok: true, prospectId: r.promotedProspectId, reused: true };
  if (r.matchedAgencyId) return { ok: false, error: "This is an existing customer — it can't be promoted into cold outreach." };

  // Reuse an existing prospect match (active or archived).
  if (r.matchedProspectId) {
    const p = await db.prospect.findUnique({
      where: { id: r.matchedProspectId },
      select: { id: true, archivedAt: true, optedOutAt: true, bouncedAt: true, convertedAgencyId: true },
    });
    if (p) {
      if (p.convertedAgencyId) return { ok: false, error: "This matches a converted customer — not a cold-outreach target." };
      if (p.optedOutAt || p.bouncedAt) {
        // Suppressed archived records are NEVER auto-reactivated (§4.5).
        return { ok: false, error: "This matches a suppressed record (opt-out/bounce). Suppression is permanent; it can't be reactivated for outreach." };
      }
      if (p.archivedAt) {
        await db.prospect.update({ where: { id: p.id }, data: { archivedAt: null } });
        await db.prospectActivity.create({
          data: { prospectId: p.id, actorUserId, type: "note", summary: "Reactivated from research intake (manual promotion)", metadata: { researchContactId: r.id } as Prisma.InputJsonValue },
        });
      }
      await db.researchContact.update({
        where: { id: r.id },
        data: { status: "promoted", promotedProspectId: p.id, promotedAt: new Date() },
      });
      return { ok: true, prospectId: p.id, reused: true };
    }
  }

  // Create a fresh prospect carrying the research provenance.
  const prospect = await db.prospect.create({
    data: {
      agencyName: r.agencyName,
      branch: r.branch,
      website: r.website,
      location: r.town,
      postcode: r.postcode,
      phone: r.phone,
      generalEmail: r.email,
      source: "cold",
      createdById: actorUserId,
      research: {
        sourceName: r.sourceName, sourceUrl: r.sourceUrl,
        researchedAt: r.researchedAt?.toISOString() ?? null,
        entityType: r.entityType, verificationStatus: r.verificationStatus,
        eligibilityEvidence: r.eligibilityEvidence, researchContactId: r.id,
      } as Prisma.InputJsonValue,
    },
  });
  if (r.contactName || r.email) {
    await db.prospectContact.create({
      data: { prospectId: prospect.id, name: r.contactName ?? r.agencyName, jobTitle: r.contactRole, email: r.email, isPrimary: true },
    });
  }
  await db.prospectActivity.create({
    data: { prospectId: prospect.id, actorUserId, type: "created", summary: `Promoted from research intake${r.sourceName ? ` (${r.sourceName})` : ""}`, metadata: { researchContactId: r.id } as Prisma.InputJsonValue },
  });
  await db.researchContact.update({
    where: { id: r.id },
    data: { status: "promoted", promotedProspectId: prospect.id, promotedAt: new Date() },
  });
  return { ok: true, prospectId: prospect.id, reused: false };
}

// ---------------------------------------------------------------------------
// Overview for the UI
// ---------------------------------------------------------------------------

export async function getResearchOverview(db: IntakeDb): Promise<{
  totals: { contacts: number; eligible: number; ineligible: number; unknown: number; promoted: number; excluded: number };
  batches: Array<{ id: string; fileName: string; createdAt: Date; totalRows: number; importedRows: number; skippedRows: number }>;
}> {
  const [contacts, eligible, ineligible, unknown, promoted, excluded, batches] = await Promise.all([
    db.researchContact.count(),
    db.researchContact.count({ where: { eligibility: "eligible", status: "researched" } }),
    db.researchContact.count({ where: { eligibility: "ineligible" } }),
    db.researchContact.count({ where: { eligibility: "unknown", status: "researched" } }),
    db.researchContact.count({ where: { status: "promoted" } }),
    db.researchContact.count({ where: { status: "excluded" } }),
    db.researchImportBatch.findMany({ orderBy: { createdAt: "desc" }, take: 20, select: { id: true, fileName: true, createdAt: true, totalRows: true, importedRows: true, skippedRows: true } }),
  ]);
  return { totals: { contacts, eligible, ineligible, unknown, promoted, excluded }, batches };
}
