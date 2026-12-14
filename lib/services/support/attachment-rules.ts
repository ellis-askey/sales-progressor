// Support messenger (Business OS Batch 7B, M4) — attachment RULES.
//
// Pure, client-safe validation shared by the customer composer, the admin
// composer, the upload-url mint route and the service layer, so the client
// check always mirrors the server check. The size/type limits are NOT new —
// they are the transaction-documents direct-upload limits
// (lib/upload/document-upload.ts: 25 MB, pdf/jpeg/png/doc/docx, max 3 files),
// reused per Law 4 rather than inventing a parallel policy.
//
// Tenancy (Law 7): every support attachment lives under its owning org's
// storage prefix — support/agency-<id>/, support/business-<id>/ or
// support/tsp/ — derived from the SESSION actor, never from client input.
// A message can only reference objects under the SENDER's own prefix, so a
// cross-tenant storagePath is structurally impossible to attach.

import {
  validateUploadRequest,
  MAX_UPLOAD_FILES,
  MAX_DOCUMENT_BYTES,
  ALLOWED_UPLOAD_MIME,
} from "@/lib/upload/document-upload";

export { MAX_DOCUMENT_BYTES, ALLOWED_UPLOAD_MIME };

/** Max files on one support message — same ceiling as the document uploader. */
export const MAX_SUPPORT_ATTACHMENTS = MAX_UPLOAD_FILES;

/** The actor shape the rules need (a subset of SupportActor — kept structural
 *  so this module never imports the service layer). */
export interface SupportStorageActor {
  agencyId: string | null;
  businessId: string | null;
  isSuperadmin: boolean;
}

export interface SupportAttachmentInput {
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  storagePath: string;
}

/** The org-scoped storage prefix every one of this actor's attachments must
 *  live under. Fail-closed: an actor with no org and no superadmin powers has
 *  no prefix and cannot attach at all. */
export function supportStoragePrefix(actor: SupportStorageActor): string {
  if (actor.agencyId) return `support/agency-${actor.agencyId}/`;
  if (actor.businessId) return `support/business-${actor.businessId}/`;
  if (actor.isSuperadmin) return "support/tsp/";
  throw new Error("Support attachments require an agency or progression-business membership");
}

/** Size/type validation for one file — the transaction-documents rules,
 *  verbatim. Returns a human-facing message, or null when fine. */
export function validateSupportAttachmentFile(f: {
  fileName: string;
  mimeType: string;
  sizeBytes: number;
}): string | null {
  return validateUploadRequest({
    filename: f.fileName,
    contentType: f.mimeType,
    size: f.sizeBytes,
  });
}

/** Full server-side check for the attachments riding on one message: count,
 *  per-file size/type, and the tenancy prefix (every storagePath must sit
 *  under the SENDER's own org prefix — cross-tenant refused). */
export function validateSupportAttachmentsForActor(
  actor: SupportStorageActor,
  attachments: SupportAttachmentInput[],
): string | null {
  if (attachments.length === 0) return null;
  if (attachments.length > MAX_SUPPORT_ATTACHMENTS) {
    return `You can attach up to ${MAX_SUPPORT_ATTACHMENTS} files per message.`;
  }
  const prefix = supportStoragePrefix(actor);
  for (const a of attachments) {
    const rejection = validateSupportAttachmentFile(a);
    if (rejection) return rejection;
    if (!a.storagePath.startsWith(prefix) || a.storagePath.includes("..")) {
      return "That attachment isn't available.";
    }
  }
  return null;
}

/** Rendered inline (constrained <img>) vs a download row. */
export function isImageAttachment(mimeType: string): boolean {
  return mimeType.startsWith("image/");
}
