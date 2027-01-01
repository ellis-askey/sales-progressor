import "server-only";
import type { Session } from "next-auth";
import type { Prisma } from "@prisma/client";
import { getAccessScope, scopeOwnershipWhere } from "@/lib/security/access-scope";
import { canAgentAccessFile } from "@/lib/security/agent-file-access";
import { prisma } from "@/lib/prisma";
import { canManageStub, ownershipFromLinkRow, loadChainEditContext } from "@/lib/chain/stub-permissions";
import { chainEmailSubject } from "@/lib/chain/chain-email";
import { splitComposeAddress } from "@/lib/services/compose-recipients";
import { buildSaleShareSummary } from "@/lib/chain/share-summary";
import { getChainForTransactionV2, type ChainNodeSolicitorNote } from "./chains";
import type { IntelViewer } from "@/lib/chain/intel";

export type ChainEmailStubEdit = {
  id: string;
  stubPropertyAddress: string | null;
  stubAgencyName: string | null;
  stubAgentName: string | null;
  stubAgentEmail: string | null;
  stubAgentPhone: string | null;
  stubNotes: string | null;
};

export type ChainEmailAgent = {
  linkId: string;
  name: string;
  email: string | null;
  address: string; // street line, for display in the picker
  // Account photo — only for a claimed (connected) agency's agent; null for a
  // stub agent (shows the grey agent avatar instead).
  image: string | null;
  // The stub's current details, so the no-email flow can open the edit drawer.
  // Null for claimed agencies and the anchor estate agent (they have emails).
  editing: ChainEmailStubEdit | null;
};

export type ChainEmailDraft = {
  anchorTransactionId: string;
  chainId: string;
  subject: string;
  agents: ChainEmailAgent[];
  // The chain's solicitors — a SECOND recipient group in the composer. Built from
  // the viewer's per-node solicitor notes + their own file's solicitors (which
  // surface as prefills on the adjacent nodes), deduped by email.
  solicitors: ChainEmailAgent[];
  // "Share our latest" — the factual progress block for OUR sale (null if it
  // can't be built). The composer drops it in on demand; never auto-inserted.
  shareSummaryHtml: string | null;
  // Founder-only (prod testing): show the "Full chain email" button, which calls
  // composeChainQuestionsEmail with the current recipients.
  canComposeFullChain: boolean;
};

// Called only by the signed-in server action or the independently scoped
// connector. The optional reader can narrow access before deduplication.
export async function chainEmailDraftFor(
  session: Session,
  transactionId: string,
  canComposeFullChain: boolean,
  reader?: {
    db: Prisma.TransactionClient;
    activeBuyerRoundId: string | null;
    includeSolicitor: (linkId: string, note: ChainNodeSolicitorNote) => Promise<boolean>;
  },
): Promise<{ ok: true; draft: ChainEmailDraft } | { ok: false; error: string }> {
  const db = reader?.db ?? prisma;
  const scope = getAccessScope(session);

  // Law 7: you can only build a chain email from a sale you can access. Also
  // grab the chain this sale belongs to + (for outsourced) its estate agent.
  const owned = await db.propertyTransaction.findFirst({
    where: scopeOwnershipWhere(scope, transactionId),
    select: {
      id: true, serviceType: true, propertyAddress: true, agentUserId: true, assignedUserId: true, activeBuyerRoundId: true,
      agentUser: { select: { id: true, name: true, email: true, image: true, firmName: true } },
      chainLink: { select: { chainId: true } },
    },
  });
  if (!owned || !await canAgentAccessFile(session, owned)) return { ok: false, error: "You don't have access to this sale." };
  if (!owned.chainLink) return { ok: false, error: "This sale isn't in a chain yet." };
  const chainId = owned.chainLink.chainId;

  // Build the "Share our latest" block in parallel with the chain reads below.
  const summaryPromise = buildSaleShareSummary(transactionId, reader ?? { db, activeBuyerRoundId: owned.activeBuyerRoundId });

  const links = await db.chainLink.findMany({
    where: { chainId },
    select: {
      id: true, position: true, transactionId: true,
      stubPropertyAddress: true, stubAgencyName: true, stubAgentName: true, stubAgentEmail: true,
      stubAgentPhone: true, stubNotes: true,
      claimedByUserId: true, createdByUserId: true, stubSearchStatus: true, stubSearchBrief: true,
      createdBy: { select: { agencyId: true } },
      transaction: { select: { propertyAddress: true, agencyId: true, assignedUserId: true, agentUserId: true, progressionBusinessId: true } },
    },
    orderBy: { position: "asc" },
  });

  // Edit context (only the "business" scope needs the extra lookup) — the same
  // context the edit routes use, so email-visibility tracks edit-permission.
  const editCtx = await loadChainEditContext(session, chainId);

  // Subject lists EVERY sale (including yours).
  const firstLines = links
    .map((l) => splitComposeAddress(l.transaction?.propertyAddress ?? l.stubPropertyAddress ?? "").line1)
    .filter(Boolean);

  // A client still looking for a property can occupy a link. That never
  // makes them an agent, even if their address also appears on another link.
  const clients = await db.contact.findMany({
    where: { propertyTransactionId: transactionId, roleType: { in: ["vendor", "purchaser"] } },
    select: { email: true },
  });
  const excluded = new Set(clients.map(c => c.email?.trim().toLowerCase()).filter(Boolean));
  const others = links.filter(l => {
    if (l.transactionId === transactionId) return false;
    if (!l.transactionId && (!l.stubPropertyAddress?.trim() || l.stubSearchStatus || l.stubSearchBrief)) {
      if (l.stubAgentEmail) excluded.add(l.stubAgentEmail.trim().toLowerCase());
      return false;
    }
    return true;
  });
  const professional = (p: ChainEmailAgent) => !p.email || !excluded.has(p.email.trim().toLowerCase());

  // Claimed links point at a real user (the agency that joined) — batch their
  // name + email + photo. Stub links carry the neighbour details you entered.
  const claimerIds = others.map((l) => l.claimedByUserId).filter((x): x is string => !!x);
  const claimers = claimerIds.length
    ? await db.user.findMany({
        where: { id: { in: claimerIds } },
        select: { id: true, name: true, email: true, firmName: true, image: true },
      })
    : [];
  const claimerById = new Map(claimers.map((u) => [u.id, u]));

  const agents: ChainEmailAgent[] = others.map((l) => {
    const address = splitComposeAddress(l.transaction?.propertyAddress ?? l.stubPropertyAddress ?? "").line1;
    if (l.claimedByUserId) {
      const u = claimerById.get(l.claimedByUserId);
      return {
        linkId: l.id,
        name: u?.name?.trim() || u?.firmName?.trim() || l.stubAgencyName?.trim() || "Agent",
        email: u?.email ?? null,
        address,
        image: u?.image ?? null,
        editing: null,
      };
    }
    // Stub: show the email only when the viewer may manage this stub (the same
    // rule that let them add it). Others see the agent with no email.
    const canManage = canManageStub(session, ownershipFromLinkRow(l), editCtx);
    return {
      linkId: l.id,
      name: l.stubAgentName?.trim() || l.stubAgencyName?.trim() || "Agent",
      email: canManage ? (l.stubAgentEmail ?? null) : null,
      address,
      image: null,
      editing: canManage
        ? {
            id: l.id,
            stubPropertyAddress: l.stubPropertyAddress,
            stubAgencyName: l.stubAgencyName,
            stubAgentName: l.stubAgentName,
            stubAgentEmail: l.stubAgentEmail,
            stubAgentPhone: l.stubAgentPhone,
            stubNotes: l.stubNotes,
          }
        : null,
    };
  });

  // Outsourced files: the progressor (TSP / external business) isn't the estate
  // agent, so include the anchor sale's own agent — "the agent that added it" —
  // as a recipient too. (On a self-managed file that agent is the viewer.)
  if (owned.serviceType === "outsourced" && owned.agentUser) {
    const u = owned.agentUser;
    agents.unshift({
      linkId: `anchor-${transactionId}`,
      name: u.name?.trim() || u.firmName?.trim() || "Agent",
      email: u.email ?? null,
      address: splitComposeAddress(owned.propertyAddress).line1,
      image: u.image ?? null,
      editing: null,
    });
  }

  // Solicitors — the second recipient group. Reuse the chain read that already
  // applies per-viewer visibility (your private neighbour notes + your own file's
  // solicitors, which surface as prefills on the adjacent nodes). Flatten every
  // node's buyer/seller solicitor and DEDUPE by email — a firm acts on a sale AND
  // its onward purchase, so it would otherwise appear twice.
  const viewer: IntelViewer = {
    userId: session.user.id,
    role: session.user.role,
    agencyId: session.user.agencyId ?? null,
    businessId: session.user.progressionBusinessId ?? null,
    canViewAllFiles: session.user.canViewAllFiles,
    scope,
  };
  const chainV2 = await getChainForTransactionV2(transactionId, session.user.id, viewer);
  const solByEmail = new Map<string, ChainEmailAgent>();
  for (const l of chainV2?.links ?? []) {
    for (const note of [l.solicitors?.buyer, l.solicitors?.seller]) {
      const email = note?.email?.trim();
      if (!email || !note || (reader && !await reader.includeSolicitor(l.id, note))) continue;
      const key = email.toLowerCase();
      if (solByEmail.has(key)) continue;
      solByEmail.set(key, {
        linkId: l.id,
        name: note!.handler?.trim() || note!.firm?.trim() || "Solicitor",
        email,
        address: l.stubPropertyAddress ?? "",
        image: null,
        editing: null,
      });
    }
  }
  const solicitors = [...solByEmail.values()];

  const shareInner = await summaryPromise;
  return {
    ok: true,
    draft: {
      anchorTransactionId: transactionId,
      chainId,
      subject: chainEmailSubject(firstLines),
      agents: agents.filter(professional),
      solicitors: solicitors.filter(professional),
      shareSummaryHtml: shareInner ? `<div data-cem-share="1">${shareInner}</div>` : null,
      canComposeFullChain,
    },
  };
}
