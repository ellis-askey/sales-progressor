import "server-only";

// Authoritative GOV.UK bank-holiday ingestion. ONLY the refresh cron
// (app/api/cron/refresh-bank-holidays) calls this — it is NEVER invoked from a
// per-day working-day calculation. It fetches, validates the WHOLE payload, and
// rejects wholesale on any defect so a GOV.UK outage / HTML error page / partial
// response can never overwrite the last-known-good calendar with garbage.

const SOURCE_URL = "https://www.gov.uk/bank-holidays.json";
const DIVISIONS = ["england-and-wales", "scotland", "northern-ireland"] as const;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export type FetchedBankHoliday = { division: string; date: string; title: string; notes: string };
export type BankHolidaySourceResult = {
  dates: FetchedBankHoliday[];
  /** Max england-and-wales date — the confirmed coverage end. */
  maxCoveredDate: string;
  fetchedAt: Date;
};

export async function fetchBankHolidays(): Promise<BankHolidaySourceResult> {
  const res = await fetch(SOURCE_URL, { cache: "no-store" });
  if (!res.ok) throw new Error(`gov.uk bank-holidays fetch failed: HTTP ${res.status}`);
  const json: unknown = await res.json();

  // Wholesale validation — any defect throws, so the caller keeps last-known-good.
  if (!json || typeof json !== "object") throw new Error("payload not an object");
  const root = json as Record<string, { division?: string; events?: unknown[] } | undefined>;
  for (const div of DIVISIONS) {
    if (!root[div] || !Array.isArray(root[div]!.events)) throw new Error(`missing division ${div}`);
  }
  if (root["england-and-wales"]!.events!.length === 0) throw new Error("england-and-wales empty");

  const dates: FetchedBankHoliday[] = [];
  for (const div of DIVISIONS) {
    for (const ev of root[div]!.events as Array<Record<string, unknown>>) {
      const date = ev.date;
      const title = ev.title;
      if (typeof date !== "string" || !DATE_RE.test(date) || Number.isNaN(Date.parse(date))) {
        throw new Error(`bad date in ${div}: ${String(date)}`);
      }
      if (typeof title !== "string" || !title) throw new Error(`bad title in ${div}`);
      dates.push({ division: div, date, title, notes: typeof ev.notes === "string" ? ev.notes : "" });
    }
  }

  const ewDates = dates.filter((d) => d.division === "england-and-wales").map((d) => d.date).sort();
  const maxCoveredDate = ewDates[ewDates.length - 1];
  if (!maxCoveredDate) throw new Error("no england-and-wales dates");
  return { dates, maxCoveredDate, fetchedAt: new Date() };
}
