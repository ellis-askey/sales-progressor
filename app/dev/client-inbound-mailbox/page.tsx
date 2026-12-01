"use client";

// Dev-only harness: the REAL client-page "Sending address" card (SenderDomainSection)
// in its set-up-and-verified state, with the REAL new "Read replies from this mailbox"
// card (ClientInboundSection) beneath it — both fed fixed data via their `preview`
// props, so this renders byte-for-byte what ships, with no network / auth / DB.
// Flip the preview switch to see the inbound card not-connected vs connected.
// 404 in production (same prod-block as the rest of /dev).

import { useState, type ReactNode } from "react";
import { notFound } from "next/navigation";
import { SenderDomainSection, type SenderStatus } from "@/components/progression/SenderDomainSection";
import { ClientInboundSection, type InboundStatus } from "@/components/progression/ClientInboundSection";

const AGENCY = "Fearn Malone";
const OWNER = "Jo";
const MAILBOX = "jo@fearnmalone.co.uk";

const SAMPLE_LOGO = "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 100'%3E%3Crect width='100' height='100' fill='%231f3b57'/%3E%3Cpath d='M50 22 L78 46 V80 H60 V58 H40 V80 H22 V46 Z' fill='%23ffffff'/%3E%3C/svg%3E";

// Seeds the real sender card in its "single sender set up & verified" state — i.e.
// Jo has already set up sending for Fearn Malone (the top card).
const verifiedStatus: SenderStatus = {
  agencyName: AGENCY,
  ownerName: OWNER,
  ownerEmail: MAILBOX,
  logoUrl: SAMPLE_LOGO,
  senderEmail: MAILBOX,
  senderVerified: true,
  method: "single",
  domain: null,
};

type InboundState = "unset" | "connected";

export default function ClientInboundMailboxDevPage() {
  if (process.env.NODE_ENV === "production") notFound();

  const [state, setState] = useState<InboundState>("unset");

  const inboundUnset: InboundStatus = { outlookConfigured: true, mailbox: MAILBOX, connection: null };
  const inboundConnected: InboundStatus = {
    outlookConfigured: true,
    mailbox: MAILBOX,
    connection: {
      provider: "outlook",
      email: MAILBOX,
      displayName: OWNER,
      lastSyncedAt: new Date(Date.now() - 4 * 60000).toISOString(),
      needsReconnect: false,
      lastError: null,
    },
  };

  return (
    <div style={{ minHeight: "100vh", background: "#f3f0ec", padding: "40px 20px 90px", fontFamily: "-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif", color: "#1a1d29" }}>
      <div style={{ maxWidth: 680, margin: "0 auto" }}>
        <p style={{ fontSize: 12, fontWeight: 800, letterSpacing: "0.08em", textTransform: "uppercase", color: "#e2452a", margin: "0 0 8px" }}>/dev · client page · inbound mailbox</p>
        <h1 style={{ fontSize: 26, fontWeight: 800, letterSpacing: "-0.02em", margin: "0 0 10px" }}>Read replies from a client&rsquo;s mailbox</h1>
        <p style={{ fontSize: 14.5, lineHeight: 1.6, color: "#4a5162", margin: "0 0 4px", maxWidth: "60ch" }}>
          Both cards are the real components, fed fixed data for <strong>{AGENCY}</strong> ({MAILBOX}). The top one is the <strong>Sending address</strong> card that ships today; below it, the new <strong>Read replies from this mailbox</strong> card. Nothing here fetches or saves.
        </p>

        <section style={{ marginTop: 40 }}>
          <StageLabel n="Now" title="What ships today" note="Sending is set up: emails for this agency send from the mailbox they gave Jo, and replies land back in that inbox." />
          <SenderDomainSection base="/api/agent/clients/dev/sender" scope="client" subjectName={AGENCY} preview={{ status: verifiedStatus, view: "verified" }} />
        </section>

        <div style={{ marginTop: 30, display: "flex", gap: 11, alignItems: "flex-start", background: "rgba(255,107,74,0.06)", border: "1px solid rgba(255,107,74,0.2)", borderRadius: 13, padding: "13px 15px" }}>
          <span style={{ flex: "none", fontSize: 15, lineHeight: 1.3 }}>↩</span>
          <p style={{ margin: 0, fontSize: 13.5, lineHeight: 1.55, color: "#4a5162" }}>
            Those replies sit in <strong style={{ color: "#1a1d29" }}>{MAILBOX}</strong>, and we can&rsquo;t see them, so they never get filed on the sale. The card below lets {OWNER} connect the same mailbox so we read new replies as they arrive and file each one on the matching sale. She&rsquo;d do this once per agency that&rsquo;s given her a mailbox.
          </p>
        </div>

        <div style={{ marginTop: 34, display: "flex", alignItems: "center", gap: 10 }}>
          <span style={{ fontSize: 11, fontWeight: 800, letterSpacing: "0.06em", textTransform: "uppercase", color: "#8b91a3" }}>Preview</span>
          <div style={{ display: "inline-flex", background: "rgba(0,0,0,0.05)", border: "1px solid rgba(0,0,0,0.08)", borderRadius: 9, padding: 3, gap: 3 }}>
            <SwitchBtn on={state === "unset"} onClick={() => setState("unset")}>Not connected</SwitchBtn>
            <SwitchBtn on={state === "connected"} onClick={() => setState("connected")}>Connected</SwitchBtn>
          </div>
        </div>

        <section style={{ marginTop: 16 }}>
          <ClientInboundSection
            base="/api/agent/clients/dev/inbound"
            subjectName={AGENCY}
            preview={state === "unset"
              ? { status: inboundUnset, view: "unset" }
              : { status: inboundConnected, view: "connected" }}
          />
        </section>
      </div>
    </div>
  );
}

function StageLabel({ n, title, note }: { n: string; title: string; note: string }) {
  return (
    <div style={{ display: "flex", alignItems: "baseline", gap: 10, marginBottom: 14 }}>
      <span style={{ fontFamily: "ui-monospace,Menlo,monospace", fontSize: 12, fontWeight: 700, color: "#e2452a", background: "rgba(255,107,74,0.1)", border: "1px solid rgba(255,107,74,0.2)", borderRadius: 6, padding: "2px 8px", whiteSpace: "nowrap" }}>{n}</span>
      <div>
        <p style={{ fontSize: 15.5, fontWeight: 750, letterSpacing: "-0.01em", margin: 0 }}>{title}</p>
        <p style={{ fontSize: 13, color: "#8b91a3", margin: "3px 0 0", lineHeight: 1.5, maxWidth: "62ch" }}>{note}</p>
      </div>
    </div>
  );
}

function SwitchBtn({ on, onClick, children }: { on: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      style={{
        appearance: "none", cursor: "pointer", border: "none", borderRadius: 7, padding: "6px 13px",
        fontSize: 12.5, fontWeight: 700, fontFamily: "inherit",
        background: on ? "#fff" : "transparent",
        color: on ? "#1a1d29" : "#8b91a3",
        boxShadow: on ? "0 1px 2px rgba(0,0,0,0.08)" : "none",
        transition: "background .15s, color .15s",
      }}
    >
      {children}
    </button>
  );
}
