// Proposed GlassDrawer impls — "email" group (email preview / compose / sent /
// log-update). Each entry mirrors the matching /dev/sheets fixture exactly and
// adds `glass` so the proposed side renders the forward GlassDrawer variant.
import type { ProposedEntry } from "../types";
import { EmailPreviewModal } from "@/components/email/EmailPreviewModal";
import { ComposeEmailModal } from "@/components/compose/ComposeEmailModal";
import { SentEmailModal } from "@/components/transaction/SentEmailModal";
import { LogUpdateModal } from "@/components/activity/LogUpdateModal";
import { DEMO_TX_ID, NAME, LONG_NAME } from "@/app/dev/sheets/_registry/fixtures";

// LogUpdateModal takes its own narrow contact/solicitor shapes. These mirror the
// NON-exported LOG_CONTACTS / LOG_SOLICITORS locals in the /dev/sheets registry
// (modals.tsx) so this fragment stays self-contained (sheets files aren't edited).
const LOG_CONTACTS = [
  { id: "demo-c1", name: NAME, roleType: "vendor", phone: "07700 900111" },
  { id: "demo-c2", name: "Tom Whitfield", roleType: "purchaser", phone: "07700 900222" },
  { id: "demo-c3", name: "Rebecca Whitfield", roleType: "purchaser", phone: null },
];
const LOG_SOLICITORS = [
  { id: "demo-s1", name: "Margaret Osei-Bonsu", role: "Vendor solicitor", phone: "0113 496 0000" },
  { id: "demo-s2", name: LONG_NAME, role: "Purchaser solicitor", phone: "020 7946 0000" },
];

export const GROUP_EMAIL: Record<string, ProposedEntry> = {
  "modal-email-preview": {
    version: 1,
    width: 600,
    differences: [
      "Coral SheetBand header -> frosted GlassDrawer header; the 'Email' kicker is folded away (the title carries 'Email preview' / 'Edit email')",
      "Body + footer nodes unchanged; width preserved at 600, mode=modal",
      "zLayer: legacy used a bespoke z-index 999; mapped to GlassDrawer 'default' (210, above the nav)",
      "GlassDrawer backdrop no longer dismisses mid-save (dismissOnBackdrop={!isSaving}); legacy backdrop always dismissed",
    ],
    render: ({ onClose }) => <EmailPreviewModal emailId="demo-email-1" onClose={onClose} onSaved={onClose} glass />,
  },
  "modal-sent-email": {
    version: 1,
    width: 720,
    differences: [
      "Coral-topped centre sheet -> frosted GlassDrawer; subject -> title, the 'To ...' eyebrow -> subtitle; the lead-icon-free head is replaced by the GlassDrawer header",
      "Meta strip (sent + delivery stepper + addresses), the reconstructed note and the iframe/skeleton/plain-text body are preserved verbatim",
      "Breakpoint: legacy drops to a bottom sheet at <=1024px; the GlassDrawer modal drops to a sheet at <=640px",
      "zLayer 'escalated' (1500) matches the legacy .sev-ov z-index 1500; legacy fixed height min(88vh,860px) gives way to GlassDrawer's modal max-height",
    ],
    render: (ctx) => (
      <SentEmailModal email={{ id: "demo-msg-0000", label: "Solicitor chase" }} onClose={ctx.onClose} glass />
    ),
  },
  "modal-log-update": {
    version: 1,
    width: 560,
    differences: [
      "Hand-rolled .lu-head -> frosted GlassDrawer header; the screen title ('Log an update' / 'Draft an update' / 'Paste a WhatsApp chat') becomes the GlassDrawer title and its X is the canonical close",
      "Full multi-panel body preserved (form / draft / whatsapp); the footer buttons (Draft client updates + Save update) move to the GlassDrawer footer",
      "JUDGEMENT: the frosted header is title+close only, so the sub-screen Back control moves to the top of the body (same setScreen('form') handler); the founder-only Design-Lab flask + its glass tags are dropped from the glass variant (they exist to design the LEGACY surface, not this one)",
      "Breakpoint: legacy drops to a bottom sheet at <=1024px; the GlassDrawer modal drops to a sheet at <=640px. zLayer 'escalated' (1500) matches legacy .lu-ov and keeps the 1600 popovers above it",
    ],
    render: (ctx) => (
      <LogUpdateModal
        transactionId={DEMO_TX_ID}
        contacts={LOG_CONTACTS}
        solicitors={LOG_SOLICITORS}
        canPasteChat={ctx.stateId !== "email-connected"}
        emailConnected={ctx.stateId === "email-connected"}
        canMarkPrivate
        glass
      />
    ),
  },
  "modal-compose-email": {
    version: 1,
    width: 640,
    differences: [
      "Coral-topped centre modal -> frosted GlassDrawer; 'New email' -> title, 'Sent from your own address · logged to the file' -> subtitle; close moves to the canonical X",
      "Body rows stay full-bleed (GlassDrawer flush); the From line + split-send/schedule control move to the GlassDrawer footer; sale search, recipient pickers, editor, templates and schedule menu are unchanged",
      "JUDGEMENT: this component is ALSO used as a draggable FloatingWindow elsewhere. This review covers the MODAL surface only; the glass branch is gated to frame==='modal' and the FloatingWindow path is untouched",
      "Glass path delegates enter/exit to GlassDrawer (the bespoke .cem-modal closing + onShellAnimEnd handshake is bypassed); zLayer 'default' (210) / 'deep' (2000) when elevated, vs the legacy 1000 / 2000 backdrop",
    ],
    render: (ctx) => (
      <ComposeEmailModal
        open={ctx.open}
        onClose={ctx.onClose}
        initialTransactionId={ctx.stateId === "demo-sale" ? DEMO_TX_ID : null}
        glass
      />
    ),
  },
};
