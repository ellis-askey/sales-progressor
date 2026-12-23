"use client";

// Log-a-chase sheet for the enquiries triage page. Captures who the chase was
// with (the file's real parties — solicitor firms + each buyer/seller, titles
// stripped), the outcome (calls), and a note — then hands it back to the parent,
// which records the chase + mirrors it onto the file's activity feed.
//
// One component, two presentations: a centred popup over the row on desktop, and
// a drawer that slides up from the bottom on mobile / tablet (tapping the blurred
// backdrop, Cancel, or Esc slides it back down). Used for phone always, and for
// email when the agent's mailbox ingest isn't connected. See critique #19a / #5 /
// #6 and the round-2 drawer changes.

import { useEffect, useState } from "react";
import { useAutoAnimate } from "@formkit/auto-animate/react";
import { Phone, EnvelopeSimple, Plus, X } from "@/components/icons/ph";
import type { EnquiryCallOutcome } from "@/app/actions/enquiries";
import type { EnquiryParty } from "@/lib/services/enquiries";
import { AddSolicitorModal } from "@/components/enquiries/AddSolicitorModal";
import { GlassDrawer } from "@/components/ui/GlassDrawer";

function roleLabel(p: EnquiryParty): string {
  if (p.kind === "solicitor") return p.side === "vendor" ? "Seller's solicitor" : "Buyer's solicitor";
  return p.side === "vendor" ? "Seller" : "Buyer";
}

const PARTY_ORDER: Record<string, number> = { "solicitor:vendor": 0, "client:vendor": 1, "solicitor:buyer": 2, "client:buyer": 3 };
function partySort(a: EnquiryParty, b: EnquiryParty): number {
  return (PARTY_ORDER[`${a.kind}:${a.side}`] ?? 9) - (PARTY_ORDER[`${b.kind}:${b.side}`] ?? 9);
}

export function EnquiryLogSheet({
  mode,
  transactionId,
  address,
  parties,
  defaultPartyId,
  busy,
  onSubmit,
  onClose,
  glass = false,
}: {
  mode: "phone" | "email";
  transactionId: string;
  address: string;
  parties: EnquiryParty[];
  defaultPartyId: string;
  busy: boolean;
  // audit 8.3: returns the save result so the sheet can stay OPEN (keeping the typed
  // note) until the server confirms, and surface a retryable error on failure.
  onSubmit: (d: { outcome?: EnquiryCallOutcome; note?: string; partyLabel: string; contactId?: string }) => Promise<{ ok: boolean; error?: string }>;
  onClose: () => void;
  // Forward GlassDrawer surface (critique #271). Defaults off so production is
  // byte-for-byte unchanged; the drawers-compare workspace passes it true.
  glass?: boolean;
}) {
  // Local so a solicitor added inline drops straight into the pills.
  const [partyList, setPartyList] = useState<EnquiryParty[]>(parties);
  const [partyId, setPartyId] = useState(() =>
    partyList.some((p) => p.id === defaultPartyId) ? defaultPartyId : partyList[0]?.id ?? "",
  );
  const [outcome, setOutcome] = useState<EnquiryCallOutcome>("spoke");
  const [note, setNote] = useState("");
  const [closing, setClosing] = useState(false);
  // audit 8.3: in-flight + error are LOCAL so the sheet survives a failed save with
  // its note intact (the parent's transition closes the row, not the sheet).
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  // Which missing side's "add solicitor" pop-up is open.
  const [addSide, setAddSide] = useState<"vendor" | "purchaser" | null>(null);
  const [segRef] = useAutoAnimate<HTMLDivElement>();
  const isPhone = mode === "phone";
  const selected = partyList.find((p) => p.id === partyId) ?? partyList[0] ?? null;
  const hasVendorSol = partyList.some((p) => p.id === "vsol");
  const hasBuyerSol = partyList.some((p) => p.id === "psol");

  function onSolicitorAdded(party: EnquiryParty) {
    setPartyList((prev) => [...prev.filter((p) => p.id !== party.id), party].sort(partySort));
    setPartyId(party.id);
    setAddSide(null);
  }

  // Play the exit (slide-down on mobile / fade on desktop) before unmounting.
  function requestClose() {
    if (closing) return;
    setClosing(true);
    setTimeout(onClose, 220);
  }

  useEffect(() => {
    const h = (e: KeyboardEvent) => { if (e.key === "Escape") requestClose(); };
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function submit() {
    if (!selected || saving) return;
    setSaving(true);
    setErr(null);
    try {
      const res = await onSubmit({ outcome: isPhone ? outcome : undefined, note: note.trim() || undefined, partyLabel: selected.label, contactId: selected.contactId });
      // audit 8.3: only close once the save is confirmed. On failure keep the sheet
      // (and the typed note) and show a retryable error, no em dash.
      if (res.ok) requestClose();
      else setErr(res.error ?? "That didn't save. Your note is still here. Try again.");
    } catch {
      setErr("That didn't save. Your note is still here. Try again.");
    } finally {
      setSaving(false);
    }
  }

  // Shared body + footer, lifted so the legacy sheet shell and the forward
  // GlassDrawer render identical nodes (critique #271). The address line that
  // sat under the legacy header moves into the body. Default path unchanged.
  const sheetBody = (
    <>
      <p className="enq-sheet-addr" data-sensitive="true">{address}</p>

      <div className="enq-calllog-field">
        <span className="enq-calllog-lbl">Who with</span>
        <div className="enq-seg" ref={segRef}>
          {partyList.map((p) => (
            <button key={p.id} type="button" className={partyId === p.id ? "on" : ""} onClick={() => setPartyId(p.id)} title={roleLabel(p)}>
              {p.label}
            </button>
          ))}
          {/* A side with no solicitor on file yet gets an add affordance instead
              of a dead end — opens the picker over the sheet, saves to the file,
              and drops the new solicitor straight in here (selected). */}
          {!hasVendorSol && (
            <button key="add-vsol" type="button" className="enq-seg-add" onClick={() => setAddSide("vendor")}>
              <Plus size={12} weight="bold" /> Add seller&apos;s solicitor
            </button>
          )}
          {!hasBuyerSol && (
            <button key="add-psol" type="button" className="enq-seg-add" onClick={() => setAddSide("purchaser")}>
              <Plus size={12} weight="bold" /> Add buyer&apos;s solicitor
            </button>
          )}
        </div>
      </div>

      {isPhone && (
        <div className="enq-calllog-field">
          <span className="enq-calllog-lbl">Outcome</span>
          <div className="enq-seg">
            <button type="button" className={outcome === "spoke" ? "on" : ""} onClick={() => setOutcome("spoke")}>Spoke</button>
            <button type="button" className={outcome === "voicemail" ? "on" : ""} onClick={() => setOutcome("voicemail")}>Voicemail</button>
            <button type="button" className={outcome === "no_answer" ? "on" : ""} onClick={() => setOutcome("no_answer")}>No answer</button>
          </div>
        </div>
      )}

      <textarea
        className="enq-calllog-note"
        value={note}
        onChange={(e) => setNote(e.target.value)}
        placeholder={isPhone ? "What was discussed? (optional)" : "What did you send? (optional)"}
        rows={3}
      />
    </>
  );

  const sheetActions = (
    <>
      {err && <span className="enq-sheet-err" role="alert">{err}</span>}
      <button type="button" className="enq-btn enq-btn-flip" disabled={busy || saving} onClick={requestClose}>Cancel</button>
      <button type="button" className="enq-btn enq-btn-primary2" disabled={busy || saving || !selected} onClick={submit}>
        {isPhone ? <Phone size={13} weight="fill" /> : <EnvelopeSimple size={13} weight="fill" />}
        {saving ? " Saving…" : isPhone ? " Log call" : " Log email"}
      </button>
    </>
  );

  // The nested "add a solicitor" pop-up follows the sheet onto the glass surface
  // so the compare preview is coherent (it owns its own glass branch).
  const addSolicitorNode = addSide && (
    <AddSolicitorModal
      transactionId={transactionId}
      side={addSide}
      onAdded={onSolicitorAdded}
      onClose={() => setAddSide(null)}
      glass={glass}
    />
  );

  if (glass) {
    return (
      <>
        <GlassDrawer
          open={!closing}
          mode="modal"
          title={isPhone ? "Log a call" : "Log an email"}
          subtitle="Saved to this file's activity log too"
          onClose={requestClose}
          dismissOnBackdrop={!busy}
          footer={<div className="enq-calllog-actions" style={{ width: "100%" }}>{sheetActions}</div>}
        >
          {sheetBody}
        </GlassDrawer>
        {addSolicitorNode}
      </>
    );
  }

  return (
    <div
      className={`enq-sheet-overlay${closing ? " is-closing" : ""}`}
      role="presentation"
      onClick={requestClose}
    >
      <div
        className={`enq-sheet${closing ? " is-closing" : ""}`}
        role="dialog"
        aria-modal="true"
        aria-label={isPhone ? "Log a call" : "Log an email"}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="enq-sheet-grip" aria-hidden />
        <div className="enq-sheet-head">
          <div className="enq-sheet-headtext">
            <span className="enq-sheet-title">{isPhone ? "Log a call" : "Log an email"}</span>
            <span className="enq-sheet-subtitle">Saved to this file&apos;s activity log too</span>
          </div>
          <button type="button" className="enq-sheet-x" aria-label="Close" onClick={requestClose}><X size={16} /></button>
        </div>
        {sheetBody}

        <div className="enq-calllog-actions">
          {sheetActions}
        </div>
      </div>

      {addSolicitorNode}
    </div>
  );
}
