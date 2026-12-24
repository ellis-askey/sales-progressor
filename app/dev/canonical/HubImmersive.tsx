"use client";

// Faithful immersive Hub — the REAL page composition, not the review gallery.
// It assembles the exact same components the live Hub renders (hub-view.tsx →
// Future Glass mode), in the same order, on sample data:
//   1. OperationalWorkspace  — attention + surveys + enquiries + diary + weather
//   2. HubChecksPipelineLayout — the checks column beside the pipeline
//   3. LowerWorkspace (cards) — wins / forecast / service split / activity
// Because these are the production components (OperationalWorkspace is what the
// live HubWorkspaceLive wraps; LowerWorkspace is imported straight from the app
// path), editing them here changes the real app too — the canonical promise.
// Role hides what a viewer isn't shown, via the components' own gates (canAssign).

import { OperationalWorkspace } from "@/app/dev/components/align/hub/OperationalWorkspace";
import { HubChecksPipelineLayout, HubOperationalSection, ORDER, type Queue } from "@/components/hub/HubOperationalSection";
import { LowerWorkspace } from "@/app/dev/components/align/hub/lower/LowerWorkspace";
import { LOWER_POPULATED } from "@/app/dev/components/align/hub/lower/fixtures";
import { DIARY, ENQUIRIES, REMINDERS, SURVEYS, makeSimCallbacks } from "@/app/dev/components/align/hub/fixtures";
import { WEATHER_BY_ID } from "@/app/dev/components/align/hub/weather-fixtures";
import { fixtureRows } from "./HubOperationalSpecimens";
import { useCanonicalEnv } from "./dock-context";

const anchor = "#hub-card-attention";
const DATE_ISO = "2026-12-14T12:00:00Z";

export function HubImmersive() {
  const { role } = useCanonicalEnv();
  // Role gate (real path): agency negotiators can't assign, so the workspace hides
  // its unassigned queue for them, exactly as the live app does.
  const canAssign = role !== "negotiator";
  const base = makeSimCallbacks({ mode: "succeed" });
  const cb = { ...base, can: { ...base.can, assign: canAssign } };

  const checksQueues = ORDER.map((queue: Queue, index) => ({
    queue,
    availability: "ready" as const,
    rows: fixtureRows(queue, queue === "quiet" ? 2 : 3),
    initiallyOpen: index === 0,
  }));

  return (
    <div className="space-y-5">
      <OperationalWorkspace
        attention={REMINDERS.map((row) => ({ ...row, href: anchor }))}
        surveys={SURVEYS.map((row) => ({ ...row, href: anchor }))}
        enquiries={ENQUIRIES.map((row) => ({ ...row, href: anchor }))}
        diary={DIARY.map((row) => ({ ...row, href: anchor }))}
        weather={WEATHER_BY_ID.clear}
        dateISO={DATE_ISO}
        cb={cb}
      />
      <HubChecksPipelineLayout
        pipeline={<LowerWorkspace data={LOWER_POPULATED} part="pipeline" />}
        checks={
          <HubOperationalSection
            compact
            simulateNavigation
            queues={checksQueues}
            onAction={async () => ({ ok: true })}
            onRetry={() => {}}
          />
        }
      />
      <LowerWorkspace data={LOWER_POPULATED} part="cards" />
    </div>
  );
}
