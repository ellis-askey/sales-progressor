// __tests__/mcp/comms.test.ts
//
// P-H communications + milestone notifications. Covers: the coverage ledger
// states; the durable outbox + captured transport + reconciliation (Sent-Items
// ingestion for Graph/SMTP, SendGrid webhook) with the five distinct outcomes and
// "accepted is never delivered"; the email tools (human-confirmed approval bound
// to the EXACT email — Claude cannot self-approve; suppression / no-email refusal;
// idempotent, no duplicate/lost email); and the full notification matrix applied
// INDEPENDENTLY per recipient (full by default, short on confirmed bespoke, held
// on an unconfirmed bespoke with a bounded fallback, nothing when suppressed, and
// never short on a failed send).

jest.mock("@/lib/agent-session", () => ({
  hasAdminPowers: (s: { user: { role: string } }) => s.user.role === "admin" || s.user.role === "superadmin",
  hasSuperAdminPowers: (s: { user: { role: string } }) => s.user.role === "superadmin",
}));

import { registerWriteTools } from "@/lib/mcp/write-tools";
import { registerCommsTools } from "@/lib/mcp/comms-tools";
import { resolveScope } from "@/lib/mcp/scope";
import { SYNTHETIC_USERS, SYNTHETIC_SALES } from "@/lib/mcp/synthetic/fixtures";
import { _resetStore } from "@/lib/mcp/actions/store";
import { _resetApprovals, activateApproval } from "@/lib/mcp/actions/approval";
import { clearAuditEntries } from "@/lib/mcp/audit";
import {
  enqueue, drain, getIntent, ingestSentItems, sendgridWebhook, markUnknownIfStale, capturedEmails, _resetOutbox,
} from "@/lib/mcp/comms/outbox";
import {
  markAccepted, markSentConfirmed, markDelivered, markFailed, coverageState, _resetCoverage,
} from "@/lib/mcp/comms/coverage";
import { enqueueMilestoneNotifications, processDeferredNotifications, NOTIFY_DEFER_MS } from "@/lib/mcp/comms/notify";
import { milestoneRecipients } from "@/lib/mcp/comms/recipients";

type Handler = (args: Record<string, unknown>) => Promise<{ content: Array<{ type: string; text: string }> }>;
function toolsFor(userKey: string): Map<string, Handler> {
  const map = new Map<string, Handler>();
  const register = (n: string, _c: unknown, h: Handler) => map.set(n, h);
  const scope = resolveScope({ ...SYNTHETIC_USERS[userKey] });
  const actor = { userId: userKey, agency: "test", scopeKind: "test" };
  registerWriteTools({ registerTool: register } as never, scope, SYNTHETIC_SALES, actor);
  registerCommsTools({ registerTool: register } as never, scope, SYNTHETIC_SALES, actor);
  return map;
}
async function call(userKey: string, tool: string, args: Record<string, unknown> = {}) {
  return await toolsFor(userKey).get(tool)!(args);
}
const textOf = (r: { content: Array<{ text: string }> }) => r.content.map((c) => c.text).join("\n");
const jsonOf = (r: { content: Array<{ text: string }> }) => JSON.parse(r.content[1].text);

const SALE_A1 = SYNTHETIC_SALES.find((s) => s.id === "sale-a1")!;
const SALE_A2 = SYNTHETIC_SALES.find((s) => s.id === "sale-a2")!;
const NOW = 1_700_000_000_000;

/** preview_email then simulate the user's INDEPENDENT confirmation; return the ref. */
async function confirmedEmailRef(userKey: string, args: Record<string, unknown>): Promise<string> {
  const p = jsonOf(await call(userKey, "preview_email", args));
  activateApproval(p.approvalRef, userKey); // the human step — not an MCP tool
  return p.approvalRef as string;
}
/** preview_milestone_confirmation then independently confirm; return the ref. */
async function confirmedMilestoneRef(userKey: string, code: string): Promise<string> {
  const p = jsonOf(await call(userKey, "preview_milestone_confirmation", { saleRef: "SALE-A1", milestoneCode: code }));
  activateApproval(p.approvalRef, userKey);
  return p.approvalRef as string;
}

beforeEach(() => {
  _resetStore();
  _resetApprovals();
  _resetOutbox();
  _resetCoverage();
  clearAuditEntries();
});

describe("coverage ledger — per-recipient-per-milestone states", () => {
  it("none → accepted → confirmed; and a confirmed send stays confirmed", () => {
    expect(coverageState("sale-a1", "PURCHASER_A1", "VM12")).toBe("none");
    markAccepted("sale-a1", "PURCHASER_A1", "VM12");
    expect(coverageState("sale-a1", "PURCHASER_A1", "VM12")).toBe("accepted");
    markSentConfirmed("sale-a1", "PURCHASER_A1", "VM12");
    expect(coverageState("sale-a1", "PURCHASER_A1", "VM12")).toBe("confirmed");
  });
  it("a delivered send is confirmed; a failed send is NOT confirmed (clears it)", () => {
    markDelivered("sale-a1", "PURCHASER_A1", "VM12");
    expect(coverageState("sale-a1", "PURCHASER_A1", "VM12")).toBe("confirmed");
    markFailed("sale-a1", "PURCHASER_A1", "VM12");
    expect(coverageState("sale-a1", "PURCHASER_A1", "VM12")).toBe("failed");
  });
  it("coverage is independent per recipient", () => {
    markSentConfirmed("sale-a1", "PURCHASER_A1", "VM12");
    expect(coverageState("sale-a1", "PURCHASER_A1", "VM12")).toBe("confirmed");
    expect(coverageState("sale-a1", "VENDOR_A1", "VM12")).toBe("none");
  });
});

describe("outbox + reconciliation — five distinct outcomes, accept != deliver", () => {
  it("enqueue is idempotent by key — a duplicate never creates a second intent/email", () => {
    const base = { emailType: "bespoke" as const, saleId: "sale-a1", recipientRef: "PURCHASER_A1", provider: "graph" as const, from: "f", to: "t", subject: "s", body: "b" };
    const first = enqueue({ key: "k1", ...base });
    const second = enqueue({ key: "k1", ...base });
    expect(first.created).toBe(true);
    expect(second.created).toBe(false);
    drain();
    expect(capturedEmails().filter((e) => e.key === "k1")).toHaveLength(1);
  });
  it("Graph: pending → accepted (drain) → sent (Sent-Items ingestion); accepted is not sent", () => {
    enqueue({ key: "g1", emailType: "bespoke", saleId: "sale-a1", recipientRef: "PURCHASER_A1", milestoneCode: "VM12", provider: "graph", from: "f", to: "t", subject: "s", body: "b" });
    drain();
    expect(getIntent("g1")!.status).toBe("accepted");
    expect(coverageState("sale-a1", "PURCHASER_A1", "VM12")).toBe("accepted"); // NOT confirmed yet
    ingestSentItems();
    expect(getIntent("g1")!.status).toBe("sent");
    expect(coverageState("sale-a1", "PURCHASER_A1", "VM12")).toBe("confirmed");
  });
  it("Graph accepted but never confirmed → terminal unknown (never silently 'delivered')", () => {
    enqueue({ key: "g2", emailType: "bespoke", saleId: "sale-a1", recipientRef: "PURCHASER_A1", provider: "graph", from: "f", to: "t", subject: "s", body: "b" });
    drain();
    markUnknownIfStale("g2");
    expect(getIntent("g2")!.status).toBe("unknown");
  });
  it("SendGrid: accepted → delivered (webhook) confirms; a bounce fails it", () => {
    enqueue({ key: "s1", emailType: "bespoke", saleId: "sale-b1", recipientRef: "PURCHASER_B1", milestoneCode: "PM8", provider: "sendgrid", from: "f", to: "t", subject: "s", body: "b" });
    drain();
    expect(getIntent("s1")!.status).toBe("accepted");
    sendgridWebhook("s1", "delivered");
    expect(getIntent("s1")!.status).toBe("delivered");
    expect(coverageState("sale-b1", "PURCHASER_B1", "PM8")).toBe("confirmed");
  });
  it("SendGrid bounce marks the coverage failed", () => {
    enqueue({ key: "s2", emailType: "bespoke", saleId: "sale-b1", recipientRef: "PURCHASER_B1", milestoneCode: "PM8", provider: "sendgrid", from: "f", to: "t", subject: "s", body: "b" });
    drain();
    sendgridWebhook("s2", "bounce");
    expect(getIntent("s2")!.status).toBe("failed");
    expect(coverageState("sale-b1", "PURCHASER_B1", "PM8")).toBe("failed");
  });
});

describe("email tools — exact-email approval, no self-approval, refusals, no duplicates", () => {
  const email = { saleRef: "SALE-A1", recipientRef: "PURCHASER_A1", subject: "A quick update", body: "Hello Sophie.", milestoneCode: "VM12" };

  it("prepare_email returns context and never a raw address", async () => {
    const r = await call("user-a-director", "prepare_email", { saleRef: "SALE-A1", recipientRef: "PURCHASER_A1" });
    expect(textOf(r)).toMatch(/Context for drafting/i);
    expect(textOf(r)).not.toMatch(/@recipient\.example/i);
  });
  it("preview mints a PENDING approval; send is DENIED until a human independently confirms", async () => {
    const p = jsonOf(await call("user-a-director", "preview_email", email));
    expect(p.requiresUserConfirmation).toBe(true);
    const denied = await call("user-a-director", "send_email", { ...email, approvalRef: p.approvalRef });
    expect(textOf(denied)).toMatch(/awaiting independent user confirmation|not authorised/i);
    expect(capturedEmails()).toHaveLength(0);
    activateApproval(p.approvalRef, "user-a-director"); // the human confirms
    const ok = jsonOf(await call("user-a-director", "send_email", { ...email, approvalRef: p.approvalRef }));
    expect(ok.status).toBe("accepted");
    expect(ok.confirmedDelivery).toBe(false); // acceptance is NEVER reported as delivery
    expect(capturedEmails()).toHaveLength(1);
  });
  it("rejects a send whose content differs from the approved email (AI changed the body)", async () => {
    const ref = await confirmedEmailRef("user-a-director", email);
    const res = await call("user-a-director", "send_email", { ...email, body: "Different body", approvalRef: ref });
    expect(textOf(res)).toMatch(/payload mismatch|not authorised/i);
    expect(capturedEmails()).toHaveLength(0);
  });
  it("refuses an opted-out recipient at preview (no approval issued)", async () => {
    const r = await call("user-a-director", "preview_email", { saleRef: "SALE-A2", recipientRef: "PURCHASER_A2", subject: "s", body: "b" });
    expect(textOf(r)).toMatch(/opted out/i);
  });
  it("refuses a recipient with no email on record", async () => {
    const r = await call("user-a-director", "preview_email", { saleRef: "SALE-A1", recipientRef: "BROKER_A1", subject: "s", body: "b" });
    expect(textOf(r)).toMatch(/no email address/i);
  });
  it("cross-agency send is denied and sends nothing", async () => {
    const res = await call("user-a-director", "send_email", { saleRef: "SALE-B1", recipientRef: "PURCHASER_B1", subject: "s", body: "b", approvalRef: "x" });
    expect(textOf(res)).toMatch(/No sale found/i);
    expect(capturedEmails()).toHaveLength(0);
  });
  it("reliability: two confirmed sends of the SAME email produce exactly one captured email", async () => {
    const r1 = await confirmedEmailRef("user-a-director", email);
    await call("user-a-director", "send_email", { ...email, approvalRef: r1 });
    const r2 = await confirmedEmailRef("user-a-director", email); // fresh approval, identical content
    const second = jsonOf(await call("user-a-director", "send_email", { ...email, approvalRef: r2 }));
    expect(second.status).toBe("accepted");
    expect(capturedEmails().filter((e) => e.key.startsWith("bespoke:"))).toHaveLength(1); // not duplicated
  });
});

describe("notification matrix — independent per recipient", () => {
  it("no bespoke coverage → FULL for both recipients (the default / normal behaviour)", () => {
    const res = enqueueMilestoneNotifications("sale-a1", "VM12", milestoneRecipients(SALE_A1), NOW);
    expect(res.find((r) => r.side === "purchaser")!.decision).toBe("full");
    expect(res.find((r) => r.side === "vendor")!.decision).toBe("full");
  });
  it("a CONFIRMED bespoke to the buyer → buyer SHORT, seller FULL (evaluated independently)", () => {
    markSentConfirmed("sale-a1", "PURCHASER_A1", "VM12");
    const res = enqueueMilestoneNotifications("sale-a1", "VM12", milestoneRecipients(SALE_A1), NOW);
    expect(res.find((r) => r.side === "purchaser")!.decision).toBe("short");
    expect(res.find((r) => r.side === "vendor")!.decision).toBe("full");
  });
  it("a FAILED bespoke does NOT qualify for short → FULL", () => {
    markFailed("sale-a1", "PURCHASER_A1", "VM12");
    const res = enqueueMilestoneNotifications("sale-a1", "VM12", milestoneRecipients(SALE_A1), NOW);
    expect(res.find((r) => r.side === "purchaser")!.decision).toBe("full");
  });
  it("a suppressed recipient gets NOTHING; the other recipient is unaffected", () => {
    const res = enqueueMilestoneNotifications("sale-a2", "VM1", milestoneRecipients(SALE_A2), NOW);
    expect(res.find((r) => r.side === "purchaser")!.decision).toBe("suppressed"); // PURCHASER_A2 opted out
    expect(res.find((r) => r.side === "vendor")!.decision).toBe("full");
    const a2 = capturedEmails().filter((e) => e.key.includes("sale-a2"));
    expect(a2.some((e) => e.key.includes("VENDOR_A2"))).toBe(true);
    expect(a2.some((e) => e.key.includes("PURCHASER_A2"))).toBe(false); // never sent
  });
  it("confirming the same milestone twice does not duplicate notifications", () => {
    enqueueMilestoneNotifications("sale-a1", "VM12", milestoneRecipients(SALE_A1), NOW);
    const after = capturedEmails().length;
    enqueueMilestoneNotifications("sale-a1", "VM12", milestoneRecipients(SALE_A1), NOW);
    expect(capturedEmails().length).toBe(after); // idempotent — no second email
  });
});

describe("Graph-delay deferral — held, then a bounded fallback (never lost, never duplicated)", () => {
  it("an ACCEPTED-not-confirmed bespoke holds the buyer's notification (deferred), seller still FULL", () => {
    markAccepted("sale-a1", "PURCHASER_A1", "VM12"); // Graph 202, Sent-Items not yet ingested
    const res = enqueueMilestoneNotifications("sale-a1", "VM12", milestoneRecipients(SALE_A1), NOW);
    expect(res.find((r) => r.side === "purchaser")!.decision).toBe("deferred");
    expect(res.find((r) => r.side === "vendor")!.decision).toBe("full");
    const held = getIntent("milestone:sale-a1:VM12:PURCHASER_A1")!;
    expect(held.finalized).toBe(false);
    expect(capturedEmails().some((e) => e.key === "milestone:sale-a1:VM12:PURCHASER_A1")).toBe(false); // not sent while held
  });
  it("once the bespoke confirms, the held notification resolves to SHORT", () => {
    markAccepted("sale-a1", "PURCHASER_A1", "VM12");
    enqueueMilestoneNotifications("sale-a1", "VM12", milestoneRecipients(SALE_A1), NOW);
    markSentConfirmed("sale-a1", "PURCHASER_A1", "VM12"); // Sent-Items ingestion arrives
    processDeferredNotifications(NOW + 1);
    const resolved = getIntent("milestone:sale-a1:VM12:PURCHASER_A1")!;
    expect(resolved.finalized).toBe(true);
    expect(resolved.variant).toBe("short");
    expect(capturedEmails().some((e) => e.key === "milestone:sale-a1:VM12:PURCHASER_A1" && e.variant === "short")).toBe(true);
  });
  it("if the bespoke never confirms, the bounded fallback sends the FULL template (not lost)", () => {
    markAccepted("sale-a1", "PURCHASER_A1", "VM12");
    enqueueMilestoneNotifications("sale-a1", "VM12", milestoneRecipients(SALE_A1), NOW);
    processDeferredNotifications(NOW + NOTIFY_DEFER_MS + 1); // window passed, still unconfirmed
    const resolved = getIntent("milestone:sale-a1:VM12:PURCHASER_A1")!;
    expect(resolved.finalized).toBe(true);
    expect(resolved.variant).toBe("full");
    expect(capturedEmails().some((e) => e.key === "milestone:sale-a1:VM12:PURCHASER_A1" && e.variant === "full")).toBe(true);
  });
});

describe("end-to-end — confirm_milestone fires the per-recipient notifications", () => {
  it("bespoke confirmed to the buyer, then milestone confirmed → buyer SHORT, seller FULL", async () => {
    const email = { saleRef: "SALE-A1", recipientRef: "PURCHASER_A1", subject: "Update", body: "Hello Sophie.", milestoneCode: "VM12" };
    const eref = await confirmedEmailRef("user-a-director", email);
    await call("user-a-director", "send_email", { ...email, approvalRef: eref });
    ingestSentItems(); // Graph Sent-Items ingestion confirms the buyer's bespoke
    const mref = await confirmedMilestoneRef("user-a-director", "VM12");
    const res = jsonOf(await call("user-a-director", "confirm_milestone", { saleRef: "SALE-A1", milestoneCode: "VM12", approvalRef: mref }));
    const byRole = Object.fromEntries(res.notifications.map((n: { side: string; decision: string }) => [n.side, n.decision]));
    expect(byRole.purchaser).toBe("short");
    expect(byRole.vendor).toBe("full");
  });
  it("an idempotent retry of the same confirmation does not re-notify", async () => {
    const mref = await confirmedMilestoneRef("user-a-director", "VM12");
    await call("user-a-director", "confirm_milestone", { saleRef: "SALE-A1", milestoneCode: "VM12", approvalRef: mref, idempotencyKey: "k" });
    const before = capturedEmails().length;
    expect(before).toBeGreaterThan(0); // the first confirm notified
    // A retry with the same idempotency key replays the cached result — no re-apply, no second notification.
    await call("user-a-director", "confirm_milestone", { saleRef: "SALE-A1", milestoneCode: "VM12", approvalRef: mref, idempotencyKey: "k" });
    expect(capturedEmails().length).toBe(before);
  });
});
