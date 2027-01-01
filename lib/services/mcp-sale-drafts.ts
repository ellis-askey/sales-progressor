import "server-only";
import { randomUUID } from "node:crypto";
import type { Prisma } from "@prisma/client";
import { checkFile, fieldTitle, memoFlags, validateEmail, validatePhone } from "@/components/add-sale/file-model";
import { hashPayload } from "@/lib/mcp/actions/persistence";
import { safeActivityInput } from "@/lib/mcp/secure-copy";
import { agencyOutsourcesToTsp } from "@/lib/agency/default-progressed-by";
import { findContactConflict, phoneToCanonicalDigits } from "@/lib/contacts/dedupe";
import { looksLikeBusiness } from "@/lib/contacts/business";
import { outsourcedIntakeEnabled, progressionBusinessesEnabled } from "@/lib/progression/flags";
import { attachment, money } from "@/lib/sale-intake/input";
import { ownsObject } from "@/lib/sale-intake/transfers";
import { draftRef, saleDraftsEnabled, type DraftChange } from "@/lib/mcp/actions/sale-draft-requests";
import type { AccountPlan } from "@/lib/mcp/actions/account-requests";
import type { Membership } from "@/lib/mcp/oauth/permissions";

type Tx = Prisma.TransactionClient;
type Author = Membership & { id: string };
type Data = Record<string, unknown>;
const object = (v: unknown): v is Data => !!v && typeof v === "object" && !Array.isArray(v);
const value = (v: unknown) => (typeof v === "string" || typeof v === "number") ? String(v).slice(0, 350) : "";
const roles = ["buyer", "buyer2", "buyer3", "buyer4", "seller", "seller2", "seller3", "seller4"];
const fields = { street: "street", town: "town", postcode: "pc", pricePounds: "price", tenure: "tenure" } as const;
const labels = { street: "Street", town: "Town", postcode: "Postcode", pricePounds: "Price in pounds",
  tenure: "Tenure", funding: "Funding", name: "Name", phone: "Phone", email: "Email",
  company: "Company", representative: "Representative" };
const contacts = { name: "", phone: "Phone", email: "Email", company: "Company", representative: "Rep" } as const;
const keys = <T extends object>(data: T) => Object.keys(data) as Array<keyof T>;

async function workspace(db: Tx, user: Author) {
  if (!saleDraftsEnabled()) throw new Error();
  const { id: authorId, agencyId, progressionBusinessId } = user;
  if (agencyId && !progressionBusinessId && ["director", "negotiator"].includes(user.role)) {
    return { authorId, workspace: "agency:" + agencyId, agencies: [agencyId] };
  }
  if (agencyId || !progressionBusinessId || user.role !== "sales_progressor" ||
      !["owner", "progressor"].includes(user.progressionBusinessRole ?? "") || !progressionBusinessesEnabled()) throw new Error();
  // Same active client set as the New sale picker. Fee eligibility is checked
  // separately when a real sale is created. account() has checked isTsp.
  const links = await db.progressionBusinessClient.findMany({
    where: { progressionBusinessId, removedAt: null }, select: { agencyId: true, id: true, updatedAt: true },
  });
  return { authorId, workspace: "business:" + progressionBusinessId, agencies: links.map(l => l.agencyId), links };
}

const select = { id: true, revision: true, updatedAt: true, payload: true, agencyId: true,
  agency: { select: { name: true } } } as const;
type Row = Prisma.SaleIntakeGetPayload<{ select: typeof select }>;

function record(row: Pick<Row, "id" | "payload">) {
  const payload = row.payload;
  if (!object(payload) || !object(payload.d)) throw new Error();
  const d: Data = payload.d;
  const attached = !!(d.memo || d.file || d.picture || d.undoPaper ||
    (Array.isArray(d.papers) ? d.papers.length : d.papers) || payload.legacyMemo);
  const legacy = row.id.startsWith("legacy-");
  return { payload, d, attached, legacy };
}

// Use New sale's saved-field checks only. The live editor also checks
// unfinished edits, chain, recipients and charges before submission.
const canCheck = /^(?:street|town|pc|price|tenure|(?:buyer|seller)[2-4]?(?:Email|Phone|Rep)?)$/;
const contactField = /^(buyer|seller)([2-4]?)(Email|Phone|Rep)?$/;
function flags(d: Data): string[] {
  if (d.checks!=null && (!Array.isArray(d.checks) || d.checks.some(k => typeof k!=="string"))) throw new Error();
  return memoFlags(d) as string[];
}
function draftChecks(d: Data, payload: Data, legacy: boolean) {
  const issues: unknown[][] = checkFile(d, payload.fund, payload.out === true);
  const marked = flags(d);
  const memoChecks = marked.map(key => canCheck.test(key) && Object.hasOwn(d,key) && !legacy && !!d.memo
    ? { field:key, label:fieldTitle(key) } : { inTsp:true });
  // Never return arbitrary field keys, invitation text or source material.
  const pending = issues.flatMap(([key]) => {
    if (typeof key !== "string" || key.startsWith("verify:")) return [];
    if (key==="property" || key==="fund" || key==="tenure") return [key];
    if (roles.includes(key)) return [key+"Details"];
    if (/^(buyer|seller)(Law|Broker)$/.test(key)) return [key];
    return ["inTsp"];
  });
  return { memoChecks, pending, finalReview:"Check any unfinished edits, invitations, links and charges in New sale before submitting." };
}

function confirmDetail(d: Data, payload: Data, key: string, raw: string,
  rows: {label:string; value:string}[], author: string, id: string) {
  const marked = flags(d);
  if (!canCheck.test(key) || (typeof d[key]!=="string" && typeof d[key]!=="number") || !Object.hasOwn(d,key) || !marked.includes(key) ||
      String(d[key]).length>350 || !safeActivityInput(raw) || !safeActivityInput(value(d[key])) || /[<>]/.test(raw+value(d[key]))) throw new Error();
  const memo=attachment.parse(d.memo);
  if (!ownsObject(author,id,memo.path) || memo.path!==memo.path.trim() || !memo.path.endsWith("."+
      (memo.type==="application/pdf"?"pdf":memo.type.slice(6)))) throw new Error();
  let next = raw.trim();
  if (!next || (key==="street" && next.length<3) || (key.endsWith("Email") && !validateEmail(next)) ||
      (key.endsWith("Phone") && !validatePhone(next))) throw new Error();
  if (key==="price") {
    const price=next.replace(/^(?:GBP|£)\s*/i,"");
    if (!/^(?:\d{1,10}|\d{1,3}(?:,\d{3}){1,3})(?:\.\d{1,2})?$/.test(price)) throw new Error();
    const amount=Number(price.replaceAll(",",""));
    if (amount<=0 || amount>=1e10) throw new Error();
    next=String(amount);
  }
  if (key==="pc") {
    if (!/^[A-Z]{1,2}\d[A-Z\d]?\s*\d[A-Z]{2}$/i.test(next)) throw new Error();
    next=next.toUpperCase().replace(/\s*(\d[A-Z]{2})$/," $1");
  }
  if (key==="tenure") {
    if (next!=="Leasehold" && next!=="Freehold") throw new Error();
    if (next==="Freehold") {
      if (d.share || d.sharedOwnership) rows.push({label:"Tenure",value:"Clear share of freehold and shared ownership."});
      d.share=false; d.sharedOwnership=false;
    } else {
      if (d.managed) rows.push({label:"Tenure",value:"Clear the managed freehold setting."});
      d.managed=false;
    }
  }
  const changed = next!==value(d[key]);
  const contact=contactField.exec(key);
  if (changed && contact) {
    const slot=contact[1]+contact[2];
    const copies=object(payload.mail) && object(payload.mail.copies) ? payload.mail.copies : {};
    if (object(payload.edits) && Object.hasOwn(payload.edits,slot)) throw new Error();
    if ((!contact[3] || contact[3]==="Email") && Object.keys(copies).some(k=>k.startsWith(slot+"|"))) throw new Error();
    if (contact[3]==="Email") {
      if (d[slot+"Invite"]) rows.push({label:"Invitation",value:"Turn off the invitation for this person. Check the new address in TSP."});
      d[slot+"Invite"]=false;
    } else if (!contact[3] && d[slot+"Invite"]) throw new Error();
  }
  // Clearing a saved photo is a separate decision in the notebook.
  if (changed && ["pc","street","town"].includes(key) && (d.picture || d.photo || d.photoBlob)) throw new Error();
  const label = fieldTitle(key) + (key==="price" ? " (£)" : "");
  rows.push({label:"Check against the memorandum",value:label},{label:"Saved value",value:value(d[key])},
    {label:"Confirm",value:next},{label:"Effect",value:"Clear this check only. The document stays private."});
  d[key]=next;
  if (contact) personChecks(d,contact[1]+contact[2]);
  d.checks=marked.filter(k=>k!==key);
}

export function draftSummary(row: Row, detail: boolean) {
  const { payload, d, attached, legacy } = record(row);
  // Project explicit scalar fields only. The notebook also stores memo text,
  // upload paths, edited messages and presentation state. Never return that JSON.
  const summary = { draftRef: row.id, revision: row.revision, updatedAt: row.updatedAt.toISOString(),
    clientRef: row.agencyId, agency: row.agency.name, street: value(d.street), town: value(d.town), postcode: value(d.pc),
    hasAttachments: attached, hasMemorandum: !legacy && !!d.memo, canDiscard: !attached && !legacy, finishInTsp: true };
  if (!detail) return summary;
  return { ...summary, ...draftChecks(d,payload,legacy), pricePounds: value(d.price), tenure: value(d.tenure), funding: value(payload.fund),
    people: roles.flatMap(k => {
      const name = value(d[k]), phone = value(d[k + "Phone"]), email = value(d[k + "Email"]);
      const representative = value(d[k + "Rep"]);
      if (!name && !phone && !email && !representative) return [];
      return [{ side: k.startsWith("buyer") ? "buyer" : "seller", position: Number(k.slice(-1)) || 1, name,
        phone, email, company: d[k + "Company"] === true || (d[k + "Company"] == null && looksLikeBusiness(name)),
        representative }];
    }) };
}

// Use exactly the New sale workspace, including live client links. Only
// the server may choose joint buyers and storage objects from a revision.
export async function locateReplacementDraft(
  db: Tx, me: Author, ref: { draftRef: string; revision: number },
  file: { id: string; agencyId: string; propertyAddress: string; photoStoragePath: string | null },
  buyer: { name: string; email: string | null; phone: string | null },
) {
  const { authorId, workspace: space, agencies, links } = await workspace(db, me);
  if (ref.draftRef.startsWith("legacy-") || !agencies.includes(file.agencyId)) throw new Error();
  const { prepareTransfer } = await import("@/lib/sale-intake/transfers");
  const transfer = await prepareTransfer({ id: ref.draftRef, revision: ref.revision }, file, authorId, buyer,
    { db, workspace: space });
  const { first, documents, picture, others, row } = transfer;
  const { payload, d } = record(row);
  // No silent disposal of a removed attachment or replacement of a photo.
  if (d.undoPaper || d.file || payload.legacyMemo || (picture && file.photoStoragePath)) throw new Error();
  const files = [...documents, ...(picture ? [picture] : [])];
  if (new Set(files.map(f => f.path)).size !== files.length ||
      files.some(f => !f.path.endsWith("." + (f.type === "application/pdf" ? "pdf" : f.type.slice(6))) ||
        !f.name.trim() || /[\\/]/.test(f.name))) throw new Error();
  if (!first || !value(d.buyer).trim() || first.name.toLowerCase() !== buyer.name.toLowerCase() ||
      (first.email || "").toLowerCase() !== (buyer.email || "").toLowerCase() ||
      phoneToCanonicalDigits(first.phone) !== phoneToCanonicalDigits(buyer.phone)) throw new Error();
  const sellers = await db.contact.findMany({ where: { propertyTransactionId: file.id, roleType: "vendor" },
    select: { name: true, phone: true, email: true } });
  if ([first, ...others].some(p => findContactConflict(p, sellers))) throw new Error();
  return { transfer, link: links?.find(l => l.agencyId === file.agencyId) };
}

export async function locateDraftMemo(db: Tx, me: Author, ref: { draftRef: string; revision: number }) {
  const { authorId, workspace: space, agencies, links } = await workspace(db, me);
  if (ref.draftRef.startsWith("legacy-")) throw new Error();
  const row = await db.saleIntake.findFirstOrThrow({
    where: { id: ref.draftRef, revision: ref.revision, authorId, workspace: space, agencyId: { in: agencies }, saleId: null },
    select,
  });
  const { d } = record(row);
  const memo = attachment.parse(d.memo);
  const suffix = memo.type === "application/pdf" ? "pdf" : memo.type.slice(6);
  if (!ownsObject(authorId, row.id, memo.path) || !memo.path.endsWith("." + suffix) ||
      memo.size > 3 * 1024 * 1024 || !memo.name.trim() || /[\u0000-\u001f\u007f]/.test(memo.name)) throw new Error();
  return {
    memo, draftRef: row.id, revision: row.revision, updatedAt: row.updatedAt.toISOString(), agencyId: row.agencyId,
    client: row.agency.name, relationship: links?.find(l => l.agencyId === row.agencyId) ?? null,
    address: [value(d.street), value(d.town), value(d.pc)].filter(Boolean).join(", ") || "No address entered",
  };
}

export async function readSaleDrafts(db: Tx, me: Author, options: { draftRef?: string; offset?: number; earlier?:boolean }) {
  if (options.earlier) {
    const { earlierDrafts }=await import("./mcp-earlier-drafts");
    return earlierDrafts(db,me,options);
  }
  const { authorId, workspace: space, agencies } = await workspace(db, me);
  const where = { authorId, workspace: space, agencyId: { in: agencies }, saleId: null };
  if (options.draftRef) {
    if (options.offset !== undefined) throw new Error();
    const row = await db.saleIntake.findFirst({ where: { ...where, id: options.draftRef }, select });
    if (!row) throw new Error();
    return { draft: draftSummary(row, true) };
  }
  const offset = options.offset ?? 0;
  const rows = await db.saleIntake.findMany({ where, select, orderBy: [{ updatedAt: "desc" }, { id: "asc" }],
    skip: offset, take: 26 });
  return { drafts: rows.slice(0, 25).filter(r => draftRef.safeParse(r.id).success).map(r => draftSummary(r, false)),
    nextOffset: rows.length > 25 ? offset + 25 : null };
}

async function startDraft(db: Tx, user: Author, agencyId: string) {
  const agency = await db.agency.findUniqueOrThrow({ where: { id: agencyId }, select: { name: true, connectedToTsp: true } });
  const business = !!user.progressionBusinessId;
  // Mirror New sale's default for an invited agency, as distinct from one
  // which made the connection itself. Leave an ambiguous provider unselected.
  const links = business ? [] : await db.progressionBusinessClient.findMany({
    where: { agencyId, removedAt: null }, orderBy: { createdAt: "asc" }, take: 2,
    select: { progressionBusinessId: true, provisionedByBusiness: true },
  });
  const tsp = !business && !links.length && agencyOutsourcesToTsp(agency) && outsourcedIntakeEnabled();
  const provider = links.length === 1 ? links[0].progressionBusinessId : tsp ? "tsp" : "";
  const d: Data = { id: "typed", street: "", town: "", pc: "", price: "", tenure: "", buyer: "", seller: "",
    buyerEmail: "", sellerEmail: "", bFirm: "", sFirm: "", basis: "fixed", vat: "plus", provider };
  const payload: Data = { d, fund: "", entry: business ? "client" : "new", agencyId, mail: { copies: {} },
    out: !!links[0]?.provisionedByBusiness || tsp };
  return { agencyName: agency.name, payload, d };
}

function personChecks(d: Data, key: string) {
  const entry = (prefix: string) => ({
    name: value(d[prefix]), phone: value(d[prefix + "Phone"]), email: value(d[prefix + "Email"]),
  });
  const who = entry(key);
  const { name, phone, email } = who;
  if (!name && (phone || email || d[key + "Rep"])) throw new Error();
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error();
  if (phone && (!/^\+?[\s()\d.-]+$/.test(phone) || !/^\d{7,15}$/.test(phoneToCanonicalDigits(phone) ?? ""))) throw new Error();
  if (findContactConflict(who, roles.filter(k => k !== key).map(entry))) throw new Error();
}

export async function saleDraftPlan(db: Tx, user: Author, change: DraftChange): Promise<AccountPlan> {
  if (change.operation==="earlierProperty" || change.operation==="earlierPerson" || change.operation==="discardEarlier") {
    const { earlierDraftPlan }=await import("./mcp-earlier-drafts");
    return earlierDraftPlan(db,user,change);
  }
  const { authorId, workspace: space, agencies, links } = await workspace(db, user);
  const owner = { authorId, workspace: space };
  const paths: [string][] = [["/agent/transactions/new"]];
  const creating = change.operation === "start";
  const existing = creating ? null : await db.saleIntake.findFirst({
    where: { ...owner, agencyId: { in: agencies }, id: change.draftRef, revision: change.revision, saleId: null }, select,
  });
  if (!creating && !existing) throw new Error();
  if (creating && user.agencyId && change.clientRef) throw new Error();
  const agencyId = existing?.agencyId ?? user.agencyId ?? (creating ? change.clientRef : null);
  if (!agencyId || !agencies.includes(agencyId)) throw new Error();
  const saved = existing ? record(existing) : null;
  const fresh = !existing ? await startDraft(db, user, agencyId) : null;
  const payload: Data = { ...(saved?.payload ?? fresh!.payload) };
  const d: Data = { ...(saved?.d ?? fresh!.d) };
  const link = links?.find(l => l.agencyId === agencyId);
  const state = { ...owner, agencyId, ref: existing?.id, revision: existing?.revision ?? 0,
    link: link?.id, relationshipChanged: link?.updatedAt.getTime(),
    updated: existing?.updatedAt.getTime(), provider: value(d.provider), out: payload.out === true,
    ...(change.operation==="confirmMemoDetail" && saved && { checked:hashPayload(saved.payload) }) };
  const rows = [{ label: "Agency", value: existing?.agency.name ?? fresh!.agencyName }];
  const where = { ...owner, agencyId, id: existing?.id, saleId: null, revision: existing?.revision };
  if (existing) {
    rows.push({ label: "Draft", value: [d.street, d.town, d.pc].map(value).filter(Boolean).join(", ") || "New sale" },
      { label: "Saved", value: existing.updatedAt.toISOString() });
  }
  if (change.operation === "propertyInformation") {
    if (!existing || !saved || saved.legacy) throw new Error();
    const { locationForLookup, lookupRows } = await import("./mcp-property-information");
    const { isMcpDeliveryLive } = await import("./mcp-controls");
    // Bind to the current draft and lookup setting.
    const place = locationForLookup(value(d.street)+", "+value(d.pc));
    const live = await isMcpDeliveryLive();
    const version = { ...state, place, live };
    rows.push(...lookupRows(place,live,false));
    return { heading:"Check public records for this draft", rows, state:version,
      bodyLabel:"New sale", body:"Only the listed details go to the registers. Check the building and flat. A match may be approximate. No document, client or offer details are sent. The draft stays unchanged.",
      apply:async()=>({draftLookup:{live,snapshot:hashPayload(version)}}) };
  }
  if (change.operation === "discard") {
    // Storage cleanup and legacy retirement belong to the signed-in notebook.
    if (!existing || !saved || saved.attached || saved.legacy) throw new Error();
    rows.push({ label: "Permanent removal", value: "Delete this unfinished draft, including saved people, chain and invitation edits. You cannot undo this." });
    return { heading: "Discard a private sale draft", rows, state, apply: async () => {
      const deleted = await db.saleIntake.deleteMany({ where });
      if (deleted.count !== 1) throw new Error();
      return { draft: { discarded: true }, paths };
    } };
  }

  let edits = 0;
  const write = (target: Data, key: string, label: string, next: string | boolean | undefined) => {
    if (next === undefined) return;
    const show = (x: unknown) => typeof x === "boolean" ? x ? "Yes" : "No" : value(x) || "Empty";
    const previous = target[key];
    if (next === previous || (next === "" && previous == null)) return;
    if (!creating) rows.push({ label: "Previous " + label.toLowerCase(), value: show(previous) });
    rows.push({ label, value: show(next) });
    target[key] = next;
    edits++;
  };
  const confirmation=change.operation==="confirmMemoDetail";
  if (confirmation) {
    if (!saved || !existing || saved.legacy) throw new Error();
    confirmDetail(d,payload,change.field,change.value,rows,owner.authorId,existing.id);
    edits++;
  } else if (change.operation === "person") {
    const p = change.person;
    const key = p.side + (p.position === 1 ? "" : p.position);
    const title = (p.side === "buyer" ? "Buyer " : "Seller ") + p.position;
    rows.push({ label: title, value: value(d[key]) || "New contact" });
    // A custom invitation is tied to a particular recipient. Review any
    // recipient change through the original editor if it has been customised.
    const copies = object(payload.mail) && object(payload.mail.copies) ? payload.mail.copies : {};
    if ((p.name !== undefined || p.email !== undefined) &&
        (d[key + "Invite"] || Object.keys(copies).some(k => k.startsWith(key + "|")))) throw new Error();
    for (const name of keys(contacts)) write(d, key + contacts[name], labels[name], p[name]);
    personChecks(d, key);
  } else {
    if (change.pricePounds !== undefined) money(change.pricePounds);
    for (const name of keys(fields)) write(d, fields[name], labels[name], change[name]);
    write(payload, "fund", labels.funding, change.funding);
  }
  if (!edits) throw new Error();
  payload.d = d;
  if (creating) payload.s = { ...d };
  // Require the usual in-app review, including chain, fees and invitation
  // recipients. No submission or document storage operation is available here.
  payload.review = false;
  payload.check = "Review details in New sale";
  // Preserve the notebook's path and request limits even though the assistant
  // cannot supply or replace any attachment metadata.
  const pathsInDraft = [d.memo, d.picture, d.undoPaper, ...(Array.isArray(d.papers) ? d.papers : [])]
    .filter(Boolean).map(item => attachment.parse(item).path);
  if (pathsInDraft.length > 33 || pathsInDraft.some(p => !existing || !ownsObject(authorId, existing.id, p))) throw new Error();
  const input = { op: "save", id: existing?.id ?? "0".repeat(36), revision: state.revision, agencyId, payload };
  if (JSON.stringify(input).length > 600000) throw new Error();
  const content = payload as Prisma.InputJsonObject;
  rows.push({ label: "Private draft", value: "Only you can reopen it. No live sale, messages or charges." });
  return { heading: creating ? "Start a private sale draft" : confirmation ? "Check one memorandum detail" : "Update a private sale draft", rows, state, apply: async () => {
    if (creating) {
      const row = await db.saleIntake.create({ data: { ...owner, agencyId, id: randomUUID(), payload: content },
        select: { id: true, revision: true } });
      return { paths, draft: { draftRef: row.id, revision: row.revision } };
    }
    if (!existing) throw new Error();
    const result = await db.saleIntake.updateMany({ where, data: { revision: { increment: 1 }, payload: content } });
    if (result.count !== 1) throw new Error();
    return { paths, draft: { draftRef: existing.id, revision: existing.revision + 1 } };
  } };
}
