/**
 * Business OS Batch 3A — research intake: DB-free evidence.
 * CSV parsing (RFC-4180 shapes), normalisation, branch-aware identity,
 * PECR entity screening (unknown stays unknown), and template integrity.
 */
import {
  parseCsv,
  parseResearchFile,
  normaliseEntityType,
  identityKeys,
  screenRow,
  researchCsvTemplate,
  contentHashOf,
  RESEARCH_CSV_COLUMNS,
  type ScreeningContext,
  type ResearchRow,
} from "@/lib/command/research-intake";

const emptyCtx = (): ScreeningContext => ({
  existingResearchByEmail: new Map(),
  existingResearchByNameKey: new Map(),
  prospectByEmail: new Map(),
  customerEmailToAgencyId: new Map(),
});

const row = (over: Partial<ResearchRow>): ResearchRow => ({
  rowIndex: 1, agencyName: "Testing Estates", branch: null, legalName: null,
  entityType: "ltd", website: null, email: "hello@testing-estates.example",
  contactName: null, contactRole: null, phone: null, address: null, town: null,
  postcode: "LE16 7PA", sourceName: "test", sourceUrl: null, researchedAt: null,
  eligibilityEvidence: null, verificationStatus: "verified", ...over,
});

describe("CSV parsing", () => {
  it("handles quoted fields, embedded commas/quotes and CRLF", () => {
    const rows = parseCsv('a,"b, with comma","he said ""hi"""\r\nnext,row,3');
    expect(rows).toEqual([["a", "b, with comma", 'he said "hi"'], ["next", "row", "3"]]);
  });

  it("the template parses against its own column contract", () => {
    const parsed = parseResearchFile(researchCsvTemplate());
    expect(parsed.errors).toHaveLength(0);
    expect(parsed.rows).toHaveLength(1);
    expect(parsed.rows[0].entityType).toBe("ltd");
    expect(parsed.rows[0].verificationStatus).toBe("verified");
    // Header contract is exactly the documented column set.
    expect(researchCsvTemplate().split("\n")[0]).toBe(RESEARCH_CSV_COLUMNS.join(","));
  });

  it("rejects rows without agency_name and invalid emails/dates with row-level errors", () => {
    const text = [
      RESEARCH_CSV_COLUMNS.join(","),
      ",,,,,,,,,,,,,,,,", // no agency_name
      "Good Agency,,,ltd,,not-an-email,,,,,,,,,,,verified",
      "Date Agency,,,ltd,,ok@x.co,,,,,,,,,not-a-date,,verified",
    ].join("\n");
    const { rows, errors } = parseResearchFile(text);
    expect(rows).toHaveLength(0);
    expect(errors.map((e) => e.rowIndex)).toEqual([1, 2, 3]);
  });

  it("content hash is CRLF-normalised (same file from Windows/Mac is the same import)", () => {
    expect(contentHashOf("a,b\r\nc,d")).toBe(contentHashOf("a,b\nc,d"));
  });
});

describe("normalisation + identity", () => {
  it("maps entity spellings and leaves the rest unknown", () => {
    expect(normaliseEntityType("Limited")).toBe("ltd");
    expect(normaliseEntityType("LLP")).toBe("llp");
    expect(normaliseEntityType("Sole Trader")).toBe("sole_trader");
    expect(normaliseEntityType("partnership")).toBe("partnership");
    expect(normaliseEntityType("charity")).toBe("unknown");
    expect(normaliseEntityType(null)).toBe("unknown");
  });

  it("two branches of the same brand are DIFFERENT identities", () => {
    const a = identityKeys({ agencyName: "Hunters Estate Agents", branch: "Leicester", postcode: "LE1 1AA", email: null });
    const b = identityKeys({ agencyName: "Hunters Estate Agents", branch: "Market Harborough", postcode: "LE16 7PA", email: null });
    expect(a.nameKey).not.toBe(b.nameKey);
  });
});

describe("screening — unknown is never upgraded, protections hard-block", () => {
  it("verified ltd/llp with an email is eligible", () => {
    expect(screenRow(row({}), emptyCtx(), new Map()).eligibility).toBe("eligible");
    expect(screenRow(row({ entityType: "llp" }), emptyCtx(), new Map()).eligibility).toBe("eligible");
  });

  it("sole traders / partnerships are ineligible (individual subscribers)", () => {
    const r = screenRow(row({ entityType: "sole_trader" }), emptyCtx(), new Map());
    expect(r.eligibility).toBe("ineligible");
    expect(r.eligibilityReason).toMatch(/individual subscriber/);
  });

  it("unknown or UNVERIFIED entity type stays unknown — never auto-approved", () => {
    expect(screenRow(row({ entityType: "unknown" }), emptyCtx(), new Map()).eligibility).toBe("unknown");
    expect(screenRow(row({ verificationStatus: "unverified" }), emptyCtx(), new Map()).eligibility).toBe("unknown");
    expect(screenRow(row({ email: null }), emptyCtx(), new Map()).eligibility).toBe("unknown");
  });

  it("existing customers are excluded outright", () => {
    const ctx = emptyCtx();
    ctx.customerEmailToAgencyId.set("hello@testing-estates.example", "agency-1");
    const r = screenRow(row({}), ctx, new Map());
    expect(r.status).toBe("excluded");
    expect(r.eligibility).toBe("ineligible");
    expect(r.matchedAgencyId).toBe("agency-1");
  });

  it("a converted prospect match is treated as a customer", () => {
    const ctx = emptyCtx();
    ctx.prospectByEmail.set("hello@testing-estates.example", { id: "p1", archived: true, suppressed: null, convertedAgencyId: "agency-9" });
    const r = screenRow(row({}), ctx, new Map());
    expect(r.status).toBe("excluded");
    expect(r.matchedAgencyId).toBe("agency-9");
  });

  it("suppression is permanent: research can never clear an opt-out", () => {
    const ctx = emptyCtx();
    ctx.prospectByEmail.set("hello@testing-estates.example", { id: "p1", archived: true, suppressed: "opted_out", convertedAgencyId: null });
    const r = screenRow(row({}), ctx, new Map());
    expect(r.eligibility).toBe("ineligible");
    expect(r.suppressedReason).toBe("opted_out");
    expect(r.status).toBe("researched"); // kept, for screening — but never sendable
  });

  it("in-file duplicates collapse to the first row; existing research is excluded", () => {
    const seen = new Map<string, number>();
    const first = screenRow(row({ rowIndex: 1 }), emptyCtx(), seen);
    const second = screenRow(row({ rowIndex: 2 }), emptyCtx(), seen);
    expect(first.eligibility).toBe("eligible");
    expect(second.duplicateInFileOfRow).toBe(1);

    const ctx = emptyCtx();
    ctx.existingResearchByEmail.set("hello@testing-estates.example", "rc-1");
    const r = screenRow(row({}), ctx, new Map());
    expect(r.status).toBe("excluded");
    expect(r.duplicateOfId).toBe("rc-1");
  });
});
