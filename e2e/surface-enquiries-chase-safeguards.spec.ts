import { expect, test } from "@playwright/test";
import { randomUUID } from "node:crypto";
import Module from "node:module";

// The classifier (lib/email) and getStaleEnquiryClaims (lib/enquiries/chase) sit in modules whose
// import graph pulls in the "server-only" guard; required from this Node context its client entry
// throws. This SCOPED helper stubs it to a no-op ONLY around the require, then restores the loader
// immediately in a finally — so Prisma and every other data-layer test are completely unaffected
// (a global patch wrongly perturbed the Prisma client). Changes NO application behaviour.
function requireWithServerOnlyStub<T>(fn: () => T): T {
  const m = Module as unknown as { _load: (request: string, ...rest: unknown[]) => unknown };
  const orig = m._load;
  m._load = function (request: string, ...rest: unknown[]) {
    if (request === "server-only") return {};
    return orig.call(this, request, ...rest);
  };
  try {
    return fn();
  } finally {
    m._load = orig;
  }
}

test.skip(process.env.ENQUIRIES_CHASE_AUDIT !== "1", "Requires the isolated Enquiries chase-safeguards audit harness");

// ── Data-layer: the claim-first Enquiries chasing SAFEGUARDS, from the disposable Postgres ──
//
// Drives the REAL enquiries reliability code (lib/enquiries/**, lib/email.ts,
// lib/services/enquiries.ts) against the disposable loopback Postgres — no mocks — with
// communications CONTAINED (the harness blanks SENDGRID_API_KEY + sets EMAIL_SANDBOX_MODE,
// so nothing can leave). Each test creates + tears down its own fixtures in try/finally.
//
// COMPONENT-LEVEL by design. The one path these cannot exercise end-to-end is the ACCEPTED-send
// advance through runEnquiryChaseCron (queued → markEnquiryChaseSent on a real provider 2xx):
// that needs a SendGrid-accept seam which is deliberately absent in this isolated harness
// (SendGrid is blanked). We do NOT fake it. Instead every safeguard the cron relies on — the
// atomic claim, the classifier, the pre-create/mark-sent/mark-failed operation records and their
// no-clobber guards, the history filter, the movement/manual-chase claim release, the stale-claim
// surfacing and the webhook reconcile guard — is verified directly here at the component level.
// See the summary returned to the parent for the exact accepted-path gap.

// Shared prisma handle + a per-test fixture factory. require() (not import) so the module resolves
// against the running isolated app's build exactly like the reminders data-layer spec does.
const { prisma } = require("../lib/prisma") as typeof import("../lib/prisma");

function assertLoopbackDb() {
  // Guard: refuse to run against anything but the disposable loopback Postgres, so these
  // mutating tests can never touch staging / production. Mirrors the reminders spec.
  const database = new URL(process.env.DATABASE_URL ?? "");
  expect(database.hostname).toBe("127.0.0.1");
  expect(database.pathname).toBe("/sp_e2e");
}

// Create a disposable agency + transaction, optionally with an EnquiryTracker and/or
// EnquiryRaiseChase. Returns ids + a cleanup() that deletes the transaction (cascading the
// tracker / raise-chase / outbound-message rows via onDelete: Cascade) then the agency.
async function mkFixture(opts: { tracker?: boolean; raiseChase?: boolean } = {}) {
  const tag = `enq-safeguard ${randomUUID()}`;
  const agency = await prisma.agency.create({ data: { name: tag } });
  const tx = await prisma.propertyTransaction.create({
    data: {
      propertyAddress: `${tag} · 1 Enquiry Row`,
      status: "active",
      serviceType: "self_managed",
      agencyId: agency.id,
      agentUserId: null,
    },
    select: { id: true },
  });
  if (opts.tracker) await prisma.enquiryTracker.create({ data: { transactionId: tx.id } });
  if (opts.raiseChase) await prisma.enquiryRaiseChase.create({ data: { transactionId: tx.id } });
  return {
    agencyId: agency.id,
    txId: tx.id,
    async cleanup() {
      // onDelete: Cascade on PropertyTransaction removes the tracker, raise-chase and
      // every OutboundMessage we created against this file.
      await prisma.propertyTransaction.delete({ where: { id: tx.id } }).catch(() => {});
      await prisma.agency.delete({ where: { id: agency.id } }).catch(() => {});
    },
  };
}

// 1. MIGRATION APPLIED — the claim columns exist (the harness `prisma db push` applies them).
test("migration: EnquiryTracker.chaseClaimedAt and EnquiryRaiseChase.nudgeClaimedAt columns exist", async () => {
  test.setTimeout(120_000);
  assertLoopbackDb();
  const f = await mkFixture({ tracker: true, raiseChase: true });
  try {
    // Selecting the new columns succeeds iff the migration applied (a missing column throws).
    const tracker = await prisma.enquiryTracker.findUniqueOrThrow({
      where: { transactionId: f.txId },
      select: { id: true, chaseClaimedAt: true },
    });
    const raise = await prisma.enquiryRaiseChase.findUniqueOrThrow({
      where: { transactionId: f.txId },
      select: { id: true, nudgeClaimedAt: true },
    });
    // Fresh rows carry a null claim (nothing in flight yet).
    expect(tracker.chaseClaimedAt).toBeNull();
    expect(raise.nudgeClaimedAt).toBeNull();
  } finally {
    await f.cleanup();
  }
});

// 2. ATOMIC CLAIM — two concurrent claim-first updateMany calls: exactly ONE wins (no double-claim).
test("atomic claim: concurrent claim-first updateMany yields exactly one winner", async () => {
  test.setTimeout(120_000);
  assertLoopbackDb();
  const f = await mkFixture({ tracker: true });
  try {
    const tracker = await prisma.enquiryTracker.findUniqueOrThrow({ where: { transactionId: f.txId }, select: { id: true } });
    const now = new Date();
    // Both claim the SAME null-claim row at once (separate pool connections). Postgres row-locking
    // means the loser re-reads a now-non-null chaseClaimedAt and its `where: { chaseClaimedAt: null }`
    // matches nothing → count 0. This is the exact guard the overlapping reply-loop crons rely on.
    const [a, b] = await Promise.all([
      prisma.enquiryTracker.updateMany({ where: { id: tracker.id, chaseClaimedAt: null }, data: { chaseClaimedAt: now } }),
      prisma.enquiryTracker.updateMany({ where: { id: tracker.id, chaseClaimedAt: null }, data: { chaseClaimedAt: now } }),
    ]);
    const counts = [a.count, b.count].sort();
    expect(counts, "exactly one claim wins (count 1), the other no-ops (count 0)").toEqual([0, 1]);
    // And the claim is actually set (not left null by a lost race).
    const after = await prisma.enquiryTracker.findUniqueOrThrow({ where: { id: tracker.id }, select: { chaseClaimedAt: true } });
    expect(after.chaseClaimedAt).not.toBeNull();
  } finally {
    await f.cleanup();
  }
});

// 3. CLASSIFIER — classifyChainSendError (lib/email.ts): 4xx = not_sent; 5xx/transport/no-status = uncertain.
test("classifier: classifyChainSendError maps 4xx→not_sent and 5xx/transport/no-status→uncertain", async () => {
  test.setTimeout(60_000);
  assertLoopbackDb();
  const { classifyChainSendError } = requireWithServerOnlyStub(() => require("../lib/email")) as typeof import("../lib/email");

  // 4xx — a definitive client rejection: SendGrid answered and did NOT accept, so safe to resend.
  expect(classifyChainSendError({ code: 400 })).toBe("not_sent");
  expect(classifyChainSendError({ response: { statusCode: 422 } })).toBe("not_sent");

  // 5xx / transport error / empty — ambiguous: the message may be in flight, so NEVER auto-resend.
  expect(classifyChainSendError({ code: 500 })).toBe("uncertain");
  expect(classifyChainSendError({ response: { statusCode: 503 } })).toBe("uncertain");
  expect(classifyChainSendError({ code: "ETIMEDOUT" })).toBe("uncertain");
  expect(classifyChainSendError({})).toBe("uncertain");
});

// 4. OPERATION RECORDS — createEnquiryChaseRecord / markEnquiryChaseSent / markEnquiryChaseFailed,
//    and the status:"queued" guards that make the mark calls no-ops on an already-advanced row.
test("operation records: pre-create queued, mark sent, mark failed, and the queued-guards no-op on an advanced row", async () => {
  test.setTimeout(120_000);
  assertLoopbackDb();
  const log = require("../lib/enquiries/chase-log") as typeof import("../lib/enquiries/chase-log");
  const f = await mkFixture();
  const sentId = randomUUID();
  const failId = randomUUID();
  try {
    // Pre-create (BEFORE the send): a durable "queued" record, sentAt null, internal only.
    await log.createEnquiryChaseRecord({ id: sentId, transactionId: f.txId, subject: "Chase", body: "Chasing the replies", recipientEmail: "solicitor@example.invalid" });
    let row = await prisma.outboundMessage.findUniqueOrThrow({
      where: { id: sentId },
      select: { id: true, status: true, sentAt: true, isEnquiryChase: true, contactIds: true, visibleToClient: true },
    });
    expect(row.id).toBe(sentId);
    expect(row.status).toBe("queued");
    expect(row.sentAt).toBeNull();
    expect(row.isEnquiryChase).toBe(true);
    expect(row.contactIds).toEqual([]);        // internal only
    expect(row.visibleToClient).toBe(false);   // never on the client portal

    // Confirmed acceptance → queued → sent, sentAt stamped.
    const sentAt = new Date();
    await log.markEnquiryChaseSent(sentId, sentAt);
    row = await prisma.outboundMessage.findUniqueOrThrow({ where: { id: sentId }, select: { id: true, status: true, sentAt: true, isEnquiryChase: true, contactIds: true, visibleToClient: true } });
    expect(row.status).toBe("sent");
    expect(row.sentAt).not.toBeNull();

    // A second queued record → confirmed 4xx failure → queued → failed, failedAt stamped.
    await log.createEnquiryChaseRecord({ id: failId, transactionId: f.txId, subject: "Chase", body: "Chasing again", recipientEmail: "bad@example.invalid" });
    await log.markEnquiryChaseFailed(failId, new Date(), "550 invalid recipient");
    const failed = await prisma.outboundMessage.findUniqueOrThrow({ where: { id: failId }, select: { status: true, failedAt: true, sentAt: true } });
    expect(failed.status).toBe("failed");
    expect(failed.failedAt).not.toBeNull();
    expect(failed.sentAt, "a failed chase never gets a sentAt — it did not go out").toBeNull();

    // GUARD: markEnquiryChaseFailed on the ALREADY-sent row is a no-op (where status:"queued").
    await log.markEnquiryChaseFailed(sentId, new Date(), "late failure event");
    const stillSent = await prisma.outboundMessage.findUniqueOrThrow({ where: { id: sentId }, select: { status: true, failedAt: true } });
    expect(stillSent.status, "the queued-guard must not clobber a sent row back to failed").toBe("sent");
    expect(stillSent.failedAt).toBeNull();
  } finally {
    await f.cleanup();
  }
});

// 5. HISTORY FILTER — getEnquiryHistory shows only GENUINELY-SENT chases; queued/failed are absent.
test("history filter: only sentAt-stamped enquiry chases appear; queued and failed rows are hidden", async () => {
  test.setTimeout(120_000);
  assertLoopbackDb();
  const log = require("../lib/enquiries/chase-log") as typeof import("../lib/enquiries/chase-log");
  const svc = require("../lib/services/enquiries") as typeof import("../lib/services/enquiries");
  const f = await mkFixture({ tracker: true });
  const queuedId = randomUUID();
  const failedId = randomUUID();
  const sentId = randomUUID();
  try {
    // Three chase records on this file: one left queued (in-flight / uncertain), one failed (4xx),
    // one confirmed sent. Only the sent one carries a sentAt.
    await log.createEnquiryChaseRecord({ id: queuedId, transactionId: f.txId, subject: "Chase", body: "queued", recipientEmail: "a@example.invalid", recipientName: "Queued Firm" });
    await log.createEnquiryChaseRecord({ id: failedId, transactionId: f.txId, subject: "Chase", body: "failed", recipientEmail: "b@example.invalid", recipientName: "Failed Firm" });
    await log.markEnquiryChaseFailed(failedId, new Date());
    await log.createEnquiryChaseRecord({ id: sentId, transactionId: f.txId, subject: "Chase", body: "sent", recipientEmail: "c@example.invalid", recipientName: "Sent Firm" });
    await log.markEnquiryChaseSent(sentId, new Date());

    // getEnquiryHistory(scope, transactionId): agency scope over this file's own agency.
    const scope = { kind: "agency", agencyIds: [f.agencyId] };
    const history = await svc.getEnquiryHistory(scope as never, f.txId);
    const chaseEntryIds = history.filter((e) => e.id.startsWith("cm-")).map((e) => e.id);
    expect(chaseEntryIds, "only the SENT chase appears as a chase entry").toContain(`cm-${sentId}`);
    expect(chaseEntryIds, "the still-queued chase is hidden").not.toContain(`cm-${queuedId}`);
    expect(chaseEntryIds, "the failed chase is hidden").not.toContain(`cm-${failedId}`);
    // messageId of the sent chase entry points at the real OutboundMessage so "view email" works.
    const sentEntry = history.find((e) => e.id === `cm-${sentId}`);
    expect(sentEntry?.messageId).toBe(sentId);
  } finally {
    await f.cleanup();
  }
});

// 6. NO-CLOBBER — a human chase (markEnquiryChased) releases the automated claim, so the cron's
//    claim-guarded finalise no-ops and never double-counts.
test("no-clobber: markEnquiryChased releases the claim so a claim-guarded finalise no-ops (no double chaseCount)", async () => {
  test.setTimeout(120_000);
  assertLoopbackDb();
  const tracker = require("../lib/enquiries/tracker") as typeof import("../lib/enquiries/tracker");
  const f = await mkFixture({ tracker: true });
  try {
    const t0 = await prisma.enquiryTracker.findUniqueOrThrow({ where: { transactionId: f.txId }, select: { id: true, chaseCount: true } });
    const baseCount = t0.chaseCount;

    // An automated run has CLAIMED this file (claim marker = T).
    const T = new Date();
    await prisma.enquiryTracker.update({ where: { id: t0.id }, data: { chaseClaimedAt: T } });

    // A human chases it by hand (the button path: sends nothing, records no movement). This clears
    // the claim and advances the manual leash.
    const ok = await tracker.markEnquiryChased({ transactionId: f.txId, recordMovement: false });
    expect(ok).toBe(true);
    const afterHuman = await prisma.enquiryTracker.findUniqueOrThrow({ where: { id: t0.id }, select: { chaseClaimedAt: true, lastChasedAt: true, chaseCount: true } });
    expect(afterHuman.chaseClaimedAt, "the human action releases the automated claim").toBeNull();
    expect(afterHuman.lastChasedAt, "the manual leash advanced").not.toBeNull();
    expect(afterHuman.chaseCount).toBe(baseCount + 1);

    // The cron now tries to finalise its (released) claim, guarded on its own claim value T.
    const finalise = await prisma.enquiryTracker.updateMany({
      where: { id: t0.id, chaseClaimedAt: T },
      data: { chaseCount: { increment: 1 }, lastChasedAt: new Date() },
    });
    expect(finalise.count, "the claim was cleared, so the automated finalise matches nothing").toBe(0);
    const final = await prisma.enquiryTracker.findUniqueOrThrow({ where: { id: t0.id }, select: { chaseCount: true } });
    expect(final.chaseCount, "chaseCount was NOT double-incremented by the clobbered automated send").toBe(baseCount + 1);
  } finally {
    await f.cleanup();
  }
});

// 7. STALE CLAIM — getStaleEnquiryClaims surfaces a claim older than the window; a fresh claim is not.
test("stale claim: getStaleEnquiryClaims returns an aged claim and omits a fresh one (no auto-retry)", async () => {
  test.setTimeout(120_000);
  assertLoopbackDb();
  const chase = requireWithServerOnlyStub(() => require("../lib/enquiries/chase")) as typeof import("../lib/enquiries/chase");
  const staleFx = await mkFixture({ tracker: true });
  const freshFx = await mkFixture({ tracker: true });
  try {
    const staleT = await prisma.enquiryTracker.findUniqueOrThrow({ where: { transactionId: staleFx.txId }, select: { id: true } });
    const freshT = await prisma.enquiryTracker.findUniqueOrThrow({ where: { transactionId: freshFx.txId }, select: { id: true } });
    await prisma.enquiryTracker.update({ where: { id: staleT.id }, data: { chaseClaimedAt: new Date(Date.now() - 30 * 60_000) } }); // 30 min ago
    await prisma.enquiryTracker.update({ where: { id: freshT.id }, data: { chaseClaimedAt: new Date() } });                          // just now

    const result = await chase.getStaleEnquiryClaims(20); // 20-minute window
    const ids = result.trackers.map((r) => r.id);
    expect(ids, "a claim aged past the window is surfaced for review").toContain(staleT.id);
    expect(ids, "a freshly-claimed row is NOT stale").not.toContain(freshT.id);
    // The stale row is surfaced, never auto-cleared: its claim is still set.
    const staleAfter = await prisma.enquiryTracker.findUniqueOrThrow({ where: { id: staleT.id }, select: { chaseClaimedAt: true } });
    expect(staleAfter.chaseClaimedAt, "getStaleEnquiryClaims is read-only — it never clears or retries").not.toBeNull();
  } finally {
    await staleFx.cleanup();
    await freshFx.cleanup();
  }
});

// 8. WEBHOOK RECONCILE — the delivery-webhook match key + the mark-sent guard that stops a late
//    "sent" flip from regressing a row the webhook already advanced to "delivered".
//    The webhook route's internal stamp helpers (app/api/webhooks/sendgrid-bounce) are NOT exported
//    and the full HTTP round-trip (signature + customArgs parsing) isn't practical in this harness,
//    so we assert the two load-bearing pieces directly: (a) an OutboundMessage is matched + advanced
//    by its id (= customArgs.outboundMessageId), and (b) markEnquiryChaseSent's status:"queued"
//    guard means a delivered-before-sent event is NEVER clobbered back to "sent".
test("webhook reconcile: a delivered event matched by id advances the row, and a late mark-sent cannot regress it", async () => {
  test.setTimeout(120_000);
  assertLoopbackDb();
  const log = require("../lib/enquiries/chase-log") as typeof import("../lib/enquiries/chase-log");
  const f = await mkFixture();
  const X = randomUUID();
  try {
    // Pre-created queued record whose id is exactly the obmId the send advertises to SendGrid.
    await log.createEnquiryChaseRecord({ id: X, transactionId: f.txId, subject: "Chase", body: "chase", recipientEmail: "x@example.invalid" });

    // An EARLY delivered event arrives BEFORE the route flips queued→sent. This mirrors the webhook's
    // stampOutboundMessages delivered branch: match by id, status in {queued,sent} → delivered.
    const deliveredAt = new Date();
    const stamp = await prisma.outboundMessage.updateMany({
      where: { id: X, status: { in: ["queued", "sent"] } },
      data: { status: "delivered", deliveredAt },
    });
    expect(stamp.count, "the webhook matches the row by its outboundMessageId").toBe(1);

    // GUARD: the route's own success-update now runs late. markEnquiryChaseSent is guarded on
    // status:"queued", so it must NOT regress the delivered row back to "sent".
    await log.markEnquiryChaseSent(X, new Date());
    const row = await prisma.outboundMessage.findUniqueOrThrow({ where: { id: X }, select: { status: true, deliveredAt: true } });
    expect(row.status, "a late mark-sent must not regress a delivered row").toBe("delivered");
    expect(row.deliveredAt).not.toBeNull();
  } finally {
    await f.cleanup();
  }
});
