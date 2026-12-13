/**
 * @jest-environment node
 *
 * Phase 3 closure — MCP PREVIEW response-accuracy follow-up. Pure unit coverage of the disclosure
 * wording/payload the preview tools now return IN THE MCP RESPONSE (not only inside the approval
 * `display`). The tool handlers import server-only (not loadable in the node harness), so the wording
 * is extracted into lib/mcp/preview-disclosure.ts and the handlers call these exact functions — no
 * drift between what the model is told and what the canonical services actually do.
 *
 * One test per reported omission:
 *   1. invite previews return the rendered email BODY (redacted) on the response
 *   2. portal resend states the existing credential is REUSED, not replaced
 *   3. chain share-link preview distinguishes APPROVAL expiry from credential expiry
 *   4. chain removal preview explains BOTH credential kinds, resulting positions, and notifications
 *   5. sale-details amend preview names the ACTUAL affected milestone dependencies + reminder/chase
 *   6. referral READ refusal uses read-appropriate wording, not "Amending…"
 */
import { reverseMilestoneDisclosure } from "@/lib/mcp/preview-disclosure";
import {
  emailPreviewPayload,
  portalInviteReuseNote,
  approvalExpiryNote,
  chainRemovalConsequence,
  amendDownstreamDisclosure,
  commercialFeeGateMessage,
} from "@/lib/mcp/preview-disclosure";

describe("emailPreviewPayload — rendered body exposed ON the response (redacted)", () => {
  test("rendered email → emailPreview with the (already-redacted) body + subject + from", () => {
    const p = emailPreviewPayload({ from: "a@agency.co.uk", replyTo: "r@agency.co.uk", to: "Buyer <b@x.com>", subject: "Your secure portal link", bodyPreview: "Hi Baz, open your portal here: [secure portal link]" });
    expect(p.emailPreview).toBeDefined();
    expect(p.emailPreview!.body).toContain("[secure portal link]");
    expect(p.emailPreview!.body).not.toMatch(/token=|https?:\/\/\S*[a-f0-9]{16}/); // no raw credential
    expect(p.emailPreview!.subject).toBe("Your secure portal link");
    expect(p.emailPreview!.from).toBe("a@agency.co.uk");
    expect(p.emailPreview!.redaction).toMatch(/redacted/i);
  });
  test("no render (null/undefined) → empty fragment (nothing added to the payload)", () => {
    expect(emailPreviewPayload(null)).toEqual({});
    expect(emailPreviewPayload(undefined)).toEqual({});
  });
});

describe("portalInviteReuseNote — reuse vs replace", () => {
  test("resend → states the SAME credential is reused, never replaced/rotated", () => {
    const n = portalInviteReuseNote("resend");
    expect(n).toMatch(/same secure portal link/i);
    expect(n).toMatch(/reused/i);
    expect(n).toMatch(/never replaced or rotated/i);
  });
  test("first invite → no reuse note (there is no prior credential)", () => {
    expect(portalInviteReuseNote("invite")).toBe("");
  });
});

describe("approvalExpiryNote — approval expiry distinguished from credential expiry", () => {
  test("names the APPROVAL link and disavows the share link / emailed invite", () => {
    const n = approvalExpiryNote(600);
    expect(n).toMatch(/approval link expires in 10 minutes/);
    expect(n).toMatch(/NOT the share link or emailed invite/);
    expect(n).toMatch(/each credential's own validity is stated above/);
  });
});

describe("chainRemovalConsequence — credentials, positions, notifications", () => {
  test("both credentials present → both named as invalidated", () => {
    const c = chainRemovalConsequence({ foreignClaimed: false, hasEmailInvite: true, hasShareToken: true });
    expect(c).toMatch(/emailed invite's claim link and any share link/);
    expect(c).toMatch(/stops working once it's removed/);
  });
  test("only a share link → only the share link named", () => {
    const c = chainRemovalConsequence({ foreignClaimed: false, hasEmailInvite: false, hasShareToken: true });
    expect(c).toMatch(/any share link .* stops working/);
    expect(c).not.toMatch(/emailed invite's claim link/);
  });
  test("no credentials → explicitly says none affected", () => {
    const c = chainRemovalConsequence({ foreignClaimed: false, hasEmailInvite: false, hasShareToken: false });
    expect(c).toMatch(/no outstanding emailed invite or share link, so no credential is affected/);
  });
  test("always states positions are repacked in the branch AND that no notification fires", () => {
    for (const foreignClaimed of [true, false]) {
      const c = chainRemovalConsequence({ foreignClaimed, hasEmailInvite: false, hasShareToken: false });
      expect(c).toMatch(/repacks the remaining positions in that branch/);
      expect(c).toMatch(/No notification is sent to the other participants/);
    }
  });
  test("foreign-claimed variant notes other participants' view changes", () => {
    const c = chainRemovalConsequence({ foreignClaimed: true, hasEmailInvite: false, hasShareToken: false });
    expect(c).toMatch(/another party's claimed sale/);
    expect(c).toMatch(/Other participants' view of the chain changes/);
  });
});

describe("amendDownstreamDisclosure — actual affected milestone dependencies + reminder/chase", () => {
  test("names the stood-down + reactivated steps and the gate sides", () => {
    const d = amendDownstreamDisclosure({ becomingNotRequired: ["Management pack received", "Lease reviewed"], becomingRequired: ["Mortgage offer received"], affectedSides: ["buyer", "seller"] });
    expect(d).toMatch(/Management pack received; Lease reviewed/);
    expect(d).toMatch(/is stood down/);
    expect(d).toMatch(/Mortgage offer received/);
    expect(d).toMatch(/re-materialise/);
    expect(d).toMatch(/exchange-readiness gate re-checks for the buyer \+ seller sides/);
  });
  test("only stand-downs (no reactivations) → no re-materialise clause", () => {
    const d = amendDownstreamDisclosure({ becomingNotRequired: ["Lease reviewed"], becomingRequired: [], affectedSides: ["buyer"] });
    expect(d).toMatch(/Lease reviewed.*is stood down/);
    expect(d).not.toMatch(/re-materialise/);
    expect(d).toMatch(/buyer side\b/);
  });
  test("no required-status changes → explicitly says nothing is stood down or reactivated", () => {
    const d = amendDownstreamDisclosure({ becomingNotRequired: [], becomingRequired: [], affectedSides: [] });
    expect(d).toMatch(/no step changes required-status/);
  });
});

describe("commercialFeeGateMessage — read vs amend wording", () => {
  test("permitted roles → no refusal", () => {
    for (const role of ["director", "admin", "superadmin"]) {
      expect(commercialFeeGateMessage(role, "amend")).toBeNull();
      expect(commercialFeeGateMessage(role, "read")).toBeNull();
    }
  });
  test("a READ refusal says 'Reading', never 'Amending'", () => {
    const m = commercialFeeGateMessage("negotiator", "read");
    expect(m).toMatch(/^Reading commercial fee data requires director/);
    expect(m).not.toMatch(/Amending/);
  });
  test("an AMEND refusal says 'Amending'", () => {
    const m = commercialFeeGateMessage("negotiator", "amend");
    expect(m).toMatch(/^Amending commercial fee data requires director/);
  });
});

// ── Phase 4 Batch 4A — reverse_milestone consequence disclosure (reverse ≠ undo) ──
describe("reverseMilestoneDisclosure — accurate reverse (un-complete) consequences", () => {
  test("names the step + side, states reminder/chase cancel, gate re-lock, append-only history", () => {
    const { consequence, disclosure } = reverseMilestoneDisclosure({
      name: "Draft contract issued", side: "vendor", reinstatedNotRequiredNames: [], isExchangeCode: false, isCompletionCode: false,
    });
    expect(consequence).toMatch(/Reverses "Draft contract issued" \(seller side\) back to incomplete/);
    expect(consequence).toMatch(/reminder or chase .* is cancelled/);
    expect(consequence).toMatch(/exchange-readiness gate re-locks/);
    expect(consequence).toMatch(/append-only history/);
    expect(disclosure.side).toBe("seller");
    expect(disclosure.billing).toBe("no billing effect");
    expect(disclosure.fileReopens).toBe(false);
    expect(disclosure.historyPreserved).toMatch(/append-only/);
  });
  test("exchange code (VM19) discloses D-8 billing-adjustment (NOT auto-reversed) + £5-at-add safe + referral un-earn", () => {
    const { consequence, disclosure } = reverseMilestoneDisclosure({
      name: "Contracts exchanged", side: "purchaser", reinstatedNotRequiredNames: [], isExchangeCode: true, isCompletionCode: false,
    });
    expect(consequence).toMatch(/does NOT automatically reverse billing/);
    expect(consequence).toMatch(/billing adjustment request is submitted to TSP/);
    expect(consequence).not.toMatch(/credit note/);
    expect(consequence).toMatch(/£5-at-add charge is never affected/);
    expect(disclosure.billing).toMatch(/does NOT automatically reverse billing/);
    expect(disclosure.referral).toMatch(/un-earned|never touched/);
    expect(disclosure.side).toBe("buyer");
  });
  test("completion code (PM27) discloses the file reopens to active", () => {
    const { consequence, disclosure } = reverseMilestoneDisclosure({
      name: "Purchase completed", side: "purchaser", reinstatedNotRequiredNames: [], isExchangeCode: false, isCompletionCode: true,
    });
    expect(consequence).toMatch(/file reopens from completed to active/);
    expect(disclosure.fileReopens).toBe(true);
  });
  test("names reinstated not-required steps (reverse's NR_CASCADE)", () => {
    const { consequence, disclosure } = reverseMilestoneDisclosure({
      name: "Searches ordered", side: "purchaser", reinstatedNotRequiredNames: ["Local search", "Drainage search"], isExchangeCode: false, isCompletionCode: false,
    });
    expect(consequence).toMatch(/reinstates 2 dependent steps.*Local search; Drainage search/);
    expect(disclosure.reinstatedNotRequiredSteps).toEqual(["Local search", "Drainage search"]);
  });
});

// ── Phase 4 Batch 4A — undo_milestone consequence disclosure (undo ≠ reverse) ──
import { undoMilestoneDisclosure } from "@/lib/mcp/preview-disclosure";
describe("undoMilestoneDisclosure — bilateral + mode-accurate undo consequences", () => {
  const base = { name: "Contracts exchanged", side: "vendor" as const, partnerName: "Contracts exchanged (purchase)", cascadeNames: ["Completion date set", "Completion pack sent"], currentPercent: 82, targetOnlyPercent: 74, cascadePercent: 61 };
  test("cascade mode: names the bilateral partner, the downstream list, canonical percents", () => {
    const { consequence, disclosure } = undoMilestoneDisclosure({ ...base, mode: "cascade", isExchangeCode: true, isCompletionCode: false });
    expect(consequence).toMatch(/bilateral counterpart "Contracts exchanged \(purchase\)"/);
    expect(consequence).toMatch(/CASCADE mode: 2 downstream completed steps also reverse \(Completion date set; Completion pack sent\)/);
    expect(consequence).toMatch(/Progress 82% -> 61%/);
    expect(consequence).toMatch(/does NOT automatically reverse billing/);
    expect(consequence).not.toMatch(/credit note/);
    expect(consequence).toMatch(/£5-at-add charge is never affected/);
    expect(disclosure.progress.projectedPercent).toBe(61);
    expect(disclosure.mode).toBe("cascade");
    expect(disclosure.bilateralPartner).toBe("Contracts exchanged (purchase)");
  });
  test("target_only mode: downstream stay complete but flagged out-of-order; target-only percent", () => {
    const { consequence, disclosure } = undoMilestoneDisclosure({ ...base, mode: "target_only", isExchangeCode: false, isCompletionCode: false });
    expect(consequence).toMatch(/TARGET-ONLY mode: 2 downstream completed steps stay complete but are flagged as completed out of order/);
    expect(consequence).toMatch(/Progress 82% -> 74%/);
    expect(disclosure.progress.projectedPercent).toBe(74);
    expect(disclosure.billing).toBe("no billing effect");
  });
  test("completion code: file reopens; history always preserved", () => {
    const { consequence, disclosure } = undoMilestoneDisclosure({ ...base, name: "Sale completed", partnerName: "Purchase completed", mode: "cascade", isExchangeCode: false, isCompletionCode: true });
    expect(consequence).toMatch(/file reopens from completed to active/);
    expect(consequence).toMatch(/append-only history/);
    expect(disclosure.fileReopens).toBe(true);
    expect(disclosure.historyPreserved).toMatch(/append-only/);
  });
});

// D-8 fix: the ACTUAL permission-aware billing consequence (describeExchangeReversalBilling.note) is
// threaded into the disclosure for an exchange reversal, replacing the generic text — so an authorised
// director sees the real £ figure. Non-exchange reversals are unaffected.
describe("D-8: billingNote threading (actual £ consequence, permission-aware)", () => {
  const REAL = "This sale was billed £50.00 for exchange. Reversing exchange does not remove that charge. We'll send a billing adjustment request to TSP for review.";
  const base = { name: "Contracts exchanged", side: "vendor" as const, partnerName: "Contracts exchanged (purchase)", cascadeNames: [], currentPercent: 82, targetOnlyPercent: 74, cascadePercent: 61 };
  test("undo exchange + billingNote: disclosure uses the ACTUAL £50 note", () => {
    const { consequence, disclosure } = undoMilestoneDisclosure({ ...base, mode: "cascade", isExchangeCode: true, isCompletionCode: false, billingNote: REAL });
    expect(disclosure.billing).toBe(REAL);
    expect(consequence).toContain("£50.00");
  });
  test("undo exchange, NO billingNote: falls back to the generic text", () => {
    const { disclosure } = undoMilestoneDisclosure({ ...base, mode: "cascade", isExchangeCode: true, isCompletionCode: false });
    expect(disclosure.billing).toMatch(/does NOT automatically reverse billing/);
    expect(disclosure.billing).not.toContain("£50.00");
  });
  test("non-exchange: billingNote is ignored (no billing effect)", () => {
    const { disclosure } = undoMilestoneDisclosure({ ...base, mode: "cascade", isExchangeCode: false, isCompletionCode: false, billingNote: REAL });
    expect(disclosure.billing).toBe("no billing effect");
  });
  test("reverse exchange + billingNote: disclosure uses the ACTUAL £50 note", () => {
    const { disclosure } = reverseMilestoneDisclosure({ name: "Contracts exchanged", side: "vendor", reinstatedNotRequiredNames: [], isExchangeCode: true, isCompletionCode: false, billingNote: REAL });
    expect(disclosure.billing).toBe(REAL);
  });
  test("reverse non-exchange: billingNote ignored", () => {
    const { disclosure } = reverseMilestoneDisclosure({ name: "Searches ordered", side: "purchaser", reinstatedNotRequiredNames: [], isExchangeCode: false, isCompletionCode: false, billingNote: REAL });
    expect(disclosure.billing).toBe("no billing effect");
  });
});

// ── Phase 4 Batch 4A — set_not_required consequence disclosure (applicability ≠ reversal) ──
import { notRequiredDisclosure } from "@/lib/mcp/preview-disclosure";
describe("notRequiredDisclosure — NR-specific consequences (gate may OPEN, reversible, history kept)", () => {
  test("names the step, states satisfied-semantics (dependents unlock, gate may OPEN), portal removal", () => {
    const { consequence, disclosure } = notRequiredDisclosure({
      name: "Survey booked", side: "purchaser", cascadedNames: [], newPurchaseType: null, wasComplete: false,
    });
    expect(consequence).toMatch(/Marks "Survey booked" \(buyer side\) as not required/);
    expect(consequence).toMatch(/exchange-readiness gate may OPEN/);
    expect(consequence).toMatch(/disappears from the progress bar and the client portal/);
    expect(consequence).toMatch(/append-only history/);
    expect(consequence).toMatch(/can be reversed later/);
    expect(disclosure.exchangeGateMayOpen).toBe(true);
    expect(disclosure.historyPreserved).toMatch(/reversible/);
  });
  test("cascaded dependents + purchase-method change + currently-complete warning are all disclosed", () => {
    const { consequence, disclosure } = notRequiredDisclosure({
      name: "Searches ordered", side: "purchaser", cascadedNames: ["Search results received"], newPurchaseType: "cash_buyer", wasComplete: true,
    });
    expect(consequence).toMatch(/currently COMPLETE, so this also removes its completion/);
    expect(consequence).toMatch(/dependent steps are marked not required with it \(Search results received\)/);
    expect(consequence).toMatch(/purchase method changes to cash buyer/);
    expect(disclosure.cascadedNotRequired).toEqual(["Search results received"]);
    expect(disclosure.purchaseTypeChange).toBe("cash_buyer");
  });
});

// Phase 4A correction batch (2026-12-13): reinstate + partner-already-incomplete + recalc honesty
describe("corrections: reinstate / partner-already-incomplete / recalc honesty", () => {
  test("reverse with reinstateFromNotRequired reads as REQUIRED AGAIN (not un-complete)", () => {
    const { consequence } = reverseMilestoneDisclosure({
      name: "Buyer has booked their private survey", side: "purchaser", reinstatedNotRequiredNames: ["Buyer has received the survey report"], isExchangeCode: false, isCompletionCode: false, reinstateFromNotRequired: true,
    });
    expect(consequence).toMatch(/REQUIRED AGAIN \(it is currently marked not required\)/);
    expect(consequence).toMatch(/returns to the checklist, the progress bar and the client portal/);
    expect(consequence).toMatch(/reinstates 1 dependent step/);
  });
  test("undo with partnerAlreadyIncomplete says NOT reversed again (no duplicate decision)", () => {
    const { consequence } = undoMilestoneDisclosure({
      name: "Buyer signed contracts", side: "purchaser", partnerName: "Seller signed contracts", partnerAlreadyIncomplete: true, mode: "cascade", cascadeNames: [], currentPercent: 50, targetOnlyPercent: 45, cascadePercent: 45, isExchangeCode: false, isCompletionCode: false,
    });
    expect(consequence).toMatch(/ALREADY incomplete — it is not reversed again \(no new reversal is recorded/);
    expect(consequence).not.toMatch(/undone with it/);
  });
  test("all three disclosures carry the honest recalc line (creation/reactivation possible)", () => {
    const r = reverseMilestoneDisclosure({ name: "X", side: "vendor", reinstatedNotRequiredNames: [], isExchangeCode: false, isCompletionCode: false });
    const u = undoMilestoneDisclosure({ name: "X", side: "vendor", partnerName: null, mode: "cascade", cascadeNames: [], currentPercent: 1, targetOnlyPercent: 1, cascadePercent: 1, isExchangeCode: false, isCompletionCode: false });
    const n = notRequiredDisclosure({ name: "X", side: "vendor", cascadedNames: [], newPurchaseType: null, wasComplete: false });
    for (const d of [r.consequence, u.consequence, n.consequence]) {
      expect(d).toMatch(/may be created or reactivated as part of that recalculation/);
      expect(d).toMatch(/determined at execution and reported back/);
    }
  });
});
