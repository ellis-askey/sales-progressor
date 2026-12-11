"use client";

import { useState, useRef, useEffect, useCallback } from "react";
import type { CSSProperties } from "react";
import { AddFirmModal } from "./AddFirmModal";
import { AnchoredPanel } from "@/components/ui/Popover";
import { SearchField } from "@/components/arc/search-field/search-field";
import "@/components/arc/cookie-consent/scope.css";
import { titleCaseKeepAcronyms, normalizePhone, validateHandlerContact } from "@/lib/utils";

type Firm = { id: string; name: string };
type Handler = { id: string; name: string; phone: string | null; email: string | null; secondaryEmail?: string | null; ccEditable?: boolean };

export type SolicitorSelection = {
  firmId: string;
  firmName: string;
  contactId: string | null;
  contactName: string | null;
  phone: string | null;
  email: string | null;
  secondaryEmail?: string | null;
  // False when the solicitor has set their own CC (gospel) — the agent can't
  // override it, so the picker shows it read-only. Undefined/true = agency-editable.
  ccEditable?: boolean;
  // Set when a memo turned up a solicitor we could NOT auto-save because the
  // direct line or email was missing. The firm is resolved (firmId is real) but
  // no handler exists yet — the picker shows an inline "finish adding" prompt
  // pre-filled with what the memo gave us, and only creates the handler once
  // the missing detail is filled in and the user clicks Add. Nothing incomplete
  // is ever written to the shared solicitor record.
  pendingHandler?: { name: string; phone: string; email: string } | null;
};

type Props = {
  label: string;
  value: SolicitorSelection | null;
  onChange: (v: SolicitorSelection | null) => void;
  // Fired ONLY when the user creates a brand-new firm via AddFirmModal.
  // Parent uses this to commit the selection immediately (no second
  // "Save" click on the outer card needed). For ordinary picks, only
  // onChange fires.
  onFirmCreated?: (v: SolicitorSelection) => void;
  onDetailsSaved?: () => void;
  // The file id, so internal staff can set the assistant CC on outsourced files
  // (the server keys the override to the file's outsourcing agency).
  transactionId?: string;
  // When the parent renders its own label + Clear (the add-sale SolicitorSection
  // puts Clear up on the field's label row), suppress this picker's own header row
  // so there's no empty row and no duplicate Clear.
  hideHeader?: boolean;
  // Raise the typeahead panels' stacking context when this picker lives inside an
  // escalated modal (e.g. the Relist window at z 1500) so results aren't hidden
  // behind it. Defaults to the AnchoredPanel baseline (1400).
  panelZIndex?: number;
  // Hide the "assistant email" row — it's a mailing-only setting on the shared
  // handler, irrelevant where the picker only captures a reference (e.g. the
  // chain-node solicitor note).
  hideAssistant?: boolean;
};

export function SolicitorPicker({ label, value, onChange, onFirmCreated, onDetailsSaved, transactionId, hideHeader, panelZIndex, hideAssistant }: Props) {
  const [query, setQuery] = useState(value?.firmName ?? "");
  const [firms, setFirms] = useState<Firm[]>([]);
  const [showDropdown, setShowDropdown] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [handlers, setHandlers] = useState<Handler[]>([]);
  const [loadingHandlers, setLoadingHandlers] = useState(false);
  const [showModal, setShowModal] = useState(false);
  const [modalPrefill, setModalPrefill] = useState("");
  // When true, the firm field in the modal is locked — we're adding a
  // case handler to a firm that's already selected. Reset to false on
  // every modal open so the "+ Add as new firm" path stays unaffected.
  const [modalLockFirm, setModalLockFirm] = useState(false);
  const [inputBlurred, setInputBlurred] = useState(false);
  // Handler dropdown — custom open state so we render a styled menu like the
  // firm picker (rather than a native select). Both panels ride AnchoredPanel.
  const [handlerOpen, setHandlerOpen] = useState(false);
  const handlerTriggerRef = useRef<HTMLButtonElement>(null);
  const debounce = useRef<ReturnType<typeof setTimeout> | null>(null);
  const wrapperRef = useRef<HTMLDivElement>(null);

  // Sync query text when firm is set externally (e.g. memo auto-fill)
  useEffect(() => {
    setQuery(value?.firmName ?? "");
  }, [value?.firmId]);

  // Load handlers whenever the selected firm changes
  useEffect(() => {
    if (!value?.firmId) { setHandlers([]); return; }
    setLoadingHandlers(true);
    // Pass the file's transactionId so internal staff / a progression business get
    // the sale-agency's corrected details resolved (agency users use their own).
    fetch(`/api/solicitor-firms/${value.firmId}/handlers${transactionId ? `?transactionId=${encodeURIComponent(transactionId)}` : ""}`, { cache: "no-store" })
      .then(r => r.ok ? r.json() : [])
      .then(data => setHandlers(Array.isArray(data) ? data : []))
      .catch(() => setHandlers([]))
      .finally(() => setLoadingHandlers(false));
  }, [value?.firmId]);

  const doSearch = useCallback((q: string) => {
    if (debounce.current) clearTimeout(debounce.current);
    debounce.current = setTimeout(async () => {
      try {
        const res = await fetch(`/api/solicitor-firms?q=${encodeURIComponent(q)}`, {
          cache: "no-store",
        });
        if (!res.ok) {
          const err = await res.json().catch(() => ({}));
          setSearchError(err.error ?? `Search error ${res.status}`);
          setFirms([]);
          return;
        }
        setSearchError(null);
        setFirms(await res.json());
      } catch {
        setSearchError("Search failed. Check your connection");
        setFirms([]);
      }
    }, 200);
  }, []);

  function handleQueryChange(q: string) {
    setQuery(q);
    setShowDropdown(true);
    if (value) onChange(null);
    if (q.trim()) doSearch(q);
    else { setFirms([]); setSearchError(null); }
  }

  function selectFirm(firm: Firm) {
    setQuery(firm.name);
    setShowDropdown(false);
    setInputBlurred(false);
    onChange({ firmId: firm.id, firmName: firm.name, contactId: null, contactName: null, phone: null, email: null });
  }

  function selectHandler(h: Handler) {
    if (!value) return;
    onChange({ ...value, contactId: h.id, contactName: h.name, phone: h.phone, email: h.email, secondaryEmail: h.secondaryEmail ?? null, ccEditable: h.ccEditable ?? true, pendingHandler: null });
  }

  // A solicitor the memo turned up without a full name/phone/email. Held
  // pending so nothing incomplete is written; completed inline here, then
  // created for real. The name may be EMPTY (a memo "Client Care" block gives
  // the firm and generic contact details but no individual) — the handler
  // must be a named person (founder decision 2026-09-18), so the prompt
  // collects the name too when it's missing.
  const [pendName, setPendName] = useState("");
  const [pendPhone, setPendPhone] = useState("");
  const [pendEmail, setPendEmail] = useState("");
  const [pendError, setPendError] = useState<string | null>(null);
  const [pendSaving, setPendSaving] = useState(false);
  useEffect(() => {
    setPendName(value?.pendingHandler?.name ?? "");
    setPendPhone(value?.pendingHandler?.phone ?? "");
    setPendEmail(value?.pendingHandler?.email ?? "");
    setPendError(null);
  }, [value?.pendingHandler?.name, value?.firmId]);

  async function addPendingHandler() {
    if (!value?.firmId || !value.pendingHandler) return;
    const name = pendName.trim();
    if (!name) { setPendError("Add the case handler's name."); return; }
    const phone = pendPhone.trim() ? normalizePhone(pendPhone) : "";
    const email = pendEmail.trim().toLowerCase();
    const invalid = validateHandlerContact(phone, email);
    if (invalid) { setPendError(invalid); return; }
    setPendSaving(true);
    setPendError(null);
    try {
      const res = await fetch(`/api/solicitor-firms/${value.firmId}/handlers`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: pendName.trim(), phone, email }),
      });
      if (!res.ok) {
        const j = await res.json().catch(() => null);
        setPendError(j?.error ?? "Couldn't add. Try again.");
        return;
      }
      const h: Handler = await res.json();
      setHandlers((hs) => [...hs, h]);
      onChange({ ...value, contactId: h.id, contactName: h.name, phone: h.phone, email: h.email, secondaryEmail: h.secondaryEmail ?? null, ccEditable: h.ccEditable ?? true, pendingHandler: null });
    } finally {
      setPendSaving(false);
    }
  }

  // Assistant/secretary email — edited inline for the selected handler and
  // saved straight to that handler (reused across every file they're on).
  const [assistantDraft, setAssistantDraft] = useState("");
  const [assistantSaving, setAssistantSaving] = useState(false);
  const [assistantSaved, setAssistantSaved] = useState(false);
  const [assistantError, setAssistantError] = useState<string | null>(null);
  useEffect(() => {
    setAssistantDraft(value?.secondaryEmail ?? "");
    setAssistantSaved(false);
    setAssistantError(null);
  }, [value?.contactId]);
  const assistantDirty = (value?.secondaryEmail ?? "") !== assistantDraft.trim().toLowerCase();

  async function saveAssistant() {
    if (!value?.contactId) return;
    const trimmed = assistantDraft.trim().toLowerCase();
    if (trimmed && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) {
      setAssistantError("That email address doesn't look right");
      return;
    }
    setAssistantSaving(true);
    setAssistantError(null);
    try {
      const res = await fetch(`/api/solicitor-handlers/${value.contactId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ secondaryEmail: trimmed, transactionId }),
      });
      if (!res.ok) {
        const j = await res.json().catch(() => null);
        setAssistantError(j?.error ?? "Couldn't save. Try again.");
        return;
      }
      const updated: Handler = await res.json();
      onChange({ ...value, secondaryEmail: updated.secondaryEmail ?? null });
      setHandlers((hs) => hs.map((h) => (h.id === updated.id ? { ...h, secondaryEmail: updated.secondaryEmail ?? null } : h)));
      setAssistantSaved(true);
      setTimeout(() => setAssistantSaved(false), 1600);
    } finally {
      setAssistantSaving(false);
    }
  }

  // The agency's OWN variation of the handler's name/phone/email, saved to this
  // agency's private override (never the shared row, so other agencies are
  // unaffected). Seeded from the effective values; cleared if the solicitor later
  // updates their own details in their portal.
  const [nameDraft, setNameDraft] = useState("");
  const [phoneDraft, setPhoneDraft] = useState("");
  const [emailDraft, setEmailDraft] = useState("");
  const [detailSaving, setDetailSaving] = useState(false);
  const [detailSaved, setDetailSaved] = useState(false);
  const [detailError, setDetailError] = useState<string | null>(null);
  useEffect(() => {
    setNameDraft(value?.contactName ?? "");
    setPhoneDraft(value?.phone ?? "");
    setEmailDraft(value?.email ?? "");
    setDetailSaved(false);
    setDetailError(null);
  }, [value?.contactId]);
  const detailDirty =
    (value?.contactName ?? "") !== nameDraft.trim() ||
    (value?.phone ?? "") !== phoneDraft.trim() ||
    (value?.email ?? "") !== emailDraft.trim().toLowerCase();

  async function saveDetails() {
    if (!value?.contactId) return;
    const name = nameDraft.trim();
    const email = emailDraft.trim().toLowerCase();
    if (!name) { setDetailError("A case handler needs a name"); return; }
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { setDetailError("That email address doesn't look right"); return; }
    setDetailSaving(true);
    setDetailError(null);
    try {
      const res = await fetch(`/api/solicitor-handlers/${value.contactId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, phone: phoneDraft.trim(), email, transactionId }),
      });
      if (!res.ok) {
        const j = await res.json().catch(() => null);
        setDetailError(j?.error ?? "Couldn't save. Try again.");
        return;
      }
      const updated: Handler = await res.json();
      onChange({ ...value, contactName: updated.name ?? name, phone: updated.phone ?? null, email: updated.email ?? null });
      setDetailSaved(true);
      onDetailsSaved?.();
      setTimeout(() => setDetailSaved(false), 1600);
    } finally {
      setDetailSaving(false);
    }
  }

  function handleAddFirm() {
    const cased = titleCaseKeepAcronyms(query);
    setQuery(cased);
    setModalPrefill(cased);
    setModalLockFirm(false);
    setShowModal(true);
    setShowDropdown(false);
  }

  // Open the modal to add a NEW case handler to the firm that's
  // currently picked. Firm name is locked in the modal so the user can
  // only fill in the handler's details.
  function handleAddHandler() {
    if (!value?.firmName) return;
    setModalPrefill(value.firmName);
    setModalLockFirm(true);
    setShowModal(true);
  }

  function handleFirmCreated(firm: Firm, handler: Handler | null) {
    setShowModal(false);
    setQuery(firm.name);
    setSearchError(null);
    setInputBlurred(false);
    const sel: SolicitorSelection = handler
      ? { firmId: firm.id, firmName: firm.name, contactId: handler.id, contactName: handler.name, phone: handler.phone, email: handler.email, secondaryEmail: handler.secondaryEmail ?? null }
      : { firmId: firm.id, firmName: firm.name, contactId: null, contactName: null, phone: null, email: null, secondaryEmail: null };
    onChange(sel);
    setHandlers(handler ? [handler] : []);
    // Prime the firm list so it shows up immediately if user searches again
    setFirms([firm]);
    // Signal "fresh create" to the parent so it can commit/save without
    // requiring a second click. Existing pick-an-existing-firm flow is
    // unaffected — only this modal path fires onFirmCreated.
    if (onFirmCreated) onFirmCreated(sel);
  }

  function clear() {
    setQuery("");
    setFirms([]);
    setHandlers([]);
    setSearchError(null);
    setInputBlurred(false);
    onChange(null);
  }

  const firmSelected = !!value?.firmId;
  const unconfirmed = inputBlurred && !!query.trim() && !firmSelected;

  return (
    <>
      <div className="space-y-3">
        {(label || value) && !hideHeader && (
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-900/50 uppercase tracking-wide">{label}</span>
            {value && (
              <button type="button" onClick={clear} className="text-xs text-slate-900/30 hover:text-slate-900/50 transition-colors">
                Clear
              </button>
            )}
          </div>
        )}

        {/* Firm typeahead — canonical arc SearchField. The wrapper stays the
            anchor for the results panel; onFocus/onBlur pass through to the inner
            input so the reopen-on-focus + unconfirmed-on-blur behaviour is intact.
            State (picked firm = blue, unconfirmed = amber) is driven via tokens. */}
        <div
          ref={wrapperRef}
          className="relative sol-search-wrap arc-scope"
          style={{
            ["--control-height-md"]: "40px",
            ["--radius-control"]: "10px",
            ["--foreground"]: "var(--agent-text-primary)",
            ["--text-muted"]: "var(--agent-text-muted)",
            ["--sf-focus"]: "var(--agent-coral-deep)",
            ["--surface"]: firmSelected ? "rgba(239,246,255,0.5)" : "var(--agent-surface-elevated)",
            ["--border-strong"]: firmSelected ? "#93c5fd" : unconfirmed ? "var(--agent-warning)" : "var(--agent-border-default)",
          } as CSSProperties}
        >
          <style>{".sol-search-wrap label{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0,0,0,0)}"}</style>
          <SearchField
            label="Firm"
            value={query}
            onValueChange={(v) => { handleQueryChange(v); setInputBlurred(false); }}
            onFocus={() => {
              if (query.trim() && !firmSelected) {
                setShowDropdown(true);
                doSearch(query);
              }
            }}
            onBlur={() => { if (!showDropdown) setInputBlurred(true); }}
            placeholder="Search firm name…"
          />
          {unconfirmed && (
            <p className="agent-helper-warning">Firm not saved — choose from results or add as new</p>
          )}

          <AnchoredPanel
            anchorRef={wrapperRef}
            open={showDropdown && !!query.trim()}
            onClose={() => setShowDropdown(false)}
            matchWidth
            bare
            role="listbox"
            placement="bottom-start"
            zIndex={panelZIndex}
          >
            {searchError ? (
              <>
                <p className="ui-pop-pick-empty" style={{ color: "var(--agent-danger)" }}>{searchError}</p>
                <button type="button" className="ui-pop-pick ui-pop-pick-add" onMouseDown={handleAddFirm}>+ Add &ldquo;{query}&rdquo; as new firm</button>
              </>
            ) : firms.length > 0 ? (
              <>
                {firms.map((f) => (
                  <button key={f.id} type="button" role="option" aria-selected={false} className="ui-pop-pick" onMouseDown={() => selectFirm(f)}>{f.name}</button>
                ))}
                <button type="button" className="ui-pop-pick ui-pop-pick-add" onMouseDown={handleAddFirm}>+ Add &ldquo;{query}&rdquo; as new firm</button>
              </>
            ) : (
              <>
                <p className="ui-pop-pick-empty">No matching firms</p>
                <button type="button" className="ui-pop-pick ui-pop-pick-add" onMouseDown={handleAddFirm}>+ Add &ldquo;{query}&rdquo; as new firm</button>
              </>
            )}
          </AnchoredPanel>
        </div>

        {/* Case handler dropdown — custom popover that matches the firm
          * typeahead's style so "+ Add new case handler" sits inside the
          * visible menu (not below a native browser select). */}
        {firmSelected && (
          <div className="pl-3 space-y-2 border-l-2 border-blue-200/60 relative">
            {loadingHandlers ? (
              <p className="text-xs text-slate-900/40">Loading handlers…</p>
            ) : (
              <>
                <button
                  ref={handlerTriggerRef}
                  type="button"
                  onClick={() => setHandlerOpen((o) => !o)}
                  className="glass-input w-full px-3 py-2.5 text-sm text-left"
                  style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}
                >
                  <span style={{ color: value?.contactName ? "var(--agent-text-primary)" : "rgba(15,23,42,0.45)" }}>
                    {value?.contactName ?? (handlers.length === 0 ? "No case handlers saved yet" : "Select case handler…")}
                  </span>
                  <span aria-hidden style={{ color: "rgba(15,23,42,0.35)" }}>▾</span>
                </button>

                <AnchoredPanel
                  anchorRef={handlerTriggerRef}
                  open={handlerOpen}
                  onClose={() => setHandlerOpen(false)}
                  matchWidth
                  bare
                  role="listbox"
                  placement="bottom-start"
                  zIndex={panelZIndex}
                >
                  {handlers.length === 0 ? (
                    <p className="ui-pop-pick-empty">No case handlers yet</p>
                  ) : (
                    handlers.map((h) => (
                      <button key={h.id} type="button" role="option" aria-selected={value?.contactId === h.id} className="ui-pop-pick" onMouseDown={() => { selectHandler(h); setHandlerOpen(false); }}>
                        {h.name}
                      </button>
                    ))
                  )}
                  <button type="button" className="ui-pop-pick ui-pop-pick-add" onMouseDown={() => { handleAddHandler(); setHandlerOpen(false); }}>
                    + Add new case handler
                  </button>
                </AnchoredPanel>
              </>
            )}

            {!value?.contactId && value?.pendingHandler && (
              <div className="space-y-2">
                <p className="agent-helper-warning">
                  {value.pendingHandler.name
                    ? "Found on the memo. Add a direct line and email to save this solicitor."
                    : "The memo names the firm but not the person. Add the case handler dealing with this file."}
                </p>
                {!value.pendingHandler.name && (
                  <input
                    type="text"
                    value={pendName}
                    onChange={(e) => { setPendName(e.target.value); setPendError(null); }}
                    placeholder="Case handler's name"
                    className="glass-input agent-focus px-3 py-2 text-sm w-full"
                  />
                )}
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="tel"
                    value={pendPhone}
                    onChange={(e) => { setPendPhone(e.target.value); setPendError(null); }}
                    onBlur={() => setPendPhone((v) => (v.trim() ? normalizePhone(v) : ""))}
                    placeholder="Direct line"
                    className="glass-input agent-focus px-3 py-2 text-sm"
                  />
                  <input
                    type="text"
                    value={pendEmail}
                    onChange={(e) => { setPendEmail(e.target.value); setPendError(null); }}
                    onBlur={() => setPendEmail((v) => v.trim().toLowerCase())}
                    placeholder="Email"
                    className="glass-input agent-focus px-3 py-2 text-sm"
                  />
                </div>
                {pendError && <p className="agent-helper-error">{pendError}</p>}
                <button
                  type="button"
                  onClick={addPendingHandler}
                  disabled={pendSaving}
                  className="agent-btn agent-btn-xs agent-btn-primary disabled:opacity-50"
                >
                  {pendSaving ? "Adding…" : "Add solicitor"}
                </button>
              </div>
            )}

            {value?.contactId && (
              <>
                <div className="space-y-2">
                  <input type="text" value={nameDraft}
                    onChange={(e) => { setNameDraft(e.target.value); setDetailError(null); setDetailSaved(false); }}
                    placeholder="Case handler name"
                    className="glass-input agent-focus w-full px-3 py-2 text-sm" />
                  <div className="grid grid-cols-2 gap-2">
                    <input type="text" value={phoneDraft}
                      onChange={(e) => { setPhoneDraft(e.target.value); setDetailError(null); setDetailSaved(false); }}
                      placeholder="Phone" className="glass-input agent-focus px-3 py-2 text-sm" />
                    <input type="text" value={emailDraft}
                      onChange={(e) => { setEmailDraft(e.target.value); setDetailError(null); setDetailSaved(false); }}
                      onBlur={() => setEmailDraft((v) => v.trim().toLowerCase())}
                      placeholder="Email" className="glass-input agent-focus px-3 py-2 text-sm" />
                  </div>
                  {detailError && <p className="agent-helper-error">{detailError}</p>}
                  <div className="flex items-center gap-2 flex-wrap">
                    {detailDirty && (
                      <button type="button" onClick={saveDetails} disabled={detailSaving}
                        className="agent-btn agent-btn-xs agent-btn-primary disabled:opacity-50" style={{ flexShrink: 0 }}>
                        {detailSaving ? "Saving…" : "Save details"}
                      </button>
                    )}
                    {!detailDirty && detailSaved && <span className="text-[11px] font-medium text-emerald-600" style={{ flexShrink: 0 }}>Saved</span>}
                    <span className="text-[11px] text-slate-900/40">Your agency&apos;s own copy. If the solicitor updates their own details, theirs take over.</span>
                  </div>
                </div>
                {/* Assistant / secretary — cc'd on every email to this handler */}
                {!hideAssistant && (
                <div className="space-y-1">
                  <label className="block text-[11px] font-semibold text-slate-900/45">
                    Assistant email <span className="font-normal text-slate-900/35">optional, cc&apos;d on all emails</span>
                  </label>
                  {value.ccEditable === false ? (
                    // The solicitor has set their own CC (gospel) — it applies for
                    // every agency and can't be overridden here, so show it read-only.
                    <>
                      <input
                        readOnly
                        value={value.secondaryEmail ?? ""}
                        className="w-full px-3 py-2 text-sm border border-[var(--agent-border-default)] rounded-lg bg-[var(--agent-surface-subtle)] text-[var(--agent-text-muted)] outline-none focus:outline-none"
                      />
                      <p className="text-[11px] text-slate-900/40">Set by the solicitor, so it can&apos;t be changed here.</p>
                    </>
                  ) : (
                    <>
                      <div className="flex items-center gap-2">
                        <input
                          type="text"
                          value={assistantDraft}
                          onChange={(e) => { setAssistantDraft(e.target.value); setAssistantError(null); setAssistantSaved(false); }}
                          placeholder="assistant@firm.co.uk"
                          className="glass-input agent-focus flex-1 px-3 py-2 text-sm"
                        />
                        {assistantDirty && (
                          <button
                            type="button"
                            onClick={saveAssistant}
                            disabled={assistantSaving}
                            className="agent-btn agent-btn-xs agent-btn-primary disabled:opacity-50"
                            style={{ flexShrink: 0 }}
                          >
                            {assistantSaving ? "Saving…" : "Save"}
                          </button>
                        )}
                        {!assistantDirty && assistantSaved && (
                          <span className="text-[11px] font-medium text-emerald-600" style={{ flexShrink: 0 }}>Saved</span>
                        )}
                      </div>
                      {assistantError && <p className="agent-helper-error">{assistantError}</p>}
                    </>
                  )}
                </div>
                )}
              </>
            )}
          </div>
        )}
      </div>

      {showModal && (
        <AddFirmModal
          prefillName={modalPrefill}
          onClose={() => { setShowModal(false); setModalLockFirm(false); }}
          onCreated={handleFirmCreated}
          lockFirm={modalLockFirm}
        />
      )}
    </>
  );
}
