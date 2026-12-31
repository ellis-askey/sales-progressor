// Match the Client Care contact form on the current side. Changes stay in
// the transaction that consumes the one-use human approval.
import type { Prisma } from "@prisma/client";
import { z } from "zod";
import { FileRefusal } from "@/lib/mcp/actions/reviewed-file";
import type { CareRequest } from "@/lib/mcp/care-tools-canonical";
import { scopeOwnershipWhere, type AccessScope } from "@/lib/security/access-scope";
import type { Side } from "@/components/focus/client-care/care";
import { createContactForScope, updateContactForScope } from "./contacts";
import { findFirstPairwiseConflict } from "@/lib/contacts/dedupe";
import { touchLastActivity } from "./activity";

const edit = z.object({
  contactRef: z.string().min(1).optional(), name: z.string().trim().min(1),
  email: z.union([z.literal(""), z.string().email()]).optional(), phone: z.string().trim().optional(),
});
type Edit = z.infer<typeof edit>;

export function careContactEdits(row: Side, request: CareRequest, lines: Array<{ label: string; value: string }>) {
  const parsed = z.array(edit).min(1).safeParse(request.people);
  if (!parsed.success) throw new FileRefusal("Give a name with a valid email or phone for each person. Leave out fields you want to keep.");
  const people = parsed.data;
  if (findFirstPairwiseConflict(people)) throw new FileRefusal("The same email or phone is listed twice. Check the people on this side.");
  const ids = new Set<string>();
  for (const person of people) {
    const current = row.people.find(p => p.id === person.contactRef);
    if (row.people.length === 0) {
      if (people.length !== 1 || person.contactRef) throw new FileRefusal("Add just the first contact on this side, without a contact reference.");
    } else {
      if (!current || !person.contactRef || ids.has(person.contactRef)) {
        throw new FileRefusal("Select each current person on this side only once. Refresh Client Care.");
      }
      ids.add(person.contactRef);
    }
    if (!(person.email ?? current?.email) && !(person.phone ?? current?.phone)) {
      throw new FileRefusal("Each person needs an email address or phone number.");
    }
    lines.push(
      { label: current ? "Update" : "Add", value: current && current.name !== person.name ? current.name + " to " + person.name : person.name },
      { label: "Email", value: person.email === undefined && current ? "Keep unchanged" : person.email || (current?.email ? "Remove email" : "None") },
      { label: "Phone", value: person.phone === undefined && current ? "Keep unchanged" : person.phone || (current?.phone ? "Remove phone" : "None") },
    );
  }
  return people;
}

export async function saveCareContacts(db: Prisma.TransactionClient, scope: AccessScope, actorId: string, request: CareRequest, people: Edit[]) {
  const transactionId = request.saleRef;
  for (const p of people) {
    // Client Care normalises phone numbers for display. Keep the exact saved
    // value of an omitted field, from the locked row, without sending it to chat.
    const current = p.contactRef ? await db.contact.findFirstOrThrow({
      where: { id: p.contactRef, propertyTransactionId: transactionId, isPrincipal: true,
        roleType: request.side === "Seller" ? "vendor" : "purchaser", transaction: scopeOwnershipWhere(scope, transactionId) },
      select: { email: true, phone: true },
    }) : null;
    const details = { name: p.name, email: (p.email ?? current?.email) || null, phone: (p.phone ?? current?.phone) || null };
    const result = p.contactRef
      ? await updateContactForScope({ ...details, id: p.contactRef, transactionId }, scope, db)
      : await createContactForScope({ ...details, roleType: request.side === "Seller" ? "vendor" : "purchaser", propertyTransactionId: transactionId }, scope, db);
    if (!result.ok) throw new FileRefusal("These details conflict with a contact on this sale. No changes were made. Check all names, email addresses and phone numbers.");
    await db.outboundMessage.create({ data: {
      transactionId, type: "internal_note", contactIds: [], content: p.name + "'s contact details updated.",
      createdById: actorId, isAuditNote: true, visibleToClient: false,
    } });
  }
  await touchLastActivity(transactionId, db);
}
