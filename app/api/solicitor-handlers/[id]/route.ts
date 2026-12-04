// PATCH /api/solicitor-handlers/[id]
// Save the caller AGENCY's OWN variation of a shared solicitor handler's details
// (name / phone / email) and/or its assistant/secretary CC.
//
// Per-agency model: everything written here is stored as that agency's OWN
// override (SolicitorContactAgencyOverride), private to them — it never changes
// the shared SolicitorContact row or another agency's view. The owning agency is
// the SALE's agency, so a progression business editing on an agency's behalf
// writes that agency's row. For name/phone/email, when the solicitor later saves
// their own details in their portal these overrides are cleared (gospel restored).
// For the CC, the solicitor's own value is gospel and this route refuses to let an
// agency override it. Send an empty string to clear a field's override.

import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import {
  setAgencySolicitorCc,
  setAgencyHandlerDetails,
  resolveSolicitorContactForAgency,
  SOLICITOR_CC_GOSPEL_SET,
} from "@/lib/services/solicitor-cc";
import { getAccessScope, scopeOwnershipWhere } from "@/lib/security/access-scope";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getServerSession(authOptions);
  if (!session?.user) return NextResponse.json({ error: "Unauthorised" }, { status: 401 });

  const { id } = await params;
  const body = await req.json();
  const { secondaryEmail, name, phone, email, transactionId } = body as {
    secondaryEmail?: string; name?: string; phone?: string; email?: string; transactionId?: string;
  };

  const ccTrimmed = typeof secondaryEmail === "string" ? secondaryEmail.trim().toLowerCase() : undefined;
  if (ccTrimmed && !EMAIL_RE.test(ccTrimmed)) {
    return NextResponse.json({ error: "That email address doesn't look right" }, { status: 400 });
  }
  const emailTrimmed = typeof email === "string" ? email.trim().toLowerCase() : undefined;
  if (emailTrimmed && !EMAIL_RE.test(emailTrimmed)) {
    return NextResponse.json({ error: "That email address doesn't look right" }, { status: 400 });
  }
  // An empty name clears the agency's own name override and falls back to the
  // shared handler's name (consistent with phone/email) — so a mistyped name
  // override can be undone, not left stuck. The shared SolicitorContact always
  // carries a name, so the effective name never goes blank.
  const nameTrimmed = typeof name === "string" ? name.trim() : undefined;

  const handler = await prisma.solicitorContact.findUnique({
    where: { id },
    select: { id: true, name: true, phone: true, email: true, secondaryEmail: true },
  });
  if (!handler) return NextResponse.json({ error: "Not found" }, { status: 404 });

  // The per-agency override belongs to a specific agency. Agency users
  // (director / negotiator) attach it to their own agency. Internal staff / a
  // progression business have no agency of their own, so for them we key it to
  // the OUTSOURCING agency of the file they're working on — verified in-scope and
  // outsourced — i.e. the sale's agency, on whose behalf they're editing.
  let agencyId = session.user.agencyId;
  if (!agencyId) {
    const forbidden = NextResponse.json(
      { error: "Only your agency's own team (or whoever is progressing the sale) can edit a solicitor's details here." },
      { status: 403 },
    );
    const scope = getAccessScope(session);
    if (scope.kind === "agency" || typeof transactionId !== "string" || !transactionId) return forbidden;
    const tx = await prisma.propertyTransaction.findFirst({
      where: scopeOwnershipWhere(scope, transactionId),
      select: { agencyId: true, serviceType: true },
    });
    if (!tx || tx.serviceType !== "outsourced" || !tx.agencyId) return forbidden;
    agencyId = tx.agencyId;
  }

  // Name / phone / email — the agency's own variation of the handler's details.
  // No gospel block: the agency's value wins for its files until the solicitor
  // next saves their own (which clears these). An undefined field is untouched.
  if (name !== undefined || phone !== undefined || email !== undefined) {
    await setAgencyHandlerDetails(id, agencyId, {
      ...(name !== undefined ? { name: nameTrimmed } : {}),
      ...(phone !== undefined ? { phone: typeof phone === "string" ? phone.trim() : null } : {}),
      ...(email !== undefined ? { email: emailTrimmed || null } : {}),
    });
  }

  // Assistant CC — solicitor's own value is gospel; otherwise the agency override.
  if (secondaryEmail !== undefined) {
    try {
      await setAgencySolicitorCc(handler, agencyId, ccTrimmed || null);
    } catch (err) {
      if (err instanceof Error && err.message === SOLICITOR_CC_GOSPEL_SET) {
        return NextResponse.json(
          { error: "The solicitor has set this assistant email themselves, so it can't be changed here." },
          { status: 409 },
        );
      }
      throw err;
    }
  }

  // Return the EFFECTIVE details (the agency's overrides layered over the shared
  // row) so the picker reflects exactly what will be shown and sent.
  const effective = await resolveSolicitorContactForAgency(handler, agencyId);
  return NextResponse.json(effective ?? { id: handler.id, name: handler.name, phone: handler.phone, email: handler.email, secondaryEmail: handler.secondaryEmail });
}
