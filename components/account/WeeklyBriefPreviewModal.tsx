"use client";

// Read-only preview of the "Your week in sales" weekly brief, so an agent can
// see exactly what we email them before deciding to keep it on (critique
// 2026-11-25 — agents receive/toggle it but had no way to see what it is).
// Purely presentational: the caller supplies the rendered email HTML (built by
// lib/emails/weekly-brief.ts buildWeeklyBrief) — live for the signed-in user in
// the real settings page, or a representative sample on /dev. The email HTML is
// rendered in an iframe so its own table/inline styles can't leak into the app.

import { Modal, ModalHeader, ModalBody } from "@/components/ui/Modal";
import { SheetBandHeader, SHEET_BAND_STYLE } from "@/components/ui/SheetHeader";

export function WeeklyBriefPreviewModal({
  open,
  onClose,
  subject,
  html,
  loading = false,
  empty = false,
}: {
  open: boolean;
  onClose: () => void;
  subject?: string | null;
  html?: string | null;
  loading?: boolean;
  // True when the signed-in user currently has no active sales, so there's
  // nothing to summarise — we show a calm note rather than an empty frame.
  empty?: boolean;
}) {
  return (
    <Modal open={open} onClose={onClose} ariaLabel="Weekly brief preview" size="xl" closeTone="onDark">
      <ModalHeader style={SHEET_BAND_STYLE}>
        <SheetBandHeader kicker="What we email you · every Monday" title={subject?.trim() || "Your week in sales"} />
      </ModalHeader>
      <ModalBody>
        {loading ? (
          <div style={{ padding: "48px 0", textAlign: "center", fontSize: 13.5, color: "var(--agent-text-muted)" }}>
            Building your preview…
          </div>
        ) : empty ? (
          <div style={{ padding: "40px 24px", textAlign: "center" }}>
            <p style={{ margin: 0, fontSize: 14, fontWeight: 600, color: "var(--agent-text-primary)" }}>Nothing to summarise yet</p>
            <p style={{ margin: "6px 0 0", fontSize: 13, color: "var(--agent-text-muted)", lineHeight: 1.55 }}>
              Once you have active sales, your Monday brief will show each one here, with its progress and anything that needs a look.
            </p>
          </div>
        ) : html ? (
          <iframe
            title="Weekly brief preview"
            srcDoc={html}
            style={{
              display: "block",
              width: "100%",
              height: "min(72vh, 820px)",
              border: "0.5px solid var(--agent-border-subtle)",
              borderRadius: 12,
              background: "#ffffff",
            }}
          />
        ) : (
          <div style={{ padding: "40px 24px", textAlign: "center", fontSize: 13.5, color: "var(--agent-text-muted)" }}>
            We couldn&apos;t build the preview just now. Try again in a moment.
          </div>
        )}
      </ModalBody>
    </Modal>
  );
}
