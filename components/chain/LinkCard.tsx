"use client";

import Link from "next/link";
import { useState, useEffect, useRef, Fragment, type ReactNode, type CSSProperties, type MouseEvent as ReactMouseEvent, type ChangeEvent as ReactChangeEvent } from "react";
import { Popover, PopoverMenuItem } from "@/components/ui/Popover";
import { getChainLinkStatus, chainLinkStatusLabel } from "@/lib/chain/status";
import { displayChainPosition } from "@/lib/chain/positions";
import { formatPredictedBandShort } from "@/lib/utils/format-predicted-band";
import { MEDIANS_READY } from "@/lib/services/milestone-staleness";
import { formatChainPriceFull } from "@/lib/chain/summary";
import { Pill, type PillProps } from "@/components/ui/Pill";
import { LinkArrow } from "@/components/ui/LinkArrow";
import { parseAddressForEdit } from "@/components/transactions-v2/form/AddressFields";
import { prepareImageForUpload } from "@/lib/images/prepare-upload";
import type { ChainLinkV2, ChainNodeIntel, ChainSideSummary } from "@/lib/services/chains";
import type { ChainNodeIntelInput } from "@/lib/chain/intel";
import { UserAvatar } from "@/components/ui/Avatar";
import { BrandMark } from "@/components/brand/BrandMark";
import { ChainNodeSteps } from "@/components/chain/ChainNodeSteps";
import { ChainStepTicks } from "@/components/chain/ChainStepTicks";
import { chainStepsPercent } from "@/lib/chain/check-in-steps";
import { useGlassTag } from "@/lib/glass/use-glass-tag";
import { TagInput } from "@/components/ui/TagInput";
import { motion, AnimatePresence, useReducedMotion } from "motion/react";
import { Tag, X, User, EnvelopeSimple, Phone } from "@phosphor-icons/react/dist/ssr";

function relativeTime(date: Date | string | null): string {
  if (!date) return "";
  const diff = Math.floor((Date.now() - new Date(date).getTime()) / 1000);
  if (diff < 60) return "just now";
  if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
  if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`;
  const days = Math.floor(diff / 86400);
  return `${days}d ago`;
}

// Status pill tone (theme-aware via the canonical Pill primitive). Semantics:
// your file = coral/brand, claimed = success, invited = warning,
// declined/bounced = danger, unclaimed = neutral/muted.
function statusTone(kind: ReturnType<typeof getChainLinkStatus>["kind"]): NonNullable<PillProps["tone"]> {
  switch (kind) {
    case "claimed_own":
    case "your_transaction":
      return "brand";
    case "claimed_other":
      return "success";
    case "invited":
      return "warning";
    case "bounced":
    case "declined":
      return "danger";
    default:
      return "muted";
  }
}

function ChainStatusBadge({
  status,
  label,
}: {
  status: ReturnType<typeof getChainLinkStatus>;
  label: string;
}) {
  const tone = statusTone(status.kind);
  // Coloured states get the glass treatment; the neutral "unclaimed" pill stays
  // a quiet muted chip.
  return (
    <Pill tone={tone} size="sm" glass={tone !== "muted"}>
      {status.kind === "bounced" && <span aria-hidden>⚠ </span>}
      {label}
      <span className="sr-only">Status: {label}</span>
    </Pill>
  );
}

// The neighbour's real progress is the green fill. When the viewer has confirmed
// MORE via their check-in ticks than the neighbour's system shows (overshoot >
// green), the gap fills with the primary accent at 35% — "you've heard more than
// their file reflects". Behind or level → no overshoot layer.
function ProgressBar({ percent, overshoot }: { percent: number; overshoot?: number }) {
  const clamped = Math.min(100, Math.max(0, percent));
  const over = overshoot != null ? Math.min(100, Math.max(0, overshoot)) : null;
  const showOver = over != null && over > clamped;
  return (
    <span
      className="chain-bar"
      aria-label={showOver ? `${clamped}% on their file, ${over}% you've confirmed` : `${clamped}% complete`}
      role="progressbar"
      aria-valuenow={clamped}
      aria-valuemin={0}
      aria-valuemax={100}
    >
      {showOver && <b className="chain-bar-over" style={{ width: `${over}%` }} aria-hidden />}
      <i style={{ width: `${clamped}%` }} />
    </span>
  );
}

type DirectionalState = {
  upward: string | null;   // ChainWithdrawalStatus value or null
  downward: string | null;
};

type LinkCardProps = {
  link: ChainLinkV2;
  totalLinks: number;
  currentUserId: string;
  isYourFile: boolean;
  /** Which end of the chain this link sits at, for the "· top / · bottom"
   *  position tag. Omitted for interior links and by the demo pages. */
  edge?: "top" | "bottom";
  /** Replaces the "Position X of N" line. Used for onward branches, which are
   *  not on the numbered spine (e.g. "Onward purchase"). */
  positionLabelOverride?: string;
  onResendInvite?: (linkId: string) => void;
  onEditStub?: (link: ChainLinkV2) => void;
  onDeleteStub?: (linkId: string) => void;
  /** Copy a manual share link for this (unclaimed) slot to the clipboard. Present
   *  only where the viewer may edit the stub; creates the link on first use, then
   *  re-copies the same one. Lives in the ⋯ menu. */
  onCopyShareLink?: (linkId: string) => void;
  /** Revoke this slot's manual share link. Shown in the ⋯ menu only where the
   *  viewer may edit the stub AND a link currently exists (link.hasShareLink). */
  onRevokeShareLink?: (linkId: string) => void;
  /** Move this link one step up/down the chain. Present only while the creator
   *  may reorder (all links still their own unclaimed stubs) and there's a
   *  neighbour in that direction. */
  onMoveUp?: () => void;
  onMoveDown?: () => void;
  /** Chase this neighbour's agent for an update. Present only on the stub link
   *  directly above/below the viewer's own file (a chaseable neighbour with an
   *  email); ChainView decides when to pass it. */
  onChaseNeighbour?: () => void;
  /** Add another onward purchase forking above this sale (in the ⋯ menu).
   *  Present when the viewer may add and the fork isn't at the 3-onward cap. */
  onAddOnward?: () => void;
  /** Save this node's private chain intel. Present only where the viewer may
   *  edit; the card also gates on link.canEditIntel. */
  onSaveIntel?: (linkId: string, input: ChainNodeIntelInput) => Promise<void>;
  /** Save this node's own-side tags. Present only where the viewer may edit; the
   *  card also gates on link.canEditIntel. */
  onSaveTags?: (linkId: string, tags: string[]) => Promise<void>;
  /** Add a dated chase-log entry to this node (b1ey9l). Present only where the
   *  viewer may edit; the card also gates on link.canEditIntel. */
  onAddEntry?: (linkId: string, body: string) => Promise<void>;
  /** Toggle one of the nine check-in steps on this NEIGHBOUR straight off the
   *  card — the same ChainNodeStepMark the Chains check-ins tab sets. The card
   *  renders the tick track only for a neighbour (never your own file) when this
   *  is passed. ChainDrawer owns the optimistic state + server call. */
  onToggleCheckInStep?: (linkId: string, stepKey: string, next: boolean) => void;
  /** In-flight check-in toggles, keyed `${linkId}:${stepKey}`, so the ticked
   *  node can show busy. Shared across all cards; the card picks out its own. */
  checkInStepBusy?: Set<string>;
  /** When this node is our onward purchase (above) or related sale (below), its
   *  reported-steps tracker can be ticked inline (gqu39v). Keyed to OUR file. */
  stepsDirection?: "onward" | "related";
  stepsTransactionId?: string;
  /** Upload an internal property photo for this (unclaimed) link. Present only
   *  where the viewer may edit the stub; the tile becomes a hover-camera dropzone.
   *  Resolves once the chain has refreshed with the new photo. */
  onUploadPhoto?: (linkId: string, file: File) => Promise<void>;
  /** Per-direction response state for cascade-aware badge rendering.
   *  Computed at /api/chains and passed down. Omitted → falls back to the
   *  single denormalised link.withdrawalStatus for backwards safety. */
  directional?: DirectionalState;
};

const BADGE_STYLE = {
  REMARKETING: { color: "#7c3aed", bg: "rgba(124,58,237,0.08)", border: "rgba(124,58,237,0.2)", label: "Going back to market" },
  WAITING:     { color: "#0369a1", bg: "rgba(3,105,161,0.08)",  border: "rgba(3,105,161,0.2)",  label: "Waiting for chain to reform" },
  BREAK_CHAIN: { color: "#b45309", bg: "rgba(180,83,9,0.08)",   border: "rgba(180,83,9,0.2)",   label: "Proceeding without onward purchase" },
  WITHDRAWN:   { color: "#525252", bg: "rgba(82,82,82,0.10)",   border: "rgba(82,82,82,0.25)",  label: "Withdrawn" },
} as const;

type BadgeKind = keyof typeof BADGE_STYLE;

function Badge({ kind, arrow }: { kind: BadgeKind; arrow?: "↑" | "↓" }) {
  const s = BADGE_STYLE[kind];
  return (
    <span style={{
      display: "inline-block",
      marginTop: 6,
      marginRight: 6,
      fontSize: 10,
      fontWeight: 600,
      color: s.color,
      background: s.bg,
      border: `0.5px solid ${s.border}`,
      borderRadius: 4,
      padding: "2px 6px",
    }}>
      {arrow ? `${arrow} ` : ""}{s.label}
    </span>
  );
}

// ── Shared card signals ──────────────────────────────────────────────────────
// The Timeline card and the compact Map card show the same signals; these
// helpers compute them once so the two never drift.

export type ChainCardBadge = { label: string; tone: "danger" | "info" };

// The relative-time status descriptor ("Invite sent · 2h ago", "Email bounced",
// "Agent declined · 3d ago", "Email needed", "Claimed by …"). Null when there's
// nothing time-relevant to add beyond the status pill (e.g. your own file).
export function chainStatusMeta(link: ChainLinkV2, currentUserId: string): string | null {
  const status = getChainLinkStatus(
    { transactionId: link.transactionId, claimedByUserId: link.claimedByUserId, stubAgentEmail: link.stubAgentEmail, inviteStatus: link.inviteStatus },
    currentUserId,
  );
  // The "Invited" status pill already names the invite — the meta line just
  // carries the timing, so it reads "Invited · just now" not "Invited · Invite
  // sent · just now" (critique 2026-10-02).
  if (status.kind === "invited") return relativeTime(link.inviteSentAt);
  if (status.kind === "bounced") return "Email bounced";
  if (status.kind === "declined") return `Agent declined · ${relativeTime(link.inviteDeclinedAt)}`;
  // "Email needed" is dropped — the "Add email to invite" CTA already says it.
  // claimed_other's "by {name}" is shown inline with the status, not here.
  return null;
}

// The chase-recency line ("Chased · 3d ago") for a neighbour we've chased.
export function chainChasedMeta(link: ChainLinkV2): string | null {
  return link.lastAgentChasedAt ? `Chased · ${relativeTime(link.lastAgentChasedAt)}` : null;
}

// Withdrawal / cascade badges — withdrawn, going back to market, waiting for the
// chain to reform, proceeding without an onward purchase. Direction-aware.
export function chainWithdrawalBadges(
  link: ChainLinkV2,
  directional?: { upward: string | null; downward: string | null },
): ChainCardBadge[] {
  const out: ChainCardBadge[] = [];
  const kind = (k: string | null | undefined): BadgeKind | null => (k && k in BADGE_STYLE ? (k as BadgeKind) : null);
  if (link.transaction?.status === "withdrawn") out.push({ label: "Withdrawn", tone: "danger" });
  if (link.withdrawalStatus === "WITHDRAWN" && link.transaction?.status !== "withdrawn") {
    out.push({ label: BADGE_STYLE.WITHDRAWN.label, tone: "info" });
  } else if (directional) {
    const up = kind(directional.upward); if (up) out.push({ label: `↑ ${BADGE_STYLE[up].label}`, tone: "info" });
    const down = kind(directional.downward); if (down) out.push({ label: `↓ ${BADGE_STYLE[down].label}`, tone: "info" });
  } else {
    const w = kind(link.withdrawalStatus); if (w) out.push({ label: BADGE_STYLE[w].label, tone: "info" });
  }
  return out;
}

// ── Chain-node intel (own-side private) ──────────────────────────────────────
// Expands inside the card. Read-only for viewers who may see but not edit; an
// inline form for those who may. Rendered only when there is something to show
// or the viewer may add. Trust boundary is enforced server-side (getChainV2 nulls
// intel for anyone not allowed to see it), so this component never leaks.

const STANCE_OPTIONS: {
  value: NonNullable<ChainNodeIntelInput["breakChainStance"]>;
  label: string;
  short: string;
}[] = [
  { value: "PREPARED", label: "Prepared to break the chain", short: "Will break" },
  { value: "IF_REQUIRED", label: "Would break if required", short: "May break" },
  { value: "UNWILLING", label: "Not willing to break the chain", short: "Won't break" },
];

function stanceLabel(v: string | null): string | null {
  return STANCE_OPTIONS.find((o) => o.value === v)?.label ?? null;
}
function formatCheckDate(d: Date | string | null): string {
  if (!d) return "";
  const date = new Date(d);
  if (isNaN(date.getTime())) return "";
  return date.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
}

const intelLabelStyle: CSSProperties = { display: "grid", gap: 4, fontSize: 12, fontWeight: 600, color: "var(--agent-text-muted)" };
// Composes with className="agent-field" (border, hover/focus coral, bg) so the
// chain-detail + chase-log inputs match every other field in the app.
const intelInputStyle: CSSProperties = {
  fontSize: 13,
  fontWeight: 400,
  padding: "7px 10px",
  width: "100%",
  fontFamily: "inherit",
};

function intelToForm(intel: ChainNodeIntel | null): ChainNodeIntelInput {
  return {
    breakChainStance: (intel?.breakChainStance as ChainNodeIntelInput["breakChainStance"]) ?? null,
    breakChainConditions: intel?.breakChainConditions ?? null,
    expectedTimescale: intel?.expectedTimescale ?? null,
    chainNotes: intel?.chainNotes ?? null,
  };
}

function IntelReadRows({ intel }: { intel: ChainNodeIntel }) {
  const rows: { label: string; value: string }[] = [];
  const sl = stanceLabel(intel.breakChainStance);
  if (sl) rows.push({ label: "Breaking the chain", value: sl });
  if (intel.breakChainConditions) rows.push({ label: "Conditions", value: intel.breakChainConditions });
  if (intel.expectedTimescale) rows.push({ label: "Timescale", value: intel.expectedTimescale });
  // Notes are rendered once via the unified NotesBlock (see unifiedNotes), not here.
  // "Last updated" is shown in the section header (ChainIntelBody), not as a row.
  return (
    <dl style={{ display: "grid", gridTemplateColumns: "auto 1fr", gap: "4px 12px", margin: 0, fontSize: 12 }}>
      {rows.map((r) => (
        <Fragment key={r.label}>
          <dt style={{ color: "var(--agent-text-muted)", fontWeight: 600 }}>{r.label}</dt>
          <dd style={{ margin: 0, color: "var(--agent-text-primary)", whiteSpace: "pre-wrap" }}>{r.value}</dd>
        </Fragment>
      ))}
    </dl>
  );
}

// Read-only view of the stub details entered in the add/edit drawer (agent
// contact + notes), so clicking a card shows what was typed without opening
// Edit. Only rendered to whoever may edit the stub — these are private to the
// creator (the notes field is "only you see this"). 2026-09-01.
function StubDetailsRows({ link }: { link: ChainLinkV2 }) {
  // The agent's name / email / phone, iconified. A flex-wrap row sits them on one
  // line when there's width (desktop) and stacks them when there isn't (founder
  // request 2026-12-04) — no media query needed, the wrap does it.
  const items: { key: string; icon: ReactNode; value: string }[] = [];
  if (link.stubAgentName) items.push({ key: "agent", icon: <User size={13} weight="bold" />, value: link.stubAgentName });
  if (link.stubAgentEmail) items.push({ key: "email", icon: <EnvelopeSimple size={13} weight="bold" />, value: link.stubAgentEmail });
  if (link.stubAgentPhone) items.push({ key: "phone", icon: <Phone size={13} weight="bold" />, value: link.stubAgentPhone });
  if (items.length === 0) return null;
  return (
    <div style={{ display: "flex", flexWrap: "wrap", gap: "6px 18px", fontSize: 12 }}>
      {items.map((it) => (
        <span key={it.key} style={{ display: "inline-flex", alignItems: "center", gap: 6, minWidth: 0, color: "var(--agent-text-primary)" }}>
          <span style={{ color: "var(--agent-text-muted)", flexShrink: 0, display: "grid", placeItems: "center" }}>{it.icon}</span>
          <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", fontVariantNumeric: "tabular-nums" }}>{it.value}</span>
        </span>
      ))}
    </div>
  );
}

function hasStubContactValues(link: ChainLinkV2): boolean {
  return Boolean(link.stubAgentName || link.stubAgentEmail || link.stubAgentPhone);
}

// The single, unified notes value for a link. Notes live in two places by link
// lifecycle — stubNotes (unclaimed, from the add form) and intel.chainNotes
// (claimed own file, from the details form) — but the user only ever sees one
// per link. Prefer the intel note (the editable one on your own file) and fall
// back to the stub note, so what you typed always shows here. 2026-09-01.
function unifiedNotes(link: ChainLinkV2): string {
  return ((link.intel?.chainNotes || link.stubNotes || "") as string).trim();
}

function NotesBlock({ text }: { text: string }) {
  return (
    <div style={{ fontSize: 12 }}>
      <div style={{ color: "var(--agent-text-muted)", fontWeight: 600 }}>Notes</div>
      <div style={{ color: "var(--agent-text-primary)", marginTop: 2, whiteSpace: "pre-wrap" }}>{text}</div>
    </div>
  );
}

export function hasIntelValues(intel: ChainNodeIntel | null): boolean {
  return Boolean(
    intel &&
      (intel.breakChainStance ||
        intel.breakChainConditions ||
        intel.expectedTimescale ||
        intel.chainNotes ||
        intel.lastChainCheckAt),
  );
}

// ── Chain-side summary line ──────────────────────────────────────────────────
// A compact, read-only pointer to one of a file's chain-side trackers — the
// onward purchase (seller buying on) or the related sale (buyer also selling).
// Shown only on the viewer's own sale node; the full editable card lives on the
// file overview, which this deep-links to (focusing that sub-card).
function sideStatusLabel(s: ChainSideSummary): string {
  if (s.status === "exchanged") return "Exchanged";
  if (s.status === "completed") return "Completed";
  if (!s.typeFactsSet) return "Not set up yet";
  if (s.applicableCount > 0) return `${s.completeCount} of ${s.applicableCount} steps`;
  return "In progress";
}

function SideSummaryLine({
  kind,
  summary,
  fileId,
}: {
  kind: "onward" | "related";
  summary: ChainSideSummary;
  fileId: string | null;
}) {
  const isOnward = kind === "onward";
  // Not set up = no type facts captured yet. The CTA says "Set up…", so the
  // redundant "Not set up yet" status text is dropped.
  const notSetUp = !summary.typeFactsSet;
  const detail = [summary.address, notSetUp ? "" : sideStatusLabel(summary)]
    .filter(Boolean)
    .join(" · ");
  const heading = isOnward ? "Onward purchase" : "Related sale";
  const cta = notSetUp
    ? isOnward ? "Set up onward purchase" : "Set up related sale"
    : isOnward ? "View onward" : "View related";
  return (
    <div style={{ fontSize: 12 }}>
      <div style={{ color: "var(--agent-text-muted)", fontWeight: 600 }}>{heading}</div>
      {/* Detail (address · steps) on the left, the View/Set-up link on the right of
          the same row. When the row is too narrow the link wraps underneath (to
          where it used to sit); the column gap keeps a gap between them at all
          widths, the row gap spaces them when stacked. */}
      <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", alignItems: "baseline", gap: "4px 16px", marginTop: 2 }}>
        {detail && <span style={{ color: "var(--agent-text-primary)", minWidth: 0 }}>{detail}</span>}
        {fileId && (
          // Land on the chain card on the file overview (focus this sub-card), the
          // same "take me straight to it" move as the Add-email flow.
          <Link
            href={`/agent/transactions/${fileId}?focus=${kind}`}
            className="chain-act-link chain-act-primary"
            style={{ fontWeight: 600, whiteSpace: "nowrap", flexShrink: 0 }}
            onClick={(e) => e.stopPropagation()}
          >
            {cta} <LinkArrow />
          </Link>
        )}
      </div>
    </div>
  );
}

// ── Chain-intel body ─────────────────────────────────────────────────────────
// Read rows or the inline edit form. No toggle of its own — the whole card owns
// the expand. Caller only renders this when there's something to show or the
// viewer may edit. Trust boundary enforced server-side (getChainV2 nulls intel
// for anyone not allowed to see it), so this never leaks.
function ChainIntelBody({
  link,
  onSaveIntel,
}: {
  link: ChainLinkV2;
  onSaveIntel?: (linkId: string, input: ChainNodeIntelInput) => Promise<void>;
}) {
  const intel = link.intel ?? null;
  const canEdit = (link.canEditIntel ?? false) && !!onSaveIntel;
  const hasAny = hasIntelValues(intel);

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [form, setForm] = useState<ChainNodeIntelInput>(() => intelToForm(intel));

  // "Last updated {date}" = when the chain DETAILS were last saved (stamped on
  // Save). Chase-log entries have their own dates and don't touch this.
  const lastUpdated = intel?.lastChainCheckAt ? formatCheckDate(intel.lastChainCheckAt) : null;
  const header = (
    <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", gap: 8, paddingBottom: 6, marginBottom: 2, borderBottom: "1px solid var(--agent-border-subtle)" }}>
      <span style={{ fontSize: 12.5, fontWeight: 700, color: "var(--agent-text-primary)" }}>
        Chain details
      </span>
      {lastUpdated && (
        <span style={{ fontSize: 10.5, fontWeight: 500, color: "var(--agent-text-muted)", whiteSpace: "nowrap" }}>
          Last updated {lastUpdated}
        </span>
      )}
    </div>
  );

  // Non-editors: read-only rows under the same header (or nothing when empty).
  if (!canEdit) {
    if (!hasAny || !intel) return null;
    return <div style={{ display: "grid", gap: 8 }}>{header}<IntelReadRows intel={intel} /></div>;
  }

  async function save() {
    if (!onSaveIntel) return;
    setSaving(true);
    setError(null);
    try {
      await onSaveIntel(link.id, form);
    } catch {
      setError("Couldn't save. Please try again.");
    } finally {
      setSaving(false);
    }
  }

  // b1ey9l: the editable fields are shown directly when the node is expanded —
  // no "Add/edit details" button first. Notes moved to the chase log; the manual
  // last-check picker is retired (replaced by the passive "Last updated" above).
  return (
    <div style={{ display: "grid", gap: 10, paddingTop: 2 }}>
      {header}

      <label style={intelLabelStyle}>
        Breaking the chain
        <select
          value={form.breakChainStance ?? ""}
          onChange={(e) =>
            setForm((f) => ({ ...f, breakChainStance: (e.target.value || null) as ChainNodeIntelInput["breakChainStance"] }))
          }
          className="agent-field"
          style={intelInputStyle}
          disabled={saving}
        >
          <option value="">Not established</option>
          {STANCE_OPTIONS.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
      </label>

      <label style={intelLabelStyle}>
        Conditions around breaking
        <textarea
          value={form.breakChainConditions ?? ""}
          onChange={(e) => setForm((f) => ({ ...f, breakChainConditions: e.target.value }))}
          rows={2}
          className="agent-field"
          style={{ ...intelInputStyle, resize: "vertical", lineHeight: 1.5 }}
          disabled={saving}
        />
      </label>

      <label style={intelLabelStyle}>
        Expected timescale / delays
        <input
          value={form.expectedTimescale ?? ""}
          onChange={(e) => setForm((f) => ({ ...f, expectedTimescale: e.target.value }))}
          className="agent-field"
          style={intelInputStyle}
          disabled={saving}
        />
      </label>

      {error && (
        <p role="alert" style={{ color: "var(--agent-danger)", fontSize: 12, margin: 0 }}>
          {error}
        </p>
      )}

      <div style={{ display: "flex", justifyContent: "flex-end" }}>
        <button
          type="button"
          onClick={() => void save()}
          className="chain-act-link chain-act-primary"
          disabled={saving}
          style={{ fontWeight: 600, opacity: saving ? 0.55 : undefined, cursor: saving ? "wait" : "pointer" }}
        >
          {saving ? "Saving…" : "Save details"}
        </button>
      </div>
    </div>
  );
}

// b1ey9l — the per-node chase log. Replaces the single overwrite Notes box: an
// agent types what they did and saves it as a dated entry (newest first), with
// who wrote it. Own-side only (entries are gated in getChainV2). Legacy notes
// still render via NotesBlock until the one-off migration folds them in here.
function ChainChaseLog({
  link,
  onAddEntry,
}: {
  link: ChainLinkV2;
  onAddEntry?: (linkId: string, body: string) => Promise<void>;
}) {
  const canEdit = (link.canEditIntel ?? false) && !!onAddEntry;
  const entries = link.entries ?? [];
  const [draft, setDraft] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!canEdit && entries.length === 0) return null;

  async function save() {
    const text = draft.trim();
    if (!text || !onAddEntry || saving) return;
    setSaving(true);
    setError(null);
    try {
      await onAddEntry(link.id, text);
      setDraft("");
    } catch {
      setError("Couldn't save that entry. Please try again.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="chain-chaselog" style={{ display: "grid", gap: 8 }}>
      <div style={{ fontSize: 12.5, fontWeight: 700, color: "var(--agent-text-primary)", paddingBottom: 6, borderBottom: "1px solid var(--agent-border-subtle)" }}>
        Chase log
      </div>

      {canEdit && (
        <div style={{ display: "grid", gap: 6 }}>
          <textarea
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            rows={2}
            placeholder="What did you do? e.g. Called the branch, waiting on a call back about the draft pack."
            className="agent-field"
            style={{ ...intelInputStyle, resize: "vertical", lineHeight: 1.5 }}
            disabled={saving}
          />
          {error && <p role="alert" style={{ color: "var(--agent-danger)", fontSize: 12, margin: 0 }}>{error}</p>}
          <div style={{ display: "flex", justifyContent: "flex-end" }}>
            <button
              type="button"
              onClick={() => void save()}
              className="chain-act-link chain-act-primary"
              disabled={saving || draft.trim().length === 0}
              style={{ fontWeight: 600, opacity: saving || draft.trim().length === 0 ? 0.45 : undefined, cursor: saving ? "wait" : "pointer" }}
            >
              {saving ? "Saving…" : "Save entry"}
            </button>
          </div>
        </div>
      )}

      {entries.length > 0 ? (
        <ul style={{ listStyle: "none", margin: 0, padding: 0, display: "grid", gap: 12 }}>
          {entries.map((e) => {
            const who = e.authorName?.trim() || "Progression team";
            return (
              <li key={e.id} style={{ display: "grid", gap: 5 }}>
                {/* Author (avatar + full name) left; date right, same row. */}
                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 7, minWidth: 0 }}>
                    {who === "TSP" ? <BrandMark size={22} /> : <UserAvatar user={{ name: who, image: e.authorImage }} size={22} />}
                    <span style={{ fontSize: 12, fontWeight: 600, color: "var(--agent-text-primary)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{who}</span>
                  </div>
                  <span style={{ fontSize: 10.5, fontWeight: 500, color: "var(--agent-text-muted)", whiteSpace: "nowrap", flexShrink: 0 }}>{formatEntryDate(e.createdAt)}</span>
                </div>
                <div style={{ fontSize: 12.5, color: "var(--agent-text-primary)", whiteSpace: "pre-wrap", lineHeight: 1.45 }}>{e.body}</div>
              </li>
            );
          })}
        </ul>
      ) : canEdit ? (
        <p style={{ margin: 0, fontSize: 12, color: "var(--agent-text-muted)" }}>No entries yet. Log your first update above.</p>
      ) : null}
    </div>
  );
}

// Entry timestamps arrive as ISO strings over the wire (Date type is nominal).
function formatEntryDate(v: string | Date): string {
  const d = typeof v === "string" ? new Date(v) : v;
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
}

// Whether a link has any expandable detail (onward summary, stub contact rows,
// notes, or own-side chain intel). Shared by the Timeline card and the compact
// Map card so both decide "is this expandable" identically.
export function isChainCardExpandable(link: ChainLinkV2): boolean {
  const showIntel = (link.canEditIntel ?? false) || hasIntelValues(link.intel ?? null);
  const showStubDetails = (link.canEditStub ?? false) && hasStubContactValues(link);
  const notesText = unifiedNotes(link);
  const showNotes = notesText.length > 0 && ((link.canEditStub ?? false) || (link.canEditIntel ?? false));
  // A chase log to read or add to (b1ey9l) also makes the node expandable.
  const showLog = (link.canEditIntel ?? false) || (link.entries?.length ?? 0) > 0;
  return showIntel || !!link.onwardSummary || !!link.relatedSummary || showStubDetails || showNotes || showLog;
}

// The tick draws itself; the X fades. A single circle morphs between them —
// ported from the /dev/file-desktop prototype (the approved tag interaction).
function DrawnCheck({ size = 15 }: { size?: number }) {
  const reduced = useReducedMotion() ?? false;
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.6} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <motion.path d="M4 12.5l5 5L20 6.5"
        initial={reduced ? false : { pathLength: 0, opacity: 0 }} animate={{ pathLength: 1, opacity: 1 }}
        transition={{ pathLength: { duration: 0.22, ease: [0.22, 1, 0.36, 1] }, opacity: { duration: 0.05 } }} />
    </svg>
  );
}

// The single circle control beside the tag input: morphs ✕ (nothing to save) ↔
// ✓ (changes to save). Clicking ✕ closes the editor; clicking ✓ saves. Exported so
// the compact Map card's tag editor uses the exact same control (not a second one).
export function MorphConfirm({ mode, onSave, onCancel, busy }: { mode: "save" | "cancel"; onSave: () => void; onCancel: () => void; busy?: boolean }) {
  const save = mode === "save";
  return (
    <button type="button" disabled={busy} onClick={save ? onSave : onCancel} aria-label={save ? "Save tags" : "Close"} title={save ? "Save" : "Close"}
      style={{
        width: 30, height: 30, flexShrink: 0, borderRadius: 999, display: "grid", placeItems: "center", cursor: busy ? "default" : "pointer",
        border: save ? "1px solid transparent" : "1px solid var(--agent-border-default)",
        background: save ? "var(--agent-coral-deep)" : "var(--agent-surface-muted, rgba(45,24,16,0.05))",
        color: save ? "#fff" : "var(--agent-text-secondary)",
        boxShadow: save ? "0 2px 10px rgba(var(--agent-coral-rgb),0.35)" : "0 1px 3px rgba(45,24,16,0.08)",
        opacity: busy ? 0.6 : 1,
        transition: "background .25s cubic-bezier(.22,1,.36,1), border-color .25s, color .2s, box-shadow .25s",
      }}>
      <AnimatePresence mode="wait" initial={false}>
        {save ? (
          <motion.span key="check" style={{ display: "grid" }} initial={{ opacity: 0, scale: 0.6 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.6 }} transition={{ duration: 0.14 }}><DrawnCheck /></motion.span>
        ) : (
          <motion.span key="x" style={{ display: "grid" }} initial={{ opacity: 0, scale: 0.6 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.6 }} transition={{ duration: 0.14 }}><X size={15} weight="bold" /></motion.span>
        )}
      </AnimatePresence>
    </button>
  );
}

// The card's expandable detail body: onward summary, stub contact rows, notes,
// and own-side chain intel (read rows or the inline edit form). Rendered by both
// the Timeline LinkCard and the compact Map card so they never diverge. The
// caller owns the expand/collapse animation; this is just the content.
export function ChainCardExpand({
  link,
  onSaveIntel,
  onAddEntry,
  stepsDirection,
  stepsTransactionId,
}: {
  link: ChainLinkV2;
  onSaveIntel?: (linkId: string, input: ChainNodeIntelInput) => Promise<void>;
  onAddEntry?: (linkId: string, body: string) => Promise<void>;
  // When this node is our onward purchase (above) or related sale (below), the
  // reported-steps tracker can be shown inline (gqu39v) so an agent can tick
  // steps while chasing. Keyed to OUR file (stepsTransactionId).
  stepsDirection?: "onward" | "related";
  stepsTransactionId?: string;
}) {
  const [mode, setMode] = useState<"details" | "steps">("details");
  const canShowSteps = !!stepsDirection && !!stepsTransactionId;

  const intelForCard = link.intel ?? null;
  const showIntel = (link.canEditIntel ?? false) || hasIntelValues(intelForCard);
  const onwardForCard = link.onwardSummary ?? null;
  const relatedForCard = link.relatedSummary ?? null;
  const showStubDetails = (link.canEditStub ?? false) && hasStubContactValues(link);
  const notesText = unifiedNotes(link);
  const showNotes = notesText.length > 0 && ((link.canEditStub ?? false) || (link.canEditIntel ?? false));
  const showLog = (link.canEditIntel ?? false) || (link.entries?.length ?? 0) > 0;
  const showingSteps = canShowSteps && mode === "steps";

  return (
    <div className="chain-expand-wrap" style={{ display: "grid", gap: 10, paddingTop: 8, marginTop: 4, borderTop: "0.5px solid var(--agent-border-subtle)" }}>
      {/* Details / Their-steps toggle — only on the onward/related neighbour. */}
      {canShowSteps && (
        <div style={{ display: "inline-flex", width: "fit-content", padding: 3, borderRadius: 9, gap: 2, background: "var(--agent-surface-nested, rgba(15,23,42,0.05))", border: "1px solid var(--agent-border-subtle)" }} role="tablist" aria-label="Node view">
          {(["details", "steps"] as const).map((m) => (
            <button
              key={m}
              type="button"
              role="tab"
              aria-selected={mode === m}
              onClick={() => setMode(m)}
              style={{
                fontSize: 11.5, fontWeight: 600, padding: "4px 12px", borderRadius: 6, border: "none", cursor: "pointer",
                background: mode === m ? "var(--agent-surface-elevated, #fff)" : "transparent",
                color: mode === m ? "var(--agent-text-primary)" : "var(--agent-text-muted)",
                boxShadow: mode === m ? "0 1px 2px rgba(0,0,0,0.08)" : "none",
                transition: "background .12s ease, color .12s ease",
              }}
            >
              {m === "details" ? "Details" : "Their steps"}
            </button>
          ))}
        </div>
      )}

      {showingSteps ? (
        <>
          <ChainNodeSteps
            transactionId={stepsTransactionId!}
            direction={stepsDirection!}
            address={link.stubPropertyAddress ?? link.transaction?.propertyAddress ?? null}
          />
          {/* In steps mode the chase log stays full-width at the bottom. */}
          {showLog && <ChainChaseLog link={link} onAddEntry={onAddEntry} />}
        </>
      ) : (
        // Details left, chase log right on a wide card (stacks when narrow).
        <div className={showLog ? "chain-expand-grid" : undefined}>
          <div className="chain-expand-main" style={{ display: "grid", gap: 10, alignContent: "start" }}>
            {onwardForCard && <SideSummaryLine kind="onward" summary={onwardForCard} fileId={link.transaction?.id ?? null} />}
            {relatedForCard && <SideSummaryLine kind="related" summary={relatedForCard} fileId={link.transaction?.id ?? null} />}
            {showStubDetails && <StubDetailsRows link={link} />}
            {showNotes && <NotesBlock text={notesText} />}
            {showIntel && <ChainIntelBody link={link} onSaveIntel={onSaveIntel} />}
          </div>
          {showLog && <div className="chain-expand-log"><ChainChaseLog link={link} onAddEntry={onAddEntry} /></div>}
        </div>
      )}
    </div>
  );
}

// Per-card ⋯ menu — the structural actions (Edit / Add another onward / Remove)
// live here so the chain isn't cluttered with inline buttons. A small popup
// anchored to the button; closes on outside click or Escape. 2026-09-01.
type MenuItem = { label: string; onClick: () => void; danger?: boolean };
function CardMenu({ items }: { items: MenuItem[] }) {
  if (items.length === 0) return null;
  return (
    <Popover
      preset="menu"
      placement="bottom-end"
      width={190}
      trigger={
        <button
          type="button"
          aria-label="More actions"
          aria-haspopup="menu"
          style={{
            display: "inline-flex", alignItems: "center", justifyContent: "center",
            width: 24, height: 24, borderRadius: 6, border: "none", cursor: "pointer",
            background: "transparent",
            color: "var(--agent-text-muted)", fontSize: 16, lineHeight: 1,
          }}
        >
          ⋯
        </button>
      }
    >
      {(close) => items.map((it, i) => (
        <PopoverMenuItem key={i} tone={it.danger ? "danger" : "default"} onClick={() => { close(); it.onClick(); }}>
          {it.label}
        </PopoverMenuItem>
      ))}
    </Popover>
  );
}

export function LinkCard({
  link,
  totalLinks,
  currentUserId,
  isYourFile,
  edge,
  onResendInvite,
  onEditStub,
  onDeleteStub,
  onCopyShareLink,
  onRevokeShareLink,
  onSaveIntel,
  onSaveTags,
  onAddEntry,
  onToggleCheckInStep,
  checkInStepBusy,
  stepsDirection,
  stepsTransactionId,
  onMoveUp,
  onMoveDown,
  onAddOnward,
  onUploadPhoto,
  onChaseNeighbour,
  directional,
  positionLabelOverride,
}: LinkCardProps) {
  // Baked default (Ellis, 2026-11-08): the frosted main card everywhere — Light
  // Main Card on light, Dark Frosted Main on dark. The glass rule out-specifies
  // .chain-card's own bg/border, so the frosted surface owns the card. Users can
  // still re-pick in the Design Lab.
  const cardTag = useGlassTag("chain-node-card", "Chain · property card", { light: "cs-b7c9ec28", dark: "cs-053799eb" });
  // Node tags (prototype parity): the Tag button in the tools reveals this card's
  // TagInput + the morphing ✕→✓ circle below; pills show in the body when not
  // editing. Own-side only — gated on canEditIntel + onSaveTags.
  const canEditTags = (link.canEditIntel ?? false) && !!onSaveTags;
  const savedTags = link.nodeTags ?? [];
  const [tagEditing, setTagEditing] = useState(false);
  const [tagDraft, setTagDraft] = useState<string[]>(savedTags);
  const [tagSaving, setTagSaving] = useState(false);
  const [tagErr, setTagErr] = useState<string | null>(null);
  const tagsDirty = tagDraft.join("|") !== savedTags.join("|");
  function openTagEditor() { setTagDraft(link.nodeTags ?? []); setTagErr(null); setTagEditing(true); }
  function cancelTagEditor() { setTagDraft(link.nodeTags ?? []); setTagErr(null); setTagEditing(false); }
  async function saveTags() {
    if (!onSaveTags || tagSaving) return;
    setTagSaving(true);
    setTagErr(null);
    try {
      await onSaveTags(link.id, tagDraft);
      setTagEditing(false);
    } catch (e) {
      setTagErr(e instanceof Error ? e.message : "Couldn't save tags");
    } finally {
      setTagSaving(false);
    }
  }
  const status = getChainLinkStatus(
    {
      transactionId: link.transactionId,
      claimedByUserId: link.claimedByUserId,
      stubAgentEmail: link.stubAgentEmail,
      inviteStatus: link.inviteStatus,
    },
    currentUserId,
    {
      claimerName: link.claimedBy?.name,
      claimerAgency: link.claimedBy?.firmName,
    },
  );

  const label = chainLinkStatusLabel(status);
  const isOriginator = link.createdByUserId === currentUserId;
  const isUnclaimed = link.transactionId === null;

  // Check-in step ticks on the card (same ChainNodeStepMark as the check-ins tab).
  // Only for a NEIGHBOUR — never your own file, which has real milestones. The
  // weighted % of what you've confirmed drives the bar's overshoot fill.
  const confirmedSteps = link.steps ?? [];
  // The caller (ChainView) already restricts onToggleCheckInStep to confirmable
  // neighbours, so its presence is the gate. Do NOT re-gate on isYourFile — a
  // neighbour whose stub we created reads as createdBy-us and would be wrongly
  // excluded (the claim flow never resets createdByUserId).
  const showStepTicks = !!onToggleCheckInStep;
  const confirmedPct = chainStepsPercent(confirmedSteps);
  // The one in-flight step on THIS link (toggles happen one at a time).
  const busyStepKey = checkInStepBusy
    ? ([...checkInStepBusy].find((k) => k.startsWith(`${link.id}:`))?.slice(link.id.length + 1) ?? null)
    : null;
  const stepTicks = showStepTicks ? (
    <ChainStepTicks
      steps={confirmedSteps}
      onToggle={(key) => onToggleCheckInStep?.(link.id, key, !confirmedSteps.includes(key))}
      busyKey={busyStepKey}
    />
  ) : null;

  // The card's expand: onward summary + stub contact + notes + own-side chain
  // intel. Only offered when there's something to show. The body itself is the
  // shared ChainCardExpand (also used by the compact Map card).
  const expandable = isChainCardExpandable(link) || !!stepsDirection;
  const [expanded, setExpanded] = useState(false);

  // Whole card toggles, but never when the tap lands on an interactive control
  // or inside the open panel (so editing the form / tapping a link doesn't
  // collapse it). The chevron button handles its own toggle.
  function handleCardToggle(e: ReactMouseEvent<HTMLDivElement>) {
    const el = e.target as HTMLElement;
    if (el.closest("button, a, input, select, textarea, label, .chain-expand-panel")) return;
    setExpanded((v) => !v);
  }

  const addressRaw = link.transaction?.propertyAddress ?? link.stubPropertyAddress ?? "";
  // A true "looking for a property" placeholder: an unclaimed node with no
  // property typed yet (added via "+ Add placeholder"). Renders dashed with its
  // own copy + an "Add details" action to fill it in.
  const isSearchingPlaceholder = isUnclaimed && !addressRaw.trim();
  const agencyName = link.claimedBy?.firmName ?? link.stubAgencyName ?? "";
  // Use the same parser the edit form uses (strips postcode + town off the end,
  // keeps the rest as the street) so a comma inside the street line — e.g.
  // "46, across Oak Road" — no longer truncates line 1 to just "46".
  const parsedAddress = parseAddressForEdit(addressRaw);
  const address1 = isSearchingPlaceholder
    ? "Looking for a property"
    : parsedAddress.streetAddress.trim() || addressRaw.split(",")[0]?.trim() || "Sale to be added";
  const address2 = isSearchingPlaceholder
    ? "No property yet"
    : [parsedAddress.city, parsedAddress.postcode].map((s) => s.trim()).filter(Boolean).join(", ");

  // Real weighted progress (pooled vendor + purchaser, applicable-only) computed
  // server-side in getChainV2. Falls back to 0 only when there's no claimed
  // transaction; the % + bar only render when a transaction exists.
  const progressPercent = link.progressPercent ?? 0;

  // Position tag — "· your file" wins, else the chain-end tag.
  const positionTag = isYourFile ? "your file" : edge ?? null;

  // Photo — link-level signed URL (claimed transaction photo, or internal stub
  // photo on an unclaimed link), else the house illustration.
  const photoUrl = link.photoUrl ?? link.transaction?.photoUrl ?? null;

  // Internal stub-photo upload: the tile becomes a hover-camera dropzone while the
  // viewer may edit this (unclaimed) stub. onUploadPhoto is only passed when the
  // drawer's permission check (canEditLink) allows it, so its presence is the gate.
  const canUploadPhoto = !!onUploadPhoto && isUnclaimed;
  const photoInputRef = useRef<HTMLInputElement>(null);
  const [photoBusy, setPhotoBusy] = useState(false);
  async function onPhotoPicked(e: ReactChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = ""; // allow re-picking the same file after an error
    if (!file || !onUploadPhoto) return;
    setPhotoBusy(true);
    try {
      const { file: prepared } = await prepareImageForUpload(file);
      await onUploadPhoto(link.id, prepared);
    } finally {
      setPhotoBusy(false);
    }
  }

  // Price is private to each agent: only ever shown on the viewer's OWN file
  // (the server strips purchasePrice from every other link). On your own file
  // it's the figure, or "Price TBC" until one is set; on any other card there's
  // no price line at all — the status pill carries it.
  const price = link.transaction?.purchasePrice ?? null;
  const priceLabel = isYourFile ? (price != null ? formatChainPriceFull(price) : "Price TBC") : null;

  // Meta descriptor for the bottom bar (left side).
  let meta = "";
  // "Invited" pill carries the word; the meta is just the timing (critique 2026-10-02).
  if (status.kind === "invited") meta = relativeTime(link.inviteSentAt);
  else if (status.kind === "bounced") meta = "Email bounced";
  else if (status.kind === "declined") meta = `Agent declined · ${relativeTime(link.inviteDeclinedAt)}`;
  else if (status.kind === "unclaimed_no_email") meta = isSearchingPlaceholder ? "" : "Email needed";
  else if (status.kind === "claimed_other") meta = link.claimedBy?.name ? `Claimed by ${link.claimedBy.name}` : "Claimed";
  else if (status.kind === "claimed_own" || status.kind === "your_transaction") meta = "Your file";

  // ⋯ menu: the structural actions. Edit / Remove gate on the same stub-edit
  // permission the old inline buttons used; "Add another onward" appears when
  // the drawer says a fork can still be added here.
  const canStubActions = link.canEditStub ?? (isOriginator && isUnclaimed);
  const menuItems: MenuItem[] = [];
  if (canStubActions && onEditStub) menuItems.push({ label: "Edit", onClick: () => onEditStub(link) });
  // Manual share link (⋯ menu): Copy always available on an editable stub; Revoke
  // only once a link exists. Both sit below Edit, above Remove.
  if (canStubActions && onCopyShareLink) menuItems.push({ label: "Copy share link", onClick: () => onCopyShareLink(link.id) });
  if (canStubActions && onRevokeShareLink && link.hasShareLink) menuItems.push({ label: "Revoke share link", onClick: () => onRevokeShareLink(link.id) });
  if (onAddOnward) menuItems.push({ label: "Add another onward purchase", onClick: onAddOnward });
  if (canStubActions && onDeleteStub) menuItems.push({ label: "Remove", onClick: () => onDeleteStub(link.id), danger: true });

  return (
    <div
      {...cardTag.props}
      className={`chain-card${isYourFile ? " chain-card-you" : ""}${expanded ? " steps-open" : ""} ${cardTag.className}`}
      onClick={expandable ? handleCardToggle : undefined}
      style={{ ...(expandable ? { cursor: "pointer" } : {}), ...(isSearchingPlaceholder ? { borderStyle: "dashed" } : {}) }}
    >
      {/* Property photo — signed URL (claimed file or internal stub photo), else
          the chain placeholder illustration. On unclaimed links the originator /
          internal staff can click to upload (hover reveals a camera). */}
      <div className={`chain-photo${canUploadPhoto ? " chain-photo-editable" : ""}`}>
        {photoUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={photoUrl} alt="" loading="lazy" />
        ) : (
          <div className="property-photo-fallback" style={{ width: "100%", height: "100%" }} aria-hidden />
        )}
        {canUploadPhoto && (
          <>
            <button
              type="button"
              className="chain-photo-upload"
              onClick={() => photoInputRef.current?.click()}
              disabled={photoBusy}
              aria-label={photoUrl ? "Replace photo" : "Add photo"}
            >
              {photoBusy ? (
                <span className="chain-photo-spinner" aria-hidden="true" />
              ) : (
                <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
                  <path
                    d="M4 8.5A1.5 1.5 0 0 1 5.5 7h1.7l.9-1.5A1 1 0 0 1 8.95 5h6.1a1 1 0 0 1 .86.5L16.8 7h1.7A1.5 1.5 0 0 1 20 8.5v9A1.5 1.5 0 0 1 18.5 19h-13A1.5 1.5 0 0 1 4 17.5v-9Z"
                    stroke="currentColor"
                    strokeWidth="1.6"
                    strokeLinejoin="round"
                  />
                  <circle cx="12" cy="12.5" r="3.1" stroke="currentColor" strokeWidth="1.6" />
                </svg>
              )}
            </button>
            <input
              ref={photoInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp,image/heic,image/heif"
              onChange={onPhotoPicked}
              style={{ display: "none" }}
            />
          </>
        )}
      </div>

      <div className="chain-body">
        <div className="chain-body-top">
          <div className="chain-cmain">
            <div className="chain-cpos">
              {positionLabelOverride ?? `Position ${displayChainPosition(link.position, totalLinks)} of ${totalLinks}`}
              {!positionLabelOverride && positionTag && <span className="chain-cpos-tag"> · {positionTag}</span>}
            </div>
            <p className="chain-caddr">{address1}</p>
            {(address2 || agencyName) && (
              <p className="chain-cag">
                {address2}
                {address2 && agencyName && " · "}
                {agencyName && <b>{agencyName}</b>}
              </p>
            )}

            {/* Buyer-position signal — shared across the chain (cash / first-time). */}
            {link.transaction?.buyerPosition && (
              <span style={{ display: "inline-flex", marginTop: 4 }}>
                <Pill tone="success" size="sm" glass>
                  {link.transaction.buyerPosition}
                </Pill>
              </span>
            )}

            {link.transaction && (
              <div className="chain-cprog">
                <span className="chain-pct">{progressPercent}%</span>
                <ProgressBar percent={progressPercent} overshoot={showStepTicks ? confirmedPct : undefined} />
              </div>
            )}

            {/* Claimed neighbour: the check-in ticks live in a reveal strip under
             *  the bar. Peeks open on card hover; latched open once the card is
             *  expanded (so ticking and the intel panel coexist). On touch (no
             *  hover) they stay shown. Scrolls with a fade when they overflow. */}
            {link.transaction && stepTicks && (
              <div className="chain-steps-reveal">
                <div className="cst-scroll">{stepTicks}</div>
              </div>
            )}

            {/* Predicted exchange band — only when we have a prediction, aren't
             * in early-estimate phase, AND medians are real (MEDIANS_READY). */}
            {MEDIANS_READY && link.transaction && link.predictedExchangeDate && !link.isEarlyEstimate && (
              <p className="chain-band">Exchange {formatPredictedBandShort(link.predictedExchangeDate)}</p>
            )}

            {/* Withdrawn (canonical transaction.status) + cascade directional
             *  badges — carried over unchanged from the prior card. */}
            <div className="chain-badges">
              {link.transaction?.status === "withdrawn" && (
                <span style={{
                  display: "inline-block",
                  marginTop: 6,
                  marginRight: 6,
                  fontSize: 10,
                  fontWeight: 600,
                  color: "var(--agent-danger)",
                  background: "var(--agent-danger-bg)",
                  border: "0.5px solid var(--agent-danger-border)",
                  borderRadius: 4,
                  padding: "2px 6px",
                }}>
                  Withdrawn
                </span>
              )}

              {link.withdrawalStatus === "WITHDRAWN" && link.transaction?.status !== "withdrawn" ? (
                <Badge kind="WITHDRAWN" />
              ) : directional ? (
                <>
                  {directional.upward && BADGE_STYLE[directional.upward as BadgeKind] && (
                    <Badge kind={directional.upward as BadgeKind} arrow="↑" />
                  )}
                  {directional.downward && BADGE_STYLE[directional.downward as BadgeKind] && (
                    <Badge kind={directional.downward as BadgeKind} arrow="↓" />
                  )}
                </>
              ) : (
                link.withdrawalStatus && BADGE_STYLE[link.withdrawalStatus as BadgeKind] && (
                  <Badge kind={link.withdrawalStatus as BadgeKind} />
                )
              )}
            </div>

            {!tagEditing && (link.nodeTags?.length ?? 0) > 0 && (
              <div style={{ display: "flex", flexWrap: "wrap", gap: 5, marginTop: 6 }}>
                {link.nodeTags!.map((t) => (
                  <span key={t} style={{ fontSize: 10.5, fontWeight: 600, padding: "2px 8px", borderRadius: 999, background: "var(--agent-hover-shade)", color: "var(--agent-text-secondary)", border: "0.5px solid var(--agent-border-default)", whiteSpace: "nowrap" }}>{t}</span>
                ))}
              </div>
            )}
          </div>

          <div className="chain-cright">
            {priceLabel && (
              <div className={`chain-price${price == null ? " chain-price-tbc" : ""}`}>{priceLabel}</div>
            )}
            <div style={{ display: "flex", alignItems: "center", gap: 4, justifyContent: "flex-end" }}>
              <ChainStatusBadge status={status} label={isSearchingPlaceholder ? "Searching" : label} />
              {canEditTags && (
                <button
                  type="button"
                  onClick={(e) => { e.stopPropagation(); if (tagEditing) { cancelTagEditor(); } else { openTagEditor(); } }}
                  aria-pressed={tagEditing}
                  aria-label="Tags"
                  title="Tags"
                  style={{
                    display: "inline-grid", placeItems: "center", width: 24, height: 24, borderRadius: 6,
                    border: "none", background: "transparent", cursor: "pointer",
                    color: tagEditing ? "var(--agent-coral-deep)" : "var(--agent-text-muted)",
                  }}
                >
                  <Tag size={15} weight={tagEditing ? "fill" : "regular"} />
                </button>
              )}
              <CardMenu items={menuItems} />
              {expandable && (
                <button
                  type="button"
                  aria-expanded={expanded}
                  aria-label={expanded ? "Hide chain details" : "Show chain details"}
                  onClick={(e) => {
                    e.stopPropagation();
                    setExpanded((v) => !v);
                  }}
                  className="chain-act-link"
                  style={{
                    display: "inline-flex",
                    alignItems: "center",
                    justifyContent: "center",
                    width: 22,
                    height: 22,
                    color: "var(--agent-text-muted)",
                  }}
                >
                  <span
                    aria-hidden
                    style={{
                      display: "inline-block",
                      transform: expanded ? "rotate(180deg)" : "rotate(0deg)",
                      transition: "transform 0.22s ease",
                      fontSize: 12,
                    }}
                  >
                    ▾
                  </span>
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Bottom action bar — meta on the left, action links on the right.
         *  Every action + its gating condition is carried over unchanged. */}
        <div className="chain-acts">
          {/* Unclaimed slot: the check-in ticks ride the left of the action row,
           *  the invite/email action stays on the right. Scrolls with a fade when
           *  they overflow a narrow card. (Claimed slots show them under the bar.) */}
          {isUnclaimed && stepTicks && (
            <div className="chain-acts-ticks cst-scroll">{stepTicks}</div>
          )}
          {meta && <span className="chain-acts-meta">{meta}</span>}

          {(onMoveUp || onMoveDown) && (
            <span style={{ display: "inline-flex", gap: 2 }}>
              {onMoveUp && (
                <button type="button" onClick={onMoveUp} className="chain-act-link" aria-label="Move up the chain" title="Move up">↑ Up</button>
              )}
              {onMoveDown && (
                <button type="button" onClick={onMoveDown} className="chain-act-link" aria-label="Move down the chain" title="Move down">↓ Down</button>
              )}
            </span>
          )}

          {isYourFile && link.transaction && (
            <Link
              href={`/agent/transactions/${link.transaction.id}`}
              className="chain-act-link chain-act-primary"
            >
              Open file <LinkArrow />
            </Link>
          )}

          {/* Chase this neighbour's agent for an update. Shown only on the stub
              directly above/below your own file (ChainView gates it). */}
          {onChaseNeighbour && (
            <>
              {link.lastAgentChasedAt && (
                <span className="chain-acts-meta">Chased {relativeTime(link.lastAgentChasedAt)}</span>
              )}
              <button type="button" onClick={onChaseNeighbour} className="chain-act-link">
                Chase agent
              </button>
            </>
          )}

          {/* Stub actions: prefer the server-computed permission (internal team,
              the stub's creator, or a director in the creating agency); fall back
              to the old originator check for hand-built demo/legacy links that
              carry no canEditStub flag. */}
          {isSearchingPlaceholder && (link.canEditStub ?? (isOriginator && isUnclaimed)) && onEditStub && (
            <button onClick={() => onEditStub(link)} className="chain-act-link chain-act-primary">
              Add details
            </button>
          )}
          {!isSearchingPlaceholder && (link.canEditStub ?? (isOriginator && isUnclaimed)) && (
            <>
              {status.kind === "unclaimed_no_email" && onEditStub && (
                <button onClick={() => onEditStub(link)} className="chain-act-link chain-act-primary">
                  Add email
                </button>
              )}
              {status.kind === "unclaimed_unsent" && onResendInvite && (
                <button onClick={() => onResendInvite(link.id)} className="chain-act-link chain-act-primary">
                  Send invite
                </button>
              )}
              {status.kind === "invited" && onResendInvite && (
                <button onClick={() => onResendInvite(link.id)} className="chain-act-link">
                  Resend invite
                </button>
              )}
              {status.kind === "bounced" && onEditStub && (
                <button onClick={() => onEditStub(link)} className="chain-act-link chain-act-warn">
                  Update email &amp; resend
                </button>
              )}
              {status.kind === "declined" && onResendInvite && (
                <button onClick={() => onResendInvite(link.id)} className="chain-act-link chain-act-primary">
                  Resend
                </button>
              )}
              {/* Edit / Remove now live in the ⋯ menu (top-right). */}
            </>
          )}
        </div>

        {/* Node tags editor — revealed by the Tag button in the tools (prototype
         *  parity). TagInput + the morphing ✕→✓ circle; height-springs open/shut. */}
        {canEditTags && (
          <div style={{ display: "grid", gridTemplateRows: tagEditing ? "1fr" : "0fr", transition: "grid-template-rows .32s cubic-bezier(.22,1,.36,1)" }}>
            <div style={{ overflow: "hidden", minHeight: 0 }}>
              <div style={{ display: "flex", gap: 10, alignItems: "flex-start", padding: "8px 0 2px" }}>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <TagInput value={tagDraft} onValueChange={setTagDraft} placeholder="Add a tag (chain-free, cash buyer…)" />
                  {tagErr && <span style={{ fontSize: 11.5, color: "var(--agent-danger)", display: "block", marginTop: 4 }}>{tagErr}</span>}
                </div>
                <div style={{ paddingTop: 4 }}>
                  <MorphConfirm mode={tagsDirty ? "save" : "cancel"} onSave={saveTags} onCancel={cancelTagEditor} busy={tagSaving} />
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Expand: onward summary + own-side chain intel. The chevron lives top-right
         *  (next to the status pill); this is just the panel that draws up/down.
         *  Only present when there's something to show (own sale with details/onward). */}
        {expandable && (
          <div className="chain-expand">
            <div
              className="chain-expand-panel"
              style={{
                display: "grid",
                gridTemplateRows: expanded ? "1fr" : "0fr",
                transition: "grid-template-rows 0.22s ease",
              }}
            >
              <div style={{ overflow: "hidden", minHeight: 0 }}>
                <ChainCardExpand link={link} onSaveIntel={onSaveIntel} onAddEntry={onAddEntry} stepsDirection={stepsDirection} stepsTransactionId={stepsTransactionId} />
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

// Connector visual between chain cards. When onInsert is passed, a small "+"
// affordance appears on hover so a sale can be slotted between the two cards this
// connector joins — tucked away on the line, not a full-width button.
export function ChainConnector({ onInsert }: { onInsert?: () => void }) {
  if (!onInsert) return <div className="chain-connector" aria-hidden />;
  return (
    <div className="chain-connector-wrap">
      <div className="chain-connector" aria-hidden />
      <button
        type="button"
        onClick={onInsert}
        className="chain-connector-insert"
        aria-label="Insert a sale here"
        title="Insert a sale here"
      >
        +
      </button>
    </div>
  );
}
