type Delivery = "ready" | "unconfirmed" | "accepted";
type Entry = { id: string; delivery: Delivery; sentHistoryRecorded?: boolean };

// Persist only a digest and operation state. Drafts and recipient details stay
// out of storage. An acknowledged operation is removed so a later intentional
// chase gets a new ID, even if its wording matches.
export async function resumeChaseOperation(intent: readonly unknown[]) {
  const bytes = new TextEncoder().encode(JSON.stringify(intent));
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  const key = "tsp.chase.operation." + Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
  const read = (): Entry | null => {
    const stored = localStorage.getItem(key);
    return stored ? JSON.parse(stored) : null;
  };
  const write = (entry: Entry) => localStorage.setItem(key, JSON.stringify(entry));
  async function lock<T>(name: string, run: () => T | Promise<T>): Promise<T> {
    if (navigator.locks) return await navigator.locks.request(name, () => run());
    return run();
  }
  const entry = await lock(key + ".prepare", () => {
    const pending = read();
    if (pending) return pending;
    const created: Entry = { id: crypto.randomUUID(), delivery: "ready" };
    write(created);
    return created;
  });

  return {
    id: entry.id,
    async run(fn: (state: {
      delivery: Delivery;
      sentHistoryRecorded?: boolean;
      setDelivery: (delivery: Delivery, sentHistoryRecorded?: boolean) => void;
      finish: () => void;
    }) => Promise<void>) {
      await lock(key, async () => {
        const current = read();
        if (!current || current.id !== entry.id) return;
        await fn({
          delivery: current.delivery,
          sentHistoryRecorded: current.sentHistoryRecorded,
          setDelivery(delivery, sentHistoryRecorded) { write({ id: entry.id, delivery, sentHistoryRecorded }); },
          finish() {
            const latest = read();
            if (latest?.id === entry.id) localStorage.removeItem(key);
          },
        });
      });
    },
  };
}