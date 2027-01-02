"use client";
// components/contacts/ContactsSection.tsx
//
// Premium SaaS-style contacts card. Rewritten 2026-07-08 from the previous
// grid/list dual layout. Every card is a full-width row with:
//   - Left column: avatar + identity + contact details
//   - Right column: Call / WhatsApp / Email actions + Portal status card
//   - Kebab overflow (Edit / Delete) top-right
//
// Vendors always render before purchasers; other roles fall to the bottom.
//
// Portal card states (truthful, resilience audit PR 7 — the label reflects what
// actually happened, not just "does a link exist"). A copy-link button sits to
// the right of the invite/resend action in EVERY state, so the agent can always
// share the portal link manually (and has a fallback if an invite can't send):
//   - ready_to_invite: grey dot,  "Ready to invite",   CTA: Send invite + copy-link
//   - invited:         amber dot, "Invite sent",       CTA: Resend invite + copy-link
//   - link_ready:      grey dot,  "Portal link ready", CTA: copy-link (no email on file)
//   - active:          green dot, "Active",            CTA: copy-link + last viewed relative
//
// Opted-out contacts (Contact.unsubscribedAt) show a small "Opted out"
// pill next to the email row. Email button stays functional so the agent
// can still send a manual one-off if needed.
//
// Delete goes through a confirmation modal (Modal primitive) rather than
// firing immediately.
//
// Mobile breakpoint: the right column drops below the left column below
// the medium breakpoint (~720px). The Portal card stays inside the row
// on both breakpoints so the visual grouping is preserved.

import { useState, useTransition, useCallback, useEffect, useRef } from "react";
import { usePeopleOpenIntent } from "@/lib/transaction/people-open-intent";
import { createPortal } from "react-dom";
import { CONTACT_ROLES, titleCaseKeepAcronyms, normalizePhone } from "@/lib/utils";
import { Popover, PopoverMenuItem, Tooltip } from "@/components/ui/Popover";
import { useAgentToast } from "@/components/agent/AgentToaster";
import { createContactAction, updateContactAction, deleteContactAction, generatePortalTokenAction, reissuePortalTokenAction } from "@/app/actions/contacts";
import { looksLikeBusiness } from "@/lib/contacts/business";
import { EmptyState } from "@/components/ui/EmptyState";
import { CommsButton } from "@/components/ui/CommsButton";
import { roleLabel, asRole } from "@/components/ui/RoleIcon";
import { Pill } from "@/components/ui/Pill";
import { Modal } from "@/components/ui/Modal";
import { GlassDrawer } from "@/components/ui/GlassDrawer";
import { SheetBandHeader, SHEET_BAND_STYLE } from "@/components/ui/SheetHeader";
import { Envelope, ArrowSquareOut, ArrowsClockwise, Phone, Sparkle, ChatCircleText, EnvelopeSimple, DotsThreeVertical, PencilSimple, Trash, GlobeSimple, ClipboardText } from "@/components/icons/ph";
import { ComposeEmailButton } from "@/components/compose/ComposeEmailButton";
import { ComposeEmailModal } from "@/components/compose/ComposeEmailModal";
import { useRouter } from "next/navigation";
import { IntroCallDrawer } from "@/components/transaction/IntroCallDrawer";
import { AppointmentContactAction, AppointmentContactDate } from "@/components/appointments/Appointment";
import { useDirectBooking } from "@/components/appointments/DirectBooking";
import { getIntroCallDataAction, type IntroCallData } from "@/app/actions/intro-call";
import { logPortalLinkCopiedAction } from "@/app/actions/comms";
import { copyToClipboard } from "@/lib/utils/clipboard";
import type { ContactRole } from "@prisma/client";
import { LastContactedPill } from "./LastContactedPill";
import { GlassCard } from "@/components/glass/GlassCard";
import { ContactAvatar } from "@/components/ui/Avatar";
import { LabelInput } from "@/components/ui/LabelInput";
import { DropdownMenu } from "@/components/arc/dropdown-menu/dropdown-menu";
import "@/components/arc/dropdown-menu/scope.css";

function whatsappHref(phone: string): string {
  let digits = phone.replace(/[\s\-().+]/g, "");
  if (digits.startsWith("07")) digits = "44" + digits.slice(1);
  else if (digits.startsWith("0")) digits = "44" + digits.slice(1);
  return `whatsapp://send?phone=${digits}`;
}

const TITLE_RE = /^(dr|mr|mrs|miss|ms|prof|rev|sir|lady|lord|mx)\.?\s+/i;

function emailHref(email: string, roleType: string, address: string): string {
  const isVendor = roleType === "vendor";
  const subject = isVendor
    ? `The Sale of ${address} - Your Sale Progression`
    : `The Purchase of ${address} - Your Sale Progression`;
  return `mailto:${email}?subject=${encodeURIComponent(subject)}`;
}

type Contact = {
  id: string;
  name: string;
  phone: string | null;
  email: string | null;
  roleType: string;
  portalToken: string | null;
  createdAt: Date;
  lastVisitedPortalAt?: Date | null;
  unsubscribedAt?: Date | null;
  // Note B: a helper is someone on a side who isn't the actual client. They're
  // never named in confirmations; portalEligible controls their portal/emails.
  isPrincipal?: boolean;
  portalEligible?: boolean;
  // Business/company client: companyName is the party, name the contact person
  // (critique 2026-10-05).
  isBusiness?: boolean;
  companyName?: string | null;
};

function fmtRelative(date: Date): string {
  const diff = Date.now() - new Date(date).getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days === 1) return "yesterday";
  if (days < 7) return `${days}d ago`;
  return new Date(date).toLocaleDateString("en-GB", { day: "numeric", month: "short" });
}

const EMPTY_FORM = {
  name:     "",
  roleType: "vendor" as ContactRole,
  email:    "",
  phone:    "",
  isHelper:   false,
  givePortal: false,
  // Business/company client (critique 2026-10-05): when the name looks like a
  // company we quietly ask for a contact person. contactPerson is who we'll
  // address; bizDismissed lets the agent wave off a false positive.
  contactPerson: "",
  bizDismissed:  false,
};

const INPUT = "agent-input";
const SELECT = "agent-input pr-8";

// Rolling-7-day chase-email thresholds, unchanged from previous impl.
const AUTO_EMAIL_AMBER_AT = 3;
const AUTO_EMAIL_RED_AT = 5;

function autoEmailTone(count: number): { bg: string; fg: string } | null {
  if (count <= 0) return null;
  if (count >= AUTO_EMAIL_RED_AT) return { bg: "rgba(var(--agent-danger-rgb), 0.10)", fg: "var(--agent-danger)" };
  if (count >= AUTO_EMAIL_AMBER_AT) return { bg: "rgba(var(--agent-warning-rgb), 0.10)", fg: "var(--agent-warning)" };
  return { bg: "rgba(15,23,42,0.06)", fg: "var(--agent-text-muted)" };
}

// Role -> canonical Pill tone. Vendor = seller-blue, purchaser = buyer-green,
// matching the side-tinted avatars (Avatar.tsx SIDE_STYLES). Everyone else
// stays quiet. (Kept in sync with SolicitorSection so both cards read alike.)
// Side colour for the role eyebrow that sits above a contact's name — seller
// blue, buyer green, everything else muted.
function roleTint(r: string): string {
  return r === "vendor" ? "var(--agent-info)" : r === "purchaser" ? "var(--agent-success)" : "var(--agent-text-muted)";
}

// ── Portal state resolver ──────────────────────────────────────────────
// Three visible states + a "no portal at all" case for non-vendor/purchaser
// roles (solicitors, brokers etc.). Consumers read this once per row.
// Truthful portal states (resilience audit PR 7). Previously "invited" was
// returned for any contact with a token (always minted at creation), so every
// client read "Invite sent" from birth. Now the state reflects what actually
// happened:
//   active          - they've opened their portal (lastVisitedPortalAt)
//   invited          - a portal-link email has genuinely gone to them
//   ready_to_invite  - they have an email, but nothing has been sent yet
//   link_ready       - no email on file, so we can't email them (share manually)
type PortalState = "none" | "ready_to_invite" | "link_ready" | "invited" | "active";

function resolvePortalState(contact: Contact, lastViewed: Date | undefined, linkSent: boolean): PortalState {
  const role = asRole(contact.roleType);
  if (role !== "vendor" && role !== "purchaser") return "none";
  // Note B: a helper without portal access (isPrincipal false, not opted in)
  // has a token minted at creation but no portal/emails — hide the portal card.
  if (contact.isPrincipal === false && contact.portalEligible === false) return "none";
  if (lastViewed) return "active";              // they've opened it
  if (linkSent) return "invited";               // a link email actually went out
  if (contact.email) return "ready_to_invite";  // can be invited, nothing sent yet
  return "link_ready";                          // no email; link exists to share manually
}

// ── Communication action button ────────────────────────────────────────
// CommsButton now lives in components/ui/CommsButton.tsx (shared with the
// Solicitors card so both lay out identically). 2026-08-10.

// ── Portal status card ─────────────────────────────────────────────────
function PortalStatusCard({
  state,
  lastViewed,
  hasEmail,
  onSendInvite,
  onSetupToken,
  onCopyLink,
  inviting,
  inviteSent,
  generatingToken,
  copied,
  onReissue,
  reissuing,
  canReissue,
}: {
  state: PortalState;
  lastViewed: Date | undefined;
  hasEmail: boolean;
  onSendInvite: () => void;
  onSetupToken: () => void;
  onCopyLink: () => void;
  inviting: boolean;
  inviteSent: boolean;
  generatingToken: boolean;
  copied: boolean;
  onReissue: () => void;
  reissuing: boolean;
  canReissue: boolean;
}) {
  if (state === "none") return null;

  const dot = state === "active" ? "#16a34a" : state === "invited" ? "#d97706" : "#94a3b8";
  const statusLabel = state === "active"
    ? "Active"
    : state === "invited"
      ? "Invite sent"
      : state === "ready_to_invite"
        ? "Ready to invite"
        : "Portal link ready";
  const subLabel = state === "active" && lastViewed ? `Last viewed ${fmtRelative(lastViewed)}` : null;

  return (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        gap: 12,
        padding: "10px 12px",
        borderRadius: 10,
        border: "0.5px solid var(--agent-border-default)",
        background: "var(--agent-surface-nested-strong)",
        flex: 1,
        minWidth: 0,
      }}
    >
      {/* Portal-status icon — no background box; the icon colour still carries
          the state (green active / amber invited / grey not invited). */}
      <span
        style={{
          display: "inline-flex",
          alignItems: "center",
          justifyContent: "center",
          width: 32,
          height: 32,
          color: state === "active" ? "#16a34a" : state === "invited" ? "#d97706" : "#64748b",
          flexShrink: 0,
        }}
      >
        <GlobeSimple size={28} weight="regular" />
      </span>

      {/* Status text */}
      <div style={{ display: "flex", flexDirection: "column", gap: 2, minWidth: 0, flex: 1 }}>
        <span style={{ fontSize: 12, fontWeight: 600, color: "var(--agent-text-primary)" }}>Portal access</span>
        <span style={{ display: "inline-flex", alignItems: "center", gap: 5, fontSize: 11, color: "var(--agent-text-muted)" }}>
          <span style={{ width: 6, height: 6, borderRadius: "50%", background: dot, flexShrink: 0 }} />
          {statusLabel}
          {subLabel && <span style={{ marginLeft: 2 }}>· {subLabel}</span>}
        </span>
      </div>

      {/* CTA cluster — invite / resend on the left, copy-link ALWAYS to its
          right so the agent can share the portal link manually in any state
          (and has a fallback whenever an invite email can't send). */}
      <div style={{ display: "flex", alignItems: "center", gap: 6, flexShrink: 0 }}>
        {state === "ready_to_invite" && (
          <button
            type="button"
            onClick={onSendInvite}
            disabled={inviting}
            className="agent-btn agent-btn-xs agent-btn-primary"
            title="Email this client their portal link"
          >
            {inviteSent ? "✓ Sent" : inviting ? "Sending…" : "Send invite"}
          </button>
        )}
        {state === "invited" && hasEmail && (
          <button
            type="button"
            onClick={onSendInvite}
            disabled={inviting}
            className="agent-btn agent-btn-xs agent-btn-ghost-bordered"
          >
            {inviteSent ? "✓ Sent" : inviting ? "Sending…" : "Resend invite"}
          </button>
        )}
        {canReissue && (
          <button
            type="button"
            onClick={onReissue}
            disabled={reissuing}
            title="Reset the portal link so the current one stops working"
            aria-label="Reset portal link"
            className="agent-btn agent-btn-xs agent-btn-ghost-bordered"
            style={{ minWidth: 34, padding: "0 8px" }}
          >
            {reissuing ? "…" : <ArrowsClockwise size={12} weight="regular" />}
          </button>
        )}
        <button
          type="button"
          onClick={onCopyLink}
          title={hasEmail ? "Copy portal link to share it manually" : "No email on file, so copy the portal link to share it manually"}
          aria-label="Copy portal link"
          className="agent-btn agent-btn-xs agent-btn-ghost-bordered"
          style={{ minWidth: 34, padding: "0 8px" }}
        >
          {copied ? "✓" : <ArrowSquareOut size={12} weight="regular" />}
        </button>
      </div>
    </div>
  );
}

// ── Intro-call affordance ──────────────────────────────────────────────
// On a new file, a client row's Call icon becomes this round, coral-tinted
// button (stands out from the grey comms icons) that flips from a plain phone
// to an active PhoneCall glyph on hover, and opens the intro-call drawer. The
// flip + tooltip + theme handling live in .intro-call-chip (agent-system.css).
function IntroCallButton({ onClick }: { onClick: () => void }) {
  // A tiny "Start intro call" signal. Portalled to <body> (never clipped),
  // positioned over the button. It lingers ~900ms after the mouse leaves and is
  // itself hover-able + clickable — so you can slide onto it and open the call.
  const btnRef = useRef<HTMLButtonElement>(null);
  const [tip, setTip] = useState<{ left: number; top: number } | null>(null);
  const hideTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const showTip = () => {
    if (hideTimer.current) { clearTimeout(hideTimer.current); hideTimer.current = null; }
    const r = btnRef.current?.getBoundingClientRect();
    if (r) setTip({ left: r.left + r.width / 2, top: r.top });
  };
  const scheduleHide = () => {
    if (hideTimer.current) clearTimeout(hideTimer.current);
    hideTimer.current = setTimeout(() => setTip(null), 900);
  };
  useEffect(() => () => { if (hideTimer.current) clearTimeout(hideTimer.current); }, []);

  const open = (e: React.MouseEvent) => { e.stopPropagation(); onClick(); };

  return (
    <>
      <button
        ref={btnRef}
        type="button"
        onClick={open}
        onMouseEnter={showTip}
        onMouseLeave={scheduleHide}
        onFocus={showTip}
        onBlur={scheduleHide}
        className="intro-call-chip"
        aria-label="Start intro call"
      >
        <span className="icc-face icc-front"><Phone size={15} weight="regular" /></span>
        <span className="icc-face icc-back">
          <span className="icc-ring">
            <Phone size={15} weight="regular" />
            <Sparkle size={9} weight="fill" className="icc-spark" />
          </span>
        </span>
      </button>
      {tip && typeof document !== "undefined" && createPortal(
        <button
          type="button"
          className="intro-call-tip"
          style={{ left: tip.left, top: tip.top }}
          onMouseEnter={showTip}
          onMouseLeave={scheduleHide}
          onClick={open}
        >
          Start intro call
        </button>,
        document.body,
      )}
    </>
  );
}

// ── Kebab overflow menu ────────────────────────────────────────────────
function RowKebab({
  onEdit,
  onDelete,
  onIntroCall,
  introDone = false,
  contactName,
  glassActions = false,
}: {
  onEdit: () => void;
  onDelete: () => void;
  onIntroCall?: () => void;
  // Once the side is introduced the item flips to "View intro" (re-open to read
  // or keep editing the captured answers) instead of hiding.
  introDone?: boolean;
  contactName: string;
  glassActions?: boolean;
}) {
  return (
    <div style={{ flexShrink: 0 }}>
      <Popover
        preset="menu"
        placement="bottom-end"
        trigger={glassActions ? (open) => (
          <Tooltip passive neutral content="More actions">
            <CommsButton glass compact menuOpen={open} label={`Actions for ${contactName}`}
              icon={<DotsThreeVertical size={18} weight="bold" />} />
          </Tooltip>
        ) : (
          <button
            type="button"
            aria-haspopup="menu"
            aria-label={`Actions for ${contactName}`}
            className="agent-chip-hover"
            style={{
              display: "inline-flex",
              alignItems: "center",
              justifyContent: "center",
              width: 32,
              height: 32,
              borderRadius: 8,
              border: "0.5px solid var(--agent-border-default)",
              background: "var(--agent-surface-elevated)",
              color: "var(--agent-text-muted)",
              cursor: "pointer",
            }}
          >
            <DotsThreeVertical size={16} weight="bold" />
          </button>
        )}
      >
        {(close) => (
          <>
            {onIntroCall && (
              <PopoverMenuItem icon={<ClipboardText size={14} weight="regular" />} onClick={() => { close(); onIntroCall(); }}>
                {introDone ? "View intro" : "Intro call"}
              </PopoverMenuItem>
            )}
            <PopoverMenuItem icon={<PencilSimple size={14} weight="regular" />} onClick={() => { close(); onEdit(); }}>
              Edit
            </PopoverMenuItem>
            <PopoverMenuItem icon={<Trash size={14} weight="regular" />} tone="danger" onClick={() => { close(); onDelete(); }}>
              Remove
            </PopoverMenuItem>
          </>
        )}
      </Popover>
    </div>
  );
}

// Small animated checkbox for the contact form. The native input stays for
// accessibility and keyboard; the visible box fills coral and the tick draws
// in (and retracts) via stroke-dashoffset when toggled. Colour is the brand
// coral by design. Local to this form; promote to components/ui if reused.
function AnimatedCheckbox({
  checked,
  onChange,
  className = "",
}: {
  checked: boolean;
  onChange: (checked: boolean) => void;
  className?: string;
}) {
  return (
    <span className={className} style={{ position: "relative", display: "inline-flex", width: 18, height: 18, flexShrink: 0 }}>
      <input
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        style={{ position: "absolute", inset: 0, width: "100%", height: "100%", margin: 0, opacity: 0, cursor: "pointer", zIndex: 1 }}
      />
      <span
        aria-hidden
        style={{
          width: 18,
          height: 18,
          borderRadius: 5,
          border: `1.5px solid ${checked ? "var(--agent-coral)" : "var(--agent-border-strong)"}`,
          background: checked ? "var(--agent-coral)" : "transparent",
          display: "inline-flex",
          alignItems: "center",
          justifyContent: "center",
          transition: "background 160ms ease, border-color 160ms ease",
        }}
      >
        <svg width="11" height="11" viewBox="0 0 12 12" fill="none">
          <path
            d="M2.5 6.4 L4.9 8.8 L9.5 3.4"
            stroke="#fff"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            style={{
              strokeDasharray: 14,
              strokeDashoffset: checked ? 0 : 14,
              transition: "stroke-dashoffset 200ms cubic-bezier(0.65,0,0.35,1) 40ms",
            }}
          />
        </svg>
      </span>
    </span>
  );
}

// Count that eases up/down when the value changes (a contact added or removed).
function AnimatedCount({ value }: { value: number }) {
  const [display, setDisplay] = useState(value);
  const prev = useRef(value);
  useEffect(() => {
    const from = prev.current;
    const to = value;
    prev.current = value;
    if (from === to) return;
    if (typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) {
      setDisplay(to);
      return;
    }
    let raf = 0;
    const start = performance.now();
    const dur = 420;
    const tick = (t: number) => {
      const p = Math.min(1, (t - start) / dur);
      const eased = 1 - Math.pow(1 - p, 3);
      setDisplay(Math.round(from + (to - from) * eased));
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [value]);
  return <>{display}</>;
}

// The file and Canonical share the same roster row. The parent supplies every
// destination and callback, including the secondary email link and portal actions.
type RowDestination = string | (() => void) | undefined;
type ContactRowProps = {
  contact: Contact;
  expanded: boolean;
  onToggle: () => void;
  lastViewed?: Date;
  linkSent?: boolean;
  lastContacted?: string;
  autoCount?: number;
  call: RowDestination;
  whatsapp: RowDestination;
  onEmail: () => void;
  onEmailLink?: () => void;
  extraAction?: React.ReactNode;
  detail?: React.ReactNode;
  portal: Omit<React.ComponentProps<typeof PortalStatusCard>, "state" | "lastViewed" | "hasEmail" | "canReissue">;
} & Omit<React.ComponentProps<typeof RowKebab>, "contactName">;

export function ContactRow({
  contact, expanded, onToggle, lastViewed, linkSent = false, lastContacted, autoCount = 0,
  call, whatsapp, onEmail, onEmailLink, extraAction, detail, portal, onIntroCall, introDone, onEdit, onDelete,
  glassActions = false,
}: ContactRowProps) {
  const r = asRole(contact.roleType) ?? "other";
  const portalState = resolvePortalState(contact, lastViewed, linkSent);
  const optedOut = contact.unsubscribedAt != null;
  const autoTone = autoEmailTone(autoCount);
  // Portal status dot on the collapsed row (full portal card lives in
  // the expanded panel).
  const dotColor =
    portalState === "active" ? "var(--agent-success)"
    : portalState === "invited" ? "var(--agent-warning)"
    : portalState === "ready_to_invite" || portalState === "link_ready" ? "var(--agent-text-muted)"
    : "transparent";
  const iconSize = glassActions ? 18 : 15;
  const action = (label: string, icon: React.ReactNode, destination: RowDestination, help: string) => {
    const button = (
      <CommsButton compact glass={glassActions} label={label} icon={icon} disabled={!destination}
        href={typeof destination === "string" ? destination : undefined}
        onClick={typeof destination === "function" ? destination : undefined}
        title={extraAction || glassActions ? "" : help} />
    );
    return extraAction || glassActions ? <Tooltip passive neutral content={help}>{button}</Tooltip> : button;
  };

  return (
    <>
      {/* Compact roster row — tap the identity area to expand.
          Layout via .people-row (agent-system.css): one line on
          desktop; on narrow cards the identity takes the full
          first line and the chevron + buttons drop beneath. */}
      <div className="people-row" style={{ padding: "10px 16px" }}>
        <button
          type="button"
          onClick={onToggle}
          aria-expanded={expanded}
          className="people-row-main"
        >
          <ContactAvatar contact={contact} size={40} art />

          <div style={{ flex: 1, minWidth: 0 }}>
            <span style={{ display: "block", fontSize: 11, fontWeight: 600, color: roleTint(r), lineHeight: 1.3, letterSpacing: "0.01em" }}>
              {roleLabel(r)}
            </span>
            <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap", marginTop: 1 }}>
              <span data-sensitive="true" style={{ fontSize: 14, fontWeight: 600, color: "var(--agent-text-primary)", lineHeight: 1.25 }}>{contact.isBusiness && contact.companyName ? contact.companyName : contact.name}</span>
              {contact.isBusiness && (
                <Pill glass tone="muted" size="sm" title="A company/business client. We address the named contact person.">
                  Business
                </Pill>
              )}
              {contact.isPrincipal === false && (
                <Pill glass tone="muted" size="sm" title="A helper (not the actual client). We never name them in confirmations.">
                  Helper
                </Pill>
              )}
            </div>
            {contact.isBusiness && contact.companyName && contact.name && contact.name !== contact.companyName && (
              <div data-sensitive="true" style={{ fontSize: 11, color: "var(--agent-text-muted)", marginTop: 1 }}>Contact: {contact.name}</div>
            )}
            {(() => {
              // Show ONE detail under the name — phone if we have
              // it, else email — with a matching icon. The other
              // detail (if any) shows in the expanded panel, so
              // it's never printed twice.
              const primary = contact.phone || contact.email;
              if (!primary) {
                return <div style={{ fontSize: 11, color: "var(--agent-text-muted)", marginTop: 1 }}>No contact details on file</div>;
              }
              const PrimaryIcon = contact.phone ? Phone : EnvelopeSimple;
              return (
                <div data-sensitive="true" style={{ display: "flex", alignItems: "center", gap: 5, fontSize: 11, color: "var(--agent-text-muted)", overflow: "hidden", marginTop: 1 }}>
                  <PrimaryIcon size={11} weight="regular" style={{ flexShrink: 0 }} />
                  <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{primary}</span>
                </div>
              );
            })()}
            {detail}
          </div>
        </button>
        {/* Portal dot + chevron, grouped so on narrow cards they
            sit bottom-right while the comms buttons take the
            bottom-left (critique #292). */}
        <div className="people-row-meta">
          {dotColor !== "transparent" && (
            <span title={`Portal ${portalState.replace(/_/g, " ")}`} style={{ width: 7, height: 7, borderRadius: 999, background: dotColor, flexShrink: 0 }} />
          )}
          <button
            type="button"
            onClick={onToggle}
            aria-expanded={expanded}
            aria-label={expanded ? `Hide details for ${contact.name}` : `Show details for ${contact.name}`}
            className="people-row-chevron"
          >
            <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden style={{ transform: expanded ? "rotate(180deg)" : "none", transition: "transform 160ms ease" }}>
              <path d="M3 4.5 6 7.5 9 4.5" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </button>
        </div>
        {/* Comms + kebab stay on the row (never hidden) */}
        <div className="people-row-actions">
          {/* On a new file (intro not yet done for this side) the Call
              icon becomes the intro-call affordance; once the side is
              introduced it reverts to a normal Call. Intro is per-side,
              so doing it with one contact clears it for the whole side. */}
          {onIntroCall && !introDone
            ? <IntroCallButton onClick={onIntroCall} />
            : action("Call", <Phone size={iconSize} weight="regular" />, call, contact.phone ? "Call" : "No phone number on file")}
          {action("WhatsApp", <ChatCircleText size={iconSize} weight="regular" />, whatsapp, contact.phone ? "WhatsApp" : "No phone number on file")}
          {action("Email", <EnvelopeSimple size={iconSize} weight="regular" />, contact.email ? onEmail : undefined,
            !contact.email ? "No email on file" : optedOut ? "Client has opted out. Send manually with care." : "Email")}
          {extraAction}
          <RowKebab glassActions={glassActions} contactName={contact.name} onEdit={onEdit} onDelete={onDelete}
            onIntroCall={onIntroCall} introDone={introDone} />
        </div>
      </div>

      {/* Expanded detail — everything the old card showed */}
      <div className={`agent-acc${expanded ? " open" : ""}`}>
        <div className="agent-acc-in">
        <div style={{ padding: "0 16px 14px 16px", display: "flex", flexDirection: "column", gap: 10 }}>
          {(lastContacted || autoTone || optedOut) && (
            <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
              <LastContactedPill lastContactedAt={lastContacted} />
              {autoTone && (
                <Pill
                  glass size="sm"
                  tone={autoCount >= AUTO_EMAIL_RED_AT ? "danger" : autoCount >= AUTO_EMAIL_AMBER_AT ? "warning" : "muted"}
                  title={autoCount >= AUTO_EMAIL_RED_AT
                    ? `${autoCount} automated chase email${autoCount === 1 ? "" : "s"} sent to this contact in the last 7 days. Likely over-chasing, consider pausing client emails`
                    : autoCount >= AUTO_EMAIL_AMBER_AT
                      ? `${autoCount} automated chase email${autoCount === 1 ? "" : "s"} sent to this contact in the last 7 days. Review the chase cadence`
                      : `${autoCount} automated chase email${autoCount === 1 ? "" : "s"} sent to this contact in the last 7 days`}
                >
                  <Envelope size={11} weight="fill" />
                  {`${autoCount} chase${autoCount === 1 ? "" : "s"} this week`}
                </Pill>
              )}
              {optedOut && (
                <Pill glass tone="muted" size="sm" title="This client has opted out of automated emails via the unsubscribe link.">
                  Opted out
                </Pill>
              )}
            </div>
          )}
          {/* Only the SECONDARY detail here — email, shown when a
              phone is already under the name (so nothing repeats).
              When email is the only detail it's under the name and
              nothing shows here. Actions stay on the comms icons. */}
          {contact.phone && contact.email && (
            <div style={{ display: "flex", alignItems: "center", gap: 8, minWidth: 0 }}>
              <EnvelopeSimple size={13} weight="regular" style={{ color: "var(--agent-text-muted)", flexShrink: 0 }} />
              {/* The href is a plain mailto (no subject) so a long-press "Copy" on iOS
                  copies just the address, not the encoded subject. A normal tap still
                  opens the composer WITH the prefilled subject via onClick. */}
              {onEmailLink ? (
                <a data-sensitive="true" href={`mailto:${contact.email}`}
                  onClick={(e) => { e.preventDefault(); onEmailLink(); }}
                  className="agent-link agent-link-muted"
                  style={{ fontSize: 12, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}
                >{contact.email}</a>
              ) : (
                <button type="button" data-sensitive="true" onClick={onEmail} className="agent-link agent-link-muted truncate text-xs">
                  {contact.email}
                </button>
              )}
            </div>
          )}
          {portalState !== "none" && (
            <PortalStatusCard
              state={portalState}
              lastViewed={lastViewed}
              hasEmail={!!contact.email}
              canReissue={!!contact.portalToken}
              {...portal}
            />
          )}
        </div>
        </div>
      </div>
    </>
  );
}

export function ContactsSection({
  transactionId,
  contacts: contactsProp,
  address = "",
  portalViewDates = {},
  automatedEmailCounts = {},
  lastContactedByContactId = {},
  linkSentByContactId = {},
  photoUrl = null,
  embedded = false,
  isInternalStaff = false,
  allowIntroCall = isInternalStaff,
  appointments = [],
  glass = false,
}: {
  transactionId: string;
  contacts: Contact[];
  // Internal team only: gates the per-contact "Intro call" action in each
  // client card's kebab menu (shown until the file's introduction is done).
  isInternalStaff?: boolean;
  // Who may run the client intro call. Defaults to internal staff (TSP). The
  // agent file also enables it for an agency on a fully in-house (self-managed)
  // sale, since they progress it themselves. A progressor-managed file leaves
  // the call to the progressor, so the agent doesn't get it there.
  allowIntroCall?: boolean;
  appointments?: import("@/lib/services/appointments/direct").DirectView[];
  // When true, render without the outer GlassCard shell (the PeoplePanel
  // wrapper provides the card + toggle). 2026-08-10.
  embedded?: boolean;
  address?: string;
  portalViewDates?: Record<string, Date>;
  automatedEmailCounts?: Record<string, number>;
  lastContactedByContactId?: Record<string, string>;
  // Per-contact "a portal-link email has actually been sent to them" signal
  // (resilience audit PR 7). Drives the truthful "Invite sent" vs "Ready to
  // invite" portal state. Absent contacts default to "not sent".
  linkSentByContactId?: Record<string, boolean>;
  // Signed URL for the current property photo (or null). Feeds the
  // PropertyPhotoField preview so it doesn't have to fetch itself.
  photoUrl?: string | null;
  // Forward GlassDrawer variant for the remove-contact confirm (critique #271):
  // dev compare-only. Production callers omit it; the legacy Modal path is
  // unchanged, and only the remove confirm is threaded.
  glass?: boolean;
}) {
  const [isPending, startTransition] = useTransition();
  const { toast } = useAgentToast();
  const router = useRouter();
  // The contact we're emailing via the in-app composer (its Contact id), or null.
  // Mirrors the Focus page: the card's email icon opens the composer pre-addressed
  // to this client with the sale already selected, instead of a mailto handoff.
  const [composeToIds, setComposeToIds] = useState<string[] | null>(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [showForm, setShowForm] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [exitingId, setExitingId] = useState<string | null>(null);
  const [editForm, setEditForm] = useState({ name: "", phone: "", email: "", roleType: "vendor" as string, isHelper: false, givePortal: false });
  const [editSaving, setEditSaving] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);
  const [inviting, setInviting] = useState<string | null>(null);
  const [inviteSent, setInviteSent] = useState<string | null>(null);
  const [generatingToken, setGeneratingToken] = useState<string | null>(null);
  const [reissuing, setReissuing] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<Contact | null>(null);
  const [deleting, setDeleting] = useState(false);

  // File-setup "Add seller / buyer" lands here and opens the add-contact form
  // pre-set to the right role, after a welcoming beat — then focuses the name
  // field so the agent can type straight away (the form fades in via
  // agent-reveal-in). The role is seeded because EMPTY_FORM defaults to vendor.
  const addFormRef = useRef<HTMLDivElement>(null);
  const addNameRef = useRef<HTMLInputElement>(null);
  const openAddContact = useCallback((roleType: "vendor" | "purchaser") => {
    setError(null);
    setForm({ ...EMPTY_FORM, roleType });
    setShowForm(true);
    requestAnimationFrame(() => addNameRef.current?.focus({ preventScroll: true }));
  }, []);
  usePeopleOpenIntent("contact:vendor", addFormRef, () => openAddContact("vendor"));
  usePeopleOpenIntent("contact:purchaser", addFormRef, () => openAddContact("purchaser"));

  // Optimistic local copy of the contacts list (mirrors SolicitorSection).
  // Add / edit / remove reflect in the card instantly instead of waiting on
  // the server round-trip; the list then reconciles when the fresh server
  // data lands via the action's revalidateTx (the useEffect re-syncs it). On a
  // failed save we revert to the pre-change snapshot and surface an error, so
  // the row can never keep showing a value the save didn't actually persist.
  const [contacts, setContacts] = useState(contactsProp);
  useEffect(() => { setContacts(contactsProp); }, [contactsProp]);

  // Intro call: internal-team-only. Launched per client card from the kebab
  // menu; the drawer scopes to that contact's side (vendor -> seller sections,
  // buyer -> buyer sections) but it stays one intro record for the file. We
  // preload the state so the menu item hides once the intro is done.
  const [introData, setIntroData] = useState<IntroCallData | null>(null);
  const direct = useDirectBooking(false, () => void loadIntro());
  const [introSide, setIntroSide] = useState<"vendor" | "purchaser" | null>(null);

  const loadIntro = useCallback(async () => {
    if (!allowIntroCall) return;
    try { setIntroData(await getIntroCallDataAction(transactionId)); }
    catch { setIntroData(null); }
  }, [allowIntroCall, transactionId]);

  useEffect(() => { void loadIntro(); }, [loadIntro]);

  async function openIntro(side: "vendor" | "purchaser") {
    await loadIntro(); // refresh to prefill from the latest saved values
    setIntroSide(side);
  }

  async function copyPortalLink(token: string, contactId: string) {
    const url = `${window.location.origin}/portal/${token}`;
    // Robust copy with a legacy fallback — plain clipboard.writeText fails
    // silently when the document isn't focused / outside a secure context
    // (critique #9). No feedback flip unless the copy actually landed.
    const ok = await copyToClipboard(url);
    if (!ok) return;
    setCopied(token);
    setTimeout(() => setCopied(null), 2000);
    // Log an internal-only note so a manually shared link leaves a trace on
    // the file. Fire-and-forget — a logging failure must never break the
    // copy the agent just did.
    logPortalLinkCopiedAction(transactionId, contactId).catch(() => {});
  }

  async function reissuePortalLink(contactId: string) {
    const ok = window.confirm(
      "Reset this client's portal link? Their current link will stop working straight away, and we'll copy a fresh one for you to share.",
    );
    if (!ok) return;
    setReissuing(contactId);
    try {
      const { portalToken } = await reissuePortalTokenAction(contactId, transactionId);
      const url = `${window.location.origin}/portal/${portalToken}`;
      await copyToClipboard(url);
      setCopied(portalToken);
      setTimeout(() => setCopied(null), 2000);
      toast.success("Portal link reset", {
        description: "The old link no longer works. A fresh link is on your clipboard to share.",
      });
    } catch {
      toast.error("We couldn't reset that link", { description: "Please try again." });
    } finally {
      setReissuing(null);
    }
  }

  async function sendInvite(token: string, contactId: string) {
    setInviting(contactId);
    // When the invite can't go out (e.g. the agency's sending address isn't
    // authenticated yet), tell the agent plainly and point them at the copy-link
    // button so they're never left with a dead click and no way forward.
    const showSendFailure = () =>
      toast.error("We couldn't send that invite", {
        description: "Copy the portal link with the button beside Send invite and share it with them directly.",
      });
    try {
      const res = await fetch("/api/portal/invite", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token }),
      });
      if (res.ok) {
        const contactName = contacts.find((c) => c.id === contactId)?.name ?? "contact";
        toast.success(`Invite sent to ${contactName}`, { description: "They'll receive an email shortly" });
        setInviteSent(contactId);
        setTimeout(() => setInviteSent(null), 3000);
        window.dispatchEvent(new CustomEvent("sp_onboarding_step", { detail: { hasContactEmail: true } }));
      } else {
        showSendFailure();
      }
    } catch {
      showSendFailure();
    } finally {
      setInviting(null);
    }
  }

  async function setupPortalToken(contactId: string) {
    setGeneratingToken(contactId);
    try {
      const { portalToken } = await generatePortalTokenAction(contactId, transactionId);
      // If the contact has an email, chain the invite send in the same user
      // action so "Send invite" from the not-invited state is a single click.
      // If there's no email, we just leave the token generated — the state
      // will transition to "invited" (button label "Portal link ready") so
      // the agent can copy the link and share it manually.
      const contact = contacts.find((c) => c.id === contactId);
      if (portalToken && contact?.email) {
        await sendInvite(portalToken, contactId);
      }
    } finally {
      setGeneratingToken(null);
    }
  }

  function handleChange(e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) {
    const { name, value } = e.target;
    setForm((prev) => ({ ...prev, [name]: value }));
  }

  // Friendly line for a duplicate returned by the server (never thrown —
  // thrown messages are redacted in production builds).
  function duplicateMessage(d: { kind: "phone" | "email"; withName: string }): string {
    const field = d.kind === "phone" ? "phone number" : "email";
    return `This ${field} is already used by ${d.withName} on this file.`;
  }
  const GENERIC_SAVE_ERROR = "The contact didn't save. Try again.";

  function handleAdd(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    setShowForm(false);
    const isHelper = (form.roleType === "vendor" || form.roleType === "purchaser") && form.isHelper;
    // Business split: `name` is the person we address (fall back to the company
    // when no person was given), companyName is the company.
    const isBiz = (form.roleType === "vendor" || form.roleType === "purchaser") && looksLikeBusiness(form.name) && !form.bizDismissed;
    const person = form.contactPerson.trim();
    const typedName = titleCaseKeepAcronyms(form.name);
    const finalName = isBiz && person ? titleCaseKeepAcronyms(person) : typedName;
    const companyName = isBiz ? typedName : null;
    const snap = { propertyTransactionId: transactionId, name: finalName, email: form.email.trim().toLowerCase() || null, phone: form.phone.trim() || null, roleType: form.roleType, isPrincipal: !isHelper, portalEligible: isHelper ? form.givePortal : true, isBusiness: isBiz, companyName };
    const formSnap = { ...form };
    // Optimistically add the row so it appears the instant Add is pressed. The
    // temp id is replaced by the real record when the server data re-syncs.
    const prevContacts = contacts;
    const optimistic: Contact = {
      id: `temp-${Date.now()}`,
      name: snap.name,
      phone: snap.phone,
      email: snap.email,
      roleType: snap.roleType,
      portalToken: null,
      createdAt: new Date(),
      isPrincipal: snap.isPrincipal,
      portalEligible: snap.portalEligible,
      isBusiness: snap.isBusiness,
      companyName: snap.companyName,
    };
    setContacts((list) => [...list, optimistic]);
    startTransition(async () => {
      try {
        const res = await createContactAction(snap);
        if (!res.ok) {
          setContacts(prevContacts); // pull the optimistic row back out on failure
          setForm(formSnap);
          setError(duplicateMessage(res.duplicate));
          setShowForm(true);
        } else {
          setForm(EMPTY_FORM);
        }
      } catch {
        setContacts(prevContacts);
        setForm(formSnap);
        setError(GENERIC_SAVE_ERROR);
        setShowForm(true);
      } finally {
        setLoading(false);
      }
    });
  }

  function startEdit(contact: Contact) {
    setEditingId(contact.id);
    setExitingId(null);
    setEditError(null);
    setEditForm({
      name: contact.name,
      phone: contact.phone ?? "",
      email: contact.email ?? "",
      roleType: contact.roleType,
      isHelper: contact.isPrincipal === false,
      givePortal: contact.portalEligible ?? false,
    });
  }

  function closeEdit() {
    setExitingId(editingId);
    setEditError(null);
    setTimeout(() => {
      setEditingId(null);
      setExitingId(null);
    }, 150);
  }

  function handleEdit(contactId: string) {
    setEditSaving(true);
    setEditError(null);
    const canHelper = editForm.roleType === "vendor" || editForm.roleType === "purchaser";
    const isHelper = canHelper && editForm.isHelper;
    const snap = {
      id: contactId,
      transactionId,
      name: titleCaseKeepAcronyms(editForm.name),
      phone: editForm.phone.trim() ? normalizePhone(editForm.phone) : null,
      email: editForm.email.trim().toLowerCase() || null,
      // Only send the role flags for a side that can have a helper; leaving
      // them undefined keeps solicitors/brokers untouched (principal default).
      isPrincipal: canHelper ? !isHelper : undefined,
      portalEligible: isHelper ? editForm.givePortal : undefined,
    };
    // Optimistically apply the edit to the collapsed row straight away.
    const prevContacts = contacts;
    setContacts((list) =>
      list.map((c) =>
        c.id === contactId
          ? {
              ...c,
              name: snap.name,
              phone: snap.phone,
              email: snap.email,
              ...(snap.isPrincipal !== undefined ? { isPrincipal: snap.isPrincipal } : {}),
              ...(snap.portalEligible !== undefined ? { portalEligible: snap.portalEligible } : {}),
            }
          : c,
      ),
    );
    startTransition(async () => {
      try {
        const res = await updateContactAction(snap);
        if (!res.ok) {
          setContacts(prevContacts); // revert the optimistic edit on failure
          setEditError(duplicateMessage(res.duplicate));
          return;
        }
        if (snap.phone || snap.email) {
          window.dispatchEvent(new CustomEvent("sp_onboarding_step", { detail: { hasContactDetails: true } }));
        }
        setExitingId(contactId);
        setTimeout(() => {
          setEditingId(null);
          setExitingId(null);
        }, 150);
      } catch {
        setContacts(prevContacts);
        setEditError(GENERIC_SAVE_ERROR);
      } finally {
        setEditSaving(false);
      }
    });
  }

  function requestDelete(contact: Contact) {
    setConfirmDelete(contact);
  }

  function performDelete() {
    if (!confirmDelete) return;
    const contactId = confirmDelete.id;
    setDeleting(true);
    // Optimistically pull the row out; put it back if the removal fails.
    const prevContacts = contacts;
    setContacts((list) => list.filter((c) => c.id !== contactId));
    startTransition(async () => {
      try {
        const result = await deleteContactAction(contactId, transactionId);
        if (!result.ok) {
          setContacts(prevContacts);
          toast.error(result.error);
        }
        setConfirmDelete(null);
      } catch {
        setContacts(prevContacts);
        toast.error("Couldn't remove that contact");
      } finally {
        setDeleting(false);
      }
    });
  }

  // ── Sorted contacts: vendor → purchaser → other, then createdAt ────
  const ROLE_ORDER: Record<string, number> = { vendor: 0, purchaser: 1 };
  // Roster layout (2026-09): rows are collapsed by default; tapping one expands
  // the full detail (status pills, phone/email, portal card) in place. Nothing
  // is removed — the expanded panel holds everything the old big card showed.
  const [expandedIds, setExpandedIds] = useState<Set<string>>(new Set());
  const toggleExpand = (id: string) =>
    setExpandedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });

  const sortedContacts = [...contacts].sort((a, b) => {
    const oa = ROLE_ORDER[a.roleType] ?? 2;
    const ob = ROLE_ORDER[b.roleType] ?? 2;
    if (oa !== ob) return oa - ob;
    return new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
  });

  // Embedded (inside PeoplePanel): no own GlassCard — the wrapper provides
  // the card + toggle. Standalone: keep the contacts-card glass shell.
  const shell = (children: React.ReactNode) =>
    embedded ? (
      <div className="overflow-hidden">{children}</div>
    ) : (
      <GlassCard glassId="contacts-card" label="Contacts card" defaultVariant="v05" className="overflow-hidden" style={{ borderRadius: 12 }}>
        {children}
      </GlassCard>
    );

  // Remove-contact confirm body + footer hoisted so the legacy Modal and the
  // forward GlassDrawer render identical nodes (compare-first build, #271).
  const deleteBody = confirmDelete ? (
    <p style={{ margin: 0, fontSize: 14, color: "var(--agent-text-primary)", lineHeight: 1.5 }}>
      Remove <strong>{confirmDelete.name}</strong> from this file? Their portal access will be revoked and they&rsquo;ll no longer receive updates.
    </p>
  ) : null;
  const deleteFooter = (
    <>
      <button
        type="button"
        onClick={() => setConfirmDelete(null)}
        disabled={deleting}
        className="agent-btn agent-btn-sm agent-btn-ghost-bordered"
      >
        Cancel
      </button>
      <button
        type="button"
        onClick={performDelete}
        disabled={deleting}
        className="agent-btn agent-btn-sm"
        style={{
          background: "var(--agent-danger)",
          color: "white",
          borderColor: "var(--agent-danger)",
        }}
      >
        {deleting ? "Removing…" : "Remove"}
      </button>
    </>
  );

  return shell(
    <>
      {/* Header — 2026-08-11 feedback, item 5: the property photo IS the
          card's icon (the little house tile went), the title block top-
          aligns against the photo, and the right-side actions stack with
          Add contact on top. When a group link is saved the WhatsApp
          button opens the group directly; the pencil beside it manages
          the link. */}
      <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", padding: "12px 16px", borderBottom: "0.5px solid var(--agent-border-default)", gap: 12, flexWrap: "wrap" }}>
        <div style={{ display: "flex", alignItems: "flex-start", gap: 12, minWidth: 0 }}>
          {/* Property photo moved to the file hero (2026-08-21) — the large
              circular upload lives there now. */}
          <div style={{ display: "flex", flexDirection: "column", gap: 1, minWidth: 0 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <h3 style={{ fontSize: 14, fontWeight: 600, color: "var(--agent-text-primary)", margin: 0 }}>
                <span style={{ fontVariantNumeric: "tabular-nums" }}><AnimatedCount value={contacts.length} /></span> Contacts
              </h3>
            </div>
            <span style={{ fontSize: 11, color: "var(--agent-text-muted)" }}>People associated with this transaction</span>
          </div>
        </div>
        <div style={{ display: "flex", flexDirection: "row", alignItems: "stretch", gap: 6, flexShrink: 0 }}>
          {!showForm && (
            <button
              type="button"
              onClick={() => setShowForm(true)}
              className="agent-btn agent-btn-sm agent-btn-primary"
              style={{ flex: 1 }}
            >
              + Add contact
            </button>
          )}
          {/* The WhatsApp group control moved to the People card's toggle row
              (WhatsAppGroupControl via PeoplePanel headerAction, 2026-10-21).
              In its place: the hub's email composer, preloaded with this file —
              the hint shows the property instantly (founder feedback 2026-10-21). */}
          <ComposeEmailButton
            variant="ghost"
            keep
            initialTransactionId={transactionId}
            initialSaleHint={{
              line1: address.split(",")[0]?.trim() || address,
              location: address.split(",").slice(1).join(",").trim(),
              photoUrl,
            }}
          />
        </div>
      </div>

      {/* Add contact form — above the cards so it's visible the moment Add is
          pressed (it used to render below the list, off-screen). Fades in. */}
      {showForm && (
        <div ref={addFormRef} className="agent-reveal-in p-5 border-b border-white/20">
          <h3 className="text-sm font-semibold text-slate-900/90 mb-4">New contact</h3>
          <form onSubmit={handleAdd} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <LabelInput
                fullWidth
                size="sm" accent="#FF6B4A"
                label="Full name *"
                type="text"
                name="name"
                autoFocus
                required
                value={form.name}
                onChange={handleChange}
                onBlur={e => { if (e.target.value.trim()) setForm((p) => ({ ...p, name: titleCaseKeepAcronyms(e.target.value) })); }}
              />
              <div className="arc-scope ddm-field" data-accent="coral">
                <DropdownMenu
                  fullWidth
                  label={CONTACT_ROLES.find((r) => r.value === form.roleType)?.label ?? "Select role"}
                  items={CONTACT_ROLES.map((r) => ({ label: r.label, onSelect: () => setForm((p) => ({ ...p, roleType: r.value })) }))}
                />
              </div>
              <LabelInput
                fullWidth
                size="sm" accent="#FF6B4A"
                label="Email"
                type="email"
                name="email"
                inputMode="email"
                value={form.email}
                onChange={handleChange}
                onBlur={e => { if (e.target.value.trim()) setForm((p) => ({ ...p, email: e.target.value.trim().toLowerCase() })); }}
              />
              <LabelInput
                fullWidth
                size="sm" accent="#FF6B4A"
                label="Phone"
                type="tel"
                name="phone"
                inputMode="tel"
                value={form.phone}
                onChange={handleChange}
                onBlur={e => { if (e.target.value.trim()) setForm((p) => ({ ...p, phone: normalizePhone(e.target.value) })); }}
              />
            </div>

            {/* Quiet business nudge: only appears when the name looks like a
                company, so the 99 normal contacts never see it (critique 2026-10-05). */}
            {(form.roleType === "vendor" || form.roleType === "purchaser") && looksLikeBusiness(form.name) && !form.bizDismissed && (
              <div className="rounded-lg bg-amber-50/60 border border-amber-200/70 p-3 agent-reveal-in">
                <div className="flex items-center justify-between gap-2 mb-2">
                  <span className="text-[12px] text-slate-700">Looks like a <b>company</b>. Who should we address?</span>
                  <button type="button" onClick={() => setForm((p) => ({ ...p, bizDismissed: true, contactPerson: "" }))} className="text-[11px] font-semibold text-slate-500 hover:text-slate-700 whitespace-nowrap">Not a company</button>
                </div>
                <LabelInput fullWidth size="sm" accent="#FF6B4A" label="Contact person" type="text" value={form.contactPerson} onChange={(e) => setForm((p) => ({ ...p, contactPerson: e.target.value }))} />
                <p className="text-[11px] text-slate-500 mt-1.5">We&rsquo;ll keep the company name and greet the person. Leave blank to keep it to the company.</p>
              </div>
            )}

            {(form.roleType === "vendor" || form.roleType === "purchaser") && (
              <div className="rounded-xl border border-slate-200 p-3 space-y-2.5">
                <label className="flex items-start justify-between gap-2.5 text-[12px] text-slate-700 cursor-pointer">
                  <span>They&rsquo;re helping on the {form.roleType === "vendor" ? "seller" : "buyer"}&rsquo;s behalf, rather than being the {form.roleType === "vendor" ? "seller" : "buyer"} themselves (for example, a relative, assistant or representative). Their name won&rsquo;t appear in confirmations.</span>
                  <AnimatedCheckbox checked={form.isHelper} onChange={(v) => setForm((p) => ({ ...p, isHelper: v }))} className="mt-0.5" />
                </label>
                {form.isHelper && (
                  <label className="flex items-start justify-between gap-2.5 text-[12px] text-slate-700 cursor-pointer pl-[26px]">
                    <span>Give them their own portal login so they can follow progress and receive updates directly.</span>
                    <AnimatedCheckbox checked={form.givePortal} onChange={(v) => setForm((p) => ({ ...p, givePortal: v }))} className="mt-0.5" />
                  </label>
                )}
              </div>
            )}

            {error && (
              <div className="px-4 py-3 rounded-lg bg-red-50 border border-red-100 text-sm text-red-600">
                {error}
              </div>
            )}

            <div className="flex gap-3 justify-end">
              <button
                type="button"
                onClick={() => { setShowForm(false); setError(null); setForm(EMPTY_FORM); }}
                className="agent-btn agent-btn-sm agent-btn-ghost"
              >
                Cancel
              </button>
              <button type="submit" disabled={loading || isPending} className="agent-btn agent-btn-sm agent-btn-primary">
                {loading ? "Adding…" : "Add contact"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Contact cards, stacked full-width. .people-rows makes this wrapper a
          size container so the rows can restack on narrow cards (phones). */}
      {sortedContacts.length > 0 && (
        <div className="people-rows">
          {sortedContacts.map((contact) => {
            const isEditing = editingId === contact.id;
            const isExiting = exitingId === contact.id;
            const role = contact.roleType;
            const canOpenIntro = allowIntroCall && (role === "vendor" || role === "purchaser");
            const video = appointments.find(item => item.target.contactId === contact.id);

            return (
              <div
                key={contact.id}
                className="agent-hover-row people-item"
              >
                {!isEditing && !isExiting && (
                  <ContactRow
                    contact={contact}
                    glassActions={!!video}
                    extraAction={video && <AppointmentContactAction call={video.call} onOpen={() => void direct.open(video.target, address)} />}
                    detail={video && <AppointmentContactDate call={video.call} />}
                    expanded={expandedIds.has(contact.id)}
                    onToggle={() => toggleExpand(contact.id)}
                    lastViewed={portalViewDates[contact.id]}
                    linkSent={!!linkSentByContactId[contact.id]}
                    lastContacted={lastContactedByContactId[contact.id]}
                    autoCount={automatedEmailCounts[contact.id] ?? 0}
                    call={contact.phone ? `tel:${contact.phone}` : undefined}
                    whatsapp={contact.phone ? whatsappHref(contact.phone) : undefined}
                    onEmail={() => setComposeToIds([contact.id])}
                    onEmailLink={() => { window.location.href = emailHref(contact.email!, contact.roleType, address); }}
                    onEdit={() => startEdit(contact)}
                    onDelete={() => requestDelete(contact)}
                    onIntroCall={canOpenIntro ? () => video ? void direct.open(video.target, address, "intro") : void openIntro(role) : undefined}
                    introDone={!!(role === "vendor" ? introData?.introDoneVendor : introData?.introDonePurchaser)}
                    portal={{
                      onSendInvite: () => contact.portalToken && sendInvite(contact.portalToken, contact.id),
                      onSetupToken: () => setupPortalToken(contact.id),
                      onCopyLink: () => contact.portalToken && copyPortalLink(contact.portalToken, contact.id),
                      onReissue: () => reissuePortalLink(contact.id),
                      reissuing: reissuing === contact.id,
                      inviting: inviting === contact.id,
                      inviteSent: inviteSent === contact.id,
                      generatingToken: generatingToken === contact.id,
                      copied: copied === contact.portalToken,
                    }}
                  />
                )}

                {/* Edit form — slides in below */}
                {(isEditing || isExiting) && (
                  <div
                    className={isExiting ? "agent-reveal-out" : "agent-reveal-in"}
                    style={{ padding: "14px 16px", display: "flex", flexDirection: "column", gap: 16 }}
                  >
                    <LabelInput
                      fullWidth
                      size="sm" accent="#FF6B4A"
                      label="Full name"
                      type="text"
                      value={editForm.name}
                      onChange={(e) => setEditForm((f) => ({ ...f, name: e.target.value }))}
                      onBlur={e => { if (e.target.value.trim()) setEditForm((f) => ({ ...f, name: titleCaseKeepAcronyms(e.target.value) })); }}
                    />
                    <LabelInput
                      fullWidth
                      size="sm" accent="#FF6B4A"
                      label="Phone"
                      type="tel"
                      inputMode="tel"
                      value={editForm.phone}
                      onChange={(e) => setEditForm((f) => ({ ...f, phone: e.target.value }))}
                    />
                    <LabelInput
                      fullWidth
                      size="sm" accent="#FF6B4A"
                      label="Email"
                      type="email"
                      inputMode="email"
                      value={editForm.email}
                      onChange={(e) => setEditForm((f) => ({ ...f, email: e.target.value }))}
                      onBlur={e => { if (e.target.value.trim()) setEditForm((f) => ({ ...f, email: e.target.value.trim().toLowerCase() })); }}
                    />
                    {(editForm.roleType === "vendor" || editForm.roleType === "purchaser") && (
                      <div className="rounded-xl border border-slate-200 p-3 space-y-2.5">
                        <label className="flex items-start justify-between gap-2.5 text-[12px] text-slate-700 cursor-pointer">
                          <span>They&rsquo;re helping on the {editForm.roleType === "vendor" ? "seller" : "buyer"}&rsquo;s behalf, rather than being the {editForm.roleType === "vendor" ? "seller" : "buyer"} themselves (for example, a relative, assistant or representative). Their name won&rsquo;t appear in confirmations.</span>
                          <AnimatedCheckbox checked={editForm.isHelper} onChange={(v) => setEditForm((f) => ({ ...f, isHelper: v }))} className="mt-0.5" />
                        </label>
                        {editForm.isHelper && (
                          <label className="flex items-start justify-between gap-2.5 text-[12px] text-slate-700 cursor-pointer pl-[26px]">
                            <span>Give them their own portal login so they can follow progress and receive updates directly.</span>
                            <AnimatedCheckbox checked={editForm.givePortal} onChange={(v) => setEditForm((f) => ({ ...f, givePortal: v }))} className="mt-0.5" />
                          </label>
                        )}
                      </div>
                    )}
                    {editError && editingId === contact.id && (
                      <div className="px-3 py-2 rounded-lg bg-red-50 border border-red-100 text-xs text-red-600">
                        {editError}
                      </div>
                    )}
                    <div style={{ display: "flex", gap: 8, marginTop: 2, justifyContent: "flex-end" }}>
                      <button onClick={closeEdit} className="agent-btn agent-btn-xs agent-btn-ghost-bordered">
                        Cancel
                      </button>
                      <button
                        onClick={() => handleEdit(contact.id)}
                        disabled={editSaving || !editForm.name.trim()}
                        className="agent-btn agent-btn-xs agent-btn-primary"
                      >
                        {editSaving ? "Saving…" : "Save"}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Empty state */}
      {contacts.length === 0 && !showForm && (
        <EmptyState
          compact
          title="No contacts yet"
          description="Add vendors, purchasers, and other parties."
        />
      )}

      {/* Add contact form now renders above the cards — see the header area. */}

      {/* Delete confirmation modal */}
      {confirmDelete && (
        glass ? (
          <GlassDrawer
            open
            mode="modal"
            zLayer="escalated"
            title="Remove contact"
            onClose={() => { if (!deleting) setConfirmDelete(null); }}
            dismissOnBackdrop={!deleting}
            footer={<div style={{ display: "flex", gap: 8, justifyContent: "flex-end", width: "100%" }}>{deleteFooter}</div>}
          >
            {deleteBody}
          </GlassDrawer>
        ) : (
          <Modal
            open={true}
            onClose={() => { if (!deleting) setConfirmDelete(null); }}
            size="sm"
            ariaLabel="Remove contact"
            closeTone="onDark"
            zLayer="escalated"
          >
            <Modal.Header style={SHEET_BAND_STYLE}>
              <SheetBandHeader kicker="Contact" title="Remove contact" />
            </Modal.Header>
            <Modal.Body>{deleteBody}</Modal.Body>
            <Modal.Footer>{deleteFooter}</Modal.Footer>
          </Modal>
        )
      )}

      {/* Intro call drawer (internal team). The launching side is a separate
          intro; completing it marks only that side done. Opens whether or not
          the side is already done — once done it's "View intro" (read / edit the
          captured answers), the drawer footer shows the completed state. */}
      {direct.drawer}
      {introSide && introData && (
        <IntroCallDrawer
          data={introData}
          focusSide={introSide}
          onClose={() => setIntroSide(null)}
          onCompleted={() => {
            setIntroData((d) => (d ? { ...d, ...(introSide === "vendor" ? { introDoneVendor: true } : { introDonePurchaser: true }) } : d));
            setIntroSide(null);
          }}
        />
      )}

      {/* In-app email composer, opened from a contact card's email icon —
          pre-addressed to that client with the sale already selected (same as the
          Focus page). The sale hint paints the property instantly on open. */}
      <ComposeEmailModal
        open={!!composeToIds}
        initialTransactionId={transactionId}
        initialToContactIds={composeToIds}
        initialSaleHint={{
          line1: address.split(",")[0]?.trim() || address,
          location: address.split(",").slice(1).join(",").trim(),
          photoUrl,
        }}
        onClose={() => { setComposeToIds(null); router.refresh(); }}
      />

      {/* Mobile responsive rules */}
      <style jsx>{`
        @media (max-width: 720px) {
          :global(.contacts-row-body) {
            flex-direction: column !important;
          }
          :global(.contacts-row-right) {
            min-width: 0 !important;
            max-width: none !important;
            width: 100% !important;
          }
        }
      `}</style>
    </>
  );
}
