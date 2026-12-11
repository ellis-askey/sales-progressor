"use client";

// Inline "add a solicitor" pop-up, opened from the log-a-chase drawer's "Who with"
// when a side has no solicitor on file yet. Reuses the standard SolicitorPicker
// (search an existing firm + handler, or create a new one) and saves it to the
// file as that side's solicitor via saveSolicitorsAction — so the user never
// leaves the page, and the new solicitor drops straight into the pills. The file's
// solicitor invariant requires a named case handler, so Save stays disabled until
// both a firm and a handler are chosen. See the enquiries round-4 drawer changes.

import { useShellFeedback } from "@/components/layout/futureglass/shell-feedback";
import { useState } from "react";
import { X } from "@/components/icons/ph";
import { SolicitorPicker, type SolicitorSelection } from "@/components/solicitors/SolicitorPicker";
import { GlassDrawer } from "@/components/ui/GlassDrawer";
import { saveSolicitorsAction } from "@/app/actions/transactions";
import type { EnquiryParty } from "@/lib/services/enquiries";

export function AddSolicitorModal({
  transactionId,
  side,
  onAdded,
  onClose,
  glass = false,
  initialSelection,
  editorLabel,
  onDetailsSaved,
  completionWorkflow,
  fixtureSelection,
}: {
  transactionId: string;
  side: "vendor" | "purchaser";
  onAdded: (party: EnquiryParty) => void;
  onClose: () => void;
  // Forward GlassDrawer surface (critique #271). Defaults off so production is
  // byte-for-byte unchanged; the drawers-compare workspace passes it true.
  glass?: boolean;
  initialSelection?: SolicitorSelection;
  editorLabel?: string;
  onDetailsSaved?: () => void;
  completionWorkflow?: boolean;
  fixtureSelection?: SolicitorSelection;
}) {
  const feedback = useShellFeedback();
  const [draft, setDraft] = useState<SolicitorSelection | null>(initialSelection ?? null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [closing, setClosing] = useState(false);
  const sideLabel = side === "vendor" ? "seller's" : "buyer's";

  function requestClose() {
    if (saving || closing) return;
    setClosing(true);
    setTimeout(onClose, 180);
  }

  async function commit(sel: SolicitorSelection) {
    if (saving) return;
    if (!sel.firmId || !sel.contactId) {
      setError("Add a case handler (name plus email or phone) to save this solicitor.");
      return;
    }
    setSaving(true);
    setError(null);
    const operation = completionWorkflow ? feedback.publish({ title: "Saving solicitor" }) : undefined;
    try {
      if (!fixtureSelection) await saveSolicitorsAction(
        transactionId,
        side === "vendor"
          ? { vendorSolicitorFirmId: sel.firmId, vendorSolicitorContactId: sel.contactId }
          : { purchaserSolicitorFirmId: sel.firmId, purchaserSolicitorContactId: sel.contactId },
      );
      operation?.succeed(initialSelection?.firmId ? "Solicitor assignment saved" : "Solicitor added");
      onAdded({ id: side === "vendor" ? "vsol" : "psol", label: sel.firmName, side, kind: "solicitor" });
      setClosing(true);
      setTimeout(onClose, 180);
    } catch (e) {
      operation?.fail("Could not save solicitor", "Review the details and try again.");
      setError(e instanceof Error ? e.message : "Couldn't save. Try again.");
      setSaving(false);
    }
  }

  // Shared body + footer, lifted so the legacy popup shell and the forward
  // GlassDrawer render identical nodes (critique #271). Default path unchanged.
  const addBody = (
    <>
      {fixtureSelection ? <button type="button" className="hw-quiet" onClick={() => setDraft(fixtureSelection)}>Select {fixtureSelection.firmName}</button> : <SolicitorPicker
        label=""
        value={draft}
        onChange={setDraft}
        {...(editorLabel ? { transactionId, onDetailsSaved, hideAssistant: true } : {})}
        // A brand-new firm+handler created via the picker's own modal → commit
        // straight away once it carries a handler; otherwise let them finish here.
        onFirmCreated={(sel) => { if (sel.contactId) commit(sel); }}
      />}

      {error && <p className="enq-addsol-err">{error}</p>}
    </>
  );

  const addFooter = (
    <>
      <button type="button" className="enq-btn enq-btn-flip" disabled={saving} onClick={requestClose}>Cancel</button>
      <button
        type="button"
        className="enq-btn enq-btn-primary2"
        disabled={saving || !draft?.firmId || !draft?.contactId || (editorLabel && draft.firmId === initialSelection?.firmId && draft.contactId === initialSelection?.contactId ? true : false)}
        onClick={() => draft && commit(draft)}
      >
        {saving ? "Saving…" : editorLabel && initialSelection ? "Save assignment" : "Add solicitor"}
      </button>
    </>
  );

  if (glass) {
    return (
      <GlassDrawer
        open={!closing}
        mode="modal"
        showOverlayFeedback={completionWorkflow}
        title={editorLabel ?? `Add the ${sideLabel} solicitor`}
        subtitle={editorLabel ? "Saved to the property file" : "Saved to the file too"}
        onClose={requestClose}
        dismissOnBackdrop={!saving}
        footer={<div className="enq-calllog-actions" style={{ width: "100%" }}>{addFooter}</div>}
      >
        {addBody}
      </GlassDrawer>
    );
  }

  return (
    <div className={`enq-addsol-overlay${closing ? " is-closing" : ""}`} role="presentation" onClick={requestClose}>
      <div
        className={`enq-addsol${closing ? " is-closing" : ""}`}
        role="dialog"
        aria-modal="true"
        aria-label={`Add the ${sideLabel} solicitor`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="enq-sheet-head">
          <div className="enq-sheet-headtext">
            <span className="enq-sheet-title">Add the {sideLabel} solicitor</span>
            <span className="enq-sheet-subtitle">Saved to the file too</span>
          </div>
          <button type="button" className="enq-sheet-x" aria-label="Close" onClick={requestClose}><X size={16} /></button>
        </div>

        {addBody}

        <div className="enq-calllog-actions">
          {addFooter}
        </div>
      </div>
    </div>
  );
}
