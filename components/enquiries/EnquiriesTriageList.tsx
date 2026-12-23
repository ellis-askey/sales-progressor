"use client";

// Enquiries triage list. See what's outstanding, whose court the ball is in, and
// what needs chasing — and blitz-confirm/flip/chase without opening each file.
// Reuses the enquiry tracker actions; the chase-history timeline loads on expand.
// Internal only for now. Spec: docs/active/enquiries-triage/00-spec.md.

import { Fragment, useEffect, useLayoutEffect, useMemo, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AddSolicitorModal } from "./AddSolicitorModal";
import { withFrom } from "@/lib/agent/back-nav";
import { CollectionSortMenu } from "@/components/ui/CollectionMenus";
import { AnchoredPanel, PopoverMenuItem, PopoverDivider } from "@/components/ui/Popover";
import { useAutoAnimate } from "@formkit/auto-animate/react";
import type { AutoAnimationPlugin } from "@formkit/auto-animate";
import {
  DotsThreeVertical, Check, Checks, CaretLeft, CaretRight, ListBullets, ArrowsLeftRight, ArrowsClockwise, ArrowRight, ChatCircleDots, CaretDown, MagnifyingGlass,
  Phone, EnvelopeSimple, CalendarBlank, ClockCountdown, WarningCircle, CheckCircle, PaperPlaneTilt, ArrowClockwise,
} from "@phosphor-icons/react";
import {
  logEnquiryMovementAction, logEnquiryChaseAction, setEnquiryExpectedDateAction, getEnquiryHistoryAction,
  markEnquiriesSatisfiedAction, markEnquiriesRaisedAction, markEnquiryChasedAction, setEnquiryPackHoldAction, setEnquirySnoozeAction, setEnquiryOutstandingAction,
  type EnquiryCallOutcome, type EnquiryCallParty,
} from "@/app/actions/enquiries";
import { SnoozeMenu, type SnoozeChoice } from "@/components/reminders/SnoozeMenu";
import { useAgentToast } from "@/components/agent/AgentToaster";
import { refreshNavBadges } from "@/lib/agent/nav-badges-client";
import type { EnquirySolicitorDetails, OpenEnquiryRow, EnquiryHistoryEntry } from "@/lib/services/enquiries";
import type { EnquiryCourt, EnquiryMovementMode, EnquiryMovementKind } from "@/lib/enquiries/tracker";
import { ChaseBar } from "@/components/enquiries/ChaseBar";
import { EnquiryLogSheet } from "@/components/enquiries/EnquiryLogSheet";
import { EnquiryEmailPreview } from "@/components/enquiries/EnquiryEmailPreview";
import { ChaseDrawer } from "@/components/chase/ChaseDrawer";
import { StatCards, type StatCardSpec } from "@/components/ui/StatCards";
import { Select } from "@/components/ui/Select";
import { PropertyThumb } from "@/components/ui/PropertyThumb";
import { DateField } from "@/components/ui/DateField";
import { buttonClasses } from "@/components/arc/button/button";
import { EmptyState } from "@/components/arc/empty-state/empty-state";
import { useGlassTag } from "@/lib/glass/use-glass-tag";
import { GlassDrawer } from "@/components/ui/GlassDrawer";

import { EnquiryTimeline } from "./EnquiryTimeline";
import { SelectableList } from "@/components/ui/SelectableList";
import { SummaryFilters } from "@/components/ui/SummaryFilters";
import { SearchField } from "@/components/ui/SearchField";
import { GlassTabs, GlassStyles } from "@/app/dev/futureglass/liquid-glass";
import { CompactEmpty, ErrorState } from "@/app/dev/components/align/hub/states";
import { useShellFeedback, type FeedbackHandle } from "@/components/layout/futureglass/shell-feedback";
import { RatioMeter } from "@/components/ui/RatioMeter";
import { SplitButton } from "@/components/ui/SplitButton";
import { SolicitorOwnership } from "./SolicitorOwnership";
import { extractFirstName } from "@/lib/contacts/displayName";

type PreviewUpdate =
  | { type: "movement"; options: MoveOpts }
  | { type: "satisfied" }
  | { type: "expected"; date: string | null };

type SummaryFilter = "all" | "needChecking" | "awaiting" | "expected" | "onHold";
// The authoritative attention classification for a single row. "onHold" is a
// real bucket (waiting on the management pack) that sits outside every live
// summary filter — it is never one of the selectable SummaryFilter values.
type AttentionBucket = Exclude<SummaryFilter, "all"> | "onHold";

const summaryEmpty = {
  needChecking: "No enquiries need checking",
  awaiting: "No enquiries awaiting replies",
  expected: "No enquiries with an expected reply date",
  onHold: "No enquiries on hold",
};
const courtLabel = (c: EnquiryCourt) => (c === "seller_solicitor" ? "seller's solicitor" : "buyer's solicitor");
const courtShort = (c: EnquiryCourt) => (c === "seller_solicitor" ? "seller's side" : "buyer's side");
const otherCourt = (c: EnquiryCourt): EnquiryCourt => (c === "seller_solicitor" ? "buyer_solicitor" : "seller_solicitor");

function fmtPrice(pence: number | null): string | null {
  if (pence == null) return null;
  return `£${Math.round(pence / 100).toLocaleString("en-GB")}`;
}
function fmtDay(d: Date): string {
  return new Date(d).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" });
}
// YYYY-MM-DD for pre-filling a DateField so an existing expected date can be edited
// directly (audit 5.3) rather than cleared first.
function toISODate(d: Date): string {
  const x = new Date(d);
  return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, "0")}-${String(x.getDate()).padStart(2, "0")}`;
}
// Working days (Mon-Fri) strictly after `from` up to and including today — used to
// word a missed expected date "N working days overdue" (audit 5.2).
function workingDaysOverdue(from: Date): number {
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const d = new Date(from); d.setHours(0, 0, 0, 0);
  let n = 0;
  while (d < today) { d.setDate(d.getDate() + 1); const wd = d.getDay(); if (wd !== 0 && wd !== 6) n++; }
  return n;
}
// audit 5.4: the expected-date label reflects whose court the ball is in and whether
// only some replies remain, instead of always "Expected replies".
function expectedLabelFor(r: OpenEnquiryRow): string {
  if (r.partial) return "Remaining replies expected";
  return r.currentlyWith === "buyer_solicitor" ? "Expected review" : "Expected replies";
}

// audit 3 / 3.1 / 3.2: one plain-English line telling the progressor what is happening
// and what to do, plus a secondary line separating genuine delay from communication
// (last contact) and surfacing the next automatic chase. No em dashes (house voice).
function enquiryNextAction(r: OpenEnquiryRow): { instruction: string; context: string | null; tone: "danger" | "amber" | "info" } {
  const seller = r.currentlyWith === "seller_solicitor";
  const who = seller ? "the seller's solicitor" : "the buyer's solicitor";
  const context = (() => {
    const parts: string[] = [];
    if (r.lastMovement?.byName) parts.push(`Last contact ${fmtDay(r.lastMovement.occurredAt)} by ${extractFirstName(r.lastMovement.byName)}`);
    if (r.nextChaseAt) parts.push(`Next chase ${fmtDay(r.nextChaseAt)}`);
    else if (r.awaitingPack) parts.push("Automatic chasing paused");
    return parts.length ? parts.join(" · ") : null;
  })();
  if (r.awaitingPack) {
    // audit 10: surface how long it has been parked (the mechanics already pause chasing).
    const packDays = r.awaitingPackAt ? Math.max(0, Math.floor((Date.now() - new Date(r.awaitingPackAt).getTime()) / 86_400_000)) : 0;
    return { instruction: "Management pack outstanding. Automatic chasing is paused.", context: `On hold ${packDays} ${packDays === 1 ? "day" : "days"}`, tone: "info" };
  }
  if (r.restingReason === "promise" && r.restingUntil) {
    if ((r.snoozeKind ?? "expected") === "personal") return { instruction: `Snoozed until ${fmtDay(r.restingUntil)}.`, context, tone: "info" };
    return { instruction: `${seller ? "Replies" : "Review"} expected from ${who} by ${fmtDay(r.restingUntil)}.`, context, tone: "amber" };
  }
  const escalated = r.chaseBar.stage === "escalated";
  if (!seller) {
    return { instruction: `Replies received. Check ${who} is satisfied before marking the enquiries complete.`, context, tone: escalated ? "danger" : r.needsAttention ? "amber" : "info" };
  }
  const instruction = r.chaseCount > 0
    ? `No further reply for ${r.quietDays} ${r.quietDays === 1 ? "day" : "days"}. Chase ${who}.`
    : `Awaiting replies for ${r.quietDays} ${r.quietDays === 1 ? "day" : "days"}. Chase ${who}.`;
  return { instruction, context, tone: escalated || r.stalled ? "danger" : r.needsAttention ? "amber" : "info" };
}

// §C — the SINGLE source of a row's attention classification. Both the summary
// figures and the interactive summary filters read this one helper, so a tile's
// count and the queue it filters to can never diverge. The buckets are mutually
// exclusive and read as a breakdown of the whole book.
//
// TODO(audit-C): consume the service-provided `attentionBucket` once
// lib/services/enquiries exposes it on OpenEnquiryRow — this whole body then
// collapses to `return r.attentionBucket`. The meaning of the buckets must not
// change in that swap.
// Audit C: the attention bucket is the AUTHORITATIVE service classification
// (lib/services/enquiries → OpenEnquiryRow.attentionBucket). The summary figures
// AND the interactive filters read it, so they use the SAME eligibility as the
// nav badge / countEscalatedEnquiries — no due-date or attention rule is
// re-derived in this presentation component.
function classifyAttentionBucket(r: OpenEnquiryRow): AttentionBucket {
  return r.attentionBucket;
}

// §15 — the outcome a send/chase action can report. The record itself saved
// (res.ok) in every case; the outcome only describes what happened to the EMAIL.
// Backend contract (app/actions/enquiries): { outcome?: "sent"|"logged"|"failed"|"uncertain" }.
export type ChaseOutcome = "sent" | "logged" | "failed" | "uncertain";
export function surfaceOutcome(activity: FeedbackHandle, successMsg: string, outcome?: ChaseOutcome) {
  switch (outcome) {
    // Logged with no send attempted (e.g. a phone chase, or no email on file).
    case "logged":
      activity.info("Logged, no email sent", "We recorded it; no email went out.");
      return;
    // The record saved but the email was rejected — a genuine partial, so it
    // reads as an attention state, not a clean success. Drafts are kept for retry.
    case "failed":
      activity.fail("Logged, but the email didn't send", "We saved the update. Send a chase again to reach the solicitor.");
      return;
    // Saved, but we can't confirm the email was accepted/delivered.
    case "uncertain":
      activity.info("Logged, send unconfirmed", "We saved it; we couldn't confirm the email reached the solicitor.");
      return;
    // "sent" and atomic actions (no outcome) are a clean success.
    case "sent":
    default:
      activity.succeed(successMsg);
  }
}

type Pill = { label: string; tone: "danger" | "amber" | "green" | "blue" };
function statusPill(r: OpenEnquiryRow): Pill {
  // Three distinct resting/attention looks (critique #2/#3), most urgent first:
  //   stalled       — gone dark, nobody chasing → red.
  //   chase again   — you chased, the 2-day quiet's up, your move → amber.
  //   chased/resting — quiet after your chase → calm blue "back <date>".
  //   promised date  — the solicitor committed a date → amber date.
  //   waiting on pack — held until the management pack lands → calm amber.
  //   otherwise      — court-driven waiting/reviewing.
  if (r.awaitingPack) {
    return { label: "Waiting on pack", tone: "amber" };
  }
  if (r.stalled) {
    return { label: r.currentlyWith === "seller_solicitor" ? "Replies overdue" : "Review overdue", tone: "danger" };
  }
  if (r.restingReason === "chased" && r.restingUntil) {
    return { label: `Chased · back ${fmtDay(r.restingUntil)}`, tone: "blue" };
  }
  if (r.restingReason === "promise" && r.expectedDate) {
    // Just the calendar icon + the date — the "Expected" word is dropped (critique #4).
    return { label: fmtDay(r.expectedDate), tone: "amber" };
  }
  if (r.needsAttention) {
    return { label: "Chase again", tone: "amber" };
  }
  // Court-driven, not last-event-driven: with the buyer's solicitor means the
  // replies are in and they're deciding (satisfied / raise further); with the
  // seller's solicitor means they still owe the replies.
  if (r.currentlyWith === "buyer_solicitor") return { label: "Being reviewed", tone: "green" };
  return { label: "Awaiting replies", tone: "blue" };
}

type SortKey = "attention" | "quietest" | "recent";
const sortOptions: { value: SortKey; label: string; description: string }[] = [
  { value: "attention", label: "Needs attention", description: "Stalled enquiries first, followed by those needing a check" },
  { value: "quietest", label: "Quietest first", description: "Longest time since the last movement first" },
  { value: "recent", label: "Recently updated", description: "Most recent enquiry movement first" },
];

export function PropertyQueueRows({ rows, selected, onSelect, listRef, className }: {
  rows: OpenEnquiryRow[];
  selected?: OpenEnquiryRow;
  onSelect: (id: string) => void;
  listRef?: React.Ref<HTMLDivElement>;
  className?: string;
}) {
  return <SelectableList selectedKey={selected?.transactionId} className={className} listRef={listRef}>{rows.map(record => {
    const status = statusPill(record);
    const [address, ...location] = record.address.split(",");
    return (
      <button key={record.transactionId} type="button" className="fge-queue-item" data-selectable-row={record.transactionId} aria-pressed={record === selected} onClick={() => onSelect(record.transactionId)}>
        <span className="fge-queue-copy">
          <span className="fge-queue-address">{address.trim()}</span>
          {location.length > 0 && <span className="fge-location">{location.join(",").trim()}</span>}
          <span className="fge-queue-position">
            <span>{record.currentlyWith === "seller_solicitor" ? "Seller’s solicitor" : "Buyer’s solicitor"}</span>
            <span>{record.quietDays} {record.quietDays === 1 ? "day" : "days"}</span>
          </span>
          <span className="fge-queue-status" data-tone={status.tone}>{status.label.replace(" · ", ", ")}</span>
        </span>
        <CaretRight aria-hidden className="fge-queue-caret" size={14} />
      </button>
    );
  })}</SelectableList>;
}

// Custom auto-animate move for the list. When an action re-sorts a row, it lifts
// (a subtle scale + shadow) as it glides to its new slot, so an actioned enquiry
// visibly travels to its place while the rows between reflow to make room —
// instead of vanishing and reappearing lower down. Rows leaving the list (e.g.
// Mark satisfied closes the loop) fade + shrink out. Honours reduced-motion by
// collapsing to an instant (0ms) effect.
const enqMovePlugin: AutoAnimationPlugin = (el, action, oldCoords, newCoords) => {
  const reduce = typeof window !== "undefined" && !!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  // A deliberate journey, not a snap: they action one, watch it travel to its new
  // home, then move on. Slower move; enter/leave stay brisk.
  const moveMs = reduce ? 0 : 750;
  const fadeMs = reduce ? 0 : 300;
  const easing = "cubic-bezier(0.45, 0, 0.25, 1)";
  let keyframes: Keyframe[] = [];

  if (action === "add") {
    keyframes = [
      { opacity: 0, transform: "translateY(8px)" },
      { opacity: 1, transform: "translateY(0)" },
    ];
    return new KeyframeEffect(el, keyframes, { duration: fadeMs, easing });
  } else if (action === "remove") {
    keyframes = [
      { opacity: 1, transform: "scale(1)" },
      { opacity: 0, transform: "scale(0.97)" },
    ];
    return new KeyframeEffect(el, keyframes, { duration: fadeMs, easing });
  } else {
    // remain: FLIP from the old position back to zero, lifting through the middle.
    const dx = (oldCoords?.left ?? 0) - (newCoords?.left ?? 0);
    const dy = (oldCoords?.top ?? 0) - (newCoords?.top ?? 0);
    keyframes = [
      { transform: `translate(${dx}px, ${dy}px) scale(1)`, boxShadow: "0 0 0 0 rgba(30,45,74,0)" },
      { transform: `translate(${dx * 0.35}px, ${dy * 0.35}px) scale(1.02)`, boxShadow: "0 12px 26px rgba(30,45,74,0.16)", offset: 0.5 },
      { transform: "translate(0, 0) scale(1)", boxShadow: "0 0 0 0 rgba(30,45,74,0)" },
    ];
  }
  return new KeyframeEffect(el, keyframes, { duration: moveMs, easing });
};

// audit 6.3: remember the agent's position across a trip into a file and back.
const ENQ_PERSIST_KEY = "enq.triage.v1";
type EnqPersisted = { q: string; summary: SummaryFilter; side: EnquirySide; sort: SortKey; selectedId: string | null };
function readEnqPersisted(): Partial<EnqPersisted> | null {
  if (typeof window === "undefined") return null;
  try { const raw = window.sessionStorage.getItem(ENQ_PERSIST_KEY); return raw ? (JSON.parse(raw) as Partial<EnqPersisted>) : null; } catch { return null; }
}

export function EnquiriesTriageList({
  rows,
  signedPhotos,
  emailConnected = false,
  embedded = false,
  glass = false,
  futureGlass = false,
  preview,
  persist = false,
}: {
  rows: OpenEnquiryRow[];
  signedPhotos: Record<string, string>;
  // Whether the current user's mailbox ingest (Outlook/IMAP) is connected. Drives
  // whether the Email chip logs one-tap (connected: sent email auto-captured) or
  // opens the logger (not connected). See critique #6.
  emailConnected?: boolean;
  // Embedded single-file mode (critique #295): dropped onto a file's overview above
  // the contacts, showing just that file's row with the full page behaviour. Hides
  // the page chrome (summary tiles, search/filter toolbar, footer count) and lets
  // the expanded detail lay out to the narrower container (container queries, CSS).
  embedded?: boolean;
  // Forward GlassDrawer surface (critique #271): threaded only to the embedded
  // drag-to-stage confirm. Defaults off so production is byte-for-byte unchanged;
  // the drawers-compare workspace passes it true.
  glass?: boolean;
  futureGlass?: boolean;
  preview?: {
    history: EnquiryHistoryEntry[] | "loading" | "error";
    dossierOnly?: boolean;
    activityPreview?: ActivityPreview;
    initialExpandedId?: string;
    // "blocked" lets the canonical harness demonstrate the audit-9 inline
    // prereqs_missing resolution (the live reason is nulled in preview otherwise).
    outcome: "success" | "failure" | "pending" | "blocked";
    onUpdate?: (id: string, update: PreviewUpdate) => void;
  };
  // audit 6.3: persist search / filters / sort / selection to sessionStorage so
  // returning from a file restores the exact position. Only the live page sets it.
  persist?: boolean;
}) {
  const { toast } = useAgentToast();
  const router = useRouter();
  const saving = useRef(false);
  const [solicitorEditor, setSolicitorEditor] = useState<{ id: string; side: "vendor" | "purchaser"; details: EnquirySolicitorDetails; title: string } | null>(null);
  const feedback = useShellFeedback();
  const [, startTransition] = useTransition();
  const [busyId, setBusyId] = useState<string | null>(null);
  const [expandedId, setExpandedId] = useState<string | null>(preview?.initialExpandedId ?? null);
  const [history, setHistory] = useState<Record<string, EnquiryHistoryEntry[] | "loading" | "error">>(() => preview?.initialExpandedId ? { [preview.initialExpandedId]: preview.history } : {});
  // Which row currently has an open menu or backdate popover — elevate its card
  // so the dropdown sits above every sibling.
  const [menuRowId, setMenuRowId] = useState<string | null>(null);
  // Drag-to-confirm (critique #20b): set when a row's court slider is dragged
  // across, opening a confirm modal before the handover actually fires.
  const [dragConfirm, setDragConfirm] = useState<{ row: OpenEnquiryRow; dir: "to_seller" | "to_buyer" } | null>(null);
  // Log-a-chase sheet (critique #5/#6): phone always, email when ingest isn't
  // connected. Opened from a row; renders once at the list root so it overlays.
  const [logSheet, setLogSheet] = useState<{ row: OpenEnquiryRow; mode: "phone" | "email" } | null>(null);
  // Send-a-chase drawer: composes + sends a real chase to the court's solicitor.
  // Kept mounted (open toggled) so it plays its slide-out; the row is retained
  // during the exit. The send action revalidates /agent/enquiries, so the list
  // reflects the reset clock without extra plumbing here.
  const [chaseRow, setChaseRow] = useState<OpenEnquiryRow | null>(null);
  const [chaseOpen, setChaseOpen] = useState(false);

  // audit 6.3: restore the saved position on mount (only when persist is on).
  const [selectedId, setSelectedId] = useState<string | null>(() => (persist && readEnqPersisted()?.selectedId) || null);
  const [queueOpen, setQueueOpen] = useState(false);
  const queueRef = useRef<HTMLDivElement>(null);
  const [q, setQ] = useState(() => (persist && readEnqPersisted()?.q) || "");
  const [summary, setSummary] = useState<SummaryFilter>(() => (persist && readEnqPersisted()?.summary) || "all");
  const [side, setSide] = useState<EnquirySide>(() => (persist && readEnqPersisted()?.side) || "all");
  const [sort, setSort] = useState<SortKey>(() => (persist && readEnqPersisted()?.sort) || "attention");
  // Write the position back whenever it changes, so returning from a file restores it.
  useEffect(() => {
    if (!persist || typeof window === "undefined") return;
    try { window.sessionStorage.setItem(ENQ_PERSIST_KEY, JSON.stringify({ q, summary, side, sort, selectedId })); } catch { /* storage full / disabled */ }
  }, [persist, q, summary, side, sort, selectedId]);
  // audit 6.4: fade only the edge that has more content, updated on scroll + resize.
  useEffect(() => {
    const el = queueRef.current;
    if (!el) return;
    const update = () => {
      const top = el.scrollTop > 2;
      const bottom = el.scrollTop + el.clientHeight < el.scrollHeight - 2;
      el.dataset.fade = top && bottom ? "both" : top ? "top" : bottom ? "bottom" : "";
    };
    update();
    el.addEventListener("scroll", update, { passive: true });
    const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(update) : null;
    ro?.observe(el);
    return () => { el.removeEventListener("scroll", update); ro?.disconnect(); };
  }, [rows.length, futureGlass]);

  // Design Lab tags — make these surfaces pickable without changing their
  // current look (no variant class until a pick exists). The two filter selects
  // share one id so the Lab shows a single "filters" row that drives both.
  // Baked Enquiries defaults (Ellis's export, 2026-10-25); all Lab-overridable.
  const cardTag = useGlassTag("enquiries-card", "Enquiries · enquiry card", { light: "cs-501d00a1", dark: "cs-501d00c3" });

  // FLIP the list: actioned rows glide to their new sorted slot (with a lift)
  // and the rows between reflow to fill the gap. Animation is paused while the
  // search box is focused so per-keystroke filtering doesn't churn.
  const [listRef, enableAnim] = useAutoAnimate<HTMLDivElement>(enqMovePlugin);
  // Follow the actioned row to where it lands: set on an action, consumed once
  // the reordered list commits (below). Timestamped so a failed action that
  // never reorders can't trigger a stale scroll on a later change.
  const scrollTargetRef = useRef<{ id: string; at: number } | null>(null);

  // Tiles reflect the WHOLE set (not the filtered view). Mutually-exclusive
  // buckets so they read as a breakdown of the total.
  const tiles = useMemo(() => {
    const bucketById = new Map<string, AttentionBucket>();
    let needChecking = 0, awaiting = 0, expected = 0, onHold = 0, withSellers = 0, withBuyers = 0;
    for (const r of rows) {
      if (r.currentlyWith === "seller_solicitor") withSellers++; else withBuyers++;
      // One classification drives both the figures and the filters (§C).
      const bucket = classifyAttentionBucket(r);
      if (futureGlass) bucketById.set(r.transactionId, bucket);
      if (bucket === "onHold") onHold++;
      else if (bucket === "expected") expected++;
      else if (bucket === "needChecking") needChecking++;
      else awaiting++;
    }
    return { total: rows.length, needChecking, awaiting, expected, onHold, withSellers, withBuyers, bucketById };
  }, [rows, futureGlass]);

  const activeSummary = futureGlass ? summary : "all";
  const summaryBuckets = tiles.bucketById;
  const shown = useMemo(() => {
    const needle = q.trim().toLowerCase();
    let list = rows.filter((r) => {
      if (activeSummary !== "all" && summaryBuckets.get(r.transactionId) !== activeSummary) return false;
      if (side !== "all" && r.currentlyWith !== side) return false;
      if (!needle) return true;
      // audit 7.2: also match the individual case handler's name and the solicitor
      // emails, so "Sarah" (a handler at a firm shown by its firm name) still finds the file.
      return (
        r.address.toLowerCase().includes(needle) ||
        r.clientNames.toLowerCase().includes(needle) ||
        (r.vendorSolicitor ?? "").toLowerCase().includes(needle) ||
        (r.purchaserSolicitor ?? "").toLowerCase().includes(needle) ||
        (r.vendorSolicitorContactName ?? "").toLowerCase().includes(needle) ||
        (r.purchaserSolicitorContactName ?? "").toLowerCase().includes(needle) ||
        (r.vendorSolicitorEmail ?? "").toLowerCase().includes(needle) ||
        (r.purchaserSolicitorEmail ?? "").toLowerCase().includes(needle)
      );
    });
    const rank = (r: OpenEnquiryRow) =>
      r.stalled ? 0 : (r.needsAttention ? 1 : r.restingUntil ? 3 : 2);
    if (sort === "attention") list = [...list].sort((a, b) => rank(a) - rank(b) || b.quietDays - a.quietDays);
    else if (sort === "quietest") list = [...list].sort((a, b) => b.quietDays - a.quietDays);
    else list = [...list].sort((a, b) => (b.lastMovement?.occurredAt ? new Date(b.lastMovement.occurredAt).getTime() : 0) - (a.lastMovement?.occurredAt ? new Date(a.lastMovement.occurredAt).getTime() : 0));
    return list;
  }, [rows, q, side, sort, activeSummary, summaryBuckets]);

  const selectionFilters = JSON.stringify([q, side, sort, activeSummary]);
  const previousSelection = useRef({ id: null as string | null, index: 0, filters: selectionFilters });
  const recoveryTarget = useRef<HTMLElement | null>(null);
  const focusWasInRecord = useRef(false);
  const fallbackIndex = previousSelection.current.filters === selectionFilters ? previousSelection.current.index : 0;
  const selected = futureGlass
    ? shown.find(row => row.transactionId === selectedId) ?? shown[Math.min(fallbackIndex, shown.length - 1)]
    : undefined;
  const visibleSelectionId = selected?.transactionId;
  const selectedIndex = selected ? shown.indexOf(selected) : -1;
  useLayoutEffect(() => {
    const oldId = previousSelection.current.id;
    previousSelection.current = { id: visibleSelectionId ?? null, index: Math.max(0, selectedIndex), filters: selectionFilters };
    if (visibleSelectionId !== selectedId) setSelectedId(visibleSelectionId ?? null);
    if (oldId && oldId !== visibleSelectionId && focusWasInRecord.current && document.activeElement === document.body) {
      recoveryTarget.current?.focus();
    }
  }, [selectedId, selectedIndex, selectionFilters, visibleSelectionId]);
  const previous = shown[selectedIndex - 1];
  const next = shown[selectedIndex + 1];
  useEffect(() => {
    const queue = queueRef.current;
    const active = queue?.querySelector<HTMLElement>('[aria-pressed="true"]');
    if (!queue || !active || !queue.clientHeight) return;
    const bounds = queue.getBoundingClientRect();
    const row = active.getBoundingClientRect();
    if (row.top < bounds.top) queue.scrollTop += row.top - bounds.top;
    else if (row.bottom > bounds.bottom) queue.scrollTop += row.bottom - bounds.bottom;
  }, [selected, selectedIndex]);
  const records = futureGlass ? selected ? [selected] : [] : shown;
  const Workspace = futureGlass ? "div" : Fragment;

  // After the reordered list commits, pan the actioned row into view so the user
  // travels with it and sees where it settles (often lower down). Only fires for
  // action-driven reorders (scrollTargetRef is set in run()), not search/sort.
  useEffect(() => {
    const t = scrollTargetRef.current;
    if (!t || futureGlass) return;
    if (Date.now() - t.at > 4000) { scrollTargetRef.current = null; return; }
    const node = document.querySelector(`[data-tx="${t.id}"]`) as HTMLElement | null;
    if (!node) return; // not yet in the reordered DOM, or the row left the list
    const reduce = !!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    node.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "nearest" });
    scrollTargetRef.current = null;
  }, [shown, futureGlass]);

  // Esc closes the drag-confirm modal.
  useEffect(() => {
    if (!dragConfirm) return;
    const h = (e: KeyboardEvent) => { if (e.key === "Escape") setDragConfirm(null); };
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, [dragConfirm]);

  // ── §14 Background refresh (Future Glass) ──────────────────────────────────
  // Consistent with RemindersWorkspace: the workspace is NEVER swapped for a
  // skeleton on a background refresh — content stays visible and in place. When
  // the tab regains focus after a spell away we pull fresh server data; a genuine
  // change then gives one quiet "updated" cue (armed for a short window so a
  // user-driven revalidation isn't mislabelled). A failed refresh just leaves the
  // current, still-valid data on screen.
  const refreshArmed = useRef(false);
  useEffect(() => {
    if (!futureGlass || preview) return;
    let hiddenAt: number | null = document.hidden ? Date.now() : null;
    const onVisibility = () => {
      if (document.hidden) { hiddenAt = Date.now(); return; }
      if (hiddenAt === null) return;
      const away = Date.now() - hiddenAt;
      hiddenAt = null;
      if (away >= 60_000) {
        refreshArmed.current = true;
        router.refresh();
        window.setTimeout(() => { refreshArmed.current = false; }, 2000);
      }
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => document.removeEventListener("visibilitychange", onVisibility);
  }, [futureGlass, preview, router]);

  // A fingerprint of the rows' meaningful state, so we can tell a real update from
  // a no-op refresh and only cue when something actually moved.
  const rowsSignature = useMemo(
    () => rows.map(r => `${r.transactionId}:${r.status}:${r.quietDays}:${r.lastMovement?.occurredAt ? +new Date(r.lastMovement.occurredAt) : 0}`).join("|"),
    [rows],
  );
  const prevSignature = useRef(rowsSignature);
  useEffect(() => {
    if (prevSignature.current !== rowsSignature) {
      if (futureGlass && !preview && refreshArmed.current) feedback.notify("Enquiries updated");
      prevSignature.current = rowsSignature;
      refreshArmed.current = false;
    }
  }, [rowsSignature, futureGlass, preview, feedback]);

  // ── §14 Selection recovery ─────────────────────────────────────────────────
  // Selection moves to a neighbouring file when the current file leaves the queue.
  // When the file we were
  // actually viewing leaves the book entirely (its enquiries concluded, or
  // another user resolved/reassigned them), give one quiet, named cue — but NOT
  // when the user simply picked another property, and NOT on an in-place sort.
  const prevSelRef = useRef<{ id: string; addr: string } | null>(null);
  useEffect(() => {
    if (!futureGlass) return;
    const prev = prevSelRef.current;
    // Fires in the real app and in a preview/demo alike — it is a pure UI cue
    // (no server), so a specimen can exercise the real recovery logic.
    if (prev && prev.id !== selected?.transactionId && !rows.some(r => r.transactionId === prev.id)) {
      feedback.notify(`Enquiries resolved for ${prev.addr}`);
    }
    prevSelRef.current = selected ? { id: selected.transactionId, addr: selected.address.split(",")[0].trim() } : null;
  }, [selected, rows, futureGlass, feedback]);

  // Returns the save result (audit 8.3) so an awaiting caller — e.g. the log sheet —
  // can keep itself open on failure. Existing fire-and-forget callers ignore it.
  function run(id: string, fn: () => Promise<{ ok: boolean; reason?: string }>, msg: string, previewUpdate?: PreviewUpdate): Promise<{ ok: boolean; error?: string; reason?: string }> {
    if (busyId || (futureGlass && saving.current)) return Promise.resolve({ ok: false });
    if (futureGlass) {
      saving.current = true;
      setSelectedId(id);
    } else scrollTargetRef.current = { id, at: Date.now() };
    setBusyId(id);
    const activity = futureGlass ? feedback.publish({ title: "Saving enquiry update", channel: "enquiries" }) : null;
    // A "pending" preview deliberately never resolves, so an awaiting sheet stays in
    // its saving state (the canonical "action pending" demonstration).
    if (preview?.outcome === "pending") return new Promise<{ ok: boolean; error?: string; reason?: string }>(() => {});
    const reportError = (message: string) => activity ? activity.fail(message) : toast.error(message);
    return new Promise<{ ok: boolean; error?: string; reason?: string }>((resolve) => {
      startTransition(async () => {
        let result: { ok: boolean; error?: string; reason?: string } = { ok: false };
        try {
          const res = preview ? { ok: preview.outcome === "success", reason: preview.outcome === "blocked" ? "prereqs_missing" : undefined } : await fn();
          if (res?.ok) {
            if (previewUpdate) preview?.onUpdate?.(id, previewUpdate);
            // §15: honour a partial-success outcome (the record saved, but the email
            // step logged / failed / is unconfirmed) via the shell feedback. Atomic
            // actions report no outcome and fall through to a plain success.
            // TODO(audit-15): drop the cast once app/actions/enquiries types `outcome`.
            const outcome = (res as { outcome?: ChaseOutcome }).outcome;
            if (activity) surfaceOutcome(activity, msg, outcome); else toast.success(msg);
            if (!preview) {
              refreshNavBadges();
              if (futureGlass && history[id]) {
                void loadHistory(id);
              }
            }
            result = { ok: true };
          }
          // Give the real reason where we have one. "prereqs_missing" means an
          // earlier step on the file isn't confirmed yet, so the loop can't close.
          // Tell the agent that rather than the generic "try again".
          else if (res?.reason === "prereqs_missing") {
            const m = "An earlier step needs confirming first before you can mark enquiries satisfied.";
            reportError(m); result = { ok: false, error: m, reason: "prereqs_missing" };
          }
          else { const m = "That didn't save. Please try again."; reportError(m); result = { ok: false, error: m }; }
        } catch { const m = "That didn't save. Please try again."; reportError(m); result = { ok: false, error: m }; }
        finally { saving.current = false; setBusyId(null); resolve(result); }
      });
    });
  }

  function toggleExpand(id: string) {
    if (expandedId === id) { setExpandedId(null); return; }
    setExpandedId(id);
    if (!history[id]) void loadHistory(id);
  }

  async function loadHistory(id: string) {
      setHistory((h) => ({ ...h, [id]: "loading" }));
      try {
        const entries = preview ? preview.history : await getEnquiryHistoryAction(id, futureGlass);
        setHistory((h) => ({ ...h, [id]: entries }));
      } catch {
        setHistory((h) => ({ ...h, [id]: futureGlass ? "error" : [] }));
      }
  }

  const dossierOnly = futureGlass && preview?.dossierOnly;
  const queueNavigation = <EnquiryQueueNavigation selectedIndex={selectedIndex} count={shown.length}
    previous={previous} next={next} setSelectedId={setSelectedId} />;

  return (
    <div className={futureGlass ? "fge" : embedded ? "enq-embedded" : undefined}
      onFocusCapture={futureGlass ? event => {
        if (event.currentTarget.contains(event.target)) focusWasInRecord.current = !!event.target.closest("[data-tx]");
      } : undefined}>
      {futureGlass && <GlassStyles />}
      {futureGlass && !dossierOnly && <>
        <h1 className="sr-only">Enquiries</h1>
        <span className="sr-only" role="status">{selected ? `${selected.address}, ${selectedIndex + 1} of ${shown.length}` : "No enquiries in this view"}</span>
        <EnquirySummary tiles={tiles} summary={summary} onChange={setSummary} />
        <div className="fge-toolbar" role="group" aria-label="Search, filter and sort enquiries">
          <div className="fge-search">
            <SearchField futureGlass value={q} onChange={setQ} placeholder="Search enquiries" ariaLabel="Search enquiries" />
          </div>
          <EnquirySideFilter side={side} setSide={setSide} />
          <EnquirySort sort={sort} setSort={setSort} />
        </div>
      </>}
      {/* Summary tiles — hidden in embedded (single-file) mode. */}
      {!embedded && !futureGlass && (
      <div style={{ marginBottom: 16 }}>
        <StatCards
          ariaLabel="Enquiries summary"
          cards={[
            {
              key: "total", icon: <ChatCircleDots size={22} weight="regular" />, tone: "coral",
              value: tiles.total.toLocaleString(), label: "In enquiries",
              sub: (
                <span className="enq-sub-split">
                  <span>{tiles.withSellers} with sellers</span>
                  <span className="enq-sub-dot"> · </span>
                  <span>{tiles.withBuyers} with buyers</span>
                </span>
              ),
            },
            { key: "need", icon: <WarningCircle size={22} weight="fill" />, tone: "warning", value: tiles.needChecking.toLocaleString(), label: "Need checking", sub: "Overdue or due today" },
            { key: "await", icon: <PaperPlaneTilt size={22} weight="regular" />, tone: "info", value: tiles.awaiting.toLocaleString(), label: "Awaiting replies", sub: "With a solicitor" },
            { key: "expected", icon: <CalendarBlank size={22} weight="regular" />, tone: "neutral", value: tiles.expected.toLocaleString(), label: "Expected", sub: "A reply date is set" },
          ]}
        />
      </div>
      )}

      {/* Toolbar — hidden in embedded (single-file) mode. */}
      {!embedded && !futureGlass && (
      <div className="enq-toolbar" data-bloom>
        {/* Canonical agent-input search (leading magnifier). */}
        <div style={{ position: "relative", flex: "1 1 260px", minWidth: 200 }}>
          <MagnifyingGlass size={15} style={{ position: "absolute", left: 12, top: "50%", transform: "translateY(-50%)", color: "var(--agent-text-muted)", pointerEvents: "none" }} />
          <input value={q} onChange={(e) => setQ(e.target.value)} onFocus={() => enableAnim(false)} onBlur={() => enableAnim(true)} placeholder="Search by address, client or solicitor…" aria-label="Search enquiries" className="agent-input agent-input-sm" style={{ width: "100%", paddingLeft: 34, fontSize: "var(--agent-text-body-sm, 13px)", height: 38 }} />
        </div>
        {/* Canonical Select, sized to sit level with the toolbar (38px / radius 10). */}
        <div style={{ minWidth: 150 }}>
          <Select value={side} onChange={(v) => setSide(v as typeof side)} fullWidth={false} height={38} radius={10} options={[{ value: "all", label: "All sides" }, { value: "seller_solicitor", label: "With seller's solicitor" }, { value: "buyer_solicitor", label: "With buyer's solicitor" }]} />
        </div>
        <label className="enq-sort-label">Sort:</label>
        <div style={{ minWidth: 150 }}>
          <Select value={sort} onChange={(v) => setSort(v as SortKey)} fullWidth={false} height={38} radius={10} options={[{ value: "attention", label: "Needs attention" }, { value: "quietest", label: "Quietest first" }, { value: "recent", label: "Recently updated" }]} />
        </div>
      </div>
      )}

      <Workspace {...(futureGlass && selected && !dossierOnly ? { className: "fge-workbench" } : {})}>
      {futureGlass && !dossierOnly && selected && (
        <>
          <EnquiryQueue rows={shown} selected={selected} onSelect={setSelectedId} listRef={queueRef} navigation={queueNavigation} />
        </>
      )}
      {futureGlass && !dossierOnly && (selected || queueOpen) && (
          <EnquiryCompactQueue rows={shown} selected={selected} navigation={queueNavigation} queueOpen={queueOpen}
            q={q} onSearch={setQ} onOpen={() => setQueueOpen(true)} onClose={() => setQueueOpen(false)}
            onSelect={id => { setSelectedId(id); setQueueOpen(false); }} />
      )}
      <div className="enq-list" ref={futureGlass ? undefined : listRef} data-bloom={futureGlass ? undefined : true}>
        {records.map((r) => {
          const signedPhoto = r.photoStoragePath ? signedPhotos[r.photoStoragePath] ?? null : null;
          const busy = futureGlass ? busyId !== null || solicitorEditor !== null : busyId === r.transactionId;
          const pill = statusPill(r);
          const isSeller = r.currentlyWith === "seller_solicitor";
          const withBuyer = !isSeller;
          const [line1, ...rest] = r.address.split(",");
          const expanded = expandedId === r.transactionId;
          const detail = (
            <ExpandedDetail
              futureGlass={futureGlass} expanded={expanded} row={r} history={history[r.transactionId]}
              activityPreview={preview?.activityPreview}
              onRetryHistory={() => {
                const retry = preview?.activityPreview?.retry;
                if (retry) setHistory(previous => ({ ...previous, [r.transactionId]: retry }));
                else void loadHistory(r.transactionId);
              }}
              emailConnected={emailConnected} busy={busy}
              onLog={mode => setLogSheet({ row: r, mode })}
              onChase={(method, details) => run(r.transactionId, () => logEnquiryChaseAction({ transactionId: r.transactionId, method, ...details }), `Logged: chased by ${method}`)}
              onExpected={date => run(r.transactionId, () => setEnquiryExpectedDateAction({ transactionId: r.transactionId, date }), date ? "Expected date set" : "Expected date cleared", { type: "expected", date })}
              onSnooze={(untilISO, reason) => run(r.transactionId, () => setEnquirySnoozeAction({ transactionId: r.transactionId, untilISO, reason }), "Snoozed")}
            />
          );
          return (
            <div
              key={r.transactionId}
              data-tx={r.transactionId}
              className={`enq-card${menuRowId === r.transactionId ? " enq-card--menu" : ""} ${futureGlass ? "fg-surface" : cardTag.className}`}
              {...(futureGlass ? {} : cardTag.props)}
              data-busy={!futureGlass && busy ? "" : undefined}
              aria-busy={futureGlass && busyId === r.transactionId ? true : undefined}
            >
              {/* The whole row toggles expand/collapse, EXCEPT the file link, the
                  court slider, and the action cluster — those keep their own
                  behaviour (navigate / drag / act). Caret stays as the keyboard
                  path (critique E1). */}
              <div
                className={futureGlass ? "fge-dossier-head" : "enq-row2 enq-row2-clickable"}
                role="presentation"
                onClick={futureGlass ? undefined : (e) => { if (!(e.target as HTMLElement).closest(".enq-idlink, .enq-slider, .enq-actions2")) toggleExpand(r.transactionId); }}
              >
                {/* Photo + address are one link: hovering anywhere (photo or
                    town) highlights the address, clicking opens the file. */}
                <Link href={preview ? "#" : withFrom(`/agent/transactions/${r.transactionId}`, "/agent/enquiries")} onClick={preview ? e => e.preventDefault() : undefined} className="enq-idlink" ref={futureGlass ? node => { recoveryTarget.current = node; } : undefined} aria-label={`Open ${line1.trim()}`}>
                  <PropertyThumb photoUrl={signedPhoto} size={futureGlass ? 40 : 52} />
                  <div className="enq-idcol">
                    {/* Address + town stay a block on the left; tenure/price is a
                        sibling so mobile can float it to the right of them,
                        stacked and dot-free (critique 2026-10-15). Desktop keeps
                        the inline "Freehold · £450,000" line beneath the address. */}
                    <div className="enq-idmain">
                      <span className="enq-addr" data-sensitive="true">{line1.trim()}</span>
                      {rest.length > 0 && <div className="enq-town" data-sensitive="true">{rest.join(",").trim()}</div>}
                    </div>
                    {(r.tenure || fmtPrice(r.price)) && (
                      <div className="enq-meta2">
                        {r.tenure && <span className={futureGlass ? "fge-tenure" : undefined} style={{ textTransform: "capitalize" }}>{r.tenure}</span>}
                        {!futureGlass && r.tenure && fmtPrice(r.price) && <span className="enq-metadot" aria-hidden>·</span>}
                        {fmtPrice(r.price) && <span className={futureGlass ? "fge-price" : undefined}>{fmtPrice(r.price)}</span>}
                      </div>
                    )}
                  </div>
                </Link>

                {/* Court slider */}
                {futureGlass ? (
                  <>
                  <SolicitorOwnership row={r} busy={busy} onTransfer={dir => setDragConfirm({ row: r, dir })}
                    onEdit={(side, details, title) => setSolicitorEditor({ id: r.transactionId, side, details, title })} />
                  {/* audit 3/3.1/3.2: one plain-English next-action line + context. */}
                  {(() => { const na = enquiryNextAction(r); return (
                    <div className={`enq-nextaction enq-na-${na.tone}`}>
                      <span className="enq-na-instruction">{na.instruction}</span>
                      {na.context && <span className="enq-na-context">{na.context}</span>}
                    </div>
                  ); })()}
                  {/* audit 8.1: the latest recorded update on the card, without opening Activity. */}
                  {r.lastMovement?.note && (
                    <div className="enq-latest">
                      <span className="enq-latest-meta">{fmtDay(r.lastMovement.occurredAt)}{r.lastMovement.byName ? ` · ${extractFirstName(r.lastMovement.byName)}` : ""}</span>
                      <span className="enq-latest-note">{r.lastMovement.note}</span>
                    </div>
                  )}
                  </>
                ) : (
                <div className="enq-slider">
                  <ChaseBar stage={r.chaseBar.stage} progress={r.chaseBar.progress} isSeller={isSeller} onDragCommit={(dir) => setDragConfirm({ row: r, dir })} />
                  <div className="enq-ends">
                    <span className={`enq-end${isSeller ? " is-active" : ""}`}>Seller&apos;s solicitor</span>
                    <span className={`enq-end${!isSeller ? " is-active" : ""}`}>Buyer&apos;s solicitor</span>
                  </div>
                  <div className="enq-forwd">With the {courtLabel(r.currentlyWith)} for {r.quietDays} {r.quietDays === 1 ? "day" : "days"}</div>
                </div>

                )}

                {/* Status */}
                <div className="enq-statuscol">
                  <span className={`enq-pill2 enq-pill-${pill.tone}`}>{pill.tone === "green" ? <CheckCircle size={12} weight="fill" /> : pill.tone === "danger" ? <WarningCircle size={12} weight="fill" /> : pill.tone === "amber" ? <CalendarBlank size={12} /> : <ClockCountdown size={12} />}{futureGlass && r.restingReason === "chased" && r.restingUntil ? "Chased, back " + fmtDay(r.restingUntil) : pill.label}</span>
                  {/* audit 2.3: when partial, the specific outstanding note is the most
                      valuable signal, so show it alongside the generic line rather than
                      hiding it behind "Partial replies received". */}
                  <span className="enq-substatus">{r.partial ? (r.outstandingNote ? `Partial replies received · ${r.outstandingNote}` : (futureGlass ? "Partial replies received" : "Some replies in · more to come")) : (r.outstandingNote || (!futureGlass && (withBuyer ? "With the buyer's solicitor to review" : "Replies outstanding")))}</span>
                </div>

                {/* Actions — court-aware, responsive: a split button on desktop
                    (one-click primary + a ▾ for the rest) collapses to a single
                    "Update" menu below the tablet breakpoint. A calendar icon
                    arms an inline "happened earlier" strip that backdates the
                    clock. See RowActions. */}
                <RowActions
                  row={r}
                  futureGlass={futureGlass}
                  busy={busy}
                  saving={futureGlass && busyId === r.transactionId}
                  isSeller={isSeller}
                  expanded={expanded}
                  onToggleExpand={() => toggleExpand(r.transactionId)}
                  onMenuOpenChange={(open) => setMenuRowId(open ? r.transactionId : (id) => (id === r.transactionId ? null : id))}
                  move={(opts, msg) => run(r.transactionId, () => logEnquiryMovementAction({ transactionId: r.transactionId, ...opts }), msg, { type: "movement", options: opts })}
                  onSatisfy={() => run(r.transactionId, () => markEnquiriesSatisfiedAction({ transactionId: r.transactionId }), "Enquiries satisfied", { type: "satisfied" })}
                  onResolveRaised={() => run(r.transactionId, () => markEnquiriesRaisedAction({ transactionId: r.transactionId }), "Enquiries raised confirmed")}
                  onSendChase={() => { setChaseRow(r); setChaseOpen(true); }}
                  onMarkChased={() => run(r.transactionId, () => markEnquiryChasedAction({ transactionId: r.transactionId }), "Chased, quiet for 2 working days")}
                  onPackHold={(held) => run(r.transactionId, () => setEnquiryPackHoldAction({ transactionId: r.transactionId, held }), held ? "On hold, waiting on the pack" : "Pack received, loop resumed")}
                  onOutstanding={(note) => run(r.transactionId, () => setEnquiryOutstandingAction({ transactionId: r.transactionId, note }), "Outstanding noted")}
                />
              </div>

              {/* Accordion: always mounted so the grid-rows 0fr→1fr reveal
                  animates both ways. The history fetch stays gated on expand
                  (toggleExpand), so collapsed rows don't hit the server. */}
              {futureGlass ? detail : (
                <div className={`agent-acc${expanded ? " open" : ""}`}>
                  <div className="agent-acc-in">{detail}</div>
                </div>
              )}
            </div>
          );
        })}
        {shown.length === 0 && futureGlass && (
          <div className="fg-surface" tabIndex={-1} ref={node => { recoveryTarget.current = node; }}>
            <CompactEmpty icon={rows.length ? <MagnifyingGlass size={20} /> : <ChatCircleDots size={20} />}
              heading={!rows.length ? "No sales at enquiry stage" : summary !== "all" && tiles[summary] === 0 ? summaryEmpty[summary] : "No matching enquiries"}
              text={rows.length ? (summary === "all" ? "Try another search or solicitor filter." : "Try another summary, search or solicitor filter.") : "Sales will appear here when they reach the enquiries stage."} />
          </div>
        )}
        {shown.length === 0 && !futureGlass && (
          <div className="agent-glass-strong" style={{ borderRadius: "var(--agent-radius-xl)", padding: "22px 24px" }}>
            <EmptyState
              icon={rows.length === 0 ? <ChatCircleDots size={24} weight="regular" /> : <MagnifyingGlass size={24} weight="regular" />}
              title={rows.length === 0 ? "No sales at enquiry stage" : "No matches"}
              description={rows.length === 0 ? "Sales will appear here when they reach the enquiries stage." : "No enquiries match your search or filter."}
            />
          </div>
        )}
      </div>

      </Workspace>
      {!futureGlass && !embedded && rows.length > 0 && <p className="enq-foot">Showing {shown.length} of {rows.length} {rows.length === 1 ? "enquiry" : "enquiries"}</p>}

      {solicitorEditor && (preview ? (
        <GlassDrawer open mode="modal" title={solicitorEditor.title} onClose={() => setSolicitorEditor(null)}>
          <p>Preview only. Solicitor records are untouched.</p>
        </GlassDrawer>
      ) : (
        <AddSolicitorModal
          glass
          transactionId={solicitorEditor.id}
          side={solicitorEditor.side}
          editorLabel={solicitorEditor.title}
          initialSelection={solicitorEditor.details.firmId ? {
            firmId: solicitorEditor.details.firmId,
            firmName: solicitorEditor.details.firm ?? "",
            contactId: solicitorEditor.details.handlerId ?? null,
            contactName: solicitorEditor.details.handler,
            phone: solicitorEditor.details.phone,
            email: solicitorEditor.details.email,
          } : undefined}
          onAdded={() => { router.refresh(); feedback.notify("Solicitor assignment saved"); }}
          onDetailsSaved={() => { router.refresh(); feedback.notify("Solicitor contact details saved"); }}
          onClose={() => setSolicitorEditor(null)}
        />
      ))}

      {dragConfirm && (() => {
        const id = dragConfirm.row.transactionId;
        const addr = dragConfirm.row.address.split(",")[0].trim();
        const toBuyer = dragConfirm.dir === "to_buyer";
        // Shared body + actions, lifted so the legacy confirm and the forward
        // GlassDrawer render identical nodes (critique #271). Default unchanged.
        const confirmBody = (
          <p className="enq-modal-body">
            {toBuyer
              ? `This moves ${addr} to the buyer's solicitor to review. Only confirm once all replies are across.`
              : `This moves ${addr} back to the seller's solicitor for another round of enquiries.`}
          </p>
        );
        const confirmActions = toBuyer ? (
          <>
            <button type="button" className={buttonClasses({ variant: "primary", size: "sm" })} style={futureGlass ? { gap: 5 } : { ["--foreground" as string]: "var(--agent-success)", ["--background" as string]: "#fff", gap: 5 } as React.CSSProperties} onClick={() => { run(id, () => logEnquiryMovementAction({ transactionId: id, mode: "handover", flipsCourtTo: "buyer_solicitor", kind: "replies_sent", note: "Replies sent" }), "Replies sent, moved to the buyer's side"); setDragConfirm(null); }}>
              <Checks size={14} weight="bold" /> Yes, replies issued in full
            </button>
            <button type="button" className={buttonClasses({ variant: "secondary", size: "sm" })} onClick={() => { run(id, () => logEnquiryMovementAction({ transactionId: id, mode: "touch", kind: "partial_replies", note: "Some replies sent across" }), "Logged: some replies in"); setDragConfirm(null); }}>
              Only some replies in
            </button>
            <button type="button" className={buttonClasses({ variant: "ghost", size: "sm" })} onClick={() => setDragConfirm(null)}>Cancel</button>
          </>
        ) : (
          <>
            <button type="button" className={buttonClasses({ variant: "primary", size: "sm" })} style={futureGlass ? { gap: 5 } : { ["--foreground" as string]: "var(--agent-coral)", ["--background" as string]: "#fff", gap: 5 } as React.CSSProperties} onClick={() => { run(id, () => logEnquiryMovementAction({ transactionId: id, mode: "handover", flipsCourtTo: "seller_solicitor", kind: "raised", note: "Further enquiries raised" }), "Further enquiries raised, moved to the seller's side"); setDragConfirm(null); }}>
              <ArrowRight size={14} weight="bold" /> Yes, raise further
            </button>
            <button type="button" className={buttonClasses({ variant: "ghost", size: "sm" })} onClick={() => setDragConfirm(null)}>Cancel</button>
          </>
        );
        const confirmTitle = toBuyer ? "Replies issued in full?" : "Raise further enquiries?";
        if (glass || futureGlass) {
          return (
            <GlassDrawer
              open
              mode="modal"
              zLayer="escalated"
              title={confirmTitle}
              onClose={() => setDragConfirm(null)}
              footer={<div className="enq-modal-actions" style={{ width: "100%" }}>{confirmActions}</div>}
            >
              {confirmBody}
            </GlassDrawer>
          );
        }
        return (
          <div className="enq-modal-overlay" role="presentation" onClick={() => setDragConfirm(null)}>
            <div className="enq-modal" role="dialog" aria-modal="true" aria-label={toBuyer ? "Confirm replies issued in full" : "Confirm raising further enquiries"} onClick={(e) => e.stopPropagation()}>
              <h3 className="enq-modal-title">{confirmTitle}</h3>
              {confirmBody}
              <div className="enq-modal-actions">
                {confirmActions}
              </div>
            </div>
          </div>
        );
      })()}

      {logSheet && !preview && (
        <EnquiryLogSheet
          glass={futureGlass}
          mode={logSheet.mode}
          transactionId={logSheet.row.transactionId}
          address={logSheet.row.address.split(",")[0].trim()}
          parties={logSheet.row.parties}
          defaultPartyId={logSheet.row.currentlyWith === "seller_solicitor" ? "vsol" : "psol"}
          busy={busyId === logSheet.row.transactionId}
          onSubmit={(d) => run(logSheet.row.transactionId, () => logEnquiryChaseAction({ transactionId: logSheet.row.transactionId, method: logSheet.mode, outcome: d.outcome, note: d.note, partyLabel: d.partyLabel, contactId: d.contactId }), logSheet.mode === "phone" ? "Call logged" : "Email logged")}
          onClose={() => setLogSheet(null)}
        />
      )}

      {!preview && chaseOpen && chaseRow && (() => {
        // Same drawer (ChaseDrawer) in enquiry mode as the hub + reminder enquiry
        // chases: the court solicitor as the fixed recipient + the side's clients
        // as CC, built from the triage row. `enquiry` swaps only the Generate/Send
        // logic; the UI is the shared one.
        const court = chaseRow.currentlyWith;
        const side: "vendor" | "purchaser" = court === "seller_solicitor" ? "vendor" : "purchaser";
        const solName = court === "seller_solicitor" ? chaseRow.vendorSolicitor : chaseRow.purchaserSolicitor;
        const solEmail = court === "seller_solicitor" ? chaseRow.vendorSolicitorEmail : chaseRow.purchaserSolicitorEmail;
        const clients = chaseRow.parties.filter((p) => p.kind === "client" && p.side === side && !!p.contactId);
        const contacts = [
          { id: "enq-solicitor", name: solName ?? "The solicitor", roleType: "solicitor", email: solEmail ?? null, side, firmName: solName },
          ...clients.map((p) => ({ id: p.contactId as string, name: p.label, roleType: side, email: p.email ?? null })),
        ];
        return (
          <ChaseDrawer
            chaseTaskId=""
            transactionId={chaseRow.transactionId}
            propertyAddress={chaseRow.address}
            propertyPhotoUrl={chaseRow.photoStoragePath ? signedPhotos[chaseRow.photoStoragePath] ?? null : null}
            milestoneName="Enquiries"
            chaseCount={chaseRow.chaseCount}
            contacts={contacts}
            preferRole="solicitor"
            defaultAddRole={side}
            enquiry
            intendedCourt={court}
            shellSendFeedback={futureGlass}
            onClose={() => setChaseOpen(false)}
            onSent={() => {}}
            onChaseSent={() => {
              refreshNavBadges();
              if (expandedId === chaseRow.transactionId) void loadHistory(chaseRow.transactionId);
            }}
          />
        );
      })()}
      {preview && (logSheet || chaseOpen) && (
        <GlassDrawer open mode="modal" zLayer="escalated" title={logSheet ? "Log a chase" : "Send a chase"} onClose={() => { setLogSheet(null); setChaseOpen(false); }}>
          <p>Preview only. No chase will be sent or recorded.</p>
        </GlassDrawer>
      )}
    </div>
  );
}

// ─── Row action cluster ───────────────────────────────────────────────────────
// Responsive: a split button on desktop (one-click primary + ▾ for the rest)
// that collapses to a single "Update" menu on tablet/mobile. A calendar icon
// arms an inline "happened earlier" strip that backdates the movement so the
// chase cadence + "for N days" count from the real event day, not the click.
// Backdating covers the clock-resetting actions (handovers + "still with them").

type MoveOpts = {
  mode?: EnquiryMovementMode;
  flipsCourtTo?: EnquiryCourt | null;
  kind?: EnquiryMovementKind;
  note?: string;
  occurredAt?: string;
};

type EnquiryQueueProps = {
  rows: OpenEnquiryRow[];
  selected?: OpenEnquiryRow;
  onSelect: (id: string) => void;
  navigation?: React.ReactNode;
};

export function EnquiryQueueNavigation({ selectedIndex, count, previous, next, setSelectedId }: {
  selectedIndex: number;
  count: number;
  previous?: OpenEnquiryRow;
  next?: OpenEnquiryRow;
  setSelectedId: (id: string) => void;
}) {
  return (
    <nav className="fge-record-nav" aria-label="Navigate enquiry queue">
                  <span>{selectedIndex + 1} of {count}</span>
                  <button type="button" className="agent-icon-btn agent-icon-btn-sm" disabled={!previous} aria-label="Previous property" onClick={() => previous && setSelectedId(previous.transactionId)}><CaretLeft size={15} aria-hidden /></button>
                  <button type="button" className="agent-icon-btn agent-icon-btn-sm" disabled={!next} aria-label="Next property" onClick={() => next && setSelectedId(next.transactionId)}><CaretRight size={15} aria-hidden /></button>
                </nav>
  );
}

type EnquirySide = "all" | EnquiryCourt;

export function EnquirySideFilter({ side, setSide }: { side: EnquirySide; setSide: (value: EnquirySide) => void }) {
  return (
    <div className="fge-side">
      <GlassTabs<EnquirySide> aria-label="Filter by solicitor" value={side} onValueChange={setSide} size="sm" highlightClassName="fge-selection" options={[
        { value: "all", label: "All sides" }, { value: "seller_solicitor", label: "Seller’s side" }, { value: "buyer_solicitor", label: "Buyer’s side" },
      ]} />
    </div>
  );
}

export function EnquirySort({ sort, setSort }: { sort: SortKey; setSort: (value: SortKey) => void }) {
  return <CollectionSortMenu options={sortOptions.map(({ value, ...option }) => ({ key: value, ...option }))}
    selected={sort} active={sort !== sortOptions[0]?.value} onSelect={setSort} />;
}

export function EnquiryActivityToggle({ futureGlass, expanded, onToggleExpand }: { futureGlass: boolean; expanded: boolean; onToggleExpand: () => void }) {
  return (
    <button type="button" className={futureGlass ? "hw-quiet" : "agent-icon-btn agent-icon-btn-md"} aria-label={futureGlass ? (expanded ? "Hide activity" : "Show activity") : (expanded ? "Hide details" : "Show details")} aria-expanded={expanded} onClick={onToggleExpand}>
      {futureGlass && <span>{expanded ? "Hide activity" : "Activity"}</span>}
      <CaretDown size={15} weight="bold" style={{ transform: expanded ? "rotate(180deg)" : "none", transition: "transform 200ms" }} />
    </button>
  );
}

type EnquirySummaryCounts = { total: number; needChecking: number; awaiting: number; expected: number; onHold?: number };

export function EnquirySummaryFilters({ tiles, summary, onChange }: {
  tiles: EnquirySummaryCounts;
  summary: SummaryFilter;
  onChange: (value: SummaryFilter) => void;
}) {
  return (
    <SummaryFilters<SummaryFilter> blurOnChange label="Filter by enquiry status" value={summary} onChange={onChange} options={[
      { value: "all", label: "In enquiries", count: tiles.total },
      { value: "needChecking", label: "Need checking", count: tiles.needChecking, tone: "attention" },
      { value: "awaiting", label: "Awaiting replies", count: tiles.awaiting },
      { value: "expected", label: "Expected", count: tiles.expected },
      // audit 7.1: held (management-pack) files are a real bucket. Show the chip only
      // when something is held, so the visible categories always reconcile to the total.
      ...((tiles.onHold ?? 0) > 0 ? [{ value: "onHold" as const, label: "On hold", count: tiles.onHold ?? 0 }] : []),
    ]} />
  );
}

export function EnquirySummary({ tiles, summary, onChange }: {
  tiles: EnquirySummaryCounts & { withSellers: number; withBuyers: number };
  summary: SummaryFilter;
  onChange: (value: SummaryFilter) => void;
}) {
  return (
    <section className="fg-surface fge-summary" aria-label="Enquiries summary">
          <EnquirySummaryFilters tiles={tiles} summary={summary} onChange={onChange} />
          {/* The distribution bar is the canonical RatioMeter in its two-segment
              configuration (coral seller / info buyer) — one authoritative meter,
              not a separate implementation. Same figures, same reading. */}
          {tiles.total > 0 && (
            <RatioMeter
              className="fge-distribution"
              label="Distribution by solicitor side"
              total={tiles.total}
              parts={[
                { value: tiles.withSellers, color: "var(--agent-coral)", label: "with sellers" },
                { value: tiles.withBuyers, color: "var(--agent-info)", label: "with buyers" },
              ]}
            />
          )}
        </section>
  );
}

export function EnquiryQueue({ rows, selected, onSelect, navigation, listRef }: EnquiryQueueProps & {
  listRef?: React.Ref<HTMLDivElement>;
}) {
  return (
    <section className="fg-surface fge-queue" aria-label="Property queue">
            <div className="fge-queue-head"><h2>Property queue</h2>{navigation}</div>
            <PropertyQueueRows rows={rows} selected={selected} onSelect={onSelect} listRef={listRef} className="fge-queue-list" />
          </section>
  );
}

export function EnquiryCompactQueue({
  rows, selected, onSelect, navigation, queueOpen, q, onSearch, onOpen, onClose,
}: EnquiryQueueProps & {
  queueOpen: boolean; q: string; onSearch: (value: string) => void; onOpen: () => void; onClose: () => void;
}) {
  return (
    <div className="fge-picker">
            <button type="button" className="hw-quiet" aria-haspopup="dialog" aria-expanded={queueOpen} onClick={onOpen}>
              <ListBullets size={16} aria-hidden /> Property queue
            </button>
            {selected && navigation}
            <GlassDrawer mode="sheet" open={queueOpen} onClose={onClose} title="Property queue">
              <div className="fge-sheet-queue">
                <SearchField futureGlass value={q} onChange={onSearch} placeholder="Search enquiries" ariaLabel="Search property queue" />
                {rows.length > 0
                  ? <PropertyQueueRows rows={rows} selected={selected} onSelect={onSelect} />
                  : <CompactEmpty icon={<MagnifyingGlass size={18} />} heading="No matching enquiries" text="Try another search." />}
              </div>
            </GlassDrawer>
          </div>
  );
}

function dateToISO(d: Date): string {
  const x = new Date(d);
  const m = String(x.getMonth() + 1).padStart(2, "0");
  const day = String(x.getDate()).padStart(2, "0");
  return `${x.getFullYear()}-${m}-${day}`;
}
function todayISO(): string {
  return dateToISO(new Date());
}
function tomorrowISO(): string {
  const t = new Date();
  t.setDate(t.getDate() + 1);
  return dateToISO(t);
}
function fmtBd(iso: string): string {
  if (iso === todayISO()) return "Today";
  return new Date(iso + "T00:00:00").toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
}
export function RowActions({
  futureGlass,
  saving,
  row, busy, isSeller, expanded, onToggleExpand, onMenuOpenChange, move, onSatisfy, onResolveRaised, onSendChase, onMarkChased, onPackHold, onOutstanding,
}: {
  row: OpenEnquiryRow;
  futureGlass: boolean;
  saving: boolean;
  busy: boolean;
  isSeller: boolean;
  expanded: boolean;
  onToggleExpand: () => void;
  onMenuOpenChange: (open: boolean) => void;
  move: (opts: MoveOpts, msg: string) => void;
  // audit 9: returns the result so a prereqs_missing block can be resolved inline.
  onSatisfy: () => Promise<{ ok: boolean; error?: string; reason?: string }>;
  onResolveRaised: () => Promise<{ ok: boolean; error?: string; reason?: string }>;
  onSendChase: () => void;
  onMarkChased: () => void;
  onPackHold: (held: boolean) => void;
  onOutstanding: (note: string) => void; // audit 2.2: optional outstanding note on partial
}) {
  const other = otherCourt(row.currentlyWith);
  const [menuOpen, setMenuOpen] = useState(false);
  const [satisfyArmed, setSatisfyArmed] = useState(false);
  // audit 9: set when mark-satisfied is blocked by an unconfirmed "enquiries raised"
  // prerequisite, so the agent can confirm it inline without leaving the page.
  const [satisfyBlocked, setSatisfyBlocked] = useState(false);
  // audit 2.1: one confirmation for recording replies, reached from BOTH the primary
  // button and the menu, instead of an immediate move. "some" opens an optional
  // outstanding note (audit 2.2) before logging partial.
  const [repliesArmed, setRepliesArmed] = useState<null | "pick" | "some">(null);
  const [outNote, setOutNote] = useState("");
  // audit 8.2: optional note capture before logging a progress update / solicitors-spoke.
  const [noteArmed, setNoteArmed] = useState<null | "update" | "solicitors_spoken">(null);
  const [noteText, setNoteText] = useState("");
  // Backdate popover: a little menu with the date picker on top and the
  // clock-resetting actions stacked below, each disabled until a date is chosen.
  // Elevates the card (via the menu class) so it can overflow; no row collapse.
  const [bdOpen, setBdOpen] = useState(false);
  const [bdISO, setBdISO] = useState("");
  const wrapRef = useRef<HTMLDivElement>(null);
  const overflowRef = useRef<HTMLButtonElement>(null);
  const actionAnchor = futureGlass ? overflowRef : wrapRef;

  // Keep the parent (card elevation for the dropdown) in sync with the menu.
  const changeMenu = (open: boolean) => { setMenuOpen(open); onMenuOpenChange(open); };

  function openBackdate() {
    setMenuOpen(false);
    setBdISO("");
    setBdOpen(true);
    onMenuOpenChange(true); // elevate the card so the popover isn't clipped
  }
  function closeBackdate() {
    setBdOpen(false);
    setBdISO("");
    onMenuOpenChange(false);
  }


  // Concrete movements. Backdatable ones take an optional ISO date.
  const doRepliesSent = (occurredAt?: string) => move({ mode: "handover", flipsCourtTo: other, kind: "replies_sent", note: "Replies sent", occurredAt }, `Replies sent, moved to the ${courtShort(other)}`);
  const doPartial = (occurredAt?: string) => move({ mode: "touch", kind: "partial_replies", note: "Some replies sent across", occurredAt }, "Logged: some replies in");
  // audit 8.2: an optional free-text note travels with the movement so the specific
  // detail ("agreed an indemnity instead of the certificate") isn't lost.
  const doStill = (occurredAt?: string, note?: string) => move({ mode: "touch", kind: "update", note, occurredAt }, "Progress noted");
  const doSpoke = (occurredAt?: string, note?: string) => move({ mode: "touch", kind: "solicitors_spoken", note, occurredAt }, "Logged: solicitors have spoken");
  const doRaise = (occurredAt?: string) => move({ mode: "handover", flipsCourtTo: "seller_solicitor", kind: "raised", note: "Further enquiries raised", occurredAt }, "Further enquiries raised, moved to the seller's side");
  const doWrong = () => move({ mode: "relabel", flipsCourtTo: other, kind: "correction" }, `Corrected: now with the ${courtShort(other)}`);

  // ── Armed: Mark satisfied (two-tap — it opens exchange) ──
  if (satisfyArmed) {
    return (
      <div className="enq-actions2" ref={wrapRef}>
        {/* audit 9: precise wording. Confirming the enquiries milestone does not itself
            exchange; it completes the step and clears the property from the queue. */}
        <span className="enq-confirm-q">Confirm all enquiries are satisfied? This completes the enquiries milestone and removes this property from the queue.</span>
        <button type="button" disabled={busy} className={buttonClasses({ variant: "primary", size: "sm" })} style={{ ["--foreground" as string]: "var(--agent-success)", ["--background" as string]: "#fff", gap: 5 } as React.CSSProperties} onClick={async () => { const res = await onSatisfy(); if (res.reason === "prereqs_missing") { setSatisfyArmed(false); setSatisfyBlocked(true); } else setSatisfyArmed(false); }}><Check size={14} weight="bold" /> Confirm</button>
        <button type="button" disabled={busy} className={buttonClasses({ variant: "ghost", size: "sm" })} onClick={() => setSatisfyArmed(false)}>Cancel</button>
      </div>
    );
  }

  // audit 9: the specific blocker, resolvable inline (no leaving the page). The only
  // prerequisite for "all enquiries satisfied" (PM20) is "enquiries raised" (PM14).
  if (satisfyBlocked) {
    return (
      <div className="enq-actions2" ref={wrapRef}>
        <span className="enq-confirm-q">Enquiries raised hasn&apos;t been confirmed yet. Confirm when the buyer&apos;s solicitor raised enquiries before completing this step.</span>
        <button type="button" disabled={busy} className={buttonClasses({ variant: "primary", size: "sm" })} style={{ gap: 5 }} onClick={async () => { const res = await onResolveRaised(); if (res.ok) { const sat = await onSatisfy(); setSatisfyBlocked(sat.reason === "prereqs_missing"); } }}><Check size={14} weight="bold" /> Confirm enquiries raised</button>
        <button type="button" disabled={busy} className={buttonClasses({ variant: "ghost", size: "sm" })} onClick={() => setSatisfyBlocked(false)}>Cancel</button>
      </div>
    );
  }

  // audit 2.1: one recording-replies interaction, from both entry points.
  if (repliesArmed) {
    return (
      <div className="enq-actions2" ref={wrapRef}>
        {repliesArmed === "pick" ? (
          <>
            <span className="enq-confirm-q">Have all replies been answered?</span>
            <button type="button" disabled={busy} title="Moves to the buyer's solicitor to review" className={buttonClasses({ variant: "primary", size: "sm" })} style={{ gap: 5 }} onClick={() => { setRepliesArmed(null); doRepliesSent(); }}><Checks size={14} weight="bold" /> All replies received</button>
            <button type="button" disabled={busy} title="Stays with the seller's solicitor; the rest are still outstanding" className={buttonClasses({ variant: "secondary", size: "sm" })} onClick={() => setRepliesArmed("some")}>Some replies received</button>
            <button type="button" disabled={busy} className={buttonClasses({ variant: "ghost", size: "sm" })} onClick={() => setRepliesArmed(null)}>Cancel</button>
          </>
        ) : (
          <>
            {/* audit 2.2: optional. Most of the time the solicitor just says "more to
                follow"; capture what remains only if it's known. */}
            <input className="agent-input agent-input-sm" style={{ minWidth: 200 }} placeholder="What's outstanding? (optional)" value={outNote} disabled={busy} onChange={(e) => setOutNote(e.target.value)} aria-label="What is outstanding (optional)" />
            <button type="button" disabled={busy} className={buttonClasses({ variant: "primary", size: "sm" })} style={{ gap: 5 }} onClick={() => { const n = outNote.trim(); setRepliesArmed(null); setOutNote(""); if (n) onOutstanding(n); doPartial(); }}><Checks size={14} weight="bold" /> Record partial</button>
            <button type="button" disabled={busy} className={buttonClasses({ variant: "ghost", size: "sm" })} onClick={() => { setRepliesArmed(null); setOutNote(""); }}>Cancel</button>
          </>
        )}
      </div>
    );
  }

  // audit 8.2: optional note before recording a progress update / solicitors-spoke.
  if (noteArmed) {
    const save = () => { const n = noteText.trim(); const kind = noteArmed; setNoteArmed(null); setNoteText(""); (kind === "solicitors_spoken" ? doSpoke : doStill)(undefined, n || undefined); };
    return (
      <div className="enq-actions2" ref={wrapRef}>
        <span className="enq-confirm-q">{noteArmed === "solicitors_spoken" ? "What was agreed? (optional)" : "What's the update? (optional)"}</span>
        <input className="agent-input agent-input-sm" style={{ minWidth: 220 }} placeholder="Add a note" value={noteText} disabled={busy} autoFocus onChange={(e) => setNoteText(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") save(); }} aria-label="Update note (optional)" />
        <button type="button" disabled={busy} className={buttonClasses({ variant: "primary", size: "sm" })} style={{ gap: 5 }} onClick={save}><Check size={14} weight="bold" /> Save</button>
        <button type="button" disabled={busy} className={buttonClasses({ variant: "ghost", size: "sm" })} onClick={() => { setNoteArmed(null); setNoteText(""); }}>Cancel</button>
      </div>
    );
  }

  // Backdatable actions for the popover (the clock-resetting ones).
  const bdActs = isSeller
    ? [
        { k: "rs", label: "Replies sent", desc: futureGlass ? "All replies sent to the buyer's solicitor" : "Full replies across → buyer's side", icon: <PaperPlaneTilt size={16} />, run: doRepliesSent },
        { k: "sp", label: futureGlass ? "Partial replies received" : "Some replies in", desc: futureGlass ? "Some enquiry replies remain outstanding" : "Partial, stays their court", icon: <Checks size={16} />, run: doPartial },
        { k: "st", label: futureGlass ? "Progress update received" : "Still with them", desc: futureGlass ? "Enquiries remain with the same solicitor" : "In touch, no move", icon: <ArrowsClockwise size={16} />, run: doStill },
        { k: "sk", label: "Solicitors have spoken", desc: futureGlass ? "Contact made, but replies remain outstanding" : "They've spoken, no replies yet", icon: <ChatCircleDots size={16} />, run: doSpoke },
      ]
    : [
        { k: "rf", label: "Raise further", desc: "Fresh round → seller's side", icon: <ArrowRight size={16} />, run: doRaise },
        { k: "st", label: futureGlass ? "Progress update received" : "Still with them", desc: futureGlass ? "Enquiries remain with the same solicitor" : "In touch, no move", icon: <ArrowsClockwise size={16} />, run: doStill },
        { k: "sk", label: "Solicitors have spoken", desc: futureGlass ? "Contact made, but replies remain outstanding" : "They've spoken, no replies yet", icon: <ChatCircleDots size={16} />, run: doSpoke },
      ];

  // ── Normal: split (desktop) / menu (tablet+mobile) ──
  const primaryGreen = !isSeller; // buyer-side primary is "Mark satisfied" (green)
  // audit 2.1: the quick "Replies sent" no longer moves immediately; it opens the
  // same "Have all replies been answered?" confirmation (shared with the menu entry).
  const onPrimary = isSeller ? () => setRepliesArmed("pick") : () => setSatisfyArmed(true);
  const chasePrimary = isSeller || (!row.awaitingPack && (row.stalled || row.needsAttention));
  const primaryLabel = isSeller ? "Replies sent" : "Mark satisfied";
  const primaryIcon = isSeller ? <PaperPlaneTilt size={14} weight="fill" /> : <CheckCircle size={14} weight="fill" />;

  const items = isSeller
    ? [
        { icon: <PaperPlaneTilt size={16} />, label: "Replies sent", desc: futureGlass ? "All replies sent to the buyer's solicitor" : "Full replies across → buyer's side", onClick: () => doRepliesSent() },
        { icon: <Checks size={16} />, label: futureGlass ? "Partial replies received" : "Some replies in", desc: futureGlass ? "Some enquiry replies remain outstanding" : "Partial, stays their court", onClick: () => doPartial() },
        { icon: <ArrowsClockwise size={16} />, label: futureGlass ? "Progress update received" : "Still with them", desc: futureGlass ? "Enquiries remain with the same solicitor" : "In touch, no move", onClick: () => setNoteArmed("update") },
        { icon: <ChatCircleDots size={16} />, label: "Solicitors have spoken", desc: futureGlass ? "Contact made, but replies remain outstanding" : "They've spoken, no replies yet", onClick: () => setNoteArmed("solicitors_spoken") },
        { icon: <ArrowsLeftRight size={16} />, label: futureGlass ? "Correct solicitor responsibility" : "Wrong side?", desc: futureGlass ? "Change the responsible side without resetting elapsed time" : "Fix the court, keep the timer", onClick: () => doWrong() },
      ]
    : [
        { icon: <CheckCircle size={16} />, label: "Mark satisfied", desc: "Completes the enquiries milestone", onClick: () => setSatisfyArmed(true) },
        { icon: <ArrowRight size={16} />, label: "Raise further", desc: "Fresh round → seller's side", onClick: () => doRaise() },
        { icon: <ArrowsClockwise size={16} />, label: futureGlass ? "Progress update received" : "Still with them", desc: futureGlass ? "Enquiries remain with the same solicitor" : "In touch, no move", onClick: () => setNoteArmed("update") },
        { icon: <ChatCircleDots size={16} />, label: "Solicitors have spoken", desc: futureGlass ? "Contact made, but replies remain outstanding" : "They've spoken, no replies yet", onClick: () => setNoteArmed("solicitors_spoken") },
        { icon: <ArrowsLeftRight size={16} />, label: futureGlass ? "Correct solicitor responsibility" : "Wrong side?", desc: futureGlass ? "Change the responsible side without resetting elapsed time" : "Fix the court, keep the timer", onClick: () => doWrong() },
      ];

  const pick = (fn: () => void) => { changeMenu(false); fn(); };
  const sendChase = <button type="button" className={buttonClasses({ variant: chasePrimary ? "primary" : "secondary", size: "sm" })} disabled={busy} onClick={onSendChase}><PaperPlaneTilt size={15} /> Send a chase</button>;
  const progress = <button type="button" className={buttonClasses({ variant: chasePrimary ? "secondary" : "primary", size: "sm" })} disabled={busy} onClick={onPrimary}>{primaryIcon} {primaryLabel}</button>;

  return (
    <div className="enq-actions2" ref={wrapRef}>
      {futureGlass && <div className="fge-action-group">
        {chasePrimary ? <>{sendChase}{progress}</> : <>{progress}{sendChase}</>}
        <span className="fge-action-pair">
          <button type="button" className="hw-quiet" disabled={busy} onClick={onMarkChased}><ArrowClockwise size={15} /> Mark as chased</button>
          <button type="button" ref={overflowRef} className="agent-icon-btn agent-icon-btn-md" disabled={busy} aria-label="More actions" aria-expanded={menuOpen} onClick={() => changeMenu(!menuOpen)}><DotsThreeVertical size={20} weight="bold" /></button>
        </span>
        {saving && <span className="fge-local-save" role="status">Saving…</span>}
      </div>}
      {!futureGlass && <>
      {/* Desktop: I've-chased + send-a-chase + calendar + split button */}
      {/* Canonical icon buttons (.agent-icon-btn); enq-a-desktop keeps the responsive hide. */}
      <button type="button" className="agent-icon-btn agent-icon-btn-md enq-a-desktop" disabled={busy} title="I've chased" aria-label="I've chased them myself (quiet for 2 working days)" onClick={onMarkChased}>
        <ArrowClockwise size={15} />
      </button>
      <button type="button" className="agent-icon-btn agent-icon-btn-md enq-a-desktop" title="Send a chase" aria-label="Send a chase to the solicitor" onClick={onSendChase}>
        <PaperPlaneTilt size={15} />
      </button>
      <button type="button" className="agent-icon-btn agent-icon-btn-md enq-a-desktop" disabled={busy} title="Happened earlier" aria-label="Happened earlier" aria-expanded={bdOpen} onClick={() => (bdOpen ? closeBackdate() : openBackdate())}>
        <CalendarBlank size={15} />
      </button>
      {/* §1: the canonical SplitButton replaces the hand-rolled joined buttons. The
          caret runs in controlled mode — it toggles the SHARED AnchoredPanel menu
          below (so the split caret, the mobile "Update" trigger and the overflow all
          drive one menu). Tone carries the green=satisfied / coral=primary semantics;
          every action and the menu content are unchanged. */}
      <SplitButton
        className="enq-a-desktop"
        tone={primaryGreen ? "success" : "coral"}
        label={primaryLabel}
        icon={primaryIcon}
        onClick={onPrimary}
        disabled={busy}
        caretLabel="More actions"
        caretExpanded={menuOpen}
        onCaretClick={() => changeMenu(!menuOpen)}
      />

      {/* Tablet/mobile: single Update menu trigger */}
      <button type="button" disabled={busy} className={`${buttonClasses({ variant: "secondary", size: "sm" })} enq-a-mobile`} style={{ gap: 5 }} aria-expanded={menuOpen} onClick={() => changeMenu(!menuOpen)}>Update <CaretDown size={13} weight="bold" /></button>

      </>}
      <AnchoredPanel anchorRef={actionAnchor} open={menuOpen} onClose={() => changeMenu(false)} placement="bottom-end" width={240} bare>
        <div className="enq-menu" role="menu" style={{ position: "static", background: "none", border: "none", boxShadow: "none" }}>
          <PopoverMenuItem icon={<ArrowClockwise size={16} />} description={futureGlass ? "Follow up again in 2 working days" : "Quiet for 2 working days, then resurfaces"} onClick={() => pick(onMarkChased)}>{futureGlass ? "Mark as chased" : "I've chased"}</PopoverMenuItem>
          <PopoverMenuItem icon={<PaperPlaneTilt size={16} />} description={futureGlass ? "Send a follow-up email to the solicitor" : "Email the solicitor now"} onClick={() => pick(onSendChase)}>Send a chase</PopoverMenuItem>
          <PopoverDivider />
          {items.map((mi, i) => (
            <PopoverMenuItem key={i} icon={mi.icon} description={mi.desc} onClick={() => pick(mi.onClick)}>{mi.label}</PopoverMenuItem>
          ))}
          {/* Waiting-on-pack hold (Stage 3): offered on leasehold / managed-freehold
              files; becomes "Pack received" to lift the hold once set. */}
          {row.awaitingPack ? (
            <>
              <PopoverDivider />
              <PopoverMenuItem icon={<CheckCircle size={16} />} description="Lift the hold, the loop resumes" onClick={() => pick(() => onPackHold(false))}>Pack received</PopoverMenuItem>
            </>
          ) : row.canHoldForPack ? (
            <>
              <PopoverDivider />
              <PopoverMenuItem icon={<ClockCountdown size={16} />} description="Hold the chase until the pack lands" onClick={() => pick(() => onPackHold(true))}>Waiting on management pack</PopoverMenuItem>
            </>
          ) : null}
          <PopoverDivider />
          <PopoverMenuItem icon={<CalendarBlank size={16} />} description={futureGlass ? "Use the date the update actually occurred" : "Backdate so the timer's right"} onClick={openBackdate}>{futureGlass ? "Record an earlier update" : "Happened earlier…"}</PopoverMenuItem>
        </div>
      </AnchoredPanel>

      <AnchoredPanel anchorRef={actionAnchor} open={bdOpen} onClose={closeBackdate} placement="bottom-end" width={240} bare>
        <div className="enq-menu enq-bd-menu" role="menu" style={{ position: "static", background: "none", border: "none", boxShadow: "none" }}>
          <div className="enq-bd-when">When did this happen?</div>
          {/* Tap-to-open: the native input covers the field and is directly
              tappable, so a tap opens the OS picker on iOS (the old hidden-input +
              showPicker pattern silently did nothing on iPhone — critique W2). */}
          <DateField
            value={bdISO}
            min={dateToISO(row.openedAt)}
            max={todayISO()}
            placeholder="Choose a date"
            onChange={(e) => setBdISO(e.target.value)}
            className="agent-input agent-input-sm"
            aria-label="When did this happen"
          />
          <PopoverDivider />
          {bdActs.map((a) => (
            <PopoverMenuItem key={a.k} icon={a.icon} description={a.desc} disabled={busy || !bdISO} onClick={() => { a.run(bdISO); closeBackdate(); }}>{a.label}</PopoverMenuItem>
          ))}
        </div>
      </AnchoredPanel>

      {futureGlass ? (
        <div className="fge-activity-action"><EnquiryActivityToggle futureGlass expanded={expanded} onToggleExpand={onToggleExpand} /></div>
      ) : <EnquiryActivityToggle futureGlass={false} expanded={expanded} onToggleExpand={onToggleExpand} />}
    </div>
  );
}

export function EnquiryActivity({ row, history, futureGlass, onOpenMessage, onRetry, initialFilter }: {
  initialFilter?: "all" | "progress" | "chases";
  row: OpenEnquiryRow;
  history: EnquiryHistoryEntry[] | "loading" | "error" | undefined;
  futureGlass: boolean;
  onOpenMessage: (id: string | null) => void;
  onRetry?: () => void;
}) {
  if (futureGlass) return <EnquiryTimeline initialFilter={initialFilter} key={row.transactionId} row={row} history={history} onOpenMessage={onOpenMessage} onRetry={onRetry} />;
  return (
    <div className="enq-detail-col">
        <p className="agent-eyebrow" style={{ margin: "0 0 6px" }}>Chase history</p>
        {history === "error" ? <ErrorState onRetry={onRetry} /> : history === "loading" || history === undefined ? (
          <div className="enq-detail-meta">Loading…</div>
        ) : history.length === 0 ? (
          <div className="enq-detail-meta">Nothing logged yet.</div>
        ) : (
          <ul className="enq-timeline">
            {history.slice(0, 8).map((h) => (
              <li key={h.id}>
                <span className={`enq-dot enq-dot-${h.tone}`} />
                {h.messageId ? (
                  <button type="button" className="enq-tl-open" onClick={() => onOpenMessage(h.messageId)} title="View this email exactly as it was sent">
                    <span className="enq-tl-date">{fmtDay(h.at)}</span>
                    <span className="enq-tl-label">{h.label}{h.by ? (` · ${h.by}`) : ""}</span>
                  </button>
                ) : (
                  <>
                    <span className="enq-tl-date">{fmtDay(h.at)}</span>
                    <span className="enq-tl-label">{h.label}{h.by ? (` · ${h.by}`) : ""}</span>
                  </>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>
  );
}

type ActivityPreview = {
  email: import("react").ComponentProps<typeof EnquiryEmailPreview>["fixture"];
  initialFilter: "all" | "chases";
  retry: EnquiryHistoryEntry[];
};

export function ExpandedDetail({
  row, history, futureGlass, expanded, onChase, onLog, emailConnected, onExpected, onSnooze, busy, onRetryHistory, activityPreview,
}: {
  row: OpenEnquiryRow;
  futureGlass: boolean;
  expanded: boolean;
  history: EnquiryHistoryEntry[] | "loading" | "error" | undefined;
  onChase: (method: "phone" | "email", details?: { outcome?: EnquiryCallOutcome; note?: string; withParty?: EnquiryCallParty }) => void;
  onLog: (mode: "phone" | "email") => void;
  emailConnected: boolean;
  onExpected: (date: string | null) => void;
  onSnooze: (untilISO: string, reason: string | null) => void;
  busy: boolean;
  onRetryHistory?: () => void;
  activityPreview?: ActivityPreview;
}) {
  const [previewMsgId, setPreviewMsgId] = useState<string | null>(null);
  // audit 5.2/5.3/5.4: a FUTURE expected date is editable directly; a solicitor's
  // commitment that has PASSED is surfaced as overdue (not silently emptied); the
  // label reflects responsibility.
  const expLabel = expectedLabelFor(row);
  const expDate = row.expectedDate ? new Date(row.expectedDate) : null;
  const today0 = new Date().setHours(0, 0, 0, 0);
  const expFuture = !!expDate && expDate.getTime() >= today0;
  const expMissed = !!expDate && !expFuture && (row.snoozeKind ?? "expected") === "expected";
  const nextSteps = (
    <div className="enq-detail-col">
        <p className={futureGlass ? "fge-detail-label" : "agent-eyebrow"} style={{ margin: "0 0 6px" }}>{futureGlass ? expLabel : "Expected"}</p>
        {expFuture ? (
          // 5.3: edit the set date directly (no clear-then-reselect); Clear remains.
          <div className="enq-detail-b" style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
            <DateField value={toISODate(expDate!)} min={tomorrowISO()} disabled={busy}
              onChange={(e) => { if (e.target.value) onExpected(e.target.value); }}
              className="agent-input agent-input-sm" aria-label={expLabel + " date"} />
            <button type="button" className="agent-link" disabled={busy} style={{ fontSize: "var(--agent-text-caption, 12px)", fontWeight: 600 }} onClick={() => onExpected(null)}>Clear</button>
          </div>
        ) : expMissed ? (
          // 5.2: a missed commitment stands out, with the original date, instead of
          // dropping back to an empty field. Setting a new date or clearing stays here.
          <div className="enq-missed">
            <span className="enq-missed-line"><WarningCircle size={13} weight="fill" /> Expected {fmtDay(expDate!)} · {workingDaysOverdue(expDate!)} working {workingDaysOverdue(expDate!) === 1 ? "day" : "days"} overdue</span>
            <div className="enq-missed-actions">
              <DateField value="" min={tomorrowISO()} disabled={busy} placeholder="Set a new date"
                onChange={(e) => { if (e.target.value) onExpected(e.target.value); }}
                className="agent-input agent-input-sm" aria-label="New expected date" />
              <button type="button" className="agent-link" disabled={busy} style={{ fontSize: "var(--agent-text-caption, 12px)", fontWeight: 600 }} onClick={() => onExpected(null)}>Clear</button>
            </div>
          </div>
        ) : (
          // Tap-to-open: a real (invisible) date input covers the field, so a tap
          // opens the OS picker directly. Earliest is tomorrow (a same-day hold no-ops).
          <DateField
            value=""
            min={tomorrowISO()}
            disabled={busy}
            placeholder={futureGlass ? "Choose a date" : "Add expected date"}
            onChange={(e) => { if (e.target.value) onExpected(e.target.value); }}
            className="agent-input agent-input-sm"
            aria-label={expLabel + " date"}
          />
        )}
        {/* audit 5.1: a PERSONAL snooze (the progressor's own decision to wait), kept
            distinct from the solicitor's expected date above. Reuses the canonical
            snooze popover; the reason + author land in activity. */}
        <div className="enq-detail-snooze">
          <span className="enq-detail-meta">Not chasing right now?</span>
          <SnoozeMenu variant="row" label="Snooze" subtextVerb="Returns" disabled={busy} onConfirm={(choice: SnoozeChoice) => {
            const until = choice.untilISO ?? toISODate(new Date(Date.now() + (choice.hours ?? 24) * 3600000));
            onSnooze(until, choice.reason);
          }} />
        </div>
        <div className="enq-detail-chase">
          <span className="enq-detail-meta">{futureGlass ? "Log a chase" : "Log a chase:"}</span>
          <button type="button" className={buttonClasses({ variant: "secondary", size: "sm" })} style={{ gap: 5 }} disabled={busy} onClick={() => onLog("phone")}><Phone size={12} /> Phone</button>
          {/* Email: one-tap when the mailbox ingest is connected (their sent email
              is captured automatically); otherwise open the logger so they can
              record it themselves (#6). */}
          {/* audit 4.2: make the behaviour predictable. With the mailbox connected the
              sent email is captured automatically; otherwise it opens the logger. */}
          <button type="button" className={buttonClasses({ variant: "secondary", size: "sm" })} style={{ gap: 5 }} disabled={busy} title={emailConnected ? "Records an email chase now; your sent email is captured automatically from your connected mailbox" : "Opens the logger so you can record the email you send"} onClick={() => (emailConnected ? onChase("email") : onLog("email"))}><EnvelopeSimple size={12} /> Email</button>
        </div>
      </div>
  );
  const activityTimeline = <EnquiryActivity initialFilter={activityPreview?.initialFilter} row={row} history={history} futureGlass={futureGlass} onOpenMessage={setPreviewMsgId} onRetry={onRetryHistory} />;

  if (futureGlass) return (
    <div className="fge-record-detail">
      <div className="fge-next-steps">{nextSteps}</div>
      <div className={`agent-acc${expanded ? " open" : ""}`}>
        <div className="agent-acc-in" inert={!expanded}>
          <div className="fge-activity">{expanded || history ? activityTimeline : null}</div>
        </div>
      </div>
      {/* Audit §5: Future Glass gets the canonical GlassDrawer (title/subtitle header,
          canonical entrance/exit, focus/scroll/theme/reduced-motion). The email body
          itself is unchanged — a faithful render of what was sent. */}
      <EnquiryEmailPreview fixture={activityPreview?.email} messageId={previewMsgId} onClose={() => setPreviewMsgId(null)} glass={futureGlass} />
    </div>
  );

  return (
    <div className="enq-detail">
      <div className="enq-detail-col">
        <p className={futureGlass ? "fge-detail-label" : "agent-eyebrow"} style={{ margin: "0 0 6px" }}>Enquiry round</p>
        <div className="enq-detail-b">Raised {fmtDay(row.openedAt)} by the buyer&apos;s solicitor</div>
      </div>
      <div className="enq-detail-col">
        <p className={futureGlass ? "fge-detail-label" : "agent-eyebrow"} style={{ margin: "0 0 6px" }}>Last update</p>
        {row.lastMovement ? (
          <>
            <div className="enq-detail-b">&ldquo;{row.lastMovement.note}&rdquo;</div>
            <div className="enq-detail-meta">{row.lastMovement.byName ?? "Team"} · {fmtDay(row.lastMovement.occurredAt)}</div>
          </>
        ) : <div className="enq-detail-b" data-empty={futureGlass || undefined} style={{ color: "var(--agent-text-muted)" }}>No updates logged yet.</div>}
      </div>
      {nextSteps}
      {activityTimeline}
      <EnquiryEmailPreview messageId={previewMsgId} onClose={() => setPreviewMsgId(null)} />
    </div>
  );
}
