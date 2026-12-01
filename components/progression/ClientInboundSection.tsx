"use client";

// "Read replies from this mailbox" — the companion to SenderDomainSection on a
// client's Branding tab. Sending from the agency's mailbox is set up above; this
// connects the SAME mailbox for READING, so buyer/seller replies that land in it
// get filed on the matching sale. A per-client connection is a normal Outlook/IMAP
// mailbox owned by the business owner but tagged with this agencyId, so its
// auto-filing is pinned to this one client (see the sync engine).
//
// Visual language: this is always rendered immediately beneath SenderDomainSection
// (Branding tab, and /dev/client-inbound-mailbox), so it reuses that card's own
// injected `.sds-*` classes for a byte-identical match — shell, panel, choice
// cards, buttons, pills, notes. A small `.cib-*` block below adds only the few
// extras unique to this card (the "how it works" list, the IMAP form rows).

import { useState, useEffect, useCallback } from "react";
import { EnvelopeSimple, GlobeSimple, Clock, Sparkle, ArrowBendUpLeft, LinkSimple, ShieldCheck } from "@/components/icons/ph";
import { useAgentToast } from "@/components/agent/AgentToaster";

export type InboundConnection = {
  provider: "outlook" | "imap";
  email: string;
  displayName: string | null;
  lastSyncedAt: string | null;
  needsReconnect: boolean;
  lastError: string | null;
};
export type InboundStatus = {
  outlookConfigured: boolean;
  mailbox: string | null;
  connection: InboundConnection | null;
};
type View = "loading" | "unset" | "imap-input" | "connected";

function relativeTime(iso: string | null): string {
  if (!iso) return "not yet";
  const then = new Date(iso).getTime();
  const mins = Math.max(0, Math.round((Date.now() - then) / 60000));
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins} minute${mins === 1 ? "" : "s"} ago`;
  const hrs = Math.round(mins / 60);
  if (hrs < 24) return `${hrs} hour${hrs === 1 ? "" : "s"} ago`;
  const days = Math.round(hrs / 24);
  return `${days} day${days === 1 ? "" : "s"} ago`;
}

function providerName(p: "outlook" | "imap"): string {
  return p === "outlook" ? "Microsoft" : "IMAP";
}

export function ClientInboundSection({
  base,
  subjectName,
  preview,
}: {
  base: string;
  subjectName?: string;
  // Dev-only: render a fixed state with no network fetch (see /dev/client-inbound-mailbox).
  preview?: { status: InboundStatus; view: View };
}) {
  const { toast } = useAgentToast();
  const [status, setStatus] = useState<InboundStatus | null>(preview?.status ?? null);
  const [view, setView] = useState<View>(preview?.view ?? "loading");
  const [chosen, setChosen] = useState<"outlook" | "imap" | null>("outlook");

  // IMAP form
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState(false);

  const restingView = useCallback((s: InboundStatus): View => (s.connection ? "connected" : "unset"), []);

  const refresh = useCallback(async () => {
    if (preview) return;
    try {
      const res = await fetch(base);
      if (!res.ok) { setStatus(null); setView("unset"); return; }
      const data: InboundStatus = await res.json();
      setStatus(data);
      setEmail(data.mailbox ?? "");
      setView(restingView(data));
    } catch {
      setView("unset");
    }
  }, [base, preview, restingView]);

  useEffect(() => { if (!preview) refresh(); }, [preview, refresh]);

  const mailbox = status?.mailbox ?? status?.connection?.email ?? null;
  const mailboxLabel = mailbox ?? "this mailbox";
  const outlookConfigured = status?.outlookConfigured ?? true;

  async function connectImap() {
    if (busy) return;
    if (!email.trim() || !password.trim()) { toast.error("Enter the mailbox address and an app password."); return; }
    if (!consent) { toast.error("Please confirm you have permission to connect this mailbox."); return; }
    setBusy(true);
    try {
      const res = await fetch(`${base}/imap`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ email: email.trim(), password, consent: true }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) { toast.error(data.error ?? "Couldn't connect that mailbox."); return; }
      toast.success("Mailbox connected.");
      setPassword("");
      await refresh();
    } finally {
      setBusy(false);
    }
  }

  async function disconnect() {
    if (busy) return;
    setBusy(true);
    try {
      const res = await fetch(`${base}/disconnect`, { method: "POST" });
      if (res.ok) { toast.success("Stopped reading this mailbox."); await refresh(); }
      else toast.error("Couldn't disconnect. Try again.");
    } finally {
      setBusy(false);
    }
  }

  function body() {
    switch (view) {
      case "loading":
        return <p className="sds-muted">Loading…</p>;

      case "connected": {
        const c = status?.connection;
        return (
          <>
            {c?.needsReconnect ? (
              <div className="cib-warn">
                <span className="cib-warn-ic">!</span>
                <span><b>Reconnect needed</b><span className="cib-warn-sub">The sign-in for {c.email} has expired. Reconnect the mailbox so replies keep being filed.</span></span>
              </div>
            ) : (
              <div className="sds-ok">
                <span className="sds-ok-ck">✓</span>
                <span><b>Mailbox connected</b><span className="sds-ok-sub">Replies received at {c?.email ?? mailboxLabel} are being filed against the relevant sale. Last checked: {relativeTime(c?.lastSyncedAt ?? null)}.</span></span>
              </div>
            )}
            <div className="sds-ap">
              <div className="sds-ap-h">Connected mailbox</div>
              <div className="sds-ap-mail">
                <span className="sds-avatar"><EnvelopeSimple size={18} weight="bold" /></span>
                <div className="sds-ap-id">
                  <span className="sds-ap-name">{subjectName || "This agency"}</span>
                  <div className="sds-ap-line">
                    <span className="sds-ap-lab">Email address</span>
                    <span className="sds-ap-addr">{c?.email ?? mailboxLabel}</span>
                    <span className={`sds-pill ${c?.needsReconnect ? "neutral" : "good"}`}>{c?.needsReconnect ? "Reconnect" : "Connected"}</span>
                  </div>
                </div>
              </div>
              <div className="sds-ap-reply">
                <ArrowBendUpLeft size={14} weight="bold" />
                <span>Connected via <b>{providerName(c?.provider ?? "outlook")}</b>. Checked for new replies every 15 minutes.</span>
              </div>
            </div>
            <div className="sds-row">
              {c?.needsReconnect && c.provider === "outlook" && (
                <button type="button" className="sds-btn" onClick={() => { window.location.href = `${base}/outlook`; }}>
                  Reconnect mailbox <span className="arr">→</span>
                </button>
              )}
              <button type="button" className="sds-btn-ghost" onClick={disconnect} disabled={busy}>Disconnect mailbox</button>
            </div>
          </>
        );
      }

      case "imap-input":
        return (
          <>
            <div className="sds-topbar">
              <button type="button" className="sds-back" onClick={() => setView("unset")}>← Back</button>
            </div>
            <h3 className="sds-h3">Connect {mailboxLabel}</h3>
            <p className="sds-body">
              Enter the mailbox&rsquo;s address and an <b>app password</b> (not the account&rsquo;s normal password). Most providers issue app passwords from their security settings. We connect read only.
            </p>
            <label className="sds-field" htmlFor="cib-email">Email address</label>
            <input id="cib-email" className="sds-input" type="email" autoComplete="off" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="name@agency.co.uk" />
            <label className="sds-field" htmlFor="cib-pass" style={{ marginTop: 14 }}>App password</label>
            <input id="cib-pass" className="sds-input" type="password" autoComplete="off" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="App password" />
            <label className="cib-consent">
              <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} />
              <span>I have permission to connect this mailbox and read its incoming mail.</span>
            </label>
            <div className="sds-row">
              <button type="button" className="sds-btn" onClick={connectImap} disabled={busy || !email.trim() || !password.trim() || !consent}>
                {busy ? "Connecting…" : "Connect mailbox"}
              </button>
              <button type="button" className="sds-link" onClick={() => setView("unset")}>Choose another provider</button>
            </div>
          </>
        );

      case "unset":
      default:
        return (
          <>
            <div className="sds-ap">
              <div className="sds-ap-h">How it works</div>
              <ul className="cib-points">
                <li><ShieldCheck size={15} weight="bold" /><span>We only read incoming replies. We never modify, move or delete emails from your inbox.</span></li>
                <li><EnvelopeSimple size={15} weight="bold" /><span>Replies from buyers and sellers are added to the relevant sale, keeping all correspondence in one place.</span></li>
                <li><ArrowBendUpLeft size={15} weight="bold" /><span>This connection is for reading emails only. Your sending settings are managed separately above.</span></li>
              </ul>
            </div>

            <h3 className="sds-h3">Who hosts this mailbox?</h3>
            <p className="sds-body">Choose your email provider to get connected. We&rsquo;ll check for new replies every 15 minutes.</p>

            {outlookConfigured && (
              <button type="button" className={`sds-opt ${chosen === "outlook" ? "on" : ""}`} onClick={() => setChosen("outlook")} aria-pressed={chosen === "outlook"}>
                <span className="sds-opt-radio">{chosen === "outlook" ? "✓" : ""}</span>
                <span className="sds-opt-top">
                  <EnvelopeSimple size={21} weight="bold" className="sds-opt-ic" />
                  <span className="sds-opt-ttl">Microsoft 365 or Outlook</span>
                  <span className="sds-rec sds-rec-top">Recommended</span>
                </span>
                <span className="sds-opt-sub">Connect {mailboxLabel} securely using its existing Microsoft account.</span>
                <span className="sds-opt-facts">
                  <span><Clock size={13} weight="bold" /> Around 2 minutes</span>
                  <span><Sparkle size={13} weight="bold" /> No password stored</span>
                  <span><ShieldCheck size={13} weight="bold" /> Secure Microsoft sign-in</span>
                </span>
                <span className="sds-rec sds-rec-below">Recommended</span>
              </button>
            )}

            <button type="button" className={`sds-opt ${chosen === "imap" ? "on" : ""}`} onClick={() => setChosen("imap")} aria-pressed={chosen === "imap"}>
              <span className="sds-opt-radio">{chosen === "imap" ? "✓" : ""}</span>
              <span className="sds-opt-top">
                <GlobeSimple size={21} weight="bold" className="sds-opt-ic" />
                <span className="sds-opt-ttl">Other email providers</span>
              </span>
              <span className="sds-opt-sub">Connect using your incoming mail server details and an app password. Compatible with Gmail, custom email hosting and most other providers.</span>
              <span className="sds-opt-facts">
                <span><Clock size={13} weight="bold" /> Around 5 minutes</span>
                <span><LinkSimple size={13} weight="bold" /> Mail server details required</span>
              </span>
            </button>

            <div className="sds-row sds-row-end">
              <button
                type="button"
                className="sds-btn"
                disabled={!chosen}
                onClick={() => {
                  if (chosen === "outlook") window.location.href = `${base}/outlook`;
                  else setView("imap-input");
                }}
              >
                {chosen === "imap" ? "Configure mailbox" : "Connect mailbox"} <span className="arr">→</span>
              </button>
            </div>

            <div className="sds-note">
              <span className="sds-note-ic">💡</span>
              <span>Each agency requires its own mailbox connection. Email sending is already configured for {subjectName || "this agency"}. Connecting their inbox ensures incoming replies are captured alongside outgoing correspondence.</span>
            </div>
          </>
        );
    }
  }

  const connected = view === "connected" && !status?.connection?.needsReconnect;
  const sub = connected
    ? `Replies received at ${mailboxLabel} are filed against the relevant sale.`
    : `Connect ${mailboxLabel} to capture replies from buyers and sellers and file them against the relevant sale.`;

  return (
    <div className="sds-shell">
      <div className="sds-shell-head">
        <h4 className="sds-shell-h">Read replies from this mailbox</h4>
        <p className="sds-shell-sub">{sub}</p>
      </div>
      <div className="sds-swap" key={view}>{body()}</div>
      <style>{`
        .cib-points { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 11px; }
        .cib-points li { display: flex; gap: 10px; align-items: flex-start; font-size: 13px; line-height: 1.5; color: var(--agent-text-secondary); }
        .cib-points svg { flex: none; margin-top: 1px; color: var(--agent-coral-deep, #E2452A); }
        .cib-consent { display: flex; gap: 9px; align-items: flex-start; margin-top: 14px; font-size: 13px; line-height: 1.45; color: var(--agent-text-secondary); cursor: pointer; }
        .cib-consent input { margin-top: 2px; flex: none; accent-color: var(--agent-coral, #FF6B4A); }
        .cib-warn { display: flex; align-items: center; gap: 11px; background: rgba(226,69,42,0.08); border: 1px solid rgba(226,69,42,0.22); border-radius: 13px; padding: 13px 15px; margin-bottom: 16px; }
        .cib-warn-ic { flex: none; width: 30px; height: 30px; border-radius: 50%; background: linear-gradient(180deg, #ff8a5c, #E2452A); color: #fff; display: grid; place-items: center; font-size: 16px; font-weight: 800; box-shadow: inset 0 1px 0 rgba(255,255,255,0.35); }
        .cib-warn b { font-size: 13.5px; color: var(--agent-text-primary); font-weight: 750; }
        .cib-warn-sub { display: block; font-size: 12.5px; color: var(--agent-text-secondary); margin-top: 1px; }
      `}</style>
    </div>
  );
}
