import { DIARY, makeSimCallbacks } from "@/app/dev/components/align/hub/fixtures";
import { resolveHubDiaryPresentation } from "@/app/dev/components/align/hub/diary-preview";

test("synthetic diary replaces every operational callback and removes live navigation", async () => {
  const live = makeSimCallbacks({ mode: "succeed" });
  const calls = Object.entries(live).filter(([, value]) => typeof value === "function");
  const recorded = calls.map(([name]) => jest.spyOn(live, name as keyof typeof live & "onConfirmDiary"));
  const preview = resolveHubDiaryPresentation(true, DIARY, live);
  const event = preview.events[0];
  expect(preview.events.every((row) => !row.href)).toBe(true);
  expect(preview.events).not.toBe(DIARY);
  for (const [name, handler] of calls) expect(preview.callbacks[name as keyof typeof live]).not.toBe(handler);
  await Promise.all([
    preview.callbacks.onConfirmDiary(event, "2026-12-14"),
    preview.callbacks.onReviseDate(event, "2026-12-14", true),
    preview.callbacks.onRecalcDate(event),
    preview.callbacks.onSetCompletionDate(event, "2026-12-14"),
    preview.callbacks.onSnoozeDiary(event),
  ]);
  for (const spy of recorded) expect(spy).not.toHaveBeenCalled();
  expect(resolveHubDiaryPresentation(false, DIARY, live)).toEqual({ events: DIARY, callbacks: live });
});
