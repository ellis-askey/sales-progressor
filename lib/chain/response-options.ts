import type { ChainNotificationType, ChainWithdrawalStatus } from "@prisma/client";

export const VALID_STATUSES = ["REMARKETING", "WAITING", "BREAK_CHAIN", "WITHDRAW"] as const;
export type ResponseStatus = (typeof VALID_STATUSES)[number];

// Which response statuses are valid for each notification type. Anything else
// is a 400 "That option isn't valid for this notification" — never a 500.
export const VALID_RESPONSES_BY_TYPE: Record<ChainNotificationType, ResponseStatus[]> = {
  LOST_BUYER: ["REMARKETING", "WITHDRAW"],
  LOST_PURCHASE: ["REMARKETING", "BREAK_CHAIN", "WITHDRAW"],
  ASKED_TO_WAIT: ["WAITING", "WITHDRAW"],
  // Closed-loop arc (2026-06-05): BUYER_FOUND + CHAIN_DETACHED are
  // informational by design — no response options. The chain widget
  // surfaces them as read-only "we told you" cards; if the agent wants
  // to act on the news, they go into their own file and use the normal
  // controls (relist, withdraw, status changes). The API rejects any
  // attempted response on these types with a 400.
  BUYER_FOUND: [],
  CHAIN_DETACHED: [],
};

// Map the agent's chosen status to the ChainWithdrawalStatus enum value stored
// on both the notification row and (denormalised) on the recipient's link.
// WITHDRAW becomes WITHDRAWN on the link.
export function statusToLinkStatus(status: ResponseStatus): ChainWithdrawalStatus {
  if (status === "WITHDRAW") return "WITHDRAWN";
  return status; // REMARKETING / WAITING / BREAK_CHAIN match directly
}
