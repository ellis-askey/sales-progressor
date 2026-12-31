import "server-only";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { fileReply, FileRefusal } from "@/lib/mcp/actions/reviewed-file";
import { liveContacts } from "@/lib/mcp/repo/current-buyer";
import { resolveOwnOnwardFileId } from "./onward";
import { matchTwin } from "./portal-twin";
import { currentSale, reviewedState, reviewSaleChange, type SaleClient, type SaleDb, type SaleReview } from "./mcp-reviewed-sale";

const side = z.enum(["onward_purchase", "related_sale"]);
export const matchPeople = z.enum(["onward_purchase", "related_sale", "either"]);
const id = z.string().min(1);
export const personPair = z.object({ side, contactRef: id, neighbourRef: id, neighbourContactRef: id }).strict();
const request = z.object({ saleRef: id, action: z.literal("match_person"), match: personPair }).strict();
export type PersonMatch = z.infer<typeof request>;
const unavailable = () => new FileRefusal("Check both files, the current people and their portal access in TSP.");
const label = (person: { roleType: string }) => person.roleType === "vendor" ? "Seller" : "Buyer";

async function people(db: SaleDb, ctx: SaleClient, saleId: string, roleType: "purchaser" | "vendor") {
  const { sale } = await currentSale(db, ctx, saleId);
  if (sale.status !== "active" && sale.status !== "on_hold") throw unavailable();
  const { chainLinkId } = await db.propertyTransaction.findUniqueOrThrow({ where: { id: saleId }, select: { chainLinkId: true } });
  if (!chainLinkId) throw unavailable();
  const link = await db.chainLink.findFirstOrThrow({ where: { id: chainLinkId, transactionId: saleId },
    select: { id: true, chainId: true, position: true, branchKey: true } });
  // Mirror the native matcher across every record, including a former buyer
  // whose name might otherwise make an apparent match ambiguous. Only expose
  // a current eligible person on the facing side. Never fetch a portal token.
  const [all, eligible] = await Promise.all([
    db.contact.findMany({ where: { propertyTransactionId: saleId },
      select: { id: true, name: true, email: true }, orderBy: { id: "asc" } }),
    db.contact.findMany({ where: { propertyTransactionId: saleId, roleType, portalEligible: true,
      personGroupId: null, ...liveContacts(sale.activeBuyerRoundId) },
      select: { id: true, name: true, email: true, roleType: true, updatedAt: true, companyName: true },
      orderBy: { id: "asc" } }),
  ]);
  return { sale, link, candidates: all.map(c => ({ ...c, portalToken: null })), eligible };
}

async function pairContext(db: SaleDb, ctx: SaleClient, saleRef: string, direction: z.infer<typeof side>) {
  const above = direction === "onward_purchase";
  const own = await people(db, ctx, saleRef, above ? "vendor" : "purchaser");
  const neighbour = await resolveOwnOnwardFileId(saleRef, direction, db);
  if (!neighbour || saleRef === neighbour) throw unavailable();
  const other = await people(db, ctx, neighbour, above ? "purchaser" : "vendor");
  // The portal can traverse in either direction. Both pointers must agree.
  if (other.link.chainId !== own.link.chainId || other.link.branchKey !== own.link.branchKey ||
      other.link.position !== own.link.position + (above ? -1 : 1) ||
      await db.chainLink.count({ where: { chainId: own.link.chainId,
        position: { in: [own.link.position, other.link.position] } } }) !== 2 ||
      await resolveOwnOnwardFileId(neighbour, above ? "related_sale" : "onward_purchase", db) !== saleRef) {
    throw unavailable();
  }
  const ours = own.eligible.filter(c => !matchTwin(c, other.candidates));
  const theirs = other.eligible.filter(c => !matchTwin(c, own.candidates));
  return { own, other, ours, theirs };
}

export async function readPeople(ctx: SaleClient, saleRef: string, direction: z.infer<typeof matchPeople>) {
  const directions = direction === "either" ? side.options : [direction];
  const choices = [];
  const option = (c: { id: string; name: string; roleType: string }) =>
    ({ contactRef: c.id, name: c.name, role: label(c) });
  for (const which of directions) {
    try {
      const { own, other, ours, theirs } = await pairContext(prisma, ctx, saleRef, which);
      if (ours.length && theirs.length) choices.push({ side: which, saleRef, address: own.sale.propertyAddress,
        neighbourRef: other.sale.id, neighbourAddress: other.sale.propertyAddress,
        people: ours.map(option), neighbourPeople: theirs.map(option) });
    } catch { /* Unavailable and out of scope look identical. */ }
  }
  return fileReply(choices.length ? "Ask which two records belong to the same person. Never guess. A match can allow portal confirmations on both properties." :
    "No unresolved pair available to you here. Check the linked files in TSP.", { choices });
}

async function prepare(db: SaleDb, ctx: SaleClient, input: PersonMatch): Promise<SaleReview> {
  const { saleRef, match } = input;
  const { own, other, ours, theirs } = await pairContext(db, ctx, saleRef, match.side);
  const a = ours.find(c => c.id === match.contactRef);
  const b = theirs.find(c => c.id === match.neighbourContactRef);
  if (other.sale.id !== match.neighbourRef || !a || !b) throw unavailable();
  const person = (p: typeof a) => [p.name, p.companyName, p.email || "No email saved"].filter(Boolean).join(" · ");
  return {
    heading: "Confirm these records belong to one person",
    rows: [
      { label: "Your file", value: own.sale.propertyAddress }, { label: label(a), value: person(a) },
      { label: "Linked file", value: other.sale.propertyAddress }, { label: label(b), value: person(b) },
    ],
    body: "This person may be able to see and confirm steps on both properties through either portal. Only approve if both records are the same person. The match stays in place if a name or email changes. No invitation is sent.",
    state: { sale: own.sale, neighbour: other.sale, from: own.link, to: other.link, a, b },
    personMatch: input,
    save: async () => {
      const personGroupId = "pg_" + [a.id, b.id].sort().join("_");
      const changed = await db.contact.updateMany({ where: { OR: [
        { id: a.id, propertyTransactionId: saleRef, updatedAt: a.updatedAt },
        { id: b.id, propertyTransactionId: other.sale.id, updatedAt: b.updatedAt },
      ], personGroupId: null, portalEligible: true }, data: { personGroupId } });
      if (changed.count !== 2) throw unavailable();
      return { note: "Matched one person on the two linked files. No invitation was sent.", result: { matched: 1 } };
    },
  };
}

// Rebuild both sides before rendering or approving the private review.
export async function personMatchDisplay(ctx: SaleClient, input: PersonMatch) {
  return reviewedState(await prepare(prisma, ctx, request.parse(input))).display;
}

export async function reviewPerson(ctx: SaleClient, args: Record<string, unknown>, execute: boolean) {
  const { approvalRef, ...data } = args;
  const parsed = request.safeParse(data);
  if (!parsed.success || (execute && (typeof approvalRef !== "string" || !approvalRef))) {
    return fileReply("Choose one pair and approve it separately in TSP before saving.", { executed: false });
  }
  return reviewSaleChange(ctx, "grow_chain", parsed.data, execute ? String(approvalRef) : undefined,
    (db, fresh) => prepare(db, fresh, parsed.data));
}
