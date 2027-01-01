"use server";

// Chase the neighbour agent above/below in the chain — server actions.
//
// Thin auth + multi-tenant guard (Law 7) around lib/services/neighbour-chase.ts,
// mirroring app/actions/onward.ts. Agent-side only; the recipient is a chain stub
// agent, never a client or solicitor (those use the ChaseDrawer, untouched here).

import { requireSession } from "@/lib/session";
import { getAccessScope, scopeOwnershipWhere } from "@/lib/security/access-scope";
import { canAgentAccessFile } from "@/lib/security/agent-file-access";
import { prisma } from "@/lib/prisma";
import { extractFirstName } from "@/lib/contacts/displayName";
import {
  draftNeighbourChase,
  sendNeighbourChase,
  logNeighbourChaseHandoff,
  setNeighbourAgent,
  getNeighbourChaseContext,
  getLinkChaseContext,
  draftLinkChase,
  sendLinkChase,
  logLinkChaseHandoff,
  type NeighbourChaseDirection,
  type ChainRecipients,
  type DraftNeighbourResult,
  type SendNeighbourResult,
  type SetNeighbourAgentResult,
  type NeighbourContextResult,
  type LinkContextResult,
  type DraftLinkResult,
  type SendLinkResult,
} from "@/lib/services/neighbour-chase";

// Ownership gate. Throws if the transaction is out of the caller's scope.
async function requireTxInScope(transactionId: string) {
  const session = await requireSession();
  const scope = getAccessScope(session);
  const tx = await prisma.propertyTransaction.findFirst({
    where: scopeOwnershipWhere(scope, transactionId),
    select: { id: true, agentUserId: true, assignedUserId: true },
  });
  if (!tx || !await canAgentAccessFile(session, tx)) throw new Error("Transaction not found");
  return { session };
}

// Load the chase context (recipient, next step, cc option) without writing the
// AI draft — so the drawer can render on open and only generate on click.
export async function getNeighbourChaseContextAction(input: {
  transactionId: string;
  direction: NeighbourChaseDirection;
  stepName?: string | null;
}): Promise<NeighbourContextResult> {
  await requireTxInScope(input.transactionId);
  return getNeighbourChaseContext(input.transactionId, input.direction, input.stepName);
}

// Save the neighbour agent's name + email onto the chain stub above/below, so
// the chase can go out and we remember them. Used by the drawer's inline "add
// the agent's details" entry when we don't have their email yet.
export async function setNeighbourAgentAction(input: {
  transactionId: string;
  direction: NeighbourChaseDirection;
  name: string;
  email: string;
}): Promise<SetNeighbourAgentResult> {
  await requireTxInScope(input.transactionId);
  return setNeighbourAgent(input.transactionId, input.direction, input.name, input.email);
}

export async function draftNeighbourChaseAction(input: {
  transactionId: string;
  direction: NeighbourChaseDirection;
  tone: string;
  // Optional: chase about a specific far-side step (per-step chase).
  stepName?: string | null;
}): Promise<DraftNeighbourResult> {
  const { session } = await requireTxInScope(input.transactionId);
  const senderFirstName = session.user.name ? extractFirstName(session.user.name) : "the team";
  return draftNeighbourChase(input.transactionId, input.direction, input.tone, senderFirstName, input.stepName);
}

export async function sendNeighbourChaseAction(input: ChainRecipients & {
  transactionId: string;
  direction: NeighbourChaseDirection;
  subject: string;
  bodyHtml: string;
  bodyText: string;
  force?: boolean;
}): Promise<SendNeighbourResult> {
  const { session } = await requireTxInScope(input.transactionId);
  return sendNeighbourChase({
    transactionId: input.transactionId,
    direction: input.direction,
    subject: input.subject,
    bodyHtml: input.bodyHtml,
    bodyText: input.bodyText,
    force: input.force,
    reviewedTo: input.reviewedTo, reviewedCopies: input.reviewedCopies, includeCc: input.includeCc,
    user: {
      id: session.user.id,
      name: session.user.name,
      email: session.user.email,
      role: session.user.role,
      agencyId: session.user.agencyId,
    },
  });
}

// ─── Exchange-push link chase (critique #285) ─────────────────────────────────
// Chase a SPECIFIC chain link (any position, claimed or stub) to confirm it's
// ready to exchange. The ownership gate is on the FILE the push checklist is open
// on; the service then verifies the link is in that file's chain.

export async function getLinkChaseContextAction(input: {
  fileTransactionId: string;
  chainLinkId: string;
}): Promise<LinkContextResult> {
  await requireTxInScope(input.fileTransactionId);
  return getLinkChaseContext(input.fileTransactionId, input.chainLinkId);
}

export async function draftLinkChaseAction(input: {
  fileTransactionId: string;
  chainLinkId: string;
  tone: string;
}): Promise<DraftLinkResult> {
  const { session } = await requireTxInScope(input.fileTransactionId);
  const senderFirstName = session.user.name ? extractFirstName(session.user.name) : "the team";
  return draftLinkChase(input.fileTransactionId, input.chainLinkId, input.tone, senderFirstName);
}

export async function sendLinkChaseAction(input: ChainRecipients & {
  fileTransactionId: string;
  chainLinkId: string;
  subject: string;
  bodyHtml: string;
  bodyText: string;
  force?: boolean;
}): Promise<SendLinkResult> {
  const { session } = await requireTxInScope(input.fileTransactionId);
  return sendLinkChase({
    fileTransactionId: input.fileTransactionId,
    chainLinkId: input.chainLinkId,
    subject: input.subject,
    bodyHtml: input.bodyHtml,
    bodyText: input.bodyText,
    force: input.force,
    reviewedTo: input.reviewedTo, reviewedCopies: input.reviewedCopies, includeCc: input.includeCc,
    user: {
      id: session.user.id,
      name: session.user.name,
      email: session.user.email,
      role: session.user.role,
      agencyId: session.user.agencyId,
    },
  });
}

export async function openLinkChaseInEmailAction(input: ChainRecipients & {
  fileTransactionId: string;
  chainLinkId: string;
  subject: string;
  bodyText: string;
  force?: boolean;
}): Promise<SendLinkResult> {
  const { session } = await requireTxInScope(input.fileTransactionId);
  return logLinkChaseHandoff({
    fileTransactionId: input.fileTransactionId,
    chainLinkId: input.chainLinkId,
    subject: input.subject,
    bodyText: input.bodyText,
    force: input.force,
    reviewedTo: input.reviewedTo, reviewedCopies: input.reviewedCopies, includeCc: input.includeCc,
    user: {
      id: session.user.id,
      name: session.user.name,
      email: session.user.email,
      role: session.user.role,
      agencyId: session.user.agencyId,
    },
  });
}

// Check the recipients again before handing an unsent draft to the email app.
export async function openNeighbourChaseInEmailAction(input: ChainRecipients & {
  transactionId: string;
  direction: NeighbourChaseDirection;
  subject: string;
  bodyText: string;
  force?: boolean;
}): Promise<SendNeighbourResult> {
  const { session } = await requireTxInScope(input.transactionId);
  return logNeighbourChaseHandoff({
    transactionId: input.transactionId,
    direction: input.direction,
    subject: input.subject,
    bodyText: input.bodyText,
    force: input.force,
    reviewedTo: input.reviewedTo, reviewedCopies: input.reviewedCopies, includeCc: input.includeCc,
    user: {
      id: session.user.id,
      name: session.user.name,
      email: session.user.email,
      role: session.user.role,
      agencyId: session.user.agencyId,
    },
  });
}
