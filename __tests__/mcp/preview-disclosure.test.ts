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
  test("exchange code (VM19) discloses credit-note + £5-at-add NOT reversed + referral un-earn", () => {
    const { consequence, disclosure } = reverseMilestoneDisclosure({
      name: "Contracts exchanged", side: "purchaser", reinstatedNotRequiredNames: [], isExchangeCode: true, isCompletionCode: false,
    });
    expect(consequence).toMatch(/credit note/);
    expect(consequence).toMatch(/£5-at-add charge is NOT reversed/);
    expect(disclosure.billing).toMatch(/credit note .* £5-at-add .* NOT reversed/);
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
    expect(consequence).toMatch(/reinstates 2 steps.*Local search; Drainage search/);
    expect(disclosure.reinstatedNotRequiredSteps).toEqual(["Local search", "Drainage search"]);
  });
});
