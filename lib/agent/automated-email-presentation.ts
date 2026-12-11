export type PendingEmailTiming = "past" | "scheduled" | "undated";

export function pendingEmailTiming(scheduledFor: Date | null, snapshot: number): PendingEmailTiming {
  if (scheduledFor === null) return "undated";
  const scheduledAt = new Date(scheduledFor).getTime();
  if (!Number.isFinite(scheduledAt)) return "undated";
  return scheduledAt < snapshot ? "past" : "scheduled";
}
