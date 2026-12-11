import { makeSimCallbacks } from "./fixtures";
import { DIARY_PREVIEW } from "./preview-fixtures";
import type { DiaryEvent, WorkspaceCallbacks } from "./types";

export function resolveHubDiaryPresentation(preview: boolean, events: DiaryEvent[], callbacks: WorkspaceCallbacks) {
  if (!preview) return { events, callbacks };
  return {
    events: DIARY_PREVIEW.map((event) => ({ ...event, href: "" })),
    callbacks: makeSimCallbacks({ mode: "succeed" }),
  };
}
