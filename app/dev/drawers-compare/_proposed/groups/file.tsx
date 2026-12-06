// Proposed GlassDrawer impls — "file" group (file lifecycle: relist / withdraw /
// resume / status / nav-away / change / duplicate / document-upload).
//
// Each entry mirrors the matching /dev/sheets fixture exactly and adds `glass`
// so the drawers-compare workspace renders the forward GlassDrawer variant of
// the same production component. Nothing here changes production: the `glass`
// prop defaults to false everywhere else.
import type { ProposedEntry } from "../types";
import { DEMO_TX_ID, ADDRESS, NAME, PRICE_PENCE } from "@/app/dev/sheets/_registry/fixtures";
import { RelistFileModal } from "@/components/transaction/RelistFileModal";
import { WithdrawFileModal } from "@/components/transaction/WithdrawFileModal";
import { ResumeFileModal } from "@/components/transaction/ResumeFileModal";
import { StatusControl } from "@/components/transaction/StatusControl";
import { NavAwayModal } from "@/components/transactions-v2/NavAwayModal";
import { ChangeFileModal } from "@/components/transactions-v2/form/ChangeFileModal";
import { DuplicateAddressModal } from "@/components/transactions-v2/DuplicateAddressModal";
import { AgentDocumentUpload } from "@/components/transaction/AgentDocumentUpload";

export const GROUP_FILE: Record<string, ProposedEntry> = {
  "modal-relist-file": {
    version: 1,
    width: 520,
    differences: [
      "Coral SheetBand header -> frosted GlassDrawer header; kicker 'New buyer' dropped (title carries it)",
      "JUDGEMENT: two-stage modal keeps its per-stage widths; the form stage passes width 520, the confirm stage 560 (matches the legacy per-stage maxWidth)",
      "JUDGEMENT: confirm-stage header back-arrow dropped in glass; the footer 'Back' button already returns to the form",
      "Body (flush) + stage-dependent footer unchanged; dismiss blocked mid-submit (dismissOnBackdrop={!isPending}); zLayer escalated (was z 1500)",
    ],
    render: ({ open, stateId, onClose }) => (
      <RelistFileModal
        open={open}
        transactionId={DEMO_TX_ID}
        previousPurchasePrice={PRICE_PENCE}
        inChain={stateId === "in-chain"}
        onClose={onClose}
        glass
      />
    ),
  },

  "modal-withdraw-file": {
    version: 1,
    differences: [
      "Coral SheetBand header -> frosted GlassDrawer header; kicker 'Withdraw' dropped; title + subtitle preserved",
      "The CTA row (Cancel / Confirm withdrawal) moves from inside the body to the GlassDrawer footer bar; confirmTone-driven danger colour preserved",
      "GlassDrawer adds a canonical close control (the legacy modal had none; backdrop + Cancel still dismiss); zLayer escalated (was z 1500)",
    ],
    render: (ctx) => (
      <WithdrawFileModal
        inChain={ctx.stateId === "chain"}
        onCancel={ctx.onClose}
        onConfirm={() => ctx.onClose()}
        glass
      />
    ),
  },

  "modal-resume-file": {
    version: 1,
    differences: [
      "Coral SheetBand header -> frosted GlassDrawer header; kicker 'Reactivate' dropped; address moves to the GlassDrawer subtitle",
      "Body (two option cards) + footer Cancel unchanged; zLayer escalated (was z 1500)",
      "JUDGEMENT: GlassDrawer runs its own exit animation, so the glass branch closes straight through onCancel rather than the legacy fade-out timer",
    ],
    render: (ctx) => (
      <ResumeFileModal
        address={ADDRESS}
        onCancel={ctx.onClose}
        onResume={() => ctx.onClose()}
        glass
      />
    ),
  },

  "modal-status-control": {
    version: 1,
    differences: [
      "Embedded control: the status pill + popover are unchanged; `glass` threads to the three dialogs it owns",
      "Withdraw dialog -> WithdrawFileModal glass (see modal-withdraw-file)",
      "On-hold dialog: coral SheetBand header -> GlassDrawer; kicker 'On hold' dropped; date + reason body preserved; CTA row + 'hold indefinitely' link move to the footer",
      "Resume dialog: coral SheetBand header -> GlassDrawer; kicker 'Reactivate' dropped; two option cards preserved; Cancel moves to the footer",
      "All three dialogs use zLayer escalated (was z 1500)",
    ],
    render: ({ stateId }) => (
      <div style={{ display: "flex", justifyContent: "center", paddingTop: 120 }}>
        <StatusControl
          transactionId={DEMO_TX_ID}
          currentStatus={stateId === "on_hold" ? "on_hold" : "active"}
          inChain
          glass
        />
      </div>
    ),
  },

  "modal-nav-away": {
    version: 1,
    differences: [
      "Coral SheetBand header -> frosted GlassDrawer header; kicker 'Unsaved changes' dropped (title carries it)",
      "Body + three-action footer (discard / stay / save) unchanged",
      "JUDGEMENT: legacy uses a bespoke zIndex 2100 to clear the experimental nav drawer (2010); GlassDrawer's top preset is `deep` (2000), used here as the closest available layer for the preview",
    ],
    render: ({ stateId, onClose }) => (
      <NavAwayModal
        isSaving={stateId === "saving"}
        onDiscard={onClose}
        onStay={onClose}
        onSave={onClose}
        glass
      />
    ),
  },

  "modal-change-file": {
    version: 1,
    differences: [
      "Coral SheetBand header -> frosted GlassDrawer header; kicker 'Memo' dropped (title carries it)",
      "JUDGEMENT: the legacy amber warning top-border (2px #f59e0b) has nowhere to go in the GlassDrawer chrome and is dropped",
      "Body + two stacked footer buttons (Change file / Cancel) unchanged",
    ],
    render: ({ onClose }) => <ChangeFileModal onConfirm={onClose} onCancel={onClose} glass />,
  },

  "modal-duplicate-address": {
    version: 1,
    width: 420,
    differences: [
      "Coral SheetBand header -> frosted GlassDrawer header; kicker 'Duplicate' dropped",
      "Body + three stacked actions (View existing file / Create anyway / Cancel) unchanged; width preserved at 420; zLayer deep (was z 2000)",
    ],
    render: ({ stateId, onClose }) => (
      <DuplicateAddressModal
        address={ADDRESS}
        duplicateId={DEMO_TX_ID}
        assignedTo={stateId === "assigned" ? NAME : null}
        onClose={onClose}
        onForceCreate={onClose}
        glass
      />
    ),
  },

  "modal-agent-document-upload": {
    version: 1,
    differences: [
      "Trigger-owned: the '+ Add document' link is unchanged; it opens a GlassDrawer instead of the hand-rolled portal modal when glass",
      "Plain bold 'Add a document' heading -> GlassDrawer title; category / document / file body preserved; Cancel + Upload move to the footer bar",
      "JUDGEMENT: the modal's hard-coded light colours (#fff selects, #0f172a ink) are kept as-is, so the glass preview reads light-first; a full token pass is deferred to migration",
    ],
    render: () => <AgentDocumentUpload transactionId={DEMO_TX_ID} glass />,
  },
};
