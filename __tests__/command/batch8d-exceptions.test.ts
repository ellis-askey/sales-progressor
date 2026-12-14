/**
 * Business OS Batch 8D — persistent operational exception lifecycle.
 *
 * DB-free: the shared Prisma module is mocked wholesale with an in-memory
 * store (same pattern as batch7b-support-m4.test.ts), so every lifecycle rule
 * runs against controlled state. Static source guards prove the structural
 * properties straight from the committed source: the lifecycle module imports
 * no Sentry/Better Stack mutation clients, event history is append-only (no
 * update/delete calls on events, no record deletes), the support service
 * never writes these tables, and the reconcile cron route checks CRON_SECRET
 * before recording a run.
 */
import * as fs from "fs";
import * as path from "path";

jest.mock("@/lib/prisma", () => {
  type Rec = Record<string, unknown> & {
    id: string;
    exceptionKey: string;
    status: string;
    occurrenceCount: number;
    reopenCount: number;
  };
  type Ev = Record<string, unknown> & { id: string; recordId: string; kind: string; at: Date };
  const store = {
    records: [] as Rec[],
    events: [] as Ev[],
    audits: [] as Array<Record<string, unknown>>,
    seq: 0,
    reset() {
      this.records = [];
      this.events = [];
      this.audits = [];
      this.seq = 0;
    },
  };
  const prisma = {
    __store: store,
    operationalExceptionRecord: {
      findMany: jest.fn(async ({ where }: { where: { OR?: Array<{ exceptionKey?: { in: string[] }; status?: { in: string[] } }> } }) => {
        if (!where?.OR) return [...store.records];
        return store.records.filter((r) =>
          where.OR!.some((c) =>
            c.exceptionKey ? c.exceptionKey.in.includes(r.exceptionKey) : c.status!.in.includes(r.status),
          ),
        );
      }),
      findUnique: jest.fn(async ({ where }: { where: { id: string } }) =>
        store.records.find((r) => r.id === where.id) ?? null,
      ),
      create: jest.fn(async ({ data }: { data: Record<string, unknown> }) => {
        const rec: Rec = {
          acknowledgedAt: null,
          acknowledgedById: null,
          resolvedAt: null,
          resolvedById: null,
          resolutionNote: null,
          reopenCount: 0,
          occurrenceCount: 1,
          createdAt: new Date(),
          updatedAt: new Date(),
          ...data,
          id: `rec${++store.seq}`,
        } as unknown as Rec;
        store.records.push(rec);
        return rec;
      }),
      update: jest.fn(async ({ where, data }: { where: { id: string }; data: Record<string, unknown> }) => {
        const rec = store.records.find((r) => r.id === where.id);
        if (!rec) throw new Error("record not found");
        Object.assign(rec, data, { updatedAt: new Date() });
        return rec;
      }),
    },
    operationalExceptionEvent: {
      create: jest.fn(async ({ data }: { data: Record<string, unknown> }) => {
        const ev: Ev = { at: new Date(), ...data, id: `ev${++store.seq}` } as Ev;
        store.events.push(ev);
        return ev;
      }),
      findFirst: jest.fn(async ({ where }: { where: { recordId: string; kind: string; at?: { gte: Date } } }) => {
        const matches = store.events
          .filter(
            (e) =>
              e.recordId === where.recordId &&
              e.kind === where.kind &&
              (!where.at || e.at.getTime() >= where.at.gte.getTime()),
          )
          .sort((a, b) => b.at.getTime() - a.at.getTime());
        return matches[0] ?? null;
      }),
    },
    adminAuditLog: {
      create: jest.fn(async ({ data }: { data: Record<string, unknown> }) => {
        store.audits.push(data);
        return data;
      }),
    },
  };
  return { prisma };
});

// The lifecycle module imports commandDb only for the gather assembly (not
// exercised here) — stub it so no real client is instantiated.
jest.mock("@/lib/command/prisma", () => ({ commandDb: {} }));

import { prisma } from "@/lib/prisma";
import {
  reconcileExceptions,
  acknowledgeException,
  startInvestigating,
  addNote,
  resolveException,
  reopenException,
} from "@/lib/command/exception-lifecycle";
import type { OperationalException } from "@/lib/command/exceptions";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const store = (prisma as any).__store as {
  records: Array<Record<string, any>>;
  events: Array<Record<string, any>>;
  audits: Array<Record<string, any>>;
  reset(): void;
};

const T0 = new Date(Date.UTC(2026, 11, 14, 9, 0, 0));
const mins = (n: number) => new Date(T0.getTime() + n * 60 * 1000);

function exc(over: Partial<OperationalException> = {}): OperationalException {
  return {
    id: "cron:signals:failed",
    source: "cron",
    severity: "error",
    title: "Signal detectors failed on its last run",
    detail: "boom",
    affected: "Signal detectors",
    firstSeen: T0,
    lastSeen: T0,
    count: 1,
    status: "open",
    refs: [{ label: "signals", hint: 'JobRun.jobName = "signals" · route /api/cron/signals' }],
    ...over,
  };
}

beforeEach(() => {
  store.reset();
  jest.clearAllMocks();
});

// ── Reconciler: upsert / bump / throttle ─────────────────────────────────────

describe("reconcileExceptions — upsert by stable key", () => {
  it("a new key creates an open record with a seen event", async () => {
    const counts = await reconcileExceptions([exc({ count: 3 })], ["cron"], T0);
    expect(counts).toEqual({ created: 1, bumped: 0, recovered: 0, reopened: 0 });
    expect(store.records).toHaveLength(1);
    const r = store.records[0];
    expect(r.exceptionKey).toBe("cron:signals:failed");
    expect(r.status).toBe("open");
    expect(r.occurrenceCount).toBe(3);
    expect(r.firstSeenAt).toEqual(T0);
    expect(r.lastDetail).toBe("boom");
    expect(r.diagnosticRefs).toEqual({
      refs: [{ label: "signals", hint: 'JobRun.jobName = "signals" · route /api/cron/signals' }],
      affected: "Signal detectors",
    });
    expect(store.events.map((e) => e.kind)).toEqual(["seen"]);
  });

  it("a still-firing active record bumps counters every run but throttles 'seen' events to one per hour", async () => {
    await reconcileExceptions([exc({ count: 1 })], ["cron"], T0);
    const second = await reconcileExceptions([exc({ count: 2, lastSeen: mins(5) })], ["cron"], mins(5));
    expect(second.bumped).toBe(1);
    expect(store.records[0].occurrenceCount).toBe(2);
    expect(store.records[0].lastSeenAt).toEqual(mins(5));
    // Still only ONE seen event — 5 minutes is inside the hour throttle.
    expect(store.events.filter((e) => e.kind === "seen")).toHaveLength(1);

    // Past the hour, a new seen event is appended.
    await reconcileExceptions([exc({ count: 2, lastSeen: mins(125) })], ["cron"], mins(125));
    expect(store.events.filter((e) => e.kind === "seen")).toHaveLength(2);
  });

  it("occurrenceCount never decreases when a windowed source count shrinks", async () => {
    await reconcileExceptions([exc({ count: 5 })], ["cron"], T0);
    await reconcileExceptions([exc({ count: 2, lastSeen: mins(10) })], ["cron"], mins(10));
    expect(store.records[0].occurrenceCount).toBe(5);
  });

  it("collector-computed 'recovered' entries do not count as firing", async () => {
    await reconcileExceptions([exc()], ["cron"], T0);
    // The cron collector reports the same stable id with status "recovered"
    // (failed this week, latest run ok) — that means NOT live.
    await reconcileExceptions([exc({ status: "recovered" })], ["cron"], mins(10));
    expect(store.records[0].status).toBe("recovered");
    expect(store.events.map((e) => e.kind)).toEqual(["seen", "source_recovered"]);
  });
});

// ── Recovery vs resolution — the distinction is never blurred ────────────────

describe("source-derived recovery vs operator resolution", () => {
  it("disappearance from a READABLE source marks the record recovered, never resolved", async () => {
    await reconcileExceptions([exc()], ["cron"], T0);
    const counts = await reconcileExceptions([], ["cron"], mins(10));
    expect(counts.recovered).toBe(1);
    const r = store.records[0];
    expect(r.status).toBe("recovered");
    expect(r.resolvedAt).toBeNull();
    expect(r.resolvedById).toBeNull();
    expect(r.resolutionNote).toBeNull();
    const last = store.events[store.events.length - 1];
    expect(last.kind).toBe("source_recovered");
    expect(last.actorUserId).toBeNull();
  });

  it("an UNREADABLE source never recovers its records by silence", async () => {
    await reconcileExceptions(
      [exc({ id: "sentry:TSP-9", source: "sentry", title: "TypeError in portal" })],
      ["cron", "sentry"],
      T0,
    );
    // Next run Sentry could not be read — its exceptions are absent, but the
    // source is not in readableSources.
    const counts = await reconcileExceptions([], ["cron"], mins(10));
    expect(counts.recovered).toBe(0);
    expect(store.records[0].status).toBe("open");
    expect(store.events.map((e) => e.kind)).toEqual(["seen"]);
  });

  it("recovered + reappears → back to open with a reopened event and reopenCount++", async () => {
    await reconcileExceptions([exc()], ["cron"], T0);
    await reconcileExceptions([], ["cron"], mins(10)); // recovered
    const counts = await reconcileExceptions([exc({ lastSeen: mins(20) })], ["cron"], mins(20));
    expect(counts.reopened).toBe(1);
    const r = store.records[0];
    expect(r.status).toBe("open");
    expect(r.reopenCount).toBe(1);
    expect(store.events.map((e) => e.kind)).toEqual(["seen", "source_recovered", "reopened"]);
  });

  it("resolved + recurrence → a NEW open cycle that surfaces, with history intact", async () => {
    await reconcileExceptions([exc()], ["cron"], T0);
    const id = store.records[0].id;
    await resolveException(id, "user-ellis", "Fixed the signals cron env var.");
    expect(store.records[0].status).toBe("resolved");

    // The source reports the SAME stable key again after resolution.
    const counts = await reconcileExceptions([exc({ lastSeen: mins(30) })], ["cron"], mins(30));
    expect(counts.reopened).toBe(1);
    const r = store.records[0];
    expect(r.status).toBe("open"); // resolution never suppresses a recurrence
    expect(r.reopenCount).toBe(1);
    // The record's CURRENT cycle is unresolved again…
    expect(r.resolvedAt).toBeNull();
    expect(r.resolutionNote).toBeNull();
    // …but the history keeps the previous resolution (append-only).
    const kinds = store.events.map((e) => e.kind);
    expect(kinds).toEqual(["seen", "resolved", "reopened"]);
    expect(store.events.find((e) => e.kind === "resolved")!.note).toBe("Fixed the signals cron env var.");
  });
});

// ── Operator actions ─────────────────────────────────────────────────────────

describe("operator actions", () => {
  async function seedOpenRecord(): Promise<string> {
    await reconcileExceptions([exc()], ["cron"], T0);
    return store.records[0].id as string;
  }

  it("acknowledge: open → acknowledged, never touching resolution fields", async () => {
    const id = await seedOpenRecord();
    await acknowledgeException(id, "user-ellis");
    const r = store.records[0];
    expect(r.status).toBe("acknowledged");
    expect(r.acknowledgedById).toBe("user-ellis");
    expect(r.acknowledgedAt).toBeInstanceOf(Date);
    expect(r.resolvedAt).toBeNull();
    expect(r.resolvedById).toBeNull();
    expect(r.resolutionNote).toBeNull();
    expect(store.events.map((e) => e.kind)).toEqual(["seen", "acknowledged"]);
    expect(store.audits.map((a) => a.action)).toEqual(["operational_exception_acknowledge"]);
  });

  it("acknowledge is rejected from any state other than open", async () => {
    const id = await seedOpenRecord();
    await acknowledgeException(id, "user-ellis");
    await expect(acknowledgeException(id, "user-ellis")).rejects.toThrow(/open exception/i);
  });

  it("startInvestigating: allowed from open or acknowledged only", async () => {
    const id = await seedOpenRecord();
    await startInvestigating(id, "user-ellis");
    expect(store.records[0].status).toBe("investigating");
    expect(store.events.map((e) => e.kind)).toEqual(["seen", "investigating_started"]);
    await expect(startInvestigating(id, "user-ellis")).rejects.toThrow();
  });

  it("addNote requires text, appends note_added and never changes status", async () => {
    const id = await seedOpenRecord();
    await expect(addNote(id, "user-ellis", "   ")).rejects.toThrow(/note/i);
    await addNote(id, "user-ellis", "Looks like the env var is missing.");
    expect(store.records[0].status).toBe("open");
    const note = store.events.find((e) => e.kind === "note_added")!;
    expect(note.note).toBe("Looks like the env var is missing.");
    expect(note.actorUserId).toBe("user-ellis");
  });

  it("resolve REQUIRES a note and records who resolved it", async () => {
    const id = await seedOpenRecord();
    await expect(resolveException(id, "user-ellis", "")).rejects.toThrow(/note is required/i);
    expect(store.records[0].status).toBe("open"); // nothing happened

    await resolveException(id, "user-ellis", "Re-ran the job after the fix.");
    const r = store.records[0];
    expect(r.status).toBe("resolved");
    expect(r.resolvedById).toBe("user-ellis");
    expect(r.resolutionNote).toBe("Re-ran the job after the fix.");
    expect(store.events[store.events.length - 1].kind).toBe("resolved");
    expect(store.audits.map((a) => a.action)).toContain("operational_exception_resolve");
  });

  it("resolve is allowed from any non-resolved state, including recovered", async () => {
    const id = await seedOpenRecord();
    await reconcileExceptions([], ["cron"], mins(10)); // → recovered
    await resolveException(id, "user-ellis", "Confirmed recovered after the deploy.");
    expect(store.records[0].status).toBe("resolved");
    await expect(resolveException(id, "user-ellis", "again")).rejects.toThrow(/already resolved/i);
  });

  it("manual reopen: resolved → open with reopenCount++ and a reopened event", async () => {
    const id = await seedOpenRecord();
    await resolveException(id, "user-ellis", "Done.");
    await reopenException(id, "user-ellis", "Not convinced this is fixed.");
    const r = store.records[0];
    expect(r.status).toBe("open");
    expect(r.reopenCount).toBe(1);
    expect(r.resolvedAt).toBeNull();
    expect(r.resolutionNote).toBeNull();
    const last = store.events[store.events.length - 1];
    expect(last.kind).toBe("reopened");
    expect(last.note).toBe("Not convinced this is fixed.");
    expect(last.actorUserId).toBe("user-ellis");
    await expect(reopenException(id, "user-ellis")).rejects.toThrow(/resolved or recovered/i);
  });
});

// ── Static source guards ─────────────────────────────────────────────────────

const ROOT = process.cwd();
const read = (p: string) => fs.readFileSync(path.join(ROOT, p), "utf8");

describe("static guards — append-only history, no external mutations", () => {
  const lifecycleSrc = read("lib/command/exception-lifecycle.ts");

  it("event history is append-only: the lifecycle module never updates or deletes events/records", () => {
    expect(lifecycleSrc).not.toMatch(/operationalExceptionEvent\.(update|updateMany|delete|deleteMany|upsert)/);
    expect(lifecycleSrc).not.toMatch(/operationalExceptionRecord\.(delete|deleteMany)/);
  });

  it("the lifecycle module imports no Sentry/Better Stack mutation clients", () => {
    // Only the dedicated READ modules are allowed; no Sentry SDK, no direct
    // Better Stack/Sentry API calls of any kind from this module.
    expect(lifecycleSrc).not.toMatch(/@sentry\//);
    expect(lifecycleSrc).not.toMatch(/captureException|captureMessage/);
    expect(lifecycleSrc).not.toMatch(/fetch\s*\(/);
    expect(lifecycleSrc).toContain('from "@/lib/command/sentry-read"');
    expect(lifecycleSrc).toContain('from "@/lib/command/betterstack-read"');
  });

  it("the read modules it uses expose no mutation (non-GET) requests", () => {
    for (const p of ["lib/command/sentry-read.ts", "lib/command/betterstack-read.ts"]) {
      const src = read(p);
      expect(src).not.toMatch(/method:\s*["'](POST|PUT|PATCH|DELETE)/i);
    }
  });

  it("support-conversation resolution never writes the exception tables", () => {
    const supportDir = path.join(ROOT, "lib", "services", "support");
    for (const f of fs.readdirSync(supportDir)) {
      if (!f.endsWith(".ts")) continue;
      const src = read(path.join("lib", "services", "support", f));
      expect(src).not.toMatch(/operationalExceptionRecord/i);
      expect(src).not.toMatch(/operationalExceptionEvent/i);
    }
  });

  it("the reconcile cron route checks CRON_SECRET BEFORE recording a run, and is scheduled every 5 minutes", () => {
    const src = read("app/api/cron/exceptions-reconcile/route.ts");
    const authIdx = src.search(/CRON_SECRET/);
    const runIdx = src.indexOf('runJob("exceptions-reconcile"');
    expect(authIdx).toBeGreaterThan(-1);
    expect(runIdx).toBeGreaterThan(-1);
    expect(authIdx).toBeLessThan(runIdx);

    const vercel = JSON.parse(read("vercel.json")) as { crons: Array<{ path: string; schedule: string }> };
    const entry = vercel.crons.find((c) => c.path === "/api/cron/exceptions-reconcile");
    expect(entry?.schedule).toBe("*/5 * * * *");
  });

  it("the Monitoring page render never writes the exception tables (the cron owns persistence)", () => {
    const src = read("components/command/system/monitoring/StatusView.tsx");
    expect(src).not.toMatch(/operationalExceptionRecord\.(create|update|upsert|delete)/);
    expect(src).not.toMatch(/operationalExceptionEvent\.(create|update|upsert|delete)/);
    expect(src).not.toMatch(/reconcileExceptions/);
  });
});
