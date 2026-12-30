import "server-only";
import type { Prisma } from "@prisma/client";
import type { AccountPlan, BusinessChange, SupportChange } from "@/lib/mcp/actions/account-requests";
import type { Membership } from "@/lib/mcp/oauth/permissions";
import { CRM_CATALOGUE, otherKey } from "@/lib/crm/catalogue";
import { progressionBusinessesEnabled } from "@/lib/progression/flags";
import { validatedFeeTerms } from "@/lib/progression/client-fees";
import { rateReview } from "./mcp-client-agencies";

type Tx = Prisma.TransactionClient;
type Agent = Membership & { id: string };
type Interest = Extract<SupportChange, { operation: "requestCrm" }>;
type Answer = Extract<BusinessChange, { operation: "connectionResponse" }>;

function agency(me: Agent, director = false) {
  if (!me.agencyId || me.progressionBusinessId ||
      (me.role !== "director" && (director || me.role !== "negotiator"))) throw new Error();
  if (director && !progressionBusinessesEnabled()) throw new Error();
  return me.agencyId;
}

// The command centre counts one vote per agency. Never disclose another
// office's entries or use the illustrative numbers on the public tiles.
export async function crmInterestList(db: Tx, me: Agent) {
  const agencyId = agency(me);
  const requested = await db.crmConnectionRequest.findMany({
    where: { agencyId }, select: { crmKey: true, crmName: true }, orderBy: { crmName: "asc" },
  });
  return { crm: { catalogue: CRM_CATALOGUE.map(({ key, name }) => ({ crmKey: key, name })),
    requested, effect: "Registers interest only. No connection or sync." } };
}

export async function crmInterestPlan(db: Tx, me: Agent, change: Interest): Promise<AccountPlan> {
  const agencyId = agency(me);
  if (!!change.crmKey === !!change.other) throw new Error();
  const product = CRM_CATALOGUE.find(item => item.key === change.crmKey);
  const crmName = product?.name ?? change.other;
  if (!crmName) throw new Error();
  const crmKey = product?.key ?? otherKey(crmName);
  const [organisation, user, prior] = await Promise.all([
    db.agency.findUniqueOrThrow({ where: { id: agencyId }, select: { name: true } }),
    db.user.findUniqueOrThrow({ where: { id: me.id }, select: { name: true } }),
    db.crmConnectionRequest.findUnique({ where: { agencyId_crmKey: { agencyId, crmKey } }, select: { id: true } }),
  ]);
  const data = { agencyId, agencyName: organisation.name, crmKey, crmName,
    requestedById: me.id, requestedByName: user.name };
  return {
    heading: "Register interest in a CRM", state: { data, prior: prior?.id ?? null },
    rows: [{ label: "CRM", value: crmName }, { label: "Agency", value: organisation.name },
      { label: "Requested by", value: user.name || "Current user" },
      { label: "Effect", value: prior ? "Already requested. Keep the original request." :
        "Share your name, agency and CRM choice with TSP. No sales are shared or imported." }],
    apply: async () => {
      await db.crmConnectionRequest.upsert({ where: { agencyId_crmKey: { agencyId, crmKey } }, create: data, update: {} });
      return { paths: [["/agent/account/connect-crm"]] };
    },
  };
}

export async function incomingConnections(db: Tx, me: Agent) {
  const agencyId = agency(me, true);
  const { connectRequestCutoff } = await import("./progression-clients");
  const rows = await db.progressionConnectionRequest.findMany({
    where: { agencyId, status: "pending", initiatedBy: "business", createdAt: { gte: connectRequestCutoff() } },
    select: { id: true, createdAt: true, progressionBusiness: { select: { name: true } } },
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
  });
  return { connections: rows.map(r => ({ requestRef: r.id, business: r.progressionBusiness.name, requestedAt: r.createdAt })) };
}

export async function connectionPlan(db: Tx, me: Agent, change: Answer): Promise<AccountPlan> {
  const agencyId = agency(me, true);
  const { connectRequestCutoff, respondToConnectionRequest } = await import("./progression-clients");
  const request = await db.progressionConnectionRequest.findFirstOrThrow({
    where: { id: change.requestRef, agencyId, status: "pending", initiatedBy: "business", createdAt: { gte: connectRequestCutoff() } },
    select: { id: true, createdAt: true, feeModel: true, progressionBusinessId: true, progressionBusiness: { select: { name: true } } },
  });
  const link = await db.progressionBusinessClient.findUnique({
    where: { progressionBusinessId_agencyId: { agencyId, progressionBusinessId: request.progressionBusinessId } },
    select: { id: true, removedAt: true, feeModel: true },
  });
  const accept = change.decision === "accept";
  const rate = validatedFeeTerms(request.feeModel);
  if (accept && request.feeModel !== null && !rate) throw new Error();
  const effect = link?.removedAt ? "Restore the connection" : link ? "Keep the existing connection" : "Connect your agency";
  return {
    heading: accept ? "Accept a business connection" : "Decline a business connection",
    state: { request, link },
    rows: [
      { label: "Business", value: request.progressionBusiness.name },
      { label: "Requested", value: request.createdAt.toISOString() },
      ...(accept ? [{ label: "Rate after acceptance", value: rate ? rateReview(rate) :
        link?.feeModel ? "Keep the existing rate" : "No rate included in the request" }] : []),
      { label: "Effect", value: accept ? effect + ". The business can only see sales assigned to it. No sales are assigned here."
        : "Dismiss this request. Existing connections and sales stay as they are." },
    ],
    apply: async () => {
      const saved = await respondToConnectionRequest({ requestId: request.id, accept, userId: me.id, userAgencyId: agencyId }, db);
      if (!saved.ok) throw new Error();
      return { paths: [["/agent/hub"], ["/agent/clients"]] };
    },
  };
}
