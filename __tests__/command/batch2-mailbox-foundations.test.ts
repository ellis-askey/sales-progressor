/**
 * Business OS Batch 2B — outreach mailbox foundations: DB-free evidence.
 *
 * Mocked-Graph classification, idempotent-ingestion contract, cursor shape,
 * honest health states (stale/not-configured never healthy), §1.4 free-text
 * redaction, and static isolation guards (both directions, enforced in
 * backend routing). Live Graph behaviour is externally unverified by design —
 * no mailbox may be connected in this batch.
 */
import fs from "fs";
import path from "path";
import {
  classifyInbound,
  ingestMailboxMessages,
  advanceCursors,
  deriveOutreachMailboxHealth,
  SYNC_STALE_MS,
  type GraphMessageLike,
  type IngestDb,
} from "@/lib/outreach/mailbox-ingest";
import { collectOutreachMailboxExceptions } from "@/lib/command/exceptions";
import { scrubSensitiveText } from "@/lib/command/sentry-read";

const ROOT = process.cwd();
const read = (p: string) => fs.readFileSync(path.join(ROOT, ...p.split("/")), "utf8");

const MAILBOX = "hello@outreach-domain.co.uk";
const msg = (over: Partial<GraphMessageLike> & { id: string }): GraphMessageLike => ({
  internetMessageId: `<${over.id}@example>`,
  conversationId: null,
  subject: "Quick question",
  receivedDateTime: "2026-12-13T09:00:00Z",
  from: { emailAddress: { address: "owner@agency.co.uk" } },
  toRecipients: [{ emailAddress: { address: MAILBOX } }],
  ...over,
});

describe("inbound classification (mocked Graph shapes)", () => {
  const known = new Set(["conv-1"]);

  it("a message in a conversation we sent in is a reply", () => {
    expect(classifyInbound(msg({ id: "m1", conversationId: "conv-1" }), known, MAILBOX)).toBe("reply");
  });

  it("postmaster/mailer-daemon or NDR subjects classify as ndr", () => {
    expect(
      classifyInbound(msg({ id: "m2", from: { emailAddress: { address: "postmaster@agency.co.uk" } } }), known, MAILBOX),
    ).toBe("ndr");
    expect(
      classifyInbound(msg({ id: "m3", subject: "Undeliverable: Quick question" }), known, MAILBOX),
    ).toBe("ndr");
  });

  it("anything unrecognised is 'unmatched' — a triage state, never dropped", () => {
    expect(classifyInbound(msg({ id: "m4" }), known, MAILBOX)).toBe("unmatched");
  });

  it("our own address is ignored (self-copy)", () => {
    expect(
      classifyInbound(msg({ id: "m5", from: { emailAddress: { address: MAILBOX.toUpperCase() } } }), known, MAILBOX),
    ).toBe("ignored");
  });
});

describe("idempotent ingestion contract", () => {
  function fakeDb(existingKeys: Set<string>) {
    const calls: unknown[] = [];
    const db = {
      outreachMailboxMessage: {
        createMany: jest.fn(async ({ data }: { data: Array<{ connectionId: string; providerMessageId: string }> }) => {
          let count = 0;
          for (const row of data) {
            const key = `${row.connectionId}:${row.providerMessageId}`;
            if (!existingKeys.has(key)) {
              existingKeys.add(key);
              count++;
            }
          }
          calls.push(data);
          return { count };
        }),
      },
      outlookConnection: { update: jest.fn() },
    } as unknown as IngestDb;
    return { db, calls };
  }

  it("re-ingesting the same page is a no-op (duplicates counted, not re-created)", async () => {
    const { db } = fakeDb(new Set());
    const page = [msg({ id: "a" }), msg({ id: "b" })];
    const first = await ingestMailboxMessages(db, "conn1", "inbox", page, () => "unmatched");
    expect(first).toEqual({ ingested: 2, duplicates: 0 });
    const second = await ingestMailboxMessages(db, "conn1", "inbox", page, () => "unmatched");
    expect(second).toEqual({ ingested: 0, duplicates: 2 });
  });

  it("sent-items rows are outbound and classified 'sent'", async () => {
    const { db } = fakeDb(new Set());
    const spy = (db.outreachMailboxMessage.createMany as jest.Mock);
    await ingestMailboxMessages(db, "conn1", "sentitems", [msg({ id: "s1", sentDateTime: "2026-12-13T08:00:00Z" })], () => "sent");
    const data = spy.mock.calls[0][0].data[0];
    expect(data.direction).toBe("outbound");
    expect(data.classification).toBe("sent");
  });
});

describe("guarded cursor progression (§3.3)", () => {
  function cursorDb(currentInbox: string | null, currentSent: string | null) {
    return {
      outreachMailboxMessage: { createMany: jest.fn() },
      outlookConnection: {
        updateMany: jest.fn(async ({ where }: { where: { inboxDeltaLink: string | null; sentDeltaLink: string | null } }) => ({
          count: where.inboxDeltaLink === currentInbox && where.sentDeltaLink === currentSent ? 1 : 0,
        })),
        update: jest.fn(),
      },
    } as unknown as IngestDb;
  }

  it("advances only when the cursor is still the one this worker started from", async () => {
    const db = cursorDb("delta-A", null);
    const ok = await advanceCursors(db, "conn1", {
      inboxDeltaLink: "delta-B",
      syncedAt: new Date(),
      expected: { inboxDeltaLink: "delta-A", sentDeltaLink: null },
    });
    expect(ok).toBe(true);
  });

  it("a delayed/overlapping worker loses the race and can never regress the cursor", async () => {
    // DB has already moved to delta-B; a stale worker still expects delta-A.
    const db = cursorDb("delta-B", null);
    const ok = await advanceCursors(db, "conn1", {
      inboxDeltaLink: "delta-A-old-result",
      syncedAt: new Date(),
      expected: { inboxDeltaLink: "delta-A", sentDeltaLink: null },
    });
    expect(ok).toBe(false); // zero rows matched; cursor untouched
  });
});

describe("honest health states", () => {
  const now = new Date("2026-12-13T12:00:00Z");
  const base = { email: MAILBOX, needsReconnect: false, lastError: null as string | null, lastInboxSyncAt: new Date(now.getTime() - 5 * 60 * 1000) };

  it("no connection → not_configured (never healthy-by-absence)", () => {
    const h = deriveOutreachMailboxHealth(null, 0, now);
    expect(h.state).toBe("not_configured");
    expect(h.detail).toMatch(/OFF, not clean/);
  });

  it("dead sign-in → failed; sync error → degraded; silence past the ceiling → stale", () => {
    expect(deriveOutreachMailboxHealth({ ...base, needsReconnect: true }, 0, now).state).toBe("failed");
    expect(deriveOutreachMailboxHealth({ ...base, lastError: "429" }, 0, now).state).toBe("degraded");
    const silent = { ...base, lastInboxSyncAt: new Date(now.getTime() - SYNC_STALE_MS - 1) };
    const h = deriveOutreachMailboxHealth(silent, 0, now);
    expect(h.state).toBe("stale");
    expect(h.detail).toMatch(/Dispatch must treat this as blocking/);
  });

  it("unmatched backlog → degraded; clean + fresh → healthy", () => {
    expect(deriveOutreachMailboxHealth(base, 3, now).state).toBe("degraded");
    expect(deriveOutreachMailboxHealth(base, 0, now).state).toBe("healthy");
  });

  it("collector mirrors health into the exceptions shape with stable ids", () => {
    const { exceptions, health } = collectOutreachMailboxExceptions({ ...base, needsReconnect: true }, 0, now);
    expect(health.source).toBe("Outreach mailbox");
    expect(exceptions).toHaveLength(1);
    expect(exceptions[0].id).toBe(`outreach-mailbox:${MAILBOX}:connection`);
    expect(collectOutreachMailboxExceptions(null, 0, now).health.state).toBe("not_configured");
  });
});

describe("§1.4 — Sentry free-text redaction", () => {
  it("masks emails, bearer tokens, JWTs, vendor keys and long hex", () => {
    const dirty =
      "TypeError for sarah.jones@agencymail.co.uk with Authorization: Bearer abc123def456ghi789 and " +
      "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.payload.sig plus sk-live-abcdef12345678 and " +
      "session 0123456789abcdef0123456789abcdef";
    const clean = scrubSensitiveText(dirty);
    expect(clean).not.toContain("sarah.jones@");
    expect(clean).toContain("[email@agencymail.co.uk]"); // domain kept for diagnosis
    expect(clean).not.toMatch(/abc123def456ghi789/);
    expect(clean).not.toContain("eyJhbGciOiJIUzI1NiI");
    expect(clean).not.toContain("sk-live-");
    expect(clean).not.toContain("0123456789abcdef0123456789abcdef");
  });

  it("leaves ordinary exception text readable", () => {
    const t = "TypeError: Cannot read properties of undefined (reading 'map') at RemindersCards";
    expect(scrubSensitiveText(t)).toBe(t);
  });
});

describe("isolation guards (backend routing, both directions)", () => {
  it("the filing sync cron only sweeps purpose='filing' connections", () => {
    expect(read("app/api/cron/outlook-sync/route.ts")).toMatch(/outlookConnection\.findMany\(\{\s*where: \{ purpose: "filing" \}/);
  });

  it("manual 'Check now' refuses outreach mailboxes", () => {
    expect(read("app/api/integrations/outlook/sync/route.ts")).toContain('purpose: "filing"');
  });

  it("customer/operational sends can never pick the outreach mailbox", () => {
    const src = read("lib/integrations/outlook/send.ts");
    expect(src).toMatch(/findOutlookSendConnection[\s\S]{0,600}purpose: "filing"/);
  });

  it("the outreach ledger is its own table — no writes into OutboundMessage/PendingInboundEmail", () => {
    const src = read("lib/outreach/mailbox-ingest.ts");
    expect(src).not.toContain("outboundMessage");
    expect(src).not.toContain("pendingInboundEmail");
    expect(src).toContain("outreachMailboxMessage.createMany");
  });

  it("schema: ledger is cascade-bound to the connection with a per-mailbox idempotency key", () => {
    const schema = read("prisma/schema.prisma");
    expect(schema).toContain("model OutreachMailboxMessage");
    expect(schema).toContain("@@unique([connectionId, providerMessageId])");
    expect(schema).toMatch(/purpose String @default\("filing"\)/);
  });
});
