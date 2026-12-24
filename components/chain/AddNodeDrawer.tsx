"use client";

import { useState, useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { X, House, Buildings, User, Note, LockSimple } from "@phosphor-icons/react";
import { titleCaseKeepAcronyms } from "@/lib/utils";
import { cleanPhone, formatUKPhone } from "@/lib/utils/address";
import { usePortalTheme } from "@/lib/agent/use-portal-theme";
import { useOverlayChrome } from "@/lib/agent/use-overlay-chrome";
import { AddressFields, parseAddressForEdit } from "@/components/transactions-v2/form/AddressFields";
import { SheetBandHeader, SHEET_BAND_STYLE } from "@/components/ui/SheetHeader";
import { GlassDrawer } from "@/components/ui/GlassDrawer";
import { FormSectionHeader as SectionHeader } from "@/components/ui/FormSectionHeader";
import { SearchField } from "@/components/ui/SearchField";
import { SegmentedSwitch } from "@/components/ui/SegmentedSwitch";
import { LabelInput } from "@/components/ui/LabelInput";
import { getSavedChainAgents, type SavedChainAgent } from "@/app/actions/chain-agents";
import { OnwardPeopleMatcher, type MatchContact } from "@/components/chain/OnwardPeopleMatcher";
import { getOnwardMatchContextAny, saveOnwardPersonTiesAction } from "@/app/actions/onward-people";

function joinAddress(street: string, city: string, postcode: string): string {
  return [street.trim(), city.trim(), postcode.trim()].filter(Boolean).join(", ");
}

export type StubFormData = {
  stubPropertyAddress: string;
  stubAgencyName: string;
  stubAgentName: string;
  stubAgentEmail: string;
  stubAgentPhone: string;
  stubNotes: string;
  // When set, this builder entry is one of the user's OWN live files to link
  // (self-link), not a typed placeholder. New-Sale carries it in memory and
  // self-links it after the sale is created. Absent on normal placeholders;
  // stubPropertyAddress holds the file's address for display.
  linkTransactionId?: string | null;
};

// Minimal editing contract — superset types like ChainLinkV2 are accepted via structural typing
export type EditingLinkData = {
  id: string;
  stubPropertyAddress?: string | null;
  stubAgencyName?: string | null;
  stubAgentName?: string | null;
  stubAgentEmail?: string | null;
  stubAgentPhone?: string | null;
  stubNotes?: string | null;
};

export type AddNodeSavedResult = {
  kind: "added" | "edited";
  inviteSent: boolean;
};

type Props = {
  // Existing-chain context: chainId present → API call on save
  chainId?: string;
  transactionId?: string;
  direction: "above" | "below";
  editingLink?: EditingLinkData;
  // When set, this adds an EXTRA onward purchase (a branch) forking above the
  // given sale, rather than a normal above/below stub.
  forkFromLinkId?: string;
  // When set, this adds a sale at the TOP of that link's column (the spine or a
  // branch) — "add above" scoped to one ladder rather than the whole chain.
  aboveOfLinkId?: string;
  // When set, this inserts a sale at a specific interior position beside an anchor
  // link (between two existing links) rather than at a column top or the ends.
  // Stub-only (self-linking your own file between two links isn't supported yet).
  insertBetween?: { anchorLinkId: string; placement: "above" | "below" };
  // Opened specifically to add/fix the agent email (the "Add email" / "Update
  // email & resend" CTAs) — scroll the Agent contact section into view and focus
  // the email input, so the user lands on the field instead of the drawer top.
  focusField?: "agentEmail";
  // New-transaction context: onSaveToMemory captures stub in parent state
  onSaveToMemory?: (data: StubFormData, direction: "above" | "below") => void;
  onClose: () => void;
  onSaved: (result?: AddNodeSavedResult) => void;
  // Forward GlassDrawer variant (dev workspace only). Defaults false — production
  // callers never pass it, so the legacy shell is unchanged.
  glass?: boolean;
  startFor?: string;
  previewData?: {
    files: {id:string; propertyAddress:string; chain:{others:number;joinable:boolean}|null}[];
    agents: SavedChainAgent[];
  };
};

const EMPTY_FORM: StubFormData = {
  stubPropertyAddress: "",
  stubAgencyName: "",
  stubAgentName: "",
  stubAgentEmail: "",
  stubAgentPhone: "",
  stubNotes: "",
};

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function SectionLabel({ children }: { children: React.ReactNode }) {
  return (
    <p className="agent-section-label mb-2">
      {children}
    </p>
  );
}

// SectionHeader is the canonical FormSectionHeader (imported above).

// The agency / agent inputs use the canonical LabelInput (same pill field as the
// address fields) with its opt-in `completion` / `onAccept` ghost autocomplete —
// so the inline Tab-to-complete behaviour is preserved without a bespoke field.

function Field({
  label,
  value,
  onChange,
  onBlur,
  placeholder,
  type = "text",
  required,
  error,
  maxLength,
  rows,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  onBlur?: () => void;
  placeholder?: string;
  type?: string;
  required?: boolean;
  error?: string;
  maxLength?: number;
  rows?: number;
}) {
  const inputClass =
    "w-full agent-field agent-focus text-sm px-3 py-2 rounded-lg transition-all";

  return (
    <div className="space-y-1">
      {label && (
        <label className="block text-xs font-semibold" style={{ color: "var(--agent-text-secondary)" }}>
          {label}
          {required && <span className="text-red-400 ml-0.5">*</span>}
        </label>
      )}
      {rows ? (
        <textarea
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onBlur={onBlur}
          placeholder={placeholder}
          rows={rows}
          maxLength={maxLength}
          className={`${inputClass} resize-none`}
        />
      ) : (
        <input
          type={type}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onBlur={onBlur}
          placeholder={placeholder}
          maxLength={maxLength}
          className={inputClass}
        />
      )}
      {error && <p className="text-xs text-red-500">{error}</p>}
    </div>
  );
}

export function AddNodeDrawer({
  chainId,
  transactionId: _transactionId,
  direction,
  editingLink,
  forkFromLinkId,
  aboveOfLinkId,
  insertBetween,
  focusField,
  onSaveToMemory,
  onClose,
  onSaved,
  glass = false,
  previewData,
  startFor,
}: Props) {
  const isBranch = !!forkFromLinkId;
  const contactRef = useRef<HTMLElement>(null);
  const emailInputRef = useRef<HTMLInputElement>(null);
  // Land on the email field when opened via "Add email" — wait out the drawer
  // slide-in (240ms) so the scroll target has its final position.
  useEffect(() => {
    if (focusField !== "agentEmail") return;
    const t = setTimeout(() => {
      contactRef.current?.scrollIntoView({ block: "center", behavior: "smooth" });
      emailInputRef.current?.focus({ preventScroll: true });
    }, 300);
    return () => clearTimeout(t);
  }, [focusField]);
  const { theme, isNight } = usePortalTheme();
  const [closing, setClosing] = useState(false);
  const closeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => { if (closeTimer.current) clearTimeout(closeTimer.current); }, []);
  function doClose() {
    if (!closing) {
      setClosing(true);
      closeTimer.current = setTimeout(onClose, 200);
    }
  }
  useOverlayChrome(doClose);
  const isEditMode = !!editingLink;
  const isExistingChain = !!chainId || !!startFor;

  const initialAddress = editingLink
    ? parseAddressForEdit(editingLink.stubPropertyAddress ?? "")
    : { streetAddress: "", city: "", postcode: "" };

  const [streetAddress, setStreetAddress] = useState(initialAddress.streetAddress);
  const [city, setCity] = useState(initialAddress.city);
  const [postcode, setPostcode] = useState(initialAddress.postcode);

  const [form, setForm] = useState<Omit<StubFormData, "stubPropertyAddress">>(() =>
    editingLink
      ? {
          stubAgencyName: editingLink.stubAgencyName ?? "",
          stubAgentName: editingLink.stubAgentName ?? "",
          stubAgentEmail: editingLink.stubAgentEmail ?? "",
          stubAgentPhone: editingLink.stubAgentPhone ?? "",
          stubNotes: editingLink.stubNotes ?? "",
        }
      : {
          stubAgencyName: "",
          stubAgentName: "",
          stubAgentEmail: "",
          stubAgentPhone: "",
          stubNotes: "",
        },
  );

  const stubPropertyAddress = joinAddress(streetAddress, city, postcode);

  // Saved chain-agent pool (critique #248): agents previously entered on your
  // chains, newest entry per agent. Powers the ghost completion on the agency +
  // agent name fields; picking an agent autofills their email and number.
  const [agentPool, setAgentPool] = useState<SavedChainAgent[]>([]);
  useEffect(() => {
    if (previewData) { setAgentPool(previewData.agents); return; }
    getSavedChainAgents().then(setAgentPool).catch(() => {});
  }, [previewData]);

  // The remainder of the best pool match beyond what's been typed, or null.
  // Matches are prefix-only and case-insensitive; the pool is newest-first, so
  // the first hit is the agent's latest details ("last entry wins").
  function ghostRemainder(full: string | null, typed: string): string | null {
    if (!full) return null;
    const t = typed.trimStart();
    if (t.length < 2) return null;
    if (!full.toLowerCase().startsWith(t.toLowerCase())) return null;
    if (full.length <= t.length) return null;
    return full.slice(t.length);
  }

  const agencyMatch = form.stubAgencyName.trim().length >= 2
    ? agentPool.find((a) => ghostRemainder(a.agencyName, form.stubAgencyName) !== null) ?? null
    : null;
  const agencyGhost = agencyMatch ? ghostRemainder(agencyMatch.agencyName, form.stubAgencyName) : null;

  // Agent matches prefer the typed agency's own people, then anyone.
  const agentCandidates = (() => {
    const named = agentPool.filter((a) => a.agentName);
    const ag = form.stubAgencyName.trim().toLowerCase();
    if (!ag) return named;
    const same = named.filter((a) => a.agencyName.toLowerCase() === ag);
    const rest = named.filter((a) => a.agencyName.toLowerCase() !== ag);
    return [...same, ...rest];
  })();
  const agentMatch = form.stubAgentName.trim().length >= 2
    ? agentCandidates.find((a) => ghostRemainder(a.agentName, form.stubAgentName) !== null) ?? null
    : null;
  const agentGhost = agentMatch ? ghostRemainder(agentMatch.agentName, form.stubAgentName) : null;

  function acceptAgency() {
    if (!agencyMatch) return;
    setForm((f) => ({ ...f, stubAgencyName: agencyMatch.agencyName }));
  }
  function acceptAgent() {
    if (!agentMatch) return;
    setForm((f) => ({
      ...f,
      stubAgentName: agentMatch.agentName ?? f.stubAgentName,
      // Autofill their latest details — still editable, and an edit becomes the
      // new saved version next time (the pool reads the newest entry).
      stubAgentEmail: agentMatch.agentEmail ?? f.stubAgentEmail,
      stubAgentPhone: agentMatch.agentPhone ?? f.stubAgentPhone,
      stubAgencyName: f.stubAgencyName.trim() ? f.stubAgencyName : agentMatch.agencyName,
    }));
    setEmailError("");
  }

  const [emailError, setEmailError] = useState("");
  const [saving, setSaving] = useState(false);
  const [serverError, setServerError] = useState("");

  // Add mode: a hand-typed placeholder ("stub") or one of your own live files
  // ("own"). Available both on an existing chain (links via the API) and in the
  // New-Sale builder (in-memory via onSaveToMemory, linked after the sale saves).
  // Never while editing an existing link.
  const canSelfLink = (isExistingChain || !!onSaveToMemory) && !isEditMode;
  const [mode, setMode] = useState<"stub" | "own">("stub");
  const [fileQuery, setFileQuery] = useState("");
  // `chain` is set when the file already has its own chain: picking it folds
  // that chain into this one (others = how many rungs come with it); joinable
  // false = the join is blocked server-side, shown disabled with the reason.
  type FileCandidate = {
    id: string;
    propertyAddress: string;
    chain: { others: number; joinable: boolean } | null;
  };
  const [fileResults, setFileResults] = useState<FileCandidate[]>([]);
  const [selectedFile, setSelectedFile] = useState<FileCandidate | null>(null);
  // Onward portal mirror (Phase 2): after self-linking an own file, if auto-match
  // couldn't tie some people across the two files, open the "same person?" matcher.
  const [matchCtx, setMatchCtx] = useState<{ txId: string; ourAddress: string; neighbourAddress: string; ourContacts: MatchContact[]; theirContacts: MatchContact[] } | null>(null);
  const [searching, setSearching] = useState(false);

  // Debounced search over your own eligible files when in "own" mode. On an
  // existing chain we hit the chain-scoped endpoint; in the New-Sale builder
  // (no chain yet) we hit the chainless one, which also checks the picked file
  // sits at the safe end of its own chain for this direction.
  useEffect(() => {
    if (mode !== "own" || (!chainId && !onSaveToMemory && !startFor)) return;
    if (previewData) {
      const query = fileQuery.trim().toLowerCase();
      setFileResults(previewData.files.filter(file => file.propertyAddress.toLowerCase().includes(query)));
      return;
    }
    const url = chainId
      ? `/api/chains/${chainId}/link-candidates?q=${encodeURIComponent(fileQuery.trim())}`
      : `/api/chains/link-candidates?q=${encodeURIComponent(fileQuery.trim())}&direction=${direction}`;
    let active = true;
    setSearching(true);
    const t = setTimeout(() => {
      fetch(url)
        .then((r) => r.json().catch(() => ({ files: [] })))
        .then((data: { files?: FileCandidate[] }) => {
          if (active) setFileResults((data.files ?? []).filter(f=>f.id!==startFor));
        })
        .catch(() => { if (active) setFileResults([]); })
        .finally(() => { if (active) setSearching(false); });
    }, 220);
    return () => { active = false; clearTimeout(t); };
  }, [mode, fileQuery, chainId, direction, onSaveToMemory, previewData, startFor]);

  type FormField = Exclude<keyof StubFormData, "stubPropertyAddress" | "linkTransactionId">;

  function update(field: FormField) {
    return (v: string) => setForm((f) => ({ ...f, [field]: v }));
  }

  function applyTitleCase(field: FormField) {
    return () => {
      const val = form[field];
      if (val.trim()) {
        setForm((f) => ({ ...f, [field]: titleCaseKeepAcronyms(val) }));
      }
    };
  }

  function validateEmail(): boolean {
    if (!form.stubAgentEmail.trim()) {
      setEmailError("");
      return true;
    }
    if (!EMAIL_RE.test(form.stubAgentEmail.trim())) {
      setEmailError("Enter a valid email address");
      return false;
    }
    setEmailError("");
    return true;
  }

  const requiredFilled =
    stubPropertyAddress.trim().length >= 3 &&
    form.stubAgencyName.trim().length >= 2;

  const hasValidEmail =
    !!form.stubAgentEmail.trim() && EMAIL_RE.test(form.stubAgentEmail.trim());

  function helperText(): string {
    if (!requiredFilled) return "Add a property address and agency name to continue.";
    if (form.stubAgentEmail.trim() && !hasValidEmail) return "Enter a valid email address";
    // Editing never sends an invite (sendInviteNow is false in edit mode) — say so
    // honestly rather than promising an invite that won't go out.
    if (isEditMode) return "Changes saved. To invite them, use Send invite on their card.";
    if (!form.stubAgentEmail.trim()) return "No invite sent yet. You can add an email later.";
    if (isExistingChain) return "Saved without an invite. Use Send invite on their card when you're ready.";
    return "Invite sent when you save the chain.";
  }

  async function handleSave() {
    if (previewData && (!onSaveToMemory || chainId)) return;
    if(startFor && !previewData && !chainId){
      if(saving || (mode==="own" ? !selectedFile : !requiredFilled || !validateEmail())) return;
      setSaving(true);
      setServerError("");
      try{
        const {startHubChain}=await import("@/app/actions/start-hub-chain");
        const other=mode==="own"?selectedFile:null;
        const error=await startHubChain(startFor,direction,{...form,stubPropertyAddress,linkTransactionId:other?.id});
        if(error){setServerError(error);return}
        if(other){
          try{
            const ctx=await getOnwardMatchContextAny(other.id);
            if(ctx.ok && ctx.ourContacts.length){
              setMatchCtx({txId:other.id,ourAddress:ctx.ourAddress,neighbourAddress:ctx.neighbourAddress,ourContacts:ctx.ourContacts,theirContacts:ctx.theirContacts});
              return;
            }
          }catch{ /* Matching is optional once the sale is linked. */ }
        }
        onSaved({kind:"added",inviteSent:false});
      }catch{setServerError("Couldn’t confirm the save. Check the chain before retrying.")}
      finally{setSaving(false)}
      return;
    }
    // Self-link mode: drop one of your own files in as a claimed node.
    if (mode === "own") {
      if (!selectedFile) return;
      // New-Sale builder (no chain yet): record the pick in memory. The file is
      // actually linked after the sale + chain are created (createTransactionAction).
      if (onSaveToMemory && !chainId) {
        onSaveToMemory(
          { stubPropertyAddress: selectedFile.propertyAddress, stubAgencyName: "", stubAgentName: "", stubAgentEmail: "", stubAgentPhone: "", stubNotes: "", linkTransactionId: selectedFile.id },
          direction,
        );
        onSaved();
        return;
      }
      if (!chainId) return;
      setSaving(true);
      setServerError("");
      try {
        const res = await fetch(`/api/chains/${chainId}/links`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            linkTransactionId: selectedFile.id,
            ...(insertBetween
              ? { betweenAnchorLinkId: insertBetween.anchorLinkId, betweenPlacement: insertBetween.placement }
              : isBranch
                ? { forkFromLinkId }
                : aboveOfLinkId
                  ? { aboveOfLinkId }
                  : { direction }),
          }),
        });
        if (!res.ok) {
          const data = await res.json().catch(() => ({})) as { error?: string };
          setServerError(data.error ?? "Something went wrong. Try again.");
          return;
        }
        // If linking this file left people auto-match couldn't tie across the two
        // sales, open the "same person?" matcher before closing; else just close.
        try {
          const ctx = await getOnwardMatchContextAny(selectedFile.id);
          if (ctx.ok && ctx.ourContacts.length > 0) {
            setMatchCtx({ txId: selectedFile.id, ourAddress: ctx.ourAddress, neighbourAddress: ctx.neighbourAddress, ourContacts: ctx.ourContacts, theirContacts: ctx.theirContacts });
            return;
          }
        } catch { /* matching is best-effort — never block the link */ }
        onSaved({ kind: "added", inviteSent: false });
      } finally {
        setSaving(false);
      }
      return;
    }

    if (!requiredFilled) return;
    if (!validateEmail()) return;

    // In-memory context (new transaction page)
    if (onSaveToMemory) {
      onSaveToMemory({ ...form, stubPropertyAddress }, direction);
      onSaved();
      return;
    }

    // Existing chain context — API call
    if (!chainId) return;
    setSaving(true);
    setServerError("");

    try {
      const url = isEditMode && editingLink
        ? `/api/chains/${chainId}/links/${editingLink.id}`
        : `/api/chains/${chainId}/links`;

      const res = await fetch(url, {
        method: isEditMode ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          // Four add shapes: insert-between (betweenAnchorLinkId), a branch (extra
          // onward, forkFromLinkId), a column-top add (aboveOfLinkId), or a plain
          // spine above/below stub.
          ...(insertBetween
            ? { betweenAnchorLinkId: insertBetween.anchorLinkId, betweenPlacement: insertBetween.placement }
            : isBranch
              ? { forkFromLinkId }
              : aboveOfLinkId
                ? { aboveOfLinkId }
                : { direction }),
          stubPropertyAddress: stubPropertyAddress.trim(),
          stubAgencyName: form.stubAgencyName.trim(),
          stubAgentName: form.stubAgentName.trim() || null,
          stubAgentEmail: form.stubAgentEmail.trim().toLowerCase() || null,
          stubAgentPhone: form.stubAgentPhone.trim() || null,
          stubNotes: form.stubNotes.trim() || null,
        }),
      });

      if (!res.ok) {
        const data = await res.json().catch(() => ({})) as { error?: string };
        setServerError(data.error ?? "Something went wrong. Try again.");
        return;
      }

      if (isEditMode) {
        onSaved({ kind: "edited", inviteSent: false });
      } else {
        const data = await res.json().catch(() => ({})) as { inviteSent?: boolean };
        onSaved({ kind: "added", inviteSent: !!data.inviteSent });
      }
    } finally {
      setSaving(false);
    }
  }

  const title = isEditMode
    ? "Edit sale"
    : insertBetween
    ? "Insert sale between"
    : isBranch
    ? "Add another onward purchase"
    : direction === "above"
    ? "Add sale above"
    : "Add sale below";

  const submitLabel = mode === "own"
    ? "Add to chain"
    : isEditMode
    ? "Save changes"
    : insertBetween
    ? "Save and insert"
    : isBranch
    ? "Save onward purchase"
    : direction === "above"
    ? "Save and add above"
    : "Save and add below";

  // Whether the primary button is enabled: a picked file in own mode, or the
  // required stub fields in stub mode.
  const canSubmit = mode === "own" ? !!selectedFile : requiredFilled;

  const headerSubtitle = isEditMode
    ? "Update this sale and the agency handling it."
    : insertBetween
    ? "Add the property that sits between these two sales, along with the agency handling its sale."
    : isBranch
    ? "Add another onward purchase, along with the agency handling it."
    : direction === "above"
    ? "Add the next property up the chain and the agency handling its sale."
    : "Add the next property down the chain and the agency handling its sale.";

  // Shared form body — lifted so the legacy shell and the forward GlassDrawer
  // render the identical fields. The flex-1 overflow wrapper stays in the legacy
  // shell; the spacing (px-6 py-5 space-y-4) is applied by each shell's own
  // wrapper so the GlassDrawer body can be flush.
  const formInner = (
    <>
      {/* Mode toggle — placeholder vs one of your own files. Only on an
          existing chain (self-link needs the API). */}
      {canSelfLink && (
            <SegmentedSwitch
              ariaLabel="What to add"
              fullWidth
              options={[
                { id: "stub", label: "Add a placeholder" },
                { id: "own", label: "One of my sales" },
              ]}
              value={mode}
              onChange={setMode}
            />
          )}

          {/* Own-file search (self-link) */}
          {mode === "own" && (
            <div>
              <SectionLabel>Your sale</SectionLabel>
              {selectedFile ? (
                <div className="rounded-xl bg-[var(--agent-surface-subtle)] border border-[var(--agent-border-default)] px-4 py-3">
                  <div className="flex items-center gap-3">
                    <p className="text-sm font-semibold flex-1 min-w-0 truncate" style={{ color: "var(--agent-text-primary)" }}>
                      {selectedFile.propertyAddress}
                    </p>
                    <button
                      type="button"
                      onClick={() => { setSelectedFile(null); setFileQuery(""); }}
                      className="text-xs font-semibold transition-colors"
                      style={{ color: "var(--agent-text-muted)" }}
                    >
                      Change
                    </button>
                  </div>
                  {selectedFile.chain && (
                    <p className="mt-1 text-xs" style={{ color: "var(--agent-text-muted)" }}>
                      {selectedFile.chain.others === 0
                        ? "This sale has its own chain. The two chains will be joined into one."
                        : selectedFile.chain.others === 1
                          ? "This sale's chain comes with it: 1 other property joins this chain too."
                          : `This sale's chain comes with it: ${selectedFile.chain.others} other properties join this chain too.`}
                    </p>
                  )}
                </div>
              ) : (
                <div className="rounded-xl bg-[var(--agent-surface-subtle)] border border-[var(--agent-border-default)] px-4 py-3 space-y-2">
                  <SearchField
                    value={fileQuery}
                    onChange={setFileQuery}
                    placeholder="Search your files by address…"
                    ariaLabel="Search your files"
                    autoFocus
                  />
                  <div className="max-h-52 overflow-y-auto -mx-1">
                    {searching && fileResults.length === 0 && (
                      <p className="px-2 py-2 text-xs" style={{ color: "var(--agent-text-muted)" }}>Searching…</p>
                    )}
                    {!searching && fileResults.length === 0 && (
                      <p className="px-2 py-2 text-xs" style={{ color: "var(--agent-text-muted)" }}>
                        {fileQuery.trim()
                          ? "No matching files that can be added."
                          : "No files ready to add. Only your active sales show here."}
                      </p>
                    )}
                    {fileResults.map((f) => {
                      const blocked = f.chain ? !f.chain.joinable : false;
                      return (
                        <button
                          key={f.id}
                          type="button"
                          disabled={blocked}
                          onClick={() => { if (!blocked) setSelectedFile(f); }}
                          className="chain-menu-item block w-full text-left px-2 py-2 rounded-lg text-sm"
                          style={{ color: blocked ? "var(--agent-text-disabled)" : "var(--agent-text-primary)", cursor: blocked ? "not-allowed" : undefined }}
                        >
                          <span className="block truncate">{f.propertyAddress}</span>
                          {f.chain && (
                            <span className="block text-[11px]" style={{ color: blocked ? "var(--agent-text-disabled)" : "var(--agent-text-muted)" }}>
                              {blocked
                                ? "In a chain that can't be joined from here"
                                : f.chain.others === 0
                                  ? "Has its own chain, the chains will be joined"
                                  : f.chain.others === 1
                                    ? "In its own chain, brings 1 other property"
                                    : `In its own chain, brings ${f.chain.others} other properties`}
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
              <p className="mt-2 text-[11px]" style={{ color: "var(--agent-text-muted)" }}>
                {selectedFile?.chain
                  ? "We'll link your file directly and fold its chain into this one. Nothing is sent to anyone."
                  : "We'll link your file directly, with its real progress. No invite needed."}
              </p>
            </div>
          )}

          {/* Stub form — hand-typed placeholder link. Sections divided by
              hairlines, each led by an icon + title + one-line description. */}
          {mode === "stub" && (
            <div style={{ ["--lbi-top" as string]: "0px" } as React.CSSProperties}>
              {/* Property */}
              <section className="pb-5">
                <SectionHeader
                  icon={<House size={22} />}
                  title="Property"
                />
                <AddressFields
                  hideHeading
                  required
                  streetAddress={streetAddress}
                  city={city}
                  postcode={postcode}
                  onStreetAddressChange={setStreetAddress}
                  onCityChange={setCity}
                  onPostcodeChange={setPostcode}
                />
              </section>

              {/* Agency */}
              <section className="py-5" style={{ borderTop: "0.5px solid var(--agent-border-default)" }}>
                <SectionHeader
                  icon={<Buildings size={22} />}
                  title="Agency"
                />
                <LabelInput
                  field="agency"
                  label="Agency name *"
                  type="text"
                  accent="#FF6B4A"
                  fullWidth
                  maxLength={100}
                  value={form.stubAgencyName}
                  onChange={(e) => update("stubAgencyName")(e.target.value)}
                  onBlur={applyTitleCase("stubAgencyName")}
                  completion={agencyGhost}
                  onAccept={acceptAgency}
                />
              </section>

              {/* Agent contact */}
              <section ref={contactRef} className="py-5" style={{ borderTop: "0.5px solid var(--agent-border-default)" }}>
                <SectionHeader
                  icon={<User size={22} />}
                  title="Agent contact"
                  note="optional"
                  description="Add their details to invite them to follow the sale."
                />
                <div className="space-y-4">
                  <LabelInput
                    field="agentName"
                    label="Agent name"
                    type="text"
                    accent="#FF6B4A"
                    fullWidth
                    maxLength={100}
                    value={form.stubAgentName}
                    onChange={(e) => update("stubAgentName")(e.target.value)}
                    onBlur={applyTitleCase("stubAgentName")}
                    completion={agentGhost}
                    onAccept={acceptAgent}
                  />
                  <div className="grid grid-cols-2 gap-3">
                    <LabelInput
                      field="agentEmail"
                      label="Agent email"
                      type="email"
                      accent="#FF6B4A"
                      fullWidth
                      minBoxWidth={120}
                      inputRef={emailInputRef}
                      value={form.stubAgentEmail}
                      onChange={(e) => { update("stubAgentEmail")(e.target.value); setEmailError(""); }}
                      onBlur={() => { validateEmail(); if (form.stubAgentEmail.trim()) update("stubAgentEmail")(form.stubAgentEmail.trim().toLowerCase()); }}
                    />
                    <LabelInput
                      field="agentPhone"
                      label="Contact number"
                      type="tel"
                      accent="#FF6B4A"
                      fullWidth
                      minBoxWidth={120}
                      value={form.stubAgentPhone}
                      onChange={(e) => update("stubAgentPhone")(cleanPhone(e.target.value))}
                      onBlur={() => {
                        const formatted = formatUKPhone(form.stubAgentPhone);
                        if (formatted !== form.stubAgentPhone) update("stubAgentPhone")(formatted);
                      }}
                    />
                  </div>
                  {emailError && <p className="text-xs" style={{ color: "var(--agent-danger)" }}>{emailError}</p>}
                </div>
              </section>

              {/* Notes */}
              <section className="pt-5" style={{ borderTop: "0.5px solid var(--agent-border-default)" }}>
                <SectionHeader
                  icon={<Note size={22} />}
                  title="Notes"
                  badge={
                    <span className="inline-flex items-center gap-1 text-[11px] font-medium" style={{ color: "var(--agent-text-muted)" }}>
                      <LockSimple size={11} weight="fill" /> Private
                    </span>
                  }
                />
                <Field
                  label=""
                  value={form.stubNotes}
                  onChange={update("stubNotes")}
                  placeholder="Anything useful about this link…"
                  rows={3}
                  maxLength={1000}
                />
              </section>
            </div>
          )}

      {serverError && (
        <p className="text-xs text-red-600 bg-red-50/60 border border-red-100 rounded-lg px-3 py-2">
          {serverError}
        </p>
      )}
    </>
  );

  // Shared footer (cancel + primary + helper line). Fragment so the legacy bar's
  // output is unchanged; the GlassDrawer footer wraps it in a full-width block.
  const footerContent = (
    <>
      <div className="agent-canon-cta flex items-center gap-3 mb-2">
        <button
          onClick={onClose}
          className="agent-btn agent-btn-md agent-btn-neutral"
        >
          Cancel
        </button>
        <button
          onClick={() => { void handleSave(); }}
          disabled={!canSubmit || saving}
          className="agent-btn agent-btn-md agent-btn-primary flex-1"
        >
          {saving ? "Saving…" : submitLabel}
        </button>
      </div>
      <p className="text-[11px] text-center" style={{ color: "var(--agent-text-muted)" }}>
        {previewData ? "Preview only · No files will change and no invitations will be sent." : mode === "own"
          ? (selectedFile ? "We'll link this file to the chain now." : "Pick one of your files to add.")
          : helperText()}
      </p>
    </>
  );

  // The "same person?" matcher, portalled over the drawer after a self-link.
  const matchOverlay = matchCtx && createPortal(
    <OnwardMatchOverlay
      ctx={matchCtx}
      onDone={() => { setMatchCtx(null); onSaved({ kind: "added", inviteSent: false }); }}
    />,
    document.body,
  );

  // Forward GlassDrawer variant (dev-only). JUDGEMENT: this drawer opens STACKED
  // on top of the chain drawer, so it keeps the "deep" z-layer (2000) to sit
  // above the chain drawer's escalated layer; the GlassDrawer manages its own
  // frosted chrome so the legacy shell's isTopmost accent handling is not needed.
  // Backdrop dismissal is suppressed mid-save.
  if (glass) {
    return (
      <>
        <GlassDrawer
          open
          mode="side"
          zLayer="deep"
          flush
          dismissOnBackdrop={!saving}
          title={title}
          subtitle={headerSubtitle}
          footer={<div style={{ width: "100%" }}>{footerContent}</div>}
          onClose={doClose}
        >
          <div className="px-6 py-5 space-y-4">{formInner}</div>
        </GlassDrawer>
        {matchOverlay}
      </>
    );
  }

  return (
    <>
      {createPortal(
    <div data-theme={theme} data-night={isNight ? "" : undefined} className={`fixed inset-0 flex justify-end${isNight ? " nv2-night" : ""}`} style={{ zIndex: 2000 }}>
      {/* zIndex 2000 = the "deep" modal level (DESIGN_TOKENS z-index escalation):
          this opens OVER the chain drawer (1500) and must sit above the nav
          user-menu pill (1300), which was poking through at the old 1000. */}
      {/* Backdrop */}
      <div className="fixed inset-0 agent-backdrop-overlay" onClick={doClose} />

      {/* Panel */}
      <div
        role="dialog"
        aria-label={title}
        className="relative z-10 flex flex-col h-full resp-drawer"
        style={{
          width: "min(440px, calc(100vw - 48px))",
          background: "var(--agent-surface-elevated)",
          borderLeft: "0.5px solid rgba(0,0,0,0.08)",
          boxShadow: "-4px 0 24px rgba(0,0,0,0.10)",
          animation: closing
            ? "agent-drawer-out 200ms cubic-bezier(0.25,0,0,1) forwards"
            : "agent-drawer-in 240ms cubic-bezier(0.25,0,0,1) both",
        }}
      >
        {/* Header */}
        <div style={{ ...SHEET_BAND_STYLE, display: "flex", alignItems: "center", flexShrink: 0, gap: 12 }}>
          <div style={{ flex: 1, minWidth: 0, display: "flex", alignItems: "center", gap: 8 }}>
            <SheetBandHeader title={title} subtitle={headerSubtitle} />
          </div>
          <button
            onClick={doClose}
            aria-label="Close"
            className="agent-icon-btn agent-icon-btn-sm"
            style={{ color: "rgba(255,255,255,0.85)", background: "transparent" }}
            onMouseEnter={(e) => (e.currentTarget.style.background = "rgba(255,255,255,0.18)")}
            onMouseLeave={(e) => (e.currentTarget.style.background = "transparent")}
          >
            <X size={14} weight="bold" />
          </button>
        </div>

        {/* Form body */}
        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-4">
          {formInner}
        </div>

        {/* Footer */}
        <div className="flex-shrink-0 px-6 py-4 border-t border-[var(--agent-border-default)] bg-[var(--agent-surface-subtle)]">
          {footerContent}
        </div>
      </div>
    </div>,
    document.body,
      )}
      {matchOverlay}
    </>
  );
}

// Phase 2 "same person?" matcher, shown over the drawer right after a self-link
// leaves people auto-match couldn't tie. Saving persists the ties; "Skip" just
// closes (those people stay read-only until matched). See
// docs/active/onward-portal-mirror.md.
function OnwardMatchOverlay({
  ctx,
  onDone,
}: {
  ctx: { txId: string; ourAddress: string; neighbourAddress: string; ourContacts: MatchContact[]; theirContacts: MatchContact[] };
  onDone: () => void;
}) {
  const { theme, isNight } = usePortalTheme();
  const [saving, setSaving] = useState(false);
  async function onSave(pairs: Record<string, string | null>) {
    setSaving(true);
    try {
      const tiePairs = Object.entries(pairs)
        .filter((e): e is [string, string] => !!e[1])
        .map(([ourContactId, theirContactId]) => ({ ourContactId, theirContactId }));
      await saveOnwardPersonTiesAction(ctx.txId, tiePairs);
      onDone();
    } finally {
      setSaving(false);
    }
  }
  return (
    <div
      data-theme={theme}
      data-night={isNight ? "" : undefined}
      role="dialog"
      aria-modal="true"
      onClick={onDone}
      style={{ position: "fixed", inset: 0, zIndex: 2200, display: "flex", alignItems: "center", justifyContent: "center", padding: 20, background: "rgba(0,0,0,0.35)", backdropFilter: "blur(3px)", WebkitBackdropFilter: "blur(3px)" }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          width: "100%", maxWidth: 520, borderRadius: 16, overflow: "hidden",
          background: isNight ? "#161d2e" : "var(--agent-surface, #fff)",
          boxShadow: "0 28px 70px -24px rgba(0,0,0,0.6)",
          maxHeight: "90vh", display: "flex", flexDirection: "column",
          borderTop: "2px solid var(--agent-coral-deep, #FF6B4A)",
        }}
      >
        <div style={{ ...SHEET_BAND_STYLE, position: "relative", flexShrink: 0 }}>
          <SheetBandHeader title="Who's the same person?" subtitle="We couldn't match these people automatically." />
          <button
            type="button"
            onClick={onDone}
            aria-label="Close"
            className="agent-icon-btn agent-icon-btn-sm"
            style={{ position: "absolute", top: 14, right: 14, color: "rgba(255,255,255,0.85)", background: "transparent" }}
          >
            <X size={14} weight="bold" />
          </button>
        </div>
        <div style={{ padding: "18px 20px 20px", overflowY: "auto" }}>
          <OnwardPeopleMatcher
            hideHeader
            ourAddress={ctx.ourAddress}
            neighbourAddress={ctx.neighbourAddress}
            ourContacts={ctx.ourContacts}
            theirContacts={ctx.theirContacts}
            onSave={onSave}
            onSkip={onDone}
            saving={saving}
          />
        </div>
      </div>
    </div>
  );
}
