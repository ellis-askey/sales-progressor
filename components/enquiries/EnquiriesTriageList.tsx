"use client";

// Enquiries triage list. See what's outstanding, whose court the ball is in, and
// what needs chasing — and blitz-confirm/flip/chase without opening each file.
// Reuses the enquiry tracker actions; the chase-history timeline loads on expand.
// Internal only for now. Spec: docs/active/enquiries-triage/00-spec.md.

import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { withFrom } from "@/lib/agent/back-nav";
import { AnchoredPanel, PopoverMenuItem, PopoverDivider } from "@/components/ui/Popover";
import { useAutoAnimate } from "@formkit/auto-animate/react";
import type { AutoAnimationPlugin } from "@formkit/auto-animate";
import {
  Check, Checks, ArrowsLeftRight, ArrowsClockwise, ArrowRight, ChatCircleDots, CaretDown, MagnifyingGlass,
  Phone, EnvelopeSimple, CalendarBlank, ClockCountdown, WarningCircle, CheckCircle, PaperPlaneTilt, ArrowClockwise,
} from "@phosphor-icons/react";
import {
  logEnquiryMovementAction, logEnquiryChaseAction, setEnquiryExpectedDateAction, getEnquiryHistoryAction,
  markEnquiriesSatisfiedAction, markEnquiryChasedAction, setEnquiryPackHoldAction,
  type EnquiryCallOutcome, type EnquiryCallParty,
} from "@/app/actions/enquiries";
import { useAgentToast } from "@/components/agent/AgentToaster";
import { refreshNavBadges } from "@/lib/agent/nav-badges-client";
import type { OpenEnquiryRow, EnquiryHistoryEntry } from "@/lib/services/enquiries";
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
function startOfTomorrow(): number {
  const t = new Date();
  t.setHours(0, 0, 0, 0);
  return t.getTime() + 86400000;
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

export function EnquiriesTriageList({
  rows,
  signedPhotos,
  emailConnected = false,
  embedded = false,
  glass = false,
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
}) {
  const { toast } = useAgentToast();
  const [, startTransition] = useTransition();
  const [busyId, setBusyId] = useState<string | null>(null);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [history, setHistory] = useState<Record<string, EnquiryHistoryEntry[] | "loading">>({});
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

  const [q, setQ] = useState("");
  const [side, setSide] = useState<"all" | EnquiryCourt>("all");
  const [sort, setSort] = useState<SortKey>("attention");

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
    const midnight = new Date().setHours(0, 0, 0, 0);
    let needChecking = 0, awaiting = 0, expected = 0, onHold = 0, withSellers = 0, withBuyers = 0;
    for (const r of rows) {
      if (r.currentlyWith === "seller_solicitor") withSellers++; else withBuyers++;
      // On hold: held "waiting on the management pack" — out of every live bucket
      // (and out of the needs-you count) until the pack lands.
      if (r.awaitingPack) { onHold++; continue; }
      // Expected: a reply date has been given (today or later) — it's parked, not
      // waiting blind. (Moves these out of "awaiting" so the split reads true.)
      if (r.expectedDate && new Date(r.expectedDate).getTime() >= midnight) { expected++; continue; }
      // Need checking: a chase is due today/overdue, OR the loop has STALLED (silent
      // past escalation) even if recently chased — long silence still needs a human.
      const chaseMs = r.nextChaseAt ? new Date(r.nextChaseAt).getTime() : null;
      const dueNow = r.status !== "snoozed" && chaseMs != null && chaseMs < startOfTomorrow();
      if (dueNow || r.status === "stalled") { needChecking++; continue; }
      awaiting++;
    }
    return { total: rows.length, needChecking, awaiting, expected, onHold, withSellers, withBuyers };
  }, [rows]);

  const shown = useMemo(() => {
    const needle = q.trim().toLowerCase();
    let list = rows.filter((r) => {
      if (side !== "all" && r.currentlyWith !== side) return false;
      if (!needle) return true;
      return (
        r.address.toLowerCase().includes(needle) ||
        r.clientNames.toLowerCase().includes(needle) ||
        (r.vendorSolicitor ?? "").toLowerCase().includes(needle) ||
        (r.purchaserSolicitor ?? "").toLowerCase().includes(needle)
      );
    });
    const rank = (r: OpenEnquiryRow) =>
      r.stalled ? 0 : (r.needsAttention ? 1 : r.restingUntil ? 3 : 2);
    if (sort === "attention") list = [...list].sort((a, b) => rank(a) - rank(b) || b.quietDays - a.quietDays);
    else if (sort === "quietest") list = [...list].sort((a, b) => b.quietDays - a.quietDays);
    else list = [...list].sort((a, b) => (b.lastMovement?.occurredAt ? new Date(b.lastMovement.occurredAt).getTime() : 0) - (a.lastMovement?.occurredAt ? new Date(a.lastMovement.occurredAt).getTime() : 0));
    return list;
  }, [rows, q, side, sort]);

  // After the reordered list commits, pan the actioned row into view so the user
  // travels with it and sees where it settles (often lower down). Only fires for
  // action-driven reorders (scrollTargetRef is set in run()), not search/sort.
  useEffect(() => {
    const t = scrollTargetRef.current;
    if (!t) return;
    if (Date.now() - t.at > 4000) { scrollTargetRef.current = null; return; }
    const node = document.querySelector(`[data-tx="${t.id}"]`) as HTMLElement | null;
    if (!node) return; // not yet in the reordered DOM, or the row left the list
    const reduce = !!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    node.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "nearest" });
    scrollTargetRef.current = null;
  }, [shown]);

  // Esc closes the drag-confirm modal.
  useEffect(() => {
    if (!dragConfirm) return;
    const h = (e: KeyboardEvent) => { if (e.key === "Escape") setDragConfirm(null); };
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, [dragConfirm]);

  function run(id: string, fn: () => Promise<{ ok: boolean; reason?: string }>, msg: string) {
    if (busyId) return;
    scrollTargetRef.current = { id, at: Date.now() };
    setBusyId(id);
    startTransition(async () => {
      try {
        const res = await fn();
        if (res?.ok) { toast.success(msg); refreshNavBadges(); /* drop/raise the nav count now, not on next nav (critique #11/#7) */ }
        // Give the real reason where we have one. "prereqs_missing" means an
        // earlier step on the file isn't confirmed yet, so the loop can't close.
        // Tell the agent that rather than the generic "try again".
        else if (res?.reason === "prereqs_missing") toast.error("An earlier step needs confirming first before you can mark enquiries satisfied.");
        else toast.error("That didn't save. Please try again.");
      } catch { toast.error("That didn't save. Please try again."); }
      finally { setBusyId(null); }
    });
  }

  async function toggleExpand(id: string) {
    if (expandedId === id) { setExpandedId(null); return; }
    setExpandedId(id);
    if (!history[id]) {
      setHistory((h) => ({ ...h, [id]: "loading" }));
      try {
        const entries = await getEnquiryHistoryAction(id);
        setHistory((h) => ({ ...h, [id]: entries }));
      } catch {
        setHistory((h) => ({ ...h, [id]: [] }));
      }
    }
  }

  return (
    <div className={embedded ? "enq-embedded" : undefined}>
      {/* Summary tiles — hidden in embedded (single-file) mode. */}
      {!embedded && (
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
      {!embedded && (
      <div className="enq-toolbar" data-bloom>
        {/* Canonical agent-input search (leading magnifier). */}
        <div style={{ position: "relative", flex: "1 1 260px", minWidth: 200 }}>
          <MagnifyingGlass size={15} style={{ position: "absolute", left: 12, top: "50%", transform: "translateY(-50%)", color: "var(--agent-text-muted)", pointerEvents: "none" }} />
          <input value={q} onChange={(e) => setQ(e.target.value)} onFocus={() => enableAnim(false)} onBlur={() => enableAnim(true)} placeholder="Search by address, client or solicitor…" aria-label="Search enquiries" className="agent-input agent-input-sm" style={{ width: "100%", paddingLeft: 34, fontSize: 13.5, height: 38 }} />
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

      {/* Rows */}
      <div className="enq-list" ref={listRef} data-bloom>
        {shown.map((r) => {
          const signedPhoto = r.photoStoragePath ? signedPhotos[r.photoStoragePath] ?? null : null;
          const busy = busyId === r.transactionId;
          const pill = statusPill(r);
          const isSeller = r.currentlyWith === "seller_solicitor";
          const withBuyer = !isSeller;
          const [line1, ...rest] = r.address.split(",");
          const expanded = expandedId === r.transactionId;
          return (
            <div
              key={r.transactionId}
              data-tx={r.transactionId}
              className={`enq-card${menuRowId === r.transactionId ? " enq-card--menu" : ""} ${cardTag.className}`}
              {...cardTag.props}
              data-busy={busy ? "" : undefined}
            >
              {/* The whole row toggles expand/collapse, EXCEPT the file link, the
                  court slider, and the action cluster — those keep their own
                  behaviour (navigate / drag / act). Caret stays as the keyboard
                  path (critique E1). */}
              <div
                className="enq-row2 enq-row2-clickable"
                role="presentation"
                onClick={(e) => { if (!(e.target as HTMLElement).closest(".enq-idlink, .enq-slider, .enq-actions2")) toggleExpand(r.transactionId); }}
              >
                {/* Photo + address are one link: hovering anywhere (photo or
                    town) highlights the address, clicking opens the file. */}
                <Link href={withFrom(`/agent/transactions/${r.transactionId}`, "/agent/enquiries")} className="enq-idlink" aria-label={`Open ${line1.trim()}`}>
                  <PropertyThumb photoUrl={signedPhoto} size={52} />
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
                        {r.tenure && <span style={{ textTransform: "capitalize" }}>{r.tenure}</span>}
                        {r.tenure && fmtPrice(r.price) && <span className="enq-metadot" aria-hidden>·</span>}
                        {fmtPrice(r.price) && <span>{fmtPrice(r.price)}</span>}
                      </div>
                    )}
                  </div>
                </Link>

                {/* Court slider */}
                <div className="enq-slider">
                  <ChaseBar stage={r.chaseBar.stage} progress={r.chaseBar.progress} isSeller={isSeller} onDragCommit={(dir) => setDragConfirm({ row: r, dir })} />
                  <div className="enq-ends">
                    <span className={`enq-end${isSeller ? " is-active" : ""}`}>Seller&apos;s solicitor</span>
                    <span className={`enq-end${!isSeller ? " is-active" : ""}`}>Buyer&apos;s solicitor</span>
                  </div>
                  <div className="enq-forwd">With the {courtLabel(r.currentlyWith)} for {r.quietDays} {r.quietDays === 1 ? "day" : "days"}</div>
                </div>

                {/* Status */}
                <div className="enq-statuscol">
                  <span className={`enq-pill2 enq-pill-${pill.tone}`}>{pill.tone === "green" ? <CheckCircle size={12} weight="fill" /> : pill.tone === "danger" ? <WarningCircle size={12} weight="fill" /> : pill.tone === "amber" ? <CalendarBlank size={12} /> : <ClockCountdown size={12} />}{pill.label}</span>
                  <span className="enq-substatus">{r.partial ? "Some replies in · more to come" : (r.outstandingNote || (withBuyer ? "With the buyer's solicitor to review" : "Replies outstanding"))}</span>
                </div>

                {/* Actions — court-aware, responsive: a split button on desktop
                    (one-click primary + a ▾ for the rest) collapses to a single
                    "Update" menu below the tablet breakpoint. A calendar icon
                    arms an inline "happened earlier" strip that backdates the
                    clock. See RowActions. */}
                <RowActions
                  row={r}
                  busy={busy}
                  isSeller={isSeller}
                  expanded={expanded}
                  onToggleExpand={() => toggleExpand(r.transactionId)}
                  onMenuOpenChange={(open) => setMenuRowId(open ? r.transactionId : (id) => (id === r.transactionId ? null : id))}
                  move={(opts, msg) => run(r.transactionId, () => logEnquiryMovementAction({ transactionId: r.transactionId, ...opts }), msg)}
                  onSatisfy={() => run(r.transactionId, () => markEnquiriesSatisfiedAction({ transactionId: r.transactionId }), "Enquiries satisfied")}
                  onSendChase={() => { setChaseRow(r); setChaseOpen(true); }}
                  onMarkChased={() => run(r.transactionId, () => markEnquiryChasedAction({ transactionId: r.transactionId }), "Chased, quiet for 2 working days")}
                  onPackHold={(held) => run(r.transactionId, () => setEnquiryPackHoldAction({ transactionId: r.transactionId, held }), held ? "On hold, waiting on the pack" : "Pack received, loop resumed")}
                />
              </div>

              {/* Accordion: always mounted so the grid-rows 0fr→1fr reveal
                  animates both ways. The history fetch stays gated on expand
                  (toggleExpand), so collapsed rows don't hit the server. */}
              <div className={`agent-acc${expanded ? " open" : ""}`}>
                <div className="agent-acc-in">
                  <ExpandedDetail row={r} history={history[r.transactionId]} emailConnected={emailConnected} onLog={(mode) => setLogSheet({ row: r, mode })} onChase={(method, details) => run(r.transactionId, () => logEnquiryChaseAction({ transactionId: r.transactionId, method, ...details }), `Logged: chased by ${method}`)} onExpected={(date) => run(r.transactionId, () => setEnquiryExpectedDateAction({ transactionId: r.transactionId, date }), date ? "Expected date set" : "Expected date cleared")} busy={busy} />
                </div>
              </div>
            </div>
          );
        })}
        {shown.length === 0 && (
          <div className="agent-glass-strong" style={{ borderRadius: "var(--agent-radius-xl)", padding: "22px 24px" }}>
            <EmptyState
              icon={rows.length === 0 ? <ChatCircleDots size={24} weight="regular" /> : <MagnifyingGlass size={24} weight="regular" />}
              title={rows.length === 0 ? "No sales at enquiry stage" : "No matches"}
              description={rows.length === 0 ? "Sales will appear here when they reach the enquiries stage." : "No enquiries match your search or filter."}
            />
          </div>
        )}
      </div>

      {!embedded && rows.length > 0 && <p className="enq-foot">Showing {shown.length} of {rows.length} {rows.length === 1 ? "enquiry" : "enquiries"}</p>}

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
            <button type="button" className={buttonClasses({ variant: "primary", size: "sm" })} style={{ ["--foreground" as string]: "var(--agent-success)", ["--background" as string]: "#fff", gap: 5 } as React.CSSProperties} onClick={() => { run(id, () => logEnquiryMovementAction({ transactionId: id, mode: "handover", flipsCourtTo: "buyer_solicitor", kind: "replies_sent", note: "Replies sent" }), "Replies sent, moved to the buyer's side"); setDragConfirm(null); }}>
              <Checks size={14} weight="bold" /> Yes, replies issued in full
            </button>
            <button type="button" className={buttonClasses({ variant: "secondary", size: "sm" })} onClick={() => { run(id, () => logEnquiryMovementAction({ transactionId: id, mode: "touch", kind: "partial_replies", note: "Some replies sent across" }), "Logged: some replies in"); setDragConfirm(null); }}>
              Only some replies in
            </button>
            <button type="button" className={buttonClasses({ variant: "ghost", size: "sm" })} onClick={() => setDragConfirm(null)}>Cancel</button>
          </>
        ) : (
          <>
            <button type="button" className={buttonClasses({ variant: "primary", size: "sm" })} style={{ ["--foreground" as string]: "#FF6B4A", ["--background" as string]: "#fff", gap: 5 } as React.CSSProperties} onClick={() => { run(id, () => logEnquiryMovementAction({ transactionId: id, mode: "handover", flipsCourtTo: "seller_solicitor", kind: "raised", note: "Further enquiries raised" }), "Further enquiries raised, moved to the seller's side"); setDragConfirm(null); }}>
              <ArrowRight size={14} weight="bold" /> Yes, raise further
            </button>
            <button type="button" className={buttonClasses({ variant: "ghost", size: "sm" })} onClick={() => setDragConfirm(null)}>Cancel</button>
          </>
        );
        const confirmTitle = toBuyer ? "Replies issued in full?" : "Raise further enquiries?";
        if (glass) {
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

      {logSheet && (
        <EnquiryLogSheet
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

      {chaseOpen && chaseRow && (() => {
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
            onClose={() => setChaseOpen(false)}
            onSent={() => {}}
          />
        );
      })()}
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
function RowActions({
  row, busy, isSeller, expanded, onToggleExpand, onMenuOpenChange, move, onSatisfy, onSendChase, onMarkChased, onPackHold,
}: {
  row: OpenEnquiryRow;
  busy: boolean;
  isSeller: boolean;
  expanded: boolean;
  onToggleExpand: () => void;
  onMenuOpenChange: (open: boolean) => void;
  move: (opts: MoveOpts, msg: string) => void;
  onSatisfy: () => void;
  onSendChase: () => void;
  onMarkChased: () => void;
  onPackHold: (held: boolean) => void;
}) {
  const other = otherCourt(row.currentlyWith);
  const [menuOpen, setMenuOpen] = useState(false);
  const [satisfyArmed, setSatisfyArmed] = useState(false);
  // Backdate popover: a little menu with the date picker on top and the
  // clock-resetting actions stacked below, each disabled until a date is chosen.
  // Elevates the card (via the menu class) so it can overflow; no row collapse.
  const [bdOpen, setBdOpen] = useState(false);
  const [bdISO, setBdISO] = useState("");
  const wrapRef = useRef<HTMLDivElement>(null);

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
  const doStill = (occurredAt?: string) => move({ mode: "touch", kind: "update", occurredAt }, "Confirmed, still with them");
  const doSpoke = (occurredAt?: string) => move({ mode: "touch", kind: "solicitors_spoken", occurredAt }, "Logged: solicitors have spoken");
  const doRaise = (occurredAt?: string) => move({ mode: "handover", flipsCourtTo: "seller_solicitor", kind: "raised", note: "Further enquiries raised", occurredAt }, "Further enquiries raised, moved to the seller's side");
  const doWrong = () => move({ mode: "relabel", flipsCourtTo: other, kind: "correction" }, `Corrected: now with the ${courtShort(other)}`);

  // ── Armed: Mark satisfied (two-tap — it opens exchange) ──
  if (satisfyArmed) {
    return (
      <div className="enq-actions2" ref={wrapRef}>
        <span className="enq-confirm-q">Mark satisfied? This opens exchange.</span>
        <button type="button" disabled={busy} className={buttonClasses({ variant: "primary", size: "sm" })} style={{ ["--foreground" as string]: "var(--agent-success)", ["--background" as string]: "#fff", gap: 5 } as React.CSSProperties} onClick={() => { setSatisfyArmed(false); onSatisfy(); }}><Check size={14} weight="bold" /> Confirm</button>
        <button type="button" disabled={busy} className={buttonClasses({ variant: "ghost", size: "sm" })} onClick={() => setSatisfyArmed(false)}>Cancel</button>
      </div>
    );
  }

  // Backdatable actions for the popover (the clock-resetting ones).
  const bdActs = isSeller
    ? [
        { k: "rs", label: "Replies sent", desc: "Full replies across → buyer's side", icon: <PaperPlaneTilt size={16} />, run: doRepliesSent },
        { k: "sp", label: "Some replies in", desc: "Partial, stays their court", icon: <Checks size={16} />, run: doPartial },
        { k: "st", label: "Still with them", desc: "In touch, no move", icon: <ArrowsClockwise size={16} />, run: doStill },
        { k: "sk", label: "Solicitors have spoken", desc: "They've spoken, no replies yet", icon: <ChatCircleDots size={16} />, run: doSpoke },
      ]
    : [
        { k: "rf", label: "Raise further", desc: "Fresh round → seller's side", icon: <ArrowRight size={16} />, run: doRaise },
        { k: "st", label: "Still with them", desc: "In touch, no move", icon: <ArrowsClockwise size={16} />, run: doStill },
        { k: "sk", label: "Solicitors have spoken", desc: "They've spoken, no replies yet", icon: <ChatCircleDots size={16} />, run: doSpoke },
      ];

  // ── Normal: split (desktop) / menu (tablet+mobile) ──
  const primaryGreen = !isSeller; // buyer-side primary is "Mark satisfied" (green)
  const onPrimary = isSeller ? () => doRepliesSent() : () => setSatisfyArmed(true);
  const primaryLabel = isSeller ? "Replies sent" : "Mark satisfied";
  const primaryIcon = isSeller ? <PaperPlaneTilt size={14} weight="fill" /> : <CheckCircle size={14} weight="fill" />;

  const items = isSeller
    ? [
        { icon: <PaperPlaneTilt size={16} />, label: "Replies sent", desc: "Full replies across → buyer's side", onClick: () => doRepliesSent() },
        { icon: <Checks size={16} />, label: "Some replies in", desc: "Partial, stays their court", onClick: () => doPartial() },
        { icon: <ArrowsClockwise size={16} />, label: "Still with them", desc: "In touch, no move", onClick: () => doStill() },
        { icon: <ChatCircleDots size={16} />, label: "Solicitors have spoken", desc: "They've spoken, no replies yet", onClick: () => doSpoke() },
        { icon: <ArrowsLeftRight size={16} />, label: "Wrong side?", desc: "Fix the court, keep the timer", onClick: () => doWrong() },
      ]
    : [
        { icon: <CheckCircle size={16} />, label: "Mark satisfied", desc: "Closes the loop, opens exchange", onClick: () => setSatisfyArmed(true) },
        { icon: <ArrowRight size={16} />, label: "Raise further", desc: "Fresh round → seller's side", onClick: () => doRaise() },
        { icon: <ArrowsClockwise size={16} />, label: "Still with them", desc: "In touch, no move", onClick: () => doStill() },
        { icon: <ChatCircleDots size={16} />, label: "Solicitors have spoken", desc: "They've spoken, no replies yet", onClick: () => doSpoke() },
        { icon: <ArrowsLeftRight size={16} />, label: "Wrong side?", desc: "Fix the court, keep the timer", onClick: () => doWrong() },
      ];

  const pick = (fn: () => void) => { changeMenu(false); fn(); };

  return (
    <div className="enq-actions2" ref={wrapRef}>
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
      {/* Canonical split-button; the colour (green = satisfied / coral = primary) is a
          token override at the call site, so it's the one canonical button either way. */}
      {(() => {
        const splitColor = primaryGreen ? "var(--agent-success)" : "#FF6B4A";
        const base = buttonClasses({ variant: "primary", size: "sm" });
        const tokens = { ["--foreground" as string]: splitColor, ["--background" as string]: "#fff" } as React.CSSProperties;
        return (
          <span className="enq-a-desktop" style={{ display: "inline-flex", opacity: busy ? 0.55 : 1 }}>
            <button type="button" disabled={busy} className={base} style={{ ...tokens, borderTopRightRadius: 0, borderBottomRightRadius: 0, gap: 5 }} onClick={onPrimary}>{primaryIcon} {primaryLabel}</button>
            <button type="button" disabled={busy} aria-label="More actions" aria-expanded={menuOpen} className={base} style={{ ...tokens, borderTopLeftRadius: 0, borderBottomLeftRadius: 0, borderLeft: "1px solid rgba(255,255,255,0.32)", padding: "0 7px" }} onClick={() => changeMenu(!menuOpen)}><CaretDown size={13} weight="bold" /></button>
          </span>
        );
      })()}

      {/* Tablet/mobile: single Update menu trigger */}
      <button type="button" disabled={busy} className={`${buttonClasses({ variant: "secondary", size: "sm" })} enq-a-mobile`} style={{ gap: 5 }} aria-expanded={menuOpen} onClick={() => changeMenu(!menuOpen)}>Update <CaretDown size={13} weight="bold" /></button>

      <AnchoredPanel anchorRef={wrapRef} open={menuOpen} onClose={() => changeMenu(false)} placement="bottom-end" width={240} bare>
        <div className="enq-menu" role="menu" style={{ position: "static", background: "none", border: "none", boxShadow: "none" }}>
          <PopoverMenuItem icon={<ArrowClockwise size={16} />} description="Quiet for 2 working days, then resurfaces" onClick={() => pick(onMarkChased)}>I&apos;ve chased</PopoverMenuItem>
          <PopoverMenuItem icon={<PaperPlaneTilt size={16} />} description="Email the solicitor now" onClick={() => pick(onSendChase)}>Send a chase</PopoverMenuItem>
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
          <PopoverMenuItem icon={<CalendarBlank size={16} />} description="Backdate so the timer's right" onClick={openBackdate}>Happened earlier…</PopoverMenuItem>
        </div>
      </AnchoredPanel>

      <AnchoredPanel anchorRef={wrapRef} open={bdOpen} onClose={closeBackdate} placement="bottom-end" width={240} bare>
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

      <button type="button" className="agent-icon-btn agent-icon-btn-md" aria-label={expanded ? "Hide details" : "Show details"} aria-expanded={expanded} onClick={onToggleExpand}>
        <CaretDown size={15} weight="bold" style={{ transform: expanded ? "rotate(180deg)" : "none", transition: "transform 200ms" }} />
      </button>
    </div>
  );
}

function ExpandedDetail({
  row, history, onChase, onLog, emailConnected, onExpected, busy,
}: {
  row: OpenEnquiryRow;
  history: EnquiryHistoryEntry[] | "loading" | undefined;
  onChase: (method: "phone" | "email", details?: { outcome?: EnquiryCallOutcome; note?: string; withParty?: EnquiryCallParty }) => void;
  onLog: (mode: "phone" | "email") => void;
  emailConnected: boolean;
  onExpected: (date: string | null) => void;
  busy: boolean;
}) {
  const [previewMsgId, setPreviewMsgId] = useState<string | null>(null);
  return (
    <div className="enq-detail">
      <div className="enq-detail-col">
        <p className="agent-eyebrow" style={{ margin: "0 0 6px" }}>Enquiry round</p>
        <div className="enq-detail-b">Raised {fmtDay(row.openedAt)} by the buyer&apos;s solicitor</div>
      </div>
      <div className="enq-detail-col">
        <p className="agent-eyebrow" style={{ margin: "0 0 6px" }}>Last update</p>
        {row.lastMovement ? (
          <>
            <div className="enq-detail-b">&ldquo;{row.lastMovement.note}&rdquo;</div>
            <div className="enq-detail-meta">{row.lastMovement.byName ?? "Team"} · {fmtDay(row.lastMovement.occurredAt)}</div>
          </>
        ) : <div className="enq-detail-b" style={{ color: "var(--agent-text-muted)" }}>No updates logged yet.</div>}
      </div>
      <div className="enq-detail-col">
        <p className="agent-eyebrow" style={{ margin: "0 0 6px" }}>Expected</p>
        {row.expectedDate && new Date(row.expectedDate).getTime() >= new Date().setHours(0, 0, 0, 0) ? (
          <div className="enq-detail-b">{fmtDay(row.expectedDate)} <button type="button" className="agent-link" disabled={busy} style={{ fontSize: 12.5, fontWeight: 600 }} onClick={() => onExpected(null)}>Clear</button></div>
        ) : (
          // Tap-to-open: a real (invisible) date input covers the field, so a tap
          // opens the OS picker directly. No autoFocus + onBlur — that combo made
          // iOS cancel the picker the instant it stole focus (#3). Earliest is
          // tomorrow: a same-day "hold until" can't apply, so it would silently
          // no-op (critique F1). An expired date falls back to this add field (W1).
          <DateField
            value=""
            min={tomorrowISO()}
            disabled={busy}
            placeholder="Add expected date"
            onChange={(e) => { if (e.target.value) onExpected(e.target.value); }}
            className="agent-input agent-input-sm"
            aria-label="Expected replies date"
          />
        )}
        <div className="enq-detail-chase">
          <span className="enq-detail-meta">Log a chase:</span>
          <button type="button" className={buttonClasses({ variant: "secondary", size: "sm" })} style={{ gap: 5 }} disabled={busy} onClick={() => onLog("phone")}><Phone size={12} /> Phone</button>
          {/* Email: one-tap when the mailbox ingest is connected (their sent email
              is captured automatically); otherwise open the logger so they can
              record it themselves (#6). */}
          <button type="button" className={buttonClasses({ variant: "secondary", size: "sm" })} style={{ gap: 5 }} disabled={busy} onClick={() => (emailConnected ? onChase("email") : onLog("email"))}><EnvelopeSimple size={12} /> Email</button>
        </div>
      </div>
      <div className="enq-detail-col">
        <p className="agent-eyebrow" style={{ margin: "0 0 6px" }}>Chase history</p>
        {history === "loading" || history === undefined ? (
          <div className="enq-detail-meta">Loading…</div>
        ) : history.length === 0 ? (
          <div className="enq-detail-meta">Nothing logged yet.</div>
        ) : (
          <ul className="enq-timeline">
            {history.slice(0, 8).map((h) => (
              <li key={h.id}>
                <span className={`enq-dot enq-dot-${h.tone}`} />
                {h.messageId ? (
                  <button type="button" className="enq-tl-open" onClick={() => setPreviewMsgId(h.messageId)} title="View this email exactly as it was sent">
                    <span className="enq-tl-date">{fmtDay(h.at)}</span>
                    <span className="enq-tl-label">{h.label}{h.by ? ` · ${h.by}` : ""}</span>
                  </button>
                ) : (
                  <>
                    <span className="enq-tl-date">{fmtDay(h.at)}</span>
                    <span className="enq-tl-label">{h.label}{h.by ? ` · ${h.by}` : ""}</span>
                  </>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>
      <EnquiryEmailPreview messageId={previewMsgId} onClose={() => setPreviewMsgId(null)} />
    </div>
  );
}
