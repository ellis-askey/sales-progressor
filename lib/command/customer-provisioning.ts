// Command Centre → administrative customer account creation (Business OS Batch 8B).
//
// After a successful demo the founder provisions an agency OR an independent
// progression-business account from the Command Centre, and the new owner
// receives a secure set-your-own-password invitation. This module REUSES the
// shipped machinery end to end (Law 4) — it mints nothing new:
//
//   - Org + account-holder creation: createDirectorWithAgency /
//     createProgressionBusinessWithOwner (the same atomic creators behind
//     /api/register and the progression business "add client agency" flow).
//     The holder is created WITHOUT a password (User.password = null), exactly
//     like addClientAgency's pending director and the teammate-invite flow —
//     a null password cannot be used to sign in (lib/auth credentials check).
//     No plaintext password is ever generated or sent.
//   - Invitation: mintClientSetupLink (lib/emails/client-agent-invite) — the
//     existing verificationToken + /reset-password set-own-password machinery,
//     7-day expiry. Minting DELETES any previous token for the email, so a
//     reissue invalidates the old link; the /api/auth/reset-password route
//     already refuses expired tokens and deletes them on use.
//   - Invitation email: buildAgencyInvitation (the Command Centre's existing
//     branded invitation) carried by sendAgentEmail (logged, redacted kind).
//   - Attribution: a prospect-originated AGENCY creation is linked by the
//     action layer through the existing convertProspectAction (exact reuse,
//     no forked semantics). The business kind mirrors those prospect fields
//     here, except convertedAgencyId, which is typed to Agency rows only.
//
// Creation alone marks NOTHING as revenue or activation: no billing writes,
// and the lifecycle derives to invitation_pending until the holder sets a
// password through the real route.
//
// NOTE on DirectorInvitation: that model is the colleague-invite flow (a
// director/negotiator invites a co-director; the User row is created at
// acceptance). The pre-provisioned-account path in this codebase — pending
// user + set-password link — is the verificationToken mechanism reused here,
// which also already covers progression-business owners (it is org-agnostic:
// keyed only by email). Zero schema change.

import { prisma } from "@/lib/prisma";
import { commandDb } from "@/lib/command/prisma";
import { Prisma } from "@prisma/client";
import { createDirectorWithAgency } from "@/lib/auth/create-director-with-agency";
import { createProgressionBusinessWithOwner } from "@/lib/auth/create-progression-business-with-owner";
import { CompanyNameUnavailableError, normalizeCompanyName, isReservedCompanyName } from "@/lib/auth/company-name";
import { mintClientSetupLink } from "@/lib/emails/client-agent-invite";
import { buildAgencyInvitation } from "@/lib/emails/agency-invitation";
import { sendAgentEmail } from "@/lib/email/agent-log";
import { extractFirstName } from "@/lib/contacts/displayName";
import { haltActiveFlows } from "@/lib/prospects/flow-ops";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export type CustomerKind = "agency" | "business";

export const CUSTOMER_KIND_LABEL: Record<CustomerKind, string> = {
  agency: "Estate agency",
  business: "Progression business",
};

// ─── Lifecycle derivation ─────────────────────────────────────────────────────

export type CustomerLifecycle =
  | "provisioned"
  | "invitation_pending"
  | "invitation_expired"
  | "activated"
  | "operational";

export const LIFECYCLE_LABEL: Record<CustomerLifecycle, string> = {
  provisioned: "Provisioned",
  invitation_pending: "Invitation pending",
  invitation_expired: "Invitation expired",
  activated: "Activated",
  operational: "Operational",
};

/**
 * Pure derivation from the real rows:
 *   - activated   = the holder has set a password (the only way User.password
 *                   becomes non-null on this path is the /reset-password route).
 *   - operational = activated + at least one meaningful piece of work (their
 *                   first transaction on the platform).
 *   - otherwise the live/expired set-password token decides pending/expired,
 *     and no token at all means merely provisioned.
 */
export function deriveCustomerLifecycle(input: {
  hasPassword: boolean;
  invitationExpiresAt: Date | null;
  meaningfulActivityCount: number;
  now?: Date;
}): CustomerLifecycle {
  if (input.hasPassword) {
    return input.meaningfulActivityCount > 0 ? "operational" : "activated";
  }
  if (!input.invitationExpiresAt) return "provisioned";
  const now = input.now ?? new Date();
  return input.invitationExpiresAt.getTime() > now.getTime() ? "invitation_pending" : "invitation_expired";
}

// ─── Duplicate detection / preview ────────────────────────────────────────────

export type ProvisioningPreview = {
  // Hard stops — creation is refused while either is set.
  emailConflict: string | null;
  nameConflict: string | null;
  // Soft warning — creation proceeds only with the explicit duplicateOk flag.
  similarNames: Array<{ kind: "agency" | "business"; name: string }>;
  canCreate: boolean;
  needsDuplicateConfirm: boolean;
};

function describeExistingAccount(user: { agencyId: string | null; progressionBusinessId: string | null }): string {
  if (user.agencyId) return "an agency account";
  if (user.progressionBusinessId) return "a progression business account";
  return "an account";
}

/**
 * Pre-submit duplicate checks. Email is matched case-insensitively against
 * existing users (hard refusal, naming the conflict kind). Org names use the
 * same normalisation as the shipped creators (lib/auth/company-name): an exact
 * normalised match or reserved brand is a hard stop — the creators themselves
 * refuse it — while a merely similar name is a warn-and-confirm.
 */
export async function getProvisioningPreview(args: {
  orgName: string;
  directorEmail: string;
}): Promise<ProvisioningPreview> {
  const orgName = args.orgName.trim();
  const email = args.directorEmail.trim().toLowerCase();

  let emailConflict: string | null = null;
  if (email) {
    const existing = await prisma.user.findFirst({
      where: { email: { equals: email, mode: "insensitive" } },
      select: { id: true, agencyId: true, progressionBusinessId: true },
    });
    if (existing) {
      emailConflict = `A Sales Progressor login already exists for ${email} (${describeExistingAccount(existing)}). We can't create a second account for the same email.`;
    }
  }

  let nameConflict: string | null = null;
  const similarNames: Array<{ kind: "agency" | "business"; name: string }> = [];
  const norm = normalizeCompanyName(orgName);
  if (norm) {
    if (isReservedCompanyName(orgName)) {
      nameConflict = "That name is reserved. Please choose a different one.";
    } else {
      const [agencies, businesses] = await Promise.all([
        commandDb.agency.findMany({ select: { name: true } }),
        commandDb.progressionBusiness.findMany({ where: { isTsp: false }, select: { name: true } }),
      ]);
      const rows: Array<{ kind: "agency" | "business"; name: string }> = [
        ...agencies.map((a) => ({ kind: "agency" as const, name: a.name })),
        ...businesses.map((b) => ({ kind: "business" as const, name: b.name })),
      ];
      for (const row of rows) {
        const rowNorm = normalizeCompanyName(row.name);
        if (!rowNorm) continue;
        if (rowNorm === norm) {
          nameConflict = `The name "${row.name}" is already taken by an existing ${row.kind === "agency" ? "agency" : "progression business"}.`;
          break;
        }
        if (rowNorm.includes(norm) || norm.includes(rowNorm)) {
          if (similarNames.length < 5) similarNames.push(row);
        }
      }
    }
  }

  const canCreate = !emailConflict && !nameConflict;
  return {
    emailConflict,
    nameConflict,
    similarNames: nameConflict ? [] : similarNames,
    canCreate,
    needsDuplicateConfirm: canCreate && similarNames.length > 0,
  };
}

// ─── Invitation issue / reissue ───────────────────────────────────────────────

export type CustomerInvitationState = {
  expiresAt: Date | null;
  emailSent: boolean;
  // Honest failure surface: the account and the live set-password link exist
  // even when the email could not be sent; the invitation stays pending and
  // can be reissued.
  sendError: string | null;
};

// extractFirstName can return a "the contact" style fallback; the invitation
// greeting would rather fall back to "Hi there," (buildAgencyInvitation's own
// no-name greeting). Mirrors safeFirstName in lib/emails/teammate-invite.ts.
function greetableFirstName(name: string): string | undefined {
  const first = extractFirstName(name || "").trim();
  if (!first || first === "the contact" || first.includes(" ")) return undefined;
  return first;
}

/**
 * Mint a fresh 7-day set-password link for the account holder (invalidating any
 * previously issued link — mintClientSetupLink deletes the old token rows) and
 * send the existing branded invitation email through the logged send path.
 * A send failure is surfaced honestly, never thrown: the invitation remains
 * pending on the real token row and can be reissued.
 */
export async function issueCustomerInvitation(input: {
  kind: CustomerKind;
  orgId: string;
  orgName: string;
  userId: string;
  email: string;
  holderName: string;
}): Promise<CustomerInvitationState> {
  const email = input.email.trim().toLowerCase();
  const setupUrl = await mintClientSetupLink(email);
  // Read the real row back so the expiry we report is the one that exists.
  const tokenRow = await prisma.verificationToken.findFirst({
    where: { identifier: email },
    orderBy: { expires: "desc" },
    select: { expires: true },
  });
  const expiresAt = tokenRow?.expires ?? null;

  const built = buildAgencyInvitation({
    firstName: greetableFirstName(input.holderName),
    acceptUrl: setupUrl,
  });

  try {
    await sendAgentEmail({
      to: email,
      kind: "customer_account_setup",
      userId: input.userId,
      agencyId: input.kind === "agency" ? input.orgId : null,
      subject: built.subject,
      text: built.text,
      html: built.html,
      replyTo: "support@thesalesprogressor.co.uk",
      meta: { customerKind: input.kind, orgName: input.orgName },
    });
    return { expiresAt, emailSent: true, sendError: null };
  } catch (err) {
    console.error(`[customer-provisioning] invitation email failed for ${email}`, err);
    const msg = err instanceof Error ? err.message.slice(0, 160) : "The invitation email could not be sent.";
    return { expiresAt, emailSent: false, sendError: msg };
  }
}

async function findAccountHolder(kind: CustomerKind, orgId: string) {
  // Earliest-created director/owner — mirrors resendClientInviteAction's
  // "main contact" resolution in app/actions/progression-clients.ts.
  if (kind === "agency") {
    return prisma.user.findFirst({
      where: { agencyId: orgId, role: "director" },
      orderBy: { createdAt: "asc" },
      select: { id: true, name: true, email: true, password: true },
    });
  }
  return prisma.user.findFirst({
    where: { progressionBusinessId: orgId, progressionBusinessRole: "owner" },
    orderBy: { createdAt: "asc" },
    select: { id: true, name: true, email: true, password: true },
  });
}

export type ReissueInvitationResult =
  | { ok: true; email: string; invitation: CustomerInvitationState }
  | { ok: false; error: string };

/**
 * Reissue the set-password invitation: a new token is minted and the old link
 * stops working (deleted by the mint). Refuses once the holder has set a
 * password — the same refusal the shipped team flows use.
 */
export async function reissueCustomerInvitation(args: {
  kind: CustomerKind;
  orgId: string;
}): Promise<ReissueInvitationResult> {
  const org = await getOrgName(args.kind, args.orgId);
  if (!org) return { ok: false, error: "That customer wasn't found." };

  const holder = await findAccountHolder(args.kind, args.orgId);
  if (!holder) return { ok: false, error: "There's no account holder on this customer to invite." };
  if (holder.password) return { ok: false, error: "They've already set up their account." };

  const invitation = await issueCustomerInvitation({
    kind: args.kind,
    orgId: args.orgId,
    orgName: org,
    userId: holder.id,
    email: holder.email,
    holderName: holder.name,
  });
  return { ok: true, email: holder.email, invitation };
}

async function getOrgName(kind: CustomerKind, orgId: string): Promise<string | null> {
  if (kind === "agency") {
    const a = await commandDb.agency.findUnique({ where: { id: orgId }, select: { name: true } });
    return a?.name ?? null;
  }
  const b = await commandDb.progressionBusiness.findUnique({ where: { id: orgId }, select: { name: true } });
  return b?.name ?? null;
}

// ─── Lifecycle read (for chips) ───────────────────────────────────────────────

export type CustomerLifecycleDetail = {
  kind: CustomerKind;
  orgId: string;
  orgName: string;
  lifecycle: CustomerLifecycle;
  holder: { name: string; email: string; hasPassword: boolean } | null;
  invitationExpiresAt: Date | null;
  transactions: number;
};

export async function getCustomerLifecycle(kind: CustomerKind, orgId: string): Promise<CustomerLifecycleDetail | null> {
  const orgName = await getOrgName(kind, orgId);
  if (orgName === null) return null;

  const holder = await findAccountHolder(kind, orgId);
  const tokenRow = holder
    ? await prisma.verificationToken.findFirst({
        where: { identifier: holder.email.toLowerCase() },
        orderBy: { expires: "desc" },
        select: { expires: true },
      })
    : null;
  // "Operational" = the account is doing real work: its first transaction.
  const transactions =
    kind === "agency"
      ? await commandDb.propertyTransaction.count({ where: { agencyId: orgId } })
      : await commandDb.propertyTransaction.count({ where: { progressionBusinessId: orgId } });

  const lifecycle = deriveCustomerLifecycle({
    hasPassword: !!holder?.password,
    invitationExpiresAt: tokenRow?.expires ?? null,
    meaningfulActivityCount: transactions,
  });

  return {
    kind,
    orgId,
    orgName,
    lifecycle,
    holder: holder ? { name: holder.name, email: holder.email, hasPassword: !!holder.password } : null,
    invitationExpiresAt: tokenRow?.expires ?? null,
    transactions,
  };
}

// ─── Provisioning ─────────────────────────────────────────────────────────────

export type ProvisionCustomerAccountArgs = {
  kind: CustomerKind;
  orgName: string;
  directorName: string;
  directorEmail: string;
  // Prospect attribution. For the agency kind the ACTION layer links it through
  // the existing convertProspectAction (exact reuse); for the business kind the
  // mirror write below applies (convertedAgencyId is typed to Agency rows, so
  // the business link is recorded on the activity metadata instead).
  prospectId?: string;
  // Explicit confirmation for a similarly named (not identical) existing org.
  duplicateOk?: boolean;
  actorUserId: string;
};

export type ProvisionCustomerAccountResult =
  | {
      ok: true;
      orgId: string;
      userId: string;
      lifecycle: CustomerLifecycle;
      invitation: CustomerInvitationState;
      warning: string | null;
    }
  | {
      ok: false;
      error: string;
      conflict?: "user_email" | "org_name";
      needsDuplicateConfirm?: boolean;
      similarNames?: Array<{ kind: "agency" | "business"; name: string }>;
    };

/**
 * Create and prepare a customer account: org + pending account holder (no
 * password) through the shipped creators, then the set-own-password invitation.
 * No billing writes, no activation claims — the result's lifecycle is derived
 * from the rows that now exist (invitation_pending on the happy path).
 */
export async function provisionCustomerAccount(args: ProvisionCustomerAccountArgs): Promise<ProvisionCustomerAccountResult> {
  const orgName = args.orgName.trim();
  const directorName = args.directorName.trim();
  const email = args.directorEmail.trim().toLowerCase();

  if (!orgName || orgName.length > 120) {
    return { ok: false, error: args.kind === "agency" ? "Please enter the agency's name." : "Please enter the business's name." };
  }
  if (!directorName || directorName.length > 100) {
    return { ok: false, error: "Please enter the account holder's name." };
  }
  if (!email || email.length > 255 || !EMAIL_RE.test(email)) {
    return { ok: false, error: "Please enter a valid email address." };
  }

  // Duplicate detection (email = hard refusal; identical name = hard refusal,
  // the shipped creators refuse it too; similar name = explicit confirm).
  const preview = await getProvisioningPreview({ orgName, directorEmail: email });
  if (preview.emailConflict) {
    return { ok: false, error: preview.emailConflict, conflict: "user_email" };
  }
  if (preview.nameConflict) {
    return { ok: false, error: preview.nameConflict, conflict: "org_name" };
  }
  if (preview.needsDuplicateConfirm && !args.duplicateOk) {
    return {
      ok: false,
      error: "A customer with a similar name already exists. Confirm you want to create this one as well.",
      conflict: "org_name",
      needsDuplicateConfirm: true,
      similarNames: preview.similarNames,
    };
  }

  // Validate the prospect before creating anything, so a bad id can't leave a
  // created account with missing attribution.
  let prospect: { id: string; source: string; agencyName: string } | null = null;
  if (args.prospectId) {
    const p = await commandDb.prospect.findUnique({
      where: { id: args.prospectId },
      select: { id: true, source: true, agencyName: true, convertedAgencyId: true },
    });
    if (!p) return { ok: false, error: "That prospect wasn't found." };
    if (args.kind === "agency" && p.convertedAgencyId) {
      return { ok: false, error: "That prospect is already linked to a customer account." };
    }
    prospect = { id: p.id, source: p.source, agencyName: p.agencyName };
  }

  // Create the org + pending account holder through the EXISTING creators.
  // No password is passed, so User.password is null — unusable for sign-in —
  // exactly like addClientAgency's pending director.
  let orgId: string;
  let userId: string;
  try {
    if (args.kind === "agency") {
      ({ agencyId: orgId, userId } = await createDirectorWithAgency({
        name: directorName,
        email,
        role: "director",
        agencyName: orgName,
        // First-touch attribution: the same signupSource value
        // convertProspectAction stamps (it then sees it already set and
        // leaves it alone), or an honest command-centre marker.
        attribution: { source: prospect ? `prospect:${prospect.source}` : "command_centre" },
      }));
    } else {
      ({ businessId: orgId, userId } = await createProgressionBusinessWithOwner({
        name: directorName,
        email,
        businessName: orgName,
        // No termsVersion: the owner hasn't accepted terms yet — they do that
        // themselves once they're in (internal-creation path per the creator's
        // own contract).
      }));
    }
  } catch (e) {
    if (e instanceof CompanyNameUnavailableError) {
      return { ok: false, error: e.message, conflict: "org_name" };
    }
    // Check-then-create race on the email unique constraint — same friendly
    // surface as addClientAgency.
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") {
      return { ok: false, error: `A Sales Progressor login already exists for ${email}.`, conflict: "user_email" };
    }
    throw e;
  }

  // Business-kind prospect attribution (mirror of convertProspectAction's
  // fields; convertedAgencyId stays null because it is typed to Agency rows —
  // the business link lives on the activity row's metadata).
  let warning: string | null = null;
  if (prospect && args.kind === "business") {
    try {
      await commandDb.prospect.update({
        where: { id: prospect.id },
        data: { convertedAt: new Date(), status: "active", lostAt: null, lostReason: null, nextFollowUpAt: null, archivedAt: null },
      });
      await haltActiveFlows(prospect.id, "converted").catch(() => {});
      await commandDb.prospectActivity.create({
        data: {
          prospectId: prospect.id,
          actorUserId: args.actorUserId,
          type: "converted",
          summary: `Won: now the progression business ${orgName}. Any active outreach flow stopped.`,
          metadata: { progressionBusinessId: orgId, businessName: orgName } as Prisma.InputJsonValue,
        },
      });
    } catch (err) {
      console.error(`[customer-provisioning] prospect attribution failed for ${prospect.id}`, err);
      warning = "The account was created, but the prospect couldn't be marked as won. You can link it from the prospect's record.";
    }
  }

  // Issue the set-own-password invitation (send failure surfaces honestly on
  // the result — the account and live link exist either way).
  const invitation = await issueCustomerInvitation({
    kind: args.kind,
    orgId,
    orgName,
    userId,
    email,
    holderName: directorName,
  });

  const lifecycle = deriveCustomerLifecycle({
    hasPassword: false,
    invitationExpiresAt: invitation.expiresAt,
    meaningfulActivityCount: 0,
  });

  console.log(
    `[AUDIT] customer_account_provisioned kind=${args.kind} orgId=${orgId} userId=${userId} by=${args.actorUserId} emailSent=${invitation.emailSent}`,
  );

  return { ok: true, orgId, userId, lifecycle, invitation, warning };
}
