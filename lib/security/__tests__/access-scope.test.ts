/**
 * @jest-environment node
 */

// Multi-tenant isolation guard (Law 7). These lock the core invariant the whole
// free-agency rollout depends on: an AGENCY-scoped caller can never produce an
// unscoped query, and can never read another agency's transaction. If someone
// later "simplifies" a helper into returning {} for an agency, this fails.

import type { Session } from "next-auth";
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

const AGENCY_A = "agency-a";
const AGENCY_B = "agency-b";
const agencyScope: AccessScope = { kind: "agency", agencyIds: [AGENCY_A] };
const assignedScope: AccessScope = { kind: "assigned", userId: "sp-user" };
const allScope: AccessScope = { kind: "all" };

function directorSession(agencyId: string): Session {
  return {
    user: { id: "u1", role: "director", agencyId, email: "dir@agency-a.co.uk" },
    expires: "2099-01-01",
  } as unknown as Session;
}

describe("getAccessScope", () => {
  test("a director resolves to their own single agency", () => {
    expect(getAccessScope(directorSession(AGENCY_A))).toEqual({ kind: "agency", agencyIds: [AGENCY_A] });
  });
});

describe("agency scope always restricts by agencyId (never unscoped)", () => {
  test("scopeTransactionWhere carries the agency filter", () => {
    expect(scopeTransactionWhere(agencyScope)).toEqual({ agencyId: { in: [AGENCY_A] } });
  });
  test("scopeOwnershipWhere carries id + agencyId", () => {
    expect(scopeOwnershipWhere(agencyScope, "tx1")).toEqual({ id: "tx1", agencyId: AGENCY_A });
  });
  test("chase-task + reminder-log guards restrict via the related transaction's agency", () => {
    expect(scopeChaseTaskWhere(agencyScope, "t1")).toEqual({ id: "t1", transaction: { agencyId: AGENCY_A } });
    expect(scopeReminderLogWhere(agencyScope, "r1")).toEqual({ id: "r1", transaction: { agencyId: AGENCY_A } });
  });
  test("none of the agency-scoped wheres are an empty object", () => {
    for (const w of [
      scopeTransactionWhere(agencyScope),
      scopeOwnershipWhere(agencyScope, "tx1"),
      scopeChaseTaskWhere(agencyScope, "t1"),
      scopeReminderLogWhere(agencyScope, "r1"),
    ]) {
      expect(Object.keys(w).length).toBeGreaterThan(0);
    }
  });
});

describe("internal staff never see demo files (agency users keep their own demo)", () => {
  test("all scope (founder/admin) excludes demo files and is scoped to TSP's own files", () => {
    expect(scopeTransactionWhere(allScope)).toEqual({ isDemo: false, ...TSP_ONLY_TX_WHERE });
  });
  test("assigned scope (internal progressor) excludes demo files", () => {
    expect(scopeTransactionWhere(assignedScope)).toEqual({ assignedUserId: "sp-user", isDemo: false, ...TSP_ONLY_TX_WHERE });
  });
  test("agency scope is NOT demo-filtered — an agency still sees the demo it created", () => {
    expect(scopeTransactionWhere(agencyScope)).toEqual({ agencyId: { in: [AGENCY_A] } });
  });
});

describe("canReadTransaction denies cross-agency", () => {
  test("agency A cannot read an agency B transaction", () => {
    expect(canReadTransaction(agencyScope, { agencyId: AGENCY_B, assignedUserId: null })).toBe(false);
  });
  test("agency A can read its own transaction", () => {
    expect(canReadTransaction(agencyScope, { agencyId: AGENCY_A, assignedUserId: null })).toBe(true);
  });
  test("an assigned SP user only reads files assigned to them", () => {
    expect(canReadTransaction(assignedScope, { agencyId: AGENCY_B, assignedUserId: "sp-user", isDemo: false, progressionBusinessId: null })).toBe(true);
    expect(canReadTransaction(assignedScope, { agencyId: AGENCY_B, assignedUserId: "someone-else" })).toBe(false);
  });
  test("admin (all) reads a TSP file (null business)", () => {
    expect(canReadTransaction(allScope, { agencyId: AGENCY_B, assignedUserId: null, progressionBusinessId: null })).toBe(true);
  });
  test("admin (all) cannot read an external-business file", () => {
    expect(canReadTransaction(allScope, { agencyId: AGENCY_B, assignedUserId: null, progressionBusinessId: "ext-biz" })).toBe(false);
  });
  test("admin (all) fails CLOSED when progressionBusinessId is not selected (undefined, not null)", () => {
    // A caller that forgets to select the field must be denied, never allowed.
    expect(canReadTransaction(allScope, { agencyId: AGENCY_B, assignedUserId: null })).toBe(false);
  });
});

describe("assigned business and demo boundaries", () => {
  const external = getAccessScope({
    ...directorSession(AGENCY_A),
    user: { ...directorSession(AGENCY_A).user, id: "sp-user", role: "sales_progressor", progressionBusinessId: "business-a" },
  } as Session);
  const owned = { agencyId: AGENCY_B, assignedUserId: "sp-user", isDemo: false, progressionBusinessId: "business-a" };

  test("uses the same external boundary for lists, direct reads and child records", () => {
    const where = { assignedUserId: "sp-user", isDemo: false, progressionBusinessId: "business-a" };
    expect(scopeTransactionWhere(external)).toEqual(where);
    expect(scopeOwnershipWhere(external, "sale")).toEqual({ id: "sale", ...where });
    expect(scopeChaseTaskWhere(external, "chase")).toEqual({ id: "chase", transaction: where });
    expect(scopeReminderLogWhere(external, "reminder")).toEqual({ id: "reminder", transaction: where });
  });

  test("allows the matching assignment across client agencies and denies stale or demo assignments", () => {
    expect(canReadTransaction(external, owned)).toBe(true);
    expect(canReadTransaction(external, { ...owned, assignedUserId: "another-user" })).toBe(false);
    expect(canReadTransaction(external, { ...owned, progressionBusinessId: "business-b" })).toBe(false);
    expect(canReadTransaction(external, { ...owned, progressionBusinessId: null })).toBe(false);
    expect(canReadTransaction(external, { ...owned, isDemo: true })).toBe(false);
    expect(canReadTransaction(external, { ...owned, isDemo: undefined })).toBe(false);
  });

  test("allows both representations of TSP but denies an external or demo assignment", () => {
    expect(canReadTransaction(assignedScope, { ...owned, progressionBusinessId: null })).toBe(true);
    expect(canReadTransaction(assignedScope, { ...owned, progressionBusinessId: "tsp", progressionBusiness: { isTsp: true } })).toBe(true);
    expect(canReadTransaction(assignedScope, owned)).toBe(false);
    expect(canReadTransaction(assignedScope, { ...owned, progressionBusinessId: null, isDemo: true })).toBe(false);
  });
});
