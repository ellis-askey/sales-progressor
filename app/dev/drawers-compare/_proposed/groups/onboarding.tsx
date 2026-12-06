// Proposed GlassDrawer impls — "onboarding" group (welcome modals + billing
// gates). Mirrors the /dev/sheets fixtures, adding `glass` so each production
// component renders its forward GlassDrawer variant for side-by-side review.
import type { ProposedEntry } from "../types";
import { WelcomeModal } from "@/components/agent/WelcomeModal";
import { SelfManagedWelcomeModal } from "@/components/agent/SelfManagedWelcomeModal";
import { ProgressorWelcomeModal } from "@/components/agent/ProgressorWelcomeModal";
import { TrialExpiredModal } from "@/components/billing/TrialExpiredModal";
import { AddCardGateModal, type CardGatePreview, type GateNotice } from "@/components/progression/AddCardGateModal";
import { BillingNegotiatorModal } from "@/components/billing/BillingNegotiatorModal";
import { ADDRESS } from "@/app/dev/sheets/_registry/fixtures";
import type { ProgressorChasePrefs } from "@/lib/services/progressor-chase-prefs";

// Local mirrors of the non-exported fixtures the /dev/sheets entries use (this
// file must not import from app/dev/sheets/_registry/**). Kept value-identical.
const CHASE_PREFS_ALL: ProgressorChasePrefs = {
  client: true, solicitor: true, enquiries: true, weekly: true, chain: true,
};

const CARD_GATE_PREVIEW: CardGatePreview = {
  dueTodayPence: 4377,
  daysLeft: 12,
  monthLabel: "October",
  nextPaymentLabel: "1 November",
  basePence: 9900,
  perSalePence: 500,
  perMemberPence: 3900,
};

const CARD_GATE_NOTICE: GateNotice = {
  title: "Your plan is paused",
  body: "New sales are on hold while the plan is paused. Restart billing to add this sale.",
  actionLabel: "Go to billing",
  actionHref: "/agent/settings/billing",
};

export const GROUP_ONBOARDING: Record<string, ProposedEntry> = {
  "modal-welcome": {
    version: 1,
    width: 720,
    differences: [
      "Illustrated welcome card -> frosted GlassDrawer header; the right-bleed art + white-wash gradient and the floating close are dropped",
      "Eyebrow 'You're in' dropped; greeting becomes the title, the intro line the subtitle; the action column (CTA + OR divider + tour link) is the body",
      "JUDGEMENT: 720 with the embedded tour preserved; the quick tour renders flush inside the GlassDrawer (showClose off, since TourSlides keeps its own close)",
      "Body + copy + handlers unchanged; width preserved at 720; zLayer escalated (legacy z-index 1000)",
    ],
    render: (ctx) => (
      <WelcomeModal
        agencyModeProfile={ctx.stateId === "managed" ? "progressor_managed" : ctx.stateId === "mixed" ? "mixed" : "self_progressed"}
        userName="Sarah Jones"
        glass
      />
    ),
  },

  "modal-self-managed-welcome": {
    version: 1,
    width: 720,
    differences: [
      "Bespoke morphing welcome card -> frosted GlassDrawer frame; the floating close is dropped (GlassDrawer owns the window controls)",
      "JUDGEMENT: 3-step morphing width (864 / 1280 / 600) collapsed to a single 720 GlassDrawer width; width is not animated between steps",
      "JUDGEMENT: the bespoke step body (dots, per-step heading, toggles, footers) renders inside the flush body unchanged; the GlassDrawer title is a stable 'Welcome' chrome label above it; the pw-card wrapper is neutralised to a bare token carrier so the pw-* palette still resolves",
      "The quick tour is preserved (flush body, showClose off); mark-seen + chase-pref save side effects unchanged; width preserved at 720; zLayer escalated (legacy z-index 1000)",
    ],
    render: (ctx) => (
      <SelfManagedWelcomeModal
        userName="Sarah Hughes"
        initialPrefs={CHASE_PREFS_ALL}
        themeMode="system"
        variant={ctx.stateId === "claim" ? "claim" : "self"}
        propertyAddress={ctx.stateId === "claim" ? ADDRESS : undefined}
        onClosed={ctx.onClose}
        glass
      />
    ),
  },

  "modal-progressor-welcome": {
    version: 1,
    width: 600,
    differences: [
      "Bespoke morphing welcome card -> frosted GlassDrawer frame; the floating close is dropped",
      "JUDGEMENT: manifest width is default; the 3-step morphing width (864 / 1280 / 600) is collapsed to a single fixed 600 GlassDrawer width that comfortably fits every step; width is not animated between steps",
      "JUDGEMENT: the bespoke step body renders inside the flush body unchanged, under a stable 'Welcome' chrome title; the pw-card wrapper is neutralised so the pw-* palette resolves",
      "This modal has no close callback (closes itself); GlassDrawer onClose maps to the component's own close; mark-seen + chase-pref save unchanged; zLayer escalated (legacy z-index 1000)",
    ],
    render: () => (
      <ProgressorWelcomeModal
        businessName="Harbour & Co Progression"
        userName="Sarah Hughes"
        initialPrefs={CHASE_PREFS_ALL}
        themeMode="system"
        glass
      />
    ),
  },

  "modal-trial-expired": {
    version: 1,
    width: 480,
    differences: [
      "Centred agent-modal -> frosted GlassDrawer; the body is the keyed step container, unchanged",
      "JUDGEMENT: the modal morphs intro -> terms -> card -> success; the GlassDrawer keeps one fixed 480 width and frames the step body (each step carries its own heading + actions), under a stable 'Add a card' chrome title",
      "Stripe card step (CardCaptureForm) + the terms acknowledge + success router.refresh wiring are all intact (the whole step switch is hoisted, not rebuilt)",
      "Backdrop dismissal stays off (the legacy modal is a page guard); a close control is exposed only when an onClose exists; width preserved at 480; zLayer escalated (legacy z-index 1000)",
    ],
    render: (ctx) => (
      <TrialExpiredModal
        publishableKey="pk_test_demo_0000000000000000"
        source={ctx.stateId === "hub" ? "hub" : "new-sale"}
        onClose={ctx.onClose}
        termsAcknowledged={false}
        termsVersionId="demo-terms-0000"
        termsVersionTag="2026-08-payments-v6"
        termsSections={[
          { heading: "The fee", body: "£59 per self-managed sale, charged on exchange. Outsourced files are charged on the published sliding scale." },
          { heading: "When you're charged", body: "Nothing is taken until a sale exchanges. Withdrawn and fallen-through files are never charged." },
        ]}
        glass
      />
    ),
  },

  "modal-add-card-gate": {
    version: 1,
    width: 452,
    differences: [
      "Coral-top-line card -> frosted GlassDrawer; the eyebrow ('Activate your plan' / 'Billing') is dropped",
      "The heading becomes the GlassDrawer title and the intro line the subtitle; the plan rows, pro-rated Due today figure, Stripe card form (BusinessCardCapture) and trust line are the body, unchanged",
      "The paused-plan notice state maps its title/body to the header and its action link to the body (no card form), mirroring the current gate",
      "Body scroll + edge fade move to GlassDrawer's own; width preserved at 452; zLayer default (legacy z-index 210)",
    ],
    render: (ctx) => (
      <AddCardGateModal
        publishableKey="pk_test_demo_0000000000000000"
        onClose={ctx.onClose}
        onSaved={ctx.onClose}
        preview={ctx.stateId === "notice" ? null : CARD_GATE_PREVIEW}
        notice={ctx.stateId === "notice" ? CARD_GATE_NOTICE : null}
        glass
      />
    ),
  },

  "modal-billing-negotiator": {
    version: 1,
    width: 480,
    differences: [
      "Coral SheetBand header -> frosted GlassDrawer header; the kicker 'Billing' is dropped and the title carries over",
      "Body unchanged: the explanation paragraph, error state, and the three-action stack ('Make me the director', 'Invite a director', 'Go back')",
      "Width preserved at 480; zLayer escalated (legacy z-index 1000)",
    ],
    render: (ctx) => <BillingNegotiatorModal open={ctx.open} onClose={ctx.onClose} glass />,
  },
};
