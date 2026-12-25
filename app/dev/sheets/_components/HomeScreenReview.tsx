"use client";

import { useState } from "react";
import { AgentInstallPrompt } from "@/components/agent/AgentInstallPrompt";
import type { AlertStatus } from "@/components/agent/InstallInvitation";

export const alertStates = [
  { id: "idle", label: "Invitation" },
  { id: "asking", label: "Setting up" },
  { id: "enabled", label: "Enabled" },
  { id: "denied", label: "Blocked" },
  { id: "error", label: "Retry" },
  { id: "offline", label: "Unavailable" },
] satisfies { id: AlertStatus; label: string }[];

export const installStates = [
  { id: "ios", label: "iPhone" },
  { id: "android", label: "Android / desktop" },
];

// Reuse the same invitation behind both staff and portal wrappers. Preview mode
// makes the permission and install paths inert, even with a signed-in session.
export function HomeScreenReview({
  state,
  client = false,
  alerts = false,
}: {
  state: string;
  client?: boolean;
  alerts?: boolean;
}) {
  const [sale, setSale] = useState(false);
  const [photo, setPhoto] = useState(true);
  const [android, setAndroid] = useState(state === "android" || state === "unavailable");
  const [replay, setReplay] = useState(0);
  const status =
    alertStates.find((s) => s.id === state)?.id ?? (state === "unavailable" ? "unavailable" : "idle");
  const file = client
    ? {
        saleWord: sale ? "sale" : "purchase",
        addressShort: sale ? "8 Harbour View" : "14 Maple Court",
        photoUrl: photo ? "/dev/workspace-lab/" + (sale ? "house-b.jpg" : "house-a.jpg") : null,
      }
    : undefined;
  const toggle = (label: string, active: boolean, click: () => void) => (
    <button
      type="button"
      className={"agent-segment-pill agent-segment-pill-sm" + (active ? " on" : "")}
      aria-pressed={active}
      onClick={click}
    >
      {label}
    </button>
  );

  return (
    <div style={{ paddingBottom: 100 }}>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 6, alignItems: "center" }}>
        {client && (
          <>
            {toggle("Buyer", !sale, () => setSale(false))}
            {toggle("Seller", sale, () => setSale(true))}
            {toggle("Photo", photo, () => setPhoto(true))}
            {toggle("Illustration", !photo, () => setPhoto(false))}
          </>
        )}
        {!alerts && ["fresh", "returning", "confirmed"].includes(state) && (
          <>
            {toggle("iPhone", !android, () => setAndroid(false))}
            {toggle("Android", android, () => setAndroid(true))}
          </>
        )}
        <button
          type="button"
          className="agent-segment-pill agent-segment-pill-sm"
          onClick={() => setReplay((n) => n + 1)}
        >
          Replay
        </button>
      </div>
      <div
        style={{
          transform: "translateZ(0)",
          height: alerts || client ? 472 : 154,
          margin: "0 auto",
          maxWidth: 434,
        }}
      >
        <AgentInstallPrompt
          key={[state, sale, photo, android, replay].join("-")}
          file={file}
          preview={android ? "android" : "ios"}
          simulatePush={alerts}
          previewStatus={status}
          signals={{
            near: state === "returning",
            fresh: state === "fresh",
            confirmed: state === "confirmed",
          }}
        />
      </div>
    </div>
  );
}
