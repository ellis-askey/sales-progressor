// Progression-business client management (Phase 4).
//
// A progression business owner adds an estate agent as a CLIENT: this creates
// the agent's own single-director agency + a pending director account, and a
// ProgressionBusinessClient link. The link is client management ONLY — it never
// grants the business access to any of that agency's transactions. Access is
// always decided by PropertyTransaction.progressionBusinessId
// (lib/security/access-scope.ts). See docs/active/progression-businesses/.

import { Prisma } from "@prisma/client";
import { prisma, omitUnmigratedClientTerms } from "@/lib/prisma";
import { createDirectorWithAgency } from "@/lib/auth/create-director-with-agency";
import { CompanyNameUnavailableError } from "@/lib/auth/company-name";
import { sendClientAgentSetupEmail } from "@/lib/emails/client-agent-invite";
import { sendAgentEmail } from "@/lib/email/agent-log";
import { extractFirstName } from "@/lib/contacts/displayName";
import {
  buildNetworkConnectRequest,
  buildNetworkConnectAccepted,
  buildNetworkConnectDeclined,
} from "@/lib/emails/network-connect";
import { progressionBusinessesEnabled } from "@/lib/progression/flags";
import { getAgencyLogoUrl, getAvatarPublicUrl } from "@/lib/supabase-storage";
import { billingMonthRange } from "@/lib/billing/period";
import { validatedFeeTerms, assignedClientFee, parseFeeModel, type ClientFeeModel } from "@/lib/progression/client-fees";
import { sanitizeEmailThemeInput, type EmailThemeInput } from "@/lib/email/brand-theme";
import type { LogoScale, LogoAlign } from "@/lib/image/logo";
import type { Session } from "next-auth";

export type BusinessOwner = { businessId: string; userId: string };

/**
 * Resolve the acting user to a progression-business OWNER, or null if they are
 * not an owner. Looked up from the DB (not the session) so business-role changes
 * take effect without a re-login; add-client is a rare action, not a hot path.
 */
export async function resolveBusinessOwner(session: Session): Promise<BusinessOwner | null> {
  const me = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: { progressionBusinessId: true, progressionBusinessRole: true },
  });
  if (!me?.progressionBusinessId || me.progressionBusinessRole !== "owner") return null;
  return { businessId: me.progressionBusinessId, userId: session.user.id };
}

export type BusinessMember = { businessId: string; userId: string; isOwner: boolean };

/** Does this business have at least one client agency? Gates the team-member
 *  "New sale" entry (hidden until the owner has added a client). */
export async function businessHasClients(businessId: string): Promise<boolean> {
  const count = await prisma.progressionBusinessClient.count({ where: { progressionBusinessId: businessId, removedAt: null } });
  return count > 0;
}

/** Client agencies of a progression business, for the new-sale "which client?" picker. */
export async function getClientAgenciesForBusiness(businessId: string): Promise<Array<{ id: string; name: string; feeSet: boolean }>> {
  const links = await prisma.progressionBusinessClient.findMany({
    where: { progressionBusinessId: businessId, removedAt: null },
    select: { feeModel: true, agency: { select: { id: true, name: true } } },
    orderBy: { agency: { name: "asc" } },
  });
  // feeSet gates add-sale: a client with no rate set can't have a sale created
  // until the owner sets it (critique: never a wrong/empty fee on the agent's file).
  return links.map((l) => ({ id: l.agency.id, name: l.agency.name, feeSet: validatedFeeTerms(l.feeModel) != null }));
}

export type BusinessTeamMember = {
  id: string; name: string; email: string;
  role: "owner" | "progressor";
  canViewAllFiles: boolean;
  isYou: boolean;
  pending: boolean; // invited but hasn't set a password yet
  removed: boolean;  // was removed (deactivated) — shown in a reinstate-only row
  image: string | null; // uploaded photo, if any (else the row shows the default avatar)
  imageFocusX: number;
  imageFocusY: number;
};

/**
 * The business's own team (owner + progressors), for the owner's "Your team" page.
 * Includes REMOVED members (deactivatedAt set) as well as active ones — the page
 * shows them in a reinstate-only section so a removal is reversible and the email
 * is never permanently locked. Active members sort first.
 */
export async function listBusinessTeam(businessId: string, viewerUserId: string): Promise<BusinessTeamMember[]> {
  const members = await prisma.user.findMany({
    where: { progressionBusinessId: businessId },
    select: { id: true, name: true, email: true, progressionBusinessRole: true, canViewAllFiles: true, password: true, deactivatedAt: true, image: true, imageFocusX: true, imageFocusY: true },
    orderBy: [{ deactivatedAt: "asc" }, { progressionBusinessRole: "asc" }, { name: "asc" }],
  });
  return members.map((m) => ({
    id: m.id,
    name: m.name ?? m.email,
    email: m.email,
    role: m.progressionBusinessRole === "owner" ? "owner" : "progressor",
    canViewAllFiles: m.canViewAllFiles,
    isYou: m.id === viewerUserId,
    pending: !m.password,
    removed: !!m.deactivatedAt,
    image: m.image ?? null,
    imageFocusX: m.imageFocusX ?? 50,
    imageFocusY: m.imageFocusY ?? 50,
  }));
}

/** Members (owner + team) of a progression business, for the new-sale assign dropdown. */
export async function getBusinessMembersForAssign(businessId: string): Promise<Array<{ id: string; name: string }>> {
  const members = await prisma.user.findMany({
    where: { progressionBusinessId: businessId },
    select: { id: true, name: true, email: true },
    orderBy: { name: "asc" },
  });
  return members.map((m) => ({ id: m.id, name: m.name ?? m.email }));
}

/**
 * Resolve the actor as a member (owner OR team) of an EXTERNAL progression
 * business. Unlike resolveBusinessOwner this admits non-owner team members, so
 * both can add a sale for a client (the creator is self-assigned). Null for TSP
 * staff (isTsp business or none) and non-progressors.
 */
export async function resolveBusinessMember(session: Session): Promise<BusinessMember | null> {
  if (session.user.role !== "sales_progressor") return null;
  const me = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: { progressionBusinessId: true, progressionBusinessRole: true, progressionBusiness: { select: { isTsp: true } } },
  });
  if (!me?.progressionBusinessId || !me.progressionBusiness || me.progressionBusiness.isTsp) return null;
  return { businessId: me.progressionBusinessId, userId: session.user.id, isOwner: me.progressionBusinessRole === "owner" };
}

// ─── Connect an EXISTING agency (multi-progressor consent handshake) ──────────
// addClientAgency (below) provisions a BRAND-NEW agency + pending director. This
// path instead lets an owner connect to an agency ALREADY on the platform, via a
// request the agency's own director must accept. On accept a
// ProgressionBusinessClient link is created (or an archived one reinstated).
// Access stays per-file via progressionBusinessId — the link is management only.

// Connection requests go stale after 30 days: they drop off both sides' lists
// and can no longer be accepted (the agency asks the business for a fresh one).
// Keeps the handshake from leaving indefinitely-actionable rows lying around.
const CONNECT_REQUEST_TTL_DAYS = 30;
export function connectRequestCutoff(): Date {
  return new Date(Date.now() - CONNECT_REQUEST_TTL_DAYS * 86400000);
}

export type ConnectableAgency = { agencyId: string; agencyName: string; directorName: string | null };

/** Resolve an on-platform agency by one of its staff's email, to connect to it. */
export async function findConnectableAgencyByEmail(email: string, connectionTx?: Prisma.TransactionClient): Promise<ConnectableAgency | null> {
  const user = await (connectionTx ?? prisma).user.findUnique({
    where: { email: email.trim().toLowerCase(), ...(connectionTx ? { deactivatedAt: null, isDemo: false } : {}) },
    select: { name: true, role: true, agency: { select: { id: true, name: true } } },
  });
  if (!user?.agency || (user.role !== "director" && user.role !== "negotiator")) return null;
  return { agencyId: user.agency.id, agencyName: user.agency.name, directorName: user.name };
}

export type ConnectRequestResult = { ok: true; agencyName: string | null } | { ok: false; error: string };

/** Owner sends a connection request to an existing agency (pending their accept). */
export async function requestConnectAgency(input: { owner: BusinessOwner; email: string; feeModel: ClientFeeModel | null }, connectionTx?: Prisma.TransactionClient): Promise<ConnectRequestResult> {
  const db = connectionTx ?? prisma;
  const target = await findConnectableAgencyByEmail(input.email, connectionTx);
  // Uniform response when no agency matches: return the same success shape as a
  // real send so an owner can't probe arbitrary emails to discover which belong
  // to an on-platform agency (or learn its name). The caller surfaces a generic
  // "if that email belongs to an agency, we've sent a request" either way.
  if (!target) return { ok: true, agencyName: null };
  const existingLink = await db.progressionBusinessClient.findUnique({
    where: { progressionBusinessId_agencyId: { progressionBusinessId: input.owner.businessId, agencyId: target.agencyId } },
    select: { removedAt: true },
  });
  if (existingLink && !existingLink.removedAt) return { ok: false, error: `${target.agencyName} is already one of your clients.` };
  const pending = await db.progressionConnectionRequest.findFirst({
    // A stale (expired) pending request does not block a fresh send.
    where: { progressionBusinessId: input.owner.businessId, agencyId: target.agencyId, status: "pending", createdAt: { gte: connectRequestCutoff() } },
    select: { id: true },
  });
  if (pending) return { ok: false, error: `You already have a pending request to ${target.agencyName}.` };
  await db.progressionConnectionRequest.create({
    data: {
      progressionBusinessId: input.owner.businessId,
      agencyId: target.agencyId,
      requestedByUserId: input.owner.userId,
      ...(input.feeModel ? { feeModel: input.feeModel as unknown as Prisma.InputJsonValue } : {}),
    },
  });
  return { ok: true, agencyName: target.agencyName };
}

export type IncomingConnectionRequest = { id: string; businessId: string; businessName: string; feeModel: ClientFeeModel | null; createdAt: Date };

/** Pending requests awaiting THIS agency director's response (for the hub card). */
export async function listIncomingConnectionRequests(agencyId: string): Promise<IncomingConnectionRequest[]> {
  const reqs = await prisma.progressionConnectionRequest.findMany({
    where: { agencyId, initiatedBy: "business", status: "pending", createdAt: { gte: connectRequestCutoff() } },
    orderBy: { createdAt: "asc" },
    select: { id: true, feeModel: true, createdAt: true, progressionBusiness: { select: { id: true, name: true } } },
  });
  return reqs.map((r) => ({ id: r.id, businessId: r.progressionBusiness.id, businessName: r.progressionBusiness.name, feeModel: parseFeeModel(r.feeModel), createdAt: r.createdAt }));
}

export type OutgoingConnectionRequest = { message?: string | null; logoUrl?: string | null; tileColor?: string | null; id: string; agencyId: string; agencyName: string; createdAt: Date };

/** Pending requests a business has sent (shown as "request sent" in Clients). */
export async function listOutgoingConnectionRequests(businessId: string, enhanced = false): Promise<OutgoingConnectionRequest[]> {
  const reqs = await prisma.progressionConnectionRequest.findMany({
    where: { progressionBusinessId: businessId, initiatedBy: "business", status: "pending", createdAt: { gte: connectRequestCutoff() } },
    orderBy: { createdAt: "asc" },
    select: { id: true, message: enhanced, createdAt: true, agency: { select: { id: true, name: true, logoPath: enhanced, logoTileColor: enhanced } } },
  });
  return reqs.map((r) => ({ id: r.id, ...(enhanced ? { logoUrl: getAgencyLogoUrl(r.agency.logoPath), tileColor: r.agency.logoTileColor, message: r.message } : {}), agencyId: r.agency.id, agencyName: r.agency.name, createdAt: r.createdAt }));
}

export type WithdrawResult = { ok: true } | { ok: false; error: string };

/** Owner withdraws a pending request they sent (before the agency responds). */
export async function withdrawConnectionRequest(input: { requestId: string; businessId: string }, db: Prisma.TransactionClient = prisma): Promise<WithdrawResult> {
  const req = await db.progressionConnectionRequest.findUnique({
    where: { id: input.requestId },
    select: { progressionBusinessId: true, initiatedBy: true, status: true },
  });
  if (!req || req.initiatedBy !== "business" || req.progressionBusinessId !== input.businessId) return { ok: false, error: "Request not found." };
  if (req.status !== "pending") return { ok: false, error: "This request has already been handled." };
  await db.progressionConnectionRequest.delete({ where: { id: input.requestId } });
  return { ok: true };
}

export type RespondResult = { ok: true; accepted: boolean; businessName: string } | { ok: false; error: string };

/** Agency director accepts/declines. Accept creates (or reinstates) the client link. */
export async function respondToConnectionRequest(input: { requestId: string; accept: boolean; userId: string; userAgencyId: string | null },
  connectionTx?: Prisma.TransactionClient): Promise<RespondResult> {
  const db = connectionTx ?? prisma;
  const req = await db.progressionConnectionRequest.findUnique({
    where: { id: input.requestId },
    select: { id: true, status: true, createdAt: true, agencyId: true, progressionBusinessId: true, initiatedBy: true, feeModel: true, progressionBusiness: { select: { name: true } } },
  });
  if (!req || req.initiatedBy !== "business") return { ok: false, error: "Request not found." };
  if (!input.userAgencyId || req.agencyId !== input.userAgencyId) return { ok: false, error: "This request isn't for your agency." };
  if (req.status !== "pending") return { ok: false, error: "This request has already been handled." };
  if (req.createdAt < connectRequestCutoff()) return { ok: false, error: "This request has expired. Ask them to send a new one." };

  if (input.accept) {
    const save = async (tx: Prisma.TransactionClient) => {
      await tx.progressionBusinessClient.upsert({
        where: { progressionBusinessId_agencyId: { progressionBusinessId: req.progressionBusinessId, agencyId: req.agencyId } },
        create: { progressionBusinessId: req.progressionBusinessId, agencyId: req.agencyId, ...(req.feeModel ? { feeModel: req.feeModel as Prisma.InputJsonValue } : {}) },
        update: { removedAt: null, ...(req.feeModel ? { feeModel: req.feeModel as Prisma.InputJsonValue } : {}) },
      });
      await tx.progressionConnectionRequest.update({
        where: { id: req.id },
        data: { status: "accepted", respondedAt: new Date(), respondedByUserId: input.userId },
      });
    };
    if (connectionTx) await save(connectionTx);
    else await prisma.$transaction(save);
  } else {
    await db.progressionConnectionRequest.update({
      where: { id: req.id },
      data: { status: "declined", respondedAt: new Date(), respondedByUserId: input.userId },
    });
  }
  return { ok: true, accepted: input.accept, businessName: req.progressionBusiness.name };
}

// ─── Network connect (agency → business, the Progressor Network) ──────────────
// The REVERSE of the handshake above: an AGENCY requests a network-listed business
// it found in the marketplace; the business OWNER accepts. On accept the same
// ProgressionBusinessClient link is created, flagged source "network" for
// attribution. Access stays per-file via progressionBusinessId — the link is
// management only. initiatedBy keeps this flow separate from the business→agency
// one above (which is pinned to initiatedBy "business").

export type AgencyRequester = { userId: string; agencyId: string };
export type NetworkRequestResult = { ok: true; businessName: string } | { ok: false; error: string };

const APP_BASE = process.env.NEXTAUTH_URL ?? "https://portal.thesalesprogressor.co.uk";

// Email the progression business's active owner(s) that an agency wants to
// connect. Best-effort: a send failure never blocks the request being created.
async function notifyOwnersOfNetworkRequest(businessId: string, agencyId: string, note: string | null): Promise<void> {
  try {
    const [owners, agency] = await Promise.all([
      prisma.user.findMany({
        where: { progressionBusinessId: businessId, progressionBusinessRole: "owner", deactivatedAt: null, password: { not: null } },
        select: { email: true, name: true },
      }),
      prisma.agency.findUnique({ where: { id: agencyId }, select: { name: true } }),
    ]);
    const agencyName = agency?.name ?? "An agency";
    for (const o of owners) {
      if (!o.email) continue;
      const built = buildNetworkConnectRequest({
        recipientFirstName: extractFirstName(o.name) || "there",
        agencyName,
        note,
        reviewUrl: `${APP_BASE}/agent/clients`,
      });
      await sendAgentEmail({
        to: o.email,
        subject: built.subject,
        text: built.text,
        html: built.html,
        kind: "network_connect_request",
        meta: { businessId, agencyId },
      });
    }
  } catch (err) {
    console.error(`[network] failed to notify owners of connect request for business ${businessId}:`, err);
  }
}

// Email the requesting agency director that their request was accepted/declined.
// Best-effort: a send failure never blocks the response being recorded.
async function notifyRequesterOfNetworkResponse(opts: {
  requesterUserId: string;
  agencyId: string;
  businessName: string;
  accepted: boolean;
}): Promise<void> {
  try {
    const user = await prisma.user.findUnique({ where: { id: opts.requesterUserId }, select: { email: true, name: true } });
    if (!user?.email) return;
    await sendNetworkResponse(opts, user);
  } catch (err) {
    console.error(`[network] failed to notify requester ${opts.requesterUserId} of network response:`, err);
  }
}

export async function sendNetworkResponse(
  opts: Parameters<typeof notifyRequesterOfNetworkResponse>[0],
  user: { name: string; email: string },
) {
  const first = extractFirstName(user.name) || "there";
  const built = opts.accepted
    ? buildNetworkConnectAccepted({ recipientFirstName: first, businessName: opts.businessName, assignUrl: `${APP_BASE}/agent/progressor-network` })
    : buildNetworkConnectDeclined({ recipientFirstName: first, businessName: opts.businessName, browseUrl: `${APP_BASE}/agent/progressor-network` });
  await sendAgentEmail({
    to: user.email,
    subject: built.subject,
    text: built.text,
    html: built.html,
    kind: opts.accepted ? "network_connect_accepted" : "network_connect_declined",
    userId: opts.requesterUserId,
    agencyId: opts.agencyId,
  });
}

/** An agency requests to connect with a network-listed progression business. */
export async function requestConnectProgressor(input: { requester: AgencyRequester; businessId: string; message?: string | null }): Promise<NetworkRequestResult> {
  const biz = await prisma.progressionBusiness.findUnique({
    where: { id: input.businessId },
    select: { id: true, name: true, isTsp: true, networkListed: true },
  });
  if (!biz || biz.isTsp || !biz.networkListed) return { ok: false, error: "That business isn't available to connect with." };

  const existingLink = await prisma.progressionBusinessClient.findUnique({
    where: { progressionBusinessId_agencyId: { progressionBusinessId: biz.id, agencyId: input.requester.agencyId } },
    select: { removedAt: true },
  });
  if (existingLink && !existingLink.removedAt) return { ok: false, error: `You're already connected with ${biz.name}.` };

  const pending = await prisma.progressionConnectionRequest.findFirst({
    where: { progressionBusinessId: biz.id, agencyId: input.requester.agencyId, initiatedBy: "agency", status: "pending", createdAt: { gte: connectRequestCutoff() } },
    select: { id: true },
  });
  if (pending) return { ok: false, error: `You already have a pending request to ${biz.name}.` };

  const message = (input.message ?? "").trim().slice(0, 1000);
  await prisma.progressionConnectionRequest.create({
    data: {
      progressionBusinessId: biz.id,
      agencyId: input.requester.agencyId,
      requestedByUserId: input.requester.userId,
      initiatedBy: "agency",
      ...(message ? { message } : {}),
    },
  });
  await notifyOwnersOfNetworkRequest(biz.id, input.requester.agencyId, message || null);
  return { ok: true, businessName: biz.name };
}

export type OutgoingNetworkRequest = { id: string; businessId: string; businessName: string; createdAt: Date };

/** An agency's pending network requests — its Introductions / "request sent" rows. */
export async function listOutgoingNetworkRequests(agencyId: string): Promise<OutgoingNetworkRequest[]> {
  const reqs = await prisma.progressionConnectionRequest.findMany({
    where: { agencyId, initiatedBy: "agency", status: "pending", createdAt: { gte: connectRequestCutoff() } },
    orderBy: { createdAt: "asc" },
    select: { id: true, createdAt: true, progressionBusiness: { select: { id: true, name: true } } },
  });
  return reqs.map((r) => ({ id: r.id, businessId: r.progressionBusiness.id, businessName: r.progressionBusiness.name, createdAt: r.createdAt }));
}

export type IncomingNetworkRequest = { logoUrl?: string | null; tileColor?: string | null; id: string; agencyId: string; agencyName: string; message: string | null; createdAt: Date };

/** Network requests awaiting THIS business owner's response — their inbox. */
export async function listIncomingNetworkRequests(businessId: string, enhanced = false): Promise<IncomingNetworkRequest[]> {
  const reqs = await prisma.progressionConnectionRequest.findMany({
    where: { progressionBusinessId: businessId, initiatedBy: "agency", status: "pending", createdAt: { gte: connectRequestCutoff() } },
    orderBy: { createdAt: "asc" },
    select: { id: true, message: true, createdAt: true, agency: { select: { id: true, name: true, logoPath: enhanced, logoTileColor: enhanced } } },
  });
  return reqs.map((r) => ({ id: r.id, ...(enhanced ? { logoUrl: getAgencyLogoUrl(r.agency.logoPath), tileColor: r.agency.logoTileColor } : {}), agencyId: r.agency.id, agencyName: r.agency.name, message: r.message, createdAt: r.createdAt }));
}

/** An agency withdraws its own pending network request. */
export async function withdrawNetworkRequest(input: { requestId: string; agencyId: string }): Promise<WithdrawResult> {
  const req = await prisma.progressionConnectionRequest.findUnique({
    where: { id: input.requestId },
    select: { agencyId: true, initiatedBy: true, status: true },
  });
  if (!req || req.initiatedBy !== "agency" || req.agencyId !== input.agencyId) return { ok: false, error: "Request not found." };
  if (req.status !== "pending") return { ok: false, error: "This request has already been handled." };
  await prisma.progressionConnectionRequest.delete({ where: { id: input.requestId } });
  return { ok: true };
}

/**
 * An agency dismisses a DECLINED network request (clears the "not taken up" row
 * from Introductions). Deletes the row, so the business reverts to a clean state
 * on Discover and can be approached again. Agency-scoped.
 */
export async function dismissNetworkRequest(input: { requestId: string; agencyId: string }): Promise<WithdrawResult> {
  const req = await prisma.progressionConnectionRequest.findUnique({
    where: { id: input.requestId },
    select: { agencyId: true, initiatedBy: true, status: true },
  });
  if (!req || req.initiatedBy !== "agency" || req.agencyId !== input.agencyId) return { ok: false, error: "Request not found." };
  if (req.status !== "declined") return { ok: false, error: "Only a declined request can be dismissed." };
  await prisma.progressionConnectionRequest.delete({ where: { id: input.requestId } });
  return { ok: true };
}

export type NetworkRespondResult = { ok: true; accepted: boolean; agencyName: string } | { ok: false; error: string };

/** The business owner accepts/declines a network request. Accept links the agency (source "network"). */
export async function respondToNetworkRequest(input: { requestId: string; accept: boolean; owner: BusinessOwner },
  connectionTx?: Prisma.TransactionClient): Promise<NetworkRespondResult> {
  const db = connectionTx ?? prisma;
  const req = await db.progressionConnectionRequest.findUnique({
    where: { id: input.requestId, ...(connectionTx ? { progressionBusinessId: input.owner.businessId } : {}) },
    select: {
      id: true, status: true, createdAt: true, agencyId: true, progressionBusinessId: true, initiatedBy: true,
      requestedByUserId: true,
      agency: { select: { name: true } },
      progressionBusiness: { select: { name: true } },
    },
  });
  if (!req || req.initiatedBy !== "agency") return { ok: false, error: "Request not found." };
  if (req.progressionBusinessId !== input.owner.businessId) return { ok: false, error: "This request isn't for your business." };
  if (req.status !== "pending") return { ok: false, error: "This request has already been handled." };
  if (req.createdAt < connectRequestCutoff()) return { ok: false, error: "This request has expired. Ask them to send a new one." };

  // The connector spends its approval in the transaction supplied by the
  // caller. A withdrawn or already answered request cannot be used again.
  const where = { id: req.id, ...(connectionTx ? { status: "pending" as const, initiatedBy: "agency",
    progressionBusinessId: input.owner.businessId, agencyId: req.agencyId, createdAt: { gte: connectRequestCutoff() } } : {}) };
  if (input.accept) {
    const save = async (tx: Prisma.TransactionClient) => {
      await tx.progressionBusinessClient.upsert({
        where: { progressionBusinessId_agencyId: { progressionBusinessId: req.progressionBusinessId, agencyId: req.agencyId } },
        create: { progressionBusinessId: req.progressionBusinessId, agencyId: req.agencyId, source: "network" },
        update: { removedAt: null, source: "network" },
      });
      await tx.progressionConnectionRequest.update({
        where,
        data: { status: "accepted", respondedAt: new Date(), respondedByUserId: input.owner.userId },
      });
    };
    if (connectionTx) await save(connectionTx);
    else await prisma.$transaction(save);
  } else {
    await db.progressionConnectionRequest.update({
      where,
      data: { status: "declined", respondedAt: new Date(), respondedByUserId: input.owner.userId },
    });
  }
  // Tell the requesting agency director either way (best-effort, non-blocking).
  // An approved connector reply checks delivery and the recipient after commit.
  if (!connectionTx) await notifyRequesterOfNetworkResponse({
    requesterUserId: req.requestedByUserId,
    agencyId: req.agencyId,
    businessName: req.progressionBusiness.name,
    accepted: input.accept,
  });
  return { ok: true, accepted: input.accept, agencyName: req.agency.name };
}

/**
 * Flag-gated boolean: is the viewer a progression-business owner? Used to pick
 * owner-facing empty-state copy (their files come from clients they add, not
 * from being assigned work) without repeating the flag + owner check on every
 * surface. Flag off short-circuits with no query.
 */
export async function isBusinessOwnerViewer(session: Session): Promise<boolean> {
  if (!progressionBusinessesEnabled()) return false;
  return (await resolveBusinessOwner(session)) !== null;
}

/**
 * Is the viewer a member (owner OR team) of an EXTERNAL progression business —
 * i.e. a sales_progressor whose business is not TSP? True for anyone who sees a
 * whole business book rather than TSP's per-user assigned work. Used to pick
 * business-book framing (titles/columns/empty states) without ever touching TSP
 * staff: a TSP sales_progressor (isTsp business, or none) returns false. Flag off
 * short-circuits with no query.
 */
export async function isExternalProgressorViewer(session: Session): Promise<boolean> {
  if (!progressionBusinessesEnabled()) return false;
  if (session.user.role !== "sales_progressor") return false;
  const me = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: { progressionBusiness: { select: { isTsp: true } } },
  });
  return !!me?.progressionBusiness && !me.progressionBusiness.isTsp;
}

export type AddClientAgencyInput = {
  owner: BusinessOwner;
  agentName: string;
  agentEmail: string;
  agencyName: string;
  // How the business charges this client, captured at add time. Null = not set
  // yet (the owner can set it on the client's page, and adding a sale is gated
  // on it). A flat rate is the common case captured in the modal.
  feeModel?: ClientFeeModel | null;
};

export type AddClientAgencyResult =
  | { ok: true; agencyId: string; userId: string; inviteSent: boolean }
  | { ok: false; error: string };

/**
 * Create a client agency + its pending director + the business↔agency link.
 * The director is created WITHOUT a password (pending) — they activate their
 * login separately. Creates NO transaction and grants NO transaction access.
 */
export async function addClientAgency(input: AddClientAgencyInput): Promise<AddClientAgencyResult> {
  const email = input.agentEmail.toLowerCase().trim();

  const existing = await prisma.user.findUnique({ where: { email }, select: { id: true } });
  if (existing) {
    // V1 SECURITY INVARIANT: a client agency must be NEW to the platform (one agency
    // belongs to one progression business — see the @@unique on
    // ProgressionBusinessClient.agencyId). This is what makes it safe for
    // getClientAgencyDetail to expose the agency's full team roster + settings to the
    // business owner: every client agency was provisioned BY that business, never an
    // independently-owned one. If this rule is ever relaxed to allow linking a
    // pre-existing agency, getClientAgencyDetail MUST be guarded so it doesn't expose
    // an independent agency's people/settings. Adding an existing agency is a deferred
    // growth feature.
    return { ok: false, error: "That email already has an account. For now, each client agency must be new to Sales Progressor." };
  }

  // Reuses the canonical agency+director creator (atomic) and creates the
  // business↔agency link inside the SAME transaction, so a failure can't leave an
  // orphan agency (email taken, no client link, impossible to re-add). No password
  // → the director is pending until they set one. A reserved / already-taken agency
  // name surfaces as a friendly result rather than an unhandled throw.
  let userId: string;
  let agencyId: string;
  try {
    ({ userId, agencyId } = await createDirectorWithAgency({
      name: input.agentName.trim(),
      email,
      role: "director",
      agencyName: input.agencyName.trim(),
      clientLink: {
        progressionBusinessId: input.owner.businessId,
        // Only store a fee if one was entered; otherwise it stays unset and the
        // owner is prompted to set it (and add-sale is gated).
        feeModel: input.feeModel ? (input.feeModel as object) : null,
      },
    }));
  } catch (e) {
    if (e instanceof CompanyNameUnavailableError) return { ok: false, error: e.message };
    // Check-then-create race: the email-exists check above isn't atomic with the
    // create, so a concurrent add on the same email can trip the unique constraint.
    // Return the same friendly message rather than an unhandled 500.
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") {
      return { ok: false, error: "That email already has an account. For now, each client agency must be new to Sales Progressor." };
    }
    throw e;
  }

  // Seed the new client agency's portal display from the business default, so the
  // buyer/seller portal starts out matching what the owner set on their Client-
  // portal settings page. The agency row was just created with all-true schema
  // defaults; copy the business's four flags over. A failure here mustn't strand
  // the created agency, so it's isolated — the owner can still bulk-apply later by
  // re-saving a default (setBusinessPortalDefaultAction writes through to clients).
  try {
    const portalDefault = await prisma.progressionBusiness.findUnique({
      where: { id: input.owner.businessId },
      select: { showPortalKeyDates: true, showPortalCosts: true, showPortalProgressPercent: true, showPortalWelcomeSheet: true },
    });
    if (portalDefault) {
      await prisma.agency.update({
        where: { id: agencyId },
        data: {
          showPortalKeyDates: portalDefault.showPortalKeyDates,
          showPortalCosts: portalDefault.showPortalCosts,
          showPortalProgressPercent: portalDefault.showPortalProgressPercent,
          showPortalWelcomeSheet: portalDefault.showPortalWelcomeSheet,
        },
      });
    }
  } catch (err) {
    console.error(`[progression] portal-default seed failed for agency ${agencyId}`, err);
  }

  let inviteSent = false;
  // Best-effort onboarding email with a set-password link. A send failure is
  // logged, not fatal — the account exists and the agent can use Forgot password.
  try {
    const business = await prisma.progressionBusiness.findUnique({
      where: { id: input.owner.businessId },
      select: { name: true, senderEmail: true },
    });
    inviteSent = await sendClientAgentSetupEmail({
      userId,
      email,
      businessName: business?.name ?? "Your progressor",
      senderEmail: business?.senderEmail ?? null,
    });
  } catch (err) {
    console.error(`[progression] client_agent_setup email failed for ${email}`, err);
  }

  console.log(
    `[AUDIT] progression_client_added businessId=${input.owner.businessId} agencyId=${agencyId} agentUserId=${userId} by=${input.owner.userId}`,
  );
  return { ok: true, agencyId, userId, inviteSent };
}

export type ProgressionClient = {
  linkId: string;
  agencyId: string;
  agencyName: string;
  agent: { id: string; name: string; email: string; pending: boolean } | null;
  // Files this business progresses for the client agency (NOT the agency's whole
  // book — the link grants no visibility of the agency's other files).
  fileCount: number;
};

/** List a business's client agencies with their director + progressed-file count. */
export async function listClientsForBusiness(businessId: string): Promise<ProgressionClient[]> {
  const links = await prisma.progressionBusinessClient.findMany({
    where: { progressionBusinessId: businessId },
    orderBy: { createdAt: "desc" },
    select: {
      id: true,
      agency: {
        select: {
          id: true,
          name: true,
          users: {
            where: { role: "director" },
            orderBy: { createdAt: "asc" },
            take: 1,
            select: { id: true, name: true, email: true, password: true },
          },
        },
      },
    },
  });

  // Count only files tagged to THIS business, grouped by agency.
  const counts = await prisma.propertyTransaction.groupBy({
    by: ["agencyId"],
    where: { progressionBusinessId: businessId },
    _count: true,
  });
  const countByAgency = new Map(counts.map((c) => [c.agencyId, c._count]));

  return links.map((l) => {
    const director = l.agency.users[0] ?? null;
    return {
      linkId: l.id,
      agencyId: l.agency.id,
      agencyName: l.agency.name,
      agent: director
        ? { id: director.id, name: director.name, email: director.email, pending: !director.password }
        : null,
      fileCount: countByAgency.get(l.agency.id) ?? 0,
    };
  });
}

// Lightweight onboarding-stage signal for the hub empty state (critique #188):
// how many clients the business has, how many are still awaiting their agent's
// sign-up (pending = director has no password yet), and one sample name for copy.
// Cheap: one query, used only when a business owner has no sales yet.
export type BusinessClientStage = { total: number; pending: number; sampleName: string | null };

export async function getBusinessClientStage(businessId: string): Promise<BusinessClientStage> {
  const links = await prisma.progressionBusinessClient.findMany({
    where: { progressionBusinessId: businessId, removedAt: null },
    orderBy: { createdAt: "asc" },
    select: {
      agency: {
        select: { name: true, users: { where: { role: "director" }, orderBy: { createdAt: "asc" }, take: 1, select: { password: true } } },
      },
    },
  });
  let pending = 0;
  for (const l of links) if (!l.agency.users[0]?.password) pending++;
  return { total: links.length, pending, sampleName: links[0]?.agency.name ?? null };
}

// ─── Clients workspace: the richer overview powering /agent/clients ───────────

export type ClientOverviewRow = {
  removedAt?: string;
  hasSales?: boolean;
  portfolio?: {
    brandColor: string | null;
    directors: {name:string; photo:string|null}[];
    photo: string | null;
    missingPrices: number;
    managed?:boolean; expired?:boolean;
    unexchanged: number;
    missingFees: number;
    expectedPence: number;
    pricing: ClientFeeModel | null;
  };
  linkId: string;
  agencyId: string;
  name: string;
  contact: string | null;
  email: string | null;
  pending: boolean;
  logoUrl: string | null;
  tileColor: string | null; // the logo's detected background, for the list tile
  people: number;
  active: number;
  pipelinePence: number;
  exchanged: number;
  status: "active" | "invite" | "removed";
  removed: boolean; // archived (removedAt set) — rendered greyed, reinstate-only
};

export type ClientsOverview = {
  // The owner's own business identity, for the Clients-header settings control.
  // shortName is the optional tight-UI label (e.g. the agent file's "Managed by"
  // badge); null falls back to name.
  business: { name: string; shortName: string | null };
  earned?: {all:number; missing:number; month:number; monthMissing:number};
  totals: { agencies: number; activeSales: number; pipelinePence: number; exchangedThisMonth: number };
  clients: ClientOverviewRow[];
};

/**
 * The Clients landing data for a progression business: per-agency rows (active
 * sales, pipeline, exchanged, people, logo, status) plus book-wide totals. Only
 * counts files tagged to THIS business (the client relationship never exposes
 * the agency's other files). One transaction read, aggregated in memory — a
 * progressor's book is small, so this stays cheap.
 */
export async function getClientsOverview(businessId: string, portfolio = false): Promise<ClientsOverview> {
  const business = await prisma.progressionBusiness.findUnique({
    where: { id: businessId },
    select: { name: true, shortName: true },
  });

  // Both active and archived links — archived ones render greyed with a reinstate
  // control, and drop out of the book totals below.
  const links = await prisma.progressionBusinessClient.findMany({
    where: { progressionBusinessId: businessId },
    orderBy: { createdAt: "asc" },
    select: {
      id: true,
      removedAt: true,
      feeModel: portfolio,
      provisionedByBusiness: portfolio,
      agency: {
        select: {
          id: true,
          name: true,
          logoPath: true,
          logoTileColor: true,
          emailTheme: portfolio,
          _count: { select: { users: true } },
          users: {
            where: { role: "director", ...(portfolio ? { deactivatedAt: null } : {}) },
            orderBy: { createdAt: "asc" },
            take: portfolio ? 3 : 1,
            select: { name: true, email: true, password: true, image: portfolio },
          },
        },
      },
    },
  });
  // Agencies still active (not archived) — totals are summed over these only.
  const activeAgencyIds = new Set(links.filter((l) => !l.removedAt).map((l) => l.agency.id));

  const txns = await prisma.propertyTransaction.findMany({
    // Migrated (imported) sales ARE billable for a business (founder, C2a) and appear
    // on the client invoice, so they must count here too — the invoice excludes only
    // demo files (audit SP-6).
    where: { progressionBusinessId: businessId, isDemo: false },
    select: { agencyId: true, status: true, purchasePrice: true, priceAtExchange: true, clientFeeTerms: !omitUnmigratedClientTerms, exchangedAt: true, tenure: portfolio },
  });

  // Reuse the owner-only link and file reads and the same per-sale pricing as client detail.
  const rates = new Map(links.map(l => [l.agency.id, portfolio ? validatedFeeTerms(l.feeModel) : null]));
  const now = new Date();
  const {start: monthStart, end: monthEnd} = billingMonthRange(now);

  type Agg = { unexchanged:number; missingPrices:number; missingFees:number; expectedPence:number; active: number; pipeline: number; exchanged: number };
  const byAgency = new Map<string, Agg>();
  let totalActive = 0;
  let totalPipeline = 0;
  let exchangedThisMonth = 0;
  const earned={all:0,missing:0,month:0,monthMissing:0};
  const emails=portfolio?links.flatMap(link=>{
    const user=link.agency.users[0];
    return !link.removedAt&&link.provisionedByBusiness&&user&&!user.password?[user.email.toLowerCase()]:[];
  }):[];
  const expiry=new Map<string,number>();
  if(emails.length){
    const tokens=await prisma.verificationToken.findMany({
      where:{identifier:{in:emails}},select:{identifier:true,expires:true}
    }).catch(()=>[]);
    for(const token of tokens)expiry.set(token.identifier,Math.max(expiry.get(token.identifier)??0,token.expires.getTime()));
  }

  for (const t of txns) {
    const a = byAgency.get(t.agencyId) ?? { active: 0, pipeline: 0, exchanged: 0, unexchanged:0, missingPrices:0, missingFees:0, expectedPence:0 };
    // Per-row stats are kept for every agency (so an archived row can still show
    // its history), but book-wide totals only count agencies still on the list.
    const counts = activeAgencyIds.has(t.agencyId);
    if (t.status === "active") {
      a.active += 1;
      if (portfolio && counts) {
        if (t.purchasePrice == null) a.missingPrices++;
        // As on the agency page, exchanged fees are earned, no longer expected.
        if (!t.exchangedAt) {
          a.unexchanged++;
          const fee = assignedClientFee(t);
          if (fee == null) a.missingFees++;
          else a.expectedPence += fee;
        }
      }
      a.pipeline += t.purchasePrice ?? 0;
      if (counts) { totalActive += 1; totalPipeline += t.purchasePrice ?? 0; }
    }
    if (t.exchangedAt) {
      a.exchanged += 1;
      const inMonth=new Date(t.exchangedAt)>=monthStart && new Date(t.exchangedAt)<monthEnd;
      if (counts && inMonth) exchangedThisMonth += 1;
      if(portfolio&&counts){
        const fee=assignedClientFee(t);
        if(fee==null){earned.missing++;if(inMonth)earned.monthMissing++}
        else {earned.all+=fee;if(inMonth)earned.month+=fee}
      }
    }
    byAgency.set(t.agencyId, a);
  }

  const clients: ClientOverviewRow[] = links.map((l) => {
    const d = l.agency.users[0] ?? null;
    const agg = byAgency.get(l.agency.id) ?? { active: 0, pipeline: 0, exchanged: 0, unexchanged:0, missingPrices:0, missingFees:0, expectedPence:0 };
    const pending = d ? !d.password : true;
    const removed = !!l.removedAt;
    return {
      ...(portfolio && l.removedAt ? {removedAt:l.removedAt.toISOString(),hasSales:byAgency.has(l.agency.id)} : {}),
      ...(portfolio && !removed ? { hasSales: byAgency.has(l.agency.id), portfolio: {
        brandColor: sanitizeEmailThemeInput(l.agency.emailTheme)?.buttonColor || l.agency.logoTileColor,
        directors: l.agency.users.map(u=>({name:u.name,photo:getAvatarPublicUrl(u.image)})),
        managed:l.provisionedByBusiness,
        expired:!!d&&pending&&l.provisionedByBusiness&&(expiry.get(d.email.toLowerCase())??Infinity)<=now.getTime(),
        pricing: rates.get(l.agency.id) ?? null, photo: getAvatarPublicUrl(d?.image ?? null),
        unexchanged: agg.unexchanged, missingPrices: agg.missingPrices, missingFees: agg.missingFees, expectedPence: agg.expectedPence,
      } } : {}),
      linkId: l.id,
      agencyId: l.agency.id,
      name: l.agency.name,
      contact: d?.name ?? null,
      email: d?.email ?? null,
      pending,
      logoUrl: getAgencyLogoUrl(l.agency.logoPath),
      tileColor: l.agency.logoTileColor,
      people: l.agency._count.users,
      active: agg.active,
      pipelinePence: agg.pipeline,
      exchanged: agg.exchanged,
      status: removed ? "removed" : pending ? "invite" : "active",
      removed,
    };
  });

  return {
    business: { name: business?.name ?? "", shortName: business?.shortName ?? null },
    ...(portfolio?{earned}:{}),
    totals: { agencies: activeAgencyIds.size, activeSales: totalActive, pipelinePence: totalPipeline, exchangedThisMonth },
    clients,
  };
}

// ─── Single client agency: the detail workspace at /agent/clients/[agencyId] ──

export type AgencySale = { addedAt?:number; feePence?: number|null; termsMissing?:boolean; pricePence?:number|null; agentId?:string|null; tenure?:string|null; id: string; address: string; status: string; exchanged: boolean; photoUrl: string | null };
export type AgencyPerson = {
  jobTitle?: string | null;
  id: string; name: string; email: string; role: string; pending: boolean;
  image: string | null;          // avatar URL, if they've set a photo
  canViewAll: boolean;           // sees all the agency's sales vs only their own
  inviteExpiresAt: number | null; // epoch ms the set-up link expires (pending only)
  lastLoginAt: number | null;     // epoch ms of their last sign-in (null = never)
};
export type RemovedPerson = { id: string; name: string; email: string; image: string | null };
export type ClientAgencyFlags = {
  solicitorChase: boolean;
  enquiryChase: boolean;
  weeklyUpdate: boolean;
  portalKeyDates: boolean;
  portalCosts: boolean;
  portalProgress: boolean;
};
// The current branding state for the Branding tab's studio. Structurally the
// studio's BrandingInitial (appAccent omitted — not applicable to a client).
export type ClientBranding = {
  logoUrl: string | null;
  tileColor: string | null;
  scale: LogoScale | null;
  align: LogoAlign | null;
  theme: EmailThemeInput | null;
};

export type ClientAgencyDetail = {
  agencyId: string;
  name: string;
  logoUrl: string | null;
  brandColor: string;
  contact: string | null;
  email: string | null;
  pending: boolean;
  status: "active" | "invite";
  removed: boolean; // archived client — workspace shows a reinstate zone, not remove
  // Independent agency (not provisioned by this business): its brand is read-only
  // and its People list is trimmed to directors + the staff on this business's
  // files. Drives the marketplace guard in the workspace UI.
  independent: boolean;
  active: number;
  // In-progress = active PLUS on-hold (paused). Removal is blocked while this is
  // > 0 (a paused sale is still live), so the confirm UI must read this, not
  // `active` alone, or it promises a removal the server will reject.
  inProgress: number;
  pipelinePence: number;
  exchanged: number;
  completed: number;
  withdrawn: number;
  avgDaysToExchange: number | null;
  exchangeSampleSize?: number;
  conversionPct: number | null;
  fallThroughPct: number | null;
  completePct: number;
  checks: { label: string; done: boolean }[];
  sales: AgencySale[];
  people: AgencyPerson[];
  removedPeople: RemovedPerson[];
  flags: ClientAgencyFlags;
  branding: ClientBranding;
  feeModel: ClientFeeModel | null;
  invalidPricing?: boolean;
  feeGaps?: {earned:number; pipeline:number; month:number; monthExchanges:number; pipelineSales:number};
  fees: { earnedPence: number; pipelinePence: number; thisMonthPence: number; avgPence: number | null };
};

/**
 * The workspace data for one client agency. OWNER-SCOPED: returns null unless a
 * ProgressionBusinessClient link exists between this business and the agency, and
 * only ever counts files tagged to this business (never the agency's other work).
 */
export async function getClientAgencyDetail(businessId: string, agencyId: string): Promise<ClientAgencyDetail | null> {
  // A provisioned client agency's full roster + settings are exposed to the
  // business owner (it built that agency). An INDEPENDENT agency (linked via a
  // connection request) runs its own account, so below we trim its People to
  // directors + the staff on this business's files and mark it `independent` so the
  // workspace renders its brand read-only. The write guard is assertOwnerOfClient's
  // `requireProvisioned` option, applied to the brand + roster mutations.
  const link = await prisma.progressionBusinessClient.findUnique({
    where: { progressionBusinessId_agencyId: { progressionBusinessId: businessId, agencyId } },
    select: { id: true, feeModel: true, removedAt: true, provisionedByBusiness: true },
  });
  if (!link) return null;
  const feeModel = validatedFeeTerms(link.feeModel);
  // Independent = an agency this business did NOT provision (linked via a connection
  // request; it runs its own account). Its brand is read-only here and its People
  // list is trimmed to directors + the staff actually on this business's files.
  const independent = !link.provisionedByBusiness;

  const agency = await prisma.agency.findUnique({
    where: { id: agencyId },
    select: {
      id: true, name: true, logoPath: true, logoTileColor: true, logoScale: true, logoAlign: true, emailTheme: true,
      solicitorChaseEnabled: true, enquiryReplyChaseEnabled: true, weeklyClientUpdatesEnabled: true,
      showPortalKeyDates: true, showPortalCosts: true, showPortalProgressPercent: true,
      // All users — split into active roster vs removed tombstones below.
      users: {
        orderBy: { createdAt: "asc" },
        select: { id: true, name: true, email: true, role: true, jobTitle:true, password: true, image: true, canViewAllFiles: true, deactivatedAt: true, lastLoginAt: true },
      },
    },
  });
  if (!agency) return null;

  const txns = await prisma.propertyTransaction.findMany({
    // Include migrated sales: they're billable and on the client invoice, so the
    // owner's fee/earned/exchanged figures must match it (audit SP-6).
    where: { progressionBusinessId: businessId, agencyId, isDemo: false },
    orderBy: { createdAt: "desc" },
    select: { id: true, propertyAddress: true, status: true, purchasePrice: true, priceAtExchange: true, clientFeeTerms: !omitUnmigratedClientTerms, exchangedAt: true, createdAt: true, photoStoragePath: true, tenure: true, agentUserId: true, originalAgentUserId: true },
  });

  // Agency-side people actually on this business's files (the agent of record now
  // + before any reassign). Used to trim an independent agency's People list to the
  // colleagues this business has sales with, rather than its whole org.
  const onFileUserIds = new Set<string>();
  for (const t of txns) {
    if (t.agentUserId) onFileUserIds.add(t.agentUserId);
    if (t.originalAgentUserId) onFileUserIds.add(t.originalAgentUserId);
  }

  // Property thumbnails for the Sales tab rows — same signed-URL pattern as the
  // chains service; missing photos fall back to the standard art client-side.
  const photoPaths = [...new Set(txns.map((t) => t.photoStoragePath).filter((p): p is string => !!p))];
  let photoMap = new Map<string, string>();
  if (photoPaths.length) {
    const { getSignedUrlMap } = await import("@/lib/supabase-storage");
    photoMap = await getSignedUrlMap(photoPaths);
  }

  const now = new Date();
  const {start: monthStart, end: monthEnd} = billingMonthRange(now);
  let active = 0, onHold = 0, pipeline = 0, exchanged = 0, completed = 0, withdrawn = 0, started = 0;
  const feeGaps = {earned:0, pipeline:0, month:0, monthExchanges:0, pipelineSales:0};
  let feeEarned = 0, feePipeline = 0, feeThisMonth = 0, feeExchangedCount = 0;
  const exchangeDays: number[] = [];
  for (const t of txns) {
    if (t.status !== "draft") started += 1;
    if (t.status === "active") { active += 1; pipeline += t.purchasePrice ?? 0; }
    if (t.status === "on_hold") onHold += 1;
    if (t.status === "completed") completed += 1;
    if (t.status === "withdrawn") withdrawn += 1;
    const fee = assignedClientFee(t);
    if (t.exchangedAt) {
      if (fee == null) feeGaps.earned++;
      if (new Date(t.exchangedAt) >= monthStart && new Date(t.exchangedAt) < monthEnd) {
        feeGaps.monthExchanges++;
        if (fee == null) feeGaps.month++;
      }
    } else if (t.status === "active") {
      feeGaps.pipelineSales++;
      if (fee == null) feeGaps.pipeline++;
    }
    if (t.exchangedAt) {
      exchanged += 1;
      const d = Math.round((new Date(t.exchangedAt).getTime() - new Date(t.createdAt).getTime()) / 86400000);
      if (d >= 0) exchangeDays.push(d);
      if (fee != null) { feeEarned += fee; feeExchangedCount += 1; if (new Date(t.exchangedAt) >= monthStart && new Date(t.exchangedAt) < monthEnd) feeThisMonth += fee; }
    } else if (t.status === "active" && fee != null) {
      feePipeline += fee;
    }
  }
  const feeAvg = feeExchangedCount ? Math.round(feeEarned / feeExchangedCount) : null;
  const avgDaysToExchange = exchangeDays.length ? Math.round(exchangeDays.reduce((a, b) => a + b, 0) / exchangeDays.length) : null;
  const conversionPct = started ? Math.round((exchanged / started) * 100) : null;
  const fallThroughPct = started ? Math.round((withdrawn / started) * 100) : null;

  // Active roster vs removed (soft-deleted to `viewer` with deactivatedAt).
  // For an independent agency, the business has no business seeing the whole org:
  // show directors (always reachable) + only the staff on its own files. A
  // provisioned agency shows its full roster, as before.
  const fullActiveUsers = agency.users.filter((u) => u.role === "director" || u.role === "negotiator");
  const activeUsers = independent
    ? fullActiveUsers.filter((u) => u.role === "director" || onFileUserIds.has(u.id))
    : fullActiveUsers;
  // Removed tombstones are a management view — never shown for an independent agency.
  const removedUsers = independent ? [] : agency.users.filter((u) => u.role === "viewer" && u.deactivatedAt);
  const director = activeUsers.find((u) => u.role === "director") ?? activeUsers[0] ?? null;
  const pending = director ? !director.password : true;

  // Invite expiry for pending people, from their set-password verificationToken.
  const pendingEmails = activeUsers.filter((u) => !u.password).map((u) => u.email.toLowerCase());
  const expiryByEmail = new Map<string, number>();
  if (pendingEmails.length) {
    const tokens = await prisma.verificationToken.findMany({
      where: { identifier: { in: pendingEmails } },
      select: { identifier: true, expires: true },
    });
    for (const t of tokens) {
      const e = t.expires.getTime();
      if (!expiryByEmail.has(t.identifier) || e > expiryByEmail.get(t.identifier)!) expiryByEmail.set(t.identifier, e);
    }
  }

  const theme = (agency.emailTheme ?? {}) as Record<string, unknown>;
  const themeColor = typeof theme.buttonColor === "string" ? theme.buttonColor : null;
  const brandColor = themeColor || agency.logoTileColor || "#FF6B4A";

  const checks = [
    { label: "Logo added", done: !!agency.logoPath },
    { label: "Brand colour", done: !!themeColor },
    { label: "Agent joined", done: !pending },
    { label: "First sale", done: txns.length > 0 },
  ];
  const completePct = Math.round((checks.filter((c) => c.done).length / checks.length) * 100);

  return {
    agencyId: agency.id,
    name: agency.name,
    logoUrl: getAgencyLogoUrl(agency.logoPath),
    brandColor,
    contact: director?.name ?? null,
    email: director?.email ?? null,
    pending,
    status: pending ? "invite" : "active",
    removed: !!link.removedAt,
    independent,
    active, inProgress: active + onHold, pipelinePence: pipeline, exchanged,
    completed, withdrawn, avgDaysToExchange, exchangeSampleSize: exchangeDays.length, conversionPct, fallThroughPct,
    completePct, checks,
    // Drafts (half-created sales) are excluded from the client's sales list —
    // consistent with the metrics above, which don't count them as "started".
    sales: txns
      .filter((t) => t.status !== "draft")
      .map((t) => ({
        id: t.id,
        address: t.propertyAddress,
        feePence: assignedClientFee(t), termsMissing: !validatedFeeTerms(t.clientFeeTerms), pricePence: t.purchasePrice, agentId: t.agentUserId, tenure: t.tenure,
        status: t.status,
        exchanged: !!t.exchangedAt,
        addedAt: t.createdAt.getTime(),
        photoUrl: t.photoStoragePath ? photoMap.get(t.photoStoragePath) ?? null : null,
      })),
    people: activeUsers.map((u) => ({
      id: u.id, name: u.name, email: u.email, role: u.role, jobTitle:u.jobTitle, pending: !u.password,
      image: getAvatarPublicUrl(u.image), canViewAll: u.canViewAllFiles,
      inviteExpiresAt: !u.password ? (expiryByEmail.get(u.email.toLowerCase()) ?? null) : null,
      lastLoginAt: u.lastLoginAt ? u.lastLoginAt.getTime() : null,
    })),
    removedPeople: removedUsers.map((u) => ({ id: u.id, name: u.name, email: u.email, image: getAvatarPublicUrl(u.image) })),
    flags: {
      solicitorChase: agency.solicitorChaseEnabled,
      enquiryChase: agency.enquiryReplyChaseEnabled,
      weeklyUpdate: agency.weeklyClientUpdatesEnabled,
      portalKeyDates: agency.showPortalKeyDates,
      portalCosts: agency.showPortalCosts,
      portalProgress: agency.showPortalProgressPercent,
    },
    branding: {
      logoUrl: getAgencyLogoUrl(agency.logoPath),
      tileColor: agency.logoTileColor,
      scale: (agency.logoScale as LogoScale | null) ?? null,
      align: (agency.logoAlign as LogoAlign | null) ?? null,
      theme: sanitizeEmailThemeInput(agency.emailTheme),
    },
    feeModel,
    invalidPricing: link.feeModel != null && !feeModel,
    feeGaps,
    fees: { earnedPence: feeEarned, pipelinePence: feePipeline, thisMonthPence: feeThisMonth, avgPence: feeAvg },
  };
}

// The inviting-progressor read helpers live in the lean lib/progression/inviting
// module (prisma only, no email). Re-exported here so existing server-side callers
// keep their import path. agent-session imports them DIRECTLY from the lean module,
// never via this file, because this file statically pulls the email/SMTP sender
// chain (which would break the client bundle — see lib/progression/inviting).
export { getInvitingProgressorName, getInvitingProgressor, getProgressorsForAgency, getProgressorCopy } from "@/lib/progression/inviting";
export type { InvitingProgressor, ProgressorCopy } from "@/lib/progression/inviting";

/**
 * Owner-scoped guard: resolve the business owner AND confirm the agency is their
 * client. A REMOVED (archived) client is frozen — every management action that
 * goes through this guard is blocked until the client is reinstated. The reinstate
 * action passes `allowRemoved` so it can still act on an archived client; the read
 * path (getClientAgencyDetail) doesn't use this guard, so a removed client still
 * renders (greyed, with a Reinstate control).
 */
export async function assertOwnerOfClient(
  session: Session,
  agencyId: string,
  opts?: { allowRemoved?: boolean; requireProvisioned?: boolean },
): Promise<BusinessOwner | null> {
  const owner = await resolveBusinessOwner(session);
  if (!owner) return null;
  const link = await prisma.progressionBusinessClient.findUnique({
    where: { progressionBusinessId_agencyId: { progressionBusinessId: owner.businessId, agencyId } },
    select: { id: true, removedAt: true, provisionedByBusiness: true },
  });
  if (!link) return null;
  if (link.removedAt && !opts?.allowRemoved) return null;
  // Marketplace guard: actions that edit the AGENCY's own account (its brand, its
  // roster) are allowed only on an agency this business provisioned. An independent
  // agency linked via a connection request manages its own brand + people, so these
  // writes are refused even though the owner legitimately holds the client link.
  if (opts?.requireProvisioned && !link.provisionedByBusiness) return null;
  return owner;
}
