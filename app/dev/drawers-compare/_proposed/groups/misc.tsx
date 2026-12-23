"use client";

// Proposed GlassDrawer impls — "misc" group (onward-nudge / partner-popup /
// add-solicitor / enquiry-log / feedback / demo-explore + embedded confirms).
// Mirrors the /dev/sheets fixtures exactly, adding `glass` so each proposed
// entry renders the production component on the forward GlassDrawer surface.
// See app/dev/drawers-compare/_proposed/groups/<name>.tsx build spec (critique
// #271).

import { useEffect } from "react";
import type { ProposedEntry } from "../types";

import { OnwardNudgeModal } from "@/components/transaction/OnwardNudgeModal";
import { PartnerPopup } from "@/components/agent/partners/PartnerPopup";
import { BrokerForm } from "@/components/agent/PreferredBrokerSettings";
import { AddSolicitorModal } from "@/components/enquiries/AddSolicitorModal";
import { EnquiryLogSheet } from "@/components/enquiries/EnquiryLogSheet";
import { FeedbackWidget } from "@/components/feedback/FeedbackWidget";
import { useDemoExplore } from "@/components/transactions-v2/useDemoExplore";
import { AttentionCard } from "@/components/hub/AttentionCard";
import { EnquiriesTriageList } from "@/components/enquiries/EnquiriesTriageList";

import {
  DEMO_TX_ID,
  ADDRESS,
  LONG_ADDRESS,
  NAME,
  FIRM,
  LONG_FIRM,
  EMAIL,
  LONG_EMAIL,
  PRICE_PENCE,
  DATE_TODAY,
  DATE_PAST,
  noop,
} from "@/app/dev/sheets/_registry/fixtures";

import type { ExpiredHoldItem } from "@/lib/services/hub";
import type { OpenEnquiryRow } from "@/lib/services/enquiries";

// ── Local fixtures (mirror the non-exported consts in the /dev/sheets modals
// registry; redefined here so this fragment is self-contained — the build spec
// forbids editing anything under app/dev/sheets/_registry/). ─────────────────

// AttentionCard take-off-hold: two expired holds put the resume chooser on
// screen. Page-decorated items (photoUrl already signed, or null → icon).
const ATTENTION_HOLDS: Array<ExpiredHoldItem & { photoUrl: string | null }> = [
  {
    transactionId: DEMO_TX_ID,
    propertyAddress: ADDRESS,
    plannedEndAt: new Date(DATE_PAST),
    startedAt: new Date("2026-08-01"),
    agencyName: "Hartwell & Co",
    reason: "Probate pending",
    placedByName: NAME,
    photoStoragePath: null,
    photoUrl: null,
  },
  {
    transactionId: "demo-transaction-0001",
    propertyAddress: LONG_ADDRESS,
    plannedEndAt: new Date(DATE_PAST),
    startedAt: new Date("2026-07-15"),
    agencyName: null,
    reason: null,
    placedByName: null,
    photoStoragePath: null,
    photoUrl: null,
  },
];

// EnquiriesTriageList drag-to-stage: one open loop in each court, so both drag
// directions on the court slider are reachable.
const ENQUIRY_ROWS: OpenEnquiryRow[] = [
  {
    transactionId: DEMO_TX_ID,
    address: ADDRESS,
    photoStoragePath: null,
    price: PRICE_PENCE,
    tenure: "freehold",
    currentlyWith: "seller_solicitor",
    status: "chasing",
    quietSince: new Date(DATE_PAST),
    quietDays: 6,
    chaseCount: 2,
    outstandingNote: "Replies to 12 enquiries outstanding",
    expectedDate: null,
    restingUntil: null,
    restingReason: null,
    awaitingPack: false,
    canHoldForPack: false,
    needsAttention: true,
    stalled: false,
    nextChaseAt: new Date(DATE_TODAY),
    chaseBar: { stage: "chase", progress: 0.8 },
    openedAt: new Date("2026-08-05"),
    partial: false,
    attentionBucket: "needChecking",
    lastMovement: { note: "Chased the seller's solicitor by phone", kind: "chased", occurredAt: new Date(DATE_PAST), byName: NAME },
    clientNames: NAME,
    vendorSolicitor: FIRM,
    purchaserSolicitor: LONG_FIRM,
    vendorSolicitorEmail: EMAIL,
    purchaserSolicitorEmail: LONG_EMAIL,
    parties: [
      { id: "vsol", label: FIRM, side: "vendor", kind: "solicitor" },
      { id: "psol", label: LONG_FIRM, side: "purchaser", kind: "solicitor" },
      { id: "demo-c-vendor", label: NAME, side: "vendor", kind: "client", contactId: "demo-c-vendor", email: "priya.c@example.com" },
    ],
  },
  {
    transactionId: "demo-transaction-0001",
    address: LONG_ADDRESS,
    photoStoragePath: null,
    price: 32500000,
    tenure: "leasehold",
    currentlyWith: "buyer_solicitor",
    status: "chasing",
    quietSince: new Date(DATE_PAST),
    quietDays: 3,
    chaseCount: 0,
    outstandingNote: null,
    expectedDate: null,
    restingUntil: null,
    restingReason: null,
    awaitingPack: false,
    canHoldForPack: true,
    needsAttention: false,
    stalled: false,
    nextChaseAt: null,
    chaseBar: { stage: "chase", progress: 0.35 },
    openedAt: new Date("2026-08-12"),
    partial: false,
    attentionBucket: "awaiting",
    lastMovement: { note: "Replies received in full", kind: "replies_received", occurredAt: new Date(DATE_PAST), byName: null },
    clientNames: "Tom & Rebecca Whitfield",
    vendorSolicitor: FIRM,
    purchaserSolicitor: LONG_FIRM,
    vendorSolicitorEmail: EMAIL,
    purchaserSolicitorEmail: LONG_EMAIL,
    parties: [
      { id: "vsol", label: FIRM, side: "vendor", kind: "solicitor" },
      { id: "psol", label: LONG_FIRM, side: "purchaser", kind: "solicitor" },
    ],
  },
];

// useDemoExplore is a hook returning { launch, node }; this thin harness mounts
// it the way DemoHeroCard / AllFilesEmptyState do, auto-launching the intro on
// mount — here with the forward GlassDrawer intro. Mirrors the /dev/sheets
// DemoExploreHarness (non-exported there), with glass threaded in.
function DemoExploreGlassHarness() {
  const { launch, node } = useDemoExplore({ glass: true });
  useEffect(() => {
    launch();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return <>{node}</>;
}

export const GROUP_MISC: Record<string, ProposedEntry> = {
  "modal-onward-nudge": {
    version: 1,
    width: 600,
    differences: [
      "Coral SheetBand header (kicker 'Review and send' + title 'Email to your client') -> frosted GlassDrawer header; kicker folded into the subtitle, no icon",
      "Body (recipient chip, editable subject/opening/message, sandboxed live preview) + Cancel/Send footer unchanged; width preserved at 600",
      "Legacy portal + bespoke backdrop/exit animation -> GlassDrawer's portal, scrim and exit; dismissOnBackdrop gated while sending; zLayer default (legacy raw z-index 999 has no exact token)",
    ],
    render: (ctx) => (
      <OnwardNudgeModal
        transactionId={DEMO_TX_ID}
        contactId="demo-c-vendor"
        direction={ctx.stateId === "related-update" ? "related" : "onward"}
        mode={ctx.stateId === "related-update" ? "update" : "setup"}
        onClose={ctx.onClose}
        onSent={noop}
        glass
      />
    ),
  },
  "modal-partner-popup": {
    version: 1,
    differences: [
      "Responsive partner shell (centred card desktop / bottom sheet mobile) -> GlassDrawer mode='modal', which is itself centred on desktop and a bottom sheet on phones",
      "SheetBand title + subtitle -> GlassDrawer header (same title/subtitle values); the add-broker form body is unchanged; default width",
      "GlassDrawer owns the mount/exit lifecycle, scroll-lock, Escape and backdrop in place of the popup's bespoke machinery",
    ],
    render: (ctx) => (
      <PartnerPopup
        open={ctx.open}
        onClose={ctx.onClose}
        ariaLabel="Add mortgage broker"
        title="Add mortgage broker"
        subtitle="The mortgage broker your agency works with."
        glass
      >
        <BrokerForm initial={null} isEdit={false} onCancel={ctx.onClose} onSaved={() => ctx.onClose()} />
      </PartnerPopup>
    ),
  },
  "modal-add-solicitor": {
    version: 1,
    differences: [
      "Bespoke .enq-addsol popup -> GlassDrawer mode='modal'; title 'Add the {side} solicitor' + subtitle 'Saved to the file too' move to the GlassDrawer header (no icon)",
      "SolicitorPicker body + Cancel/Add-solicitor footer (kept in the .enq-calllog-actions flex row) unchanged; default width",
      "dismissOnBackdrop gated while saving; GlassDrawer scrim/exit replace the overlay's is-closing animation",
    ],
    render: (ctx) => (
      <AddSolicitorModal
        transactionId={DEMO_TX_ID}
        side={ctx.stateId === "purchaser" ? "purchaser" : "vendor"}
        onAdded={() => ctx.onClose()}
        onClose={ctx.onClose}
        glass
      />
    ),
  },
  "modal-enquiry-log-sheet": {
    version: 1,
    differences: [
      "Centred-popup / bottom-sheet log sheet -> GlassDrawer mode='modal'; 'Log a call'/'Log an email' title + 'Saved to this file's activity log too' subtitle to the header",
      "The address line that sat under the legacy header moves into the body (first node); who-with + outcome + note body and Cancel/Log footer unchanged; default width",
      "The inline add-solicitor pop-up it can open is threaded glass too, so the preview stays coherent (AddSolicitorModal owns that glass branch)",
    ],
    render: (ctx) => (
      <EnquiryLogSheet
        mode={ctx.stateId === "email" ? "email" : "phone"}
        transactionId={DEMO_TX_ID}
        address={ADDRESS}
        parties={[
          { id: "vsol", label: FIRM, side: "vendor", kind: "solicitor" },
          { id: "psol", label: LONG_FIRM, side: "purchaser", kind: "solicitor" },
          { id: "demo-c1", label: NAME, side: "purchaser", kind: "client", contactId: "demo-c1", email: EMAIL },
        ]}
        defaultPartyId="vsol"
        busy={false}
        onSubmit={async () => { ctx.onClose(); return { ok: true }; }}
        onClose={ctx.onClose}
        glass
      />
    ),
  },
  "modal-feedback-widget": {
    version: 1,
    differences: [
      "glass threaded ONLY to the panel the floating trigger opens; the trigger pill and its floating-deck behaviour are left exactly as production",
      "Coral Ribbon / neutral portal header -> GlassDrawer header; per-stage title+subtitle (Support & feedback / category title); success + error stages keep their own in-body heading under a stable 'Support & feedback' frame",
      "JUDGEMENT: the form stage's Back control has nowhere to live in the GlassDrawer header, so a glass-only 'Back' row sits at the top of the form body; default width",
    ],
    render: () => <FeedbackWidget glass />,
  },
  "modal-demo-explore": {
    version: 1,
    width: 600,
    differences: [
      "JUDGEMENT: useDemoExplore is a hook (no props), so glass rides in as a useDemoExplore({ glass: true }) option mounted via a local harness, mirroring the /dev/sheets DemoExploreHarness",
      "JUDGEMENT: the bespoke landscape two-pane intro folds into a single-column GlassDrawer modal: headline -> title, promo copy -> subtitle, live DemoSalePreview -> body, Explore CTA + sample-data note -> footer; width 600",
      "Only the intro modal is glassed; the 'getting your demo ready' loading transition stays its bespoke full-screen self (a transition, not a drawer)",
    ],
    render: () => <DemoExploreGlassHarness />,
  },
  "modal-attention-take-off-hold": {
    version: 1,
    width: 448,
    differences: [
      "glass threaded ONLY to the card's embedded take-off-hold resume chooser; the hub card itself is untouched",
      "Bespoke z-1500 portal modal -> GlassDrawer mode='modal' zLayer='escalated' (matches the legacy z-1500); 'Take off hold' title to the header, no icon; width preserved at 448 (legacy max-w-md)",
      "Address line + two resume option cards (body) and Cancel link (footer) unchanged; the space-y-3 gap is preserved on the glass body",
    ],
    render: () => (
      <div style={{ maxWidth: 760, margin: "80px auto 0" }}>
        <AttentionCard holds={ATTENTION_HOLDS} reminders={[]} unassigned={[]} relists={[]} chainSetup={[]} glass />
      </div>
    ),
  },
  "modal-enquiries-drag-confirm": {
    version: 1,
    differences: [
      "glass threaded ONLY to the drag-to-stage confirm; the triage list, its court sliders, log sheet and chase drawer are untouched",
      "Bespoke .enq-modal (z-1000) -> GlassDrawer mode='modal' zLayer='escalated'; title ('Replies issued in full?' / 'Raise further enquiries?') to the header, no icon; default width",
      "Confirm body + the stacked action buttons (kept in the .enq-modal-actions column) unchanged",
    ],
    render: () => (
      <div style={{ maxWidth: 1040, margin: "40px auto 0" }}>
        <EnquiriesTriageList rows={ENQUIRY_ROWS} signedPhotos={{}} emailConnected={false} glass />
      </div>
    ),
  },
};
