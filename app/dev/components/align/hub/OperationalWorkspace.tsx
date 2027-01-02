"use client";

// OperationalWorkspace — the composed upper Hub. Three columns on a sufficiently wide
// container — Needs your attention (~46%, the dominant operational card), Today's
// diary (~32%, content height), and the weather pair (~22%). It is one deliberately
// composed workspace, not three unrelated widgets: shared gutters, surface family,
// hairlines and typography, aligned tops. The composition reflows by the workspace's
// own width (container query): three columns → attention+diary with the weather pair
// horizontal beneath → single column. This exact component is used on the real Hub
// and in the dev inspector; only data + callbacks + the weather source differ.

import { useEffect, useRef, useState } from "react";
import { CombinedAttentionCard, type AttentionSection } from "./CombinedAttentionCard";
import { TodaysDiaryCard } from "./TodaysDiaryCard";
import { WeatherColumn, type SaveLocation } from "./WeatherCard";
import type { AttentionRow, SurveyRow, EnquiryRow, DiaryEvent, WorkspaceCallbacks } from "./types";
import type { WeatherViewState } from "@/lib/weather/types";

export function OperationalWorkspace({ attention, surveys, enquiries, diary, appointments, cb, loading, error, weather, dateISO, onSaveWeatherLocation, weatherPostcode, diaryCallbacks = cb, persistDiaryDismissals = false, preview = false, onRetry }: {
  appointments?: React.ComponentProps<typeof TodaysDiaryCard>["appointments"];
  attention: AttentionRow[]; surveys: SurveyRow[]; enquiries: EnquiryRow[]; diary: DiaryEvent[];
  cb: WorkspaceCallbacks; diaryCallbacks?: WorkspaceCallbacks; persistDiaryDismissals?: boolean; preview?: boolean; onRetry?: () => void; loading?: Partial<Record<AttentionSection | "diary", boolean>>; error?: Partial<Record<AttentionSection | "diary", boolean>>;
  weather?: WeatherViewState; dateISO?: string; onSaveWeatherLocation?: SaveLocation; weatherPostcode?: string | null;
}) {
  const workspace = useRef<HTMLDivElement>(null);
  const side = useRef<HTMLDivElement>(null);
  const [previewHeight, setPreviewHeight] = useState(0);
  useEffect(() => {
    const layout = workspace.current;
    const stack = side.current;
    if (!layout || !stack) return;
    const observer = new ResizeObserver(() => {
      const stackedBesideQueue = getComputedStyle(layout).getPropertyValue("--hw-fit-attention").trim() === "1";
      setPreviewHeight(stackedBesideQueue ? stack.offsetHeight : 0);
    });
    observer.observe(layout);
    observer.observe(stack);
    return () => observer.disconnect();
  }, []);

  return (
    <div className="hw-ws">
      <div className="hw-workspace" ref={workspace}>
        <div className="hw-col-main">
          <CombinedAttentionCard attention={attention} surveys={surveys} enquiries={enquiries} cb={cb} loading={loading} error={error} onRetry={onRetry} previewHeight={previewHeight} preview={preview} />
        </div>
        <div className="hw-col-side" ref={side}>
        <div className="hw-col-diary">
          <TodaysDiaryCard key={persistDiaryDismissals ? "live" : "fixture"} events={diary} appointments={appointments} cb={diaryCallbacks} persistDismissals={persistDiaryDismissals} onRetry={onRetry} loading={loading?.diary} error={error?.diary} dateISO={dateISO} />
        </div>
        <div className="hw-col-weather">
          <WeatherColumn onRetry={onRetry} state={weather ?? { status: "not-configured" }} onSaveLocation={onSaveWeatherLocation} currentPostcode={weatherPostcode} />
        </div>
        </div>
      </div>
    </div>
  );
}
