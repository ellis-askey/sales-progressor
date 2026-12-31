// app/api/solicitor-firms/[id]/handlers/route.ts

import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { titleCase, validateHandlerContact } from "@/lib/utils";
import { setAgencySolicitorCc, resolveSolicitorContactsForAgency } from "@/lib/services/solicitor-cc";
import { getAccessScope, scopeOwnershipWhere } from "@/lib/security/access-scope";

// GET /api/solicitor-firms/[id]/handlers
export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getServerSession(authOptions);
  if (!session?.user) return NextResponse.json({ error: "Unauthorised" }, { status: 401 });

  const { id } = await params;

  const firm = await prisma.solicitorFirm.findUnique({ where: { id, isDemo: false } });
  if (!firm) return NextResponse.json({ error: "Not found" }, { status: 404 });

  const handlers = await prisma.solicitorContact.findMany({
    where: { firmId: id, isDemo: false, firm: { isDemo: false } },
    orderBy: { name: "asc" },
    select: { id: true, name: true, phone: true, email: true, secondaryEmail: true },
  });

  // Resolve the EFFECTIVE details for the caller's agency so the picker shows (and
  // captures) the agency's own corrected name/phone/email, not the stale shared
  // values. Agency users key to their own agency; internal staff / a progression
  // business key to the SALE's agency when editing on its behalf (an in-scope,
  // outsourced file), mirroring the PATCH route — hence the optional transactionId.
  let agencyId = session.user.agencyId;
  if (!agencyId) {
    const transactionId = new URL(req.url).searchParams.get("transactionId");
    const scope = getAccessScope(session);
    if (scope.kind !== "agency" && transactionId) {
      const tx = await prisma.propertyTransaction.findFirst({
        where: scopeOwnershipWhere(scope, transactionId),
        select: { agencyId: true, serviceType: true },
      });
      if (tx && tx.serviceType === "outsourced" && tx.agencyId) agencyId = tx.agencyId;
    }
  }

  const effMap = await resolveSolicitorContactsForAgency(handlers, agencyId);
  // CC is editable by the agent only when the solicitor hasn't set their own
  // gospel value (and we have an agency to store the override against).
  const withCc = handlers.map((h) => {
    const eff = effMap.get(h.id);
    return {
      id: h.id,
      name: eff?.name ?? h.name,
      phone: eff?.phone ?? h.phone,
      email: eff?.email ?? h.email,
      secondaryEmail: eff?.secondaryEmail ?? null,
      ccEditable: !(h.secondaryEmail && h.secondaryEmail.trim()) && !!agencyId,
    };
  });

  return NextResponse.json(withCc);
}

// POST /api/solicitor-firms/[id]/handlers  — add handler to existing firm
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getServerSession(authOptions);
  if (!session?.user) return NextResponse.json({ error: "Unauthorised" }, { status: 401 });

  const { id } = await params;
  const { name, role, phone, email, secondaryEmail } = await req.json();
  if (!name?.trim()) return NextResponse.json({ error: "Name required" }, { status: 400 });

  const contactError = validateHandlerContact(phone, email);
  if (contactError) return NextResponse.json({ error: contactError }, { status: 400 });

  const firm = await prisma.solicitorFirm.findUnique({ where: { id, isDemo: false } });
  if (!firm) return NextResponse.json({ error: "Not found" }, { status: 404 });

  // Per-agency CC (Fix 1): the handler row itself no longer carries the
  // agency-entered CC. The solicitor's own secondaryEmail (set in their portal)
  // is the gospel field and starts empty; any CC the agency enters here is stored
  // as THIS agency's private override, so it never leaks to other agencies.
  const handler = await prisma.solicitorContact.create({
    data: {
      firmId: id,
      name: titleCase(name.trim()),
      role: role?.trim() || null,
      phone: phone?.trim() || null,
      email: email?.trim().toLowerCase() || null,
    },
  });

  const cc = secondaryEmail?.trim().toLowerCase() || null;
  const agencyId = session.user.agencyId;
  if (cc && agencyId) {
    await setAgencySolicitorCc({ id: handler.id, secondaryEmail: null }, agencyId, cc).catch(() => {});
  }

  return NextResponse.json({ ...handler, secondaryEmail: agencyId ? cc : null }, { status: 201 });
}
