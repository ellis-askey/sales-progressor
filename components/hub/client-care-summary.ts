import {
  assess,
  careQueue,
  display,
  type CareBook,
} from "@/components/focus/client-care/care";

export function clientCareSummary({ rows, day, interval }: CareBook) {
  const all = rows.map((row) => assess(row, interval, day));
  const due = careQueue(all, "Due");
  const next = careQueue(all, "Upcoming")[0];
  return {
    total: rows.length,
    paused: all.filter((a) => a.state === "Paused").length,
    overdue: due.filter((a) => a.state === "Overdue").length,
    today: due.filter((a) => a.state === "Due today").length,
    next: next && display(next.due, day),
    // Never pass contact details, correspondence or the rest of the book to Hub.
    items: due.map(
      ({
        row,
        missing,
        failed,
        last,
        label,
        state,
        late,
        partial,
        latest,
      }) => ({
        id: String(row.id),
        side: row.side,
        address: row.address,
        names: row.people.map((p) => p.name),
        missing,
        partial,
        signal: failed
          ? "Email failed"
          : latest?.kind === "incoming"
            ? "Incoming contact"
            : latest?.kind === "attempt"
              ? "Call attempted"
              : partial && !missing
                ? "Incomplete details"
                : "",
        urgent: state === "Overdue",
        status: missing ? "Add details" : label,
        context: missing
          ? late
            ? late + "d overdue"
            : "No phone or email"
          : !last
            ? "First contact"
            : "Last contact " + display(last.at, day),
      }),
    ),
  };
}
export type ClientCareSummary = ReturnType<typeof clientCareSummary>;
