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
import { User, Phone, EnvelopeSimple, Briefcase, PencilSimple, Plus, Tag } from "@phosphor-icons/react";
import { useAiEnabled } from "@/components/ai/AiEnabledProvider";
import { SolicitorPicker, type SolicitorSelection } from "@/components/solicitors/SolicitorPicker";
import { TagInput } from "@/components/ui/TagInput";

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
  // Rendered with a friendly label + "Add details" CTA rather than a blank card.
  isPlaceholder: boolean;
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
  if (item.canEdit && actions.onEdit) rows.push({ label: "Edit details", onClick: () => actions.onEdit!(item.id) });
  if (item.canAddOnward && actions.onAddOnward) rows.push({ label: "Add onward purchase", onClick: () => actions.onAddOnward!(item.id) });
  if (item.canMoveUp && actions.onMoveUp) rows.push({ label: "Move up", onClick: () => actions.onMoveUp!(item.id) });
  if (item.canMoveDown && actions.onMoveDown) rows.push({ label: "Move down", onClick: () => actions.onMoveDown!(item.id) });
  if (item.chaseDir && actions.onChase && aiOn) rows.push({ label: "Chase agent", onClick: () => actions.onChase!(item.id) });
  if (item.canUploadPhoto && actions.onUploadPhoto) rows.push({ label: item.photoUrl ? "Change photo" : "Add photo", onClick: () => fileRef.current?.click() });
  if (item.canEdit && actions.onCopyShare) rows.push({ label: "Copy share link", onClick: () => actions.onCopyShare!(item.id) });
  if (item.canEdit && item.hasShareLink && actions.onRevokeShare) rows.push({ label: "Revoke share link", onClick: () => actions.onRevokeShare!(item.id) });
  if (item.canEdit && actions.onRemove) rows.push({ label: "Remove", danger: true, onClick: () => actions.onRemove!(item.id) });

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

      {/* Node-tag pills (own-side) — shown in the body when not editing; they stay
          put when the editor below collapses on save. */}
      {!tagEditing && item.nodeTags.length > 0 && (
        <div style={{ display: "flex", flexWrap: "wrap", gap: 5, padding: "2px 12px 0" }}>
          {item.nodeTags.map((t) => (
            <span key={t} style={{ fontSize: 10.5, fontWeight: 600, padding: "2px 8px", borderRadius: 999, background: "var(--agent-hover-shade)", color: "var(--agent-text-secondary)", border: "0.5px solid var(--agent-border-default)", whiteSpace: "nowrap" }}>{t}</span>
          ))}
        </div>
      )}

      {item.solicitors && item.onSaveSolicitor && item.onRemoveSolicitor && (
        <SolicitorsRow
          solicitors={item.solicitors}
          busy={!!item.solicitorBusy}
          onSave={item.onSaveSolicitor}
          onRemove={item.onRemoveSolicitor}
        />
      )}

      {/* Node-tag editor — sits BELOW the solicitors. Height + opacity spring in/out
          (0fr↔1fr), so it animates open and, on save, collapses while the pills above
          remain. Full-width TagInput with the morph ✕↔✓ circle on its right — the
          exact control the Timeline card + the add-sale form use. */}
      {item.canEditTags && item.onSaveTags && (
        <div style={{ margin: "0 12px", display: "grid", gridTemplateRows: tagEditing ? "1fr" : "0fr", transition: "grid-template-rows .32s cubic-bezier(.22,1,.36,1)" }}>
          <div style={{ overflow: "hidden", minHeight: 0, opacity: tagEditing ? 1 : 0, transition: "opacity .22s ease" }}>
            <div style={{ display: "flex", gap: 10, alignItems: "flex-start", padding: "10px 0 12px" }}>
              <div style={{ flex: 1, minWidth: 0 }}>
                <TagInput value={tagDraft} onValueChange={setTagDraft} placeholder="Add a tag (chain-free, cash buyer…)" />
                {tagErr && <span style={{ fontSize: 11.5, color: "var(--agent-danger)", display: "block", marginTop: 4 }}>{tagErr}</span>}
              </div>
              <div style={{ paddingTop: 4, flexShrink: 0 }}>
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

export function ChainMapPanel({
  items,
  selectedId,
  onSelect,
  onInvite,
  onAddBelow,
  onAddPlaceholder,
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
          {it.canColumnAdd && actions.onColumnAdd && (
            it.depth === 0 ? (
              <TreeRow depth={0} spacing="tight" railThrough={it.forkParent}>
                <button type="button" {...addTag.props} className={`chain-addbtn chain-addbtn-above cmp-coladd ${addTag.className}`} onClick={() => actions.onColumnAdd!(it.id)}>+ Add sale above</button>
              </TreeRow>
            ) : (
              <TreeRow depth={it.depth} spacing="none" railThrough={it.forkParent} railCap="none">
                <InsertStrip onClick={() => actions.onColumnAdd!(it.id)} label="Add a sale above" />
              </TreeRow>
            )
          )}
          {/* Insert between two sales in the same branch (a real adjacent pair). On a
              fork sale this thin row also carries the rail down to the card. */}
          {it.canInsertAbove && actions.onInsert && (
            <TreeRow depth={it.depth} spacing="none" railThrough={it.forkParent}>
              <InsertStrip onClick={() => actions.onInsert!(it.id, "above")} />
            </TreeRow>
          )}
          <TreeRow depth={it.depth} railCap={it.branchTop && it.depth > 0 ? "top" : undefined}>
            <PanelRow
              item={it}
              selected={it.id === selectedId}
              innerRef={it.id === selectedId ? selRef : undefined}
              busyInviteId={busyInviteId}
              onSelect={onSelect}
              onInvite={onInvite}
              actions={actions}
            />
          </TreeRow>
        </Fragment>
      ))}

      {(onAddBelow || onAddPlaceholder) && (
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
