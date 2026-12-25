/**
 * @jest-environment node
 *
 * Access control for the experimental "Future Glass". Two gates:
 *   • APPEARANCE eligibility — the EXACT three-account allowlist (ellis@,
 *     ellis+boardwalk@ and ellis+prog@) may see/use the switch and have the appearance applied.
 *   • PRIVILEGED TOOLING — the single PRIMARY account only (design-system
 *     approvals / alignment / dev workspaces). The two additional accounts get
 *     appearance eligibility ONLY, never privileged tooling.
 *
 * Both are enforced server-side on the RAW authenticated identity, default-deny,
 * un-overridable by admin/superadmin, and never granted via impersonation
 * ("view as") or agency switching. Ids are pinned via FUTUREGLASS_AUTHORIZED_USER_ID
 * (comma-separated) so the checks are deterministic, plus blocks covering the
 * email->id resolution paths.
 */

jest.mock("next-auth", () => ({ getServerSession: jest.fn() }));
jest.mock("@/lib/auth", () => ({ authOptions: {} }));
jest.mock("next/cache", () => ({ revalidatePath: jest.fn() }));
jest.mock("@/lib/prisma", () => ({
  prisma: { user: { findUnique: jest.fn(), findMany: jest.fn(), update: jest.fn() } },
}));

import { getServerSession } from "next-auth";
import { prisma } from "@/lib/prisma";
import {
  showFutureGlassTodo,
  isExperimentalAppearanceAuthorized,
  getExperimentalAppearanceState,
  resolveAuthorizedUserId,
  resolveAuthorizedUserIds,
  __resetAuthorizedUserIdCache,
} from "@/lib/agent/experimental-appearance";
import { setExperimentalAppearanceAction } from "@/app/actions/experimental-appearance";

const gss = getServerSession as jest.Mock;
const p = prisma as unknown as { user: { findUnique: jest.Mock; findMany: jest.Mock; update: jest.Mock } };

const ELLIS_ID = "ellis-immutable-id";          // primary (appearance + tooling)
const BOARDWALK_ID = "boardwalk-immutable-id";   // appearance only
const PROG_ID = "prog-immutable-id";
const raw = (id: string | null, role = "superadmin") =>
  id ? { user: { id, role, email: "x@y.z" } } : null;

beforeEach(() => {
  jest.clearAllMocks();
  __resetAuthorizedUserIdCache();
  // Pin all three ids (primary first) so the allowlist + primary resolve deterministically.
  process.env.FUTUREGLASS_AUTHORIZED_USER_ID = `${ELLIS_ID},${BOARDWALK_ID},${PROG_ID}`;
  p.user.findUnique.mockResolvedValue({ agentPreferences: {} });
  p.user.findMany.mockResolvedValue([{ id: ELLIS_ID }, { id: BOARDWALK_ID }, { id: PROG_ID }]);
  p.user.update.mockResolvedValue({ id: ELLIS_ID });
});

describe("isExperimentalAppearanceAuthorized — PRIVILEGED tooling gate (primary only)", () => {
  it("authorises the PRIMARY account", async () => {
    gss.mockResolvedValue(raw(ELLIS_ID));
    await expect(isExperimentalAppearanceAuthorized()).resolves.toBe(true);
  });

  it("DENIES the appearance-only (boardwalk) account — no developer tooling", async () => {
    gss.mockResolvedValue(raw(BOARDWALK_ID));
    await expect(isExperimentalAppearanceAuthorized()).resolves.toBe(false);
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

describe("getExperimentalAppearanceState — APPEARANCE gate (all three accounts)", () => {
  it("enabled for the PRIMARY account when opted in + not impersonating", async () => {
    gss.mockResolvedValue(raw(ELLIS_ID));
    p.user.findUnique.mockResolvedValue({ agentPreferences: { experimentalAppearance: true } });
    const s = await getExperimentalAppearanceState({ user: { id: ELLIS_ID } });
    expect(s).toMatchObject({ authorized: true, enabled: true });
  });

  it("enabled for the BOARDWALK account when opted in + not impersonating", async () => {
    gss.mockResolvedValue(raw(BOARDWALK_ID));
    p.user.findUnique.mockResolvedValue({ agentPreferences: { experimentalAppearance: true } });
    const s = await getExperimentalAppearanceState({ user: { id: BOARDWALK_ID } });
    expect(s).toMatchObject({ authorized: true, enabled: true });
  });

  it("authorised but NOT enabled when opt-in is absent/false", async () => {
    gss.mockResolvedValue(raw(ELLIS_ID));
    p.user.findUnique.mockResolvedValue({ agentPreferences: { experimentalAppearance: false } });
    const s = await getExperimentalAppearanceState({ user: { id: ELLIS_ID } });
    expect(s).toMatchObject({ authorized: true, enabled: false });
  });

  it("NOT enabled while an authorised account is impersonating someone (effective != real)", async () => {
    gss.mockResolvedValue(raw(ELLIS_ID));
    p.user.findUnique.mockResolvedValue({ agentPreferences: { experimentalAppearance: true } });
    const s = await getExperimentalAppearanceState({ user: { id: "some-other-agent" } });
    expect(s).toMatchObject({ authorized: true, enabled: false });
  });

  it("IMPERSONATION LEAK GUARD: another superadmin viewing-as an authorised account is denied", async () => {
    gss.mockResolvedValue(raw("other-superadmin", "superadmin"));
    p.user.findUnique.mockResolvedValue({ agentPreferences: { experimentalAppearance: true } });
    const s = await getExperimentalAppearanceState({ user: { id: ELLIS_ID } });
    expect(s).toMatchObject({ authorized: false, enabled: false });
  });

  it("denies a similar-but-unlisted identity", async () => {
    gss.mockResolvedValue(raw("ellis-lookalike-id"));
    const s = await getExperimentalAppearanceState({ user: { id: "ellis-lookalike-id" } });
    expect(s).toMatchObject({ authorized: false, enabled: false });
  });

  it("denies unauthenticated", async () => {
    gss.mockResolvedValue(null);
    const s = await getExperimentalAppearanceState(null);
    expect(s).toMatchObject({ authorized: false, enabled: false });
  });

  // FG_CORE_UNIVERSAL (shell + Hub universal cutover). The invariant: it is
  // identity-independent and NEVER grants `authorized` (dev tooling) or `enabled`
  // (other-page content) — so an ordinary, non-allowlisted user gets the Future
  // Glass core but NO developer tooling.
  it("coreUniversal is present + identity-independent in the deny branch (flag off by default)", async () => {
    gss.mockResolvedValue(raw("ordinary-user", "director"));
    const s = await getExperimentalAppearanceState({ user: { id: "ordinary-user" } });
    expect(s).toMatchObject({ authorized: false, enabled: false, coreUniversal: false });
  });

  it("FG_CORE_UNIVERSAL on: a non-allowlisted user gets coreUniversal WITHOUT authorized/enabled", async () => {
    const prev = process.env.FG_CORE_UNIVERSAL;
    process.env.FG_CORE_UNIVERSAL = "true";
    jest.resetModules();
    const nextAuth = require("next-auth") as { getServerSession: jest.Mock };
    nextAuth.getServerSession.mockResolvedValue(raw("ordinary-user", "director"));
    const mod = require("@/lib/agent/experimental-appearance") as typeof import("@/lib/agent/experimental-appearance");
    mod.__resetAuthorizedUserIdCache();
    const s = await mod.getExperimentalAppearanceState({ user: { id: "ordinary-user" } });
    expect(s).toMatchObject({ authorized: false, enabled: false, coreUniversal: true });
    if (prev === undefined) delete process.env.FG_CORE_UNIVERSAL; else process.env.FG_CORE_UNIVERSAL = prev;
    jest.resetModules();
  });
});

describe("setExperimentalAppearanceAction — write path (any allowlisted account, own id)", () => {
  it("the PRIMARY account can enable (merges, writes to its own id)", async () => {
    gss.mockResolvedValue(raw(ELLIS_ID));
    p.user.findUnique.mockResolvedValue({ agentPreferences: { theme: "aurora" } });
    const res = await setExperimentalAppearanceAction(true);
    expect(res).toEqual({ ok: true, enabled: true });
    expect(p.user.update).toHaveBeenCalledTimes(1);
    const call = p.user.update.mock.calls[0][0];
    expect(call.where).toEqual({ id: ELLIS_ID });
    expect(call.data.agentPreferences).toEqual({ theme: "aurora", experimentalAppearance: true });
  });

  it("the BOARDWALK account can enable its OWN preference (writes to the boardwalk id)", async () => {
    gss.mockResolvedValue(raw(BOARDWALK_ID));
    p.user.findUnique.mockResolvedValue({ agentPreferences: {} });
    const res = await setExperimentalAppearanceAction(true);
    expect(res).toEqual({ ok: true, enabled: true });
    expect(p.user.update.mock.calls[0][0].where).toEqual({ id: BOARDWALK_ID });
  });

  it("allows the progression account to switch its own appearance without tooling access", async () => {
    delete process.env.FUTUREGLASS_AUTHORIZED_USER_ID;
    gss.mockResolvedValue(raw(PROG_ID, "sales_progressor"));
    p.user.findUnique.mockResolvedValue({ agentPreferences: { experimentalAppearance: true } });
    await expect(getExperimentalAppearanceState({ user: { id: PROG_ID } })).resolves.toMatchObject({ authorized: true, enabled: true });
    p.user.findUnique.mockResolvedValueOnce({ id: ELLIS_ID });
    await expect(isExperimentalAppearanceAuthorized()).resolves.toBe(false);
    await expect(setExperimentalAppearanceAction(false)).resolves.toEqual({ ok: true, enabled: false });
    expect(p.user.update.mock.calls[0][0].where).toEqual({ id: PROG_ID });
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

describe("resolveAuthorizedUserId — PRIMARY email -> immutable id resolution", () => {
  it("resolves the primary from its unique email when no env override is set", async () => {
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

describe("resolveAuthorizedUserIds — APPEARANCE allowlist email -> id resolution", () => {
  it("resolves all three ids from the exact email allowlist when no env override is set", async () => {
    delete process.env.FUTUREGLASS_AUTHORIZED_USER_ID;
    __resetAuthorizedUserIdCache();
    p.user.findMany.mockResolvedValue([{ id: ELLIS_ID }, { id: BOARDWALK_ID }, { id: PROG_ID }]);
    const ids = await resolveAuthorizedUserIds();
    expect(ids.has(ELLIS_ID)).toBe(true);
    expect(ids.has(BOARDWALK_ID)).toBe(true);
    expect(ids.has(PROG_ID)).toBe(true);
    expect(ids.size).toBe(3);
    expect(p.user.findMany).toHaveBeenCalledWith({
      where: { email: { in: ["ellis@thesalesprogressor.co.uk", "ellis+boardwalk@thesalesprogressor.co.uk", "ellis+prog@thesalesprogressor.co.uk"] } },
      select: { id: true },
    });
  });

  it("does not cache a failed lookup permanently", async () => {
    delete process.env.FUTUREGLASS_AUTHORIZED_USER_ID;
    __resetAuthorizedUserIdCache();
    p.user.findMany.mockRejectedValueOnce(new Error("db blip"));
    await expect(resolveAuthorizedUserIds()).resolves.toEqual(new Set());
    p.user.findMany.mockResolvedValueOnce([{ id: ELLIS_ID }, { id: BOARDWALK_ID }, { id: PROG_ID }]);
    const ids = await resolveAuthorizedUserIds();
    expect(ids.size).toBe(3);
  });
});

it("To Do follows the core rollout and retains the original preview on rollback", () => {
  expect(showFutureGlassTodo({ enabled: false, coreUniversal: true })).toBe(true);
  expect(showFutureGlassTodo({ enabled: false, coreUniversal: false })).toBe(false);
  expect(showFutureGlassTodo({ enabled: true, coreUniversal: false })).toBe(true);
});
