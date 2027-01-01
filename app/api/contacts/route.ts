import { assignedTransactionWhere } from "@/lib/security/access-scope";
// app/api/contacts/route.ts
// POST: create a contact on a transaction
// PATCH: update a contact's details
// DELETE: remove a contact

import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { createContact, deleteContact, ContactHistoryError } from "@/lib/services/contacts";
import { ContactRole } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { getAccessScope } from "@/lib/security/access-scope";

export async function POST(req: NextRequest) {
  const session = await getServerSession(authOptions);
  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorised" }, { status: 401 });
  }

  const body = await req.json();
  const { propertyTransactionId, name, phone, email, roleType } = body;

  if (!propertyTransactionId || !name || !roleType) {
    return NextResponse.json({ error: "Missing required fields" }, { status: 400 });
  }

  if (!Object.values(ContactRole).includes(roleType)) {
    return NextResponse.json({ error: "Invalid role type" }, { status: 400 });
  }

  try {
    const contact = await createContact(
      { propertyTransactionId, name, phone, email, roleType },
      getAccessScope(session)
    );
    return NextResponse.json(contact, { status: 201 });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Failed to create contact";
    return NextResponse.json({ error: message }, { status: 403 });
  }
}

export async function PATCH(req: NextRequest) {
  const session = await getServerSession(authOptions);
  if (!session?.user) return NextResponse.json({ error: "Unauthorised" }, { status: 401 });

  const body = await req.json();
  const { id, name, phone, email } = body;

  if (!id || !name?.trim()) {
    return NextResponse.json({ error: "Missing required fields" }, { status: 400 });
  }

  const scope = getAccessScope(session);
  const contactWhere =
    scope.kind === "all"      ? { id } :
    scope.kind === "platform" ? { id } :
    scope.kind === "assigned" ? { id, transaction: assignedTransactionWhere(scope) } :
    scope.kind === "business" ? { id, transaction: { progressionBusinessId: scope.businessId } } :
    scope.kind === "demo"     ? { id, transaction: { id: { in: scope.transactionIds }, isDemo: true } } :
                                 { id, transaction: { agencyId: scope.agencyIds[0] } };
  const existing = await prisma.contact.findFirst({
    where: contactWhere,
    select: { id: true },
  });
  if (!existing) return NextResponse.json({ error: "Not found" }, { status: 404 });

  const updated = await prisma.contact.update({
    where: { id },
    data: {
      name: name.trim(),
      phone: phone?.trim() || null,
      email: email?.trim() || null,
    },
  });

  return NextResponse.json(updated);
}

export async function DELETE(req: NextRequest) {
  const session = await getServerSession(authOptions);
  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorised" }, { status: 401 });
  }

  const { searchParams } = new URL(req.url);
  const contactId = searchParams.get("id");

  if (!contactId) {
    return NextResponse.json({ error: "Missing contact id" }, { status: 400 });
  }

  try {
    await deleteContact(contactId, getAccessScope(session), session.user);
    return NextResponse.json({ success: true });
  } catch (err: unknown) {
    if (err instanceof ContactHistoryError) return NextResponse.json({ error: err.message }, { status: 409 });
    return NextResponse.json({ error: "Cannot remove this contact." }, { status: 403 });
  }
}
