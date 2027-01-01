import "server-only";
import type { Prisma } from "@prisma/client";
import { scopeTransactionWhere } from "@/lib/security/access-scope";
import { progressionBusinessesEnabled } from "@/lib/progression/flags";
import { validatedFeeTerms, type ClientFeeModel } from "@/lib/progression/client-fees";
import { isClientOnboarding, type ClientOnboarding, type CreatedClient, type AccountPlan, type ClientChange } from "@/lib/mcp/actions/account-requests";
import type { Membership } from "@/lib/mcp/oauth/permissions";

type Tx = Prisma.TransactionClient;
const size = 25;
const page = (offset: number, length: number) => length > size ? offset + size : null;

// account() already checked the live membership, consent, enabled organisation
// and non-TSP status in this transaction. Wider file access never gives ownership.
function owner(me: Membership) {
  if (me.agencyId || me.role !== "sales_progressor" || !me.progressionBusinessId ||
      me.progressionBusinessRole !== "owner" || !progressionBusinessesEnabled()) throw new Error();
  return me.progressionBusinessId;
}

// Both routes read the business owner from the signed-in account. A client
// override belongs to the current relationship, never to the agency's next
// business or to the business's own sender.
export async function readBusinessSender(db: Tx, me: Membership, agencyId?: string) {
  const progressionBusinessId = owner(me);
  const fields = { senderEmail: true, senderVerified: true } as const;
  const sender = agencyId
    ? await db.progressionBusinessClient.findFirstOrThrow({
      where: { progressionBusinessId, agencyId, removedAt: null },
      select: { ...fields, agency: { select: { name: true } } },
    })
    : await db.progressionBusiness.findFirstOrThrow({ where: { id: progressionBusinessId, isTsp: false },
      select: { ...fields, name: true } });
  const domain = await db.verifiedDomain.findFirst({
    where: { ...(agencyId ? { agencyId, progressionBusinessId: null } : { progressionBusinessId, agencyId: null }),
      status: { not: "removed" } },
    orderBy: { createdAt: "asc" },
    select: { domain: true, status: true, dkimValid: true, spfValid: true },
  });
  const { senderMethod } = await import("@/lib/services/verified-emails");
  return { sender: {
    scope: agencyId ? "client" : "business", name: "agency" in sender ? sender.agency.name : sender.name,
    address: sender.senderEmail, verified: sender.senderVerified,
    method: senderMethod(sender.senderEmail, domain), domain,
    setupInTsp: true,
  } };
}

const person = { id: true, name: true, email: true, role: true, deactivatedAt: true,
  canViewAllFiles: true, updatedAt: true } as const;
const client = { id: true, removedAt: true, agencyId: true, provisionedByBusiness: true,
  agency: { select: { name: true, updatedAt: true } } } as const;

// Mirror the agency setup check without retrieving a password or a setup token.
const pendingLogin = { OR: [{ password: null }, { password: "" }] };
async function pendingIds(db: Tx, agencyId: string, ids: string[]) {
  const pending = await db.user.findMany({ where: { agencyId, id: { in: ids }, ...pendingLogin }, select: { id: true } });
  return new Set(pending.map(p => p.id));
}
async function relationship(db: Tx, progressionBusinessId: string, agencyId: string) {
  const link = await db.progressionBusinessClient.findUniqueOrThrow({
    where: { progressionBusinessId_agencyId: { progressionBusinessId, agencyId } },
    select: { ...client, updatedAt: true, feeModel: true },
  });
  const files = { ...scopeTransactionWhere({ kind: "business", businessId: progressionBusinessId }), agencyId };
  const inProgress = await db.propertyTransaction.count({ where: { ...files, status: { in: ["active", "on_hold"] } } });
  const directors = await db.user.findMany({ where: { agencyId, role: "director" }, take: 2,
    orderBy: [{ createdAt: "asc" }, { id: "asc" }], select: { ...person, isDemo: true } });
  const main = directors[0];
  const pending = !!main && !main.deactivatedAt && !main.isDemo &&
    (await pendingIds(db, agencyId, [main.id])).has(main.id);
  const canManageContacts = link.provisionedByBusiness && !link.removedAt;
  const canRename = canManageContacts && pending && directors.length === 1;
  const rate = validatedFeeTerms(link.feeModel);
  const view = { clientRef: agencyId, name: link.agency.name, removed: !!link.removedAt,
    independent: !link.provisionedByBusiness, inProgress, canRemove: !link.removedAt && inProgress === 0,
    canRename, canManageContacts, rate, invalidRate: link.feeModel !== null && !rate };
  return { link, files, main, view };
}

export async function readClientAgencies(db: Tx, me: Membership,
  { clientRef, query, offset = 0 }: { clientRef?: string; query?: string; offset?: number }) {
  const progressionBusinessId = owner(me);
  if (!clientRef) {
    const links = await db.progressionBusinessClient.findMany({
      where: { progressionBusinessId, ...(query ? { agency: { name: { contains: query, mode: "insensitive" } } } : {}) },
      orderBy: [{ agency: { name: "asc" } }, { agencyId: "asc" }], select: client, skip: offset, take: size + 1,
    });
    return { clients: links.slice(0, size).map(l => ({
      clientRef: l.agencyId, name: l.agency.name, removed: !!l.removedAt, independent: !l.provisionedByBusiness,
    })), nextOffset: page(offset, links.length) };
  }
  if (query) throw new Error();
  const { files, view } = await relationship(db, progressionBusinessId, clientRef);
  // An independent agency keeps its roster. Only directors and agents on
  // this business's own genuine, non-draft files can appear, including the
  // original agent on a reassigned file. No removed contacts cross that boundary.
  const visibleFile = { ...files, status: { not: "draft" } } satisfies Prisma.PropertyTransactionWhereInput;
  const audience: Prisma.UserWhereInput[] = view.independent ? [
    { role: "director", deactivatedAt: null },
    { role: "negotiator", deactivatedAt: null, OR: [
      { agentFiles: { some: visibleFile } }, { originalAgentFiles: { some: visibleFile } },
    ] },
  ] : [{ role: { in: ["director", "negotiator"] }, deactivatedAt: null }, { role: "viewer", deactivatedAt: { not: null } }];
  const users = await db.user.findMany({ where: { agencyId: clientRef, isDemo: false, OR: audience },
    orderBy: [{ createdAt: "asc" }, { id: "asc" }], select: person, skip: offset, take: size + 1 });
  const pending = view.independent ? null : await pendingIds(db, clientRef, users.map(u => u.id));
  return { client: view, nextOffset: page(offset, users.length), contacts: users.slice(0, size).map(u => ({
    contactRef: u.id, name: u.name, email: u.email, role: u.role, removed: !!u.deactivatedAt,
    ...(pending ? { awaitingSetup: pending.has(u.id), seeAllFiles: u.role === "director" || u.canViewAllFiles } : {}),
  })) };
}

// Show the actual pennies and every band in the signed-in decision. The short
// summary in Clients only gives the band count. The last fee also covers overflow.
function amount(pence: number) {
  const digits = String(pence).padStart(3, "0");
  return "£" + Number(digits.slice(0, -2)).toLocaleString("en-GB") + "." + digits.slice(-2);
}
export function rateReview(rate: ClientFeeModel) {
  switch (rate.type) {
    case "flat": return amount(rate.pence) + " per sale";
    case "percent": return (rate.bps / 100).toFixed(2) + "% of sale price";
    case "tenure": return amount(rate.freeholdPence) + " freehold, " + amount(rate.leaseholdPence) + " leasehold";
    case "tiered": return rate.bands.map(({ uptoPence, pence }, index) => {
      const last = index === rate.bands.length - 1;
      const label = uptoPence === null ? "Remaining prices" : "Up to " + amount(uptoPence);
      return label + " · " + amount(pence) + (last && uptoPence !== null ? " (also above this price)" : "");
    }).join("\n");
  }
}

type NewClient = Extract<ClientOnboarding, { operation: "addClient" }>;

const perSale = (feePence: number | undefined) => feePence === undefined ? null : { type: "flat" as const, pence: feePence };
function directorInput(change: NewClient, businessId: string) {
  return { name: change.agentName, email: change.agentEmail, role: "director" as const, agencyName: change.agencyName,
    clientLink: { progressionBusinessId: businessId, feeModel: perSale(change.feePence) } };
}

export async function readOutgoing(db: Tx, me: Membership, offset = 0) {
  const progressionBusinessId = owner(me);
  const { connectRequestCutoff } = await import("./progression-clients");
  const pending = await db.progressionConnectionRequest.findMany({
    where: { progressionBusinessId, initiatedBy: "business", status: "pending", createdAt: { gte: connectRequestCutoff() } },
    select: { id: true, agency: { select: { name: true } }, createdAt: true },
    orderBy: [{ createdAt: "asc" }, { id: "asc" }], skip: offset, take: size + 1,
  });
  return { outgoingRequests: pending.slice(0, size).map(r => ({
    requestRef: r.id, agency: r.agency.name, requested: r.createdAt.toISOString(),
  })), nextOffset: page(offset, pending.length) };
}

export async function readIntroductions(db: Tx, me: Membership, offset = 0) {
  const progressionBusinessId = owner(me);
  const { connectRequestCutoff } = await import("./progression-clients");
  const rows = await db.progressionConnectionRequest.findMany({
    where: { progressionBusinessId, initiatedBy: "agency", status: "pending", createdAt: { gte: connectRequestCutoff() } },
    select: { id: true, message: true, createdAt: true, agency: { select: { name: true } } },
    orderBy: [{ createdAt: "asc" }, { id: "asc" }], skip: offset, take: size + 1,
  });
  return { incomingRequests: rows.slice(0, size).map(r => ({
    requestRef: r.id, agency: r.agency.name, introduction: r.message, requested: r.createdAt.toISOString(),
  })), nextOffset: page(offset, rows.length) };
}

async function recipient(db: Tx, userId: string, agencyId: string) {
  return db.user.findFirstOrThrow({
    where: { id: userId, agencyId, role: "director", progressionBusinessId: null, isDemo: false, deactivatedAt: null },
    select: { name: true, email: true },
  });
}

async function decideIntroduction(db: Tx, me: Membership & { id: string },
  change: Extract<ClientOnboarding, { operation: "networkResponse" }>): Promise<AccountPlan> {
  const businessId = owner(me);
  const { connectRequestCutoff, respondToNetworkRequest } = await import("./progression-clients");
  const { isMcpDeliveryLive } = await import("./mcp-controls");
  const item = await db.progressionConnectionRequest.findFirstOrThrow({
    where: { id: change.requestRef, progressionBusinessId: businessId, initiatedBy: "agency", status: "pending",
      createdAt: { gte: connectRequestCutoff() } },
    select: { id: true, agencyId: true, message: true, requestedByUserId: true, createdAt: true,
      agency: { select: { name: true } }, progressionBusiness: { select: { name: true } } },
  });
  const link = await db.progressionBusinessClient.findFirst({
    where: { progressionBusinessId: businessId, agencyId: item.agencyId },
    select: { id: true, removedAt: true, source: true, provisionedByBusiness: true, feeModel: true },
  });
  const accept = change.decision === "accept";
  if (accept && link && !link.removedAt) throw new Error();
  // The inbox shows the agency and introduction, not a director's private
  // address. Bind the actual recipient without disclosing their account.
  const to = await recipient(db, item.requestedByUserId, item.agencyId);
  const live = process.env.VERCEL_ENV === "production" && await isMcpDeliveryLive();
  const result = accept ? link ? "Reinstate the client agency and keep its previous settings and rates."
    : "Connect this agency as a client. Agree fees separately." : "Decline this request. No new connection.";
  return {
    heading: accept ? "Accept this agency’s request?" : "Decline this agency’s request?",
    rows: [
      { label: "Your business", value: item.progressionBusiness.name },
      { label: "Request from", value: item.agency.name }, { label: "Requested", value: item.createdAt.toISOString() },
      { label: "Effect", value: result + " No sales are assigned by this decision." },
      { label: "Notification", value: live ? "TSP can email the requesting director about this decision." : "No notification email in this environment." },
    ],
    body: item.message || undefined, bodyLabel: "Agency introduction",
    state: { businessId, item, link, to, live, accept },
    apply: async () => {
      const answered = await respondToNetworkRequest({ requestId: item.id, accept, owner: { businessId, userId: me.id } }, db);
      if (!answered.ok) throw new Error();
      return { paths: [["/agent/clients"], ["/agent/hub"]], networkReply: {
        requestRef: item.id, businessId, businessName: item.progressionBusiness.name, userId: me.id,
        agencyId: item.agencyId, requesterUserId: item.requestedByUserId, accepted: accept, live, to,
      } };
    },
  };
}

export async function finishIntroduction(reply: NonNullable<Awaited<ReturnType<AccountPlan["apply"]>>["networkReply"]>,
  checkOwner: () => Promise<Membership>) {
  if (!reply.live || process.env.VERCEL_ENV !== "production") return;
  const { isMcpDeliveryLive } = await import("./mcp-controls");
  const { sendNetworkResponse } = await import("./progression-clients");
  const { prisma } = await import("@/lib/prisma");
  const { requestRef, businessId, businessName, agencyId, userId, requesterUserId, accepted } = reply;
  if (owner(await checkOwner()) !== businessId || !await isMcpDeliveryLive()) return;
  await prisma.progressionConnectionRequest.findFirstOrThrow({
    where: { id: requestRef, progressionBusinessId: businessId, agencyId, initiatedBy: "agency",
      status: accepted ? "accepted" : "declined", requestedByUserId: requesterUserId, respondedByUserId: userId,
      progressionBusiness: { isTsp: false, mcpEnabled: true, name: businessName } },
    select: { id: true },
  });
  const user = await recipient(prisma, requesterUserId, agencyId);
  if (reply.to.email !== user.email || reply.to.name !== user.name || !await isMcpDeliveryLive()) return;
  await sendNetworkResponse({ requesterUserId, agencyId, businessName, accepted }, user);
}

async function startClient(db: Tx, me: Membership & { id: string }, change: ClientOnboarding): Promise<AccountPlan> {
  if (change.operation === "networkResponse") return decideIntroduction(db, me, change);
  const businessId = owner(me);
  const client = await import("./progression-clients");
  const { name, senderEmail, ...defaults } = await db.progressionBusiness.findFirstOrThrow({
    where: { id: businessId, mcpEnabled: true, isTsp: false },
    select: { name: true, senderEmail: true, showPortalKeyDates: true, showPortalCosts: true,
      showPortalProgressPercent: true, showPortalWelcomeSheet: true },
  });
  const paths: [string][] = [["/agent/clients"]];
  const rows = [{ label: "Your business", value: name }];
  if (change.operation === "withdrawClientRequest") {
    const item = await db.progressionConnectionRequest.findFirstOrThrow({
      where: { id: change.requestRef, progressionBusinessId: businessId, initiatedBy: "business", status: "pending",
        createdAt: { gte: client.connectRequestCutoff() } },
      select: { id: true, agencyId: true, agency: { select: { name: true } }, createdAt: true },
    });
    rows.push({ label: "Client agency", value: item.agency.name },
      { label: "Requested", value: item.createdAt.toISOString() },
      { label: "Effect", value: "Remove this unanswered request. Any existing file assignments stay in place." });
    return { heading: "Withdraw a connection request", rows, state: { businessId, item },
      apply: async () => {
        const res = await client.withdrawConnectionRequest({ businessId, requestId: item.id }, db);
        if (!res.ok) throw new Error();
        return { paths };
      } };
  }
  const feeModel = perSale(change.feePence);
  const rate = { label: "Fee", value: feeModel ? rateReview(feeModel) : "No fee set. Agree a rate before adding a sale." };
  if (change.operation === "requestClient") {
    // Bind the private match to the review without exposing the result to
    // someone who enters an arbitrary address. Only the agency can accept.
    const match = await client.findConnectableAgencyByEmail(change.email, db);
    rows.push({ label: "Agency email", value: change.email }, rate, { label: "Effect", value:
      "If the agency is already here, ask its directors to connect. They choose whether to accept. No sales are shared." });
    return { heading: "Request a client connection", rows, state: { businessId, match: match?.agencyId ?? null },
      apply: async () => {
        await client.requestConnectAgency({ owner: { businessId, userId: me.id }, email: change.email, feeModel }, db);
        return { paths };
      } };
  }
  const { assertCompanyNameAvailable } = await import("@/lib/auth/company-name");
  await assertCompanyNameAvailable(db, change.agencyName, "agency");
  if (await db.user.findUnique({ where: { email: change.agentEmail }, select: { id: true } })) throw new Error();
  rows.push({ label: "New agency", value: change.agencyName }, { label: "New director", value: change.agentName },
    { label: "Setup email", value: change.agentEmail }, rate,
    { label: "Effect", value: "Create a new agency managed by your business and a director account. Copy your portal defaults. This creates no sales." });
  const { isMcpDeliveryLive } = await import("./mcp-controls");
  const live = process.env.VERCEL_ENV === "production" && await isMcpDeliveryLive();
  rows.push({ label: "Invitation", value: live ? "TSP will attempt to email this director a personal setup link." :
    "Email delivery is off. The account will be created without an invitation." });
  return { heading: "Set up a new client agency", rows, state: { businessId, defaults, senderEmail, live },
    apply: async () => {
      const { createDirectorInTransaction } = await import("@/lib/auth/create-director-with-agency");
      const created = await createDirectorInTransaction(db, directorInput(change, businessId));
      await db.agency.update({ where: { id: created.agencyId }, data: defaults });
      return { paths, newClient: { ...created, live, businessId, name, senderEmail } };
    } };
}

// A setup email must only follow the commit, and only for the pending
// director the owner approved. Never return an invite URL to the assistant.
export async function finishClient(created: CreatedClient, change: NewClient, checkOwner: () => Promise<Membership>) {
  const { recordCreatedDirector } = await import("@/lib/auth/create-director-with-agency");
  await recordCreatedDirector(directorInput(change, created.businessId), created).catch(() => {});
  if (!created.live || process.env.VERCEL_ENV !== "production") return "off" as const;
  const { isMcpDeliveryLive } = await import("./mcp-controls");
  if (owner(await checkOwner()) !== created.businessId || !await isMcpDeliveryLive()) return "withheld" as const;
  const { prisma } = await import("@/lib/prisma");
  const link = await prisma.progressionBusinessClient.findFirst({
    where: { progressionBusinessId: created.businessId, agencyId: created.agencyId, removedAt: null, provisionedByBusiness: true,
      progressionBusiness: { mcpEnabled: true, isTsp: false, name: created.name, senderEmail: created.senderEmail },
      agency: { name: change.agencyName } },
    select: { id: true },
  });
  if (!link) return "withheld" as const;
  const pending = await prisma.user.findFirst({
    where: { id: created.userId, agencyId: created.agencyId, name: change.agentName, role: "director", email: change.agentEmail,
      deactivatedAt: null, isDemo: false, ...pendingLogin }, select: { id: true },
  });
  if (!pending) return "withheld" as const;
  const { sendClientAgentSetupEmail } = await import("@/lib/emails/client-agent-invite");
  const sent = await sendClientAgentSetupEmail({ userId: pending.id, email: change.agentEmail,
    businessName: created.name, senderEmail: created.senderEmail });
  return sent ? "accepted" as const : "unsent" as const;
}

// Every path below runs inside the serializable review/consume transaction.
// Lock only a link owned by this business. Do not look up a supplied agency
// or person before establishing the link and the provisioned-agency boundary.
export async function clientPlan(db: Tx, me: Membership & { id: string }, change: ClientChange): Promise<AccountPlan> {
  if (isClientOnboarding(change)) return startClient(db, me, change);
  const progressionBusinessId = owner(me);
  const agencyId = change.clientRef;
  const locked = await db.$queryRaw<{ id: string }[]>`SELECT id FROM "ProgressionBusinessClient"
    WHERE "progressionBusinessId" = ${progressionBusinessId} AND "agencyId" = ${agencyId} FOR UPDATE`;
  if (locked.length !== 1) throw new Error();
  const { link, main, view } = await relationship(db, progressionBusinessId, agencyId);
  if (view.removed !== (change.operation === "reinstateClient")) throw new Error();
  const rows = [{ label: "Client agency", value: view.name }];
  const state = { link: link.id, changed: link.updatedAt.getTime(), view,
    agencyChanged: link.agency.updatedAt.getTime(), main: main?.id, mainChanged: main?.updatedAt.getTime() };
  const paths: NonNullable<Awaited<ReturnType<AccountPlan["apply"]>>["paths"]> =
    [["/agent/clients"], ["/agent/clients/" + agencyId]];
  const match = { id: link.id, agencyId, progressionBusinessId, updatedAt: link.updatedAt, removedAt: link.removedAt };
  const updateLink = async (data: Prisma.ProgressionBusinessClientUpdateManyMutationInput) => {
    const saved = await db.progressionBusinessClient.updateMany({ where: match, data });
    if (saved.count !== 1) throw new Error();
    return { paths };
  };
  if (change.operation === "removeClient" || change.operation === "reinstateClient") {
    const remove = change.operation === "removeClient";
    if (remove && !view.canRemove) throw new Error();
    rows.push({ label: "In progress", value: String(view.inProgress) },
      { label: "New sales", value: remove ? "Remove this agency from the list" : "Return this agency to the list" },
      { label: "What stays", value: "Agreed rates, sale history and existing file assignments" });
    return { heading: remove ? "Remove a client agency" : "Reinstate a client agency", rows, state,
      apply: () => updateLink({ removedAt: remove ? new Date() : null }) };
  }
  if (change.operation === "clientRate") {
    const rate = validatedFeeTerms(change.rate);
    if (!rate || JSON.stringify(rate) === JSON.stringify(view.rate)) throw new Error();
    rows.push({ label: "Current rate", value: view.rate ? rateReview(view.rate) : view.invalidRate ? "Invalid rate" : "No rate set" },
      { label: "New rate", value: rateReview(rate) },
      { label: "Applies to", value: "New assignments. Existing sales keep their agreed terms." });
    return { heading: "Change the agreed client rate", rows, state,
      apply: () => updateLink({ feeModel: rate as Prisma.InputJsonValue }) };
  }
  if (!view.canManageContacts) throw new Error();
  if (change.operation === "renameClient") {
    if (!view.canRename || view.name === change.name) throw new Error();
    rows.push({ label: "New name", value: change.name }, { label: "Visible to", value: "The agency and its clients" });
    return { heading: "Correct a pending agency name", rows, state, apply: async () => {
      await db.agency.update({ where: { id: agencyId, updatedAt: link.agency.updatedAt }, data: { name: change.name } });
      return { paths };
    } };
  }

  const user = await db.user.findFirstOrThrow({ where: { agencyId, id: change.contactRef, isDemo: false,
    progressionBusinessId: null, role: { in: ["director", "negotiator", "viewer"] } }, select: person });
  const restoring = change.operation === "reinstateContact";
  if (restoring ? (user.role !== "viewer" || !user.deactivatedAt) : (user.role === "viewer" || !!user.deactivatedAt)) {
    throw new Error();
  }
  const awaitingSetup = (await pendingIds(db, agencyId, [user.id])).has(user.id);
  rows.push({ label: "Person", value: user.name }, { label: "Email address", value: user.email });
  const contactState = { ...state, contact: user.id, role: user.role, awaitingSetup,
    changedAt: user.updatedAt.getTime(), seeAllFiles: user.canViewAllFiles };
  const update = async (data: Prisma.UserUpdateManyMutationInput) => {
    const saved = await db.user.updateMany({ where: { id: user.id, agencyId, role: user.role,
      deactivatedAt: user.deactivatedAt, updatedAt: user.updatedAt }, data });
    if (saved.count !== 1) throw new Error();
    return { paths };
  };
  const access = (all: boolean) => all ? "All agency sales" : "Standard colleague access";
  if (change.operation === "contactName") {
    if (user.name === change.name) throw new Error();
    rows.push({ label: "New name", value: change.name });
    return { heading: "Change a client contact’s name", rows, state: contactState,
      apply: () => update({ name: change.name }) };
  }
  if (change.operation === "reinstateContact") {
    rows.push({ label: "Restored as", value: "Colleague" }, { label: "Access", value: access(user.canViewAllFiles) });
    return { heading: "Reinstate an agency colleague", rows, state: contactState,
      apply: () => update({ role: "negotiator", deactivatedAt: null, sessionVersion: { increment: 1 } }) };
  }
  if (user.role !== "negotiator") throw new Error();
  if (change.operation === "contactAccess") {
    if (change.seeAllFiles === user.canViewAllFiles) throw new Error();
    rows.push({ label: "Current", value: access(user.canViewAllFiles) }, { label: "New access", value: access(change.seeAllFiles) });
    return { heading: "Change a client colleague’s file access", rows, state: contactState,
      apply: () => update({ canViewAllFiles: change.seeAllFiles }) };
  }
  if (change.operation === "removeContact") {
    if (!awaitingSetup) throw new Error();
    rows.push({ label: "Effect", value: "Block sign-in and keep their history. You can reinstate this colleague." });
    return { heading: "Remove a pending agency colleague", rows, state: contactState,
      apply: () => update({ role: "viewer", deactivatedAt: new Date(), sessionVersion: { increment: 1 } }) };
  }
  if (change.operation !== "mainContact" || !view.canRename || !main) throw new Error();
  rows.push({ label: "New role", value: "Director with access to all agency sales" },
    { label: "Previous director", value: main.name + " · " + main.email },
    { label: "Previous director’s access", value: "Colleague with access to all agency sales" });
  return { heading: "Change the agency’s main contact", rows, state: contactState, apply: async () => {
    const result = await db.user.updateMany({ where: { id: main.id, agencyId, role: "director", deactivatedAt: null,
      updatedAt: main.updatedAt, ...pendingLogin }, data: { role: "negotiator", canViewAllFiles: true } });
    if (result.count !== 1) throw new Error();
    return update({ role: "director" });
  } };
}
