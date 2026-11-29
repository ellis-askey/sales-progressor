// lib/mcp/comms/recipients.ts
//
// Server-side resolution of the sender and recipient addresses for a sale. The AI
// never supplies these — it passes a recipient REFERENCE and the drafted content;
// TSP resolves the authorised sender, the real address, and the milestone
// recipient set. Synthetic addresses here; the pilot swaps these for
// resolveAgencySenderForTransaction + the real contacts behind the scope guard.

import type { SyntheticSale } from "@/lib/mcp/synthetic/fixtures";
import { getContacts } from "@/lib/mcp/synthetic/detail";
import type { NotifyRecipient } from "@/lib/mcp/comms/notify";

// Synthetic notification-suppression preference (for the matrix test): this buyer
// has opted out of client emails.
const SUPPRESSED_REFS = new Set(["PURCHASER_A2"]);

export function resolveSender(sale: SyntheticSale): { from: string; display: string } {
  const from = `updates@${sale.agencyId}.example`;
  return { from, display: `The agency team <${from}>` };
}

export function resolveRecipientAddress(contactRef: string): string {
  // Resolved server-side; never returned to the AI in full and never AI-supplied.
  return `${contactRef.toLowerCase()}@recipient.example`;
}

export function isSuppressed(contactRef: string): boolean {
  return SUPPRESSED_REFS.has(contactRef);
}

/** The vendor + purchaser recipients for a milestone notification, with prefs. */
export function milestoneRecipients(sale: SyntheticSale): NotifyRecipient[] {
  return getContacts(sale.id)
    .filter((c) => c.kind === "vendor" || c.kind === "purchaser")
    .map((c) => ({
      recipientRef: c.ref,
      side: c.kind === "vendor" ? "vendor" : "purchaser",
      to: resolveRecipientAddress(c.ref),
      suppressed: isSuppressed(c.ref),
    }));
}
