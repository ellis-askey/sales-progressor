"use server";

// Lazy loader for the file hero's "Key contacts" rail (shown only at the wide
// desktop breakpoint). Fetched client-side on demand so it never adds a query to
// the file-page cold path. Scoped with scopeOwnershipWhere (Law 7) so a caller
// only ever reads a file within their access scope.

import { requireSession } from "@/lib/session";
import { getAccessScope, scopeOwnershipWhere } from "@/lib/security/access-scope";
import { prisma } from "@/lib/prisma";
import { applyAgencySolicitorOverrides } from "@/lib/services/solicitor-cc";

export type HeroClient = { id: string; name: string; phone: string | null; email: string | null };
export type HeroSolicitor = { firm: string; handler: string | null; phone: string | null; email: string | null; secondaryEmail: string | null } | null;
export type HeroSide = { clients: HeroClient[]; solicitor: HeroSolicitor };
export type HeroContactsResult = { seller: HeroSide; buyer: HeroSide } | null;

export async function getFileHeroContactsAction(transactionId: string): Promise<HeroContactsResult> {
  const session = await requireSession();
  const scope = getAccessScope(session);
  const tx = await prisma.propertyTransaction.findFirst({
    where: scopeOwnershipWhere(scope, transactionId),
    select: {
      agencyId: true,
      contacts: { select: { id: true, name: true, phone: true, email: true, roleType: true } },
      vendorSolicitorFirm: { select: { name: true } },
      vendorSolicitorContact: { select: { id: true, name: true, phone: true, email: true, secondaryEmail: true } },
      purchaserSolicitorFirm: { select: { name: true } },
      purchaserSolicitorContact: { select: { id: true, name: true, phone: true, email: true, secondaryEmail: true } },
    },
  });
  if (!tx) return null;
  await applyAgencySolicitorOverrides(tx);

  const clientsFor = (role: string): HeroClient[] =>
    tx.contacts
      .filter((c) => c.roleType === role)
      .map((c) => ({ id: c.id, name: c.name, phone: c.phone, email: c.email }));
  const solicitor = (
    firm: { name: string } | null,
    contact: { name: string; phone: string | null; email: string | null; secondaryEmail: string | null } | null,
  ): HeroSolicitor =>
    firm || contact
      ? { firm: firm?.name ?? "", handler: contact?.name ?? null, phone: contact?.phone ?? null, email: contact?.email ?? null, secondaryEmail: contact?.secondaryEmail ?? null }
      : null;

  return {
    seller: { clients: clientsFor("vendor"), solicitor: solicitor(tx.vendorSolicitorFirm, tx.vendorSolicitorContact) },
    buyer: { clients: clientsFor("purchaser"), solicitor: solicitor(tx.purchaserSolicitorFirm, tx.purchaserSolicitorContact) },
  };
}
