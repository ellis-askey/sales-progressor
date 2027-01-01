import "server-only";
import { formatBytes } from "@/lib/upload/document-upload";
import type { SupportFile } from "@/lib/mcp/actions/account-requests";
import { progressionBusinessesEnabled } from "@/lib/progression/flags";
import { accountFile } from "./mcp-account-file";
import { actorOwnsConversation } from "./support/service";
import { supportStoragePrefix, validateSupportAttachmentFile } from "./support/attachment-rules";

export const { review: reviewSupportFile, share: shareSupportFile } = accountFile(
  "read_support_attachment",
  async (db, { me, actor, org }, ref: SupportFile) => {
    if (me.progressionBusinessId && !progressionBusinessesEnabled()) throw new Error();
    const attachment = await db.supportAttachment.findFirstOrThrow({
      where: {
        id: ref.attachmentRef, message: {
          conversationId: ref.conversationRef, senderKind: { in: ["customer", "tsp"] },
          conversation: { agencyId: actor.agencyId, businessId: actor.businessId },
        },
      },
      select: {
        id: true, fileName: true, mimeType: true, sizeBytes: true, storagePath: true, createdAt: true,
        message: { select: { id: true, senderKind: true, createdAt: true,
          conversation: { select: { id: true, subject: true, agencyId: true, businessId: true } } } },
      },
    });
    const { message, storagePath: path, fileName: name, mimeType: type, sizeBytes: size } = attachment;
    if (!actorOwnsConversation(actor, message.conversation) || validateSupportAttachmentFile(attachment) ||
        size < 1 || size > 3 * 1024 * 1024 || !["image/jpeg","image/png","application/pdf"].includes(type)) throw new Error();
    // Attachments are stored under the sender, including TSP-side replies.
    // No private links, paths from a tool call, system notes or legacy objects.
    const prefix = message.senderKind === "tsp" ? "support/tsp/" : supportStoragePrefix(actor);
    if (!/^[\w-]+$/.test(org.id) || !path.startsWith(prefix) || !/^\d+-[a-z0-9]+\.[a-z0-9]+$/.test(path.slice(prefix.length))) throw new Error();
    return { id: attachment.id, messageId: message.id, sender: message.senderKind,
      sent: message.createdAt.toISOString(), uploaded: attachment.createdAt.toISOString(),
      conversation: message.conversation.id, subject: message.conversation.subject, file: { name, type, size, path } };
  },
  row => row.file,
  (row, ref, { org, destination, stateVersion }) => {
    const { file } = row;
    return {
      kind: "account" as const, propertyAddress: org.name, heading: "Share one support attachment?",
      rows: [
        { label: "Connection", value: destination }, { label: "Conversation", value: row.subject || "Support" },
        { label: "From", value: row.sender === "tsp" ? "TSP Support" : "Your organisation" },
        { label: "Message date", value: row.sent }, { label: "Attachment", value: file.name },
        { label: "Type and size", value: file.type + " · " + formatBytes(file.size) },
      ],
      bodyLabel: "What you are sharing",
      body: "The assistant receives this whole attachment. Check the file in TSP first. Do not share passwords, codes, payment details or information you cannot disclose. The provider may keep a copy. Sharing cannot be undone.",
      supportFileReview: { ref, stateVersion },
    };
  },
);
