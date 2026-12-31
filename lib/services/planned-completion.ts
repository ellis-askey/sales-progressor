// Shared with the Completions menu, Hub and the inline date editor.
// A plan can be the exchange day itself and can be in the future. Neither
// entering nor removing this date records the actual completion.
export function plannedCompletion(exchangedAt: Date | null, day: string | null, reason?: string) {
  if (day && exchangedAt && day.slice(0, 10) < exchangedAt.toISOString().slice(0, 10)) {
    throw new Error("A completion date can't be before exchange.");
  }
  const completionDate = day ? new Date(day) : null;
  const dateStr = completionDate?.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });
  const because = reason ? ` (${reason})` : "";
  const activity = dateStr ? `Completion date set to ${dateStr}${because}.` : `Completion date removed${because}.`;
  return { completionDate, activity };
}
