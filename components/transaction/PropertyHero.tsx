"use client";

import { useState, useEffect, useRef, type ReactNode, type CSSProperties } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { resolveBackTarget, readFileOrigin, FILE_ORIGIN_EVENT } from "@/lib/agent/back-nav";
import dynamic from "next/dynamic";
import type { TransactionStatus, Tenure, PurchaseType, ServiceType } from "@prisma/client";
import { HouseSimple, CurrencyGbp, UserCircle, CalendarBlank, Clock, ArrowLeft, Camera, ArrowsDownUp } from "@phosphor-icons/react/dist/ssr";

// Location-visual backdrop for the empty (no-photo) hero state. Lazy + client-
// only so maplibre stays out of the initial bundle and the server render.
const PropertyLocationMap = dynamic(() => import("./PropertyLocationMap"), { ssr: false });

// Trailing UK postcode from a full address (e.g. "…, Hemel Hempstead, HP1 2LS").
function extractPostcode(addr: string): string | null {
  const m = addr.match(/([A-Z]{1,2}\d[A-Z\d]?\s*\d[A-Z]{2})\s*$/i);
  return m ? m[1].toUpperCase() : null;
}
import { StatusControl } from "./StatusControl";
import { SwitchServiceTypeModal } from "./SwitchServiceTypeModal";
import type { ProgressorOption } from "@/components/transactions-v2/ProgressorPicker";
import { HeroSmallControls } from "./HeroSmallControls";
import { StickyAddButton } from "@/components/sticky/StickyAddButton";
import { FileSummaryButton } from "./FileSummaryButton";
import { useFileProgress } from "./FileProgressContext";
import { HeroSaleFields } from "./HeroSaleFields";
import { HeroExchangeCell } from "./HeroExchangeCell";
import { HeroAddressEdit } from "./HeroAddressEdit";
import { usePropertyPhoto, AddPhotoCircle } from "./HeroPhotoUpload";
import { Trash } from "@phosphor-icons/react/dist/ssr";
import { formatDate } from "@/lib/utils";
import { GlassCard } from "@/components/glass/GlassCard";
import { UserAvatar, ContactAvatar } from "@/components/ui/Avatar";
import { ComposeEmailModal, type ComposePrefill } from "@/components/compose/ComposeEmailModal";
import { getFileHeroContactsAction, type HeroContactsResult, type HeroSide, type HeroSolicitor } from "@/app/actions/file-hero-contacts";
import { solicitorEmailSubject } from "@/lib/solicitors/email-subject";

type Props = {
  address: string;
  agencyName: string;
  status: TransactionStatus;
  tenure: Tenure | null;
  purchaseType: PurchaseType | null;
  purchasePrice: number | null;
  exchangeDate: Date | null;
  percent: number;
  onTrack: "on_track" | "at_risk" | "off_track" | "unknown" | "on_hold";
  serviceType?: ServiceType | null;
  backHref?: string;
  flagSlot?: React.ReactNode;
  // Phase 1 commit 8 — slot for the round chip (alongside status +
  // service-type badges in the hero's badge row). Rendered as-is so
  // PropertyHero stays unaware of round semantics.
  roundChipSlot?: React.ReactNode;
  // Agent-demo only: controls (Replay walkthrough / Start over) rendered in the
  // hero's top gap above the status. Undefined everywhere else.
  demoControls?: React.ReactNode;
  assignedUserName?: string | null;
  assignedUserImage?: string | null;
  // In-house progression: render the Client manager (assignedUserName here) + a
  // second Progressor entry. Self-managed + enabled-agency only.
  inHouseProgressor?: boolean;
  inHouseProgressorName?: string | null;
  inHouseProgressorImage?: string | null;
  // Who is progressing an outsourced file, agent-facing. Null = TSP (the badge
  // keeps "Managed by TSP"). Set to an external progression business's short
  // display name to render "Managed by {name}" instead; managedByFullName is the
  // untruncated name for the hover tooltip.
  managedByName?: string | null;
  managedByFullName?: string | null;
  createdAt?: Date | string | null;
  transactionId?: string;
  hideServiceTypeBadge?: boolean;
  /** Pass-through to StatusControl so the withdraw success toast can tail
   *  " chain notified" only when the transaction is actually chain-linked. */
  inChain?: boolean;
  /** When true, the service-type pill becomes an interactive control that
   *  reveals a swap icon on hover and opens a confirm-and-switch modal.
   *  Set from the page-level `hasAdminPowers(session)` check. */
  isAdminViewer?: boolean;
  /** When true, a director may hand THIS self-progress file over to our team.
   *  Handover direction (self-progress -> outsourced); set at the page level as
   *  director && serviceType === "self_managed" && status active. */
  canAgentHandOver?: boolean;
  /** Take-back direction (outsourced -> self-progress) for the progression
   *  business OWNER that runs this file, handing it back to the agency. Set at
   *  the page level (isBusinessOwnerOfFile); the server action re-checks. Agents
   *  can't take files back; TSP-managed files stay internal-only. */
  canProgressorHandBack?: boolean;
  /** The agency's inviting progressor name, when a director can hand this
   *  in-house file over to one. Drives the handover tooltip + modal copy
   *  ("Hand to {name}"). Null → the unchanged "hand to TSP" wording. */
  handoverProgressorName?: string | null;
  /** Multi-progressor: all progressors the agency works with. When 2+, the
   *  handover modal shows a picker (the director chooses who takes the file).
   *  Empty for a single-progressor agency (handoverProgressorName drives copy). */
  handoverProgressors?: ProgressorOption[];
  // 2026-08-08 hero redesign — signed URL for the property photo
  // (PropertyTransaction.photoStoragePath, signed server-side on read).
  // Null when no photo uploaded; the hero renders a coral gradient +
  // house glyph fallback in the same slot.
  photoUrl?: string | null;
  // Manual predicted-exchange override. The hero's "Expected exchange"
  // stat prefers this over exchangeDate, matching the old stats strip.
  overridePredictedDate?: Date | string | null;
  // The actual exchange date (PropertyTransaction.exchangedAt). With `exchanged`
  // true, the hero's exchange cell shows this under "Exchanged on".
  exchangedDate?: Date | string | null;
  // Role-gated header controls (AI summary, portal-emails toggle) built
  // at the page level and floated in the hero's top-right corner.
  topRightSlot?: React.ReactNode;
  // True once the file has exchanged. Locks inline purchase-type / tenure
  // edits (the NR cascade could reverse completed post-exchange steps);
  // price stays editable.
  exchanged?: boolean;
  // Share of freehold — surfaced as a third option in the hero's tenure picker.
  isShareOfFreehold?: boolean;
  // Managed-freehold flag — drives the discreet management-pack toggle/chip
  // under the Tenure cell (freehold only).
  hasManagementPack?: boolean;
};

const DARK_STATUS: Record<TransactionStatus, { bg: string; dot: string; label: string }> = {
  draft:     { bg: "bg-slate-500/15 text-slate-300 ring-slate-400/30",       dot: "bg-slate-400",   label: "Draft" },
  active:    { bg: "bg-emerald-500/15 text-emerald-300 ring-emerald-400/30", dot: "bg-emerald-400", label: "Active" },
  on_hold:   { bg: "bg-amber-500/15 text-amber-300 ring-amber-400/30",       dot: "bg-amber-400",   label: "On hold" },
  completed: { bg: "bg-blue-500/15 text-blue-300 ring-blue-400/30",          dot: "bg-blue-400",    label: "Completed" },
  withdrawn: { bg: "bg-gray-500/15 text-gray-400 ring-gray-400/30",          dot: "bg-gray-400",    label: "Withdrawn" },
};

const STATUS_PILL: Record<TransactionStatus, string> = {
  draft:     "",
  active:    "agent-pill-active",
  on_hold:   "agent-pill-hold",
  completed: "agent-pill-completed",
  withdrawn: "agent-pill-withdrawn",
};

const STATUS_LABEL: Record<TransactionStatus, string> = {
  draft: "Draft", active: "Active", on_hold: "On hold", completed: "Completed", withdrawn: "Withdrawn",
};

const TRACK_BAR: Record<string, string> = {
  on_track:  "bg-emerald-500",
  at_risk:   "bg-amber-400",
  off_track: "bg-red-500",
  unknown:   "bg-blue-400",
  on_hold:   "bg-slate-300", // neutral grey  file is frozen, no track signal
};

const TRACK_PILL: Record<string, { label: string; color: string; bg: string }> = {
  on_track:  { label: "On track",   color: "#047857", bg: "rgba(16, 185, 129, 0.14)" },
  at_risk:   { label: "At risk",    color: "#b45309", bg: "rgba(245, 158, 11, 0.14)" },
  off_track: { label: "Off track",  color: "#b91c1c", bg: "rgba(220, 38, 38, 0.14)"  },
  unknown:   { label: "Just started", color: "#1d4ed8", bg: "rgba(59, 130, 246, 0.12)" },
  on_hold:   { label: "On hold",    color: "#475569", bg: "rgba(100, 116, 139, 0.14)" },
};

function formatPrice(pence: number | null): string | null {
  if (!pence) return null;
  return "£" + (pence / 100).toLocaleString("en-GB", { maximumFractionDigits: 0 });
}

function daysUntil(date: Date): number {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const d = new Date(date);
  d.setHours(0, 0, 0, 0);
  return Math.round((d.getTime() - today.getTime()) / 86400000);
}

function formatTenure(t: Tenure): string {
  return t === "leasehold" ? "Leasehold" : "Freehold";
}

function formatPurchaseType(p: PurchaseType): string {
  return { mortgage: "Mortgage", cash_buyer: "Cash buyer", cash_from_proceeds: "Cash from Proceeds" }[p] ?? p;
}

function formatElapsed(from: Date): string {
  // Calendar days, not 24-hour blocks: a file added yesterday evening reads
  // "1 day elapsed" this morning, never "Landed today" across midnight.
  const startOfToday = new Date().setHours(0, 0, 0, 0);
  const startOfFrom = new Date(from).setHours(0, 0, 0, 0);
  const days = Math.max(0, Math.round((startOfToday - startOfFrom) / 86400000));
  const weeks = Math.floor(days / 7);
  const remDays = days - weeks * 7;
  if (weeks === 0) {
    if (days === 0) return "Landed today";
    return days === 1 ? "1 day elapsed" : `${days} days elapsed`;
  }
  const weekLabel = weeks === 1 ? "1 week" : `${weeks} weeks`;
  if (remDays === 0) return `${weekLabel} elapsed`;
  const dayLabel = remDays === 1 ? "1 day" : `${remDays} days`;
  return `${weekLabel} ${dayLabel} elapsed`;
}

// Inline progress bar for the hero — replaces the old ring (2026-08-08
// redesign). Animated fill on mount (900ms, matches the ring's sweep),
// honours prefers-reduced-motion.
// Mobile / tablet (< md): the status sits top-left and "X% complete" top-right,
// both above a full-width bar. Bar + number count up together on mount.
function HeroProgressMobile({ percent, status }: { percent: number; status: ReactNode }) {
  const clamped = Math.min(100, Math.max(0, percent));
  const [n, setN] = useState(0);
  useEffect(() => {
    if (typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) {
      setN(clamped);
      return;
    }
    let raf = 0;
    const start = performance.now();
    const dur = 850;
    const tick = (t: number) => {
      const p = Math.min(1, (t - start) / dur);
      const eased = 1 - Math.pow(1 - p, 3);
      setN(Math.round(eased * clamped));
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [clamped]);
  return (
    <div>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 16 }}>
        {status}
        <p style={{ margin: 0, fontSize: 12, color: "var(--agent-text-muted)", whiteSpace: "nowrap" }}>
          <span style={{ fontWeight: 600, color: "var(--agent-text-primary)", fontVariantNumeric: "tabular-nums" }}>{n}%</span> complete
        </p>
      </div>
      <div style={{ marginTop: 10, height: 5, borderRadius: 999, background: "var(--agent-hero-track)", overflow: "hidden" }}>
        <div style={{ height: "100%", borderRadius: 999, background: "var(--agent-coral)", width: `${Math.max(n, n > 0 ? 2 : 0)}%` }} />
      </div>
    </div>
  );
}

// Desktop variant: bar on its own line under the address, with the "X% complete"
// label to the right of the bar rather than stacked above it.
function HeroProgressInline({ percent }: { percent: number }) {
  const clamped = Math.min(100, Math.max(0, percent));
  // Count the bar + number up together on mount (easeOutCubic). Honours reduced motion.
  const [n, setN] = useState(0);
  useEffect(() => {
    if (typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) {
      setN(clamped);
      return;
    }
    let raf = 0;
    const start = performance.now();
    const dur = 850;
    const tick = (t: number) => {
      const p = Math.min(1, (t - start) / dur);
      const eased = 1 - Math.pow(1 - p, 3);
      setN(Math.round(eased * clamped));
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [clamped]);
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
      <div style={{ width: 200, height: 5, borderRadius: 999, background: "var(--agent-hero-track)", overflow: "hidden" }}>
        <div style={{ height: "100%", borderRadius: 999, background: "var(--agent-coral)", width: `${Math.max(n, n > 0 ? 2 : 0)}%` }} />
      </div>
      <p style={{ margin: 0, fontSize: 12, color: "var(--agent-text-muted)", whiteSpace: "nowrap", flexShrink: 0 }}>
        <span style={{ fontWeight: 600, color: "var(--agent-text-primary)", fontVariantNumeric: "tabular-nums" }}>{n}%</span> complete
      </p>
    </div>
  );
}

// Stat cell for the hero's merged stat row (absorbs the old Zone-2
// TransactionStatsStrip — sale price / purchase type / tenure / expected
// exchange now live inside the hero).
function HeroStatCell({
  Icon, label, value, sensitive,
}: {
  Icon: typeof CurrencyGbp;
  label: string;
  value: string;
  sensitive?: boolean;
}) {
  return (
    <div style={{ display: "flex", alignItems: "flex-start", gap: 10, minWidth: 0 }}>
      <span style={{
        width: 32,
        height: 32,
        color: "var(--agent-coral-deep)",
        display: "inline-flex",
        alignItems: "center",
        justifyContent: "center",
        flexShrink: 0,
      }}>
        <Icon size={22} weight="regular" />
      </span>
      <span style={{ minWidth: 0 }}>
        <span
          data-sensitive={sensitive ? "true" : undefined}
          style={{
            display: "block",
            fontSize: 15,
            fontWeight: 600,
            color: "var(--agent-text-primary)",
            letterSpacing: "-0.01em",
            lineHeight: 1.25,
            fontVariantNumeric: "tabular-nums",
            whiteSpace: "nowrap",
            overflow: "hidden",
            textOverflow: "ellipsis",
          }}
        >{value}</span>
        <span style={{ display: "block", fontSize: 11, color: "var(--agent-text-muted)", marginTop: 1 }}>
          {label}
        </span>
      </span>
    </div>
  );
}

// ── "Key contacts" rail (#293) — shown only at the wide desktop breakpoint.
// Mirrors the /dev/file-desktop prototype: seller + buyer sides, each with its
// client(s) (name + phone) and the side's solicitor (firm + handler + number +
// email). The email opens the in-app composer pre-addressed to the solicitor.
function HeroContactRow({ name, roleType, sideTint, handler, phone, email, emailTitle, onEmail }: {
  name: string;
  roleType: string;
  sideTint: "vendor" | "purchaser";
  handler?: string | null;
  phone?: string | null;
  email?: string | null;
  emailTitle?: string;
  onEmail?: () => void;
}) {
  const digits = (phone ?? "").replace(/[^\d+]/g, "");
  return (
    <div style={{ display: "flex", alignItems: "flex-start", gap: 10, minWidth: 0 }}>
      <ContactAvatar contact={{ name, roleType }} sideTint={sideTint} size={34} />
      <div style={{ minWidth: 0, flex: 1, display: "flex", flexDirection: "column" }}>
        <span style={{ fontSize: 13, fontWeight: 600, color: "var(--agent-text-primary)", lineHeight: 1.3, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{name}</span>
        {handler && <span style={{ fontSize: 11.5, color: "var(--agent-text-muted)", lineHeight: 1.35 }}>{handler}</span>}
        {phone && <a href={`tel:${digits}`} style={{ fontSize: 12.5, color: "var(--agent-text-secondary)", textDecoration: "none", fontVariantNumeric: "tabular-nums", lineHeight: 1.45, width: "fit-content" }}>{phone}</a>}
        {email && onEmail && (
          <button type="button" onClick={onEmail} title={emailTitle} style={{ textAlign: "left", background: "none", border: "none", padding: 0, cursor: "pointer", fontSize: 12.5, color: "var(--agent-text-secondary)", lineHeight: 1.45, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", maxWidth: "100%" }}>{email}</button>
        )}
      </div>
    </div>
  );
}

function HeroSideGroup({ title, side, tint, onEmailSolicitor, onEmailClient }: {
  title: string;
  side: HeroSide;
  tint: "vendor" | "purchaser";
  onEmailSolicitor: (solicitor: NonNullable<HeroSolicitor>, clientNames: string[]) => void;
  onEmailClient: (contactId: string) => void;
}) {
  if (!side.clients.length && !side.solicitor) return null;
  const sol = side.solicitor;
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
      <span className="agent-eyebrow" style={{ opacity: 0.85 }}>{title}</span>
      {side.clients.map((c) => (
        <HeroContactRow
          key={c.id}
          name={c.name}
          roleType={tint}
          sideTint={tint}
          phone={c.phone}
          email={c.email}
          emailTitle={c.email ? "Email" : undefined}
          onEmail={c.email ? () => onEmailClient(c.id) : undefined}
        />
      ))}
      {sol && (
        <HeroContactRow
          name={sol.firm || sol.handler || "Solicitor"}
          roleType="solicitor"
          sideTint={tint}
          handler={sol.handler}
          phone={sol.phone}
          email={sol.email}
          onEmail={sol.email ? () => onEmailSolicitor(sol, side.clients.map((c) => c.name)) : undefined}
        />
      )}
    </div>
  );
}

// Injected once: the contact-deck motion — the swap fade-up, the hover colour
// wash, the swap-arrow rotate — plus the overlapping-avatar rings. Keyframes and
// pseudo-states can't be expressed inline, so they live here (scoped by class).
function useHeroContactDeckCss() {
  useEffect(() => {
    if (typeof document === "undefined" || document.getElementById("hero-contact-deck-css")) return;
    const el = document.createElement("style");
    el.id = "hero-contact-deck-css";
    el.textContent = `
.hcd-swap{animation:hcd-swap-in .28s cubic-bezier(.22,1,.36,1);}
@keyframes hcd-swap-in{from{opacity:0;transform:translateY(7px);}to{opacity:1;transform:none;}}
@media (prefers-reduced-motion: reduce){.hcd-swap{animation:none;}}
.hcd-other{display:flex;align-items:center;gap:11px;width:100%;text-align:left;cursor:pointer;padding:9px 11px;border-radius:12px;border:0.5px solid var(--agent-border-default);background:transparent;transition:background .22s ease,border-color .22s ease;}
.hcd-other:hover{background:var(--hcd-wash);border-color:var(--hcd-border);}
.hcd-other:focus-visible{outline:none;border-color:var(--hcd-border);box-shadow:0 0 0 3px var(--hcd-wash);}
.hcd-arrows{margin-left:auto;flex-shrink:0;color:var(--agent-text-muted);transition:transform .3s cubic-bezier(.22,1,.36,1),color .22s ease;}
.hcd-other:hover .hcd-arrows,.hcd-other:focus-visible .hcd-arrows{transform:rotate(180deg);color:var(--hcd-ink);}
.hcd-other:active .hcd-arrows{transform:rotate(180deg) scale(.88);}
.hcd-avatars{display:flex;flex-shrink:0;}
.hcd-avatars>span{border-radius:50%;box-shadow:0 0 0 2px var(--agent-surface-elevated);}
`;
    document.head.appendChild(el);
  }, []);
}

// Seller = blue (info), buyer = green (success) — the app-wide side convention.
const HERO_SIDE_TINT: Record<"vendor" | "purchaser", { ink: string; wash: string; border: string }> = {
  vendor:    { ink: "var(--agent-info)",    wash: "color-mix(in srgb, var(--agent-info) 13%, transparent)",    border: "color-mix(in srgb, var(--agent-info) 42%, transparent)" },
  purchaser: { ink: "var(--agent-success)", wash: "color-mix(in srgb, var(--agent-success) 13%, transparent)", border: "color-mix(in srgb, var(--agent-success) 42%, transparent)" },
};

// The collapsed "other side" preview pinned at the foot of the rail: overlapping
// avatars (clients + solicitor, photo-with-shimmer or colour-coded fallback), a
// count, and the swap glyph. Click swaps which side the rail shows.
function HeroOtherSideCard({ title, side, tint, onSwap }: {
  title: string;
  side: HeroSide;
  tint: "vendor" | "purchaser";
  onSwap: () => void;
}) {
  const count = side.clients.length + (side.solicitor ? 1 : 0);
  if (count === 0) return null;
  const avatars: { key: string; name: string; roleType: string }[] = [
    ...side.clients.map((c) => ({ key: c.id, name: c.name, roleType: tint })),
    ...(side.solicitor ? [{ key: "sol", name: side.solicitor.firm || side.solicitor.handler || "Solicitor", roleType: "solicitor" }] : []),
  ];
  const shown = avatars.slice(0, 4);
  const extra = avatars.length - shown.length;
  const t = HERO_SIDE_TINT[tint];
  return (
    <button
      type="button"
      onClick={onSwap}
      className="hcd-other"
      aria-label={`Show ${title}`}
      style={{ "--hcd-wash": t.wash, "--hcd-border": t.border, "--hcd-ink": t.ink } as CSSProperties}
    >
      <div className="hcd-avatars">
        {shown.map((a, i) => (
          <span key={a.key} style={{ marginLeft: i === 0 ? 0 : -10, zIndex: shown.length - i, position: "relative" }}>
            <ContactAvatar contact={{ name: a.name, roleType: a.roleType }} sideTint={tint} size={30} />
          </span>
        ))}
        {extra > 0 && (
          <span style={{ marginLeft: -10, zIndex: 0, position: "relative", width: 30, height: 30, borderRadius: "50%", background: "var(--agent-surface-muted, rgba(45,24,16,0.06))", display: "grid", placeItems: "center", fontSize: 11, fontWeight: 700, color: "var(--agent-text-secondary)" }}>+{extra}</span>
        )}
      </div>
      <div style={{ minWidth: 0, display: "flex", flexDirection: "column", gap: 1 }}>
        <span style={{ fontSize: 12.5, fontWeight: 650, color: "var(--agent-text-primary)", lineHeight: 1.3, whiteSpace: "nowrap" }}>{title}</span>
        <span style={{ fontSize: 11, color: "var(--agent-text-muted)", lineHeight: 1.3 }}>{count} other contact{count === 1 ? "" : "s"}</span>
      </div>
      <ArrowsDownUp className="hcd-arrows" size={16} weight="bold" aria-hidden />
    </button>
  );
}

// Two-sided contact deck: one side's contacts shown at a time (default seller),
// the other previewed as a swap card at the foot. Keeps every row exactly as the
// single-side rail presented it — the deck only adds the switch.
function HeroContactsRail({ data, onEmailSolicitor, onEmailClient }: {
  data: HeroContactsResult;
  onEmailSolicitor: (solicitor: NonNullable<HeroSolicitor>, clientNames: string[]) => void;
  onEmailClient: (contactId: string) => void;
}) {
  useHeroContactDeckCss();
  const [side, setSide] = useState<"vendor" | "purchaser">("vendor");
  if (!data) return null;
  const hasAny = data.seller.clients.length || data.buyer.clients.length || data.seller.solicitor || data.buyer.solicitor;
  if (!hasAny) return null;

  const isSeller = side === "vendor";
  const active = isSeller ? data.seller : data.buyer;
  const otherKey: "vendor" | "purchaser" = isSeller ? "purchaser" : "vendor";
  const other = isSeller ? data.buyer : data.seller;
  const activeTitle = isSeller ? "Seller side" : "Buyer side";
  const otherTitle = isSeller ? "Buyer side" : "Seller side";

  return (
    <div style={{ flexGrow: 0, flexShrink: 0, flexBasis: 300, alignSelf: "stretch", borderLeft: "0.5px solid var(--agent-border-default)", padding: "18px 20px 20px", display: "flex", flexDirection: "column", gap: 16, position: "relative", zIndex: 1 }}>
      <span className="agent-eyebrow">Key contacts</span>
      {/* Active side — re-mounts on swap so the fade-up plays. */}
      <div key={side} className="hcd-swap" style={{ display: "flex", flexDirection: "column" }}>
        <HeroSideGroup title={activeTitle} side={active} tint={side} onEmailSolicitor={onEmailSolicitor} onEmailClient={onEmailClient} />
      </div>
      {/* Opposite side — pinned to the foot of the rail. */}
      <div style={{ marginTop: "auto" }}>
        <HeroOtherSideCard title={otherTitle} side={other} tint={otherKey} onSwap={() => setSide(otherKey)} />
      </div>
    </div>
  );
}

export function PropertyHero({
  address, agencyName, status, tenure, purchaseType, purchasePrice, exchangeDate, percent, onTrack, serviceType, backHref = "/dashboard", flagSlot, roundChipSlot, demoControls, assignedUserName, assignedUserImage = null, inHouseProgressor = false, inHouseProgressorName = null, inHouseProgressorImage = null, managedByName = null, managedByFullName = null, createdAt, transactionId, hideServiceTypeBadge = false, inChain = false, isAdminViewer = false, canAgentHandOver = false, canProgressorHandBack = false, handoverProgressorName = null, handoverProgressors = [], photoUrl = null, overridePredictedDate = null, exchangedDate = null, topRightSlot, exchanged = false, isShareOfFreehold = false, hasManagementPack = false,
}: Props) {
  // Live progress: on the file page the hero reads the shared source so the %
  // moves the instant a step is ticked. Falls back to the server prop anywhere
  // the provider isn't present.
  const livePercent = useFileProgress()?.percent;
  const shownPercent = livePercent ?? percent;
  // Context-aware Back: an explicit ?from= marker wins (shareable); otherwise we
  // use the origin FileBackTracker recorded for this file on the way in, so Back
  // returns you where you came from even when the link didn't add a marker. The
  // custom event re-reads once the tracker writes (resolves the initial entry).
  const fromParam = useSearchParams().get("from");
  const [trackedOrigin, setTrackedOrigin] = useState<string | null>(null);
  useEffect(() => {
    if (fromParam || !transactionId) { setTrackedOrigin(null); return; }
    const read = () => setTrackedOrigin(readFileOrigin(transactionId));
    read();
    window.addEventListener(FILE_ORIGIN_EVENT, read);
    return () => window.removeEventListener(FILE_ORIGIN_EVENT, read);
  }, [fromParam, transactionId]);
  const back = resolveBackTarget(fromParam ?? trackedOrigin);
  const [line1, ...rest] = address.split(",");
  const line2 = rest.join(",").trim();
  const barColor = TRACK_BAR[onTrack];
  const days = exchangeDate ? daysUntil(new Date(exchangeDate)) : null;
  const price = formatPrice(purchasePrice);
  const [switchModalOpen, setSwitchModalOpen] = useState(false);
  // Property-photo controller — called unconditionally (rules of hooks). Only
  // the agent hero below renders its controls; the dark progressor hero and
  // the no-transaction help preview ignore it.
  const photo = usePropertyPhoto(transactionId ?? "", photoUrl);
  // Fade the photo in only once its pixels are actually decoded (not merely when
  // hasPhoto flips), so it never fades in a half-loaded image and "pops".
  const [photoLoaded, setPhotoLoaded] = useState(false);
  // A photo that fails to load (weak signal, an expired link) used to leave the
  // hero totally blank: the <img> had no onError, so it stayed invisible while
  // the location map was suppressed (hasPhoto is still true). Now a failed load
  // retries a few times with backoff, and if it still won't come we fall back to
  // the postcode map — the same visual the no-photo state already shows.
  const MAX_PHOTO_RETRIES = 3;
  const [photoAttempt, setPhotoAttempt] = useState(0);
  const [photoFailed, setPhotoFailed] = useState(false);
  const photoRetryTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    setPhotoLoaded(false);
    setPhotoAttempt(0);
    setPhotoFailed(false);
    return () => { if (photoRetryTimer.current) clearTimeout(photoRetryTimer.current); };
  }, [photo.displayUrl]);
  // Regained connection → give a given-up photo a fresh set of tries.
  useEffect(() => {
    if (typeof window === "undefined") return;
    const onOnline = () => { setPhotoFailed(false); setPhotoAttempt(0); };
    window.addEventListener("online", onOnline);
    return () => window.removeEventListener("online", onOnline);
  }, []);
  function handlePhotoError() {
    if (photoAttempt >= MAX_PHOTO_RETRIES) { setPhotoFailed(true); return; }
    if (photoRetryTimer.current) clearTimeout(photoRetryTimer.current);
    photoRetryTimer.current = setTimeout(() => setPhotoAttempt((x) => x + 1), 400 * 2 ** photoAttempt);
  }
  // Which breakpoint is live, so the location map mounts in exactly ONE of the
  // two responsive layers (both are in the DOM via CSS; two maplibre instances
  // would fight). null until measured → neither renders for a tick.
  const [isDesktop, setIsDesktop] = useState<boolean | null>(null);
  useEffect(() => {
    const mq = window.matchMedia("(min-width: 768px)");
    const update = () => setIsDesktop(mq.matches);
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, []);
  // "Key contacts" rail — only at >=1500px (below that the hero facts fill the
  // width). Contacts are fetched lazily the first time the rail is shown, so
  // narrow views never run the query. The solicitor email opens the composer.
  const [heroWide, setHeroWide] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia("(min-width: 1500px)");
    const update = () => setHeroWide(mq.matches);
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, []);
  const [heroContacts, setHeroContacts] = useState<HeroContactsResult>(null);
  const heroContactsLoadedRef = useRef(false);
  useEffect(() => {
    if (!heroWide || !transactionId || heroContactsLoadedRef.current) return;
    heroContactsLoadedRef.current = true;
    getFileHeroContactsAction(transactionId).then(setHeroContacts).catch(() => {});
  }, [heroWide, transactionId]);
  const [heroComposePrefill, setHeroComposePrefill] = useState<ComposePrefill | null>(null);
  const [heroComposeToIds, setHeroComposeToIds] = useState<string[] | null>(null);
  // Every small screen (tablet + mobile, i.e. below the 768px desktop break)
  // now uses the kebab menu for the hero actions, so the 3-dot control is
  // present on tablet too and the standalone photo pills can hide below 768px.
  const postcode = extractPostcode(address);
  // Empty state shows the location map when we can place it; otherwise the
  // branded add-photo circle (foreign/missing postcode). A photo that failed to
  // load falls back to the same map, so the hero is never blank.
  const showMap = (!photo.hasPhoto || photoFailed) && !!postcode;
  const canSwitchService = (isAdminViewer || canAgentHandOver || canProgressorHandBack) && !!transactionId && !!serviceType && !hideServiceTypeBadge;
  const isAgent = backHref === "/agent/transactions" || backHref === "/agent/dashboard";

  if (isAgent) {
    // ─────────────────────────────────────────────────────────────────
    // Agent path (light warm cream + coral).
    // 2026-08-08 hero redesign (founder mock): property photo fills the
    // left of an elevated card and fades into the surface; content
    // column on the right carries status + progress bar, big address,
    // a 4-cell stat row (absorbs the old Zone-2 stats strip: price /
    // purchase type / tenure / expected exchange), then a meta row
    // (managing agent, file age + added date, service-type pill, round
    // chip). Role-gated header controls float top-right via
    // topRightSlot. No photo → coral gradient + house glyph fallback
    // in the same slot.
    // ─────────────────────────────────────────────────────────────────
    const elapsedText = createdAt ? formatElapsed(new Date(createdAt)) : null;
    const exchangeStat = overridePredictedDate ?? exchangeDate;

    // Service-type pill — same behaviour as before the redesign: static
    // label for most users; admins get the hover-swap control that opens
    // the confirm-and-switch modal.
    const servicePill = !hideServiceTypeBadge && serviceType && (() => {
      const isSelf = serviceType === "self_managed";
      // An outsourced file managed by an external progression business (not TSP)
      // names that business instead of "TSP". The name is capped with an
      // ellipsis so a long business name can't blow the pill out; the full name
      // sits on the hover tooltip (title) below.
      const isProgressorManaged = !isSelf && !!managedByName;
      const nameClamp: React.CSSProperties = {
        display: "inline-block",
        maxWidth: 160,
        overflow: "hidden",
        textOverflow: "ellipsis",
        whiteSpace: "nowrap",
        verticalAlign: "bottom",
      };
      // Critique #129: TSP rebrand. Outsourced = a solid-coral pill reading
      // "Managed by TSP" on desktop/tablet, "TSP managed" on mobile; in-house =
      // a quiet neutral outline ("In-house") that turns coral on hover. For an
      // external-progressor file the pill names that business.
      const label: React.ReactNode = isSelf ? "In-house" : isProgressorManaged ? (
        <>
          <span className="hidden md:inline">Managed by <span style={nameClamp}>{managedByName}</span></span>
          {/* Clamp lives on an INNER span so the outer md:hidden can win. An
              inline `display` on this span would override md:hidden (inline
              style beats the utility class) and the mobile label would also
              show on desktop — the "name rendered twice" bug. */}
          <span className="md:hidden"><span style={{ ...nameClamp, maxWidth: 120 }}>{managedByName}</span></span>
        </>
      ) : (
        <>
          <span className="hidden md:inline">Managed by TSP</span>
          <span className="md:hidden">TSP managed</span>
        </>
      );
      const baseStyle: React.CSSProperties = {
        fontSize: 11,
        fontWeight: 600,
        borderRadius: 999,
        padding: "4px 10px",
        whiteSpace: "nowrap",
        ...(isSelf
          ? { color: "var(--agent-text-secondary)", background: "transparent", border: "1px solid var(--agent-border-strong)" }
          : { color: "#fff", background: "linear-gradient(180deg, var(--agent-coral), var(--agent-coral-deep))", border: "1px solid transparent", boxShadow: "inset 0 1px 0 rgba(255,255,255,0.28), 0 1px 3px rgba(var(--agent-coral-rgb), 0.30)" }),
      };
      if (!canSwitchService) {
        return <span style={baseStyle} title={isProgressorManaged ? (managedByFullName ?? undefined) : undefined}>{label}</span>;
      }
      return (
        <button
          type="button"
          onClick={() => setSwitchModalOpen(true)}
          title={isSelf ? (handoverProgressorName ? `Hand to ${handoverProgressorName}` : (handoverProgressors && handoverProgressors.length > 0 ? "Hand over" : "Switch to TSP")) : "Switch to in-house"}
          className="v2-swap-btn"
          onMouseEnter={(e) => {
            if (isSelf) { e.currentTarget.style.borderColor = "var(--agent-coral)"; e.currentTarget.style.color = "var(--agent-coral-deep)"; }
            else { e.currentTarget.style.filter = "brightness(1.05)"; e.currentTarget.style.boxShadow = "inset 0 1px 0 rgba(255,255,255,0.28), 0 3px 8px rgba(var(--agent-coral-rgb), 0.34)"; }
          }}
          onMouseLeave={(e) => {
            if (isSelf) { e.currentTarget.style.borderColor = "var(--agent-border-strong)"; e.currentTarget.style.color = "var(--agent-text-secondary)"; }
            else { e.currentTarget.style.filter = ""; e.currentTarget.style.boxShadow = "inset 0 1px 0 rgba(255,255,255,0.28), 0 1px 3px rgba(var(--agent-coral-rgb), 0.30)"; }
          }}
          style={{
            ...baseStyle,
            cursor: "pointer",
            display: "inline-flex",
            alignItems: "center",
            fontFamily: "inherit",
            transition: "filter 160ms ease, box-shadow 160ms ease, border-color 160ms ease, color 160ms ease",
          }}
        >
          {label}
          {/* Arrow collapses to 0-width at rest via .v2-swap-arrow (CSS in
              agent-system.css). Expands + rotates on hover so the pill
              sizes to just the label unless the user hovers. */}
          <span className="v2-swap-arrow" aria-hidden>⇄</span>
        </button>
      );
    })();

    // Property photo (2026-08-21, animated). Empty state: a narrow left zone
    // holding the hollow add-circle, so the content sits further left. Adding a
    // photo widens the zone 168px -> 380px (flex-basis transition) — the
    // content column reflows rightward as one motion — while the photo fills
    // the zone (width 100%) and fades in; the circle fades out. The photo width
    // tracks the zone so the soft right-edge fade always lands at the visible
    // edge (a fixed 380px width used to be clipped by the fluid zone, cutting
    // the fade short and making the photo look hard-edged at 100% zoom).
    // Removing runs the exact reverse. displayUrl lags hasPhoto so the photo
    // can wipe out before its <img> unmounts.
    const EASE = "cubic-bezier(0.4, 0, 0.2, 1)";
    // Same 380px zone in BOTH states so the layout never reflows — a photo, or a
    // location map, or (no postcode) the add circle. The map sits under the photo
    // and shares its right-edge mask, so add/remove cross-fades over it.
    const photoColumnDesktop = transactionId ? (
      <div className="hidden md:block" style={{
        position: "relative",
        flexGrow: 0,
        flexShrink: 1,
        flexBasis: 380,
        minWidth: 240,
        alignSelf: "stretch",
        overflow: "hidden",
      }}>
        {showMap && isDesktop === true && (
          <div style={{
            position: "absolute", inset: 0,
            maskImage: "linear-gradient(to right, #000 55%, transparent 100%)",
            WebkitMaskImage: "linear-gradient(to right, #000 55%, transparent 100%)",
          }}>
            <PropertyLocationMap postcode={postcode} />
          </div>
        )}
        {photo.displayUrl && (
          // eslint-disable-next-line @next/next/no-img-element
          <img key={photoAttempt} src={photo.displayUrl} alt="" onLoad={() => setPhotoLoaded(true)} onError={handlePhotoError} style={{
            position: "absolute", left: 0, top: 0, height: "100%", width: "100%",
            objectFit: "cover",
            opacity: photo.hasPhoto && photoLoaded ? 1 : 0,
            maskImage: "linear-gradient(to right, #000 55%, transparent 100%)",
            WebkitMaskImage: "linear-gradient(to right, #000 55%, transparent 100%)",
            transition: `opacity 560ms ${EASE}`,
            pointerEvents: "none",
          }} />
        )}
        {/* No-postcode fallback: keep the branded add circle centred. */}
        {!photo.hasPhoto && !postcode && (
          <div style={{
            position: "absolute", inset: 0,
            display: "flex", alignItems: "center", justifyContent: "center",
          }}>
            <AddPhotoCircle onClick={photo.triggerUpload} busy={photo.busy} size={120} />
          </div>
        )}
      </div>
    ) : null;

    const photoLayerMobile = transactionId ? (
      <div className="md:hidden" style={{
        position: "relative", overflow: "hidden",
        height: (photo.hasPhoto || showMap) ? 148 : 132,
        transition: `height 460ms ${EASE}`,
      }}>
        {showMap && isDesktop === false && (
          <div style={{
            position: "absolute", inset: 0,
            maskImage: "linear-gradient(to bottom, #000 50%, transparent 100%)",
            WebkitMaskImage: "linear-gradient(to bottom, #000 50%, transparent 100%)",
          }}>
            <PropertyLocationMap postcode={postcode} />
          </div>
        )}
        {photo.displayUrl && (
          // eslint-disable-next-line @next/next/no-img-element
          <img key={photoAttempt} src={photo.displayUrl} alt="" onLoad={() => setPhotoLoaded(true)} onError={handlePhotoError} style={{
            position: "absolute", inset: 0, width: "100%", height: "100%", objectFit: "cover",
            opacity: photo.hasPhoto && photoLoaded ? 1 : 0,
            maskImage: "linear-gradient(to bottom, #000 50%, transparent 100%)",
            WebkitMaskImage: "linear-gradient(to bottom, #000 50%, transparent 100%)",
            transition: `opacity 460ms ${EASE}`,
            pointerEvents: "none",
          }} />
        )}
        {/* No-postcode fallback: the branded add circle, centred. */}
        {!photo.hasPhoto && !postcode && (
          <div style={{
            position: "absolute", inset: 0,
            display: "flex", alignItems: "center", justifyContent: "center",
          }}>
            <AddPhotoCircle onClick={photo.triggerUpload} busy={photo.busy} size={100} />
          </div>
        )}
        {/* Add-photo pill over the map (mobile — the desktop pill is hidden
            below 640px, so the mobile map needs its own). */}
        {showMap && (
          <button
            type="button"
            onClick={photo.triggerUpload}
            disabled={photo.busy}
            style={{
              position: "absolute", bottom: 12, left: 12, zIndex: 2,
              display: "inline-flex", alignItems: "center", gap: 6,
              fontSize: 12, fontWeight: 600, padding: "6px 12px", borderRadius: 999,
              border: "none", cursor: photo.busy ? "wait" : "pointer", color: "#fff",
              background: "rgba(15,23,42,0.42)", backdropFilter: "blur(8px)", WebkitBackdropFilter: "blur(8px)",
              fontFamily: "inherit",
            }}
          >
            <Camera size={13} weight="regular" />
            {photo.busy ? "Uploading…" : "Add photo"}
          </button>
        )}
      </div>
    ) : null;

    return (
      // Design Lab: `property-hero`. Default v27 (Classic frost bar,
      // Bespoke family) per Ellis's final pick set, 2026-08-08 evening
      // pass. Ellis's DB pick still overrides this.
      <GlassCard glassId="property-hero" label="Property hero" defaultVariant="v27" style={{
        position: "relative",
        borderRadius: 18,
        overflow: "hidden",
      }}>
        {/* Mobile photo strip (or the add-photo circle when empty) — stacks
            above the content. */}
        {photoLayerMobile}

        {/* Desktop card body: flex row — photo column (full-bleed photo or
            the add circle) on the left, content column takes the rest. */}
        <div className="md:flex" style={{ position: "relative" }}>
          {photoColumnDesktop}

          {/* Content column: takes all remaining space; minWidth: 0 lets
              its children (h1, stat labels) shrink honourably rather than
              refusing to fit and blowing out the flex layout. */}
          <div style={{
            flex: "1 1 auto",
            minWidth: 0,
            position: "relative",
            zIndex: 1,
            padding: "18px 22px 20px",
          }}>
          {/* Status + progress row. Top padding on desktop clears the
              floating top-right controls. */}
          <div className="md:pt-8">
            {demoControls && <div style={{ marginBottom: 12 }}>{demoControls}</div>}
            {/* Desktop: status only — the bar sits beside the postcode below. */}
            <div className="hidden md:flex" style={{ alignItems: "center" }}>
              {transactionId
                ? <StatusControl transactionId={transactionId} currentStatus={status} inChain={inChain} />
                : <span className={`agent-pill ${STATUS_PILL[status]}`}>{STATUS_LABEL[status]}</span>
              }
            </div>
            {/* Mobile / tablet: status (left) + % (right) over a full-width bar. */}
            <div className="md:hidden">
              <HeroProgressMobile
                percent={shownPercent}
                status={transactionId
                  ? <StatusControl transactionId={transactionId} currentStatus={status} inChain={inChain} />
                  : <span className={`agent-pill ${STATUS_PILL[status]}`}>{STATUS_LABEL[status]}</span>}
              />
            </div>
          </div>

          {/* Address — inline-editable; on desktop the progress bar sits beside the postcode */}
          {transactionId ? (
            <HeroAddressEdit
              transactionId={transactionId}
              address={address}
              trailing={<div className="hidden md:block"><HeroProgressInline percent={shownPercent} /></div>}
            />
          ) : (
            <>
              <h1
                data-sensitive="true"
                style={{
                  fontSize: "clamp(28px, 3.4vw, 44px)",
                  fontWeight: 440,
                  color: "var(--agent-text-primary)",
                  margin: "14px 0 0",
                  letterSpacing: "-0.032em",
                  lineHeight: 1.06,
                }}
              >
                {line1}
              </h1>
              {line2 && (
                <p
                  data-sensitive="true"
                  style={{
                    margin: "6px 0 0",
                    fontSize: 15,
                    color: "var(--agent-text-muted)",
                    lineHeight: 1.35,
                  }}
                >
                  {line2}
                </p>
              )}
            </>
          )}

          {/* Stat row — absorbs the old Zone-2 stats strip.
              Desktop: flex-wrap with auto-sized cells. Each cell takes
              exactly the width its content needs (icon + label + value);
              cells wrap to a second row if the container gets too narrow.
              This replaces the equal-grid approach — no cell can dominate
              and truncate its neighbours; long values like
              "Cash from Proceeds" or "21 Oct 2026" render in full.
              Mobile: 2-col grid keeps the compact symmetrical layout. */}
          <div
            className="grid grid-cols-2 gap-x-4 gap-y-4 md:flex md:flex-wrap md:gap-x-6"
            style={{ marginTop: 20 }}
          >
            {transactionId ? (
              <HeroSaleFields
                transactionId={transactionId}
                purchasePrice={purchasePrice ?? null}
                purchaseType={purchaseType ?? null}
                tenure={tenure ?? null}
                isShareOfFreehold={isShareOfFreehold}
                hasManagementPack={hasManagementPack}
                exchanged={exchanged}
              />
            ) : (
              <>
                <HeroStatCell Icon={CurrencyGbp} label="Sale price" value={price ?? "–"} sensitive />
                <HeroStatCell Icon={UserCircle} label="Purchase type" value={purchaseType ? formatPurchaseType(purchaseType) : "–"} />
                <HeroStatCell Icon={HouseSimple} label="Tenure" value={tenure ? formatTenure(tenure) : "–"} />
              </>
            )}
            {transactionId ? (
              <HeroExchangeCell
                transactionId={transactionId}
                predictedDate={exchangeDate ?? null}
                overrideDate={overridePredictedDate ? new Date(overridePredictedDate) : null}
                exchanged={exchanged}
                exchangedDate={exchangedDate ? new Date(exchangedDate) : null}
              />
            ) : (
              <HeroStatCell
                Icon={CalendarBlank}
                label="Expected exchange"
                value={exchangeStat
                  ? new Date(exchangeStat).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })
                  : "–"}
              />
            )}
          </div>

          {/* Meta row — managing agent, file age, service pill, round
              chip. Divided from the stats by a hairline. */}
          <div style={{
            marginTop: 18,
            paddingTop: 14,
            borderTop: "0.5px solid var(--agent-border-default)",
            display: "flex",
            alignItems: "center",
            gap: 14,
            flexWrap: "wrap",
          }}>
            {/* "Managing this file" row.
                - With a name: coral avatar + name + subtitle.
                - Without: muted "?" chip + "Not assigned yet" as the
                  primary line, with "Managing this file" underneath as
                  the subtitle so the layout stays consistent.
                Selection logic lives in the page (service-type-aware) —
                the hero just renders whatever it's given. */}
            {inHouseProgressor ? (
              <span style={{ display: "inline-flex", alignItems: "center", gap: 16, minWidth: 0, flexWrap: "wrap" }}>
                {/* Always render the CM slot (matches the Progressor slot below):
                    an ownerless file shows "Not assigned yet", not a blank. */}
                <span style={{ display: "inline-flex", alignItems: "center", gap: 9, minWidth: 0 }}>
                  <span style={{ flexShrink: 0 }}>
                    {assignedUserName ? (
                      <UserAvatar user={{ name: assignedUserName, image: assignedUserImage }} size={32} />
                    ) : (
                      <span aria-hidden style={{ width: 32, height: 32, borderRadius: 999, background: "var(--agent-surface-overlay)", color: "var(--agent-text-muted)", display: "inline-flex", alignItems: "center", justifyContent: "center", fontSize: 15, fontStyle: "italic", flexShrink: 0 }}>?</span>
                    )}
                  </span>
                  <span style={{ minWidth: 0 }}>
                    <span style={{ display: "block", fontSize: 13, fontWeight: 600, color: assignedUserName ? "var(--agent-text-primary)" : "var(--agent-text-muted)", lineHeight: 1.25 }}>{assignedUserName ?? "Not assigned yet"}</span>
                    <span style={{ display: "block", fontSize: 11, color: "var(--agent-text-muted)" }}>Client manager</span>
                  </span>
                </span>
                <span style={{ display: "inline-flex", alignItems: "center", gap: 9, minWidth: 0 }}>
                  <span style={{ flexShrink: 0 }}>
                    {inHouseProgressorName ? (
                      <UserAvatar user={{ name: inHouseProgressorName, image: inHouseProgressorImage }} size={32} />
                    ) : (
                      <span aria-hidden style={{ width: 32, height: 32, borderRadius: 999, background: "var(--agent-surface-overlay)", color: "var(--agent-text-muted)", display: "inline-flex", alignItems: "center", justifyContent: "center", fontSize: 15, fontStyle: "italic", flexShrink: 0 }}>?</span>
                    )}
                  </span>
                  <span style={{ minWidth: 0 }}>
                    <span style={{ display: "block", fontSize: 13, fontWeight: 600, color: inHouseProgressorName ? "var(--agent-text-primary)" : "var(--agent-text-muted)", lineHeight: 1.25 }}>{inHouseProgressorName ?? "Not assigned yet"}</span>
                    <span style={{ display: "block", fontSize: 11, color: "var(--agent-text-muted)" }}>Progressor</span>
                  </span>
                </span>
              </span>
            ) : assignedUserName ? (
              <span style={{ display: "inline-flex", alignItems: "center", gap: 9, minWidth: 0 }}>
                {/* Polished branded avatar (coral person when no photo), matching
                    the header user avatar — not bespoke initials. */}
                <span style={{ flexShrink: 0 }}>
                  <UserAvatar user={{ name: assignedUserName, image: assignedUserImage }} size={32} />
                </span>
                <span style={{ minWidth: 0 }}>
                  <span style={{ display: "block", fontSize: 13, fontWeight: 600, color: "var(--agent-text-primary)", lineHeight: 1.25 }}>
                    {assignedUserName}
                  </span>
                  <span style={{ display: "block", fontSize: 11, color: "var(--agent-text-muted)" }}>
                    Managing this file
                  </span>
                </span>
              </span>
            ) : (
              <span style={{ display: "inline-flex", alignItems: "center", gap: 9, minWidth: 0 }}>
                <span aria-hidden style={{
                  width: 32,
                  height: 32,
                  borderRadius: 999,
                  background: "var(--agent-surface-overlay)",
                  color: "var(--agent-text-muted)",
                  display: "inline-flex",
                  alignItems: "center",
                  justifyContent: "center",
                  fontSize: 15,
                  fontWeight: 500,
                  flexShrink: 0,
                  fontStyle: "italic",
                }}>?</span>
                <span style={{ minWidth: 0 }}>
                  <span style={{ display: "block", fontSize: 13, fontWeight: 600, color: "var(--agent-text-muted)", lineHeight: 1.25 }}>
                    {managedByName ? "Awaiting assignment" : "Not assigned yet"}
                  </span>
                  <span style={{ display: "block", fontSize: 11, color: "var(--agent-text-muted)" }}>
                    Managing this file
                  </span>
                </span>
              </span>
            )}
            {elapsedText && (
              <span style={{ display: "inline-flex", alignItems: "center", gap: 9 }}>
                <span aria-hidden style={{
                  width: 32,
                  height: 32,
                  color: "var(--agent-text-muted)",
                  display: "inline-flex",
                  alignItems: "center",
                  justifyContent: "center",
                  flexShrink: 0,
                }}><Clock size={21} /></span>
                <span>
                  <span style={{ display: "block", fontSize: 13, fontWeight: 600, color: "var(--agent-text-primary)", lineHeight: 1.25 }}>
                    {elapsedText.replace(" elapsed", "")}
                  </span>
                  <span style={{ display: "block", fontSize: 11, color: "var(--agent-text-muted)" }}>
                    {createdAt ? `Added ${formatDate(createdAt)}` : "File age"}
                  </span>
                </span>
              </span>
            )}
            <span style={{ marginLeft: "auto", display: "inline-flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
              {servicePill}
              {roundChipSlot}
            </span>
          </div>

          {flagSlot}
          </div>
          {transactionId && heroWide && (
            <HeroContactsRail
              data={heroContacts}
              onEmailSolicitor={(sol, clientNames) => setHeroComposePrefill({
                transactionId,
                to: [{ email: sol.email ?? "", name: sol.handler || sol.firm || undefined }],
                cc: sol.secondaryEmail ? [{ email: sol.secondaryEmail }] : undefined,
                subject: solicitorEmailSubject(address, clientNames),
                bodyHtml: "",
              })}
              onEmailClient={(contactId) => setHeroComposeToIds([contactId])}
            />
          )}
        </div>
        {(heroComposePrefill || heroComposeToIds) && (
          <ComposeEmailModal
            open
            onClose={() => { setHeroComposePrefill(null); setHeroComposeToIds(null); }}
            initialTransactionId={heroComposeToIds ? transactionId : undefined}
            initialToContactIds={heroComposeToIds}
            prefill={heroComposePrefill}
            initialSaleHint={{
              line1: address.split(",")[0]?.trim() || address,
              location: address.split(",").slice(1).join(",").trim(),
              photoUrl,
            }}
          />
        )}

        {/* Back link — floats over the photo corner. Glass pill so it
            stays readable over any photo; darker treatment when a real
            photo is behind it. Positioned absolute against the outer
            card (which is position: relative), so its position is
            unaffected by the flex-row split above. */}
        <Link
          href={back.href}
          style={{
            position: "absolute",
            top: 14,
            left: 14,
            zIndex: 2,
            display: "inline-flex",
            alignItems: "center",
            gap: 6,
            fontSize: 12,
            fontWeight: 600,
            textDecoration: "none",
            padding: "6px 12px",
            borderRadius: 999,
            color: photo.hasPhoto ? "#fff" : "var(--agent-text-secondary)",
            background: photo.hasPhoto ? "rgba(15,23,42,0.38)" : "var(--agent-surface-overlay)",
            backdropFilter: photo.hasPhoto ? "blur(8px)" : undefined,
            WebkitBackdropFilter: photo.hasPhoto ? "blur(8px)" : undefined,
            transition: "color 400ms ease, background 400ms ease",
          }}
        >
          <ArrowLeft size={13} weight="bold" />
          {back.label}
        </Link>

        {/* Hidden file input — shared by the desktop + mobile add circles. */}
        {transactionId && (
          <input
            ref={photo.inputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp,image/heic,image/heif"
            onChange={photo.onFile}
            style={{ display: "none" }}
          />
        )}

        {/* Remove-photo pill — positioned via .hero-remove-photo: bottom-left
            over the photo on desktop, top-right under the email-settings pill
            on tablet, hidden on mobile (File setup tab still has it). Fades
            in (delayed, after the zone widens) when a photo is set; fades out
            quickly when removing. */}
        {transactionId && (
          <button
            type="button"
            onClick={photo.remove}
            disabled={photo.busy || !photo.hasPhoto}
            aria-hidden={!photo.hasPhoto}
            className="hero-remove-photo"
            style={{
              zIndex: 2,
              display: "inline-flex",
              alignItems: "center",
              gap: 6,
              fontSize: 12,
              fontWeight: 600,
              padding: "6px 12px",
              borderRadius: 999,
              border: "none",
              cursor: photo.busy ? "wait" : "pointer",
              color: "#fff",
              background: "rgba(15,23,42,0.42)",
              backdropFilter: "blur(8px)",
              WebkitBackdropFilter: "blur(8px)",
              fontFamily: "inherit",
              opacity: photo.hasPhoto ? 1 : 0,
              pointerEvents: photo.hasPhoto ? "auto" : "none",
              transition: photo.hasPhoto ? "opacity 360ms ease 240ms" : "opacity 220ms ease",
            }}
          >
            <Trash size={13} weight="regular" />
            Remove photo
          </button>
        )}

        {/* Add-photo pill — shown over the location map (empty state), in the
            same spot the Remove pill uses when a photo is present. Dark glass so
            it reads over the light map. */}
        {transactionId && (
          <button
            type="button"
            onClick={photo.triggerUpload}
            disabled={photo.busy}
            aria-hidden={!showMap}
            className="hero-remove-photo"
            style={{
              zIndex: 2,
              display: "inline-flex",
              alignItems: "center",
              gap: 6,
              fontSize: 12,
              fontWeight: 600,
              padding: "6px 12px",
              borderRadius: 999,
              border: "none",
              cursor: photo.busy ? "wait" : "pointer",
              color: "#fff",
              background: "rgba(15,23,42,0.42)",
              backdropFilter: "blur(8px)",
              WebkitBackdropFilter: "blur(8px)",
              fontFamily: "inherit",
              opacity: showMap ? 1 : 0,
              pointerEvents: showMap ? "auto" : "none",
              transition: showMap ? "opacity 360ms ease 240ms" : "opacity 220ms ease",
            }}
          >
            <Camera size={13} weight="regular" />
            {photo.busy ? "Uploading…" : "Add photo"}
          </button>
        )}

        {/* Role-gated header controls (AI summary + portal emails) —
            top-right, on a soft glass strip so they read over photo or
            surface alike. Hidden when the page passes nothing. */}
        {/* Desktop: Settings pill pinned top-right (unchanged). On smaller
            screens the settings + photo actions move into HeroSmallControls
            (icon cluster on tablet, kebab menu on mobile) so they no longer
            stack awkwardly. Branch by breakpoint so the settings drawer only
            ever mounts once. */}
        {topRightSlot && isDesktop !== false && (
          <div className="agent-hero-topright" style={{
            position: "absolute",
            top: 14,
            right: 14,
            zIndex: 2,
            display: "flex",
            alignItems: "center",
            gap: 8,
          }}>
            {transactionId && <FileSummaryButton transactionId={transactionId} />}
            {transactionId && <StickyAddButton transactionId={transactionId} />}
            {topRightSlot}
          </div>
        )}
        {isDesktop === false && (
          <HeroSmallControls
            settingsSlot={topRightSlot}
            transactionId={transactionId}
            hasPhoto={photo.hasPhoto}
            showMap={showMap}
            busy={photo.busy}
            onRemove={photo.remove}
            onAdd={photo.triggerUpload}
            mobile={true}
          />
        )}

        {/* Single-instance service-type switch modal. */}
        {canSwitchService && transactionId && serviceType && (
          <SwitchServiceTypeModal
            open={switchModalOpen}
            transactionId={transactionId}
            current={serviceType}
            agentHandover={!isAdminViewer && canAgentHandOver}
            progressorName={handoverProgressorName}
            progressors={!isAdminViewer && canAgentHandOver ? handoverProgressors : []}
            pricePence={purchasePrice}
            onClose={() => setSwitchModalOpen(false)}
          />
        )}
      </GlassCard>
    );
  }

  // Dark (progressor) version — unchanged
  const statusStyle = DARK_STATUS[status];
  return (
    <div className="glass-panel-dark relative overflow-hidden">
      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          opacity: 0.045,
          backgroundImage:
            "linear-gradient(rgba(255,255,255,1) 1px, transparent 1px), " +
            "linear-gradient(90deg, rgba(255,255,255,1) 1px, transparent 1px)",
          backgroundSize: "80px 60px",
        }}
      />
      <div className="absolute -top-24 -right-16 w-80 h-80 rounded-full pointer-events-none"
        style={{ background: "radial-gradient(circle, rgba(59,130,246,0.18) 0%, transparent 65%)" }} />
      <div className="absolute -bottom-16 -left-12 w-56 h-56 rounded-full pointer-events-none"
        style={{ background: "radial-gradient(circle, rgba(99,102,241,0.12) 0%, transparent 65%)" }} />

      <div className="relative px-8 pt-6 pb-8 animate-enter">
        <div className="flex items-center justify-between mb-6">
          <div className="flex items-center gap-3">
            <Link
              href={backHref}
              className="flex items-center gap-1.5 text-xs text-slate-400 hover:text-white transition-colors"
            >
              <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M10.5 19.5L3 12m0 0l7.5-7.5M3 12h18" />
              </svg>
              Dashboard
            </Link>
            <span className="text-slate-600 text-xs">·</span>
            <span className="text-xs text-slate-500 font-medium">{agencyName}</span>
          </div>
          <span className={`inline-flex items-center gap-2 text-xs font-semibold px-3 py-1.5 rounded-full ring-1 ${statusStyle.bg}`}>
            <span className={`w-1.5 h-1.5 rounded-full ${statusStyle.dot}`} />
            {statusStyle.label}
          </span>
        </div>

        <div className="mb-5">
          <h1 data-sensitive="true" className="text-[2.125rem] font-bold text-white leading-tight tracking-tight">{line1}</h1>
          {line2 && <p data-sensitive="true" className="text-sm text-slate-400 mt-1 font-medium">{line2}</p>}
        </div>

        <div className="flex items-end justify-between gap-6 flex-wrap">
          <div>
            {price && <p data-sensitive="true" className="text-xl font-bold text-white tracking-tight mb-2.5">{price}</p>}
            <div className="flex items-center gap-2 flex-wrap">
              {tenure && (
                <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-white/12 text-slate-200 ring-1 ring-white/25">
                  {formatTenure(tenure)}
                </span>
              )}
              {purchaseType && (
                <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-white/12 text-slate-200 ring-1 ring-white/25">
                  {formatPurchaseType(purchaseType)}
                </span>
              )}
              {!hideServiceTypeBadge && serviceType === "outsourced" && (
                <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-blue-500/20 text-blue-300 ring-1 ring-blue-400/30">
                  Outsourced to us
                </span>
              )}
              {!hideServiceTypeBadge && serviceType === "self_managed" && (
                <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-emerald-500/20 text-emerald-300 ring-1 ring-emerald-400/30">
                  Self-managed
                </span>
              )}
            </div>
          </div>

          <div className="flex items-end gap-6">
            {days !== null && (
              <div className="text-right">
                <p className="text-[10px] font-semibold text-slate-500 uppercase tracking-widest mb-1.5">Exchange</p>
                <p className={`text-base font-bold tabular-nums ${
                  days < 0 ? "text-red-400" : days <= 14 ? "text-amber-400" : "text-slate-100"
                }`}>
                  {days < 0 ? `${Math.abs(days)}d overdue` : days === 0 ? "Today" : `${days}d`}
                </p>
              </div>
            )}
            <div className="min-w-[140px]">
              <div className="flex items-center justify-between mb-2">
                <p className="text-[10px] font-semibold text-slate-500 uppercase tracking-widest">Progress</p>
                <p className="text-sm font-bold text-white tabular-nums">{shownPercent}%</p>
              </div>
              <div className="h-2 bg-white/10 rounded-full overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all duration-500 ${barColor}`}
                  style={{ width: `${Math.max(shownPercent, 2)}%` }}
                />
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

