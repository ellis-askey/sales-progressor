"use server";

import { revalidatePath } from "next/cache";
import { getServerSession } from "next-auth";
import { redirect } from "next/navigation";
import { authOptions } from "@/lib/auth";
import { hasSuperAdminPowers } from "@/lib/agent-session";
import { recordAdminActionSafe } from "@/lib/command/audit/write";
import { convertProspectAction } from "@/app/actions/prospects";
import {
  provisionCustomerAccount,
  reissueCustomerInvitation,
  getProvisioningPreview,
  getCustomerLifecycle,
  type CustomerKind,
  type CustomerLifecycleDetail,
  type ProvisioningPreview,
  type ProvisionCustomerAccountResult,
  type ReissueInvitationResult,
} from "@/lib/command/customer-provisioning";

// Command Centre → administrative customer account creation (Batch 8B). Every
// action is superadmin-gated (same pattern as app/actions/prospects.ts) and
// audited via recordAdminActionSafe. The heavy lifting is in
// lib/command/customer-provisioning.ts; prospect attribution for the agency
// kind reuses the EXISTING convertProspectAction below (no forked semantics).

async function requireSuperAdmin() {
  const session = await getServerSession(authOptions);
  if (!session?.user || !hasSuperAdminPowers(session)) redirect("/dashboard");
  return session;
}

export async function getProvisioningPreviewAction(input: {
  orgName: string;
  directorEmail: string;
}): Promise<ProvisioningPreview> {
  await requireSuperAdmin();
  return getProvisioningPreview(input);
}

export async function createCustomerAccountAction(input: {
  kind: CustomerKind;
  orgName: string;
  directorName: string;
  directorEmail: string;
  prospectId?: string;
  duplicateOk?: boolean;
}): Promise<ProvisionCustomerAccountResult> {
  const session = await requireSuperAdmin();

  const res = await provisionCustomerAccount({
    kind: input.kind,
    orgName: input.orgName,
    directorName: input.directorName,
    directorEmail: input.directorEmail,
    prospectId: input.prospectId,
    duplicateOk: input.duplicateOk,
    actorUserId: session.user.id,
  });
  if (!res.ok) return res;

  // Prospect attribution, agency kind: EXACT reuse of the shipped conversion
  // (durable convertedAgencyId link + converted fields + activity row +
  // flow halt). A failure here never un-creates the account — it is surfaced
  // as an honest warning instead.
  let warning = res.warning;
  if (input.prospectId && input.kind === "agency") {
    const conv = await convertProspectAction(input.prospectId, res.orgId);
    if (!conv.ok) {
      const note = `The account was created, but the prospect couldn't be linked: ${conv.error}`;
      warning = warning ? `${warning} ${note}` : note;
    }
  }

  await recordAdminActionSafe({
    adminUserId: session.user.id,
    action: "command.customer_account.create",
    targetType: input.kind === "agency" ? "agency" : "progression_business",
    targetId: res.orgId,
    afterValue: {
      kind: input.kind,
      orgName: input.orgName.trim(),
      accountHolderEmail: input.directorEmail.trim().toLowerCase(),
      prospectId: input.prospectId ?? null,
      invitationExpiresAt: res.invitation.expiresAt?.toISOString() ?? null,
      invitationEmailSent: res.invitation.emailSent,
    },
  });

  revalidatePath("/command/prospects");
  revalidatePath("/command/agencies");
  return { ...res, warning };
}

export async function reissueInvitationAction(input: {
  kind: CustomerKind;
  orgId: string;
}): Promise<ReissueInvitationResult> {
  const session = await requireSuperAdmin();
  const res = await reissueCustomerInvitation({ kind: input.kind, orgId: input.orgId });
  if (res.ok) {
    await recordAdminActionSafe({
      adminUserId: session.user.id,
      action: "command.customer_account.reissue_invitation",
      targetType: input.kind === "agency" ? "agency" : "progression_business",
      targetId: input.orgId,
      afterValue: {
        accountHolderEmail: res.email,
        invitationExpiresAt: res.invitation.expiresAt?.toISOString() ?? null,
        invitationEmailSent: res.invitation.emailSent,
      },
    });
  }
  return res;
}

export async function getCustomerLifecycleAction(input: {
  kind: CustomerKind;
  orgId: string;
}): Promise<CustomerLifecycleDetail | null> {
  await requireSuperAdmin();
  return getCustomerLifecycle(input.kind, input.orgId);
}
