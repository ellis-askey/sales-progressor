import type { PendingInboundRow, PendingCandidate } from "@/lib/services/pending-inbound";

function threadKey(subject: string): string {
  let s = subject.trim().toLowerCase();
  for (;;) {
    const stripped = s.replace(/^(re|fw|fwd)\s*:\s*/i, "");
    if (stripped === s) break;
    s = stripped;
  }
  return s.replace(/\s+/g, " ") || "(no subject)";
}

export type Thread = {
  key: string;
  rows: PendingInboundRow[]; // newest first (input order)
  latest: PendingInboundRow;
  parties: string[]; // distinct display names, newest first
  candidates: PendingCandidate[]; // union across the thread, deduped by tx
  uniformDirection: "inbound" | "outbound" | null;
};

export function groupThreads(rows: PendingInboundRow[]): Thread[] {
  const byKey = new Map<string, PendingInboundRow[]>();
  const order: string[] = [];
  for (const r of rows) {
    const k = threadKey(r.subject);
    if (!byKey.has(k)) { byKey.set(k, []); order.push(k); }
    byKey.get(k)!.push(r);
  }
  return order.map((key) => {
    const group = byKey.get(key)!;
    const parties: string[] = [];
    for (const r of group) {
      const name = r.partyName || r.partyEmail;
      if (name && !parties.includes(name)) parties.push(name);
    }
    const candidates: PendingCandidate[] = [];
    for (const r of group) {
      for (const c of r.candidates) {
        if (!candidates.some((x) => x.transactionId === c.transactionId)) candidates.push(c);
      }
    }
    const dirs = new Set(group.map((r) => r.direction));
    return {
      key,
      rows: group,
      latest: group[0],
      parties,
      candidates,
      uniformDirection: dirs.size === 1 ? group[0].direction : null,
    };
  });
}
