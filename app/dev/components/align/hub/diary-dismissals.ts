// Keep the existing Current per-day storage contract.
const STORE = "hubDiaryDismissed";

export function readDiaryDismissals(day: string): Set<string> {
  try {
    const values = JSON.parse(localStorage.getItem(STORE) ?? "{}")?.[day];
    return new Set(Array.isArray(values) ? values.filter((value) => typeof value === "string") : []);
  } catch {
    return new Set();
  }
}

export function writeDiaryDismissals(day: string, events: Set<string>) {
  try {
    localStorage.setItem(STORE, JSON.stringify({ [day]: [...events] }));
  } catch {
    // Keep the current view usable when browser storage is unavailable.
  }
}
