"use client";
import { useState } from "react";
import { StatePicker } from "./HubCardSpecimens";
import { HubClientCare } from "@/components/hub/HubClientCare";
import { clientCareSummary } from "@/components/hub/client-care-summary";
import { today, type Side } from "@/components/focus/client-care/care";

export const careStates = [
  "Populated",
  "Many due",
  "Joint sellers",
  "Partial joint details",
  "First contact",
  "Missing details",
  "No contacts",
  "Failed email",
  "Incoming contact",
  "Call attempted",
  "No progress",
  "Rescheduled",
  "Email only",
  "Phone only",
  "Last due",
  "Up to date",
  "All paused",
  "No active sales",
  "Loading",
  "Unavailable",
  "Detail loading",
  "Detail error",
  "Save failure",
];

export function sampleRows(state: string): Side[] {
  const joint = state === "Joint sellers" || state === "Partial joint details";
  const count =
    state === "No active sales"
      ? 0
      : state === "Many due"
        ? 26
        : state === "Populated"
          ? 6
          : 1;
  return Array.from({ length: count }, (_, i) => {
    const seller = joint || i % 2 === 1;
    const names =
      state === "No contacts"
        ? []
        : joint || i === 1
          ? ["Tara Castle", "Rupert Todd"]
          : [
              [
                "Sarah Blake",
                "Jo Patel",
                "Olivia Patel",
                "James Porter",
                "Alice Khan",
                "Henry Ford",
              ][i] ??
                ["Amelia", "Tom", "Sofia", "Dan", "Ella"][i % 5] +
                  " " +
                  ["Carter", "Cole", "Bell", "Jones", "Ross"][
                    Math.floor((i - 6) / 5)
                  ],
            ];
    const first = state === "First contact" || i === 2;
    const missing = state === "Missing details" || i === 5;
    const events: Side["events"] = [];
    if (state === "Failed email" || i === 3)
      events.push({ kind: "failed", title: "Email bounced", at: today });
    if (state === "Incoming contact" || i === 1)
      events.push({
        kind: "incoming",
        title: "Email from " + names[0],
        text: "Have the searches come back yet?",
        at: today,
      });
    if (state === "Call attempted")
      events.push({ kind: "attempt", title: "No answer", at: today });
    if (state !== "No progress") {
      events.push(
        { kind: "progress", title: "Searches received", at: "2026-12-11" },
        { kind: "progress", title: "Mortgage offer issued", at: "2026-12-09" },
      );
    }
    if (!first)
      events.push(
        { kind: "auto", title: "Progress update", at: "2026-12-08" },
        {
          kind: "personal",
          title: "Phone call",
          at:
            state === "Up to date"
              ? today
              : i === 0
                ? "2026-12-01"
                : i === 1
                  ? "2026-12-03"
                  : "2026-12-07",
        },
      );
    return {
      id: i,
      side: seller ? "Seller" : "Buyer",
      people: names.map((name, k) => {
        const blank = missing || (state === "Partial joint details" && k === 1);
        return {
          id: String(k),
          name,
          email:
            blank || state === "Phone only"
              ? ""
              : name.split(" ")[0].toLowerCase() + "@example.com",
          phone:
            blank || state === "Email only"
              ? ""
              : "07700 900" + (100 + i * 2 + k),
        };
      }),
      address: joint
        ? "8 Harbour View"
        : ([
            "14 Maple Court",
            "8 Harbour View",
            "Rose Cottage",
            "The Old Granary",
            "5 Weavers Lane",
            "27 Kingfisher Road",
          ][i] ?? i + 3 + " Station Road"),
      town: seller ? "Maldon, CM9 5HA" : "Pinner, HA5 3QP",
      started: "2026-12-11",
      photo:
        i === 2 || state === "No contacts"
          ? null
          : "/dev/workspace-lab/house-" +
            (joint ? "b" : "abcde"[i % 5]) +
            ".jpg",
      canIntro: first,
      preference:
        i === 0 && !missing && !first && state !== "Phone only" && names.length
          ? "Email only"
          : undefined,
      paused: state === "All paused",
      ...(state === "Rescheduled"
        ? { until: today, reason: "Call after the survey appointment" }
        : {}),
      events,
    };
  });
}
export function sampleCare(state: string) {
  return clientCareSummary({
    rows: sampleRows(state),
    day: today,
    interval: 5,
  });
}
export function SampleCare({
  state,
  retry,
  previewIntro,
}: {
  state: string;
  retry: () => void;
  previewIntro?: React.ComponentProps<typeof HubClientCare>["previewIntro"];
}) {
  return (
    <HubClientCare
      preview
      previewIntro={previewIntro}
      scenario={state}
      sample={
        ["Loading", "Unavailable"].includes(state)
          ? undefined
          : sampleRows(state)
      }
      retry={retry}
      data={state === "Unavailable" ? null : undefined}
    />
  );
}
export function HubCareSpecimen() {
  const [state, setState] = useState("Populated");
  return (
    <>
      <StatePicker
        label="Client care"
        options={careStates}
        value={state}
        onChange={setState}
      />
      <SampleCare
        key={state}
        state={state}
        retry={() => setState("Populated")}
      />
    </>
  );
}
