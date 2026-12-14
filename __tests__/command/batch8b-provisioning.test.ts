/**
 * @jest-environment node
 *
 * Business OS Batch 8B — administrative customer account creation.
 *
 * Covers: duplicate org detection (hard identical-name refusal + the explicit
 * duplicateOk confirm path for similar names), existing-user refusal, input
 * validation, invitation issue through the REAL mintClientSetupLink machinery
 * (7-day verificationToken, no plaintext password anywhere — enforced
 * statically too), reissue invalidating the old token, lifecycle derivation
 * including the operational threshold, prospect-attribution parity with
 * convertProspectAction, superadmin gating + admin audit on every action, and
 * the honest surface when the invitation email fails to send. Mocked prisma +
 * mocked email send only — nothing real is written or sent.
 */
import fs from "fs";
import path from "path";

jest.mock("@/lib/prisma", () => ({
  prisma: {
    user: { findFirst: jest.fn() },
    verificationToken: { deleteMany: jest.fn(), create: jest.fn(), findFirst: jest.fn() },
  },
}));
jest.mock("@/lib/command/prisma", () => ({
  commandDb: {
    agency: { findMany: jest.fn(), findUnique: jest.fn() },
    progressionBusiness: { findMany: jest.fn(), findUnique: jest.fn() },
    prospect: { findUnique: jest.fn(), update: jest.fn() },
    prospectActivity: { create: jest.fn() },
    propertyTransaction: { count: jest.fn() },
  },
}));
jest.mock("@/lib/auth/create-director-with-agency", () => ({ createDirectorWithAgency: jest.fn() }));
jest.mock("@/lib/auth/create-progression-business-with-owner", () => ({ createProgressionBusinessWithOwner: jest.fn() }));
jest.mock("@/lib/email/agent-log", () => ({ sendAgentEmail: jest.fn() }));
jest.mock("@/lib/prospects/flow-ops", () => ({ haltActiveFlows: jest.fn() }));
// Action-layer deps.
jest.mock("next-auth", () => ({ getServerSession: jest.fn() }));
jest.mock("@/lib/auth", () => ({ authOptions: {} }));
jest.mock("@/lib/agent-session", () => ({ hasSuperAdminPowers: jest.fn() }));
jest.mock("next/navigation", () => ({
  redirect: jest.fn(() => {
    throw new Error("REDIRECT");
  }),
}));
jest.mock("next/cache", () => ({ revalidatePath: jest.fn() }));
jest.mock("@/lib/command/audit/write", () => ({ recordAdminActionSafe: jest.fn() }));
// The prospects action module is heavy (anthropic, research, send pipeline) and
// convertProspectAction is reused as-is — mock the module boundary.
jest.mock("@/app/actions/prospects", () => ({ convertProspectAction: jest.fn() }));

import {
  deriveCustomerLifecycle,
  provisionCustomerAccount,
  reissueCustomerInvitation,
  getProvisioningPreview,
  getCustomerLifecycle,
} from "@/lib/command/customer-provisioning";
import {
  createCustomerAccountAction,
  reissueInvitationAction,
} from "@/app/actions/customer-provisioning";

/* eslint-disable @typescript-eslint/no-require-imports */
const { prisma } = require("@/lib/prisma");
const { commandDb } = require("@/lib/command/prisma");
const { createDirectorWithAgency } = require("@/lib/auth/create-director-with-agency");
const { createProgressionBusinessWithOwner } = require("@/lib/auth/create-progression-business-with-owner");
const { sendAgentEmail } = require("@/lib/email/agent-log");
const { haltActiveFlows } = require("@/lib/prospects/flow-ops");
const { getServerSession } = require("next-auth");
const { hasSuperAdminPowers } = require("@/lib/agent-session");
const { recordAdminActionSafe } = require("@/lib/command/audit/write");
const { convertProspectAction } = require("@/app/actions/prospects");
/* eslint-enable @typescript-eslint/no-require-imports */

const ROOT = process.cwd();
const DAY = 86_400_000;

const baseArgs = {
  kind: "agency" as const,
  orgName: "Harborview Estates",
  directorName: "Dana Marsh",
  directorEmail: "dana@harborview.example",
  actorUserId: "admin1",
};

let lastTokenCreate: { identifier: string; token: string; expires: Date } | null = null;

beforeEach(() => {
  jest.clearAllMocks();
  lastTokenCreate = null;
  process.env.NEXTAUTH_URL = "http://localhost:3100";

  // Empty-world defaults — tests override only what they need.
  prisma.user.findFirst.mockResolvedValue(null);
  prisma.verificationToken.deleteMany.mockResolvedValue({ count: 0 });
  prisma.verificationToken.create.mockImplementation(async ({ data }: { data: { identifier: string; token: string; expires: Date } }) => {
    lastTokenCreate = data;
    return data;
  });
  prisma.verificationToken.findFirst.mockImplementation(async () =>
    lastTokenCreate ? { expires: lastTokenCreate.expires } : null,
  );
  commandDb.agency.findMany.mockResolvedValue([]);
  commandDb.agency.findUnique.mockResolvedValue(null);
  commandDb.progressionBusiness.findMany.mockResolvedValue([]);
  commandDb.progressionBusiness.findUnique.mockResolvedValue(null);
  commandDb.prospect.findUnique.mockResolvedValue(null);
  commandDb.prospect.update.mockResolvedValue({});
  commandDb.prospectActivity.create.mockResolvedValue({});
  commandDb.propertyTransaction.count.mockResolvedValue(0);
  createDirectorWithAgency.mockResolvedValue({ userId: "u1", agencyId: "ag1" });
  createProgressionBusinessWithOwner.mockResolvedValue({ userId: "u2", businessId: "biz1" });
  sendAgentEmail.mockResolvedValue({});
  haltActiveFlows.mockResolvedValue(undefined);
  getServerSession.mockResolvedValue({ user: { id: "admin1", email: "boss@tsp.example" } });
  hasSuperAdminPowers.mockReturnValue(true);
  recordAdminActionSafe.mockResolvedValue(undefined);
  convertProspectAction.mockResolvedValue({ ok: true });
});

// ─── Lifecycle derivation ─────────────────────────────────────────────────────

describe("deriveCustomerLifecycle", () => {
  const future = new Date(Date.now() + 3 * DAY);
  const past = new Date(Date.now() - DAY);

  it("derives every state, including the operational threshold (first transaction)", () => {
    expect(deriveCustomerLifecycle({ hasPassword: false, invitationExpiresAt: null, meaningfulActivityCount: 0 })).toBe("provisioned");
    expect(deriveCustomerLifecycle({ hasPassword: false, invitationExpiresAt: future, meaningfulActivityCount: 0 })).toBe("invitation_pending");
    expect(deriveCustomerLifecycle({ hasPassword: false, invitationExpiresAt: past, meaningfulActivityCount: 0 })).toBe("invitation_expired");
    expect(deriveCustomerLifecycle({ hasPassword: true, invitationExpiresAt: null, meaningfulActivityCount: 0 })).toBe("activated");
    expect(deriveCustomerLifecycle({ hasPassword: true, invitationExpiresAt: null, meaningfulActivityCount: 1 })).toBe("operational");
    // Activity alone never makes an account operational — the holder must be in.
    expect(deriveCustomerLifecycle({ hasPassword: false, invitationExpiresAt: future, meaningfulActivityCount: 5 })).toBe("invitation_pending");
  });

  it("getCustomerLifecycle reads the real rows (activated holder + first sale = operational)", async () => {
    commandDb.agency.findUnique.mockResolvedValue({ name: "Harborview Estates" });
    prisma.user.findFirst.mockResolvedValue({ id: "u1", name: "Dana Marsh", email: "dana@harborview.example", password: "$2a$12$hash" });
    commandDb.propertyTransaction.count.mockResolvedValue(2);
    const d = await getCustomerLifecycle("agency", "ag1");
    expect(d?.lifecycle).toBe("operational");
    expect(d?.transactions).toBe(2);
    expect(commandDb.propertyTransaction.count).toHaveBeenCalledWith({ where: { agencyId: "ag1" } });
  });
});

// ─── Validation + duplicate detection ────────────────────────────────────────

describe("provisionCustomerAccount — validation and duplicates", () => {
  it("refuses an invalid email and empty names without creating anything", async () => {
    const bad1 = await provisionCustomerAccount({ ...baseArgs, directorEmail: "not-an-email" });
    expect(bad1).toMatchObject({ ok: false, error: "Please enter a valid email address." });
    const bad2 = await provisionCustomerAccount({ ...baseArgs, orgName: "   " });
    expect(bad2.ok).toBe(false);
    const bad3 = await provisionCustomerAccount({ ...baseArgs, directorName: "" });
    expect(bad3.ok).toBe(false);
    expect(createDirectorWithAgency).not.toHaveBeenCalled();
    expect(prisma.verificationToken.create).not.toHaveBeenCalled();
  });

  it("refuses when a user already exists for the email (case-insensitive), naming the conflict", async () => {
    prisma.user.findFirst.mockResolvedValue({ id: "uX", agencyId: "agOther", progressionBusinessId: null });
    const res = await provisionCustomerAccount({ ...baseArgs, directorEmail: "DANA@Harborview.example" });
    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.conflict).toBe("user_email");
      expect(res.error).toContain("dana@harborview.example");
      expect(res.error).toContain("agency account");
    }
    // The lookup itself is case-insensitive.
    expect(prisma.user.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({ where: { email: { equals: "dana@harborview.example", mode: "insensitive" } } }),
    );
    expect(createDirectorWithAgency).not.toHaveBeenCalled();
  });

  it("hard-refuses an identical (normalised) org name even with duplicateOk", async () => {
    commandDb.agency.findMany.mockResolvedValue([{ name: "Harborview Estates Ltd" }]);
    const res = await provisionCustomerAccount({ ...baseArgs, duplicateOk: true });
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.conflict).toBe("org_name");
    expect(createDirectorWithAgency).not.toHaveBeenCalled();
  });

  it("similar (not identical) name requires the explicit duplicateOk confirm", async () => {
    commandDb.agency.findMany.mockResolvedValue([{ name: "Harborview Estates Kingston" }]);

    const refused = await provisionCustomerAccount(baseArgs);
    expect(refused.ok).toBe(false);
    if (!refused.ok) {
      expect(refused.needsDuplicateConfirm).toBe(true);
      expect(refused.similarNames).toEqual([{ kind: "agency", name: "Harborview Estates Kingston" }]);
    }
    expect(createDirectorWithAgency).not.toHaveBeenCalled();

    const confirmed = await provisionCustomerAccount({ ...baseArgs, duplicateOk: true });
    expect(confirmed.ok).toBe(true);
    expect(createDirectorWithAgency).toHaveBeenCalledTimes(1);
  });

  it("preview reports the same conflicts for the pre-submit check", async () => {
    commandDb.progressionBusiness.findMany.mockResolvedValue([{ name: "Harborview Estates Progression" }]);
    const p = await getProvisioningPreview({ orgName: "Harborview Estates", directorEmail: "dana@harborview.example" });
    expect(p.canCreate).toBe(true);
    expect(p.needsDuplicateConfirm).toBe(true);
    expect(p.similarNames).toEqual([{ kind: "business", name: "Harborview Estates Progression" }]);
  });
});

// ─── Creation + invitation ───────────────────────────────────────────────────

describe("provisionCustomerAccount — creation and invitation", () => {
  it("creates via the existing creator with NO password and issues a 7-day set-password invitation", async () => {
    const res = await provisionCustomerAccount(baseArgs);
    expect(res.ok).toBe(true);

    // Reuses createDirectorWithAgency; password is never supplied, so the
    // holder's User.password is null (unusable for sign-in).
    expect(createDirectorWithAgency).toHaveBeenCalledTimes(1);
    const createArgs = createDirectorWithAgency.mock.calls[0][0];
    expect(createArgs.password).toBeUndefined();
    expect(createArgs.role).toBe("director");
    expect(createArgs.agencyName).toBe("Harborview Estates");
    expect(createArgs.attribution).toEqual({ source: "command_centre" });

    // Real mintClientSetupLink machinery: a verificationToken with ~7-day expiry.
    expect(prisma.verificationToken.create).toHaveBeenCalledTimes(1);
    expect(lastTokenCreate?.identifier).toBe("dana@harborview.example");
    expect(lastTokenCreate?.token).toMatch(/^[0-9a-f]{64}$/);
    const ttl = (lastTokenCreate!.expires.getTime() - Date.now()) / DAY;
    expect(ttl).toBeGreaterThan(6.9);
    expect(ttl).toBeLessThan(7.1);

    // The invitation email goes through the existing builder + logged send path
    // and carries the real set-password link.
    expect(sendAgentEmail).toHaveBeenCalledTimes(1);
    const mail = sendAgentEmail.mock.calls[0][0];
    expect(mail.kind).toBe("customer_account_setup");
    expect(mail.to).toBe("dana@harborview.example");
    expect(mail.text).toContain(`/reset-password?token=${lastTokenCreate!.token}`);

    if (res.ok) {
      expect(res.lifecycle).toBe("invitation_pending");
      expect(res.invitation.emailSent).toBe(true);
      expect(res.invitation.sendError).toBeNull();
      expect(res.invitation.expiresAt).toEqual(lastTokenCreate!.expires);
    }
  });

  it("business kind uses the business creator (owner, no password, no terms claimed)", async () => {
    const res = await provisionCustomerAccount({ ...baseArgs, kind: "business", orgName: "Marsh Progression Co" });
    expect(res.ok).toBe(true);
    expect(createProgressionBusinessWithOwner).toHaveBeenCalledTimes(1);
    const args = createProgressionBusinessWithOwner.mock.calls[0][0];
    expect(args.password).toBeUndefined();
    expect(args.termsVersion).toBeUndefined();
    expect(args.businessName).toBe("Marsh Progression Co");
    expect(createDirectorWithAgency).not.toHaveBeenCalled();
  });

  it("surfaces a failed invitation email honestly: still invitation_pending, with the send error", async () => {
    sendAgentEmail.mockRejectedValue(new Error("SendGrid 401: no key"));
    const res = await provisionCustomerAccount(baseArgs);
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.invitation.emailSent).toBe(false);
      expect(res.invitation.sendError).toContain("SendGrid 401");
      // The live token still exists, so the lifecycle is honestly pending.
      expect(res.lifecycle).toBe("invitation_pending");
    }
  });
});

// ─── Reissue ─────────────────────────────────────────────────────────────────

describe("reissueCustomerInvitation", () => {
  it("mints a new token and invalidates the old one (delete before create)", async () => {
    commandDb.agency.findUnique.mockResolvedValue({ name: "Harborview Estates" });
    prisma.user.findFirst.mockResolvedValue({ id: "u1", name: "Dana Marsh", email: "dana@harborview.example", password: null });

    const res = await reissueCustomerInvitation({ kind: "agency", orgId: "ag1" });
    expect(res.ok).toBe(true);

    expect(prisma.verificationToken.deleteMany).toHaveBeenCalledWith({ where: { identifier: "dana@harborview.example" } });
    expect(prisma.verificationToken.create).toHaveBeenCalledTimes(1);
    // The old link dies BEFORE the new one is minted.
    const delOrder = prisma.verificationToken.deleteMany.mock.invocationCallOrder[0];
    const createOrder = prisma.verificationToken.create.mock.invocationCallOrder[0];
    expect(delOrder).toBeLessThan(createOrder);
    expect(sendAgentEmail).toHaveBeenCalledTimes(1);
  });

  it("refuses once the holder has set a password", async () => {
    commandDb.agency.findUnique.mockResolvedValue({ name: "Harborview Estates" });
    prisma.user.findFirst.mockResolvedValue({ id: "u1", name: "Dana Marsh", email: "dana@harborview.example", password: "$2a$12$hash" });
    const res = await reissueCustomerInvitation({ kind: "agency", orgId: "ag1" });
    expect(res).toEqual({ ok: false, error: "They've already set up their account." });
    expect(prisma.verificationToken.create).not.toHaveBeenCalled();
  });
});

// ─── Prospect attribution ────────────────────────────────────────────────────

describe("prospect attribution", () => {
  it("agency kind: the action layer reuses convertProspectAction (exact shipped semantics)", async () => {
    commandDb.prospect.findUnique.mockResolvedValue({ id: "p1", source: "cold", agencyName: "Harborview Estates", convertedAgencyId: null });
    const res = await createCustomerAccountAction({ ...baseArgs, prospectId: "p1" });
    expect(res.ok).toBe(true);
    expect(convertProspectAction).toHaveBeenCalledWith("p1", "ag1");
    // The agency is stamped with the same first-touch source convert would use.
    expect(createDirectorWithAgency.mock.calls[0][0].attribution).toEqual({ source: "prospect:cold" });
    // The service itself must not double-write the prospect for the agency kind.
    expect(commandDb.prospect.update).not.toHaveBeenCalled();
  });

  it("business kind: mirrors convertProspectAction's converted fields (minus the Agency-typed link)", async () => {
    commandDb.prospect.findUnique.mockResolvedValue({ id: "p1", source: "cold", agencyName: "Marsh Progression Co", convertedAgencyId: null });
    const res = await provisionCustomerAccount({ ...baseArgs, kind: "business", orgName: "Marsh Progression Co", prospectId: "p1" });
    expect(res.ok).toBe(true);

    // Parity with convertProspectAction's prospect.update data — read the
    // shipped source so drift there fails THIS test rather than silently forking.
    const prospectsSrc = fs.readFileSync(path.join(ROOT, "app", "actions", "prospects.ts"), "utf8");
    expect(prospectsSrc).toContain(
      'data: { convertedAgencyId: agencyId, convertedAt: new Date(), status: "active", lostAt: null, lostReason: null, nextFollowUpAt: null, archivedAt: null }',
    );

    expect(commandDb.prospect.update).toHaveBeenCalledWith({
      where: { id: "p1" },
      data: { convertedAt: expect.any(Date), status: "active", lostAt: null, lostReason: null, nextFollowUpAt: null, archivedAt: null },
    });
    expect(haltActiveFlows).toHaveBeenCalledWith("p1", "converted");
    const activity = commandDb.prospectActivity.create.mock.calls[0][0].data;
    expect(activity.type).toBe("converted");
    expect(activity.metadata).toMatchObject({ progressionBusinessId: "biz1" });
  });

  it("refuses an already-converted prospect for the agency kind", async () => {
    commandDb.prospect.findUnique.mockResolvedValue({ id: "p1", source: "cold", agencyName: "X", convertedAgencyId: "agOther" });
    const res = await provisionCustomerAccount({ ...baseArgs, prospectId: "p1" });
    expect(res.ok).toBe(false);
    expect(createDirectorWithAgency).not.toHaveBeenCalled();
  });

  it("creation alone never claims activation or revenue: no billing writes, lifecycle stays pending", async () => {
    commandDb.prospect.findUnique.mockResolvedValue({ id: "p1", source: "cold", agencyName: "Harborview Estates", convertedAgencyId: null });
    const res = await createCustomerAccountAction({ ...baseArgs, prospectId: "p1" });
    expect(res.ok).toBe(true);
    if (res.ok) expect(res.lifecycle).toBe("invitation_pending");
    // Nothing in this module touches Stripe/billing — static check below too.
    const src = fs.readFileSync(path.join(ROOT, "lib", "command", "customer-provisioning.ts"), "utf8");
    expect(src).not.toMatch(/stripe/i);
  });
});

// ─── Action gating + audit ───────────────────────────────────────────────────

describe("actions — superadmin gating and audit", () => {
  it("redirects a non-superadmin away", async () => {
    hasSuperAdminPowers.mockReturnValue(false);
    await expect(createCustomerAccountAction(baseArgs)).rejects.toThrow("REDIRECT");
    expect(createDirectorWithAgency).not.toHaveBeenCalled();
  });

  it("audits a successful creation with the invitation facts", async () => {
    const res = await createCustomerAccountAction(baseArgs);
    expect(res.ok).toBe(true);
    expect(recordAdminActionSafe).toHaveBeenCalledTimes(1);
    const audit = recordAdminActionSafe.mock.calls[0][0];
    expect(audit.adminUserId).toBe("admin1");
    expect(audit.action).toBe("command.customer_account.create");
    expect(audit.targetType).toBe("agency");
    expect(audit.targetId).toBe("ag1");
    expect(audit.afterValue).toMatchObject({
      accountHolderEmail: "dana@harborview.example",
      invitationEmailSent: true,
      prospectId: null,
    });
  });

  it("does not audit a refused creation, and surfaces a failed prospect link as a warning", async () => {
    prisma.user.findFirst.mockResolvedValue({ id: "uX", agencyId: "agOther", progressionBusinessId: null });
    const refused = await createCustomerAccountAction(baseArgs);
    expect(refused.ok).toBe(false);
    expect(recordAdminActionSafe).not.toHaveBeenCalled();

    jest.clearAllMocks();
    getServerSession.mockResolvedValue({ user: { id: "admin1" } });
    hasSuperAdminPowers.mockReturnValue(true);
    prisma.user.findFirst.mockResolvedValue(null);
    createDirectorWithAgency.mockResolvedValue({ userId: "u1", agencyId: "ag1" });
    sendAgentEmail.mockResolvedValue({});
    prisma.verificationToken.deleteMany.mockResolvedValue({ count: 0 });
    prisma.verificationToken.create.mockImplementation(async ({ data }: { data: { expires: Date } }) => data);
    prisma.verificationToken.findFirst.mockResolvedValue({ expires: new Date(Date.now() + 7 * DAY) });
    commandDb.agency.findMany.mockResolvedValue([]);
    commandDb.progressionBusiness.findMany.mockResolvedValue([]);
    commandDb.prospect.findUnique.mockResolvedValue({ id: "p1", source: "cold", agencyName: "X", convertedAgencyId: null });
    convertProspectAction.mockResolvedValue({ ok: false, error: "That agency wasn't found." });

    const res = await createCustomerAccountAction({ ...baseArgs, prospectId: "p1" });
    expect(res.ok).toBe(true);
    if (res.ok) expect(res.warning).toContain("couldn't be linked");
  });

  it("audits a reissue", async () => {
    commandDb.agency.findUnique.mockResolvedValue({ name: "Harborview Estates" });
    prisma.user.findFirst.mockResolvedValue({ id: "u1", name: "Dana Marsh", email: "dana@harborview.example", password: null });
    const res = await reissueInvitationAction({ kind: "agency", orgId: "ag1" });
    expect(res.ok).toBe(true);
    expect(recordAdminActionSafe).toHaveBeenCalledWith(
      expect.objectContaining({ action: "command.customer_account.reissue_invitation", targetId: "ag1" }),
    );
  });
});

// ─── Static safety checks ────────────────────────────────────────────────────

describe("static checks", () => {
  const serviceSrc = fs.readFileSync(path.join(ROOT, "lib", "command", "customer-provisioning.ts"), "utf8");

  it("the service never generates or writes a password (set-own-password only)", () => {
    expect(serviceSrc).not.toMatch(/bcrypt/);
    expect(serviceSrc).not.toMatch(/\bhash\s*\(/);
    expect(serviceSrc).not.toMatch(/from "crypto"/);
    expect(serviceSrc).not.toMatch(/randomBytes/);
    // The only `password:` occurrences are read selects (`password: true`) —
    // never a written value.
    expect(serviceSrc).not.toMatch(/\bpassword\s*:(?!\s*true\b)/);
  });

  it("used/expired invitation refusal is the existing /api/auth/reset-password route's", () => {
    const routeSrc = fs.readFileSync(path.join(ROOT, "app", "api", "auth", "reset-password", "route.ts"), "utf8");
    // Expired links are refused (and cleaned up)…
    expect(routeSrc).toContain("record.expires < new Date()");
    expect(routeSrc).toContain("This reset link has expired");
    // …a missing/unknown token is refused…
    expect(routeSrc).toContain("Invalid or expired reset link");
    // …and a USED token is deleted on success, so it can't be replayed.
    expect(routeSrc).toMatch(/verificationToken\.delete\(/);
  });

  it("the action layer reuses convertProspectAction rather than forking it", () => {
    const actionSrc = fs.readFileSync(path.join(ROOT, "app", "actions", "customer-provisioning.ts"), "utf8");
    expect(actionSrc).toContain('import { convertProspectAction } from "@/app/actions/prospects"');
    expect(actionSrc).toMatch(/convertProspectAction\(input\.prospectId,\s*res\.orgId\)/);
  });

  it("zero schema change: no business-owner-invitation migration was added", () => {
    const migrations = fs.readdirSync(path.join(ROOT, "prisma", "migrations"));
    expect(migrations.some((m) => m.includes("business_owner_invitation"))).toBe(false);
  });
});
