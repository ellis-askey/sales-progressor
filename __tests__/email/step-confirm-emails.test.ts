/**
 * @jest-environment node
 *
 * The single file-wide policy for buyer/seller "step confirmed" emails. Agency
 * master OFF is a hard off (wins over the per-file toggle); agency ON defers to
 * the per-file suppress exactly as before. Per-contact pauses are layered on by
 * callers and are not this helper's concern.
 */
import { stepConfirmFileEmailsAllowed } from "@/lib/email/step-confirm-emails";

describe("stepConfirmFileEmailsAllowed", () => {
  it("agency OFF is a hard off, even when the file is not suppressed", () => {
    expect(stepConfirmFileEmailsAllowed({ suppressPortalConfirmEmails: false, agency: { stepConfirmEmailsEnabled: false } })).toBe(false);
  });

  it("agency OFF stays off even if the file toggle is also off", () => {
    expect(stepConfirmFileEmailsAllowed({ suppressPortalConfirmEmails: true, agency: { stepConfirmEmailsEnabled: false } })).toBe(false);
  });

  it("agency ON + file not suppressed = send", () => {
    expect(stepConfirmFileEmailsAllowed({ suppressPortalConfirmEmails: false, agency: { stepConfirmEmailsEnabled: true } })).toBe(true);
  });

  it("agency ON + file suppressed = no send (per-file still wins when agency is on)", () => {
    expect(stepConfirmFileEmailsAllowed({ suppressPortalConfirmEmails: true, agency: { stepConfirmEmailsEnabled: true } })).toBe(false);
  });

  it("missing agency defaults to enabled (unchanged behaviour), so the file toggle decides", () => {
    expect(stepConfirmFileEmailsAllowed({ suppressPortalConfirmEmails: false, agency: null })).toBe(true);
    expect(stepConfirmFileEmailsAllowed({ suppressPortalConfirmEmails: true, agency: null })).toBe(false);
  });
});
