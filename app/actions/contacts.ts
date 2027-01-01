"use server";

import { revalidatePath } from "next/cache";
import { randomUUID } from "crypto";

function revalidateTx(id: string) {
  // "layout" (not "page") so EVERY tab under the file refreshes, not just the
  // Overview segment. The file view is split into per-tab route segments
  // (Activity, Client portal, Steps…); a "page" revalidate left the Activity
  // tab serving its cached copy, so a just-added contact or sent invite didn't
  // appear there until its 5-minute stale window lapsed — the agent had to
  // reload a few times to see it. Mirrors milestones.ts revalidateTx, which
  // already does this (and whose confirms DO show on Activity immediately).
  revalidatePath(`/transactions/${id}`, "layout");
  revalidatePath(`/agent/transactions/${id}`, "layout");
}
import { requireSession } from "@/lib/session";
import { getAccessScope, scopeOwnershipWhere } from "@/lib/security/access-scope";
import {
  createContact,
  deleteContact,
  ContactHistoryError,
  createContactForScope,
  updateContactForScope,
  reissuePortalTokenForScope,
} from "@/lib/services/contacts";
import { prisma } from "@/lib/prisma";
import { logActivity } from "@/lib/services/activity";
import { type ContactConflict } from "@/lib/contacts/dedupe";
import type { ContactRole } from "@prisma/client";

// A duplicate phone/email on the same transaction is an EXPECTED failure, so
// it's RETURNED, never thrown: production Next.js redacts thrown server-action
// error messages (and strips custom props), which left callers showing the raw
// "An error occurred in the Server Components render" boilerplate. Returned
// values serialise intact, so the forms can name the conflicting contact.

export async function createContactAction(input: {
  propertyTransactionId: string;
  name: string;
  phone: string | null;
  email: string | null;
  roleType: ContactRole;
  // Note B: false = a helper/representative (kept out of confirmation names);
  // portalEligible gives a helper portal + email access when a director opts in.
  isPrincipal?: boolean;
  portalEligible?: boolean;
  // Business/company client: `name` is the contact person, companyName the
  // company (critique 2026-10-05).
  isBusiness?: boolean;
  companyName?: string | null;
}): Promise<
  | { ok: true; contact: Awaited<ReturnType<typeof createContact>> }
  | { ok: false; duplicate: ContactConflict }
> {
  const session = await requireSession();
  const scope = getAccessScope(session);

  // Dedupe + purchaser round-stamping now live in the shared service (so the MCP
  // contact tool runs the identical logic under the restricted role). The action keeps
  // the activity log (with its god-mode branch) + revalidate.
  const result = await createContactForScope(input, scope);
  if (!result.ok) return result;

  await logActivity(
    input.propertyTransactionId,
    `${input.name} added as ${input.roleType.replace(/_/g, " ")}.`,
    session.user.id
  );
  revalidateTx(input.propertyTransactionId);
  return { ok: true, contact: result.contact };
}

export async function updateContactAction(input: {
  id: string;
  transactionId: string;
  name: string;
  phone: string | null;
  email: string | null;
  isPrincipal?: boolean;
  portalEligible?: boolean;
  isBusiness?: boolean;
  companyName?: string | null;
}): Promise<{ ok: true } | { ok: false; duplicate: ContactConflict }> {
  const session = await requireSession();
  const scope = getAccessScope(session);
  const result = await updateContactForScope(input, scope);
  if (!result.ok) return result;

  await logActivity(
    input.transactionId,
    `${result.name}'s contact details updated.`,
    session.user.id
  );
  revalidateTx(input.transactionId);
  return { ok: true };
}

export async function deleteContactAction(contactId: string, transactionId: string) {
  const session = await requireSession();
  try {
    const contact = await deleteContact(contactId, getAccessScope(session), session.user, transactionId);
    await logActivity(transactionId, `${contact.name} removed from the file.`, session.user.id);
    revalidateTx(transactionId);
    return { ok: true } as const;
  } catch (error) {
    if (error instanceof ContactHistoryError) return { ok: false, error: error.message } as const;
    throw error;
  }
}

export async function generatePortalTokenAction(
  contactId: string,
  transactionId: string,
): Promise<{ portalToken: string }> {
  const session = await requireSession();
  const scope = getAccessScope(session);
  const txWhere = scopeOwnershipWhere(scope, transactionId);
  const existing = await prisma.contact.findFirst({
    where: { id: contactId, transaction: txWhere },
    select: { id: true, portalToken: true },
  });
  if (!existing) throw new Error("Contact not found");
  if (existing.portalToken) return { portalToken: existing.portalToken };
  const token = randomUUID();
  await prisma.contact.update({
    where: { id: contactId },
    data: { portalToken: token },
  });
  revalidateTx(transactionId);
  return { portalToken: token };
}

// Rotate a contact's portal link: mints a fresh token so the previous link
// stops working immediately (the portal looks a contact up by exact token).
// Used by the "reset link" control when a link may have been shared too widely.
export async function reissuePortalTokenAction(
  contactId: string,
  transactionId: string,
): Promise<{ portalToken: string }> {
  const session = await requireSession();
  const scope = getAccessScope(session);
  const { portalToken, name } = await reissuePortalTokenForScope(contactId, transactionId, scope);
  await logActivity(
    transactionId,
    `Portal access link reset for ${name}.`,
    session.user.id,
  );
  revalidateTx(transactionId);
  return { portalToken };
}
