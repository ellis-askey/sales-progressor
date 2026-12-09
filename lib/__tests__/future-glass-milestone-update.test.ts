/** @jest-environment node */
import { formatFutureGlassMilestone, milestoneParties } from "../future-glass-milestone-update";
import { getDefaultUpdateCore, getSolicitorUpdateClause } from "../updates-copy";

const sources = ["agent", "client", "helper", "solicitor", "broker", "automatic"] as const;
const codes = [
  ...Array.from({ length: 21 }, (_, index) => "VM" + (index + 1)),
  ...Array.from({ length: 27 }, (_, index) => "PM" + (index + 1)),
];
const base = { code: "PM14", side: "purchaser", milestoneName: "Initial enquiries raised" } as const;

test.each(codes)("formats %s across sources with and without context", code => {
  expect(getDefaultUpdateCore(code)).toBeTruthy();
  for (const source of sources) {
    for (const populated of [false, true]) {
      const result = formatFutureGlassMilestone({
        ...base, code, side: code.startsWith("VM") ? "vendor" : "purchaser", source,
        actorName: populated && source !== "solicitor" ? "Morgan Avery" : undefined,
        parties: populated ? ["James Smith", "Olivia Smith"] : [],
        recordedFirm: populated ? "Taylor Legal" : undefined,
      });
      expect(result.actor).toBeTruthy();
      expect(result.description).toMatch(/^[A-Z].+\.$/);
      expect(result.description).not.toMatch(/undefined|\{clients\}|Morgan Avery|Initial enquiries raised\.$/);
      if (source === "solicitor" && getSolicitorUpdateClause(code)) {
        expect(result.description).toMatch(/^Confirmed that they /);
      }
      if (source === "automatic") expect(result.description).not.toMatch(/^Confirmed/);
    }
  }
});

test("uses the available solicitor and party evidence in order", () => {
  const render = (recordedFirm?: string, parties?: string[]) =>
    formatFutureGlassMilestone({ ...base, source: "agent", actorName: "Morgan Avery", recordedFirm, parties });
  expect(render("Taylor Legal", ["James Smith", "Olivia Smith"]).description)
    .toBe("Confirmed that Taylor Legal, acting for James Smith & Olivia Smith (buyer side), has raised the initial enquiries.");
  expect(render("Taylor Legal").description).toContain("Taylor Legal, acting for the buyer,");
  expect(render(undefined, ["James Smith"]).description).toContain("James Smith's solicitor");
  expect(render().description).toContain("the buyer's solicitor");
});

test("handles company and joint parties, desktop valuation and unknown codes", () => {
  expect(formatFutureGlassMilestone({ ...base, code: "PM11", source: "agent", parties: ["James Smith", "Olivia Smith"] }).description)
    .toBe("Confirmed that James Smith & Olivia Smith have received their mortgage offer.");
  expect(formatFutureGlassMilestone({ ...base, code: "PM11", source: "agent", parties: ["Jones Estates Ltd"] }).description)
    .toBe("Confirmed that Jones Estates Ltd has received their mortgage offer.");
  expect(formatFutureGlassMilestone({ ...base, code: "PM6", source: "agent", desktopValuation: true }).description)
    .toContain("desktop valuation");
  expect(formatFutureGlassMilestone({ ...base, code: "unknown", source: "automatic", recordedSummary: "Recorded historical update" }).description)
    .toBe("Recorded historical update.");
});

test("selects only event-era principals from the milestone buyer round", () => {
  const at = new Date("2026-01-15");
  const recorded = { name: "Company representative", roleType: "purchaser", isPrincipal: true, isBusiness: true,
    companyName: "Jones Estates Ltd", buyerRoundId: "round-one", createdAt: new Date("2026-01-01"), updatedAt: new Date("2026-01-01") };
  expect(milestoneParties([
    recorded, { ...recorded, buyerRoundId: "round-two" }, { ...recorded, roleType: "vendor" },
    { ...recorded, isPrincipal: false }, { ...recorded, updatedAt: new Date("2026-02-01") },
    { ...recorded, createdAt: new Date("2026-02-01") },
  ], "purchaser", "round-one", at)).toEqual(["Jones Estates Ltd"]);
});

test("names the represented clients once", () => {
  expect(formatFutureGlassMilestone({
    ...base, code: "PM11", source: "helper", actorName: "Sam Patel", parties: ["James Smith", "Olivia Smith"],
  })).toEqual({
    actor: "Sam Patel",
    description: "Confirmed on behalf of James Smith & Olivia Smith that they have received their mortgage offer.",
  });
});
