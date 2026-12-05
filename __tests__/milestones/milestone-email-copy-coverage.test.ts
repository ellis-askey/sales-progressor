/**
 * @jest-environment node
 *
 * SAFEGUARD-2 (AI-instruction audit 2026-12-05): milestone client-email COPY
 * coverage. Deterministic, DB-free, behaviour-free — it only reads the same
 * canonical resolution the real send-path uses (`getMilestoneCopy` over the
 * `JOURNEY_ORDER` code list), and asserts no milestone can emit a client email
 * with a blank required field.
 *
 * Why this exists: milestone copy is defined in one place (`lib/portal-copy.ts`)
 * but consumed across many send paths. A new milestone added to the journey
 * without complete copy, or an edit that empties a field, previously shipped a
 * blank/partial email silently. This turns that into a failing test.
 *
 * It intentionally does NOT hardcode "which milestones should exist" (that would
 * be brittle and duplicate the journey). It asserts an invariant: whatever copy
 * EXISTS must be complete for the sides it targets.
 */

import { getMilestoneCopy, type RecipientEmailCopy } from "@/lib/portal-copy";
import { JOURNEY_ORDER } from "@/lib/email-skeletons/journey-order";
import { RETIRED_ENQUIRY_CODES } from "@/lib/milestone-prerequisites";
import { MORTGAGE_ONLY_CODES, LEASEHOLD_ONLY_CODES } from "@/lib/milestone-emails/steps";

// Fields a RecipientEmailCopy MUST have as non-empty text for a sendable email.
// `whatNext` and `action` are nullable by design (not every recipient has a
// forward-looking line or a CTA), so they are excluded.
const REQUIRED_TEXT_FIELDS: (keyof RecipientEmailCopy)[] = [
  "subject",
  "heroLabel",
  "opening",
  "whatHappened",
];

const SIDES = ["vendor", "purchaser", "vendorAgent", "progressor"] as const;

const ACTIVE_CODES = JOURNEY_ORDER.filter((code) => !RETIRED_ENQUIRY_CODES.has(code));

describe("milestone email-copy coverage (SAFEGUARD-2)", () => {
  it("every active journey code resolves to copy without throwing", () => {
    for (const code of ACTIVE_CODES) {
      const copy = getMilestoneCopy(code);
      expect(copy).toBeTruthy();
      // A journey milestone should at least have a label; this catches a code
      // that fell out of the copy table entirely.
      expect(typeof copy.label).toBe("string");
      expect(copy.label.trim().length).toBeGreaterThan(0);
    }
  });

  it("no milestone emits a client/recipient email with a blank required field", () => {
    const failures: string[] = [];

    for (const code of ACTIVE_CODES) {
      const emailCopy = getMilestoneCopy(code).emailCopy;
      if (!emailCopy) continue; // internal-only step (no email) — legitimately omitted

      for (const side of SIDES) {
        const recipient = emailCopy[side];
        if (!recipient) continue; // this side simply doesn't receive this email

        for (const field of REQUIRED_TEXT_FIELDS) {
          const value = recipient[field];
          if (typeof value !== "string" || value.trim().length === 0) {
            failures.push(`${code} / ${side} / ${field} is blank or missing`);
          }
        }
      }
    }

    expect(failures).toEqual([]);
  });

  it("mortgage-only / leasehold-only gating sets reference codes that exist in the journey", () => {
    // These sets suppress emails on cash/freehold files. A code here that does
    // not exist in JOURNEY_ORDER at all is a typo that silently mis-gates — the
    // real mechanical risk, caught here.
    //
    // NOTE (flagged for human review, intentionally NOT asserted): as of
    // 2026-12-05, LEASEHOLD_ONLY_CODES contains "VM12", which exists in the
    // journey but is RETIRED (see RETIRED_ENQUIRY_CODES) and is an initial-
    // replies enquiry milestone, not a management-pack one. It is harmless today
    // (retired codes do not fire), so this is a soft inconsistency for a human
    // to resolve, not a functional bug to block on.
    const inJourney = new Set<string>(JOURNEY_ORDER);
    for (const code of [...MORTGAGE_ONLY_CODES, ...LEASEHOLD_ONLY_CODES]) {
      expect(inJourney.has(code)).toBe(true);
    }
  });
});
