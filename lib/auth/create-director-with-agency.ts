import { prisma } from "@/lib/prisma";
import type { UserRole } from "@prisma/client";
import { recordEvent } from "@/lib/command/events/write";
import type { SignupAttribution } from "@/lib/analytics/attribution";
import { signupAddressKey } from "@/lib/welcome/signup-address";
import { assertCompanyNameAvailable } from "@/lib/auth/company-name";

import { outsourcedIntakeEnabled } from "@/lib/progression/flags";

interface CreateDirectorWithAgencyInput {
  independentSignup?: boolean;
  userId?: string;       // if provided, updates existing user (OAuth path)
  name: string;
  email: string;
  password?: string;     // pre-hashed; omit for OAuth users
  role: "director" | "negotiator";
  agencyName: string;
  firmName?: string;
  // First-touch marketing attribution captured at registration. Written once,
  // at agency creation, onto the Agency.signup* columns.
  attribution?: SignupAttribution | null;
  // When a progression business adds a client agency, the business↔agency link is
  // created in the SAME transaction as the agency + director, so a failure can't
  // leave an orphan agency whose email is taken but which never appears as a client.
  clientLink?: { progressionBusinessId: string; feeModel?: object | null } | null;
}

interface CreateDirectorWithAgencyResult {
  userId: string;
  agencyId: string;
}

/**
 * Atomically creates an Agency and either creates or updates the User row.
 *
 * OAuth path (userId provided): the user was already created by the Prisma
 * adapter on sign-in; we update their role/agencyId/firmName.
 *
 * Password path (no userId): creates a fresh user alongside the agency.
 *
 * Wrapped in $transaction so a failed user write can't leave an orphan agency.
 */
export async function createDirectorWithAgency(
  input: CreateDirectorWithAgencyInput
): Promise<CreateDirectorWithAgencyResult> {
  const result = await prisma.$transaction(tx => createDirectorInTransaction(tx, input));
  await recordCreatedDirector(input, result);
  return result;
}

// Client onboarding also consumes its single-use approval in this transaction.
export async function createDirectorInTransaction(
  tx: import("@prisma/client").Prisma.TransactionClient, input: CreateDirectorWithAgencyInput,
): Promise<CreateDirectorWithAgencyResult> {
  // Block a name that duplicates our brand or another agency / progression
  // business before minting the row (throws CompanyNameUnavailableError, surfaced
  // on the signup form).
  await assertCompanyNameAvailable(tx, input.agencyName, "agency");

  // Only the creator of a brand new, independent workspace administers it.
  // Never derive rights for an invited, linked or provisioned user from a job title.
  const independent = input.independentSignup === true && !input.clientLink;
  const access = { role: (independent ? "director" : input.role) as UserRole,
    ...(independent && input.role === "negotiator" ? { jobTitle: "Negotiator" } : {}) };
  const a = input.attribution;
  const agency = await tx.agency.create({
    data: {
      name: input.agencyName,
      signupAt: new Date(),
      ...(independent && !outsourcedIntakeEnabled() ? { exchangeOffer: { create: {} } } : {}),
      ...(!input.clientLink && access.role === "director" ? {
        chaseEmailsEnabled: false, solicitorChaseEnabled: false,
        enquiryRaiseChaseEnabled: false, enquiryReplyChaseEnabled: false,
        weeklyClientUpdatesEnabled: false, chainNeighbourUpdatesEnabled: false,
      } : {}),
      // First-touch attribution (raw values; classified at read time).
      signupSource: a?.source ?? null,
      signupMedium: a?.medium ?? null,
      signupCampaign: a?.campaign ?? null,
      signupTerm: a?.term ?? null,
      signupContent: a?.content ?? null,
      signupReferrer: a?.referrer ?? null,
      signupLandingPage: a?.landingPage ?? null,
      signupTier: a?.tier ?? null,
      signupCtaLocation: a?.ctaLocation ?? null,
    },
  });

  const firmName = input.firmName?.trim() || input.agencyName;

  // Keep OAuth profile preferences intact. This hint never gates delivery.
  const previous = input.userId ? (await tx.user.findUnique({
    where: { id: input.userId }, select: { agentPreferences: true },
  }))?.agentPreferences : null;
  const welcome = !input.clientLink && access.role === "director" ? { agentPreferences: {
    ...(previous && typeof previous === "object" && !Array.isArray(previous) ? previous : {}),
    welcomeRecommendations: agency.id,
    welcomeSignupAddress: signupAddressKey(agency.id, input.email),
  } } : {};
  let userId: string;

  if (input.userId) {
    const updated = await tx.user.update({
      where: { id: input.userId },
      data: {
        name: input.name,
        ...access,
        agencyId: agency.id,
        firmName,
        ...welcome,
      },
      select: { id: true },
    });
    userId = updated.id;
  } else {
    const created = await tx.user.create({
      data: {
        name: input.name,
        email: input.email.toLowerCase().trim(),
        password: input.password,
        ...access,
        agencyId: agency.id,
        firmName,
        ...welcome,
      },
      select: { id: true },
    });
    userId = created.id;
  }

  // Progression-business client link — created here so agency + director + link
  // commit (or roll back) together.
  if (input.clientLink) {
    await tx.progressionBusinessClient.create({
      data: {
        progressionBusinessId: input.clientLink.progressionBusinessId,
        agencyId: agency.id,
        // This path provisions a brand-new agency for the business, so it fully
        // manages that agency's brand + roster. Independent agencies linked via a
        // connection request leave this false (the marketplace guard).
        provisionedByBusiness: true,
        ...(input.clientLink.feeModel ? { feeModel: input.clientLink.feeModel } : {}),
      },
    });
  }

  console.log(
    `[AUDIT] agency_user_created userId=${userId} agencyId=${agency.id} role=${access.role} via=${input.userId ? "oauth" : "password"}`
  );

  return { userId, agencyId: agency.id };
}

export async function recordCreatedDirector(input: CreateDirectorWithAgencyInput, result: CreateDirectorWithAgencyResult) {
  // Command Centre event log — fires after the transaction commits so
  // the Event row never references an Agency that rolled back.
  await recordEvent({
    type: "agency_created",
    agencyId: result.agencyId,
    userId: result.userId,
    isInternalUser: false,
    entityType: "Agency",
    entityId: result.agencyId,
    metadata: { role: input.independentSignup && !input.clientLink ? "director" : input.role, via: input.userId ? "oauth" : "password", source: input.attribution?.source ?? null },
  });
}
