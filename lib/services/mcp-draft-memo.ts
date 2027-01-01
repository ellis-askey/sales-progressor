import "server-only";
import { formatBytes } from "@/lib/upload/document-upload";
import type { DraftMemo } from "@/lib/mcp/actions/sale-draft-requests";
import { accountFile } from "./mcp-account-file";
import { locateDraftMemo } from "./mcp-sale-drafts";

// Only the author of the current draft in this workspace can share it.
export const { review: reviewDraftMemo, share: shareDraftMemo } = accountFile(
  "read_draft_memo",
  (db, { me }, ref: DraftMemo) => locateDraftMemo(db, me, ref),
  row => row.memo,
  (row, ref, { org, destination, stateVersion }) => {
    const { memo } = row;
    return {
      kind: "account" as const, propertyAddress: org.name, heading: "Share one memorandum of sale",
      rows: [
        { label: "Connection", value: destination }, { label: "Agency", value: row.client },
        { label: "Property", value: row.address }, { label: "Document", value: memo.name },
        { label: "Type and size", value: memo.type + " · " + formatBytes(memo.size) },
        { label: "Draft version", value: String(row.revision) }, { label: "Last saved", value: row.updatedAt },
      ],
      bodyLabel: "What you are sharing",
      body: "The assistant will receive this whole memorandum. It may include personal information. Only approve if you can share it. The provider may keep a copy. You cannot recall it once shared.",
      memoReview: { ref, stateVersion },
    };
  },
);
