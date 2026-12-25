"use client";

// Add / edit a recommended solicitor firm inside the Partners popup. Firms are
// shared and carry a pool of case handlers, so once a firm is chosen we load its
// existing handlers and let the agent pick one (no duplicate created) or add a
// new one if theirs isn't there. A brand-new firm, or one with no handlers yet,
// requires a handler so the firm is contactable. Edit mode locks the firm and
// prefills the fee. 2026-08-31.

import { useState, useRef, useEffect, useCallback } from "react";
import { NumericFormat } from "react-number-format";
import { AnchoredPanel } from "@/components/ui/Popover";
import { useVerticalEdgeFade } from "@/lib/agent/use-edge-fade";
import { titleCaseKeepAcronyms } from "@/lib/utils";
import { cleanPhone, formatUKPhone } from "@/lib/utils/address";
import { addRecommendedSolicitorWithContactAction, getSolicitorFirmHandlersAction } from "@/app/actions/solicitors";

import type { FeeVatTreatment } from "@prisma/client";

export type AddedSolicitor = { firmId: string; firmName: string; defaultReferralFeePence: number | null; defaultReferralFeeVat: FeeVatTreatment };
type AllFirm = { id: string; name: string };
type Handler = { id: string; name: string; phone: string | null; email: string | null };
type SelectedFirm = { id?: string; name: string };

const ACCENT = "59,130,246"; // blue — matches the solicitor card icon.
const NEW = "__new__";

import { field, ContactFields, Fee, Actions } from "@/components/agent/partners/InlineFields";

import { LabelInput } from "@/components/ui/LabelInput";
export function AddSolicitorForm({
  inline,simulate,
  allFirms,
  excludeFirmIds,
  initialFirm,
  initialFee,
  initialVat = "plus",
  isEdit = false,
  onAdded,
  onCancel,
}: {
  inline?:boolean;simulate?:()=>Promise<void>;
  allFirms: AllFirm[];
  excludeFirmIds: string[];
  initialFirm?: SelectedFirm;
  initialFee?: number | null;
  initialVat?: FeeVatTreatment;
  isEdit?: boolean;
  onAdded: (firm: AddedSolicitor) => void;
  onCancel?: () => void;
}) {
  const [query, setQuery] = useState("");
  const listFade = useVerticalEdgeFade(); // soft edge on the firm-search list (#292)
  const [showList, setShowList] = useState(false);
  const [firm, setFirm] = useState<SelectedFirm | null>(initialFirm ?? null);
  const [handlers, setHandlers] = useState<Handler[] | null>(null); // null = loading
  const [handlerChoice, setHandlerChoice] = useState<string>(NEW);
  const [cName, setCName] = useState("");
  const [cPhone, setCPhone] = useState("");
  const [cEmail, setCEmail] = useState("");
  const [feePence, setFeePence] = useState<number | null>(initialFee ?? null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const searchRef = useRef<HTMLDivElement>(null);
  const nameRef = useRef<HTMLInputElement>(null);

  // Load the firm's existing handlers whenever a known firm is chosen. A brand
  // new firm (no id) has none, so we go straight to the add-handler fields.
  const request=useRef(0);
  const loadHandlers = useCallback(async (f: SelectedFirm | null) => {
    const id=++request.current;
    if (!f) { setHandlers(null); return; }
    if (!f.id) { setHandlers([]); setHandlerChoice(NEW); return; }
    setHandlers(null);
    try {
      const rows = simulate ? [{id:"sample", name:"Sarah Jones",phone:"07700 900123",email:"sarah@example.com"}] : await getSolicitorFirmHandlersAction(f.id);
      if(id!==request.current)return;
      setHandlers(rows);
      setHandlerChoice(rows.length > 0 ? rows[0].id : NEW);
    } catch {
      if(id!==request.current)return;
      setHandlers([]);
      setHandlerChoice(NEW);
    }
  }, [simulate]);

  useEffect(() => { loadHandlers(firm); }, [firm, loadHandlers]);

  // Focus the new-handler name field when the add-new path is active.
  useEffect(() => {
    if (firm && handlerChoice === NEW && handlers !== null) nameRef.current?.focus();
  }, [firm, handlerChoice, handlers]);

  const excluded = new Set(excludeFirmIds);
  const filtered = allFirms.filter(
    (f) => !excluded.has(f.id) && f.name.toLowerCase().includes(query.trim().toLowerCase()),
  );

  function pickFirm(f: SelectedFirm) {
    setHandlers(null); setFirm(f);
    setQuery("");
    setShowList(false);
    setError("");
    setCName(""); setCPhone(""); setCEmail("");
  }

  async function confirm() {
    if (!firm) { setError("Choose or add a firm first."); return; }
    const addingNew = handlerChoice === NEW;
    if (addingNew && (!cName.trim() || !cPhone.trim() || !cEmail.trim())) {
      setError("Case handler name, phone and email are all required.");
      return;
    }
    setSaving(true);
    setError("");
    try {
      const result = simulate ? (await simulate(),{firmId:firm.id??crypto.randomUUID(),firmName:firm.name}) : await addRecommendedSolicitorWithContactAction({
        firmId: firm.id,
        firmName: firm.id ? undefined : firm.name,
        contactName: addingNew ? cName.trim() : undefined,
        contactPhone: addingNew ? cPhone.trim() : undefined,
        contactEmail: addingNew ? cEmail.trim() : undefined,
        referralFeePence: feePence,
        referralFeeVat: initialVat,
      });
      onAdded({ firmId: result.firmId, firmName: result.firmName, defaultReferralFeePence: feePence, defaultReferralFeeVat: initialVat });
    } catch {
      setError("Failed to save. Please try again.");
      setSaving(false);
    }
  }

  if(inline) return <form onSubmit={e=>{e.preventDefault();if(!saving&&firm&&handlers)void confirm()}}>
    <fieldset disabled={saving}>
    {firm ? <div className="partner-saved"><span>{firm.name}</span>{!isEdit&&<button type="button" className="partner-change" onClick={()=>{setFirm(null);setError("");setFeePence(null)}}>Change</button>}</div> :
    <div className="partner-search" onFocus={()=>setShowList(true)} onBlur={e=>{if(!e.currentTarget.contains(e.relatedTarget))setShowList(false)}} onKeyDown={e=>{if(e.key==="Escape")setShowList(false)}}>
    <LabelInput {...field} type="text" autoComplete="off" label="Search or add a solicitor firm" value={query} onChange={e=>{setQuery(e.target.value);setShowList(true)}}/>
    {showList&&<div className="partner-options" onMouseDown={event=>event.preventDefault()}>
    {filtered.slice(0,12).map(f=><button key={f.id} type="button" onClick={()=>pickFirm(f)}>{f.name}</button>)}
    {query.trim()&&!allFirms.some(f=>f.name.toLowerCase()===query.trim().toLowerCase())&&<button type="button" onClick={()=>pickFirm({name:titleCaseKeepAcronyms(query.trim())})}>Add “{query.trim()}”</button>}
    {!filtered.length&&query.trim()&&allFirms.some(f=>f.name.toLowerCase()===query.trim().toLowerCase())&&<small>Already added</small>}
    </div>}</div>}
    {firm&&(!handlers?<span role="status">Finding case handlers…</span>:<div className="partner-details">
    {!!handlers.length&&<div className="partner-options" role="group" aria-label="Case handler">{handlers.map(h=><button key={h.id} type="button" aria-pressed={handlerChoice===h.id} onClick={()=>setHandlerChoice(h.id)}>{h.name}</button>)}<button type="button" aria-pressed={handlerChoice===NEW} onClick={()=>setHandlerChoice(NEW)}>Add a case handler</button></div>}
    {handlerChoice===NEW&&<ContactFields handler name={cName} phone={cPhone} email={cEmail} setName={setCName} setPhone={setCPhone} setEmail={setCEmail}/>}
    <Fee value={feePence} set={setFeePence}/>
    </div>)}
    {(firm||onCancel)&&<Actions busy={saving} disabled={!firm||!handlers||(handlerChoice===NEW&&(!cName.trim()||!cPhone.trim()||!cEmail.trim()))} label={isEdit?"Save changes":"Save firm"} cancel={onCancel} error={error}/>}
    </fieldset></form>
  const labelStyle: React.CSSProperties = {
    display: "block", fontSize: 13, fontWeight: 600, color: "var(--agent-text-primary)", marginBottom: 6,
  };
  const sectionLabelStyle: React.CSSProperties = {
    margin: 0, fontSize: 11, fontWeight: 700, letterSpacing: "0.05em",
    textTransform: "uppercase", color: "var(--agent-text-muted)",
  };

  const locked = !firm; // the block below fades until a firm is set.
  const hasHandlers = (handlers?.length ?? 0) > 0;

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      {/* Firm select / create (locked in edit mode) */}
      <div ref={searchRef} style={{ position: "relative" }}>
        <label style={labelStyle}>Solicitor firm <span style={{ color: "var(--agent-coral-deep)" }}>*</span></label>
        {firm ? (
          <div style={{
            display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10,
            padding: "10px 12px", borderRadius: 9,
            border: `1px solid rgba(${ACCENT},0.30)`, background: `rgba(${ACCENT},0.06)`,
          }}>
            <span style={{ fontSize: 13, fontWeight: 600, color: "var(--agent-text-primary)" }}>{firm.name}</span>
            {!isEdit && (
              <button
                type="button"
                onClick={() => { setFirm(null); setHandlers(null); }}
                className="pf-change"
              >
                Change
              </button>
            )}
          </div>
        ) : (
          <>
            <input
              type="text"
              value={query}
              onChange={(e) => { setQuery(e.target.value); setShowList(true); }}
              onClick={() => setShowList(true)}
              placeholder="Search or add a solicitor firm…"
              autoFocus
              className="pf-input"
            />
            <AnchoredPanel
              anchorRef={searchRef}
              open={showList && (query.length > 0 || filtered.length > 0)}
              onClose={() => setShowList(false)}
              matchWidth
              bare
              placement="bottom-start"
            >
              <div ref={listFade.ref} onScroll={listFade.onScroll} style={{ maxHeight: 220, overflowY: "auto", maskImage: listFade.mask, WebkitMaskImage: listFade.mask }}>
                {filtered.map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onMouseDown={() => pickFirm({ id: f.id, name: f.name })}
                    className="ui-pop-pick"
                  >
                    {f.name}
                  </button>
                ))}
                {query.trim() && !allFirms.some((f) => f.name.toLowerCase() === query.trim().toLowerCase()) && (
                  <button
                    type="button"
                    onMouseDown={() => pickFirm({ name: query.trim() })}
                    className="ui-pop-pick ui-pop-pick-add"
                  >
                    + Add &ldquo;{query.trim()}&rdquo; as a new firm
                  </button>
                )}
              </div>
            </AnchoredPanel>
          </>
        )}
      </div>

      {/* Case handler + fee — faded until a firm is chosen */}
      <div
        aria-hidden={locked}
        style={{
          display: "flex", flexDirection: "column", gap: 16,
          opacity: locked ? 0.4 : 1,
          pointerEvents: locked ? "none" : "auto",
          transition: "opacity 220ms ease",
        }}
      >
        <div style={{ borderTop: "0.5px solid var(--agent-border-default)", paddingTop: 16, display: "flex", flexDirection: "column", gap: 12 }}>
          <p style={sectionLabelStyle}>Case handler</p>

          {firm && handlers === null && (
            <p style={{ margin: 0, fontSize: 12.5, color: "var(--agent-text-muted)" }}>Loading handlers…</p>
          )}

          {/* Existing handlers to pick from (shared firm) */}
          {hasHandlers && handlers && (
            <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
              {handlers.map((h) => {
                const on = handlerChoice === h.id;
                return (
                  <button
                    key={h.id}
                    type="button"
                    onClick={() => setHandlerChoice(h.id)}
                    style={{
                      display: "flex", alignItems: "center", gap: 10, textAlign: "left", width: "100%",
                      padding: "9px 12px", borderRadius: 9, cursor: "pointer",
                      background: on ? `rgba(${ACCENT},0.08)` : "var(--agent-surface-glass)",
                      border: `1px solid ${on ? `rgba(${ACCENT},0.45)` : "var(--agent-border-default)"}`,
                      transition: "border-color 120ms ease, background 120ms ease",
                    }}
                  >
                    <span style={{ width: 15, height: 15, borderRadius: "50%", flexShrink: 0, border: `1.5px solid ${on ? `rgb(${ACCENT})` : "var(--agent-border-strong, rgba(15,23,42,0.25))"}`, display: "flex", alignItems: "center", justifyContent: "center" }}>
                      {on && <span style={{ width: 7, height: 7, borderRadius: "50%", background: `rgb(${ACCENT})` }} />}
                    </span>
                    <span style={{ minWidth: 0 }}>
                      <span style={{ display: "block", fontSize: 13, fontWeight: 600, color: "var(--agent-text-primary)" }}>{h.name}</span>
                      {(h.phone || h.email) && (
                        <span style={{ display: "block", fontSize: 11.5, color: "var(--agent-text-muted)" }}>{[h.phone, h.email].filter(Boolean).join(" · ")}</span>
                      )}
                    </span>
                  </button>
                );
              })}
              <button
                type="button"
                onClick={() => setHandlerChoice(NEW)}
                style={{
                  alignSelf: "flex-start", fontSize: 12.5, fontWeight: 600,
                  color: handlerChoice === NEW ? `rgb(${ACCENT})` : "var(--agent-text-muted)",
                  background: "none", border: "none", cursor: "pointer", padding: "2px 0",
                }}
              >
                + Add a new handler
              </button>
            </div>
          )}

          {/* New-handler fields (forced when the firm has no handlers) */}
          {firm && handlers !== null && handlerChoice === NEW && (
            <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              {!hasHandlers && (
                <p style={{ margin: 0, fontSize: 12, color: "var(--agent-text-muted)" }}>This firm has no case handlers yet. Add one so we can reach them.</p>
              )}
              <div>
                <label style={labelStyle}>Name <span style={{ color: "var(--agent-coral-deep)" }}>*</span></label>
                <input ref={nameRef} type="text" value={cName} onChange={(e) => setCName(e.target.value)} onBlur={(e) => { if (e.target.value.trim()) setCName(titleCaseKeepAcronyms(e.target.value)); }} placeholder="e.g. Sarah Jones" className="pf-input" />
              </div>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
                <div>
                  <label style={labelStyle}>Phone <span style={{ color: "var(--agent-coral-deep)" }}>*</span></label>
                  <input type="tel" value={cPhone} onChange={(e) => setCPhone(cleanPhone(e.target.value))} onBlur={(e) => { if (e.target.value.trim()) setCPhone(formatUKPhone(e.target.value)); }} maxLength={20} placeholder="01234 567890" className="pf-input" />
                </div>
                <div>
                  <label style={labelStyle}>Email <span style={{ color: "var(--agent-coral-deep)" }}>*</span></label>
                  <input type="email" value={cEmail} onChange={(e) => setCEmail(e.target.value)} onBlur={(e) => { if (e.target.value.trim()) setCEmail(e.target.value.trim().toLowerCase()); }} maxLength={100} placeholder="sarah@firm.co.uk" className="pf-input" />
                </div>
              </div>
            </div>
          )}
        </div>

        <div style={{ borderTop: "0.5px solid var(--agent-border-default)", paddingTop: 16, display: "flex", alignItems: "center", gap: 10 }}>
          <label style={{ ...labelStyle, margin: 0, flexShrink: 0 }}>Default referral fee</label>
          <NumericFormat
            value={feePence != null ? feePence / 100 : ""}
            onValueChange={({ floatValue }) => setFeePence(floatValue != null ? Math.round(floatValue * 100) : null)}
            prefix="£"
            thousandSeparator=","
            decimalScale={2}
            allowNegative={false}
            inputMode="decimal"
            placeholder="£250"
            className="pf-input" style={{ width: 120 }}
          />
          <span style={{ fontSize: 11, color: "var(--agent-text-muted)" }}>(optional)</span>
        </div>
      </div>

      {error && <p style={{ margin: 0, fontSize: 12, color: "var(--agent-danger, #dc2626)" }}>{error}</p>}

      {/* Actions — ghost Cancel + auto-width primary, right-aligned. */}
      <div style={{ display: "flex", alignItems: "center", justifyContent: "flex-end", gap: 10, paddingTop: 2 }}>
        <button
          type="button"
          onClick={onCancel}
          className="agent-btn agent-btn-ghost agent-btn-md"
        >
          Cancel
        </button>
        <button
          type="button"
          onClick={confirm}
          disabled={saving || !firm}
          className="agent-btn agent-btn-color-primary agent-btn-md"
          style={{ opacity: !firm ? 0.5 : 1 }}
        >
          {saving ? "Saving…" : isEdit ? "Save changes" : "Add firm"}
        </button>
      </div>

      <style>{`
        .pf-input{width:100%;box-sizing:border-box;padding:10px 12px;font-size:13.5px;border-radius:10px;outline:none;font-family:inherit;color:var(--agent-text-primary);background:var(--agent-surface-elevated);border:1px solid var(--agent-border-default);transition:border-color 140ms ease}
        .pf-input::placeholder{color:var(--agent-text-muted)}
        .pf-input:hover{border-color:var(--agent-coral-deep)}
        .pf-input:focus{border-color:#C0381C}
        .pf-change{background:none;border:none;padding:0;cursor:pointer;font-size:13px;font-weight:600;color:var(--agent-coral-deep);text-decoration:none;transition:color 140ms ease}
        .pf-change:hover{color:#C0381C}
      `}</style>
    </div>
  );
}
