// Support messenger (Business OS Batch 7B, M4) — attachment STORAGE seam.
//
// Reuses the transaction-documents direct-upload pipeline verbatim
// (lib/supabase-storage.ts: createDocumentUploadUrl / storageObjectExists /
// getSignedUrl — same private "transaction-documents" bucket, under a
// support/<org>/ prefix) and the document-upload validation rules via
// ./attachment-rules. Flow mirrors app/api/transactions/[id]/documents:
// mint a one-time signed upload URL → browser PUTs straight to storage
// (bypasses the ~4.5 MB serverless body cap) → the message send records the
// rows after re-validating and confirming the objects actually landed.
//
// Serving is the headline security property: NO public URLs, storage paths
// never leave the server after upload. Every view/download goes through
// getSupportAttachmentForActor, which re-verifies conversation membership
// (customer org or superadmin — the same actorOwnsConversation check as every
// other support read) and mints a fresh short-lived signed URL per request.

import { prisma } from "@/lib/prisma";
import {
  createDocumentUploadUrl,
  getSignedUrl,
  storageObjectExists,
} from "@/lib/supabase-storage";
import { actorOwnsConversation, type SupportActor } from "./service";
import {
  supportStoragePrefix,
  validateSupportAttachmentFile,
  type SupportAttachmentInput,
} from "./attachment-rules";

/** Per-request read-URL lifetime. Long enough for a render + click, short
 *  enough that a leaked URL goes stale fast. */
export const SUPPORT_ATTACHMENT_URL_TTL_SECONDS = 120;

/** Where a support upload lands: always under the SESSION actor's org prefix,
 *  random object name, sanitised extension (same convention as
 *  buildDocumentStoragePath). */
export function buildSupportAttachmentPath(actor: SupportActor, fileName: string): string {
  const ext =
    (fileName.split(".").pop() ?? "bin").toLowerCase().replace(/[^a-z0-9]/g, "") || "bin";
  return `${supportStoragePrefix(actor)}${Date.now()}-${Math.random().toString(36).slice(2)}.${ext}`;
}

/** Mint a one-time signed upload URL for this actor. Validation first (size /
 *  type — the document-upload rules), then the org-prefixed path. Throws when
 *  storage is unconfigured — the route turns that into an honest error. */
export async function mintSupportAttachmentUploadUrl(
  actor: SupportActor,
  req: { fileName: string; mimeType: string; sizeBytes: number },
): Promise<{ uploadUrl: string; storagePath: string } | { error: string }> {
  const rejection = validateSupportAttachmentFile(req);
  if (rejection) return { error: rejection };
  const storagePath = buildSupportAttachmentPath(actor, req.fileName);
  const { uploadUrl } = await createDocumentUploadUrl(storagePath);
  return { uploadUrl, storagePath };
}

/** Confirms every claimed object actually landed in the bucket before the
 *  message records rows for them (same guard as the documents finalize step).
 *  Returns a human-facing error, or null when all objects exist. */
export async function verifySupportAttachmentsUploaded(
  attachments: SupportAttachmentInput[],
): Promise<string | null> {
  for (const a of attachments) {
    const exists = await storageObjectExists(a.storagePath).catch(() => false);
    if (!exists) return "That attachment didn't finish uploading. Remove it and try again.";
  }
  return null;
}

export interface SupportAttachmentAccess {
  url: string;
  fileName: string;
  mimeType: string;
}

/** Membership-checked, per-request signed read URL. Returns null for a
 *  missing attachment AND for one the actor may not see — no existence oracle
 *  across tenants (same contract as getConversation). */
export async function getSupportAttachmentForActor(
  actor: SupportActor,
  attachmentId: string,
): Promise<SupportAttachmentAccess | null> {
  const attachment = await prisma.supportAttachment.findUnique({
    where: { id: attachmentId },
    select: {
      id: true,
      fileName: true,
      mimeType: true,
      storagePath: true,
      message: {
        select: {
          conversation: { select: { agencyId: true, businessId: true } },
        },
      },
    },
  });
  if (!attachment) return null;
  if (!actorOwnsConversation(actor, attachment.message.conversation)) return null;
  const url = await getSignedUrl(attachment.storagePath, SUPPORT_ATTACHMENT_URL_TTL_SECONDS);
  return { url, fileName: attachment.fileName, mimeType: attachment.mimeType };
}
