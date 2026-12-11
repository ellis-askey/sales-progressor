import { reminderWakeTime } from "@/lib/reminders/snooze-time";
import { addWorkingDays } from "@/lib/emails/working-hours";
import { toUKDateStr } from "@/lib/utils";

test("quick snooze and lookahead count weekdays and UK bank holidays", () => {
  const beforeEaster = new Date("2026-04-02T15:00:00Z");
  expect(reminderWakeTime({ hours: 48 }, beforeEaster).toISOString()).toBe("2026-04-08T05:00:00.000Z");
  expect(toUKDateStr(addWorkingDays(beforeEaster, 3))).toBe("2026-04-09");
});

test("a picked Sunday rolls to 6am UK after the clock change", () => {
  expect(reminderWakeTime({ untilISO: "2026-10-25" }).toISOString()).toBe("2026-10-26T06:00:00.000Z");
});

test("invalid calendar dates cannot be saved", () => {
  expect(() => reminderWakeTime({ untilISO: "2026-02-30" })).toThrow("Choose a valid snooze date");
});