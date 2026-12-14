// Client-side support-attachment upload (Business OS Batch 7B, M4).
// The same three-step direct-to-storage flow as lib/upload/direct-upload.ts
// (mint a signed URL → PUT the bytes straight to storage → the message send
// records the row), shared by the customer chat and the admin workspace so
// both sides upload identically. Validation mirrors the server exactly via
// the shared rules module — a file the server would refuse never starts
// uploading.

import {
  validateSupportAttachmentFile,
  type SupportAttachmentInput,
} from "@/lib/services/support/attachment-rules";

export type SupportUploadResult =
  | { ok: true; attachment: SupportAttachmentInput }
  | { ok: false; error: string };

async function readError(res: Response, fallback: string): Promise<string> {
  const json = await res.json().catch(() => null);
  return (json as { error?: string } | null)?.error ?? fallback;
}

export async function uploadSupportAttachment(file: File): Promise<SupportUploadResult> {
  const mimeType = file.type || "application/octet-stream";
  const rejection = validateSupportAttachmentFile({
    fileName: file.name,
    mimeType,
    sizeBytes: file.size,
  });
  if (rejection) return { ok: false, error: rejection };

  // 1. Mint a one-time signed upload URL (org-scoped path, server-derived).
  const mintRes = await fetch("/api/support/attachments/upload-url", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ fileName: file.name, mimeType, sizeBytes: file.size }),
  });
  if (!mintRes.ok) {
    return {
      ok: false,
      error: await readError(mintRes, "We couldn't upload that file. Please try again."),
    };
  }
  const { uploadUrl, storagePath } = (await mintRes.json()) as {
    uploadUrl: string;
    storagePath: string;
  };

  // 2. Bytes straight to storage — bypasses the serverless body cap.
  const put = await fetch(uploadUrl, {
    method: "PUT",
    headers: { "content-type": mimeType, "x-upsert": "false" },
    body: file,
  });
  if (!put.ok) {
    if (put.status === 413) {
      return { ok: false, error: "That file is too large. Please upload one under 25 MB." };
    }
    return { ok: false, error: "We couldn't upload that file. Please try again." };
  }

  // 3. The caller sends the message with this row; the server re-validates
  //    and confirms the object exists before recording anything.
  return {
    ok: true,
    attachment: { fileName: file.name, mimeType, sizeBytes: file.size, storagePath },
  };
}
