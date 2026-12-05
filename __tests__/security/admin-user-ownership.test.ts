/**
 * @jest-environment node
 *
 * Law 7 fix verification (AI-instruction audit 2026-12-05): the two internal
 * admin user-management entry points previously guarded a cross-agency lookup
 * with `agencyId: session.user.agencyId`, which is null for internal admins —
 * so they could never find the agency users they manage. The fix resolves the
 * caller's access scope (admin -> "all", superadmin -> "platform") and queries
 * by id with NO agency filter, failing closed on any narrower scope.
 *
 * These tests assert: (1) an authorised admin with agencyId = null now queries
 * WITHOUT an agency filter; (2) an unauthorised caller is rejected and nothing
 * is written; (3) a too-narrow scope fails closed.
 */

jest.mock("next-auth", () => ({ getServerSession: jest.fn() }));
jest.mock("@/lib/auth", () => ({ authOptions: {} }));
jest.mock("@/lib/session", () => ({ requireSession: jest.fn() }));
jest.mock("@/lib/agent-session", () => ({ hasSuperAdminPowers: jest.fn(() => false) }));
jest.mock("next/cache", () => ({ revalidatePath: jest.fn() }));
jest.mock("@/lib/security/access-scope", () => ({ getAccessScope: jest.fn() }));
jest.mock("@/lib/prisma", () => ({
  prisma: {
    user: { findFirst: jest.fn(), update: jest.fn() },
  },
}));

import { NextRequest } from "next/server";
import { PATCH } from "@/app/api/admin/users/route";
import { saveAgentFeeSettingsAction } from "@/app/actions/admin";
import { getServerSession } from "next-auth";
import { requireSession } from "@/lib/session";
import { getAccessScope } from "@/lib/security/access-scope";
import { prisma } from "@/lib/prisma";

const gss = getServerSession as jest.Mock;
const rs = requireSession as jest.Mock;
const scope = getAccessScope as jest.Mock;
const p = prisma as unknown as {
  user: { findFirst: jest.Mock; update: jest.Mock };
};

function patchReq(body: Record<string, unknown>) {
  return new NextRequest("http://local/api/admin/users", {
    method: "PATCH",
    body: JSON.stringify(body),
  });
}

// An internal admin: role "admin", agencyId = null (the case that used to break).
const ADMIN = { user: { id: "admin1", role: "admin", agencyId: null } };

beforeEach(() => {
  jest.clearAllMocks();
  p.user.findFirst.mockResolvedValue({ id: "agencyUser1" });
  p.user.update.mockResolvedValue({ id: "agencyUser1" });
});

describe("PATCH /api/admin/users — Law 7 cross-agency fix", () => {
  it("authorised admin (agencyId null) looks up the user WITHOUT an agency filter", async () => {
    gss.mockResolvedValue(ADMIN);
    scope.mockReturnValue({ kind: "all", userId: "admin1" });

    const res = await PATCH(patchReq({ userId: "agencyUser1", clientType: "standard", legacyFee: "0" }));
    expect(res.status).toBe(200);

    // The fix: the where no longer pins agencyId (which was null for this admin).
    expect(p.user.findFirst).toHaveBeenCalledTimes(1);
    expect(p.user.findFirst.mock.calls[0][0].where).toEqual({ id: "agencyUser1" });
    expect(p.user.update).toHaveBeenCalledTimes(1);
  });

  it("rejects a non-admin role and writes nothing", async () => {
    gss.mockResolvedValue({ user: { id: "neg1", role: "negotiator", agencyId: "a1" } });

    const res = await PATCH(patchReq({ userId: "u", clientType: "standard", legacyFee: "0" }));
    expect(res.status).toBe(403);
    expect(p.user.findFirst).not.toHaveBeenCalled();
    expect(p.user.update).not.toHaveBeenCalled();
  });

  it("fails closed when the resolved scope is narrower than all/platform", async () => {
    gss.mockResolvedValue(ADMIN); // passes the role gate
    scope.mockReturnValue({ kind: "agency", agencyIds: ["a1"] }); // but scope says agency-bound

    const res = await PATCH(patchReq({ userId: "u", clientType: "standard", legacyFee: "0" }));
    expect(res.status).toBe(403);
    expect(p.user.update).not.toHaveBeenCalled();
  });
});

describe("saveAgentFeeSettingsAction — Law 7 cross-agency fix", () => {
  it("authorised admin (agencyId null) updates by id without an agency filter", async () => {
    rs.mockResolvedValue(ADMIN);
    scope.mockReturnValue({ kind: "all", userId: "admin1" });

    await saveAgentFeeSettingsAction({ userId: "agencyUser1", clientType: "standard" as never, legacyFee: "0" });

    expect(p.user.findFirst).toHaveBeenCalledTimes(1);
    expect(p.user.findFirst.mock.calls[0][0].where).toEqual({ id: "agencyUser1" });
    expect(p.user.update).toHaveBeenCalledTimes(1);
  });

  it("throws for an unauthorised caller and writes nothing", async () => {
    rs.mockResolvedValue({ user: { id: "neg1", role: "negotiator", agencyId: "a1" } });

    await expect(
      saveAgentFeeSettingsAction({ userId: "u", clientType: "standard" as never, legacyFee: "0" })
    ).rejects.toThrow("Admin only");
    expect(p.user.update).not.toHaveBeenCalled();
  });
});
