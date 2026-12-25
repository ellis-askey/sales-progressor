"use client";

// Preferred partners can be managed here until sales populate the directory.
import { useState } from "react";
import Link from "next/link";
import { Plus, UserCircle, Bank, LinkSimple, ArrowRight, Check, PencilSimple, Trash } from "@phosphor-icons/react";
import { EmptyStateLayout, EmptyStateHero, EmptyStateCard } from "@/components/agent/empty-state/EmptyState";
import { PartnerPopup } from "@/components/agent/partners/PartnerPopup";
import { BrokerForm, type PreferredBroker } from "@/components/agent/PreferredBrokerSettings";
import { AddSolicitorForm, type AddedSolicitor } from "@/components/agent/partners/AddSolicitorForm";
import type { FeeVatTreatment } from "@prisma/client";
import { removePreferredBrokerAction } from "@/app/actions/brokers";
import { removeRecommendedSolicitorAction } from "@/app/actions/solicitors";

type RecommendedFirm = { firmId: string; firmName: string; defaultReferralFeePence: number | null; defaultReferralFeeVat: FeeVatTreatment };
type AllFirm = { id: string; name: string };
type PopupMode = "chooser" | "broker" | "solicitor";

function AddButton({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className="agent-btn agent-btn-secondary agent-btn-sm">
      {label}
    </button>
  );
}

function DoneRow({ name, tone }: { name: string; tone?: string }) {
  return (
    <span style={{ display: "flex", alignItems: "center", gap: 7, minWidth: 0 }}>
      <Check size={14} weight="bold" style={{ color: tone ? `rgb(${tone})` : "var(--agent-coral-deep)", flexShrink: 0 }} />
      <span style={{ fontSize: 14, fontWeight: 600, color: "var(--agent-text-primary)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{name}</span>
    </span>
  );
}

// Small square icon button used for edit / remove on the filled partner rows.
function CardIconButton({ title, onClick, danger, disabled, children }: {
  title: string;
  onClick: () => void;
  danger?: boolean;
  disabled?: boolean;
  children: React.ReactNode;
}) {
  const [hover, setHover] = useState(false);
  const color = disabled
    ? "var(--agent-text-disabled, rgba(15,23,42,0.3))"
    : hover
      ? (danger ? "#f05252" : "var(--agent-coral-deep)")
      : "var(--agent-text-muted)";
  return (
    <button
      type="button"
      title={title}
      aria-label={title}
      onClick={onClick}
      disabled={disabled}
      onMouseEnter={() => setHover(true)}
      onMouseLeave={() => setHover(false)}
      style={{
        display: "inline-flex", alignItems: "center", justifyContent: "center",
        width: 36, height: 36, borderRadius: "50%", flexShrink: 0,
        border: "none", cursor: disabled ? "default" : "pointer", color,
        background: hover && !disabled ? (danger ? "rgba(240,82,82,0.1)" : "rgba(var(--agent-coral-rgb),0.1)") : "transparent",
        transition: "background 120ms ease, color 120ms ease",
      }}
    >
      {children}
    </button>
  );
}

export function PartnersEmptyState({
  initialBroker,
  initialRecommended,
  allFirms,
  canCreateSale,
  preview = false,
}: {
  initialBroker: PreferredBroker | null;
  initialRecommended: RecommendedFirm[];
  allFirms: AllFirm[];
  canCreateSale: boolean;
  preview?: boolean;
}) {
  const [broker, setBroker] = useState<PreferredBroker | null>(initialBroker);
  const [recommended, setRecommended] = useState<RecommendedFirm[]>(initialRecommended);
  const [popupOpen, setPopupOpen] = useState(false);
  const [mode, setMode] = useState<PopupMode>("chooser");
  // The recommended firm being edited (null = adding a fresh one).
  const [editingSolicitor, setEditingSolicitor] = useState<RecommendedFirm | null>(null);
  const [removingBroker, setRemovingBroker] = useState(false);
  const [removingFirmId, setRemovingFirmId] = useState<string | null>(null);

  function open(m: PopupMode) { setEditingSolicitor(null); setMode(m); setPopupOpen(true); }
  function editSolicitor(r: RecommendedFirm) { setEditingSolicitor(r); setMode("solicitor"); setPopupOpen(true); }
  const close = () => setPopupOpen(false);

  async function removeBroker() {
    if (preview) return;
    setRemovingBroker(true);
    try { await removePreferredBrokerAction(); setBroker(null); }
    finally { setRemovingBroker(false); }
  }
  async function removeSolicitor(firmId: string) {
    if (preview) return;
    setRemovingFirmId(firmId);
    try {
      await removeRecommendedSolicitorAction(firmId);
      setRecommended((prev) => prev.filter((r) => r.firmId !== firmId));
    } finally { setRemovingFirmId(null); }
  }

  const title = mode === "broker" ? (broker ? "Edit mortgage broker" : "Add mortgage broker")
    : mode === "solicitor" ? (editingSolicitor ? "Edit solicitor firm" : "Add solicitor firm")
    : "Add a preferred partner";
  // Directory context (the agency's own partners), so this is deliberately NOT
  // the "…helping with this purchase" line the per-sale broker modal uses.
  const subtitle = mode === "broker"
    ? (broker ? "Update your agency's mortgage broker." : "The mortgage broker your agency works with.")
    : mode === "solicitor"
      ? (editingSolicitor ? "Update this recommended firm." : "A firm you recommend to clients.")
      : "Save a professional your agency works with.";

  return (
    <>
      <EmptyStateLayout
        ghost="partners"
        hero={
          <EmptyStateHero
            title="Set up the partners you work with"
            subtext="Save your preferred mortgage broker and recommended solicitors so they’re ready to use on your next sale."
            cta={<>
              <button type="button" onClick={() => open("chooser")} className="agent-btn agent-btn-primary agent-btn-md">
                <Plus size={16} weight="bold" />
                Add a preferred partner
              </button>
              {canCreateSale && <Link href="/agent/transactions/new" className="agent-btn agent-btn-secondary agent-btn-md">
                Add your first sale
              </Link>}
            </>}
          />
        }
        aside={<>
          {/* Mortgage broker */}
          <EmptyStateCard
            glassId="empty-partners-broker"
            label="Partners empty · Mortgage broker"
            tint="coral"
            icon={<UserCircle weight="regular" />}
            title={broker ? "Preferred mortgage broker" : "Set your mortgage broker"}
            desc="Choose your preferred broker for new sales and track referral fees in your analytics."
            cta={broker
              ? (
                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, padding: "5px 6px 5px 12px", borderRadius: 9, background: "rgba(var(--agent-coral-rgb),0.08)", border: "1px solid rgba(var(--agent-coral-rgb),0.20)" }}>
                  <DoneRow name={broker.firmName} />
                  <span style={{ display: "flex", gap: 2, flexShrink: 0 }}>
                    <CardIconButton title="Edit" onClick={() => open("broker")}><PencilSimple size={15} /></CardIconButton>
                    <CardIconButton title="Remove" danger disabled={removingBroker} onClick={removeBroker}><Trash size={15} /></CardIconButton>
                  </span>
                </div>
              )
              : <AddButton label="Add mortgage broker" onClick={() => open("broker")} />}
          />

          {/* Solicitor firms */}
          <EmptyStateCard
            glassId="empty-partners-solicitor"
            label="Partners empty · Solicitor firms"
            tint="blue"
            icon={<Bank weight="regular" />}
            title={recommended.length ? "Recommended solicitors" : "Recommend solicitor firms"}
            desc="Add the firms you recommend to clients and set a default referral fee for each one."
            cta={recommended.length > 0
              ? (
                <div className="partner-firms" style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                  {recommended.map((r) => (
                    <div key={r.firmId} style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, padding: "4px 6px 4px 12px", borderRadius: 9, background: "rgba(59,130,246,0.07)", border: "1px solid rgba(59,130,246,0.18)" }}>
                      <DoneRow name={r.firmName} tone="59,130,246" />
                      <span style={{ display: "flex", gap: 2, flexShrink: 0 }}>
                        <CardIconButton title="Edit" onClick={() => editSolicitor(r)}><PencilSimple size={15} /></CardIconButton>
                        <CardIconButton title="Remove" danger disabled={removingFirmId === r.firmId} onClick={() => removeSolicitor(r.firmId)}><Trash size={15} /></CardIconButton>
                      </span>
                    </div>
                  ))}
                  <AddButton label="Add another firm" onClick={() => open("solicitor")} />
                </div>
              )
              : <AddButton label="Add solicitor firm" onClick={() => open("solicitor")} />}
          />

          {/* Network builds itself — info only, no CTA */}
          <EmptyStateCard
            glassId="empty-partners-network"
            label="Partners empty · Network builds itself"
            tint="green"
            icon={<LinkSimple weight="regular" />}
            title="Your network builds itself"
            desc="Solicitors and brokers involved in your sales appear automatically, keeping your contacts in one place."
          />
        </>}
      />

      {/* Add popup — chooser → the matching form */}
      <PartnerPopup glass open={popupOpen} onClose={close} ariaLabel={title} title={title} subtitle={subtitle}>
        {mode === "chooser" && (
          <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
            <p style={{ margin: "0 0 2px", fontSize: 14, color: "var(--agent-text-secondary)" }}>Who would you like to add?</p>
            <ChooserOption
              tint={{ bg: "rgba(var(--agent-coral-rgb),0.12)", fg: "var(--agent-coral-deep)" }}
              icon={<UserCircle size={24} weight="regular" />}
              title="Mortgage broker"
              desc="The broker your agency works with"
              onClick={() => setMode("broker")}
            />
            <ChooserOption
              tint={{ bg: "rgba(59,130,246,0.12)", fg: "#2f74e0" }}
              icon={<Bank size={24} weight="regular" />}
              title="Solicitor firm"
              desc="A firm you recommend to clients"
              onClick={() => setMode("solicitor")}
            />
          </div>
        )}

        {preview && mode !== "chooser" && <p role="status">Preview only. Open Partners to save changes.</p>}
        {mode !== "chooser" && <fieldset disabled={preview} style={{ border: 0, padding: 0, margin: 0, minWidth: 0 }}>
        {mode === "broker" && (
          <BrokerForm
            initial={broker}
            isEdit={!!broker}
            onCancel={close}
            onSaved={(b) => { setBroker(b); close(); }}
          />
        )}

        {mode === "solicitor" && (
          <AddSolicitorForm
            allFirms={allFirms}
            // Exclude firms already recommended, except the one being edited.
            excludeFirmIds={recommended.map((r) => r.firmId).filter((id) => id !== editingSolicitor?.firmId)}
            initialFirm={editingSolicitor ? { id: editingSolicitor.firmId, name: editingSolicitor.firmName } : undefined}
            initialFee={editingSolicitor?.defaultReferralFeePence ?? null}
            isEdit={!!editingSolicitor}
            onAdded={(f: AddedSolicitor) => {
              setRecommended((prev) => {
                const exists = prev.some((r) => r.firmId === f.firmId);
                return exists ? prev.map((r) => (r.firmId === f.firmId ? f : r)) : [...prev, f];
              });
              close();
            }}
            onCancel={close}
          />
        )}
        </fieldset>}
      </PartnerPopup>
    </>
  );
}

function ChooserOption({
  tint, icon, title, desc, onClick,
}: {
  tint: { bg: string; fg: string };
  icon: React.ReactNode;
  title: string;
  desc: string;
  onClick: () => void;
}) {
  const [hover, setHover] = useState(false);
  return (
    <button
      type="button"
      onClick={onClick}
      onMouseEnter={() => setHover(true)}
      onMouseLeave={() => setHover(false)}
      style={{
        // stretch so the icon circle spans the full text height (title top → subtext bottom).
        display: "flex", alignItems: "stretch", gap: 18, width: "100%", textAlign: "left",
        padding: "14px 16px", borderRadius: 12, cursor: "pointer",
        background: hover ? "rgba(var(--agent-coral-rgb),0.04)" : "var(--agent-surface-glass)",
        border: "1px solid var(--agent-border-subtle)",
        transition: "border-color 150ms ease, background 150ms ease",
      }}
    >
      {/* Circle tracks the row height and stays round. The outer span stretches
          to the row height (a flex item); the inner takes height:100% +
          aspect-ratio:1 in a plain block context, where height→width transfers
          (it doesn't for a flex item on the main axis, which gave an oval). */}
      <span style={{ alignSelf: "stretch", flexShrink: 0 }}>
        <span style={{ height: "100%", aspectRatio: "1", borderRadius: "50%", background: tint.bg, color: tint.fg, display: "flex", alignItems: "center", justifyContent: "center" }}>
          {icon}
        </span>
      </span>
      <span style={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column", justifyContent: "center", gap: 2 }}>
        <span style={{ fontSize: 16, fontWeight: 600, color: "var(--agent-text-primary)", lineHeight: 1.25 }}>{title}</span>
        <span style={{ fontSize: 14, color: "var(--agent-text-secondary)", lineHeight: 1.45 }}>{desc}</span>
      </span>
      <ArrowRight
        size={16}
        weight="bold"
        style={{
          alignSelf: "center",
          color: hover ? "var(--agent-coral-deep)" : "var(--agent-text-muted)",
          flexShrink: 0,
          transform: hover ? "translateX(4px)" : "translateX(0)",
          transition: "transform 150ms ease, color 150ms ease",
        }}
      />
    </button>
  );
}
