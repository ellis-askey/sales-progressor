/**
 * @jest-environment node
 *
 * I-6 — the milestone-notification MATRIX on CANONICAL coverage, against the real
 * OutboundEmailQueue through the RESTRICTED role. Proves, per recipient and
 * INDEPENDENTLY for vendor and purchaser:
 *   • no bespoke         -> FULL (delegate to the shipped notification), idempotent.
 *   • confirmed bespoke  -> SHORT (a real brief queue row), other side still FULL.
 *   • accepted bespoke   -> HELD; resolved to SHORT once the webhook confirms the
 *                           bespoke, or delegated to FULL on bounce / window-expiry.
 *   • suppressed         -> nothing sent.
 * Reconciliation is driven by stamping the BESPOKE row's deliveredAt/bouncedAt
 * exactly as the existing SendGrid webhook does — no new polling. Booted via
 * `npm run mcp:confirm-jest`.
 */

import { Client } from "pg";
import { prisma } from "@/lib/prisma";
import { McpPrisma } from "@/lib/mcp/db/canonical-client";
import { canonicalSendEmail } from "@/lib/mcp/comms/canonical-send";
import {
  decideFromCoverage,
  enqueueCanonicalMilestoneNotifications,
  resolveHeldCanonicalNotifications,
  NOTIFY_DEFER_MS,
  NOTIFY_EMAIL_TYPE,
  type NotifyRecipient,
} from "@/lib/mcp/comms/canonical-notify";
import { FIC } from "@/lib/mcp/db/seed-canonical";
import type { AccessScope } from "@/lib/security/access-scope";

const X1 = FIC.saleX1;
const scopeA: AccessScope = { kind: "agency", agencyIds: [FIC.agencyA], mcpFile: { id: FIC.userADirector, owners: null } };
const actorA = { userId: FIC.userADirector, agency: FIC.agencyA, scopeKind: "agency" };

let mcp: McpPrisma;
let app: Client;
let vendorX: string;
let buyerX: string;
let recips: NotifyRecipient[];

beforeAll(async () => {
  if (!process.env.MCP_DEV_MCP_URL) throw new Error("Run via `npm run mcp:confirm-jest`.");
  mcp = new McpPrisma(process.env.MCP_DEV_MCP_URL);
  app = new Client({ connectionString: process.env.MCP_DEV_APP_URL });
  await app.connect();
  vendorX = (await app.query(`SELECT id FROM "Contact" WHERE "propertyTransactionId"=$1 AND "roleType"='vendor' LIMIT 1`, [X1])).rows[0].id;
  buyerX = (await app.query(`SELECT id FROM "Contact" WHERE "propertyTransactionId"=$1 AND "roleType"='purchaser' LIMIT 1`, [X1])).rows[0].id;
  recips = [
    { contactId: vendorX, side: "vendor", email: "vendor-x1@fic.example" },
    { contactId: buyerX, side: "purchaser", email: "buyer-x1@fic.example" },
  ];
}, 120000);

afterAll(async () => { await app?.end(); await mcp?.end(); await prisma.$disconnect(); });

// Drive the BESPOKE coverage for a code, then (optionally) stamp the queue row as the
// SendGrid webhook would, so canonical coverage reflects a real delivery outcome.
async function bespoke(contactId: string, email: string, code: string) {
  const result = await canonicalSendEmail(mcp, scopeA, actorA, { saleId: X1, recipientContactId: contactId, recipientEmail: email, subject: "s", body: "b", milestoneCode: code });
  expect(result).toMatchObject({ ok: true, delivered: false });
  return result;
}
async function webhookStamp(contactId: string, code: string, field: "deliveredAt" | "bouncedAt") {
  await app.query(`UPDATE "OutboundEmailQueue" SET "${field}"=now() WHERE "emailType"='MCP_MILESTONE_COMM' AND "sourceId"=$1 AND "recipientContactId"=$2`, [`${X1}:${code}`, contactId]);
}
const notifyRows = async (code: string, contactId: string) =>
  (await app.query(`SELECT payload, "sentAt", "errorAt" FROM "OutboundEmailQueue" WHERE "emailType"=$1 AND "sourceId"=$2 AND "recipientContactId"=$3`, [NOTIFY_EMAIL_TYPE, `${X1}:${code}`, contactId])).rows;

it("decideFromCoverage: none/failed -> full; confirmed -> short; accepted -> deferred; suppressed overrides all", () => {
  expect(decideFromCoverage("none", false)).toBe("full");
  expect(decideFromCoverage("failed", false)).toBe("full"); // a failed bespoke must NOT shorten
  expect(decideFromCoverage("confirmed", false)).toBe("short");
  expect(decideFromCoverage("accepted", false)).toBe("deferred");
  expect(decideFromCoverage("confirmed", true)).toBe("suppressed");
});

it("no bespoke -> both sides FULL (delegate to the shipped notification), no queue rows, and it is idempotent", async () => {
  const res = await enqueueCanonicalMilestoneNotifications(mcp, scopeA, actorA, { saleId: X1, milestoneCode: "VM10", nowMs: 1_000, recipients: recips });
  expect(res.map((r) => r.decision).sort()).toEqual(["full", "full"]);
  expect(res.every((r) => r.delegateFull)).toBe(true);
  expect(await notifyRows("VM10", vendorX)).toHaveLength(0); // full is delegated, never queued here
  expect(await notifyRows("VM10", buyerX)).toHaveLength(0);
  // Retry: idempotent — duplicate, and the shipped notification is NOT re-delegated.
  const again = await enqueueCanonicalMilestoneNotifications(mcp, scopeA, actorA, { saleId: X1, milestoneCode: "VM10", nowMs: 2_000, recipients: recips });
  expect(again.every((r) => r.duplicate && !r.delegateFull)).toBe(true);
}, 60000);

it("confirmed bespoke to the buyer only -> buyer SHORT (real queue row), vendor still FULL — evaluated independently", async () => {
  await bespoke(buyerX, "buyer-x1@fic.example", "VM11");
  await webhookStamp(buyerX, "VM11", "deliveredAt"); // the existing webhook confirms delivery
  const res = await enqueueCanonicalMilestoneNotifications(mcp, scopeA, actorA, { saleId: X1, milestoneCode: "VM11", nowMs: 1_000, recipients: recips });
  const bySide = Object.fromEntries(res.map((r) => [r.side, r]));
  expect(bySide.purchaser.decision).toBe("short");
  expect(bySide.vendor.decision).toBe("full");
  expect(bySide.vendor.delegateFull).toBe(true);
  const buyerNotify = await notifyRows("VM11", buyerX);
  expect(buyerNotify).toHaveLength(1);
  expect((buyerNotify[0].payload as Record<string, unknown>).held).toBe(false);
  expect((buyerNotify[0].payload as Record<string, unknown>).variant).toBe("short");
  expect(await notifyRows("VM11", vendorX)).toHaveLength(0); // vendor full is delegated
}, 60000);

it("accepted-but-unconfirmed bespoke -> HELD; stays held in-window; SHORTENS once the webhook confirms the bespoke", async () => {
  await bespoke(buyerX, "buyer-x1@fic.example", "VM12"); // accepted (queued), not delivered
  const res = await enqueueCanonicalMilestoneNotifications(mcp, scopeA, actorA, { saleId: X1, milestoneCode: "VM12", nowMs: 1_000, recipients: [recips[1]] });
  expect(res[0].decision).toBe("deferred");
  const held = await notifyRows("VM12", buyerX);
  expect(held).toHaveLength(1);
  expect((held[0].payload as Record<string, unknown>).held).toBe(true);

  const delegated: string[] = [];
  const onFull = async (r: { milestoneCode: string }) => { delegated.push(r.milestoneCode); };

  // In-window, bespoke still only accepted -> still held, nothing delegated.
  let r1 = await resolveHeldCanonicalNotifications(mcp, scopeA, 2_000, onFull);
  r1 = r1.filter((x) => x.milestoneCode === "VM12");
  expect(r1[0].outcome).toBe("still-held");
  expect(delegated).not.toContain("VM12");

  // Webhook confirms the bespoke delivered -> resolve shortens the held row.
  await webhookStamp(buyerX, "VM12", "deliveredAt");
  let r2 = await resolveHeldCanonicalNotifications(mcp, scopeA, 3_000, onFull);
  r2 = r2.filter((x) => x.milestoneCode === "VM12");
  expect(r2[0].outcome).toBe("shortened");
  const after = await notifyRows("VM12", buyerX);
  expect((after[0].payload as Record<string, unknown>).held).toBe(false);
  expect((after[0].payload as Record<string, unknown>).variant).toBe("short");
  expect(delegated).not.toContain("VM12"); // confirmed delivery never delegates full
}, 60000);

it("held notification falls back to FULL (delegated) on bespoke bounce, and on window-expiry — a notification is never lost", async () => {
  const delegated: string[] = [];
  const onFull = async (r: { milestoneCode: string }) => { delegated.push(r.milestoneCode); };

  // (a) bounce before the window -> full-delegated.
  await bespoke(buyerX, "buyer-x1@fic.example", "VM13");
  await enqueueCanonicalMilestoneNotifications(mcp, scopeA, actorA, { saleId: X1, milestoneCode: "VM13", nowMs: 1_000, recipients: [recips[1]] });
  await webhookStamp(buyerX, "VM13", "bouncedAt");
  const rb = (await resolveHeldCanonicalNotifications(mcp, scopeA, 2_000, onFull)).filter((x) => x.milestoneCode === "VM13");
  expect(rb[0].outcome).toBe("full-delegated");
  expect(delegated).toContain("VM13");
  expect((await notifyRows("VM13", buyerX))[0].errorAt).not.toBeNull(); // held placeholder consumed, not sent

  // (b) window-expiry with coverage still only accepted -> full-delegated (bounded fallback).
  await bespoke(buyerX, "buyer-x1@fic.example", "VM14");
  await enqueueCanonicalMilestoneNotifications(mcp, scopeA, actorA, { saleId: X1, milestoneCode: "VM14", nowMs: 1_000, recipients: [recips[1]] });
  const rw = (await resolveHeldCanonicalNotifications(mcp, scopeA, 1_000 + NOTIFY_DEFER_MS + 1, onFull)).filter((x) => x.milestoneCode === "VM14");
  expect(rw[0].outcome).toBe("full-delegated");
  expect(delegated).toContain("VM14");
}, 60000);

it("a suppressed recipient sends nothing and is not delegated", async () => {
  const res = await enqueueCanonicalMilestoneNotifications(mcp, scopeA, actorA, { saleId: X1, milestoneCode: "VM15", nowMs: 1_000, recipients: [{ ...recips[1], suppressed: true }] });
  expect(res[0].decision).toBe("suppressed");
  expect(res[0].delegateFull).toBe(false);
  expect(await notifyRows("VM15", buyerX)).toHaveLength(0);
}, 60000);
