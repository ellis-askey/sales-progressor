"use client";

// OperationalWorkspace — the composed upper Hub. Three columns on a sufficiently wide
// container — Needs your attention (~46%, the dominant operational card), Today's
// diary (~34%, date-led identity), and the weather pair (~20%). It is one deliberately
// composed workspace, not three unrelated widgets: shared gutters, surface family,
// hairlines and typography, aligned tops. The composition reflows by the workspace's
// own width (container query): three columns → attention+diary with the weather pair
// horizontal beneath → single column. This exact component is used on the real Hub
// and in the dev inspector; only data + callbacks + the weather source differ.

import { CombinedAttentionCard } from "./CombinedAttentionCard";
import { TodaysDiaryCard } from "./TodaysDiaryCard";
import { WeatherColumn, type SaveLocation } from "./WeatherCard";
import type { AttentionRow, SurveyRow, EnquiryRow, DiaryEvent, WorkspaceCallbacks } from "./types";
import type { WeatherViewState } from "@/lib/weather/types";

type Section = "attention" | "surveys" | "enquiries";

export function OperationalWorkspace({ attention, surveys, enquiries, diary, cb, loading, error, weather, dateISO, onSaveWeatherLocation, weatherPostcode, diaryCallbacks = cb, persistDiaryDismissals = false, onRetry }: {
  attention: AttentionRow[]; surveys: SurveyRow[]; enquiries: EnquiryRow[]; diary: DiaryEvent[];
  cb: WorkspaceCallbacks; diaryCallbacks?: WorkspaceCallbacks; persistDiaryDismissals?: boolean; onRetry?: () => void; loading?: Partial<Record<Section | "diary", boolean>>; error?: Partial<Record<Section | "diary", boolean>>;
  weather?: WeatherViewState; dateISO?: string; onSaveWeatherLocation?: SaveLocation; weatherPostcode?: string | null;
}) {
  return (
    <div className="hw-ws">
      <div className="hw-workspace">
        <div className="hw-col-main">
          <CombinedAttentionCard attention={attention} surveys={surveys} enquiries={enquiries} cb={cb} loading={loading} error={error} onRetry={onRetry} />
        </div>
        <div className="hw-col-diary">
          <TodaysDiaryCard key={persistDiaryDismissals ? "live" : "fixture"} events={diary} cb={diaryCallbacks} persistDismissals={persistDiaryDismissals} onRetry={onRetry} loading={loading?.diary} error={error?.diary} dateISO={dateISO} />
        </div>
        <div className="hw-col-weather">
          <WeatherColumn onRetry={onRetry} state={weather ?? { status: "not-configured" }} onSaveLocation={onSaveWeatherLocation} currentPostcode={weatherPostcode} />
        </div>
      </div>
    </div>
  );
}
