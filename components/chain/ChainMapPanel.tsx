"use client";

// The compact ordered chain list shown in the left panel of the Map command
// centre. One row per property in real chain order — numbered + status-coloured
// (matching the map pins), photo, address, agency, status, progress — plus the
// Timeline actions: the status-driven primary CTA (Add email / Send invite /
// Resend / Update email & resend), Open file, and a ⋮ menu (edit / add onward /
// move / chase / photo / share link / remove). Everything for one property lives
// inside its card. Onward purchases are indented under the property they fork
// from. Selecting a row highlights its map pin; a selected pin scrolls its row
// into view.

import { Fragment, useEffect, useRef, useState, type ReactNode, type Ref, type CSSProperties } from "react";
import Link from "next/link";
import { PropertyThumb } from "@/components/ui/PropertyThumb";
import { Popover, PopoverMenuItem } from "@/components/ui/Popover";
import { CHAIN_STATUS_COLOR, type ChainMapStatus } from "@/components/chain/chain-map-shared";
import { useGlassTag } from "@/lib/glass/use-glass-tag";
import type { ChainCardBadge } from "@/components/chain/LinkCard";
import { MorphConfirm } from "@/components/chain/LinkCard";
import type { ChainNodeSolicitors } from "@/lib/services/chains";
import { ChainStepTicks } from "@/components/chain/ChainStepTicks";
import { chainStepsPercent } from "@/lib/chain/check-in-steps";
import { User, Phone, EnvelopeSimple, Briefcase, PencilSimple, Plus, Tag, MagnifyingGlass, Check, ArrowRight, Note } from "@phosphor-icons/react";
import { useAiEnabled } from "@/components/ai/AiEnabledProvider";
import { SolicitorPicker, type SolicitorSelection } from "@/components/solicitors/SolicitorPicker";
import { TagInput } from "@/components/ui/TagInput";
import { LabelInput } from "@/components/ui/LabelInput";
import { FieldStack } from "@/components/ui/FieldStack";
import { ContactAvatar, UserAvatar } from "@/components/ui/Avatar";
import { BrandMark } from "@/components/brand/BrandMark";
import { Button } from "@/components/arc/button/button";
import { isValidEmail } from "@/lib/utils";
import type { ChainLinkEntryView } from "@/lib/services/chains";

// The primary call-to-action for a row, mirroring the Timeline's status-driven
// buttons. `kind` tells the panel which handler to call: "invite" → onInvite
// (send/resend), "edit" → actions.onEdit (opens the edit drawer to add/fix the
// agent email).
export type ChainMapCta = { label: string; kind: "invite" | "edit" | "edit-details"; tone: "primary" | "normal" | "warn" };

export type ChainMapPanelItem = {
  id: string;
  label: string; // number for a spine property, "↑" for an onward purchase
  depth: number; // 0 = spine (the trunk); each fork level indents one more, with a rail
  forkParent: boolean; // has branch onwards above it → the rail curves down into this card
  branchTop: boolean; // top of its own ladder (no sale above it) → caps the rail
  canColumnAdd: boolean; // this is the top of its own ladder → offer "+ add sale above"
  line1: string;
  line2: string;
  agency: string | null;
  photoUrl: string | null;
  status: ChainMapStatus; // drives the numbered pin colour (5-state, matches the map)
  statusLabel: string; // exact Timeline label (Unclaimed / Invited / Bounced / Declined / Claimed / Your file)
  statusDanger: boolean; // bounced / declined — render the label in danger
  // Signals ported from the Timeline card (parity for the drawer swap):
  claimedByName: string | null; // shown inline as "Claimed by {name}" for another agency's file
  priceLabel: string | null; // £ figure on your own file
  metaLine: string | null; // relative-time context ("Invite sent · 2h ago", "Chased · 3d ago")
  badges: ChainCardBadge[]; // withdrawal / cascade badges
  progressPercent: number | null;
  href: string | null; // open the file (your own sales)
  cta: ChainMapCta | null;
  // Check-in step ticks (same ChainNodeStepMark as the Chains check-ins tab).
  // Present only for a confirmable NEIGHBOUR (ChainView decides). `steps` is the
  // viewer's confirmed step keys; onToggleStep marks/unmarks one; stepBusyKey is
  // the one in-flight step on this link. When onToggleStep is set the card shows
  // an always-visible tick row (claimed: under the bar + dual-tone overshoot).
  steps?: string[];
  onToggleStep?: (stepKey: string, next: boolean) => void;
  stepBusyKey?: string | null;
  // Per-viewer solicitor notes on this NEIGHBOUR node (info only). Present only
  // for a neighbour card (undefined on the viewer's own file). onSave/onRemove
  // persist the annotation; solicitorBusy flags an in-flight save on this card.
  solicitors?: ChainNodeSolicitors;
  onSaveSolicitor?: (side: "buyer" | "seller", input: { firm: string; firmId: string | null; contactId: string | null; handler: string | null; phone: string | null; email: string | null }) => void;
  onRemoveSolicitor?: (side: "buyer" | "seller") => void;
  solicitorBusy?: boolean;
  // ⋮ menu capabilities
  canEdit: boolean;
  hasShareLink: boolean;
  canMoveUp: boolean;
  canMoveDown: boolean;
  canAddOnward: boolean;
  canUploadPhoto: boolean;
  chaseDir: "onward" | "related" | null;
  // Expandable detail (intel / notes / contact / onward), prebuilt by ChainView
  // via the shared ChainCardExpand. null when there's nothing to show.
  expand: ReactNode | null;
  // A hover "+" may appear in the gap above this card to insert a sale between
  // it and the one above (same-ladder pairs only).
  canInsertAbove: boolean;
  // Own-side node tags — short private labels the owning agency / internal team
  // add ("Chain-free", "Cash buyer", "FTB"). Surfaced + editable own-side only
  // (ChainView decides canEditTags); never another agency, never the client.
  nodeTags: string[];
  canEditTags: boolean;
  onSaveTags?: (tags: string[]) => void | Promise<void>;
  // A "looking for a property" placeholder node — created with no address yet.
  // Rendered as a SEARCHING PARTY (distinct card), not a blank property.
  isPlaceholder: boolean;
  // Where the placeholder sits — top of the chain (a party buying onward) or
  // bottom (a party selling to proceed). Drives the whole card's framing: title,
  // status-track labels, preset tags, convert CTA, email subject. Defaults "top".
  placeholderPosition?: "top" | "bottom";
  // Best-effort who-to-chase prefill from the adjacent sale (top → the seller(s) of
  // the sale below; bottom → the buyer(s) of the sale above). Up to the first two
  // principals. Shown as a ready contact until the team saves their own. null when
  // nothing derivable.
  prefillContact?: { name: string | null; phone: string | null; email: string | null }[] | null;
  // Searching-party fields (used when isPlaceholder). Contact lives on the stub's
  // own fields (no agent to invite on a placeholder). onSaveSearch persists them.
  searchStatus: string | null;
  searchBrief: string | null;
  partyName: string | null;
  contactPhone: string | null;
  contactEmail: string | null;
  onSaveSearch?: (input: { searchStatus?: string | null; searchBrief?: string | null; partyName?: string | null; contactPhone?: string | null; contactEmail?: string | null }) => void | Promise<void>;
  // Dated search-notes log (reuses the chain entries) + an add-note handler.
  entries: ChainLinkEntryView[];
  onAddNote?: (body: string) => void | Promise<void>;
  // Open the composer pre-addressed to the party (clicking their email).
  onEmailParty?: () => void;
  // Convert a placeholder into a real property node (open the add/edit flow).
  onConvert?: () => void;
};

// ── Solicitors row (info-only neighbour-solicitor notes) ─────────────────────
// Your private note of who's acting for the buyer/seller on a neighbour's sale.
// The container is Design-Lab taggable (glassId "chain-sol-cell"); until a glass
// variant is picked it shows the plain elevated-cell surface.
type SolInput = { firm: string; firmId: string | null; contactId: string | null; handler: string | null; phone: string | null; email: string | null };

function SolCell({ side, note, busy, onSave, onRemove }: {
  side: "buyer" | "seller";
  note: ChainNodeSolicitors["buyer"];
  busy: boolean;
  onSave: (side: "buyer" | "seller", input: SolInput) => void;
  onRemove: (side: "buyer" | "seller") => void;
}) {
  const [editing, setEditing] = useState(false);
  const noteToSelection = (): SolicitorSelection | null => note
    ? { firmId: note.firmId ?? "", firmName: note.firm, contactId: note.contactId, contactName: note.handler, phone: note.phone, email: note.email }
    : null;
  const [selection, setSelection] = useState<SolicitorSelection | null>(noteToSelection);
  const heading = side === "buyer" ? "Buyer's solicitor" : "Seller's solicitor";
  const glass = useGlassTag("chain-sol-cell", "Chain · solicitor cell");
  const surface: CSSProperties = glass.picked ? {} : { border: "0.5px solid var(--agent-border-default)", background: "var(--agent-surface-elevated)" };
  const box = (extra?: CSSProperties): CSSProperties => ({ padding: "10px 12px", borderRadius: 10, ...surface, ...extra });

  function start() { setSelection(noteToSelection()); setEditing(true); }
  function saveSel() {
    if (!selection?.firmName) return;
    onSave(side, { firm: selection.firmName, firmId: selection.firmId || null, contactId: selection.contactId, handler: selection.contactName, phone: selection.phone, email: selection.email });
    setEditing(false);
  }

  // Buyer/seller colour coding — the app-wide convention (seller/vendor = blue,
  // buyer/purchaser = green) so the two solicitors are instantly told apart
  // (critique #298). Applied to the heading + the briefcase glyph below.
  const sideColor = side === "seller" ? "var(--agent-info)" : "var(--agent-success)";

  const head = (
    <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, marginBottom: 6 }}>
      <span style={{ fontSize: 11, fontWeight: 700, color: sideColor }}>{heading}</span>
      {note && !editing && (
        <button type="button" onClick={start} className="agent-icon-btn agent-icon-btn-sm" aria-label={`Edit ${heading}`} title="Edit">
          <PencilSimple size={13} />
        </button>
      )}
    </div>
  );

  if (editing) {
    return (
      <div {...glass.props} className={glass.className} style={box()}>
        {head}
        {/* Same search picker as "add a sale". Dropdowns ride above the chain
            drawer (z 1500) via panelZIndex; the Add-firm modal is already deep
            (z 2000) so it portals over the drawer with a full backdrop. */}
        <SolicitorPicker
          label=""
          hideHeader
          hideAssistant
          panelZIndex={2000}
          value={selection}
          onChange={setSelection}
          onFirmCreated={setSelection}
        />
        <div style={{ display: "flex", alignItems: "center", gap: 8, marginTop: 10 }}>
          <button type="button" onClick={saveSel} disabled={busy || !selection?.firmName} className="agent-btn agent-btn-xs agent-btn-primary">{busy ? "Saving…" : "Save"}</button>
          <button type="button" onClick={() => setEditing(false)} className="agent-btn agent-btn-xs agent-btn-neutral">Cancel</button>
          {note && <button type="button" onClick={() => { onRemove(side); setEditing(false); }} className="cmp-act" style={{ fontSize: 11, color: "var(--agent-danger)", marginLeft: "auto" }}>Remove</button>}
        </div>
      </div>
    );
  }

  if (!note) {
    return (
      <div {...glass.props} className={glass.className} style={box({ borderStyle: glass.picked ? undefined : "dashed", display: "flex", flexDirection: "column" })}>
        {head}
        <button type="button" onClick={start} className="cmp-act cmp-act--primary" style={{ display: "inline-flex", alignItems: "center", gap: 5, fontSize: 12, fontWeight: 600, alignSelf: "flex-start", marginTop: 1 }}>
          <Plus size={11} weight="bold" /> Add {side === "buyer" ? "buyer's" : "seller's"} solicitor
        </button>
      </div>
    );
  }

  const line = (icon: ReactNode, text: string) => (
    <div style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 11.5, color: "var(--agent-text-secondary)", minWidth: 0 }}>
      <span style={{ color: "var(--agent-text-muted)", flexShrink: 0, display: "inline-flex" }}>{icon}</span>
      <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{text}</span>
    </div>
  );
  return (
    <div {...glass.props} className={glass.className} style={box()}>
      {head}
      <div style={{ display: "grid", gap: 4 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
          <span style={{ color: sideColor, flexShrink: 0, display: "inline-flex" }}><Briefcase size={13} weight="fill" /></span>
          <span style={{ fontSize: 12.5, fontWeight: 650, color: "var(--agent-text-primary)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{note.firm}</span>
        </div>
        {note.handler && line(<User size={12} />, note.handler)}
        {note.phone && line(<Phone size={12} />, note.phone)}
        {note.email && line(<EnvelopeSimple size={12} />, note.email)}
      </div>
    </div>
  );
}

function SolicitorsRow({ solicitors, busy, onSave, onRemove }: {
  solicitors: ChainNodeSolicitors;
  busy: boolean;
  onSave: (side: "buyer" | "seller", input: SolInput) => void;
  onRemove: (side: "buyer" | "seller") => void;
}) {
  return (
    <div className="cmp-sols">
      <div className="cmp-sols-grid">
        <SolCell side="buyer" note={solicitors.buyer} busy={busy} onSave={onSave} onRemove={onRemove} />
        <SolCell side="seller" note={solicitors.seller} busy={busy} onSave={onSave} onRemove={onRemove} />
      </div>
    </div>
  );
}

export type ChainMapActions = {
  onEdit?: (id: string) => void;
  onEditEmail?: (id: string) => void; // Add email / Update email & resend — opens Edit focused on the email field
  onColumnAdd?: (id: string) => void; // grow this column upward (add above its ladder top)
  onColumnAddPlaceholder?: (id: string) => void; // add a "looking for a property" placeholder above the ladder top
  onInsert?: (id: string, placement: "above" | "below") => void; // insert a sale beside this one
  onRemove?: (id: string) => void;
  onCopyShare?: (id: string) => void;
  onRevokeShare?: (id: string) => void;
  onMoveUp?: (id: string) => void;
  onMoveDown?: (id: string) => void;
  onAddOnward?: (id: string) => void;
  onChase?: (id: string) => void;
  onUploadPhoto?: (id: string, file: File) => void;
};

function RowMenu({ item, actions }: { item: ChainMapPanelItem; actions: ChainMapActions }) {
  const fileRef = useRef<HTMLInputElement>(null);
  const aiOn = useAiEnabled(); // AI master switch (#291): hide the AI "Chase agent" menu row when off

  const rows: { label: string; onClick: () => void; danger?: boolean }[] = [];
  // A placeholder is a "looking for a property" slot, not a real sale: its search,
  // notes and who-to-chase all live inline on the card. The only menu action that
  // makes sense is removing the empty slot.
  if (item.isPlaceholder) {
    if (item.canEdit && actions.onRemove) rows.push({ label: "Remove", danger: true, onClick: () => actions.onRemove!(item.id) });
  } else {
    if (item.canEdit && actions.onEdit) rows.push({ label: "Edit details", onClick: () => actions.onEdit!(item.id) });
    if (item.canAddOnward && actions.onAddOnward) rows.push({ label: "Add onward purchase", onClick: () => actions.onAddOnward!(item.id) });
    if (item.canMoveUp && actions.onMoveUp) rows.push({ label: "Move up", onClick: () => actions.onMoveUp!(item.id) });
    if (item.canMoveDown && actions.onMoveDown) rows.push({ label: "Move down", onClick: () => actions.onMoveDown!(item.id) });
    if (item.chaseDir && actions.onChase && aiOn) rows.push({ label: "Chase agent", onClick: () => actions.onChase!(item.id) });
    if (item.canUploadPhoto && actions.onUploadPhoto) rows.push({ label: item.photoUrl ? "Change photo" : "Add photo", onClick: () => fileRef.current?.click() });
    if (item.canEdit && actions.onCopyShare) rows.push({ label: "Copy share link", onClick: () => actions.onCopyShare!(item.id) });
    if (item.canEdit && item.hasShareLink && actions.onRevokeShare) rows.push({ label: "Revoke share link", onClick: () => actions.onRevokeShare!(item.id) });
    if (item.canEdit && actions.onRemove) rows.push({ label: "Remove", danger: true, onClick: () => actions.onRemove!(item.id) });
  }

  if (rows.length === 0) return null;

  return (
    <>
      <Popover
        preset="menu"
        placement="bottom-end"
        width={200}
        trigger={
          <button type="button" className="cmp-menu-btn" aria-label="More actions" aria-haspopup="menu">⋮</button>
        }
      >
        {(close) => rows.map((r) => (
          <PopoverMenuItem key={r.label} tone={r.danger ? "danger" : "default"} onClick={() => { close(); r.onClick(); }}>
            {r.label}
          </PopoverMenuItem>
        ))}
      </Popover>
      {actions.onUploadPhoto && (
        <input
          ref={fileRef}
          type="file"
          accept="image/jpeg,image/png,image/webp,image/heic,image/heif"
          style={{ display: "none" }}
          onChange={(e) => { const f = e.target.files?.[0]; if (f) actions.onUploadPhoto!(item.id, f); e.target.value = ""; }}
        />
      )}
    </>
  );
}

// A hover-revealed "+" in the gap between two cards — the lineless equivalent of
// the Timeline's connector insert. Inserts a sale between this card and the one
// above it.
function InsertStrip({ onClick, label = "Insert a sale here" }: { onClick: () => void; label?: string }) {
  return (
    <div className="cmp-insert">
      <button type="button" className="cmp-insert-btn" onClick={onClick} aria-label={label} title={label}>+</button>
    </div>
  );
}

// Indents a row by its depth in the chain tree and draws the rail guides that
// show branching. depth 0 (the spine) renders no guide. Each deeper level adds
// one guide column with a continuous vertical line, so a fork's onward purchases
// read as a grouped branch hanging off the sale below them.
function TreeRow({
  depth,
  spacing = "card",
  railThrough = false,
  railCap,
  children,
}: {
  depth: number;
  spacing?: "card" | "tight" | "none";
  // Draw the branch rail straight through this row (at the branch depth, +8px into
  // the body). Used on the thin add/insert rows that sit between a fork sale and
  // its branches, so the rail stays one continuous line down to the fork card.
  railThrough?: boolean;
  // Cap the rail at the top of a branch: "top" starts the branch's own rail at the
  // elbow of its topmost card (a right angle, not a line running past it); "none"
  // hides the rail entirely (the add row above that top card).
  railCap?: "top" | "none";
  children: ReactNode;
}) {
  return (
    <div className="cmp-tree">
      {Array.from({ length: depth }).map((_, i) => {
        const last = i === depth - 1;
        // The guide nearest the card gets an elbow tick (card rows only) so each
        // branch visibly hooks onto the rail. railCap trims the last (own) guide.
        let cls = "cmp-guide";
        if (last && spacing === "card") cls += " cmp-guide--elbow";
        if (last && railCap === "top") cls += " cmp-guide--captop";
        if (last && railCap === "none") cls += " cmp-guide--capnone";
        return <span key={i} className={cls} aria-hidden />;
      })}
      <div className={`cmp-tree-body cmp-tree-body--${spacing}${railThrough ? " cmp-tree-body--rail" : ""}`}>{children}</div>
    </div>
  );
}

// One property card: the selectable row, its chevron (expand) + ⋮ menu, the
// action bar, and the expandable detail body. Owns its own expand state.
function PanelRow({
  item,
  selected,
  busyInviteId,
  onSelect,
  onInvite,
  actions,
  innerRef,
}: {
  item: ChainMapPanelItem;
  selected: boolean;
  busyInviteId?: string | null;
  onSelect: (id: string) => void;
  onInvite?: (id: string) => void;
  actions: ChainMapActions;
  innerRef?: Ref<HTMLDivElement>;
}) {
  const [expanded, setExpanded] = useState(false);
  const busy = busyInviteId === item.id;
  const runCta = () => {
    if (!item.cta) return;
    if (item.cta.kind === "invite") onInvite?.(item.id);
    // "Add details" on a placeholder opens the full edit drawer, not the
    // email-focused one the invite-flow "edit" CTA uses.
    else if (item.cta.kind === "edit-details") actions.onEdit?.(item.id);
    else (actions.onEditEmail ?? actions.onEdit)?.(item.id);
  };

  // Own-side node tags. The Tag button (in the row tools) reveals the inline
  // editor; pills show in the card body when not editing. Own-side only.
  const [tagEditing, setTagEditing] = useState(false);
  const [tagDraft, setTagDraft] = useState<string[]>(item.nodeTags);
  const [tagSaving, setTagSaving] = useState(false);
  const [tagErr, setTagErr] = useState<string | null>(null);
  // Dirty = the draft differs from the saved tags → the morph circle shows a tick
  // (save); otherwise an ✕ (close). Mirrors the Timeline card's editor exactly.
  const tagsDirty = tagDraft.join("|") !== item.nodeTags.join("|");
  function openTags() { setTagDraft(item.nodeTags); setTagErr(null); setTagEditing(true); }
  function closeTags() { setTagDraft(item.nodeTags); setTagErr(null); setTagEditing(false); }
  async function saveTags() {
    if (!item.onSaveTags || tagSaving) return;
    setTagSaving(true);
    setTagErr(null);
    try {
      await item.onSaveTags(tagDraft);
      setTagEditing(false);
    } catch (e) {
      setTagErr(e instanceof Error ? e.message : "Couldn't save tags");
    } finally {
      setTagSaving(false);
    }
  }
  const acts = !!item.href || !!item.cta;
  // Check-in ticks: always visible for a confirmable neighbour. The weighted % of
  // what you've confirmed drives the bar's overshoot (coral past the green real %).
  const confirmedSteps = item.steps ?? [];
  const showTicks = !!item.onToggleStep;
  const confirmedPct = chainStepsPercent(confirmedSteps);
  const realPct = item.progressPercent != null ? Math.min(100, Math.max(0, item.progressPercent)) : 0;
  const showOvershoot = showTicks && confirmedPct > realPct;
  // Claimed/own cards carry a bar, so their ticks sit under it (ruled off). An
  // unclaimed stub has no bar, so its ticks ride the invite-action row instead.
  const inlineTicks = showTicks && item.progressPercent == null;
  const ticksEl = showTicks ? (
    <ChainStepTicks
      steps={confirmedSteps}
      onToggle={(k) => item.onToggleStep?.(k, !confirmedSteps.includes(k))}
      busyKey={item.stepBusyKey ?? null}
    />
  ) : null;
  return (
    <div ref={innerRef} className={`cmp-rowwrap${item.depth > 0 ? " cmp-rowwrap--branch" : ""}${selected ? " on" : ""}`}>
      <div className="cmp-rowline">
        <button
          type="button"
          className="cmp-row"
          onClick={() => { onSelect(item.id); if (item.expand) setExpanded((v) => !v); }}
        >
          <span className="cmp-num" style={{ background: CHAIN_STATUS_COLOR[item.status] }}>{item.label}</span>
          <PropertyThumb photoUrl={item.photoUrl} size={40} />
          <span className="cmp-txt">
            <span className="cmp-l1">{item.line1}</span>
            {item.line2 && <span className="cmp-l2">{item.line2}</span>}
            <span className="cmp-meta">
              <span className="cmp-status" style={{ color: item.statusDanger ? "var(--agent-danger)" : CHAIN_STATUS_COLOR[item.status] }}>{item.statusLabel}</span>
              {item.claimedByName
                ? <span className="cmp-claimer">by {item.claimedByName}</span>
                : item.agency && <span className="cmp-agency">· {item.agency}</span>}
            </span>
            {item.metaLine && <span className="cmp-submeta">{item.metaLine}</span>}
            {item.badges.length > 0 && (
              <span className="cmp-badges">
                {item.badges.map((b, i) => (
                  <span key={i} className={`cmp-badge cmp-badge--${b.tone}`}>{b.label}</span>
                ))}
              </span>
            )}
          </span>
        </button>
        <div className="cmp-rowtools">
          {item.canEditTags && item.onSaveTags && (
            <button
              type="button"
              className="cmp-chevron"
              aria-pressed={tagEditing}
              aria-label="Tags"
              title="Tags"
              onClick={() => (tagEditing ? closeTags() : openTags())}
              style={{ color: tagEditing ? "var(--agent-coral-deep)" : undefined }}
            >
              <Tag size={14} weight={tagEditing ? "fill" : "regular"} />
            </button>
          )}
          {item.expand && (
            <button
              type="button"
              className="cmp-chevron"
              aria-expanded={expanded}
              aria-label={expanded ? "Hide details" : "Show details"}
              onClick={() => setExpanded((v) => !v)}
            >
              <span aria-hidden style={{ display: "inline-block", transition: "transform 0.22s ease", transform: expanded ? "rotate(180deg)" : "none" }}>▾</span>
            </button>
          )}
          <RowMenu item={item} actions={actions} />
        </div>
      </div>

      {item.solicitors && item.onSaveSolicitor && item.onRemoveSolicitor && (
        <SolicitorsRow
          solicitors={item.solicitors}
          busy={!!item.solicitorBusy}
          onSave={item.onSaveSolicitor}
          onRemove={item.onRemoveSolicitor}
        />
      )}

      {/* Node tags — BELOW the solicitors. When not editing the saved tags show
          in place as chips styled exactly like the ones inside the input. When
          editing, the input + morph ✕↔✓ circle springs open here; on save/close the
          input fades out and the chips stay put (tightening up into their place). */}
      {item.canEditTags && item.onSaveTags && !tagEditing && item.nodeTags.length > 0 && (
        <div style={{ margin: "0 12px", padding: "10px 0 12px", display: "flex", flexWrap: "wrap", gap: 6 }}>
          {item.nodeTags.map((t) => (
            <span key={t} style={{ display: "inline-flex", alignItems: "center", minHeight: 28, boxSizing: "border-box", padding: "0 11px", borderRadius: 999, border: "1px solid var(--agent-border-default)", background: "var(--agent-hover-shade)", color: "var(--agent-text-primary)", fontSize: 13, whiteSpace: "nowrap" }}>{t}</span>
          ))}
        </div>
      )}
      {item.canEditTags && item.onSaveTags && (
        <div style={{ margin: "0 12px", display: "grid", gridTemplateRows: tagEditing ? "1fr" : "0fr", transition: "grid-template-rows .32s cubic-bezier(.22,1,.36,1)" }}>
          <div style={{ overflow: "hidden", minHeight: 0, opacity: tagEditing ? 1 : 0, transition: "opacity .22s ease" }}>
            <div style={{ display: "flex", gap: 10, alignItems: "center", padding: "10px 0 12px" }}>
              <div style={{ flex: 1, minWidth: 0 }}>
                <TagInput value={tagDraft} onValueChange={setTagDraft} placeholder="Add a tag (chain-free, cash buyer…)" />
                {tagErr && <span style={{ fontSize: 11.5, color: "var(--agent-danger)", display: "block", marginTop: 4 }}>{tagErr}</span>}
              </div>
              <div style={{ flexShrink: 0 }}>
                <MorphConfirm mode={tagsDirty ? "save" : "cancel"} onSave={saveTags} onCancel={closeTags} busy={tagSaving} />
              </div>
            </div>
          </div>
        </div>
      )}

      {item.progressPercent != null && (
        <div className="cmp-progress">
          <span className="cmp-pct">{Math.round(item.progressPercent)}%</span>
          <span className="cmp-bar">
            {showOvershoot && <b className="cmp-bar-over" style={{ width: `${confirmedPct}%` }} aria-hidden />}
            <i style={{ width: `${realPct}%` }} />
          </span>
          {item.priceLabel && <span className="cmp-price">{item.priceLabel}</span>}
        </div>
      )}

      {/* Claimed / own card: ticks under the bar, ruled off from it. */}
      {ticksEl && !inlineTicks && (
        <div className="cmp-steps cmp-steps--ruled">{ticksEl}</div>
      )}

      {(acts || inlineTicks) && (
        <div className="cmp-acts">
          {/* Unclaimed stub: ticks ride the left of the invite-action row. */}
          {inlineTicks && <div className="cmp-steps cmp-steps--inline">{ticksEl}</div>}
          {item.href && <Link href={item.href} className="cmp-act cmp-act--primary">Open file →</Link>}
          {item.cta && (
            <button
              type="button"
              className={`cmp-act cmp-act--${item.cta.tone}`}
              disabled={item.cta.kind === "invite" && busy}
              onClick={runCta}
            >
              {item.cta.kind === "invite" && busy ? "Sending…" : item.cta.label}
            </button>
          )}
        </div>
      )}

      {item.expand && (
        <div className={`cmp-expand${expanded ? " open" : ""}`}>
          <div><div className="cmp-expand-inner">{item.expand}</div></div>
        </div>
      )}
    </div>
  );
}

// ── Searching-party placeholder card ────────────────────────────────────────
// A "looking for a property" node is a buyer who is SEARCHING, not a property, so
// it renders distinctly: a search identity, a search-status track (not property
// milestones), proceedability tags, a light brief, who to chase, and one action to
// convert it into a real property node when they find somewhere.
// A placeholder means a different thing at each end of the chain, so its whole
// framing is position-aware (founder-confirmed 2026-12-04):
//   • top    — a party buying onward; we track their SEARCH, chase the seller of
//              the sale below (who's buying up).
//   • bottom — a party selling to proceed; we track their SALE, chase the buyers
//              of the sale above (who need to sell to complete above them).
// Tag groups are single-select: picking one fades the conflicting siblings.
type PhConfig = {
  defaultTitle: string;
  subtitle: string;
  statuses: string[];
  terminalStatus: string;
  convertIdle: string;
  convertReady: string;
  tagGroups: string[][];
  chaseRole: "vendor" | "purchaser";
};
const PH_TOP: PhConfig = {
  defaultTitle: "Looking for a property",
  subtitle: "Looking for their onward purchase",
  statuses: ["Not yet looking", "Actively looking", "Viewing · offers out", "Found a property"],
  terminalStatus: "Found a property",
  convertIdle: "They've found a property",
  convertReady: "Add the property",
  tagGroups: [["Looking locally", "Looking out of area"], ["AIP in place", "Cash buyer", "Funded by sale proceeds"]],
  chaseRole: "vendor",
};
const PH_BOTTOM: PhConfig = {
  defaultTitle: "Selling their property",
  subtitle: "Trying to sell to proceed",
  statuses: ["Not yet on market", "On the market", "Under offer", "Sold STC"],
  terminalStatus: "Sold STC",
  convertIdle: "They've sold",
  convertReady: "Add the sale",
  tagGroups: [["AIP in place", "Cash buyer", "Funded by sale proceeds"]],
  chaseRole: "purchaser",
};
const phConfig = (pos: "top" | "bottom" | undefined): PhConfig => (pos === "bottom" ? PH_BOTTOM : PH_TOP);
const PH_CHIP: CSSProperties = { display: "inline-flex", alignItems: "center", minHeight: 28, boxSizing: "border-box", padding: "0 12px", borderRadius: 999, border: "1px solid var(--agent-border-default)", background: "var(--agent-hover-shade)", color: "var(--agent-text-primary)", fontSize: 13, whiteSpace: "nowrap" };
const PH_LABEL: CSSProperties = { fontSize: 11, fontWeight: 500, letterSpacing: 0, color: "var(--agent-text-muted)" };
function fmtNoteDate(d: Date | string): string {
  const dt = typeof d === "string" ? new Date(d) : d;
  return dt.toLocaleDateString("en-GB", { day: "numeric", month: "short" });
}
// Relative "last update" for the placeholder footer (just now / N hours / N days / a date).
function fmtAgo(d: Date | string): string {
  const dt = typeof d === "string" ? new Date(d) : d;
  const mins = Math.floor((Date.now() - dt.getTime()) / 60000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins} min${mins === 1 ? "" : "s"} ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs} hour${hrs === 1 ? "" : "s"} ago`;
  const days = Math.floor(hrs / 24);
  if (days < 7) return `${days} day${days === 1 ? "" : "s"} ago`;
  return dt.toLocaleDateString("en-GB", { day: "numeric", month: "short" });
}

// Canonical auth-page link treatment: primary coral darkening on hover.
function PhAddLink({ children, onClick }: { children: React.ReactNode; onClick: (e: React.MouseEvent) => void }) {
  const [h, setH] = useState(false);
  return (
    <button type="button" onMouseEnter={() => setH(true)} onMouseLeave={() => setH(false)} onClick={onClick}
      style={{ display: "inline-flex", alignItems: "center", gap: 5, fontSize: 12.5, fontWeight: 600, color: h ? "#E55B3D" : "var(--agent-coral-deep)", background: "none", border: "none", cursor: "pointer", padding: 0, transition: "color .15s ease" }}>
      <Plus size={11} weight="bold" /> {children}
    </button>
  );
}

// Recolour the arc primary Button to the user's set accent (the hex they pick in
// the Colour Studio IS --agent-coral-deep). The arc primary is ink-on-slab by
// default; overriding its own --foreground/--background vars keeps its sizing and
// morph while tying it to their brand (critique #7).
const CORAL_PRIMARY = { "--foreground": "var(--agent-coral-deep)", "--background": "#ffffff" } as CSSProperties;

function PlaceholderRow({ item, selected, onSelect, actions, innerRef }: {
  item: ChainMapPanelItem;
  selected: boolean;
  onSelect: (id: string) => void;
  actions: ChainMapActions;
  innerRef?: Ref<HTMLDivElement>;
}) {
  const cfg = phConfig(item.placeholderPosition);
  const canEdit = item.canEditTags;
  const accent = "var(--agent-info)";
  // Tags — grouped preset toggles (single-select per group) + custom TagInput.
  const [tagEditing, setTagEditing] = useState(false);
  const [tagDraft, setTagDraft] = useState<string[]>(item.nodeTags);
  const [tagSaving, setTagSaving] = useState(false);
  const tagsDirty = tagDraft.join("|") !== item.nodeTags.join("|");
  function openTags() { setTagDraft(item.nodeTags); setTagEditing(true); }
  function closeTags() { setTagDraft(item.nodeTags); setTagEditing(false); }
  async function saveTags() { if (!item.onSaveTags || tagSaving) return; setTagSaving(true); try { await item.onSaveTags(tagDraft); setTagEditing(false); } finally { setTagSaving(false); } }
  // Toggle a preset tag; within its single-select group a new pick replaces the
  // group's current one (so the conflicting siblings fall away).
  function toggleTag(tag: string) {
    const group = cfg.tagGroups.find((g) => g.includes(tag));
    setTagDraft((prev) => {
      if (prev.includes(tag)) return prev.filter((t) => t !== tag);
      const base = group ? prev.filter((t) => !group.includes(t)) : prev;
      return [...base, tag];
    });
    setTagEditing(true);
  }
  // Enter on an empty tag field acts like the tick (saves the whole editor); a
  // field with text still lets TagInput tokenise it first (critique #5).
  function tagsKeyDown(e: React.KeyboardEvent) {
    if (e.key !== "Enter") return;
    const el = e.target as HTMLInputElement;
    if (el.value && el.value.trim()) return;
    e.preventDefault(); e.stopPropagation();
    if (tagsDirty) void saveTags(); else closeTags();
  }

  // What they're after — a right-aligned "Add" link until there's something, then
  // an inline field whose Save morphs in on change (critiques #2, #6, #15).
  const [briefEditing, setBriefEditing] = useState(false);
  const [briefDraft, setBriefDraft] = useState(item.searchBrief ?? "");
  const [briefSaving, setBriefSaving] = useState(false);
  useEffect(() => { setBriefDraft(item.searchBrief ?? ""); }, [item.searchBrief]);
  const briefDirty = briefDraft.trim() !== (item.searchBrief ?? "").trim();
  const showBriefField = canEdit && (briefEditing || !!item.searchBrief || briefDirty);
  async function saveBrief() { if (briefSaving) return; setBriefSaving(true); try { await item.onSaveSearch?.({ searchBrief: briefDraft.trim() || null }); } finally { setBriefSaving(false); } }

  // Search notes
  const [noteAdding, setNoteAdding] = useState(false);
  const [noteDraft, setNoteDraft] = useState("");
  const noteRef = useRef<HTMLTextAreaElement>(null);
  useEffect(() => { if (noteAdding) noteRef.current?.focus(); }, [noteAdding]);
  async function saveNote() { const b = noteDraft.trim(); if (b && item.onAddNote) await item.onAddNote(b); setNoteDraft(""); setNoteAdding(false); }

  // Who to chase — canonical LabelInputs, validated + animated save.
  const [editingContact, setEditingContact] = useState(false);
  const [cName, setCName] = useState(item.partyName ?? "");
  const [cPhone, setCPhone] = useState(item.contactPhone ?? "");
  const [cEmail, setCEmail] = useState(item.contactEmail ?? "");
  const [contactSaving, setContactSaving] = useState(false);
  function openContact(seed?: { name?: string | null; phone?: string | null; email?: string | null }) {
    setCName(seed?.name ?? item.partyName ?? "");
    setCPhone(seed?.phone ?? item.contactPhone ?? "");
    setCEmail(seed?.email ?? item.contactEmail ?? "");
    setEditingContact(true);
  }
  const emailValid = !cEmail.trim() || isValidEmail(cEmail);
  const contactDirty = cName.trim() !== (item.partyName ?? "").trim() || cPhone.trim() !== (item.contactPhone ?? "").trim() || cEmail.trim().toLowerCase() !== (item.contactEmail ?? "").trim().toLowerCase();
  const contactValid = emailValid && !!(cName.trim() || cPhone.trim() || cEmail.trim());
  async function saveContact() {
    if (!contactValid || contactSaving) return;
    setContactSaving(true);
    try { await item.onSaveSearch?.({ partyName: cName.trim() || null, contactPhone: cPhone.trim() || null, contactEmail: cEmail.trim() || null }); setEditingContact(false); }
    finally { setContactSaving(false); }
  }

  // Status — line streams to the target, THEN the circle ticks (critique #5). Two
  // local indices drive the visual so the animation plays independently of the
  // save+refetch: `lineIdx` fills first, `dotIdx` catches up a beat later. An
  // `animatingRef` ignores the refetch echo mid-flight so the stagger survives.
  const [statusHover, setStatusHover] = useState<number | null>(null);
  const hasStatus = !!item.searchStatus && cfg.statuses.includes(item.searchStatus);
  const statusIdx = hasStatus ? cfg.statuses.indexOf(item.searchStatus!) : -1;
  const [dotIdx, setDotIdx] = useState(statusIdx);
  const [lineIdx, setLineIdx] = useState(statusIdx);
  const animatingRef = useRef(false);
  useEffect(() => { if (!animatingRef.current) { setDotIdx(statusIdx); setLineIdx(statusIdx); } }, [statusIdx]);
  function pickStatus(i: number, s: string) {
    if (i === dotIdx) return;
    // Advancing: stream the line first, then tick the dot a beat later — but only
    // when a connector actually fills (clicking the first step has none to stream).
    if (i > dotIdx) {
      setLineIdx(i);
      if (i - Math.max(dotIdx, 0) > 0) { animatingRef.current = true; window.setTimeout(() => { setDotIdx(i); animatingRef.current = false; }, 420); }
      else setDotIdx(i);
    } else { setDotIdx(i); setLineIdx(i); }
    void item.onSaveSearch?.({ searchStatus: s });
  }
  const found = item.searchStatus === cfg.terminalStatus;
  const hasContact = !!(item.partyName || item.contactPhone || item.contactEmail);
  // Best-effort prefill from the adjacent sale — up to two people — shown as a
  // ready contact until the team saves their own (critique #1, the "two states").
  const prefill = (item.prefillContact ?? []).filter((p) => p.name || p.phone || p.email);
  const hasPrefill = prefill.length > 0;
  // Known names make the title (saved party first, else the prefilled client(s));
  // otherwise a position default stands in for the name (critique: title/subtext).
  const prefillNames = prefill.map((p) => p.name).filter((n): n is string => !!n);
  const title = item.partyName?.trim() || (prefillNames.length ? prefillNames.slice(0, 2).join(" & ") : cfg.defaultTitle);
  // Most-recent search note → the footer "last update" stamp.
  const lastUpdate = item.entries.length
    ? item.entries.reduce<Date | null>((acc, e) => {
        const d = typeof e.createdAt === "string" ? new Date(e.createdAt) : e.createdAt;
        return !acc || d > acc ? d : acc;
      }, null)
    : null;
  const stop = (e: React.MouseEvent) => e.stopPropagation();

  return (
    <div ref={innerRef} className={`cmp-rowwrap${selected ? " on" : ""}`} style={{ letterSpacing: "-0.01em" }} onClick={() => onSelect(item.id)}>
      <div style={{ display: "flex", alignItems: "flex-start", gap: 11, padding: "14px 12px 10px" }}>
        <span style={{ flexShrink: 0, marginTop: 2, color: "var(--agent-text-secondary)" }}><MagnifyingGlass size={22} weight="bold" /></span>
        <div style={{ flex: 1, minWidth: 0 }}>
          <span style={{ fontSize: 14.5, fontWeight: 600, color: "var(--agent-text-primary)", lineHeight: 1.25 }}>{title}</span>
          <div style={{ fontSize: 11.5, color: "var(--agent-text-muted)", marginTop: 2 }}>{item.line2 || cfg.subtitle}</div>
        </div>
        <RowMenu item={item} actions={actions} />
      </div>

      {/* Status track — labels change with the chain position (search vs sale).
          Each connector draws its fill left-to-right as the step ahead ticks,
          mirroring the canonical signup stepper (critique #2). */}
      <div style={{ padding: "0 14px 12px" }}>
        <div style={{ display: "flex", alignItems: "flex-start" }}>
          {cfg.statuses.map((s, i) => {
            const done = dotIdx >= 0 && i < dotIdx;
            const now = i === dotIdx;
            const hot = statusHover === i;
            return (
              <div key={s} style={{ display: "flex", alignItems: "center", flex: i < cfg.statuses.length - 1 ? 1 : "0 0 auto", minWidth: 0 }}>
                <button type="button" disabled={!canEdit} onMouseEnter={() => setStatusHover(i)} onMouseLeave={() => setStatusHover((h) => (h === i ? null : h))} onClick={(e) => { stop(e); pickStatus(i, s); }} title={s}
                  style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 5, background: "none", border: "none", cursor: canEdit ? "pointer" : "default", padding: 0, flexShrink: 0, width: 78 }}>
                  <span style={{ width: 20, height: 20, borderRadius: "50%", display: "grid", placeItems: "center", color: "#fff", background: done ? accent : "var(--agent-surface)", border: now ? `2px solid ${accent}` : done ? "none" : `1.5px solid ${hot ? accent : "var(--agent-border-default)"}`, boxShadow: now ? `0 0 0 3px color-mix(in srgb, ${accent} 16%, transparent)` : "none", transition: "border-color .2s ease, transform .15s ease, background .2s ease", transform: hot && !now && !done ? "scale(1.1)" : "none" }}>
                    {done ? <Check size={11} weight="bold" /> : now ? <span style={{ width: 6, height: 6, borderRadius: "50%", background: accent }} /> : hot ? <span style={{ width: 5, height: 5, borderRadius: "50%", background: accent }} /> : null}
                  </span>
                  <span style={{ fontSize: 9.5, fontWeight: now ? 600 : 500, color: now ? accent : (done || hot) ? "var(--agent-text-secondary)" : "var(--agent-text-muted)", textAlign: "center", lineHeight: 1.2, transition: "color .15s ease" }}>{s}</span>
                </button>
                {i < cfg.statuses.length - 1 && (
                  <span style={{ flex: 1, height: 2, borderRadius: 2, background: "var(--agent-border-subtle)", margin: "0 -4px", marginBottom: 20, overflow: "hidden", position: "relative" }}>
                    <span style={{ position: "absolute", inset: 0, borderRadius: 2, background: accent, transformOrigin: "left center", transform: `scaleX(${i < lineIdx ? 1 : 0})`, transition: "transform .4s cubic-bezier(.4,0,.2,1)" }} />
                  </span>
                )}
              </div>
            );
          })}
        </div>
      </div>

      <div style={{ height: 1, background: "var(--agent-border-subtle)", margin: "0 12px" }} />

      {/* Details (left) + search notes (right) — two columns on a wide card, stacked
          when narrow via the .ph-grid container query. */}
      <div className="ph-grid">
        <div className="ph-col-main">

      {/* How they're placed (tags) — position-aware presets, single-select per
          group so conflicting ones fade when one is picked (critique #3). */}
      <div style={{ padding: "12px 12px 2px" }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 8, minHeight: 20 }}>
          <span style={PH_LABEL}>How they&rsquo;re placed</span>
          {canEdit && item.onSaveTags && !tagEditing && <PhAddLink onClick={(e) => { stop(e); openTags(); }}>Add tag</PhAddLink>}
        </div>
        {!tagEditing && item.nodeTags.length > 0 && (
          <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>{item.nodeTags.map((t) => <span key={t} style={PH_CHIP}>{t}</span>)}</div>
        )}
        {/* Empty prompt: tappable dashed preset chips. Tapping one selects it and
            opens the editor so more can be added before saving. */}
        {canEdit && item.onSaveTags && !tagEditing && item.nodeTags.length === 0 && (
          <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
            {cfg.tagGroups.flat().map((s) => (
              <button key={s} type="button" onClick={(e) => { stop(e); toggleTag(s); }}
                style={{ display: "inline-flex", alignItems: "center", gap: 5, minHeight: 28, boxSizing: "border-box", fontSize: 12.5, fontWeight: 500, padding: "0 12px", borderRadius: 999, background: "transparent", color: "var(--agent-text-muted)", border: "1px dashed var(--agent-border-default)", cursor: "pointer" }}>
                <Plus size={11} weight="bold" /> {s}
              </button>
            ))}
          </div>
        )}
        {canEdit && item.onSaveTags && (
          <div style={{ display: "grid", gridTemplateRows: tagEditing ? "1fr" : "0fr", transition: "grid-template-rows .32s cubic-bezier(.22,1,.36,1)" }}>
            <div style={{ overflow: "hidden", minHeight: 0, opacity: tagEditing ? 1 : 0, transition: "opacity .22s ease" }}>
              <div onClick={stop} onKeyDownCapture={tagsKeyDown}>
                {/* Grouped preset toggles — selected fill in; within a group where
                    one is chosen, the siblings fade (single-select / conflict). */}
                <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginBottom: 8 }}>
                  {cfg.tagGroups.flatMap((group) => group.map((s) => {
                    const sel = tagDraft.includes(s);
                    const groupHasSel = group.some((g) => tagDraft.includes(g));
                    const faded = !sel && groupHasSel;
                    return (
                      <button key={s} type="button" onClick={() => toggleTag(s)}
                        style={{ display: "inline-flex", alignItems: "center", gap: 5, minHeight: 28, boxSizing: "border-box", fontSize: 12.5, fontWeight: 500, padding: "0 12px", borderRadius: 999, cursor: "pointer", opacity: faded ? 0.4 : 1, transition: "opacity .2s ease, background .15s ease, border-color .15s ease",
                          background: sel ? "var(--agent-coral-bg-tint)" : "transparent",
                          color: sel ? "var(--agent-coral-deep)" : "var(--agent-text-muted)",
                          border: `1px ${sel ? "solid" : "dashed"} ${sel ? "var(--agent-coral-deep)" : "var(--agent-border-default)"}` }}>
                        {sel ? <Check size={11} weight="bold" /> : <Plus size={11} weight="bold" />} {s}
                      </button>
                    );
                  }))}
                </div>
                <div style={{ display: "flex", gap: 10, alignItems: "center", paddingBottom: 6 }}>
                  <div style={{ flex: 1, minWidth: 0 }}><TagInput value={tagDraft} onValueChange={setTagDraft} placeholder="Add a custom tag…" /></div>
                  <MorphConfirm mode={tagsDirty ? "save" : "cancel"} onSave={saveTags} onCancel={closeTags} busy={tagSaving} />
                </div>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* What they're after — a right-aligned "Add" link (in line with the header,
          like Add tag / Add a note) until there's something; then an inline field
          whose Save morphs in on change (critiques #2, #6, #15). */}
      <div style={{ padding: "12px 12px 2px" }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 8, minHeight: 20 }}>
          <span style={PH_LABEL}>What they&rsquo;re after</span>
          {canEdit && !showBriefField && <PhAddLink onClick={(e) => { stop(e); setBriefEditing(true); }}>Add what they&rsquo;re after</PhAddLink>}
        </div>
        {showBriefField ? (
          <div style={{ display: "flex", gap: 8, alignItems: "flex-start" }} onClick={stop}>
            <textarea autoFocus={briefEditing && !item.searchBrief} value={briefDraft} onChange={(e) => setBriefDraft(e.target.value)} placeholder="Area · budget · type · timeline" style={{ flex: 1, minHeight: 44, resize: "vertical", borderRadius: 10, border: "1px solid var(--agent-border-default)", background: "var(--agent-surface-elevated)", padding: "8px 10px", fontSize: 12.5, color: "var(--agent-text-primary)", fontFamily: "inherit", lineHeight: 1.45, outline: "none" }} />
            <div style={{ display: "grid", gridTemplateColumns: briefDirty ? "1fr" : "0fr", transition: "grid-template-columns .28s cubic-bezier(.22,1,.36,1)" }}>
              <div style={{ overflow: "hidden", opacity: briefDirty ? 1 : 0, transition: "opacity .2s ease" }}>
                <Button variant="primary" size="sm" style={CORAL_PRIMARY} onClick={() => { void saveBrief(); setBriefEditing(false); }} loading={briefSaving}>Save</Button>
              </div>
            </div>
          </div>
        ) : item.searchBrief ? (
          <p style={{ margin: 0, fontSize: 12.5, color: "var(--agent-text-secondary)", lineHeight: 1.5 }}>{item.searchBrief}</p>
        ) : null}
      </div>

      {/* Who to chase — the saved contact, else the client(s) pulled from our own
          adjacent sale (two states, critique #1); lists up to the first two people.
          Editing uses the canonical LabelInputs with validation + animated save. */}
      <div style={{ padding: "12px 12px 2px" }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 8, minHeight: 20 }}>
          <span style={PH_LABEL}>Who to chase</span>
          {canEdit && !editingContact && (
            (hasContact || hasPrefill)
              ? <button type="button" aria-label="Edit" onClick={(e) => { stop(e); openContact(hasContact ? undefined : prefill[0]); }} style={{ border: "none", background: "transparent", color: "var(--agent-text-muted)", cursor: "pointer", display: "grid", placeItems: "center" }}><PencilSimple size={13} /></button>
              : <PhAddLink onClick={(e) => { stop(e); openContact(); }}>Name the party</PhAddLink>
          )}
        </div>
        {editingContact ? (
          <div style={{ display: "grid", gap: 8 }} onClick={stop}>
            <FieldStack gap={14}>
              <LabelInput field="Party name" value={cName} onChange={(e) => setCName(e.target.value)} size="sm" fullWidth minBoxWidth={140} autoCapitalize="words" accent="var(--agent-coral-deep)" />
              <LabelInput field="Phone" type="tel" inputMode="tel" value={cPhone} onChange={(e) => setCPhone(e.target.value)} size="sm" fullWidth minBoxWidth={140} accent="var(--agent-coral-deep)" />
              <LabelInput field="Email" type="email" inputMode="email" value={cEmail} onChange={(e) => setCEmail(e.target.value)} size="sm" fullWidth minBoxWidth={140} accent={emailValid ? "var(--agent-coral-deep)" : "var(--agent-danger)"} />
            </FieldStack>
            {!emailValid && <span style={{ fontSize: 11, color: "var(--agent-danger)" }}>Enter a valid email address.</span>}
            <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
              <MorphConfirm mode={contactDirty && contactValid ? "save" : "cancel"} onSave={() => { void saveContact(); }} onCancel={() => setEditingContact(false)} busy={contactSaving} />
              <span style={{ fontSize: 11, color: "var(--agent-text-muted)" }}>{contactDirty && contactValid ? "Save" : "Close"}</span>
            </div>
          </div>
        ) : (hasContact || hasPrefill) ? (
          <div style={{ display: "grid", gap: 10 }}>
            {(hasContact ? [{ name: item.partyName, phone: item.contactPhone, email: item.contactEmail }] : prefill).map((p, idx) => (
              <div key={idx} style={{ display: "flex", alignItems: "center", gap: 10 }}>
                <ContactAvatar contact={{ name: p.name || "Party", roleType: cfg.chaseRole }} size={30} sideTint={cfg.chaseRole} />
                <div style={{ minWidth: 0 }}>
                  {p.name && <div style={{ fontSize: 12.5, fontWeight: 500, color: "var(--agent-text-primary)" }}>{p.name}</div>}
                  <div style={{ display: "flex", gap: 12, flexWrap: "wrap" }}>
                    {p.phone && <a href={`tel:${p.phone.replace(/[^\d+]/g, "")}`} onClick={stop} style={{ fontSize: 12, color: "var(--agent-text-secondary)", textDecoration: "none", fontVariantNumeric: "tabular-nums" }}>{p.phone}</a>}
                    {p.email && (item.onEmailParty
                      ? <button type="button" onClick={(e) => { stop(e); item.onEmailParty!(); }} style={{ fontSize: 12, color: "var(--agent-text-secondary)", background: "none", border: "none", cursor: "pointer", padding: 0, textAlign: "left" }}>{p.email}</button>
                      : <a href={`mailto:${p.email}`} onClick={stop} style={{ fontSize: 12, color: "var(--agent-text-secondary)", textDecoration: "none" }}>{p.email}</a>)}
                  </div>
                </div>
              </div>
            ))}
          </div>
        ) : null}
      </div>

        </div>{/* .ph-col-main */}

        <div className="ph-col-notes">
          {/* Search notes — the right column on a wide card; stacks under the
              details when narrow. */}
          <div style={{ padding: "12px 12px 2px" }}>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 8, minHeight: 20 }}>
              <span style={PH_LABEL}>Search notes</span>
              {canEdit && item.onAddNote && !noteAdding && <PhAddLink onClick={(e) => { stop(e); setNoteAdding(true); }}>Add a note</PhAddLink>}
            </div>
            {canEdit && item.onAddNote && (
              <div style={{ display: "grid", gridTemplateRows: noteAdding ? "1fr" : "0fr", transition: "grid-template-rows .3s cubic-bezier(.22,1,.36,1)" }}>
                <div style={{ overflow: "hidden", minHeight: 0, opacity: noteAdding ? 1 : 0, transition: "opacity .22s ease" }}>
                  <div style={{ display: "flex", gap: 8, alignItems: "stretch", paddingBottom: 12 }} onClick={stop}>
                    <textarea ref={noteRef} value={noteDraft} onChange={(e) => setNoteDraft(e.target.value)} placeholder="Where are they up to? (e.g. 'viewed 2 today, offering on the Old Harlow one')" style={{ flex: 1, resize: "none", borderRadius: 10, border: "1px solid var(--agent-border-default)", background: "var(--agent-surface-elevated)", padding: "8px 10px", fontSize: 12.5, color: "var(--agent-text-primary)", fontFamily: "inherit", lineHeight: 1.45, outline: "none" }} />
                    <div style={{ display: "flex", flexDirection: "column", justifyContent: "space-between", gap: 8 }}>
                      <Button variant="primary" size="sm" style={CORAL_PRIMARY} onClick={() => { void saveNote(); }}>Save</Button>
                      <Button variant="secondary" size="sm" onClick={() => { setNoteDraft(""); setNoteAdding(false); }}>Cancel</Button>
                    </div>
                  </div>
                </div>
              </div>
            )}
            {item.entries.length > 0 ? (
              <div>
                {item.entries.map((e, i) => {
                  const who = e.authorName?.trim() || "Progression team";
                  return (
                    <div key={e.id} style={{ padding: "11px 0", borderTop: i === 0 ? "none" : "1px solid var(--agent-border-subtle)" }}>
                      <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 6 }}>
                        {who === "TSP" ? <BrandMark size={20} /> : <UserAvatar user={{ name: who, image: e.authorImage }} size={20} />}
                        <span style={{ fontSize: 12.5, fontWeight: 500, color: "var(--agent-text-primary)" }}>{who}</span>
                        <span style={{ marginLeft: "auto", fontSize: 11.5, color: "var(--agent-text-muted)" }}>{fmtNoteDate(e.createdAt)}</span>
                      </div>
                      <p style={{ margin: 0, paddingLeft: 28, fontSize: 12.5, color: "var(--agent-text-secondary)", lineHeight: 1.5, whiteSpace: "pre-wrap" }}>{e.body}</p>
                    </div>
                  );
                })}
              </div>
            ) : !noteAdding ? (
              <div style={{ display: "flex", flexDirection: "column", alignItems: "center", textAlign: "center", padding: "22px 10px 10px", color: "var(--agent-text-muted)" }}>
                <Note size={24} weight="duotone" />
                <div style={{ fontSize: 12.5, fontWeight: 600, color: "var(--agent-text-secondary)", marginTop: 8 }}>No search notes yet</div>
                <div style={{ fontSize: 11.5, marginTop: 2 }}>Keep track of their property search here.</div>
              </div>
            ) : null}
          </div>
        </div>{/* .ph-col-notes */}
      </div>{/* .ph-grid */}

      {/* Footer — last-update stamp (left) + chase (opens the composer, critique
          #14) + convert (label + CTA change with position / status). */}
      <div style={{ display: "flex", alignItems: "center", gap: 10, padding: "14px 12px", flexWrap: "wrap" }} onClick={stop}>
        {lastUpdate && <span style={{ fontSize: 11.5, color: "var(--agent-text-muted)" }}>Last update {fmtAgo(lastUpdate)}</span>}
        <div style={{ marginLeft: "auto", display: "flex", gap: 8 }}>
          {canEdit && item.onEmailParty && <Button variant="secondary" size="sm" onClick={() => item.onEmailParty!()}><EnvelopeSimple size={15} /> Chase for an update</Button>}
          {item.onConvert && <Button variant="primary" size="sm" style={CORAL_PRIMARY} onClick={item.onConvert}>{found ? cfg.convertReady : cfg.convertIdle} <ArrowRight size={13} weight="bold" /></Button>}
        </div>
      </div>
    </div>
  );
}

export function ChainMapPanel({
  items,
  selectedId,
  onSelect,
  onInvite,
  onAddBelow,
  onAddPlaceholder,
  chainComplete = false,
  busyInviteId,
  actions = {},
}: {
  items: ChainMapPanelItem[];
  selectedId: string | null;
  onSelect: (id: string) => void;
  onInvite?: (linkId: string) => void;
  onAddBelow?: () => void;
  // Add an empty "looking for a property" placeholder node at the chain bottom.
  onAddPlaceholder?: () => void;
  // When the chain is marked complete, the "add" affordances fall away (nothing
  // more to add), tightening the list up.
  chainComplete?: boolean;
  busyInviteId?: string | null;
  actions?: ChainMapActions;
}) {
  const selRef = useRef<HTMLDivElement>(null);
  const addTag = useGlassTag("chain-add-btn", "Chain · add sale button");

  useEffect(() => {
    if (selectedId) selRef.current?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [selectedId]);

  if (items.length === 0) {
    return <p className="cmp-empty">No properties to place on the map yet.</p>;
  }

  return (
    <div className="cmp-list">
      {items.map((it) => (
        <Fragment key={it.id}>
          {/* Grow a column upward. The spine (depth 0) keeps its clear "+ Add sale
              above" button; branch columns use the discoverable "+" circle instead,
              so the tree stays clean — the same circle as insert-between. */}
          {!chainComplete && it.canColumnAdd && actions.onColumnAdd && (
            it.depth === 0 ? (
              <TreeRow depth={0} spacing="tight" railThrough={it.forkParent}>
                <div style={actions.onColumnAddPlaceholder ? { display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 } : undefined}>
                  <button type="button" {...addTag.props} className={`chain-addbtn chain-addbtn-above cmp-coladd ${addTag.className}`} onClick={() => actions.onColumnAdd!(it.id)}>+ Add sale above</button>
                  {actions.onColumnAddPlaceholder && (
                    <button type="button" className="chain-addbtn chain-addbtn-above" style={{ borderStyle: "dashed" }} onClick={() => actions.onColumnAddPlaceholder!(it.id)} title="Add an empty 'looking for a property' slot at the top">+ Add placeholder</button>
                  )}
                </div>
              </TreeRow>
            ) : (
              <TreeRow depth={it.depth} spacing="none" railThrough={it.forkParent} railCap="none">
                <InsertStrip onClick={() => actions.onColumnAdd!(it.id)} label="Add a sale above" />
              </TreeRow>
            )
          )}
          {/* Insert between two sales in the same branch (a real adjacent pair). On a
              fork sale this thin row also carries the rail down to the card. */}
          {!chainComplete && it.canInsertAbove && actions.onInsert && (
            <TreeRow depth={it.depth} spacing="none" railThrough={it.forkParent}>
              <InsertStrip onClick={() => actions.onInsert!(it.id, "above")} />
            </TreeRow>
          )}
          <TreeRow depth={it.depth} railCap={it.branchTop && it.depth > 0 ? "top" : undefined}>
            {it.isPlaceholder ? (
              <PlaceholderRow
                item={it}
                selected={it.id === selectedId}
                innerRef={it.id === selectedId ? selRef : undefined}
                onSelect={onSelect}
                actions={actions}
              />
            ) : (
              <PanelRow
                item={it}
                selected={it.id === selectedId}
                innerRef={it.id === selectedId ? selRef : undefined}
                busyInviteId={busyInviteId}
                onSelect={onSelect}
                onInvite={onInvite}
                actions={actions}
              />
            )}
          </TreeRow>
        </Fragment>
      ))}

      {!chainComplete && (onAddBelow || onAddPlaceholder) && (
        <div style={onAddBelow && onAddPlaceholder ? { display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 } : undefined}>
          {onAddBelow && <button type="button" {...addTag.props} className={`chain-addbtn chain-addbtn-below ${addTag.className}`} onClick={onAddBelow}>+ Add sale below</button>}
          {onAddPlaceholder && (
            <button
              type="button"
              className="chain-addbtn chain-addbtn-below"
              style={{ borderStyle: "dashed" }}
              onClick={onAddPlaceholder}
              title="Add an empty 'looking for a property' slot to fill in later"
            >
              + Add placeholder
            </button>
          )}
        </div>
      )}
    </div>
  );
}
