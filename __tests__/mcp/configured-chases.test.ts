/** @jest-environment node */
import { configuredChaseRuns } from "@/lib/services/configured-chases";
import { toUKDateStr } from "@/lib/utils";

afterEach(() => { jest.useRealTimers(); });

it.each([
  ["2030-01-04T09:00:00.000Z", "2030-01-04", "2030-01-04"],
  ["2030-01-04T09:00:00.001Z", "2030-01-04", "2030-01-07"],
  ["2030-01-04T09:30:00.001Z", "2030-01-07", "2030-01-07"],
  ["2030-03-30T16:00:00.000Z", "2030-04-01", "2030-04-01"],
  ["2030-10-26T17:00:00.000Z", "2030-10-28", "2030-10-28"],
])("uses the two Outbox jobs and skips weekends from %s", (now, clientDay, solicitorDay) => {
  jest.useFakeTimers().setSystemTime(new Date(now));
  const result = configuredChaseRuns(new Date(now));
  expect(result).toEqual([
    { label: "Client chase", at: clientDay + "T09:30:00.000Z" },
    { label: "Solicitor chase", at: solicitorDay + "T09:00:00.000Z" },
  ]);
  expect(toUKDateStr(new Date(result[0].at))).toBe(clientDay);
});
