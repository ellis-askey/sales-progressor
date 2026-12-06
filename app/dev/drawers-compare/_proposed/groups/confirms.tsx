// Proposed GlassDrawer impls — "confirms" group (canonical confirm modals).
//
// Each entry renders the REAL production component with `glass` passed down, so
// the compare workspace puts the forward GlassDrawer variant beside the shipped
// one. Props mirror the matching /dev/sheets fixture exactly (see
// app/dev/sheets/_registry/modals.tsx). Where a sheets fixture used a
// non-exported local const, an equivalent local const is defined here so this
// file is self-contained (noted in the build report).

import type { ProposedEntry } from "../types";
import { ClaimWelcomeModal, type ChainMember } from "@/components/transaction/ClaimWelcomeModal";
import { DiaryEventRow } from "@/components/hub/DiaryEventRow";
import { PropertyFlagsCard } from "@/components/transaction/PropertyFlagsCard";
import { HousingAssociationSection } from "@/components/transaction/HousingAssociationSection";
import { ContactsSection } from "@/components/contacts/ContactsSection";
import { ConfirmReviewModal } from "@/components/confirm-review/ConfirmReviewModal";
import type { DiaryItem } from "@/lib/services/hub";
import type { PendingQueueItem } from "@/app/actions/confirm-review-queue";
import {
  DEMO_TX_ID,
  ADDRESS,
  LONG_ADDRESS,
  NAME,
  DATE_TODAY,
  DATE_PAST,
  noop,
} from "@/app/dev/sheets/_registry/fixtures";

// ── Local fixtures mirrored from app/dev/sheets/_registry/modals.tsx ─────────
// (those are non-exported local consts in the sheets file; replicated here so
// this group fragment is self-contained and does not import from _registry).

const DIARY_EXCHANGE: DiaryItem = {
  type: "exchange",
  transactionId: DEMO_TX_ID,
  address: ADDRESS,
  photoStoragePath: null,
  status: "ready",
};

const DIARY_COMPLETION: DiaryItem = {
  type: "completion",
  transactionId: DEMO_TX_ID,
  address: LONG_ADDRESS,
  photoStoragePath: null,
  status: "ready",
};

const CHAIN_MEMBERS: ChainMember[] = [
  { address: "12 Mill Lane, Leeds", status: "joined", progress: 84 },
  { address: ADDRESS, status: "you", progress: null },
  { address: "5 Beckside Court, Harrogate", status: "pending", progress: null },
  { address: LONG_ADDRESS, status: "joined", progress: 37 },
];

const demoEmailHtml = (heading: string, body: string) =>
  `<div style="font-family:system-ui,-apple-system,sans-serif;max-width:600px;margin:0 auto;background:#fff"><div style="background:linear-gradient(135deg,#FF6F4E,#F04E2C);padding:28px 32px;color:#fff"><div style="font-size:12px;letter-spacing:.08em;text-transform:uppercase;opacity:.85">${ADDRESS}</div><div style="font-size:22px;font-weight:700;margin-top:6px">${heading}</div></div><div style="padding:28px 32px;color:#2A2320;font-size:14px;line-height:1.6">Hi there,<p>${body}</p><div style="margin-top:22px"><span style="display:inline-block;background:#F04E2C;color:#fff;padding:11px 22px;border-radius:10px;font-weight:700;font-size:13px">View your portal</span></div></div></div>`;
const withDemoHtml = (it: Omit<PendingQueueItem, "html">): PendingQueueItem => ({ ...it, html: demoEmailHtml(it.subject, it.bodyText) });

const CONFIRM_ITEMS_SINGLE: PendingQueueItem[] = [
  {
    id: "demo-q-1",
    recipientContactId: "demo-c-vendor",
    recipientName: NAME,
    recipientRole: "vendor",
    recipientEmail: "priya.c@example.com",
    milestoneCode: "VM10",
    subject: `Update on your sale of ${ADDRESS}`,
    bodyText: "Your draft contract has now been issued to the buyer's solicitor. We'll let you know the moment enquiries come back.",
    portalUrl: "https://portal.thesalesprogressor.co.uk/portal/demo",
    scheduledFor: DATE_TODAY,
    editedAt: null,
    isExchangeCompletion: false,
  },
].map(withDemoHtml);

const CONFIRM_ITEMS_MERGED: PendingQueueItem[] = [
  ...CONFIRM_ITEMS_SINGLE,
  ...[
    {
      id: "demo-q-2",
      recipientContactId: "demo-c-purchaser",
      recipientName: "Tom & Rebecca Whitfield",
      recipientRole: "purchaser",
      recipientEmail: "t.whitfield@example.com",
      milestoneCode: "PM13",
      subject: "Searches ordered on your purchase",
      bodyText: "We've ordered the local searches on your purchase. These usually take two to three weeks to come back.",
      portalUrl: "https://portal.thesalesprogressor.co.uk/portal/demo",
      scheduledFor: DATE_TODAY,
      editedAt: null,
      isExchangeCompletion: false,
    },
    {
      id: "demo-q-3",
      recipientContactId: "demo-c-purchaser",
      recipientName: "Tom & Rebecca Whitfield",
      recipientRole: "purchaser",
      recipientEmail: "t.whitfield@example.com",
      milestoneCode: "PM16",
      subject: "Your mortgage offer is in",
      bodyText: "Your lender has issued the formal mortgage offer. Your solicitor has a copy and will review the conditions.",
      portalUrl: "https://portal.thesalesprogressor.co.uk/portal/demo",
      scheduledFor: DATE_TODAY,
      editedAt: null,
      isExchangeCompletion: false,
    },
  ].map(withDemoHtml),
];

const SECTION_CONTACTS = [
  { id: "demo-c-vendor", name: NAME, phone: "07700 900111", email: "priya.c@example.com", roleType: "vendor", portalToken: "demo-portal-token", createdAt: new Date(DATE_PAST), lastVisitedPortalAt: new Date(DATE_PAST), isPrincipal: true },
  { id: "demo-c-purchaser", name: "Tom & Rebecca Whitfield", phone: "07700 900222", email: "t.whitfield@example.com", roleType: "purchaser", portalToken: null, createdAt: new Date(DATE_PAST), isPrincipal: true },
  { id: "demo-c-helper", name: "Sam Rai", phone: null, email: "sam.rai@example.com", roleType: "vendor", portalToken: null, createdAt: new Date(DATE_PAST), isPrincipal: false, portalEligible: false },
];

export const GROUP_CONFIRMS: Record<string, ProposedEntry> = {
  "modal-claim-welcome": {
    version: 1,
    width: 680,
    differences: [
      "Coral SheetBand header -> frosted GlassDrawer header; title + connection-line subtitle preserved (no kicker, no icon to drop)",
      "Body (connected line, chain strip, two-up, Set up / later CTAs) kept intact; its 26/30/24 padding preserved via flush so the GlassDrawer body does not double-pad; width preserved at 680",
      "closeTone onDark X -> GlassDrawer canonical X; zLayer escalated preserved; dismissOnBackdrop default (true), matching the legacy Modal",
    ],
    render: () => (
      <ClaimWelcomeModal
        address={ADDRESS}
        originatorAgency="Hartwell & Co"
        members={CHAIN_MEMBERS}
        connectedCount={CHAIN_MEMBERS.length}
        glass
      />
    ),
  },

  "modal-diary-event-row": {
    version: 1,
    differences: [
      "Coral SheetBand header -> frosted GlassDrawer header; kicker (Exchange / Completion) dropped since the title already reads Confirm exchange / Confirm completion",
      "Confirm body (copy + completion-date field + gate message) and footer (Cancel + Confirm) preserved; only the confirm modal is threaded, the date-mover modals are untouched",
      "dismissOnBackdrop {!busy} mirrors the legacy busy-guarded close; default width",
    ],
    render: ({ stateId }) => (
      <div style={{ maxWidth: 520, margin: "120px auto 0", borderRadius: 12, overflow: "hidden", border: "0.5px solid var(--agent-border-subtle)" }}>
        <DiaryEventRow item={{ ...(stateId === "completion" ? DIARY_COMPLETION : DIARY_EXCHANGE), photoUrl: null }} isFirst onSnooze={() => {}} glass />
      </div>
    ),
  },

  "modal-property-flags-confirm": {
    version: 1,
    differences: [
      "Plain h2 header -> GlassDrawer title (same conditional copy: Turn off shared ownership? / Remove the management pack?); zLayer deep preserved",
      "Body paragraph + footer (Cancel + Turn off/Remove, gap 10) preserved; only the embedded confirm is threaded, the card toggles are untouched",
      "default width; dismissOnBackdrop default (true), matching the legacy Modal",
    ],
    render: ({ stateId }) => (
      <div style={{ maxWidth: 330, margin: "120px auto 0" }}>
        <PropertyFlagsCard
          transactionId={DEMO_TX_ID}
          tenure="freehold"
          purchaseType="mortgage"
          isShareOfFreehold={false}
          hasManagementPack={stateId === "managed-freehold"}
          isSharedOwnership={stateId === "shared-ownership"}
          canEdit
          glass
        />
      </div>
    ),
  },

  "modal-housing-association": {
    version: 1,
    differences: [
      "Plain h2 header -> GlassDrawer title (Add / Edit housing association); zLayer deep preserved",
      "Four-field form body + footer (Cancel + Save, gap 10) preserved; default width",
      "JUDGEMENT: the form uses dismissOnBackdrop {!saving} so a backdrop click cannot dismiss mid-save; the legacy Modal allowed it, though its buttons were already disabled while saving",
    ],
    render: ({ stateId }) => (
      <div style={{ maxWidth: 560, margin: "120px auto 0" }}>
        <HousingAssociationSection
          transactionId={DEMO_TX_ID}
          name={stateId === "empty" ? null : "Peabody"}
          contactName={stateId === "empty" ? null : "Sarah Hughes"}
          email={stateId === "empty" ? null : "sales@peabody.org.uk"}
          phone={stateId === "empty" ? null : "020 7021 4000"}
          canEdit
          glass
        />
      </div>
    ),
  },

  "modal-contacts-remove": {
    version: 1,
    differences: [
      "Coral SheetBand header -> frosted GlassDrawer header; kicker (Contact) dropped; title Remove contact preserved",
      "Body paragraph + footer (Cancel + danger Remove) preserved; glass is threaded ONLY to the remove confirm, the rest of the section (add/edit forms, compose modal, intro drawer) is untouched",
      "dismissOnBackdrop {!deleting} mirrors the legacy guarded close; zLayer escalated preserved; default width",
    ],
    render: () => (
      <div style={{ maxWidth: 860, margin: "40px auto 0" }}>
        <ContactsSection transactionId={DEMO_TX_ID} contacts={SECTION_CONTACTS} address={ADDRESS} glass />
      </div>
    ),
  },

  "modal-confirm-review": {
    version: 1,
    width: 720,
    differences: [
      "Bespoke crv overlay + crv-modal animation + coral band header -> GlassDrawer modal; the crv-x close is dropped for the canonical X; width preserved at 720",
      "JUDGEMENT: the recipient-tab selector is relocated from between the header and body (GlassDrawer has no mid-slot) to the TOP OF THE BODY, above the per-recipient content; the crv footer buttons map to GlassDrawer's footer; the body is flush so the crv-rcards and crv-body paddings stand",
      "All crv-* body internals, the EmailBlock iframes + inline edits, and the nested ConfirmCancelDialog are kept exactly as-is; Escape + body scroll-lock are deferred to GlassDrawer only on the glass path (the legacy default path keeps its own)",
    ],
    render: ({ open, stateId, onClose }) => (
      <ConfirmReviewModal
        open={open}
        onClose={onClose}
        transactionId={DEMO_TX_ID}
        items={stateId === "empty" ? [] : stateId === "merged" ? CONFIRM_ITEMS_MERGED : CONFIRM_ITEMS_SINGLE}
        loading={stateId === "loading"}
        onChange={noop}
        glass
      />
    ),
  },
};
