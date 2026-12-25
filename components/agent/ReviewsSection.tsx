"use client";

// "Reviews due" — the top section of /agent/to-do. Dated "come back to this
// file" items: files on hold with a return date (incl. chain-collapse waits and
// remarketing pauses, which the app already models as holds) plus hand-typed
// reviews. Read-model lives in lib/services/reviews.ts.
//
// Hold rows: a split button — Take off hold (resumes the file to whatever its
// settings already were) with a chevron menu to Extend or clear the return
// date. Manual reviews: a tick to complete, plus a chevron menu to reschedule,
// edit or remove. Both menus portal to the body so they never clip or fall
// behind the accordion/card.

import { CalendarDateTile } from "@/app/dev/components/align/hub/CalendarDateTile";
import { Checkbox as ReviewCheckbox } from "@/components/ui/Checkbox";
import { useState, useTransition, useMemo, useRef, useEffect, createContext, useContext } from "react";
import { useAutoAnimate } from "@formkit/auto-animate/react";
import { useRevealStagger, useMergedRefs } from "@/lib/agent/use-reveal-stagger";
import { useGlassTag } from "@/lib/glass/use-glass-tag";
import Link from "next/link";
import { CaretDown, Check, CalendarPlus, CalendarCheck, PencilSimple, Trash, XCircle } from "@phosphor-icons/react";
import { EmptyState } from "@/components/arc/empty-state/empty-state";
import { buttonClasses } from "@/components/arc/button/button";
import type { ReviewItem, ReviewOrigin } from "@/lib/services/reviews";
import { reactivateFile, extendHoldAction } from "@/app/actions/automation";
import { createManualTaskAction, updateManualTaskAction, deleteManualTaskAction } from "@/app/actions/manual-tasks";
import { Input } from "@/components/arc/input/input";
import { SplitButton } from "@/components/ui/SplitButton";
import { AccountPrimaryButton } from "@/components/ui/AccountPrimaryButton";
import { AgentTextarea } from "@/components/ui/AgentTextarea";
import { NeutralEmpty, PromptEmpty } from "@/app/dev/components/align/hub/states";
import { TaskPropertyPicker } from "@/components/todos/TaskPropertyPicker";
import { Button } from "@/components/arc/button/button";
import { useShellFeedback } from "@/components/layout/futureglass/shell-feedback";
import { useAgentToast } from "@/components/agent/AgentToaster";
import { toUKDateStr } from "@/lib/utils";
import { DateField } from "@/components/ui/DateField";
import { AnchoredPanel } from "@/components/ui/Popover";
import { AccordionBody } from "@/components/ui/AccordionBody";

// Shared with AgentTodoList's tab row: the top-right "Add a review" button opens
// this slot's composer. ReviewsSection is passed into AgentTodoList as a prop,
// so the open state is shared via context, not props. Null when standalone.
export const ReviewAddContext = createContext<{ open: boolean; setOpen: (v: boolean) => void } | null>(null);

function fmtDate(d: Date | string) {
  return new Date(d).toLocaleDateString("en-GB", { day: "numeric", month: "short" });
}
function tomorrowStr(): string {
  const d = new Date();
  d.setDate(d.getDate() + 1);
  return toUKDateStr(d);
}
function todayStrFn(): string {
  return toUKDateStr(new Date());
}

// Origin → pill label + tone. Keys off the hold reason (see reviews.ts).
const ORIGIN_META: Record<ReviewOrigin, { label: string; color: string; bg: string; border: string }> = {
  hold:        { label: "On hold",     color: "var(--agent-warning)", bg: "rgba(var(--agent-warning-rgb),0.12)", border: "rgba(var(--agent-warning-rgb),0.35)" },
  chain_wait:  { label: "Chain wait",  color: "var(--agent-info)",    bg: "rgba(var(--agent-info-rgb),0.12)",    border: "rgba(var(--agent-info-rgb),0.35)" },
  remarketing: { label: "Remarketing", color: "var(--agent-coral-deep)", bg: "var(--agent-coral-bg-tint)",       border: "rgba(var(--agent-coral-base-rgb),0.35)" },
};

// A single due/upcoming label + colour + whether it's due now, shared by both
// row kinds. Mirrors AgentTodoList.getDueStatus wording for consistency.
function dueLabel(reviewDate: Date | null): { label: string; color: string; due: boolean } {
  if (!reviewDate) return { label: "No date", color: "var(--agent-text-muted)", due: false };
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const due = new Date(reviewDate); due.setHours(0, 0, 0, 0);
  const diff = Math.round((today.getTime() - due.getTime()) / 86400000);
  if (diff < 0) {
    if (diff === -1) return { label: "Due tomorrow", color: "var(--agent-text-muted)", due: false };
    return { label: `Due ${fmtDate(reviewDate)}`, color: "var(--agent-text-muted)", due: false };
  }
  if (diff === 0) return { label: "Due today", color: "var(--agent-warning)", due: true };
  if (diff === 1) return { label: "Due back yesterday", color: "var(--agent-warning)", due: true };
  if (diff <= 3) return { label: `Due back ${diff} days ago`, color: "var(--agent-warning)", due: true };
  return { label: `Due back ${diff} days ago`, color: "var(--agent-danger)", due: true };
}

const RV_STYLES = `
  .rv-split { display: inline-flex; align-items: stretch; box-shadow: 0 1px 4px rgba(var(--agent-coral-rgb),0.26); border-radius: 9px; }
  .rv-main { display: inline-flex; align-items: center; gap: 6px; font-family: inherit; font-size: 12.5px; font-weight: 600; color: #fff; background: linear-gradient(180deg, var(--agent-coral), var(--agent-coral-deep)); border: 1px solid transparent; border-right: 1px solid rgba(255,255,255,0.28); border-radius: 9px 0 0 9px; padding: 7px 12px; cursor: pointer; box-shadow: inset 0 1px 0 rgba(255,255,255,0.28); transition: filter .12s ease; }
  .rv-caret { display: inline-flex; align-items: center; justify-content: center; width: 32px; color: #fff; background: linear-gradient(180deg, var(--agent-coral), var(--agent-coral-deep)); border: 1px solid transparent; border-radius: 0 9px 9px 0; cursor: pointer; box-shadow: inset 0 1px 0 rgba(255,255,255,0.28); transition: filter .12s ease; }
  .rv-main:hover:not(:disabled), .rv-caret:hover:not(:disabled) { filter: brightness(1.05); }
  .rv-split button:disabled { opacity: 0.55; cursor: default; }
  .rv-cv { transition: transform .2s cubic-bezier(.4,0,.2,1); }
  .rv-caret[data-open="true"] .rv-cv { transform: rotate(180deg); }
  .rv-menu-btn { display: inline-flex; align-items: center; justify-content: center; width: 27px; height: 27px; border-radius: 7px; border: 1px solid var(--agent-border-default); background: var(--agent-surface-elevated); color: var(--agent-text-muted); cursor: pointer; transition: border-color .14s ease, color .14s ease; }
  .rv-menu-btn:hover { border-color: var(--agent-coral); color: var(--agent-coral-deep); }
  .rv-menu-btn[data-open="true"] { border-color: var(--agent-coral-deep); color: var(--agent-coral-deep); }
  .rv-menu { background: var(--agent-surface-elevated); border: 1px solid var(--agent-border-default); border-radius: 13px; box-shadow: 0 14px 36px rgba(30,45,74,0.20), 0 2px 8px rgba(30,45,74,0.10); padding: 7px; animation: rv-pop .13s ease; }
  @keyframes rv-pop { from { opacity: 0; transform: translateY(-5px); } to { opacity: 1; transform: none; } }
  .rv-mi { display: flex; align-items: center; gap: 11px; width: 100%; text-align: left; padding: 8px 9px; border: none; background: none; border-radius: 9px; font-family: inherit; font-size: 13px; font-weight: 500; color: var(--agent-text-primary); cursor: pointer; transition: background-color .14s ease, box-shadow .14s ease; }
  .rv-mi:hover { background-color: var(--agent-hover-tint); box-shadow: var(--agent-hover-lift); }
  .rv-mi.danger { color: var(--agent-danger); }
  .rv-ico { width: 19px; display: grid; place-items: center; color: var(--agent-text-muted); flex-shrink: 0; transition: color .14s ease; }
  .rv-mi:hover .rv-ico { color: var(--agent-coral-deep); }
  .rv-mi.danger .rv-ico, .rv-mi.danger:hover .rv-ico { color: var(--agent-danger); }
  .rv-mi small { display: block; font-weight: 400; font-size: 11px; color: var(--agent-text-muted); margin-top: 1px; }
  .rv-datebox { padding: 4px 6px 6px; display: flex; flex-direction: column; gap: 8px; min-width: 210px; }
  .rv-when { font-size: 11px; font-weight: 700; color: var(--agent-text-muted); padding: 2px 2px 0; }
  .rv-date { width: 100%; font-family: inherit; font-size: 13px; padding: 8px 10px; border-radius: 9px; border: 1px solid var(--agent-border-default); background: var(--agent-surface-glass); color: var(--agent-text-primary); transition: border-color .14s ease, box-shadow .14s ease; }
  .rv-date:hover { border-color: var(--agent-coral); }
  .rv-date:focus { outline: none; border-color: var(--agent-coral-deep); box-shadow: none; }
  .rv-addr { text-decoration: none; }
  .rv-addr-l1 { color: var(--agent-text-primary); font-weight: 600; transition: color .14s ease; }
  .rv-addr-town { color: var(--agent-text-secondary); transition: color .14s ease; }
  .rv-addr:hover .rv-addr-l1, .rv-addr:hover .rv-addr-town { color: var(--agent-coral-deep); }
`;

export function ReviewsSection({
  readOnly=false,
  futureGlass = false,
  preview = false,
  initialItems,
  initialDone,
  attachableFiles = [],
}: {
  readOnly?: boolean;
  futureGlass?: boolean;
  preview?: boolean;
  initialItems: ReviewItem[];
  initialDone: ReviewItem[];
  attachableFiles?: { id: string; propertyAddress: string }[];
}) {
  const { toast: legacyToast } = useAgentToast();
  const feedback = useShellFeedback();
  const toast = futureGlass ? {
    success: (message: string) => feedback.notify(message),
    error: (message: string) => {
      const item = feedback.error(message, undefined, [{ label: "Dismiss", run: () => item.remove() }]);
    },
  } : legacyToast;
  const [items, setItems] = useState(initialItems);
  const [done, setDone] = useState(initialDone);
  // Add-a-review mini-form (a review is a to-do flagged isReview + a date).
  // Open state comes from the To-Do tab row when embedded there (shared via
  // ReviewAddContext), else a local fallback.
  const reviewAddCtx = useContext(ReviewAddContext);
  const [addOpenLocal, setAddOpenLocal] = useState(false);
  const addOpen = reviewAddCtx ? reviewAddCtx.open : addOpenLocal;
  const setAddOpen = reviewAddCtx ? reviewAddCtx.setOpen : setAddOpenLocal;
  const aTitleRef = useRef<HTMLInputElement>(null);
  useEffect(() => { if (addOpen) aTitleRef.current?.focus(); }, [addOpen]);
  const [aTitle, setATitle] = useState("");
  const [aTxId, setATxId] = useState("");
  const [aDate, setADate] = useState("");
  const [aSaving, setASaving] = useState(false);

  function resetAdd() { setAddOpen(false); setATitle(""); setATxId(""); setADate(""); }

  function previewUpdate(id: string) {
    const item = [...items, ...done].find(review => review.kind === "manual" && review.id === id);
    if (!item || item.kind !== "manual") throw new Error("Review fixture not found");
    return {
      title: item.title, notes: item.notes, dueDate: item.reviewDate, transactionId: item.transactionId,
      transaction: item.address ? { propertyAddress: item.address, photoStoragePath: null } : null,
    };
  }

  async function handleAddReview() {
    const title = aTitle.trim();
    if (!title || aSaving) return;
    setASaving(true);
    try {
      const created = preview ? {
        id: crypto.randomUUID(), transactionId: aTxId || null, transaction: null, title,
        notes: null, dueDate: aDate ? new Date(aDate) : null,
      } : await createManualTaskAction({
        title,
        transactionId: aTxId || undefined,
        dueDate: aDate || undefined,
        isReview: true,
      });
      const file = attachableFiles.find((f) => f.id === aTxId) ?? null;
      const item: ReviewItem = {
        kind: "manual",
        key: `task-${created.id}`,
        id: created.id,
        transactionId: created.transactionId ?? (aTxId || null),
        address: created.transaction?.propertyAddress ?? file?.propertyAddress ?? null,
        photoStoragePath: created.transaction?.photoStoragePath ?? null,
        title: created.title,
        notes: created.notes ?? null,
        reviewDate: created.dueDate ? new Date(created.dueDate) : (aDate ? new Date(aDate) : null),
        status: "open",
      };
      setItems((prev) => [item, ...prev].sort(
        (a, b) => (a.reviewDate?.getTime() ?? Infinity) - (b.reviewDate?.getTime() ?? Infinity),
      ));
      if(item.reviewDate && toUKDateStr(item.reviewDate)<=todayStr)setDueOpen(true);
      else setUpcomingOpen(true);
      resetAdd();
      toast.success("Review added");
    } catch {
      toast.error("Couldn't add the review. Try again.");
    } finally {
      setASaving(false);
    }
  }
  const [showDone, setShowDone] = useState(false);
  // Due now = open by default (most urgent, most-overdue-first). Upcoming =
  // closed by default. Both collapse/expand with the standard accordion slide.
  const [dueOpen, setDueOpen] = useState(true);
  const [upcomingOpen, setUpcomingOpen] = useState(false);
  const [, startTransition] = useTransition();
  const [dueRef] = useAutoAnimate<HTMLDivElement>();
  const [upcomingRef] = useAutoAnimate<HTMLDivElement>();
  // Stagger the rows in on expand (merged with the auto-animate ref on the same
  // container for Due/Upcoming; Completed has no auto-animate ref).
  const dueReveal = useRevealStagger<HTMLDivElement>(dueOpen);
  const upcomingReveal = useRevealStagger<HTMLDivElement>(upcomingOpen);
  const doneReveal = useRevealStagger<HTMLDivElement>(showDone);
  const dueMerged = useMergedRefs<HTMLDivElement>(dueRef, dueReveal);
  const upcomingMerged = useMergedRefs<HTMLDivElement>(upcomingRef, upcomingReveal);

  const [busyId, setBusyId] = useState<string | null>(null);

  const todayStr = toUKDateStr(new Date());
  const dueItems = useMemo(
    () => items.filter((i) => i.reviewDate && toUKDateStr(i.reviewDate) <= todayStr),
    [items, todayStr],
  );
  const upcomingItems = useMemo(
    () => items.filter((i) => !i.reviewDate || toUKDateStr(i.reviewDate) > todayStr),
    [items, todayStr],
  );

  function removeHold(transactionId: string) {
    setItems((prev) => prev.filter((i) => !(i.kind === "hold" && i.transactionId === transactionId)));
  }

  // Take off hold: reactivate the file. Automation/emails simply resume to
  // whatever the file's settings already were (anything toggled off in settings
  // stays off) — no forced change, no chooser.
  function doResume(transactionId: string) {
    setBusyId(transactionId);
    startTransition(async () => {
      try {
      const result = preview ? { ok: true as const } : await reactivateFile(transactionId);
      if (result.ok) {
        toast.success("Off hold, resumed to its settings");
        removeHold(transactionId);
      } else {
        toast.error(result.error ?? "Couldn't reactivate. Try again.");
      }
      } catch {toast.error("Couldn’t resume this file. Please try again.")}
      finally {setBusyId(null)}
    });
  }

  function handleExtend(transactionId: string, date: Date | null) {
    setBusyId(transactionId);
    startTransition(async () => {
      try {
      const result = preview ? { ok: true as const } : await extendHoldAction(transactionId, date);
      if (result.ok) {
        toast.success(date === null ? "Return date removed" : "Return date updated");
        // Reflect the new date in place (or drop if pushed to indefinite).
        setItems((prev) =>
          date === null
            ? prev.filter((i) => !(i.kind === "hold" && i.transactionId === transactionId))
            : prev
                .map((i) => (i.kind === "hold" && i.transactionId === transactionId ? { ...i, reviewDate: date } : i))
                .sort((a, b) => (a.reviewDate?.getTime() ?? Infinity) - (b.reviewDate?.getTime() ?? Infinity)),
        );
      } else {
        toast.error(result.error ?? "Couldn't update. Try again.");
      }
      } catch {toast.error("Couldn’t update the return date. Please try again.")}
      finally {setBusyId(null)}
    });
  }

  function handleManualDate(id: string, dateStr: string) {
    setBusyId(id);
    startTransition(async () => {
      try {
        const updated = preview ? { dueDate: new Date(dateStr) } : await updateManualTaskAction(id, { dueDate: dateStr });
        setItems((prev) =>
          prev
            .map((i) => (i.kind === "manual" && i.id === id ? { ...i, reviewDate: updated.dueDate } : i))
            .sort((a, b) => (a.reviewDate?.getTime() ?? Infinity) - (b.reviewDate?.getTime() ?? Infinity)),
        );
      } catch {
        toast.error("Couldn't update the date. Try again.");
      }
      setBusyId(null);
    });
  }

  async function handleEditSave(id: string, title: string, notes: string) {
    setBusyId(id);
    try {
      const data={title:title.trim(),notes:notes.trim()||null};
      const updated=preview?data:await updateManualTaskAction(id,data);
      setItems(prev=>prev.map(i=>i.kind==="manual" && i.id===id ? {...i,title:updated.title,notes:updated.notes}:i));
      toast.success("Review updated");
      return true;
    } catch {
      toast.error("Couldn’t save the review. Check the details and try again.");
      return false;
    } finally {setBusyId(null)}
  }

  function handleDelete(id: string) {
    setBusyId(id);
    startTransition(async () => {
      try {
        if (!preview) await deleteManualTaskAction(id);
        setItems((prev) => prev.filter((i) => !(i.kind === "manual" && i.id === id)));
        setDone((prev) => prev.filter((i) => !(i.kind === "manual" && i.id === id)));
        toast.success("Review removed");
      } catch {
        toast.error("Couldn't remove. Try again.");
      }
      setBusyId(null);
    });
  }

  function reopenManual(id: string) {
    setBusyId(id);
    async function reopen() {
      try {
        const updated = preview ? previewUpdate(id) : await updateManualTaskAction(id, { status: "open" });
        setDone((prev) => prev.filter((i) => !(i.kind === "manual" && i.id === id)));
        setItems((prev) =>
          [
            ...prev,
            {
              kind: "manual" as const,
              key: `task-${id}`,
              id,
              canEditText:done.find(row=>row.kind==="manual" && row.id===id && row.canEditText===false)?false:true,
              transactionId: updated.transactionId,
              address: updated.transaction?.propertyAddress ?? null,
              photoStoragePath: null,
              title: updated.title,
              notes: updated.notes,
              reviewDate: updated.dueDate,
              status: "open" as const,
            },
          ].sort((a, b) => (a.reviewDate?.getTime() ?? Infinity) - (b.reviewDate?.getTime() ?? Infinity)),
        );
        if (futureGlass) toast.success("Review reopened");
      } catch {
        toast.error("Couldn't reopen. Try again.");
      }
      setBusyId(null);
    }
    if (futureGlass) void reopen();
    else startTransition(reopen);
  }

  async function completeManual(id: string) {
    setBusyId(id);
    try {
      const updated = preview ? previewUpdate(id) : await updateManualTaskAction(id, { status: "done" });
      setItems((prev) => prev.filter((i) => !(i.kind === "manual" && i.id === id)));
      setDone((prev) => [
        {
          kind: "manual",
          key: `task-${id}`,
          id,
          transactionId: updated.transactionId,
          address: updated.transaction?.propertyAddress ?? null,
          photoStoragePath: null,
          title: updated.title,
          notes: updated.notes,
          reviewDate: updated.dueDate,
          status: "done",
        },
        ...prev,
      ]);
      if (futureGlass) toast.success("Review completed");
    } catch {
      toast.error("Couldn't complete. Try again.");
    }
    setBusyId(null);
  }

  // No early return when empty: Reviews is its own tab now, so an empty list
  // must still render the "No reviews yet" hero with its Add-a-review button
  // (previously returned null here, leaving the tab blank with no way to add
  // one — reported 2026-10-15).
  const openCount = items.length;

  const rowProps = {
    busyId, futureGlass, readOnly,
    onTakeOffHold: doResume,
    onExtend: handleExtend,
    onComplete: completeManual,
    onReopen: reopenManual,
    onSetManualDate: handleManualDate,
    onEditSave: handleEditSave,
    onDelete: handleDelete,
  };

  return (
    <>
    <style>{RV_STYLES}</style>
    {/* No header here — the To-Do page renders ONE shared header above all three
        tabs so they line up at the same height. Style tag lives outside the
        layout flow so it can't push the first row down. */}
    {/* No space-y on this wrapper: it would give the content a top margin while the
        add form is collapsed (the form is still a DOM child), dropping the first
        card ~12px below where the To-Do / Outbound tabs' cards sit. Instead the
        open-state gap lives on the form's own paddingBottom, which collapses to 0
        when closed — so all three tabs' first cards line up. (#292 alignment.) */}
    <div id="section-reviews">
      {/* Add-a-review form — a review is a to-do ticked as a review + a date.
          In the collapse so it animates in (pushing the list down) and out
          (tightening up) on save/cancel. */}
      <AccordionBody open={addOpen} innerStyle={{ paddingBottom: addOpen ? 12 : 0 }}>
        <div className={futureGlass ? "fg-surface" : "agent-glass"} style={{ borderRadius: 12, padding: 14, display: "flex", flexDirection: "column", gap: 10 }}>
          {futureGlass ? <Input label="Review title" aria-label="Review title" ref={aTitleRef}
            className="agent-input" value={aTitle} onChange={e=>setATitle(e.target.value)}
            onKeyDown={e=>{if(e.key==="Enter")void handleAddReview();if(e.key==="Escape")resetAdd()}}/> : <input
            aria-label="Review title"
            ref={aTitleRef}
            value={aTitle}
            onChange={(e) => setATitle(e.target.value)}
            placeholder="What to come back to (e.g. chase the management pack)"
            onKeyDown={(e) => { if (e.key === "Enter") handleAddReview(); if (e.key === "Escape") resetAdd(); }}
            style={futureGlass ? { width: "100%" } : { width: "100%", padding: "9px 11px", borderRadius: 9, border: "1px solid var(--agent-border-default)", background: "var(--agent-surface-elevated)", fontFamily: "inherit", fontSize: 13.5, color: "var(--agent-text-primary)", outline: "none" }}
          />}
          <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
            {futureGlass ? <div style={{ flex: "1 1 210px", minWidth: 0 }}>
              <TaskPropertyPicker files={attachableFiles} value={aTxId} onChange={setATxId} />
            </div> : <select
              value={aTxId}
              onChange={(e) => setATxId(e.target.value)}
              style={{ flex: "1 1 180px", minWidth: 0, padding: "9px 11px", borderRadius: 9, border: "1px solid var(--agent-border-default)", background: "var(--agent-surface-elevated)", fontFamily: "inherit", fontSize: 13, color: "var(--agent-text-primary)" }}
            >
              <option value="">No specific file</option>
              {attachableFiles.map((f) => <option key={f.id} value={f.id}>{f.propertyAddress}</option>)}
            </select>}
            <DateField aria-label="Review date" value={aDate} min={todayStrFn()} onChange={(e) => setADate(e.target.value)} className="rv-date" wrapperStyle={{ display: "block", flex: "1 1 150px", minWidth: 0 }} />
          </div>
          <div style={{ display: "flex", gap: 8, justifyContent: "flex-end" }}>
            {futureGlass ? <>
              <Button type="button" size="sm" variant="secondary" onClick={resetAdd}>Cancel</Button>
              <AccountPrimaryButton type="button" size="sm" onClick={handleAddReview} disabled={!aTitle.trim() || aSaving}>Add review</AccountPrimaryButton>
            </> : <>
              <button type="button" onClick={resetAdd} className="agent-btn agent-btn-sm agent-btn-ghost-bordered">Cancel</button>
              <button type="button" onClick={handleAddReview} disabled={!aTitle.trim() || aSaving} className="agent-btn agent-btn-sm agent-btn-primary">Add review</button>
            </>}
          </div>
        </div>
      </AccordionBody>

      {openCount === 0 && done.length === 0 ? (
        readOnly ? <NeutralEmpty heading="No reviews scheduled" text="There are no reviews to show." icon={<CalendarCheck size={22}/>}/> : !addOpen ? (futureGlass ? <div className="fg-surface fgtd-empty">
          <PromptEmpty icon={<CalendarCheck size={22} aria-hidden />} heading="No reviews scheduled"
            text="Set a reminder for yourself or link a review to a property." actionLabel="Add review" onAction={() => setAddOpen(true)} />
        </div> : (
          // Canonical animated empty state (arc EmptyState).
          <div className="agent-glass-strong agent-empty-card" style={{ borderRadius: "var(--agent-radius-xl)", padding: 8 }}>
            <EmptyState
              icon={<CalendarCheck size={24} weight="regular" />}
              title="No reviews scheduled"
              description="Set a date to revisit a sale so nothing gets forgotten."
              action={<button type="button" onClick={() => setAddOpen(true)} className={buttonClasses({ variant: "primary", size: "sm" })} style={{ ["--foreground" as string]: "#FF6B4A", ["--background" as string]: "#fff", gap: 5 } as React.CSSProperties}><CalendarPlus size={14} weight="bold" /> Add review</button>}
            />
          </div>
        )) : null
      ) : (
        <div className="space-y-3">
          {/* Due now — open by default, most-overdue first */}
          {dueItems.length > 0 && (
            <ReviewDrawer futureGlass={futureGlass} title="Due now" open={dueOpen} onToggle={() => setDueOpen((v) => !v)} accent="var(--agent-warning)">
              <div ref={dueMerged}>
                {dueItems.map((item, i) => (
                  <ReviewRow key={item.key} item={item} topBorder={i > 0} {...rowProps} />
                ))}
              </div>
            </ReviewDrawer>
          )}

          {/* Upcoming — closed by default */}
          {upcomingItems.length > 0 && (
            <ReviewDrawer futureGlass={futureGlass} title="Upcoming" count={upcomingItems.length} open={upcomingOpen} onToggle={() => setUpcomingOpen((v) => !v)}>
              <div ref={upcomingMerged}>
                {upcomingItems.map((item, i) => (
                  <ReviewRow key={item.key} item={item} topBorder={i > 0} {...rowProps} />
                ))}
              </div>
            </ReviewDrawer>
          )}

          {/* Completed manual reviews — same drawer, closed by default */}
          {done.length > 0 && (
            <ReviewDrawer futureGlass={futureGlass} title="Completed" count={done.length} open={showDone} onToggle={() => setShowDone((v) => !v)} muted>
              <div ref={doneReveal}>
                {done.map((item, i) => (
                  <ReviewRow key={item.key} item={item} topBorder={i > 0} dimmed {...rowProps} />
                ))}
              </div>
            </ReviewDrawer>
          )}
        </div>
      )}
    </div>
    </>
  );
}

// Collapsible group drawer — clickable header, rotating chevron, and the
// standard agent-acc grid-rows slide open/closed.
function ReviewDrawer({
  title, count, open, onToggle, children, accent, muted = false, futureGlass = false,
}: {
  title: string;
  // Omitted on "Due now": its count duplicates the Reviews tab number
  // (founder, 2026-10-20). Collapsed-by-default drawers keep theirs.
  count?: number;
  open: boolean;
  onToggle: () => void;
  children: React.ReactNode;
  accent?: string;
  muted?: boolean;
  futureGlass?: boolean;
}) {
  const tag = useGlassTag("todo-review-drawer", "To-Do · review drawer", { dark: "v05" });
  return (
    <div className={futureGlass ? "fg-surface" : `agent-glass ${tag.className}`} {...(futureGlass ? {} : tag.props)} style={{ borderRadius: 12, overflow: "hidden" }}>
      <div
        className="agent-acc-hdr"
        style={{ borderBottom: "none" }}
        role="button"
        tabIndex={0}
        aria-expanded={open}
        onClick={onToggle}
        onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onToggle(); } }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          {accent && <span aria-hidden style={{ width: 6, height: 6, borderRadius: 99, background: accent, flexShrink: 0 }} />}
          <span className="agent-acc-title" style={{ color: muted ? "var(--agent-text-muted)" : "var(--agent-text-primary)" }}>{title}</span>
          {count != null && <span className="agent-badge">{count}</span>}
        </div>
        <CaretDown size={12} weight="bold" aria-hidden style={{ flexShrink: 0, color: "var(--agent-text-muted)", transition: "transform 200ms cubic-bezier(0.4,0,0.2,1)", transform: open ? "rotate(180deg)" : "rotate(0deg)" }} />
      </div>
      <div className={`agent-acc${open ? " open" : ""}`} inert={futureGlass && !open ? true : undefined}>
        <div className="agent-acc-in">{children}</div>
      </div>
    </div>
  );
}

// Address as a link: first line in the primary text colour, town/postcode a
// touch lighter, both turning coral on hover. Replaces the old coral link.
function AddressLink({ href, address }: { href: string; address: string }) {
  const [line1, ...rest] = address.split(",");
  const town = rest.join(",").trim();
  return (
    <Link href={href} className="rv-addr" style={{ fontSize: 13, lineHeight: 1.35 }}>
      <span className="rv-addr-l1">{line1.trim()}</span>
      {town && <span className="rv-addr-town">{`, ${town}`}</span>}
    </Link>
  );
}

// Portal menu: now a thin wrapper over the canonical AnchoredPanel (portal +
// flip/shift + edge gutter + locked glass). Keeps the .rv-menu class for its
// padding only (surface neutralised — the panel owns the glass).
function PortalMenu({
  anchorRef, open, onClose, children, width = 236,
}: {
  anchorRef: React.RefObject<HTMLElement | null>;
  open: boolean;
  onClose: () => void;
  children: React.ReactNode;
  width?: number;
}) {
  return (
    <AnchoredPanel anchorRef={anchorRef} open={open} onClose={onClose} placement="bottom-end" width={width} bare>
      <div className="rv-menu" role="menu" style={{ background: "none", border: "none", boxShadow: "none" }}>
        {children}
      </div>
    </AnchoredPanel>
  );
}

function ReviewRow({
  item, topBorder, dimmed = false, busyId, futureGlass, readOnly,
  onTakeOffHold, onExtend, onComplete, onReopen, onSetManualDate, onEditSave, onDelete,
}: {
  item: ReviewItem;
  readOnly:boolean;
  topBorder: boolean;
  dimmed?: boolean;
  busyId: string | null;
  futureGlass: boolean;
  onTakeOffHold: (id: string) => void;
  onExtend: (id: string, date: Date | null) => void;
  onComplete: (id: string) => void;
  onReopen: (id: string) => void;
  onSetManualDate: (id: string, dateStr: string) => void;
  onEditSave: (id: string, title: string, notes: string) => Promise<boolean>;
  onDelete: (id: string) => void;
}) {
  const due = dueLabel(item.reviewDate);
  const rowStyle: React.CSSProperties = {
    display: "flex", alignItems: "flex-start", gap: 12, flexWrap: "wrap",
    padding: "12px 16px",
    borderTop: topBorder ? "0.5px solid var(--agent-border-subtle)" : undefined,
    opacity: dimmed ? 0.6 : 1,
  };

  if (item.kind === "hold") {
    return <HoldReviewRow item={item} rowStyle={rowStyle} futureGlass={futureGlass} dimmed={dimmed || readOnly} due={due} busy={busyId === item.transactionId}
      onTakeOffHold={onTakeOffHold} onExtend={onExtend} />;
  }
  return <ManualReviewRow item={item} rowStyle={rowStyle} futureGlass={futureGlass} dimmed={dimmed || readOnly} due={due} busy={readOnly || busyId === item.id}
    onComplete={onComplete} onReopen={onReopen} onSetManualDate={onSetManualDate} onEditSave={onEditSave} onDelete={onDelete} />;
}

// ── Hold row: split button + Extend / Remove-date menu ─────────────────────
function HoldReviewRow({
  item, rowStyle, dimmed, due, busy, futureGlass, onTakeOffHold, onExtend,
}: {
  item: Extract<ReviewItem, { kind: "hold" }>;
  rowStyle: React.CSSProperties;
  futureGlass: boolean;
  dimmed: boolean;
  due: { label: string; color: string };
  busy: boolean;
  onTakeOffHold: (id: string) => void;
  onExtend: (id: string, date: Date | null) => void;
}) {
  const meta = ORIGIN_META[item.origin];
  const caretRef = useRef<HTMLButtonElement>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [view, setView] = useState<"items" | "date">("items");
  const [dateVal, setDateVal] = useState("");

  return (
    <div style={{ ...rowStyle, borderLeft: futureGlass ? undefined : `3px solid ${meta.color}` }}>
      {futureGlass && item.reviewDate && <CalendarDateTile size="sm" date={item.reviewDate} />}
      <div style={{ flex: "1 1 220px", minWidth: 0 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
          <AddressLink href={`/agent/transactions/${item.transactionId}`} address={item.address} />
        </div>
        {/* Status lives in this line (not a duplicate chip): the origin label in
            its tone, then the reason — "On hold: {reason}" or, with none,
            "On hold. No reason recorded." */}
        <p style={{ margin: "3px 0 0", fontSize: 12, lineHeight: 1.4 }}>
          <span style={{ color: meta.color, fontWeight: 600 }}>{meta.label}{item.reason ? ":" : "."}</span>
          <span style={{ color: "var(--agent-text-muted)" }}>{item.reason ? ` ${item.reason}` : " No reason recorded."}</span>
        </p>
      </div>

      <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-end", gap: 8, marginLeft: "auto" }}>
        <span style={{ fontSize: 11, fontWeight: 600, color: due.color, whiteSpace: "nowrap" }}>{due.label}</span>
        {!dimmed && (futureGlass ? <SplitButton label="Take off hold" tone="neutral" disabled={busy}
          onClick={()=>onTakeOffHold(item.transactionId)} caret={<button type="button" ref={caretRef}
            className="fgtd-return-options" aria-label="Return date options" aria-expanded={menuOpen} disabled={busy}
            onClick={()=>{setView("items");setDateVal("");setMenuOpen(o=>!o)}}><CaretDown size={14}/></button>}/> :
          <div className="rv-split">
            <button className="rv-main" disabled={busy} onClick={() => onTakeOffHold(item.transactionId)}>
              <Check size={13} weight="bold" /> Take off hold
            </button>
            <button
              ref={caretRef}
              className="rv-caret"
              data-open={menuOpen}
              disabled={busy}
              aria-haspopup="menu"
              aria-expanded={menuOpen}
              aria-label="More options"
              onClick={() => { setView("items"); setDateVal(""); setMenuOpen((o) => !o); }}
            >
              <CaretDown className="rv-cv" size={13} weight="bold" />
            </button>
          </div>
        )}
        <PortalMenu anchorRef={caretRef} open={menuOpen} onClose={() => setMenuOpen(false)}>
          {view === "items" ? (
            <>
              <button className="rv-mi" onClick={() => { setView("date"); setDateVal(""); }}>
                <span className="rv-ico"><CalendarPlus size={16} /></span>
                <span>Extend the date{!futureGlass && <small>Push the return date back</small>}</span>
              </button>
              <button className="rv-mi" onClick={() => { onExtend(item.transactionId, null); setMenuOpen(false); }}>
                <span className="rv-ico"><XCircle size={16} /></span>
                <span>Remove the return date{!futureGlass && <small>Stay on hold, no date set</small>}</span>
              </button>
            </>
          ) : (
            <div className="rv-datebox">
              <span className="rv-when">New return date</span>
              <DateField aria-label="New return date" value={dateVal} min={tomorrowStr()} autoFocus onChange={(e) => setDateVal(e.target.value)} className="rv-date" wrapperStyle={{ display: "block" }} />
              <AccountPrimaryButton size="sm"
                disabled={!dateVal || dateVal < tomorrowStr()}
                onClick={() => { onExtend(item.transactionId, new Date(dateVal)); setMenuOpen(false); }}
              >
                Extend
              </AccountPrimaryButton>
            </div>
          )}
        </PortalMenu>
      </div>
    </div>
  );
}

function ManualReviewRow({
  item, rowStyle, dimmed, due, busy, futureGlass,
  onComplete, onReopen, onSetManualDate, onEditSave, onDelete,
}: {
  item: Extract<ReviewItem, { kind: "manual" }>;
  rowStyle: React.CSSProperties;
  futureGlass: boolean;
  dimmed: boolean;
  due: { label: string; color: string };
  busy: boolean;
  onComplete: (id: string) => void;
  onReopen: (id: string) => void;
  onSetManualDate: (id: string, dateStr: string) => void;
  onEditSave: (id: string, title: string, notes: string) => Promise<boolean>;
  onDelete: (id: string) => void;
}) {
  const isDone = item.status === "done";
  const caretRef = useRef<HTMLButtonElement>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [view, setView] = useState<"items" | "date" | "confirm">("items");
  const [dateVal, setDateVal] = useState("");
  const [editing, setEditing] = useState(false);
  const [editTitle, setEditTitle] = useState(item.title);
  const [editNotes, setEditNotes] = useState(item.notes ?? "");

  function startEdit() {
    setEditTitle(item.title);
    setEditNotes(item.notes ?? "");
    setEditing(true);
    setMenuOpen(false);
  }

  return (
    <div style={rowStyle}>
      {futureGlass && item.reviewDate && <CalendarDateTile size="sm" date={item.reviewDate} />}
      {futureGlass ? <ReviewCheckbox checked={isDone} disabled={busy}
        label={<span className="sr-only">{isDone ? "Reopen review" : "Complete review"}</span>}
        onChange={checked => checked ? onComplete(item.id) : onReopen(item.id)} /> : <button
        onClick={() => (isDone ? onReopen(item.id) : onComplete(item.id))}
        disabled={busy}
        aria-label={isDone ? "Reopen review" : "Mark review done"}
        title={isDone ? "Reopen" : undefined}
        className="agent-circle-btn"
        style={{
          width: 18, height: 18, borderRadius: "50%", flexShrink: 0, marginTop: 1,
          border: isDone ? "none" : "1.5px solid var(--agent-coral-base, var(--agent-coral-deep))",
          background: isDone ? "var(--agent-success)" : "transparent",
          cursor: busy ? "wait" : "pointer",
          display: "flex", alignItems: "center", justifyContent: "center",
        }}
      >
        {isDone && (
          <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth={3.5} strokeLinecap="round" strokeLinejoin="round"><polyline points="20 6 9 17 4 12" /></svg>
        )}
      </button>}

      <div style={{ flex: "1 1 220px", minWidth: 0 }}>
        {editing ? (
          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            <Input label="Review title" className="agent-input" value={editTitle} onChange={e=>setEditTitle(e.target.value)} autoFocus />
            <label>Notes (optional)<AgentTextarea resizable rows={2} value={editNotes} onChange={e=>setEditNotes(e.target.value)}/></label>
            <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
              <AccountPrimaryButton size="sm" disabled={busy || !editTitle.trim()} onClick={async()=>{if(await onEditSave(item.id,editTitle,editNotes))setEditing(false)}}>Save</AccountPrimaryButton>
              <Button variant="ghost" size="sm" disabled={busy} onClick={()=>setEditing(false)}>Cancel</Button>
            </div>
          </div>
        ) : (
          <>
            <p style={{ margin: 0, fontSize: 13, fontWeight: isDone ? 400 : 500, color: isDone ? "var(--agent-text-muted)" : "var(--agent-text-primary)", textDecoration: isDone ? "line-through" : "none", lineHeight: 1.4 }}>
              {item.title}
            </p>
            {item.notes && <p style={{ margin: "3px 0 0", fontSize: 12, color: "var(--agent-text-muted)", lineHeight: 1.4 }}>{item.notes}</p>}
            {item.transactionId && item.address && (
              <div style={{ marginTop: 3 }}>
                <AddressLink href={`/agent/transactions/${item.transactionId}`} address={item.address} />
              </div>
            )}
          </>
        )}
      </div>

      {!editing && (
        <div style={{ display: "flex", alignItems: "center", gap: 8, marginLeft: "auto", marginTop: 1 }}>
          <span style={{ fontSize: 11, fontWeight: 600, color: due.color, whiteSpace: "nowrap" }}>{due.label}</span>
          {!dimmed && !isDone && (
            <button
              ref={caretRef}
              className="rv-menu-btn"
              data-open={menuOpen}
              disabled={busy}
              aria-haspopup="menu"
              aria-expanded={menuOpen}
              aria-label="Review options"
              onClick={() => { setView("items"); setDateVal(""); setMenuOpen((o) => !o); }}
            >
              <CaretDown className="rv-cv" size={13} weight="bold" />
            </button>
          )}
        </div>
      )}

      <PortalMenu anchorRef={caretRef} open={menuOpen} onClose={() => setMenuOpen(false)}>
        {view === "items" ? (
          <>
            <button className="rv-mi" onClick={() => { setView("date"); setDateVal(""); }}>
              <span className="rv-ico"><CalendarPlus size={16} /></span>
              <span>Reschedule<small>Pick a new date</small></span>
            </button>
            {item.canEditText!==false && <><button className="rv-mi" onClick={startEdit}>
              <span className="rv-ico"><PencilSimple size={16} /></span>
              <span>Edit<small>Change the wording</small></span>
            </button>
            <button className="rv-mi danger" onClick={() => setView("confirm")}>
              <span className="rv-ico"><Trash size={16} /></span>
              <span>Remove<small>Take it off the list</small></span>
            </button></>}
          </>
        ) : view === "date" ? (
          <div className="rv-datebox">
            <span className="rv-when">New date</span>
            <DateField aria-label="New review date" value={dateVal} min={todayStrFn()} autoFocus onChange={(e) => setDateVal(e.target.value)} className="rv-date" wrapperStyle={{ display: "block" }} />
            <AccountPrimaryButton size="sm"
              disabled={!dateVal || dateVal < todayStrFn()}
              onClick={() => { onSetManualDate(item.id, dateVal); setMenuOpen(false); }}
            >
              Save
            </AccountPrimaryButton>
          </div>
        ) : (
          <div className="rv-datebox">
            <span className="rv-when">Remove this review?</span>
            <Button size="sm" variant="danger" disabled={busy} onClick={() => { onDelete(item.id); setMenuOpen(false); }}>Remove</Button>
          </div>
        )}
      </PortalMenu>
    </div>
  );
}
