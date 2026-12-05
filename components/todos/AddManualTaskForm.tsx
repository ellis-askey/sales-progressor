"use client";

import { useState, useEffect, useRef } from "react";
import { usePickForCard } from "@/lib/glass/context";
import { classFor } from "@/lib/glass/variants";
import { DateField } from "@/components/ui/DateField";
import { ScrollFade } from "@/components/ui/ScrollFade";
import { buttonClasses } from "@/components/arc/button/button";
import SegmentedControl from "@/components/arc/segmented-control/segmented-control";

// arc SegmentedControl tokened to the agent look + shipped coral pill.
const OWNER_TOKENS: React.CSSProperties = {
  ["--surface-muted" as string]: "rgba(15,23,42,0.05)",
  ["--border" as string]: "var(--agent-border-default)",
  ["--text-muted" as string]: "var(--agent-text-secondary)",
  ["--foreground" as string]: "var(--agent-text-primary)",
  ["--radius-control" as string]: "9px",
  ["--control-height-sm" as string]: "28px",
  ["--text-sm" as string]: "13px",
  ["--sc-selection-bg" as string]: "var(--agent-coral-deep)",
  ["--sc-selection-fg" as string]: "var(--agent-text-on-coral)",
  ["--sc-selection-border" as string]: "transparent",
  ["--shadow-resting" as string]: "0 2px 6px rgba(255,107,74,0.30)",
};
import { AccordionBody } from "@/components/ui/AccordionBody";

export function AddManualTaskForm({
  transactionId,
  transactionAddress,
  attachableFiles,
  showOwnership = false,
  internalMode = false,
  allowReview = false,
  // Externally-controlled open state — lets the trigger live elsewhere (e.g. the
  // To-Do tab row). When `hideTrigger` is set the form renders nothing while
  // closed; the parent provides the opener.
  controlledOpen,
  onOpenChange,
  hideTrigger = false,
  onAdd,
}: {
  transactionId?: string;
  transactionAddress?: string;
  // Files this user can attach a to-do to (id + address). Enables the property
  // picker on the To-Do page, where the to-do isn't already tied to a file.
  attachableFiles?: { id: string; propertyAddress: string }[];
  showOwnership?: boolean;
  // Internal-staff variant — hides the ownership toggle, relabels the
  // primary button, and the caller is responsible for setting
  // isInternalSelfAssigned on the POST.
  internalMode?: boolean;
  // When true, offers a "Mark as a review" toggle (only meaningful when a file
  // is linked). A review lands in the "Reviews due" section on /agent/to-do.
  allowReview?: boolean;
  controlledOpen?: boolean;
  onOpenChange?: (open: boolean) => void;
  hideTrigger?: boolean;
  onAdd: (task: {
    title: string;
    notes?: string;
    dueDate?: string;
    transactionId?: string;
    isAgentRequest?: boolean;
    isReview?: boolean;
  }) => Promise<void>;
}) {
  const [openState, setOpenState] = useState(false);
  const open = controlledOpen ?? openState;
  const setOpen = (v: boolean) => { if (controlledOpen === undefined) setOpenState(v); onOpenChange?.(v); };
  const [title, setTitle] = useState("");
  const [notes, setNotes] = useState("");
  const [dueDate, setDueDate] = useState("");
  const [owner, setOwner] = useState<"mine" | "progressor">("mine");
  const [isReview, setIsReview] = useState(false);
  const [saving, setSaving] = useState(false);
  const [dateError, setDateError] = useState("");
  // Property attachment (To-Do page only — pre-set transactionId skips this).
  const [pickedTx, setPickedTx] = useState<{ id: string; propertyAddress: string } | null>(null);
  const [propSearch, setPropSearch] = useState("");
  const showPicker = !transactionId && !!attachableFiles && attachableFiles.length > 0;
  const propMatches = showPicker && propSearch.trim()
    ? attachableFiles!.filter((f) => f.propertyAddress.toLowerCase().includes(propSearch.trim().toLowerCase())).slice(0, 8)
    : [];
  // A review only makes sense on a linked file with a date to come back on.
  const canReview = allowReview && !!transactionId;
  // Design Lab: `todo-add-form`. The composer is a <form> (can't be a
  // GlassCard div), so it's tagged in place — variant class + data
  // attributes computed from the current pick (default v03). 2026-08-09.
  const formVariant = usePickForCard("todo-add-form") ?? "v03";

  // Focus the title when the form opens. Done via effect (not autoFocus) because
  // in the tab-row/hideTrigger mode the form stays mounted inside a collapse, so
  // autoFocus would fire on page load and steal focus.
  const titleRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (open) titleRef.current?.focus();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  function localDateStr(d: Date): string {
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    return `${y}-${m}-${day}`;
  }

  function todayStr() {
    return localDateStr(new Date());
  }

  function handleOpen() {
    setOpen(true);
  }

  // Seed the default due date whenever the form opens — covers both the built-in
  // trigger and an externally-controlled opener (the To-Do tab-row button).
  useEffect(() => {
    if (!open) return;
    const now = new Date();
    if (now.getHours() >= 15) {
      const tomorrow = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
      setDueDate(localDateStr(tomorrow));
    } else {
      setDueDate(todayStr());
    }
    setDateError("");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  function handleCancel() {
    setOpen(false);
    setTitle("");
    setNotes("");
    setDueDate("");
    setOwner("mine");
    setIsReview(false);
    setDateError("");
    setPickedTx(null);
    setPropSearch("");
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!title.trim()) return;

    // Client-side past-date guard (min attr handles it for most browsers, this is the fallback)
    if (dueDate && dueDate < todayStr()) {
      setDateError("Due date cannot be in the past.");
      return;
    }
    // A review needs a date to come back on.
    if (canReview && isReview && !dueDate) {
      setDateError("Pick a date for the review.");
      return;
    }
    setDateError("");

    setSaving(true);
    await onAdd({
      title: title.trim(),
      notes: notes.trim() || undefined,
      dueDate: dueDate || undefined,
      transactionId: transactionId ?? pickedTx?.id,
      isAgentRequest: showOwnership && owner === "progressor",
      isReview: canReview && isReview,
    });
    setTitle(""); setNotes(""); setDueDate(""); setOwner("mine"); setIsReview(false); setPickedTx(null); setPropSearch("");
    setSaving(false);
    setOpen(false);
  }

  // Closed + self-contained (own trigger): show the "Add" button.
  if (!open && !hideTrigger) {
    return (
      // Primary to match the add trigger on the To-Do page itself (critique
      // #300) — treatment only, same agent-btn-sm size.
      <button onClick={handleOpen} className={buttonClasses({ variant: "primary", size: "sm" })} style={{ ["--foreground" as string]: "#FF6B4A", ["--background" as string]: "#fff", gap: 5 } as React.CSSProperties}>
        <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round">
          <path d="M12 4.5v15m7.5-7.5h-15" />
        </svg>
        {internalMode ? "Add internal to-do" : "Add to-do"}
      </button>
    );
  }

  const form = (
    <form
      onSubmit={handleSubmit}
      className={`${classFor(formVariant)} p-4 space-y-3 rounded-[12px]`}
      data-glass-id="todo-add-form"
      data-glass-label="To-Do · Add task form"
      data-glass-variant={formVariant}
    >
      {transactionAddress && (
        <p className="text-xs text-[color:var(--agent-info)] font-medium truncate">{transactionAddress}</p>
      )}
      <input
        ref={titleRef}
        type="text"
        placeholder="What needs to be done?"
        value={title}
        onChange={(e) => setTitle(e.target.value)}
        required
        className="w-full text-base text-[color:var(--agent-text-primary)] placeholder:text-[color:var(--agent-text-muted)] border-0 outline-none bg-transparent font-medium"
      />
      <textarea
        placeholder="Notes (optional)"
        value={notes}
        onChange={(e) => setNotes(e.target.value)}
        rows={2}
        className="w-full text-base text-[color:var(--agent-text-secondary)] placeholder:text-[color:var(--agent-text-muted)] border-0 outline-none bg-transparent resize-none"
      />
      {/* Attach to a property (To-Do page). A pre-set transactionId hides this. */}
      {showPicker && (
        <div style={{ borderTop: "0.5px solid var(--agent-border-subtle)", paddingTop: 10 }}>
          {pickedTx ? (
            <div style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13, flexWrap: "wrap" }}>
              <span style={{ color: "var(--agent-text-muted)" }}>Attached to</span>
              <span style={{ fontWeight: 600, color: "var(--agent-text-primary)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", maxWidth: "60%" }}>{pickedTx.propertyAddress}</span>
              <button type="button" onClick={() => { setPickedTx(null); setPropSearch(""); }} className="agent-link" style={{ fontSize: 11 }}>Change</button>
            </div>
          ) : (
            <div style={{ position: "relative" }}>
              <input
                type="text"
                placeholder="Attach to a property (optional)"
                value={propSearch}
                onChange={(e) => setPropSearch(e.target.value)}
                className="w-full text-sm text-[color:var(--agent-text-secondary)] placeholder:text-[color:var(--agent-text-muted)] border-0 outline-none bg-transparent"
              />
              {propMatches.length > 0 && (
                // Self-contained dropdown: an OPAQUE bordered, elevated box that
                // FLOATS over the fields below (absolute) instead of sitting in
                // flow and colliding with them — the canonical overlay behaviour.
                <div
                  style={{
                    padding: 4, overflow: "hidden",
                    background: "var(--agent-surface-elevated, #fff)",
                    border: "0.5px solid var(--agent-border-subtle)",
                    borderRadius: 10,
                    boxShadow: "0 1px 2px rgba(20,14,10,0.05), 0 8px 24px -10px rgba(20,14,10,0.22)",
                    position: "absolute", top: "calc(100% + 6px)", left: 0, right: 0, zIndex: 30,
                  }}
                >
                  <ScrollFade maxHeight={160} style={{ display: "flex", flexDirection: "column", gap: 2 }}>
                  {propMatches.map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      className="agent-hover-row"
                      style={{ textAlign: "left", padding: "7px 10px", borderRadius: 8, fontSize: 12.5, color: "var(--agent-text-primary)", background: "none", border: "none", cursor: "pointer", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}
                      onClick={() => { setPickedTx(f); setPropSearch(""); }}
                    >
                      {f.propertyAddress}
                    </button>
                  ))}
                  </ScrollFade>
                </div>
              )}
              {propSearch.trim() && propMatches.length === 0 && (
                <p style={{ margin: "4px 0 0", fontSize: 12, color: "var(--agent-text-muted)" }}>No matching files.</p>
              )}
            </div>
          )}
        </div>
      )}
      {showOwnership && (
        <div>
          <p className="text-xs text-[color:var(--agent-text-muted)] mb-1.5">Who&apos;s responsible?</p>
          <div className="arc-scope" style={{ ...OWNER_TOKENS, display: "inline-block" }}>
            <SegmentedControl
              label="Who's responsible?"
              value={owner}
              onValueChange={(v) => setOwner(v as typeof owner)}
              options={[{ value: "mine", label: "Mine" }, { value: "progressor", label: "Your progressor" }]}
            />
          </div>
        </div>
      )}
      {canReview && (
        <label style={{ display: "flex", alignItems: "center", gap: 8, cursor: "pointer" }}>
          <input
            type="checkbox"
            checked={isReview}
            onChange={(e) => setIsReview(e.target.checked)}
            style={{ width: 15, height: 15, accentColor: "var(--agent-coral-base, #FF6B4A)", cursor: "pointer" }}
          />
          <span className="text-xs text-[color:var(--agent-text-secondary)]">Mark as a review. We&apos;ll bring this file back on the date below.</span>
        </label>
      )}
      <div className="flex items-center gap-3 pt-1" style={{ borderTop: "0.5px solid var(--agent-border-subtle)" }}>
        <div>
          <DateField
            value={dueDate}
            min={todayStr()}
            onChange={(e) => { setDueDate(e.target.value); setDateError(""); }}
            className="text-base text-[color:var(--agent-text-secondary)] border-0 outline-none bg-transparent"
            wrapperStyle={{ display: "inline-block" }}
          />
          {dateError && <p className="text-xs text-[color:var(--agent-danger)] mt-0.5">{dateError}</p>}
        </div>
        <div className="flex-1" />
        <button type="button" onClick={handleCancel} className="agent-link agent-link-muted" style={{ fontSize: 11 }}>
          Cancel
        </button>
        <button type="submit" disabled={saving || !title.trim()} className={buttonClasses({ variant: "primary", size: "sm" })} style={{ ["--foreground" as string]: "#FF6B4A", ["--background" as string]: "#fff" } as React.CSSProperties}>
          {saving ? "Saving…" : "Add"}
        </button>
      </div>
    </form>
  );

  // Tab-row / parent-controlled (hideTrigger): animate open AND close with the
  // height collapse, so the form pushes content down on open and the page
  // tightens back up on save/cancel. The bottom gap lives inside the clip so it
  // collapses too (no stray space when closed).
  if (hideTrigger) {
    // paddingBottom only while open: a 0fr grid row doesn't reliably clip the
    // inner's padding when closed, which left ~32px of dead space above the
    // list on the To-Do / Internal tabs (and nowhere else), so those tabs sat
    // lower than Reviews / Outbound. Zero it when closed so all tabs line up.
    return (
      <AccordionBody open={open} innerStyle={{ paddingBottom: open ? 32 : 0 }}>
        {form}
      </AccordionBody>
    );
  }
  // Self-contained, open: the inline reveal.
  return <div className="agent-reveal-in">{form}</div>;
}
