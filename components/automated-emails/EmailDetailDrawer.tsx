"use client";

// Right-side detail drawer for one automated email. Composes the canonical
// ui/Drawer (ARIA, Escape, focus, scroll-lock, mobile full-width, dark mode all
// free) and lays it out to the 2026-09 mock: a coral band with the automation
// title + a live status dot, a recipient block with the side-tinted contact
// avatar, an automation-details block (why + when), and a true-to-inbox email
// preview rendered from the email's own HTML in a sandboxed iframe.
//
// Queue rows (source "queue") load their full payload lazily via
// getEmailForPreview and can be edited/sent/cancelled when permitted. Solicitor
// rows (source "message") have no queue payload — the drawer shows their
// metadata and points to the file, where the full message lives on the timeline.

import { Button } from "@/components/arc/button/button";
import { StatusDot } from "@/components/ui/StatusDot";
import { RowSkeleton } from "@/app/dev/components/align/hub/states";
import { useEffect, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { Popover, PopoverMenuItem } from "@/components/ui/Popover";
import {
  PaperPlaneTilt,
  FileMagnifyingGlass,
  CalendarBlank,
  Clock,
  House,
  ArrowSquareOut,
  DotsThreeVertical,
  PencilSimple,
} from "@/components/icons/ph";
import { Drawer } from "@/components/ui/Drawer";
import { GlassDrawer } from "@/components/ui/GlassDrawer";
import { SheetBandHeader, SHEET_BAND_STYLE } from "@/components/ui/SheetHeader";
import { LinkArrow } from "@/components/ui/LinkArrow";
import { Pill } from "@/components/ui/Pill";
import { ContactAvatar } from "@/components/ui/Avatar";
import { asRole, roleLabel } from "@/components/ui/RoleIcon";
import { useAgentToast } from "@/components/agent/AgentToaster";
import { getEmailForPreview, updateEmailPayload, renderEmailPreview } from "@/app/actions/automation";
import { cancelPendingEmail, sendPendingEmailNow, movePendingEmail, getMessageForPreview } from "@/app/actions/automated-emails";
import { previewChaseEmailAction, rescheduleChaseThreadAction } from "@/app/actions/chase-timeline";
import { DateField } from "@/components/ui/DateField";
import { useShellFeedback } from "@/components/layout/futureglass/shell-feedback";
import { getFutureGlassEmailPreview, getFutureGlassForecastPreview } from "@/app/actions/future-glass-automated-emails";
import { previewSrcDoc } from "@/lib/email/preview-srcdoc";
import { deliveryStatusMeta } from "./deliveryStatus";
import type { EmailRow } from "@/lib/services/automated-emails-list";

export type PreviewData = {
  id: string; emailType: string; subject: string; text: string; html: string;
  recipientName: string; recipientEmail: string; recipientRole: string;
  scheduledFor: Date; sentAt: Date | null; errorAt: Date | null;
  editedAt: Date | null; editedByName: string | null;
  canEdit: boolean; transactionId: string;
  contextLabel: string | null; chaseNumber: number | null;
  canOpenInNewWindow: boolean;
};

// "5 Sept 2026 at 10:30" — date and time formatted separately so we can join
// them with "at" (Intl joins with a comma).
const dateFmt = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "Europe/London" });
const timeFmt = new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", hour12: false, timeZone: "Europe/London" });
const fmtWhen = (d: Date | null | undefined) => (d ? `${dateFmt.format(new Date(d))} at ${timeFmt.format(new Date(d))}` : "");

// "In 2 days" / "Tomorrow" / "Today" / "Yesterday" / "3 days ago".
function relativeWhen(d: Date | null | undefined): string {
  if (!d) return "";
  const days = Math.round((new Date(d).getTime() - Date.now()) / 86_400_000);
  if (days === 0) return "Today";
  if (days === 1) return "Tomorrow";
  if (days === -1) return "Yesterday";
  return days > 0 ? `In ${days} days` : `${-days} days ago`;
}

// Status-dot colour that reads on the coral band. Deliberately literal hex,
// not agent tokens: these are picked for contrast against the fixed coral
// band, which doesn't change with the theme (same rationale as the always-
// white email card below). Colour is never the only signal — the word
// ("Pending") always sits beside it.
const DOT_COLOR: Record<string, string> = {
  success: "#7EE0A6",
  info: "#B7D4FA",
  muted: "#F5C451",
  warning: "#F5C451",
  danger: "#FFC0B4",
};

const primaryBtn: React.CSSProperties = {
  padding: "9px 15px", borderRadius: 10, fontSize: 13, fontWeight: 600, border: "none", cursor: "pointer",
  display: "inline-flex", alignItems: "center", gap: 7,
};

function whyText(row: EmailRow): string {
  switch (row.emailType) {
    case "CLIENT_CHASE": return "A step has stayed outstanding, so we're nudging the client to move it along.";
    case "SOLICITOR_CHASE": return "A step the solicitor owns has stayed outstanding, so we're chasing their office.";
    case "MILESTONE_CONFIRMATION": return "A step was confirmed, so we're letting the client know where things stand.";
    case "EXCHANGE": return "Contracts have exchanged, so we're confirming it to everyone on the file.";
    case "COMPLETION": return "The sale has completed, so we're confirming it to everyone on the file.";
    case "CELEBRATION": return "Every sale in the chain has completed, so we're sharing the good news.";
    default: return "An automated update was triggered on this file.";
  }
}

function automationLabel(row: EmailRow): string {
  switch (row.emailType) {
    case "CLIENT_CHASE": return "Client chase";
    case "SOLICITOR_CHASE": return "Solicitor chase";
    case "MILESTONE_CONFIRMATION": return "Milestone update";
    case "EXCHANGE": return "Exchange confirmation";
    case "COMPLETION": return "Completion confirmation";
    case "CELEBRATION": return "Chain celebration";
    // Never surface a raw internal code — any unmapped type reads as plain
    // English (voice pass, upgrade phase 2).
    default: return "Automated email";
  }
}

// The human title on the coral band — the automation, framed by its state.
function headerTitle(row: EmailRow): string {
  const label = automationLabel(row);
  if (row.predictedTarget) return `Predicted ${label.toLowerCase()}`;
  if (row.status === "pending" || row.status === "upcoming") return `Scheduled ${label.toLowerCase()}`;
  return label;
}

// The word beside the "Sends" / "Sent" / "Failed" timing line.
function whenLabel(row: EmailRow): string {
  if (row.status === "sent") return "Sent";
  if (row.status === "errored") return "Failed";
  return "Sends";
}
function whenDate(row: EmailRow): Date | null {
  if (row.status === "sent") return row.sentAt;
  if (row.status === "errored") return row.errorAt;
  return row.scheduledFor;
}

export function EmailDetailDrawer({ row, onClose, onChanged, seedPreview = null, glass = false, workspacePreview = false, inlineInspection = false, navigation }: { row: EmailRow | null; onClose: () => void; onChanged?: () => void; seedPreview?: PreviewData | null; glass?: boolean; workspacePreview?: boolean; inlineInspection?: boolean; navigation?: { position: number; total: number; previous?: () => void; next?: () => void } }) {
  const { toast } = useAgentToast();
  const feedback = useShellFeedback();
  const [preview, setPreview] = useState<PreviewData | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [mode, setMode] = useState<"view" | "edit" | "move">("view");
  const [subject, setSubject] = useState("");
  const [text, setText] = useState("");
  const [moveDate, setMoveDate] = useState("");
  const [saving, startSaving] = useTransition();
  const [saveError, setSaveError] = useState<string | null>(null);
  // Live preview of the in-progress edit (branded shell, re-rendered server-side).
  const [liveHtml, setLiveHtml] = useState<string | null>(null);
  const [livePending, setLivePending] = useState(false);
  const [acting, startActing] = useTransition();

  const emailId = row?.id ?? null;
  const isQueue = row?.source === "queue" && row.status !== "upcoming";
  const isPending = !(workspacePreview && seedPreview) && row?.status === "pending" && row.source === "queue";
  // Moveable (upgrade phase 3): a queued send moves its own scheduled day; a
  // predicted chase moves via the chase hold (same action the chase page uses).
  const canMove = !(workspacePreview && seedPreview) && (isPending || !!row?.predictedTarget);
  const txId = row?.transactionId ?? "";
  const tomorrowISO = new Date(Date.now() + 86_400_000).toISOString().slice(0, 10);

  function doMove() {
    if (!row || !moveDate) return;
    startActing(async () => {
      if (row.predictedTarget) {
        const t = row.predictedTarget;
        const res = await rescheduleChaseThreadAction({
          transactionId: row.transactionId,
          target: t.kind === "client" ? { kind: "client", contactId: t.contactId } : { kind: "solicitor", side: t.side },
          milestoneCode: t.milestoneCode,
          dateISO: moveDate,
        });
        if (res.ok) { toast.success("Chase moved"); onChanged?.(); onClose(); }
        else toast.error(res.error);
      } else if (emailId) {
        const res = await movePendingEmail(emailId, moveDate);
        if (res.ok) { toast.success(res.message); onChanged?.(); onClose(); }
        else { toast.error(res.error); onChanged?.(); }
      }
    });
  }

  function doSendNow() {
    if (!emailId) return;
    startActing(async () => {
      const res = await sendPendingEmailNow(emailId);
      if (res.ok) { toast.success(res.message); onChanged?.(); onClose(); }
      else { toast.error(res.error); onChanged?.(); }
    });
  }
  function doCancel() {
    if (!emailId) return;
    startActing(async () => {
      const res = await cancelPendingEmail(emailId);
      if (res.ok) { toast.success(res.message); onChanged?.(); onClose(); }
      else { toast.error(res.error); onChanged?.(); }
    });
  }

  // Open the email's own HTML in a new tab, exactly as the inbox renders it.
  function openInNewWindow() {
    if (!preview?.html) return;
    const html = workspacePreview
      ? `<!doctype html><title>Email preview</title><iframe title="Email preview" sandbox="" referrerpolicy="no-referrer" style="position:fixed;inset:0;width:100%;height:100%;border:0" srcdoc="${preview.html.replaceAll("&", "&amp;").replaceAll('"', "&quot;").replaceAll("<", "&lt;")}"></iframe>`
      : preview.html;
    const blob = new Blob([html], { type: "text/html" });
    const url = URL.createObjectURL(blob);
    window.open(url, "_blank", "noopener,noreferrer");
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
  }

  // Load the payload on open. Queue rows → getEmailForPreview; solicitor
  // (message) rows → getMessageForPreview. Both return the same PreviewData
  // shape, so the preview card renders identically for either source.
  useEffect(() => {
    if (!row) return;
    setPreview(null); setLoadError(null); setMode("view"); setSaveError(null);
    // Seeded (e.g. /dev/sheets): render from injected data, skip the server.
    if (seedPreview) {
      setPreview(seedPreview); setSubject(seedPreview.subject); setText(seedPreview.text);
      return;
    }
    if (!emailId) return;
    // Predicted rows: compose the REAL email with the same engine the send
    // uses (previewChaseEmailAction — identical to the chase page's preview),
    // so what's shown is what will land (upgrade phase 2).
    const predicted = row.predictedTarget;
    const loader = predicted
      ? (workspacePreview ? getFutureGlassForecastPreview : previewChaseEmailAction)({
          transactionId: row.transactionId,
          target: predicted.kind === "client"
            ? { kind: "client", contactId: predicted.contactId }
            : { kind: "solicitor", side: predicted.side },
          milestoneCode: predicted.milestoneCode,
        }).then((res) =>
          res.ok
            ? {
                ok: true as const,
                data: {
                  id: row.id,
                  emailType: row.emailType,
                  subject: res.subject,
                  text: res.text,
                  html: res.html,
                  recipientName: res.recipientName,
                  recipientEmail: "",
                  recipientRole: res.recipientRole,
                  scheduledFor: row.scheduledFor ?? new Date(),
                  sentAt: null,
                  errorAt: null,
                  editedAt: null,
                  editedByName: null,
                  canEdit: false,
                  transactionId: row.transactionId,
                  contextLabel: null,
                  chaseNumber: row.chaseNumber ?? null,
                  canOpenInNewWindow: true,
                } satisfies PreviewData,
              }
            : { ok: false as const, error: res.error },
        )
      : isQueue
        ? (workspacePreview ? getFutureGlassEmailPreview(row.transactionId, "queue", emailId) : getEmailForPreview(emailId))
        : row.source === "message"
          ? (workspacePreview ? getFutureGlassEmailPreview(row.transactionId, "message", emailId) : getMessageForPreview(emailId))
          : null;
    if (!loader) return;
    let superseded = false;
    setLoading(true);
    loader
      .then((res) => {
        if (workspacePreview && superseded) return;
        if (res.ok) { setPreview(res.data as PreviewData); setSubject(res.data.subject); setText(res.data.text); }
        else setLoadError(res.error);
      })
      .catch(() => { if (!workspacePreview || !superseded) setLoadError("Couldn't load this email."); })
      .finally(() => { if (!workspacePreview || !superseded) setLoading(false); });
    return () => { superseded = true; };
  }, [row, emailId, isQueue, seedPreview, workspacePreview]);

  // While editing, re-render the branded email shell from the in-progress
  // subject/body (debounced) so the preview below the editor shows what will
  // actually send — branding, button and all. Same render path as the save, so
  // it can't drift from reality.
  useEffect(() => {
    if (mode !== "edit" || !emailId || !subject.trim() || !text.trim()) return;
    let cancelled = false;
    setLivePending(true);
    const t = setTimeout(async () => {
      const res = await renderEmailPreview(emailId, { subject, text });
      if (cancelled) return;
      if (res.ok) setLiveHtml(res.html);
      setLivePending(false);
    }, 450);
    return () => { cancelled = true; clearTimeout(t); };
  }, [subject, text, mode, emailId]);

  function handleSave() {
    if (!emailId) return;
    setSaveError(null);
    startSaving(async () => {
      const res = await updateEmailPayload(emailId, { subject, text });
      if (!res.ok) { setSaveError(res.error ?? "Couldn't update email."); return; }
      if (workspacePreview) {
        feedback.notify("Email updated");
        setPreview(null);
        setLoading(true);
        try {
          const fresh = await getFutureGlassEmailPreview(txId, "queue", emailId);
          if (fresh.ok) { setPreview(fresh.data as PreviewData); setSubject(fresh.data.subject); setText(fresh.data.text); }
          else setLoadError("The email was saved. Reopen it to load the updated preview.");
        } catch {
          setLoadError("The email was saved. Reopen it to load the updated preview.");
        } finally {
          setLoading(false);
          setMode("view");
          onChanged?.();
        }
        return;
      }
      toast.success("Email updated");
      // Reflect the saved edit in the preview right away so what's on screen
      // matches what will send. Optimistic subject/text first, then re-fetch to
      // pick up the rebuilt HTML the server generated from the edited body.
      setPreview((prev) => (prev ? { ...prev, subject, text } : prev));
      const fresh = await getEmailForPreview(emailId);
      if (fresh.ok) { setPreview(fresh.data as PreviewData); setSubject(fresh.data.subject); setText(fresh.data.text); }
      setMode("view");
      onChanged?.();
    });
  }

  if (!row) return null;
  const statusMeta = deliveryStatusMeta(row.deliveryStatus);
  const role = asRole(row.recipientRole);
  const canEdit = !(workspacePreview && seedPreview) && (preview?.canEdit ?? false);
  const email = preview?.recipientEmail ?? "";

  // The status line that sits under the title — a coloured dot beside the word.
  // Shared by both shells (on the coral SheetBand it reads light; in the
  // GlassDrawer header it rides the frosted surface).
  const headerStatusLine = workspacePreview ? <StatusDot tone={statusMeta.tone} label={row.status === "upcoming" ? "Estimated" : statusMeta.label} /> : (
    <span style={{ display: "inline-flex", alignItems: "center", gap: 7 }}>
      <span style={{ width: 7, height: 7, borderRadius: 999, background: DOT_COLOR[statusMeta.tone] ?? "#F5C451", flexShrink: 0 }} aria-hidden />
      {workspacePreview && row.status === "upcoming" ? "Estimated" : row.predictedTarget ? "Predicted" : statusMeta.label}
    </span>
  );

  // view/edit/move all live in this one body + footer; shared verbatim across
  // the legacy Drawer and the forward GlassDrawer so the migration is a pure
  // shell swap with no behavioural change.
  const footerStyle = (
    <style>{`
      .email-detail-outline-btn:hover:not(:disabled) { background: var(--agent-surface-glass) !important; border-color: var(--agent-text-muted) !important; }
      .email-detail-outline-btn:disabled { opacity: 0.55; cursor: default; }
    `}</style>
  );

  const body = (
    <>
      {/* Recipient */}
        <Eyebrow>Recipient</Eyebrow>
        <div style={{ display: "flex", alignItems: "flex-start", gap: 12 }}>
          <ContactAvatar contact={{ name: row.recipientName, roleType: row.recipientRole }} identityRole={workspacePreview ? row.recipientRole === "vendor" ? "seller" : row.recipientRole === "purchaser" ? "buyer" : row.recipientRole === "solicitor" ? "solicitor" : row.recipientRole === "broker" ? "broker" : "other" : undefined} size={44} />
          <div style={{ minWidth: 0 }}>
            <p style={{ margin: 0, fontSize: 15, fontWeight: 600, color: "var(--agent-text-primary)" }}>{row.recipientName}</p>
            <p style={{ margin: "2px 0 0", fontSize: 13, color: "var(--agent-text-secondary)" }}>
              {role ? roleLabel(role) : ""}{role && email ? " · " : ""}{email}
            </p>
            <p style={{ margin: "6px 0 0", fontSize: 13, color: "var(--agent-text-secondary)", display: "inline-flex", alignItems: "center", gap: 7 }}>
              <House size={15} weight="regular" style={{ flexShrink: 0, color: "var(--agent-text-muted)" }} aria-hidden />
              {row.transactionAddress}
            </p>
          </div>
        </div>

        <Divider />

        {/* Automation details */}
        <Eyebrow>Automation details</Eyebrow>
        <div style={{ display: "flex", alignItems: "flex-start", gap: 13 }}>
          <FileMagnifyingGlass size={32} weight="regular" style={{ flexShrink: 0, marginTop: 1, color: "var(--agent-text-secondary)" }} aria-hidden />
          <div style={{ minWidth: 0, flex: 1 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
              <span style={{ fontSize: 15, fontWeight: 600, color: "var(--agent-text-primary)" }}>{preview?.contextLabel ?? automationLabel(row)}</span>
              {(row.chaseNumber ?? preview?.chaseNumber) ? <Pill tone="default" size="md">Chase {row.chaseNumber ?? preview?.chaseNumber}{workspacePreview ? (row.chaseMax ? ` of ${row.chaseMax}` : "") : " of 2"}</Pill> : null}
            </div>
            <p style={{ margin: "5px 0 0", fontSize: 13, color: "var(--agent-text-secondary)", lineHeight: 1.5 }}>{whyText(row)}</p>
            <div style={{ display: "flex", gap: 20, flexWrap: "wrap", marginTop: 12 }}>
              <span style={{ fontSize: 13, color: "var(--agent-text-secondary)", display: "inline-flex", alignItems: "center", gap: 7 }}>
                <CalendarBlank size={16} weight="regular" style={{ color: "var(--agent-text-muted)", flexShrink: 0 }} aria-hidden />
                {workspacePreview && row.status === "pending" ? "Scheduled for" : workspacePreview && row.status === "upcoming" ? "Estimated date" : whenLabel(row)} {fmtWhen(whenDate(row))}
              </span>
              {!workspacePreview && relativeWhen(whenDate(row)) && (
                <span style={{ fontSize: 13, color: "var(--agent-text-secondary)", display: "inline-flex", alignItems: "center", gap: 7 }}>
                  <Clock size={16} weight="regular" style={{ color: "var(--agent-text-muted)", flexShrink: 0 }} aria-hidden />
                  {relativeWhen(whenDate(row))}
                </span>
              )}
            </div>
            {row.status === "errored" && row.errorMessage && (
              <p style={{ margin: "10px 0 0", fontSize: 13, color: "var(--agent-danger)" }}>{row.errorMessage}</p>
            )}
          </div>
        </div>

        <Divider />

        {/* Email preview / edit — same card for queue (client) + message
            (solicitor) rows. Falls back to a timeline pointer only when a
            message genuinely has no recorded body to show. */}
        {(preview || loading || (loadError && (workspacePreview || row.source !== "message"))) ? (
          <>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, marginBottom: 10 }}>
              <Eyebrow noMargin>{workspacePreview ? row.status === "upcoming" ? "Current effective preview" : row.status === "pending" ? "Stored queue payload" : "Recorded email content" : "Email preview"}</Eyebrow>
              {mode === "view" && preview?.canOpenInNewWindow && preview?.html && (
                <button
                  type="button"
                  onClick={openInNewWindow}
                  className={workspacePreview ? "hw-quiet" : "agent-link"} data-t={workspacePreview ? "coral" : undefined}
                  style={{ fontSize: 12, fontWeight: 600, display: "inline-flex", alignItems: "center", gap: 6 }}
                >
                  Preview in new window <ArrowSquareOut size={14} weight="bold" />
                </button>
              )}
            </div>

            {loading && (workspacePreview ? <div aria-busy="true" aria-label="Loading email"><RowSkeleton rows={2} /></div> : <p style={{ fontSize: 13, color: "var(--agent-text-muted)", fontStyle: "italic", margin: 0 }}>Loading…</p>)}
            {loadError && <p style={{ fontSize: 13, color: "var(--agent-danger)", margin: 0 }}>{loadError}</p>}

            {preview && (!workspacePreview || preview.id === row.id) && (
              /* One white card, To/Subject chrome on top, the email (or its
                 editable body) below. Same card in view + edit so editing never
                 collapses the layout — only the fields swap. Text is explicit
                 hex, not agent tokens, because the card is always white in both
                 themes (an email is white) so tokens would vanish in dark mode. */
              <div style={{ border: "1px solid var(--agent-border-strong)", borderRadius: 14, overflow: "hidden", background: workspacePreview ? "var(--agent-surface-elevated)" : "#fff" }}>
                <div style={{ padding: "14px 18px", display: "flex", flexDirection: "column", gap: 7 }}>
                  <MetaRow label="To" futureGlass={workspacePreview}>
                    <span style={{ color: workspacePreview ? "var(--agent-text-primary)" : "#1f2937" }}>{preview.recipientName}{preview.recipientEmail ? <> &lt;{preview.recipientEmail}&gt;</> : null}</span>
                  </MetaRow>
                  <MetaRow label="Subject" futureGlass={workspacePreview}>
                    {mode === "edit" ? (
                      <input
                        value={subject}
                        onChange={(e) => setSubject(e.target.value)}
                        disabled={saving}
                        aria-label="Subject"
                        className={workspacePreview ? "agent-input" : "email-detail-subject-input"}
                        style={workspacePreview ? { width: "100%" } : { width: "100%", fontSize: 14, fontWeight: 600, color: "#111827", background: "#fff", border: "1px solid #d1d5db", borderRadius: 7, padding: "6px 9px", fontFamily: "inherit" }}
                      />
                    ) : (
                      <span style={{ color: workspacePreview ? "var(--agent-text-primary)" : "#111827", fontWeight: 600 }}>{preview.subject}</span>
                    )}
                  </MetaRow>
                </div>
                <div style={{ height: 1, background: workspacePreview ? "var(--agent-border-subtle)" : "#e5e7eb" }} aria-hidden />
                {mode === "view" ? (
                  <iframe
                    title="Email preview"
                    srcDoc={previewSrcDoc(preview.html)}
                    sandbox=""
                    style={{ width: "100%", minHeight: 380, border: "none", background: "#fff", display: "block" }}
                  />
                ) : (
                  <textarea
                    value={text}
                    onChange={(e) => setText(e.target.value)}
                    disabled={saving}
                    aria-label="Body"
                    className={workspacePreview ? "agent-input" : undefined}
                    style={workspacePreview ? { width: "100%", minHeight: 220, resize: "vertical" } : { width: "100%", minHeight: 220, border: "none", outline: "none", background: "#fff", color: "#1f2937", fontSize: 15, lineHeight: 1.65, fontFamily: "inherit", padding: "20px", resize: "vertical", boxSizing: "border-box" }}
                  />
                )}
                {mode === "edit" && saveError && (
                  <p style={{ margin: 0, padding: "0 20px 14px", fontSize: 12, color: "var(--agent-danger)" }}>{saveError}</p>
                )}
              </div>
            )}

            {mode === "edit" && preview && (
              <div style={{ marginTop: 14 }}>
                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 8 }}>
                  <Eyebrow noMargin>Live preview</Eyebrow>
                  <span style={{ fontSize: 11, color: "var(--agent-text-muted)", fontStyle: "italic", visibility: livePending ? "visible" : "hidden" }}>Updating…</span>
                </div>
                <div style={{ border: "1px solid var(--agent-border-strong)", borderRadius: 14, overflow: "hidden", background: "#fff" }}>
                  {liveHtml ? (
                    <iframe
                      title="Live email preview"
                      srcDoc={previewSrcDoc(liveHtml)}
                      sandbox=""
                      style={{ width: "100%", minHeight: 420, border: "none", background: "#fff", display: "block" }}
                    />
                  ) : (
                    <p style={{ margin: 0, padding: 20, fontSize: 13, color: "var(--agent-text-muted)", fontStyle: "italic" }}>Start typing to see the preview.</p>
                  )}
                </div>
                <p style={{ margin: "8px 0 0", fontSize: 11, color: "var(--agent-text-muted)" }}>
                  This is the branded email as it will send, with your edits wrapped in the agency header and portal button.
                </p>
              </div>
            )}

            {preview?.editedAt && mode === "view" && (
              <p style={{ margin: "8px 0 0", fontSize: 11, color: "var(--agent-text-muted)" }}>
                Edited {fmtWhen(preview.editedAt)}{preview.editedByName ? ` by ${preview.editedByName}` : ""}
              </p>
            )}
          </>
        ) : row.source === "message" ? (
          <>
            <Eyebrow>Message</Eyebrow>
            <p style={{ margin: 0, fontSize: 13, color: "var(--agent-text-secondary)", lineHeight: 1.5 }}>
              The full message is on the file timeline. Open the file to read it.
            </p>
          </>
        ) : null}
    </>
  );

  const Action = workspacePreview ? Button : "button";
  const footerInner = (
    <div className={workspacePreview ? "fg-workspace-content" : undefined} style={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: workspacePreview ? "wrap" : undefined, gap: 8, width: "100%" }}>
          <Link href={`/agent/transactions/${txId}`} className={workspacePreview ? "hw-quiet" : "agent-link agent-link-muted"} data-t={workspacePreview ? "coral" : undefined} style={{ fontSize: 12, display: "inline-flex", alignItems: "center", gap: 5 }}>
            View file <LinkArrow />
          </Link>

          {mode === "view" && (
            <span style={{ display: "inline-flex", gap: 8, alignItems: "center" }}>
              {isPending && (
                <UpwardMenu futureGlass={workspacePreview}
                  items={[{ label: "Cancel send", danger: true, onClick: doCancel, disabled: acting }]}
                />
              )}
              {canMove && (
                <Action
                  onClick={() => { setMoveDate(""); setMode("move"); }}
                  disabled={acting}
                  variant={workspacePreview ? "secondary" : undefined} size={workspacePreview ? "sm" : undefined} className={workspacePreview ? undefined : "email-detail-outline-btn"}
                  style={workspacePreview ? undefined : { ...primaryBtn, background: "var(--agent-surface-elevated)", color: "var(--agent-text-primary)", border: "0.5px solid var(--agent-border-strong)" }}
                >
                  <CalendarBlank size={14} weight="bold" /> Move
                </Action>
              )}
              {isQueue && canEdit && (
                <Action
                  onClick={() => { setLiveHtml(preview?.html ?? null); setMode("edit"); }}
                  disabled={acting}
                  variant={workspacePreview ? "secondary" : undefined} size={workspacePreview ? "sm" : undefined} className={workspacePreview ? undefined : "email-detail-outline-btn"}
                  style={workspacePreview ? undefined : { ...primaryBtn, background: "var(--agent-surface-elevated)", color: "var(--agent-text-primary)", border: "0.5px solid var(--agent-border-strong)" }}
                >
                  <PencilSimple size={14} weight="bold" /> Edit email
                </Action>
              )}
              {isPending && (
                <Action onClick={doSendNow} variant={workspacePreview ? "primary" : undefined} size={workspacePreview ? "sm" : undefined} className={workspacePreview ? undefined : "agent-btn-color-primary"} style={workspacePreview ? undefined : primaryBtn} disabled={acting}>
                  <PaperPlaneTilt size={14} weight="fill" /> {acting ? "Sending…" : "Send now"}
                </Action>
              )}
            </span>
          )}

          {/* Move: pick the day it should send instead. A queued send moves its
              own schedule; a predicted chase writes the lane's hold, so it
              genuinely moves (same mechanics as the chase page). */}
          {mode === "move" && (
            <span style={{ display: "inline-flex", gap: 8, alignItems: "center", flexWrap: "wrap", justifyContent: "flex-end" }}>
              <span style={{ fontSize: 12, color: "var(--agent-text-muted)" }}>Sends in the morning run on the day you pick.</span>
              <DateField
                value={moveDate}
                min={tomorrowISO}
                onChange={(e) => setMoveDate(e.target.value)}
                className="agent-input agent-input-sm"
                style={{ fontSize: 12, width: 150 }}
              />
              <Action onClick={() => setMode("view")} variant={workspacePreview ? "secondary" : undefined} size={workspacePreview ? "sm" : undefined} className={workspacePreview ? undefined : "email-detail-outline-btn"} style={workspacePreview ? undefined : { ...primaryBtn, background: "var(--agent-surface-elevated)", color: "var(--agent-text-primary)", border: "0.5px solid var(--agent-border-strong)" }} disabled={acting}>Cancel</Action>
              <Action onClick={doMove} variant={workspacePreview ? "primary" : undefined} size={workspacePreview ? "sm" : undefined} className={workspacePreview ? undefined : "agent-btn-color-primary"} style={workspacePreview ? undefined : primaryBtn} disabled={acting || !moveDate}>
                {acting ? "Moving…" : "Move"}
              </Action>
            </span>
          )}

          {isQueue && mode === "edit" && (
            <span style={{ display: "inline-flex", gap: 8, alignItems: "center" }}>
              <Action onClick={() => { setMode("view"); setSubject(preview?.subject ?? ""); setText(preview?.text ?? ""); setSaveError(null); }} variant={workspacePreview ? "secondary" : undefined} size={workspacePreview ? "sm" : undefined} className={workspacePreview ? undefined : "email-detail-outline-btn"} style={workspacePreview ? undefined : { ...primaryBtn, background: "var(--agent-surface-elevated)", color: "var(--agent-text-primary)", border: "0.5px solid var(--agent-border-strong)" }} disabled={saving}>Cancel</Action>
              <Action onClick={handleSave} variant={workspacePreview ? "primary" : undefined} size={workspacePreview ? "sm" : undefined} className={workspacePreview ? undefined : "agent-btn-color-primary"} style={workspacePreview ? undefined : primaryBtn} disabled={saving || !subject.trim() || !text.trim()}>{saving ? "Saving…" : "Save"}</Action>
            </span>
          )}
    </div>
  );

  // Forward GlassDrawer surface (critique #271). Width preserved at 560 (was
  // size="xl"); the coral SheetBand + status dot become the frosted header
  // title + subtitle; the PaperPlaneTilt header icon is dropped (no icon slot).
  // Body + footer are shared verbatim with the legacy shell.
  const inspectionNavigation = mode === "view" && navigation && <div className="fgae-preview-nav" aria-label="Email preview navigation" role="group">
          <button type="button" className="hw-quiet" data-t="coral" onClick={navigation.previous} disabled={!navigation.previous}>Previous</button>
          <span>{navigation.position} of {navigation.total}</span>
          <button type="button" className="hw-quiet" data-t="coral" onClick={navigation.next} disabled={!navigation.next}>Next</button>
        </div>;
  if (inlineInspection) return <aside className="fg-surface fgae-panel fgae-inspection" data-fg-form="" aria-label="Email inspection">
    <header className="fgae-section-head"><h2>{headerTitle(row)}</h2>
      <button type="button" className="hw-quiet" onClick={onClose}>Close inspection</button>
    </header>
    {headerStatusLine}
    {inspectionNavigation}
    {body}
    {footerInner}
    {footerStyle}
  </aside>;

  if (glass) {
    return (
      <GlassDrawer
        open={!!row}
        mode="side"
        futureGlassForm={workspacePreview}
        width={560}
        zLayer="escalated"
        onClose={onClose}
        title={headerTitle(row)}
        subtitle={headerStatusLine}
        footer={<>{footerInner}{footerStyle}</>}
      >
        {inspectionNavigation}
        {workspacePreview ? <div className="fg-workspace-content">{body}</div> : body}
      </GlassDrawer>
    );
  }

  return (
    // zLayer="escalated": must clear the fixed agent topbar (z-index 101) —
    // same precedent as EmailSettingsDrawer, per the DESIGN_TOKENS.md
    // escalation rule (Raised tier: above a page-level overlay).
    <Drawer open={!!row} onClose={onClose} ariaLabel={`Email detail: ${row.subject}`} size="xl" closeTone="onDark" zLayer="escalated">
      <Drawer.Header style={SHEET_BAND_STYLE}>
        <div style={{ display: "flex", alignItems: "center", gap: 14, minWidth: 0 }}>
          <PaperPlaneTilt size={26} weight="regular" style={{ flexShrink: 0, color: "var(--agent-text-on-coral, #fff)" }} aria-hidden />
          <div style={{ minWidth: 0 }}>
            <p style={{ margin: 0, fontSize: 17, fontWeight: 600, color: "var(--agent-text-on-coral, #fff)", lineHeight: 1.25 }}>
              {headerTitle(row)}
            </p>
            <p style={{ margin: "4px 0 0", fontSize: 12.5, color: "rgba(255,255,255,0.9)" }}>
              {headerStatusLine}
            </p>
          </div>
        </div>
      </Drawer.Header>

      <Drawer.Body>{body}</Drawer.Body>

      <Drawer.Footer>{footerInner}</Drawer.Footer>

      {footerStyle}
    </Drawer>
  );
}

// Small overflow menu that opens UPWARD (it lives in the drawer footer). Theme
// aware via agent tokens; click-outside + Escape dismiss.
function UpwardMenu({ items, futureGlass }: { futureGlass?: boolean; items: { label: string; onClick: () => void; danger?: boolean; disabled?: boolean }[] }) {
  if (items.length === 0) return null;
  return (
    <div style={{ flexShrink: 0 }}>
      <Popover neutral={futureGlass}
        preset="menu"
        placement="top-end"
        width={168}
        zIndex={1600}
        trigger={
          <button
            type="button"
            aria-haspopup="menu"
            aria-label="More actions"
            className={futureGlass ? "fg-icon-secondary" : "email-detail-menu-btn"}
            style={futureGlass ? undefined : {
              display: "inline-flex", alignItems: "center", justifyContent: "center",
              width: 38, height: 38, borderRadius: 10,
              background: "var(--agent-surface-elevated)",
              border: "0.5px solid var(--agent-border-strong)", color: "var(--agent-text-secondary)", cursor: "pointer",
              transition: "background 120ms, border-color 120ms",
            }}
          >
            <DotsThreeVertical size={20} weight="bold" />
          </button>
        }
      >
        {(close) => items.map((it) => (
          <PopoverMenuItem
            key={it.label}
            tone={it.danger ? "danger" : "default"}
            disabled={it.disabled}
            onClick={() => { close(); it.onClick(); }}
          >
            {it.label}
          </PopoverMenuItem>
        ))}
      </Popover>
      <style>{`
        .email-detail-menu-btn:hover { background: var(--agent-surface-glass); border-color: var(--agent-text-muted); }
      `}</style>
    </div>
  );
}

function Eyebrow({ children, noMargin = false }: { children: React.ReactNode; noMargin?: boolean }) {
  return <p className="agent-eyebrow" style={{ margin: noMargin ? 0 : "0 0 10px", textTransform: "none", letterSpacing: "normal" }}>{children}</p>;
}

function Divider() {
  return <div style={{ height: 1, background: "var(--agent-border-strong)", margin: "18px 0" }} aria-hidden />;
}

function MetaRow({ label, children, futureGlass }: { label: string; futureGlass?: boolean; children: React.ReactNode }) {
  return (
    <div style={{ display: "flex", gap: 12, fontSize: 13, lineHeight: 1.4 }}>
      <span style={{ width: 58, flexShrink: 0, color: futureGlass ? "var(--agent-text-secondary)" : "#6b7280" }}>{label}</span>
      <span style={{ flex: 1, minWidth: 0, wordBreak: "break-word" }}>{children}</span>
    </div>
  );
}
