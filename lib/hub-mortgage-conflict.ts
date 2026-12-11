import { toUKDateStr } from "@/lib/utils";

export function mortgageExpiryContext(expiry: Date | null, exchange: Date | null, estimated: boolean, now = new Date()) {
  const expiryDay = expiry && Number.isFinite(+expiry) ? toUKDateStr(expiry) : null;
  const exchangeDay = exchange && Number.isFinite(+exchange) ? toUKDateStr(exchange) : null;
  return {
    expired: expiryDay !== null && expiryDay < toUKDateStr(now),
    conflict: expiryDay && exchangeDay && expiryDay < exchangeDay
      ? estimated ? "potential" as const : "confirmed" as const
      : undefined,
  };
}
