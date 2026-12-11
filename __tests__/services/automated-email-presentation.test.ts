import { cockpitEnabledForRole, resolveAutomatedEmailTab } from "@/lib/agent/automated-email-navigation";
import { pendingEmailTiming } from "@/lib/agent/automated-email-presentation";

describe("Automated Emails destination resolution", () => {
  it("defaults Future Glass and Current independently", () => {
    expect(resolveAutomatedEmailTab(null, true, true)).toBe("outbox");
    expect(resolveAutomatedEmailTab(null, true, false)).toBe("sale");
  });

  it.each(["sale", "outbox", "history", "problems", "insights"])("preserves explicit %s deep links", tab => {
    expect(resolveAutomatedEmailTab(tab, cockpitEnabledForRole("superadmin"), true)).toBe(tab);
  });

  it("normalises historical deep links and gates the property cockpit", () => {
    expect(resolveAutomatedEmailTab("sent", false, true)).toBe("history");
    expect(resolveAutomatedEmailTab("upcoming", false, true)).toBe("outbox");
    expect(resolveAutomatedEmailTab("sale", cockpitEnabledForRole("director"), true)).toBe("outbox");
    expect(resolveAutomatedEmailTab("unexpected", true, true)).toBe("outbox");
  });
});

describe("Pending email timing", () => {
  const now = Date.parse("2026-12-09T10:00:00Z");

  it("classifies old records and earlier times on the same day as past due", () => {
    expect(pendingEmailTiming(new Date("2026-09-08T15:45:00Z"), now)).toBe("past");
    expect(pendingEmailTiming(new Date(now - 1), now)).toBe("past");
  });

  it("retains an entry at the boundary and future entries in the schedule", () => {
    expect(pendingEmailTiming(new Date(now), now)).toBe("scheduled");
    expect(pendingEmailTiming(new Date(now + 1), now)).toBe("scheduled");
  });

  it("keeps undated or invalid entries outside the schedule", () => {
    expect(pendingEmailTiming(null, now)).toBe("undated");
    expect(pendingEmailTiming(new Date(NaN), now)).toBe("undated");
  });
});
