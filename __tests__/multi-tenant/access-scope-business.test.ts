/**
 * @jest-environment node
 *
 * Progression-business access boundary (Phase 2a). Proves the primitive:
 *   1. getAccessScope derives the right scope per user type. A business OWNER (or a
 *      team member granted see-all) gets {kind:"business"}; a see-own member gets
 *      {kind:"assigned"}. agency/assigned roles unchanged.
 *   2. The scope->where helpers emit progressionBusinessId filters for a business
 *      scope; 'all' is scoped to TSP's own files (isolation); assigned/agency
 *      unchanged.
 *   3. canReadTransaction enforces the fixture isolation matrix - Sarah cannot
 *      read TSP files, another business's files, or a client's self-progressed
 *      files, and a TSP admin cannot read an external business's files, purely from
 *      the transaction tag (no UI involved).
 *
 * Fixture matrix mirrors docs/active/progression-businesses/00-spec.md.
 */
import type { Session } from "next-auth";
import type { UserRole } from "@prisma/client";
import {
  getAccessScope,
  scopeTransactionWhere,
  scopeOwnershipWhere,
  scopeChaseTaskWhere,
  scopeReminderLogWhere,
  canReadTransaction,
  TSP_ONLY_TX_WHERE,
  type AccessScope,
} from "@/lib/security/access-scope";

const HYBRID_ADMIN_EMAIL = "ellis@thesalesprogressor.co.uk"; // lib/security/hybrid-emails.ts

function makeSession(u: {
  id?: string;
  email?: string;
  role: UserRole;
  agencyId?: string;
  progressionBusinessId?: string | null;
  progressionBusinessRole?: "owner" | "progressor" | null;
  canViewAllFiles?: boolean;
}): Session {
  return {
    user: {
      id: u.id ?? "u_1",
      name: "Test User",
      email: u.email ?? "user@example.com",
      role: u.role,
      agencyId: u.agencyId ?? "",
      firmName: null,
      needsSignupCompletion: false,
      progressionBusinessId: u.progressionBusinessId ?? null,
      progressionBusinessRole: u.progressionBusinessRole ?? null,
      canViewAllFiles: u.canViewAllFiles ?? false,
    },
  } as Session;
}

describe("getAccessScope - derivation per user type", () => {
  it("admin gets {kind:'all'}; superadmin gets {kind:'platform'} (founder god scope)", () => {
    expect(getAccessScope(makeSession({ role: "admin" }))).toEqual({ kind: "all", userId: "u_1" });
    // Superadmin is the platform operator — sees EVERY file, incl. external
    // progression businesses walled off from "all" (god mode, 2026-10-19). userId
    // rides along so their everyday lists can be limited to files they work.
    expect(getAccessScope(makeSession({ role: "superadmin" }))).toEqual({ kind: "platform", userId: "u_1" });
  });

  it("a TSP progressor (sales_progressor, no business) gets {kind:'assigned'} - UNCHANGED", () => {
    const scope = getAccessScope(
      makeSession({ id: "u_tsp_prog", role: "sales_progressor", progressionBusinessId: null }),
    );
    expect(scope).toEqual({ kind: "assigned", userId: "u_tsp_prog" });
  });

  it("an external business OWNER gets the whole book {kind:'business'}", () => {
    const scope = getAccessScope(
      makeSession({ id: "u_sarah", role: "sales_progressor", progressionBusinessId: "biz_sarah", progressionBusinessRole: "owner" }),
    );
    expect(scope).toEqual({ kind: "business", businessId: "biz_sarah" });
  });

  it("an external business team member with see-all granted gets {kind:'business'}", () => {
    const scope = getAccessScope(
      makeSession({ id: "u_t", role: "sales_progressor", progressionBusinessId: "biz_sarah", progressionBusinessRole: "progressor", canViewAllFiles: true }),
    );
    expect(scope).toEqual({ kind: "business", businessId: "biz_sarah" });
  });

  it("an external business team member without see-all gets see-own {kind:'assigned'} (fail-closed)", () => {
    const scope = getAccessScope(
      makeSession({ id: "u_t", role: "sales_progressor", progressionBusinessId: "biz_sarah", progressionBusinessRole: "progressor", canViewAllFiles: false }),
    );
    expect(scope).toEqual({ kind: "assigned", userId: "u_t", businessId: "biz_sarah" });
  });

  it("director and negotiator get {kind:'agency'} - UNCHANGED", () => {
    expect(getAccessScope(makeSession({ role: "director", agencyId: "ag_donna" }))).toEqual({
      kind: "agency",
      agencyIds: ["ag_donna"],
    });
    expect(getAccessScope(makeSession({ role: "negotiator", agencyId: "ag_james" }))).toEqual({
      kind: "agency",
      agencyIds: ["ag_james"],
    });
  });

  it("platform operator ALWAYS wins: the hybrid founder email with a business id is {kind:'platform'}", () => {
    // Defensive ordering check - the founder (hybrid superadmin email) is
    // evaluated before the business branch, so they never get narrowed to a
    // business. HYBRID_ADMIN_EMAIL is also the hybrid SUPERADMIN email, so it
    // now resolves to the god platform scope.
    const scope = getAccessScope(
      makeSession({
        role: "sales_progressor",
        email: HYBRID_ADMIN_EMAIL,
        progressionBusinessId: "biz_sarah",
      }),
    );
    expect(scope).toEqual({ kind: "platform", userId: "u_1" });
  });
});

describe("scope -> where helpers", () => {
  const business: AccessScope = { kind: "business", businessId: "biz_sarah" };

  it("scopeTransactionWhere filters a business scope by progressionBusinessId (demo excluded)", () => {
    expect(scopeTransactionWhere(business)).toEqual({
      progressionBusinessId: "biz_sarah",
      isDemo: false,
    });
  });

  it("scopeTransactionWhere: TSP all and assigned are book-scoped, agency stays agency-scoped", () => {
    // TSP admin ('all') is now bounded to TSP's own files (null progressionBusinessId
    // or the seeded TSP business) so external businesses' files never leak onto a TSP
    // list. Assigned lists also enforce the TSP boundary.
    expect(scopeTransactionWhere({ kind: "all" })).toEqual({ isDemo: false, ...TSP_ONLY_TX_WHERE });
    expect(scopeTransactionWhere({ kind: "assigned", userId: "u_x" })).toEqual({
      assignedUserId: "u_x",
      isDemo: false,
      ...TSP_ONLY_TX_WHERE,
    });
    expect(scopeTransactionWhere({ kind: "agency", agencyIds: ["ag_x"] })).toEqual({
      agencyId: { in: ["ag_x"] },
    });
  });

  it("scopeTransactionWhere: an internal LIST (userId set) is limited to outsourced-to-TSP or assigned, so self-managed agency sales don't leak in", () => {
    // With a real session's userId, admin/founder lists drop self-managed agency
    // files (which also carry progressionBusinessId null) unless assigned to them.
    const where = scopeTransactionWhere({ kind: "all", userId: "u_admin" });
    expect(where).toEqual({
      isDemo: false,
      AND: [
        { OR: [{ progressionBusinessId: null }, { progressionBusiness: { isTsp: true } }] },
        { OR: [{ serviceType: "outsourced" }, { assignedUserId: "u_admin" }] },
      ],
    });
    // platform (founder) narrows identically.
    expect(scopeTransactionWhere({ kind: "platform", userId: "u_founder" })).toEqual({
      isDemo: false,
      AND: [
        { OR: [{ progressionBusinessId: null }, { progressionBusiness: { isTsp: true } }] },
        { OR: [{ serviceType: "outsourced" }, { assignedUserId: "u_founder" }] },
      ],
    });
    // A bare { kind:"all" } (internal see-all lookup, no userId) stays broad.
    expect(scopeTransactionWhere({ kind: "all" })).toEqual({ isDemo: false, ...TSP_ONLY_TX_WHERE });
  });

  it("scopeOwnershipWhere binds a business scope to the tx tag", () => {
    expect(scopeOwnershipWhere(business, "tx_1")).toEqual({
      id: "tx_1",
      progressionBusinessId: "biz_sarah",
    });
  });

  it("scopeChaseTaskWhere / scopeReminderLogWhere route through the tx tag", () => {
    expect(scopeChaseTaskWhere(business, "task_1")).toEqual({
      id: "task_1",
      transaction: { progressionBusinessId: "biz_sarah" },
    });
    expect(scopeReminderLogWhere(business, "log_1")).toEqual({
      id: "log_1",
      transaction: { progressionBusinessId: "biz_sarah" },
    });
  });

  it("'platform' (founder god scope): LISTS are TSP-only like 'all', SINGLE-FILE guards are god", () => {
    const god: AccessScope = { kind: "platform" };
    // Lists behave exactly like "all" — god does NOT flood the founder's personal
    // dashboard/chains/search with every agency's files (regression fix 2026-10-20).
    expect(scopeTransactionWhere(god)).toEqual({ isDemo: false, ...TSP_ONLY_TX_WHERE });
    // Single-file + related-model guards stay god: open ANY file by id (used when
    // drilling into a specific file from the Command Centre).
    expect(scopeOwnershipWhere(god, "tx_1")).toEqual({ id: "tx_1" });
    expect(scopeChaseTaskWhere(god, "task_1")).toEqual({ id: "task_1" });
    expect(scopeReminderLogWhere(god, "log_1")).toEqual({ id: "log_1" });
  });
});

describe("canReadTransaction - fixture isolation matrix", () => {
  // Only the fields canReadTransaction reads.
  const T1 = { agencyId: "ag_donna", assignedUserId: null, progressionBusinessId: null }; // Donna self
  const T2 = { agencyId: "ag_donna", assignedUserId: "u_sarah_owner", progressionBusinessId: "biz_sarah" }; // Donna->Sarah
  const T3 = { agencyId: "ag_donna", assignedUserId: "u_tsp_prog", progressionBusinessId: null, isDemo: false }; // Donna->TSP
  const T4 = { agencyId: "ag_james", assignedUserId: "u_sarah_prog2", progressionBusinessId: "biz_sarah" }; // James->Sarah
  const T5 = { agencyId: "ag_james", assignedUserId: null, progressionBusinessId: null }; // James self
  const T6 = { agencyId: "ag_unrelated", assignedUserId: "u_tsp_prog", progressionBusinessId: null, isDemo: false }; // Unrelated->TSP
  const T7 = { agencyId: "ag_other", assignedUserId: "u_other_prog", progressionBusinessId: "biz_other" }; // Other business
  const ALL = { T1, T2, T3, T4, T5, T6, T7 };

  const sarah: AccessScope = { kind: "business", businessId: "biz_sarah" };
  const other: AccessScope = { kind: "business", businessId: "biz_other" };
  const tspProg: AccessScope = { kind: "assigned", userId: "u_tsp_prog" };
  const tspAdmin: AccessScope = { kind: "all" };
  const donna: AccessScope = { kind: "agency", agencyIds: ["ag_donna"] };
  const james: AccessScope = { kind: "agency", agencyIds: ["ag_james"] };

  function readable(scope: AccessScope): string[] {
    return Object.entries(ALL)
      .filter(([, tx]) => canReadTransaction(scope, tx))
      .map(([k]) => k)
      .sort();
  }

  it("Sarah's business sees ONLY its own tagged files (T2, T4)", () => {
    expect(readable(sarah)).toEqual(["T2", "T4"]);
  });

  it("Sarah cannot read TSP files, another business, or a client's self-progressed file", () => {
    expect(canReadTransaction(sarah, T3)).toBe(false); // TSP
    expect(canReadTransaction(sarah, T6)).toBe(false); // TSP (unrelated agency)
    expect(canReadTransaction(sarah, T7)).toBe(false); // other business
    expect(canReadTransaction(sarah, T1)).toBe(false); // Donna self-progressed (client link grants nothing)
    expect(canReadTransaction(sarah, T5)).toBe(false); // James self-progressed
  });

  it("the other business sees only its own file (T7)", () => {
    expect(readable(other)).toEqual(["T7"]);
  });

  it("a TSP progressor sees only files assigned to them (T3, T6), not Sarah's or another business's", () => {
    expect(readable(tspProg)).toEqual(["T3", "T6"]);
  });

  it("a TSP admin sees only TSP's own files (null business), never an external business's", () => {
    // Isolation: T2/T4 (Sarah) and T7 (other business) are external -> hidden from TSP.
    // T1/T3/T5/T6 all have null progressionBusinessId (TSP) -> visible.
    expect(readable(tspAdmin)).toEqual(["T1", "T3", "T5", "T6"]);
    expect(canReadTransaction(tspAdmin, T2)).toBe(false); // Sarah's file
    expect(canReadTransaction(tspAdmin, T7)).toBe(false); // another business's file
  });

  it("the founder ('platform') reads EVERY file, including external businesses' (god mode)", () => {
    const god: AccessScope = { kind: "platform" };
    expect(readable(god)).toEqual(["T1", "T2", "T3", "T4", "T5", "T6", "T7"]);
    expect(canReadTransaction(god, T7)).toBe(true); // other business's file — walled from TSP, open to god
  });

  it("Donna (agency) sees all her agency's files incl. ones she handed out (T1, T2, T3), not James's or Sarah's other client", () => {
    expect(readable(donna)).toEqual(["T1", "T2", "T3"]);
    expect(canReadTransaction(donna, T4)).toBe(false); // Sarah's OTHER client (James)
  });

  it("James sees only his agency's files (T4, T5) - never Donna's", () => {
    expect(readable(james)).toEqual(["T4", "T5"]);
  });

  it("a business scope fails closed when the tx tag is not selected (undefined !== businessId)", () => {
    expect(canReadTransaction(sarah, { agencyId: "ag_donna", assignedUserId: null })).toBe(false);
  });
});
