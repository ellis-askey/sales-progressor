"use client";

// /dev prototype for the "See a preview" affordance on Account → Notifications.
// Shows the real weekly-brief notification row (label + description + toggle)
// with the new "See a preview" link beneath it, opening the real
// WeeklyBriefPreviewModal against a representative sample email. Nothing here is
// wired to production — it's the rendered result for sign-off before the link
// goes onto the live settings page.

import { useState } from "react";
import { LiquidToggle } from "@/components/ui/LiquidToggle";
import { WeeklyBriefPreviewModal } from "@/components/account/WeeklyBriefPreviewModal";

export function WeeklyBriefPreviewDemo({ html, subject }: { html: string; subject: string }) {
  const [on, setOn] = useState(true);
  const [open, setOpen] = useState(false);

  return (
    <div style={{ maxWidth: 560, margin: "0 auto", padding: "40px 20px" }}>
      <p style={{ margin: "0 0 4px", fontSize: 12, fontWeight: 700, letterSpacing: 0.4, textTransform: "uppercase", color: "var(--agent-text-muted)" }}>
        Account · Notifications
      </p>
      <p style={{ margin: "0 0 20px", fontSize: 13, color: "var(--agent-text-muted)", lineHeight: 1.55 }}>
        The weekly-brief row as it&apos;ll look with the new preview link. Toggle is a demo; the link opens the real preview against a sample pipeline.
      </p>

      {/* The real notification row, mirrored from EmailNotificationsSectionPlain */}
      <div
        style={{
          display: "flex",
          alignItems: "flex-start",
          justifyContent: "space-between",
          gap: 16,
          padding: "14px 0",
          borderTop: "0.5px solid rgba(0,0,0,0.06)",
          borderBottom: "0.5px solid rgba(0,0,0,0.06)",
        }}
      >
        <div style={{ minWidth: 0, flex: 1 }}>
          <p style={{ margin: 0, fontSize: 13.5, fontWeight: 600, color: "var(--agent-text-primary)" }}>Weekly brief</p>
          <p style={{ margin: "3px 0 0", fontSize: 12, color: "var(--agent-text-muted)", lineHeight: 1.55 }}>
            Weekly summary of activity and escalations, sent every Monday.
          </p>
          <button
            type="button"
            onClick={() => setOpen(true)}
            className="agent-link"
            style={{ marginTop: 7, fontSize: 12.5, fontWeight: 600 }}
          >
            See a preview
          </button>
        </div>
        <LiquidToggle
          checked={on}
          onChange={() => setOn((v) => !v)}
          width={44}
          height={24}
          color="var(--agent-coral, #FF8A65)"
          aria-label={`${on ? "Turn off" : "Turn on"} Weekly brief`}
        />
      </div>

      <WeeklyBriefPreviewModal open={open} onClose={() => setOpen(false)} subject={subject} html={html} />
    </div>
  );
}
