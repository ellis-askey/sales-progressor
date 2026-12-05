/**
 * @jest-environment node
 *
 * Phase 2 closure — final response-accuracy corrections. Pure unit coverage of the milestone +
 * checkpoint EXECUTION-response derivations, verified against the ACTUAL canonical outcomes they
 * describe. Covers BOTH cases the brief calls out: where exchange readiness genuinely changes, and
 * where it stays unchanged because OTHER prerequisites (milestone or another checkpoint) hold the gate.
 * The tool handlers import server-only (not loadable in the node RLS harness), so the wording logic is
 * extracted here and the handlers call these exact functions — no drift between response and reality.
 */
import {
  milestoneCounterpartOutcome,
  enquiryLoopOutcome,
  describeCreateGate,
  describeConfirmGate,
  describeArchiveGate,
} from "@/lib/mcp/response-accuracy";

describe("milestoneCounterpartOutcome (PM14→VM10 / PM20→VM21 etc.)", () => {
  test("counterpart NEWLY completed by this confirm (was available, now complete)", () => {
    expect(milestoneCounterpartOutcome("available", "complete")).toEqual({ newlyCompleted: true, alreadyComplete: false });
    expect(milestoneCounterpartOutcome("locked", "complete")).toEqual({ newlyCompleted: true, alreadyComplete: false });
  });
  test("counterpart was ALREADY complete before (idempotent / out-of-order) — not newly", () => {
    expect(milestoneCounterpartOutcome("complete", "complete")).toEqual({ newlyCompleted: false, alreadyComplete: true });
    expect(milestoneCounterpartOutcome("not_required", "complete")).toEqual({ newlyCompleted: false, alreadyComplete: true });
  });
  test("no counterpart (undefined states) → neither", () => {
    expect(milestoneCounterpartOutcome(undefined, undefined)).toEqual({ newlyCompleted: false, alreadyComplete: false });
  });
});

describe("enquiryLoopOutcome (actual post-commit tracker state)", () => {
  test("PM14 / VM10 with an OPEN tracker → opened", () => {
    expect(enquiryLoopOutcome("PM14", null, true)).toBe("opened");
    expect(enquiryLoopOutcome("VM10", null, true)).toBe("opened");
  });
  test("PM20 / VM21 with a CLOSED tracker → closed", () => {
    expect(enquiryLoopOutcome("PM20", new Date(), true)).toBe("closed");
    expect(enquiryLoopOutcome("VM21", new Date(), true)).toBe("closed");
  });
  test("no tracker, or a non-enquiry code, or state not matching → null", () => {
    expect(enquiryLoopOutcome("PM14", null, false)).toBeNull();
    expect(enquiryLoopOutcome("PM7", null, true)).toBeNull();
    expect(enquiryLoopOutcome("PM14", new Date(), true)).toBeNull(); // open code but tracker already closed
  });
});

describe("describeCreateGate — checkpoint restriction vs overall readiness", () => {
  test("gate CHANGES: a blocking checkpoint re-locks a currently-open gate", () => {
    const r = describeCreateGate(true, { gateLocked: false, openBlockingCheckpoints: false }, { gateLocked: true, openBlockingCheckpoints: true });
    expect(r.line).toMatch(/re-locked the exchange gate/);
    expect(r.summary).toMatch(/gate re-locked/);
  });
  test("gate UNCHANGED (C3 case): gate already locked by milestone prerequisites — restriction added, readiness unchanged", () => {
    const r = describeCreateGate(true, { gateLocked: true, openBlockingCheckpoints: false }, { gateLocked: true, openBlockingCheckpoints: true });
    expect(r.line).toMatch(/already locked \(milestone prerequisites are still outstanding\)/);
    expect(r.line).toMatch(/overall exchange readiness is unchanged/);
  });
  test("gate already locked by ANOTHER blocking checkpoint", () => {
    const r = describeCreateGate(true, { gateLocked: true, openBlockingCheckpoints: true }, { gateLocked: true, openBlockingCheckpoints: true });
    expect(r.line).toMatch(/already locked \(another blocking checkpoint was outstanding\)/);
  });
  test("non-blocking create → no gate wording", () => {
    expect(describeCreateGate(false, null, null)).toEqual({ line: "", summary: "" });
  });
});

describe("describeConfirmGate — last checkpoint vs other prerequisites", () => {
  test("gate CHANGES: confirming the last blocker opens the gate", () => {
    const r = describeConfirmGate(true, true, true, null);
    expect(r.line).toMatch(/exchange gate opened/);
  });
  test("gate UNCHANGED (C2 case): last blocking checkpoint cleared, but milestone prerequisites still hold it", () => {
    const r = describeConfirmGate(true, true, false, { gateLocked: true, openBlockingCheckpoints: false });
    expect(r.line).toMatch(/last blocking checkpoint, but the exchange gate stays locked because milestone prerequisites/);
  });
  test("gate UNCHANGED: another blocking checkpoint still outstanding", () => {
    const r = describeConfirmGate(true, true, false, { gateLocked: true, openBlockingCheckpoints: true });
    expect(r.line).toMatch(/another blocking checkpoint is still outstanding/);
  });
  test("non-blocking / not-complete confirm → no gate wording", () => {
    expect(describeConfirmGate(false, false, false, null)).toEqual({ line: "", summary: "" });
  });
});

describe("describeArchiveGate — removing the restriction vs other prerequisites", () => {
  test("gate CHANGES: archiving the last blocker opens the gate", () => {
    const r = describeArchiveGate(true, { gateLocked: true, openBlockingCheckpoints: false }, { gateLocked: false, openBlockingCheckpoints: false });
    expect(r.line).toMatch(/last blocker, so the exchange gate opened/);
  });
  test("gate UNCHANGED (C3 archive case): restriction removed, but milestone prerequisites still hold it", () => {
    const r = describeArchiveGate(true, { gateLocked: true, openBlockingCheckpoints: false }, { gateLocked: true, openBlockingCheckpoints: false });
    expect(r.line).toMatch(/remains locked because milestone prerequisites are still outstanding/);
  });
  test("gate UNCHANGED: another blocking checkpoint remains", () => {
    const r = describeArchiveGate(true, { gateLocked: true, openBlockingCheckpoints: true }, { gateLocked: true, openBlockingCheckpoints: true });
    expect(r.line).toMatch(/remains locked because another blocking checkpoint remains/);
  });
  test("non-blocking archive → no gate wording", () => {
    expect(describeArchiveGate(false, null, null)).toEqual({ line: "", summary: "" });
  });
});
