import "server-only";
import { prisma } from "@/lib/prisma";
import { titleCase, validateHandlerContact } from "@/lib/utils";
import { FileRefusal, fileReply } from "@/lib/mcp/actions/reviewed-file";
import { professionalRequest, type ProfessionalRequest } from "@/lib/mcp/actions/professional-directory";
import { checkSelection, directoryChoice } from "./professional-selection";
import { setAgencyHandlerDetails, setAgencySolicitorCc } from "./solicitor-cc";
import { currentSale, reviewedState, reviewSaleChange, type SaleClient, type SaleDb, type SaleReview } from "./mcp-reviewed-sale";

const refused = () => new FileRefusal("Check the current file, firm and person in TSP. Review one change at a time.");
const duplicate = () => new FileRefusal("Search the directory again. Choose the existing entry or check with the team before adding someone with the same name.");
const label = (v: string | null | undefined) => v?.trim() || "None";
const field = (title: string, value: string | null | undefined) => ({ label: title, value: label(value) });

async function prepare(db: SaleDb, ctx: SaleClient, request: ProfessionalRequest): Promise<SaleReview> {
  const { sale, who } = await currentSale(db, ctx, request.saleRef);
  const { directory: edit } = request;
  const ownAgency = !!who.agencyId && who.agencyId === sale.agencyId && ["director", "negotiator"].includes(who.role);
  const outsourced = !who.agencyId && who.role === "sales_progressor" && sale.serviceType === "outsourced";
  if (!ownAgency && !outsourced) throw refused();
  const rows = [field("Property", sale.propertyAddress)];
  const base = { professionalEdit: request, rows };
  const actor = { user: who.id, agency: who.agencyId, role: who.role, business: who.progressionBusinessId };

  if (edit.operation === "agency_details") {
    if (!sale.agencyId || !Object.keys(edit.changes).length) throw refused();
    const agencyId = sale.agencyId;
    const { firmId, handlerId, changes, side } = edit;
    const attached = await db.propertyTransaction.findFirst({
      where: { id: sale.id, agencyId, ...(side === "vendor" ?
        { vendorSolicitorFirmId: firmId, vendorSolicitorContactId: handlerId } :
        { purchaserSolicitorFirmId: firmId, purchaserSolicitorContactId: handlerId }) },
      select: { agency: { select: { name: true } } },
    });
    if (!attached?.agency) throw refused();
    const choice = await directoryChoice("solicitor", firmId, handlerId, db);
    const shared = await db.solicitorContact.findUniqueOrThrow({
      where: { id: handlerId, firmId, isDemo: false },
      select: { id: true, name: true, phone: true, email: true, secondaryEmail: true },
    });
    const prior = await db.solicitorContactAgencyOverride.findUnique({
      where: { agencyId_solicitorContactId: { agencyId, solicitorContactId: handlerId } },
      select: { name: true, phone: true, email: true, secondaryEmail: true, updatedAt: true },
    });
    if (changes.secondaryEmail !== undefined && shared.secondaryEmail?.trim()) {
      throw new FileRefusal("The solicitor controls their assistant address. No details were changed.");
    }
    const patch = { ...changes };
    if (patch.email) patch.email = patch.email.toLowerCase();
    if (patch.secondaryEmail) patch.secondaryEmail = patch.secondaryEmail.toLowerCase();
    rows.push(field("Agency", attached.agency.name), field("Side", side === "vendor" ? "Seller" : "Buyer"),
      field("Solicitor firm", choice.firmName), field("Shared name", shared.name));
    const titles = { name: "Name", phone: "Phone", email: "Email", secondaryEmail: "Assistant CC" };
    let changed = false;
    for (const key of ["name", "phone", "email", "secondaryEmail"] as const) {
      const previous = prior?.[key] ?? null;
      const before = key === "secondaryEmail" && shared.secondaryEmail?.trim() ? shared.secondaryEmail : previous ?? shared[key];
      const next = patch[key];
      rows.push(field(titles[key] + " now", before));
      if (next === undefined) continue;
      if (next !== previous) changed = true;
      rows.push(field(titles[key] + (next === null ? " after clearing" : " after change"), next ?? shared[key]));
    }
    if (!changed) throw refused();
    return {
      ...base, state: { sale, actor, choice, shared, prior }, heading: "Change this agency’s solicitor details",
      body: "This changes how this agency reaches this person on every file that uses them. Future email and copies may go to different people. Clearing a field restores the shared value. A solicitor can update their own details later. Other agencies keep their settings. No message is sent now.",
      save: async () => {
        const { secondaryEmail, ...details } = patch;
        if (Object.keys(details).length) await setAgencyHandlerDetails(handlerId, agencyId, details, db);
        if (secondaryEmail !== undefined) await setAgencySolicitorCc(shared, agencyId, secondaryEmail, db);
        return { note: "Agency solicitor details saved. No email sent.", result: { firmId, handlerId, agencyOnly: true } };
      },
    };
  }

  const solicitor = edit.kind === "solicitor";
  const newFirm = edit.operation === "new_firm";
  const required = newFirm ? (solicitor ? edit.firmName : titleCase(edit.firmName)) : null;
  const where = newFirm ? { name: { equals: required!, mode: "insensitive" as const }, isDemo: false }
    : { id: edit.firmId, isDemo: false };
  const select = { id: true, name: true, updatedAt: true };
  const firm = solicitor ? await db.solicitorFirm.findFirst({ where, select }) :
    await db.brokerFirm.findFirst({ where, select });
  if (newFirm && firm) throw duplicate();
  if (!newFirm) {
    if (!firm) throw refused();
    await checkSelection(db, edit.kind, firm.id);
  }
  const firmName = firm?.name ?? required!;
  rows.push(field(solicitor ? "Solicitor firm" : "Broker firm", firmName));
  const person = edit.person;
  const role = edit.operation === "add_handler" ? edit.person.role ?? null : null;
  const cc = person?.secondaryEmail?.toLowerCase() ?? null;
  if ((!solicitor && (cc || role)) || (cc && !ownAgency)) throw refused();
  if (solicitor && person) {
    const problem = validateHandlerContact(person.phone, person.email);
    if (problem) throw new FileRefusal(problem);
  }
  const keepCase = newFirm && solicitor;
  const details = person ? {
    name: keepCase ? person.name : titleCase(person.name), phone: person.phone ?? null,
    email: keepCase ? person.email ?? null : person.email?.toLowerCase() ?? null,
  } : null;
  if (details) {
    if (firm) {
      const filter = { firmId: firm.id, isDemo: false, name: { equals: details.name, mode: "insensitive" as const } };
      const found = solicitor ? await db.solicitorContact.findFirst({ where: filter, select: { id: true } }) :
        await db.brokerContact.findFirst({ where: filter, select: { id: true } });
      if (found) throw duplicate();
    }
    rows.push(field(solicitor ? "New case handler" : "New adviser", details.name),
      field("Shared phone", details.phone), field("Shared email", details.email));
    if (role) rows.push(field("Shared job title", role));
    if (cc && who.agencyId) {
      const agency = await db.agency.findUniqueOrThrow({ where: { id: who.agencyId }, select: { name: true } });
      rows.push(field("Private CC for " + agency.name, cc));
    }
  }
  return {
    ...base, state: { sale, actor, firm, details, role, cc },
    heading: newFirm ? "Add a firm to the shared directory" : "Add a person to the shared directory",
    body: "Other businesses using TSP can find this entry. Only add professional details intended for the shared directory. " +
      (cc ? "The assistant CC stays private to your agency. " : "") +
      "This does not assign anyone to a sale, recommend them, change a fee or send a message.",
    save: async () => {
      const firmId = firm?.id ?? (solicitor ?
        await db.solicitorFirm.create({ data: { name: firmName } }) :
        await db.brokerFirm.create({ data: { name: firmName } })).id;
      let handlerId: string | null = null;
      if (details) {
        const handler = solicitor ? await db.solicitorContact.create({ data: { firmId, ...details, role } }) :
          await db.brokerContact.create({ data: { firmId, ...details } });
        handlerId = handler.id;
        if (cc && who.agencyId) await setAgencySolicitorCc(handler, who.agencyId, cc, db);
      }
      return { note: "Directory entry saved. Assignment requires a separate review. No message sent.", result: { firmId, handlerId } };
    },
  };
}

export async function currentProfessionalReview(ctx: SaleClient, input: unknown) {
  return reviewedState(await prepare(prisma, ctx, professionalRequest.parse(input))).display;
}
export function changeProfessional(ctx: SaleClient, input: unknown, approvalRef?: string) {
  const request = professionalRequest.safeParse(input);
  if (!request.success) return fileReply(refused().message, { applicable: false });
  return reviewSaleChange(ctx, "professional_directory", request.data, approvalRef,
    (db, fresh) => prepare(db, fresh, request.data));
}
