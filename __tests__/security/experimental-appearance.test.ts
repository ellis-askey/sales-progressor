/**
 * @jest-environment node
 *
 * Access control for the experimental "Future Glass" appearance. The restriction
 * is: ONLY the single authorised account (resolved to its immutable user id) may
 * see/use the switch or have the appearance applied — enforced server-side on the
 * RAW authenticated identity, default-deny, un-overridable by admin/superadmin,
 * and never granted via impersonation ("view as") or agency switching.
 *
 * These tests pin the authorised id via FUTUREGLASS_AUTHORIZED_USER_ID so the
 * checks are deterministic, plus one block covering the email->id resolution path.
 */

jest.mock("next-auth", () => ({ getServerSession: jest.fn() }));
jest.mock("@/lib/auth", () => ({ authOptions: {} }));
jest.mock("next/cache", () => ({ revalidatePath: jest.fn() }));
jest.mock("@/lib/prisma", () => ({
  prisma: { user: { findUnique: jest.fn(), update: jest.fn() } },
}));

import { getServerSession } from "next-auth";
import { prisma } from "@/lib/prisma";
import {
  isExperimentalAppearanceAuthorized,
  getExperimentalAppearanceState,
  resolveAuthorizedUserId,
  __resetAuthorizedUserIdCache,
} from "@/lib/agent/experimental-appearance";
import { setExperimentalAppearanceAction } from "@/app/actions/experimental-appearance";

const gss = getServerSession as jest.Mock;
const p = prisma as unknown as { user: { findUnique: jest.Mock; update: jest.Mock } };

const ELLIS_ID = "ellis-immutable-id";
const raw = (id: string | null, role = "superadmin") =>
  id ? { user: { id, role, email: "x@y.z" } } : null;

beforeEach(() => {
  jest.clearAllMocks();
  __resetAuthorizedUserIdCache();
  process.env.FUTUREGLASS_AUTHORIZED_USER_ID = ELLIS_ID;
  p.user.findUnique.mockResolvedValue({ agentPreferences: {} });
  p.user.update.mockResolvedValue({ id: ELLIS_ID });
});

describe("isExperimentalAppearanceAuthorized — hard gate on the real identity", () => {
  it("authorises the single account (real id === authorised id)", async () => {
    gss.mockResolvedValue(raw(ELLIS_ID));
    await expect(isExperimentalAppearanceAuthorized()).resolves.toBe(true);
  });

  it("denies another superadmin (role does not override)", async () => {
    gss.mockResolvedValue(raw("other-superadmin", "superadmin"));
    await expect(isExperimentalAppearanceAuthorized()).resolves.toBe(false);
  });

  it("denies an admin", async () => {
    gss.mockResolvedValue(raw("some-admin", "admin"));
    await expect(isExperimentalAppearanceAuthorized()).resolves.toBe(false);
  });

  it("denies unauthenticated requests", async () => {
    gss.mockResolvedValue(null);
    await expect(isExperimentalAppearanceAuthorized()).resolves.toBe(false);
  });
});

describe("getExperimentalAppearanceState — authorised + enabled", () => {
  it("enabled when authorised, not impersonating, and opted in", async () => {
    gss.mockResolvedValue(raw(ELLIS_ID));
    p.user.findUnique.mockResolvedValue({ agentPreferences: { experimentalAppearance: true } });
    const s = await getExperimentalAppearanceState({ user: { id: ELLIS_ID } });
    expect(s).toEqual({ authorized: true, enabled: true });
  });

  it("authorised but NOT enabled when opt-in is absent/false", async () => {
    gss.mockResolvedValue(raw(ELLIS_ID));
    p.user.findUnique.mockResolvedValue({ agentPreferences: { experimentalAppearance: false } });
    const s = await getExperimentalAppearanceState({ user: { id: ELLIS_ID } });
    expect(s).toEqual({ authorized: true, enabled: false });
  });

  it("NOT enabled while the authorised account is impersonating someone (effective != real)", async () => {
    // Ellis (real) views-as another user -> effective session id is the target.
    gss.mockResolvedValue(raw(ELLIS_ID));
    p.user.findUnique.mockResolvedValue({ agentPreferences: { experimentalAppearance: true } });
    const s = await getExperimentalAppearanceState({ user: { id: "some-other-agent" } });
    expect(s).toEqual({ authorized: true, enabled: false });
  });

  it("IMPERSONATION LEAK GUARD: another superadmin viewing-as Ellis is denied", async () => {
    // Raw authenticated identity is the OTHER superadmin; the effective session
    // (post view-as) is Ellis. Gating on the effective id would leak the
    // appearance; gating on the raw id denies it.
    gss.mockResolvedValue(raw("other-superadmin", "superadmin"));
    p.user.findUnique.mockResolvedValue({ agentPreferences: { experimentalAppearance: true } });
    const s = await getExperimentalAppearanceState({ user: { id: ELLIS_ID } });
    expect(s).toEqual({ authorized: false, enabled: false });
  });

  it("denies unauthenticated", async () => {
    gss.mockResolvedValue(null);
    const s = await getExperimentalAppearanceState(null);
    expect(s).toEqual({ authorized: false, enabled: false });
  });
});

describe("setExperimentalAppearanceAction — write path is equally gated", () => {
  it("authorised account can enable (merges, writes to its own id)", async () => {
    gss.mockResolvedValue(raw(ELLIS_ID));
    p.user.findUnique.mockResolvedValue({ agentPreferences: { theme: "aurora" } });
    const res = await setExperimentalAppearanceAction(true);
    expect(res).toEqual({ ok: true, enabled: true });
    expect(p.user.update).toHaveBeenCalledTimes(1);
    const call = p.user.update.mock.calls[0][0];
    expect(call.where).toEqual({ id: ELLIS_ID });
    expect(call.data.agentPreferences).toEqual({ theme: "aurora", experimentalAppearance: true });
  });

  it("another superadmin is rejected and nothing is written", async () => {
    gss.mockResolvedValue(raw("other-superadmin", "superadmin"));
    const res = await setExperimentalAppearanceAction(true);
    expect(res.ok).toBe(false);
    expect(p.user.update).not.toHaveBeenCalled();
  });

  it("unauthenticated is rejected and nothing is written", async () => {
    gss.mockResolvedValue(null);
    const res = await setExperimentalAppearanceAction(true);
    expect(res.ok).toBe(false);
    expect(p.user.update).not.toHaveBeenCalled();
  });
});

describe("resolveAuthorizedUserId — email -> immutable id resolution path", () => {
  it("resolves from the unique email when no env override is set", async () => {
    delete process.env.FUTUREGLASS_AUTHORIZED_USER_ID;
    __resetAuthorizedUserIdCache();
    p.user.findUnique.mockResolvedValue({ id: ELLIS_ID });
    await expect(resolveAuthorizedUserId()).resolves.toBe(ELLIS_ID);
    expect(p.user.findUnique).toHaveBeenCalledWith({
      where: { email: "ellis@thesalesprogressor.co.uk" },
      select: { id: true },
    });
  });

  it("does not cache a failed lookup (null) permanently", async () => {
    delete process.env.FUTUREGLASS_AUTHORIZED_USER_ID;
    __resetAuthorizedUserIdCache();
    p.user.findUnique.mockRejectedValueOnce(new Error("db blip"));
    await expect(resolveAuthorizedUserId()).resolves.toBeNull();
    p.user.findUnique.mockResolvedValueOnce({ id: ELLIS_ID });
    await expect(resolveAuthorizedUserId()).resolves.toBe(ELLIS_ID);
  });
});
