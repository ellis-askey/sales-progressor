import "server-only";
import { DOCUMENT_CATEGORIES } from "@/lib/portal-documents";
import { readFileSections } from "@/lib/services/mcp-file-sections";
import type { SaleClient } from "@/lib/services/mcp-reviewed-sale";
import { MAX_DOCUMENT_BYTES, validateUploadRequest } from "@/lib/upload/document-upload";
import { safeActivityInput } from "../secure-copy";

type Input = {
  category?: string;
  docType?: string;
  file?: { filename: string; mimeType: string; fileSize: number };
};
type Doc = { documentRef: string; filename: string; mimeType: string; fileSize: number;
  docType: string | null; uploadedAt: string; uploadedBy: string; source: string };

// Leave file selection, uploading and storage authorisation in the signed-in
// Documents tab. A metadata match never establishes the contents of a document.
export async function checkDocument(ctx: SaleClient, saleRef: string, docs: Doc[], input: Input) {
  const { category, docType, file } = input;
  const groups = DOCUMENT_CATEGORIES.filter(g => (!category || g.key === category) &&
    (!docType || g.docs.some(d => d.key === docType)));
  if (!groups.length || (file && (!safeActivityInput(file.filename) ||
      /[<>/\\\u0000-\u001f]/.test(file.filename)))) return null;
  const rejected = file && validateUploadRequest({ filename: file.filename, size: file.fileSize, contentType: file.mimeType });

  // Resolve the signed-in destination only after the usual scope and
  // per-file checks. Use the same section as the property overview.
  const view = await readFileSections(ctx, saleRef);
  const documents = view?.sections.find(s => s.key === "documents");
  if (!documents) return null;
  const options = groups.map(g => ({ category: g.key, label: g.label,
    ...(category || docType ? { types: g.docs.filter(d => !docType || d.key === docType)
      .map(d => ({ docType: d.key, label: d.label })) } : {}),
  }));
  const same = (s: string) => s.normalize("NFC").trim().toLowerCase();
  const matches = docs.filter(d =>
    (!category || groups.some(g => g.docs.some(k => k.key === d.docType))) &&
    (!docType || docType === d.docType) &&
    (!file || (same(d.filename) === same(file.filename) && d.fileSize === file.fileSize && d.mimeType === file.mimeType)));
  return {
    url: documents.url, action: "Add document", options, maxBytes: MAX_DOCUMENT_BYTES,
    selected: !!docType, ...(file && { fitsSizeAndType: !rejected, rejection: rejected }),
    matches: matches.length, matchingRefs: matches.map(d => d.documentRef), uploadedByAssistant: false,
    note: "Check the sale and any existing copies. Choose the category, type and file in TSP. " +
      "Check the list again after uploading. Matches compare metadata only. Leave contents and private links in TSP unless separately approved.",
  };
}
