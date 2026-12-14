/**
 * Business OS Batch 4B — Graph dispatch: fail-closed gates, draft-first
 * transport, ambiguity handling, SendGrid lockout. Mocked Graph + mocked DB
 * only — no live Microsoft calls exist in this batch by authorisation.
 */
import fs from "fs";
import path from "path";
import {
  gateDispatchCycle,
  createGraphTransport,
  isDispatchEnabled,
  outreachMailboxAddress,
  DISPATCH_FRESHNESS_MS,
  type GraphMailClient,
  type DispatchDb,
} from "@/lib/outreach/graph-dispatch";

const ROOT = process.cwd();
const read = (p: string) => fs.readFileSync(path.join(ROOT, ...p.split("/")), "utf8");

const saved: Record<string, string | undefined> = {};
beforeEach(() => {
  for (const k of ["OUTREACH_DISPATCH_ENABLED", "OUTREACH_MAILBOX_ADDRESS"]) {
    saved[k] = process.env[k];
    delete process.env[k];
  }
});
afterEach(() => {
  for (const k of Object.keys(saved)) {
    if (saved[k] === undefined) delete process.env[k];
    else process.env[k] = saved[k];
  }
});

const now = new Date("2026-12-15T10:00:00Z"); // Tuesday, business hours

function dbWithConnection(conn: { needsReconnect?: boolean; lastError?: string | null; lastInboxSyncAt?: Date | null } | null) {
  return {
    outlookConnection: {
      findFirst: jest.fn(async () =>
        conn === null
          ? null
          : { id: "conn1", needsReconnect: conn.needsReconnect ?? false, lastError: conn.lastError ?? null, lastInboxSyncAt: conn.lastInboxSyncAt ?? new Date(now.getTime() - 60_000) },
      ),
    },
  } as unknown as DispatchDb;
}

describe("fail-closed dispatch gates (§5.3)", () => {
  it("DEFAULT CONFIGURATION CANNOT SEND: kill-switch off blocks everything", async () => {
    process.env.OUTREACH_MAILBOX_ADDRESS = "hello@salesprogressorapp.co.uk";
    expect(isDispatchEnabled()).toBe(false);
    const gate = await gateDispatchCycle(dbWithConnection({}), now);
    expect(gate.ok).toBe(false);
    if (!gate.ok) expect(gate.blocked).toContain("kill_switch_off");
  });

  it("no mailbox configured blocks (no fallback sender of any kind)", async () => {
    process.env.OUTREACH_DISPATCH_ENABLED = "true";
    const gate = await gateDispatchCycle(dbWithConnection({}), now);
    expect(gate.ok).toBe(false);
    if (!gate.ok) expect(gate.blocked).toContain("mailbox_not_configured");
    expect(outreachMailboxAddress()).toBeNull();
  });

  it("missing connection / revoked auth / connection error each block", async () => {
    process.env.OUTREACH_DISPATCH_ENABLED = "true";
    process.env.OUTREACH_MAILBOX_ADDRESS = "hello@salesprogressorapp.co.uk";
    const none = await gateDispatchCycle(dbWithConnection(null), now);
    expect(none.ok).toBe(false);
    const revoked = await gateDispatchCycle(dbWithConnection({ needsReconnect: true }), now);
    expect(revoked.ok).toBe(false);
    if (!revoked.ok) expect(revoked.blocked).toContain("fail closed");
    const errored = await gateDispatchCycle(dbWithConnection({ lastError: "429 throttled" }), now);
    expect(errored.ok).toBe(false);
  });

  it("stale sync blocks dispatch (an unseen opt-out may exist)", async () => {
    process.env.OUTREACH_DISPATCH_ENABLED = "true";
    process.env.OUTREACH_MAILBOX_ADDRESS = "hello@salesprogressorapp.co.uk";
    const stale = await gateDispatchCycle(
      dbWithConnection({ lastInboxSyncAt: new Date(now.getTime() - DISPATCH_FRESHNESS_MS - 1) }),
      now,
    );
    expect(stale.ok).toBe(false);
    if (!stale.ok) expect(stale.blocked).toContain("sync_stale");
    const fresh = await gateDispatchCycle(dbWithConnection({}), now);
    expect(fresh.ok).toBe(true);
  });
});

describe("draft-first transport (§5.3, immutable-id pattern)", () => {
  const MAILBOX = "hello@salesprogressorapp.co.uk";
  const args = { to: "x@agency.example", subject: "s", text: "t", replyToken: "rt", prospectEmailId: "pe1", from: { email: MAILBOX, name: "Ellis Askey" } };

  it("creates the draft, sends it, and returns the IMMUTABLE id as the provider id", async () => {
    const calls: string[] = [];
    const client: GraphMailClient = {
      createDraft: async (mb, m) => { calls.push(`draft:${mb}:${m.to}`); return { id: "IMMUTABLE-1" }; },
      createReplyDraft: async () => ({ id: "REPLY-DRAFT" }),
      sendDraft: async (mb, id) => { calls.push(`send:${mb}:${id}`); },
      getMessage: async () => null,
      getMessageContent: async () => null,
      listDelta: async () => ({ messages: [], cursor: null, reset: false }),
    };
    const transport = createGraphTransport(client, MAILBOX);
    const res = await transport(args);
    expect(res.sgMessageId).toBe("IMMUTABLE-1");
    expect(calls).toEqual([`draft:${MAILBOX}:x@agency.example`, `send:${MAILBOX}:IMMUTABLE-1`]);
  });

  it("a draft-creation failure throws plainly (engine records failed_before_acceptance)", async () => {
    const client: GraphMailClient = {
      createDraft: async () => { throw new Error("403"); },
      createReplyDraft: async () => ({ id: "REPLY-DRAFT" }),
      sendDraft: async () => {},
      getMessage: async () => null,
      getMessageContent: async () => null,
      listDelta: async () => ({ messages: [], cursor: null, reset: false }),
    };
    await expect(createGraphTransport(client, MAILBOX)(args)).rejects.toThrow("403");
  });

  it("a SEND failure is AMBIGUOUS: tagged UncertainSendError carrying the draft id, never retried here", async () => {
    const client: GraphMailClient = {
      createDraft: async () => ({ id: "IMMUTABLE-9" }),
      createReplyDraft: async () => ({ id: "REPLY-DRAFT" }),
      sendDraft: async () => { throw new Error("timeout"); },
      getMessage: async () => null,
      getMessageContent: async () => null,
      listDelta: async () => ({ messages: [], cursor: null, reset: false }),
    };
    const err = await createGraphTransport(client, MAILBOX)(args).catch((e) => e as Error);
    expect(err).toBeInstanceOf(Error);
    expect((err as Error).name).toBe("UncertainSendError");
    expect((err as Error).message).toContain("UNCERTAIN_SEND:IMMUTABLE-9");
  });
});

describe("SendGrid lockout + mailbox isolation (static guards)", () => {
  it("the legacy cold-outreach chokepoint throws unconditionally — no override, no fallback", () => {
    const src = read("lib/prospects/send.ts");
    const fn = src.slice(src.indexOf("export async function sendProspectOutreach"));
    const throwIdx = fn.indexOf("SendGrid cold outreach is disconnected");
    expect(throwIdx).toBeGreaterThan(-1);
    expect(fn.slice(0, throwIdx)).not.toMatch(/if\s*\(/); // unconditional — no env override path
    // The SendGrid implementation is GONE from the function, not merely skipped:
    expect(fn).not.toContain('import("@sendgrid/mail")');
    expect(fn).not.toContain("sgMail.send");
  });

  it("the dispatch cron uses the Graph engine and never imports the SendGrid transport", () => {
    const src = read("app/api/cron/outreach-send/route.ts");
    expect(src).toContain("runGraphDispatchCycle");
    expect(src).not.toContain("sendProspectOutreach");
    expect(src).not.toContain("@sendgrid");
  });

  it("the live Graph client refuses any mailbox other than the configured one", () => {
    const src = read("lib/integrations/outlook/graph-mail-client.ts");
    expect((src.match(/Refusing (draft|send|read) for non-outreach mailbox/g) ?? []).length).toBe(3);
    expect(src).toContain('Prefer: IdType="ImmutableId"'.replace("Prefer: ", "")); // immutable header present
    expect(src).not.toContain("/me/"); // never the member's personal mailbox
  });

  it("send-time re-check stops on human activity: replied/converted/recent manual call", () => {
    const src = read("lib/outreach/experiment-send.ts");
    expect(src).toContain("stoppedByHuman");
    expect(src).toMatch(/call_logged/);
    expect(src).toMatch(/"replied", "interested", "trial", "active", "lost"/);
  });

  it("the Growth workspace exposes the Inbox tab (minimum reply surface)", () => {
    const src = read("app/command/(protected)/growth/page.tsx");
    expect(src).toContain('{ key: "inbox", label: "Inbox" }');
    expect(src).toContain("<InboxTab />");
  });
});
