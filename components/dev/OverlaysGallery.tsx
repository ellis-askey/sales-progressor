"use client";

// Live gallery of every agent-app overlay + button, each rendered as the REAL
// component with realistic mock data — so it looks exactly as it does in the
// app. A light/dark toggle flips document.documentElement's data-theme, which
// is what the theme tokens + every portalled overlay (usePortalTheme) key off.
//
// Mock data mirrors app/agent/audit/overlays/page.tsx (the proven set).

import { useEffect, useState } from "react";
import { Info, CheckCircle, Warning, WarningOctagon } from "@phosphor-icons/react";

import { ChaseDrawer } from "@/components/chase/ChaseDrawer";
import { ReconciliationDrawer, type ReconciliationItem } from "@/components/milestones/ReconciliationDrawer";
import { ChainDrawer } from "@/components/chain/ChainDrawer";
import { AddNodeDrawer } from "@/components/chain/AddNodeDrawer";
import { ArchivedRoundDrawer } from "@/components/transaction/ArchivedRoundDrawer";
import { DesignLabDrawer } from "@/components/glass/DesignLabDrawer";
import { GlassPicksProvider } from "@/lib/glass/context";
import { WelcomeModal } from "@/components/agent/WelcomeModal";
import { UndoMilestoneModal } from "@/components/milestones/UndoMilestoneModal";
import { MortgageModal } from "@/components/milestones/MortgageModal";
import { SurveyNrConfirmModal } from "@/components/milestones/SurveyNrConfirmModal";
import { AddFirmModal } from "@/components/solicitors/AddFirmModal";
import { AddBrokerModal } from "@/components/brokers/AddBrokerModal";
import { AutomationStopModal } from "@/components/transaction/AutomationStopModal";
import { DuplicateAddressModal } from "@/components/transactions-v2/DuplicateAddressModal";
import { NavAwayModal } from "@/components/transactions-v2/NavAwayModal";
import { BillingNegotiatorModal } from "@/components/billing/BillingNegotiatorModal";
import { ClaimWelcomeModal } from "@/components/transaction/ClaimWelcomeModal";
import { ChangeFileModal } from "@/components/transactions-v2/form/ChangeFileModal";
import { SwitchServiceTypeModal } from "@/components/transaction/SwitchServiceTypeModal";
import { RelistFileModal } from "@/components/transaction/RelistFileModal";
import { WhatsappGroupModal } from "@/components/contacts/WhatsappGroupModal";
import { ConfirmReviewModal } from "@/components/confirm-review/ConfirmReviewModal";
import { TrialExpiredModal } from "@/components/billing/TrialExpiredModal";
import { TrialBannerWithModal } from "@/components/billing/TrialBannerWithModal";
import type { PendingQueueItem } from "@/app/actions/confirm-review-queue";
import type { TermsSection } from "@/lib/billing/terms-sections";
import { ExchangeCelebration } from "@/components/milestones/ExchangeCelebration";
import { RiskBadgeWithPopover } from "@/components/transactions/RiskBadgeWithPopover";
import { MissingFeeRow } from "@/components/analytics/MissingFeeRow";
import { SolicitorPicker, type SolicitorSelection } from "@/components/solicitors/SolicitorPicker";
import { BrokerPicker, type BrokerSelection } from "@/components/brokers/BrokerPicker";
import { StatusControl } from "@/components/transaction/StatusControl";
import { ChangelogDropdown } from "@/components/layout/ChangelogDropdown";
import { AgentGlobalSearch } from "@/components/layout/AgentGlobalSearch";
import { HelpPanel } from "@/components/feedback/HelpPanel";
import { GlassDrawer as HelpDrawer } from "@/components/ui/GlassDrawer";
import { SubmissionOverlay } from "@/components/transactions-v2/SubmissionOverlay";
import { AgentBanner } from "@/components/ui/AgentBanner";
import { Button } from "@/components/ui/Button";
import { ThemeModeToggle } from "@/components/theme/ThemeModeToggle";
import { useAgentToast } from "@/components/agent/AgentToaster";
import type { UndoImpact } from "@/lib/services/milestones";
import type { HealthRaw } from "@/components/transactions/TransactionRowView";

// ─── Mock data (mirrors the audit page's proven set) ────────────────────────
const MOCK_TX_ID = "dev-overlays-00000000";
const MOCK_ADDR = "14 Birchwood Close, Birmingham B15 2TT";
const MOCK_USER_ID = "dev-user-001";
const MOCK_CONTACTS = [
  { id: "c1", name: "Sarah Mitchell", roleType: "vendor_solicitor", email: "s.mitchell@graysonlaw.co.uk", phone: "+447700900111" },
  { id: "c2", name: "James Cooper", roleType: "purchaser_solicitor", email: "j.cooper@cooperlegal.co.uk", phone: "+447700900222" },
  { id: "c3", name: "Emily Thornton", roleType: "vendor", email: "emily@email.com", phone: "+447700900333" },
];
const MOCK_MILESTONES = [
  { chaseTaskId: "ct1", name: "Searches requested", chaseCount: 2 },
  { chaseTaskId: "ct2", name: "Enquiries raised", chaseCount: 1 },
];
const MOCK_UNDO_CASCADE: UndoImpact = {
  cascade: [
    { id: "m1", name: "Searches returned", side: "Vendor", code: "VM04", reconciledAtExchange: false },
    { id: "m2", name: "Enquiries raised", side: "Vendor", code: "VM05", reconciledAtExchange: false },
    { id: "m3", name: "Enquiries answered", side: "Vendor", code: "VM06", reconciledAtExchange: true },
  ],
  currentPercent: 68, targetOnlyPercent: 62, cascadePercent: 51, reversesExchange: false, cascadeReversesExchange: false, exchangeBilling: null,
};
const MOCK_RECON_ITEMS: ReconciliationItem[] = [
  { id: "r1", name: "Mortgage offer received", side: "Purchaser", code: "PM08", eventDateRequired: false },
  { id: "r2", name: "Survey completed", side: "Purchaser", code: "PM09", eventDateRequired: true },
];
const MOCK_HEALTH_LOW: HealthRaw = {
  pendingOverdueTasks: 0, escalatedTasks: 0, lastActivityAt: new Date(),
  lastActivityType: "milestone", lastActivityLabel: "Searches requested",
  nextChaseLabel: "In 3 days", nextActionLabel: "Chase vendor solicitor",
  nextMilestoneLabel: "Searches returned", daysStuckOnMilestone: null, onTrack: "on_track",
};
const MOCK_HEALTH_HIGH: HealthRaw = {
  pendingOverdueTasks: 3, escalatedTasks: 1, lastActivityAt: new Date(Date.now() - 11 * 86400000),
  lastActivityType: "chase", lastActivityLabel: "Chase sent",
  nextChaseLabel: "4 days overdue", nextActionLabel: "Chase solicitors — urgent",
  nextMilestoneLabel: "Searches returned", daysStuckOnMilestone: 19, onTrack: "off_track",
};
const CHASE_PROPS = {
  chaseTaskId: "ct-dev-001", transactionId: MOCK_TX_ID, propertyAddress: MOCK_ADDR,
  milestoneName: "Searches requested", contacts: MOCK_CONTACTS, milestones: MOCK_MILESTONES,
} as const;
// ─── Local mock responses for the two data-fetching drawers ─────────────────
// ChainDrawer GETs /api/chains?transactionId=…; ArchivedRoundDrawer GETs
// /api/transactions/…/rounds/…. We shim window.fetch on THIS page only to
// return these for the gallery's fixture id — so both drawers render fully
// without seeding anything into the database. Shapes mirror lib/services/
// chains.ts (ChainV2) and ArchivedRoundDrawer's ArchivedRoundPayload.

const D1 = "2026-05-02T09:00:00.000Z";
const D2 = "2026-06-18T14:30:00.000Z";

function chainLink(over: Record<string, unknown>) {
  return {
    id: "cl", position: 1, createdByUserId: null, claimedByUserId: null, transactionId: null,
    claimedAt: null, stubPropertyAddress: null, stubAgencyName: null,
    stubAgentEmail: null, stubAgentName: null, stubAgentPhone: null, stubNotes: null,
    inviteStatus: "accepted", inviteSentAt: null, inviteBouncedAt: null, inviteDeclinedAt: null,
    inviteResendCount: 0, withdrawalStatus: null, withdrawalRespondedAt: null,
    transaction: null, progressPercent: null, predictedExchangeDate: null, isEarlyEstimate: false,
    stuckMilestoneLabel: null, claimedBy: null, createdBy: null,
    ...over,
  };
}

const MOCK_CHAIN_RESPONSE = {
  chain: {
    id: "chain-dev", agencyId: "ag-dev", name: null, createdByUserId: "u1", status: "active", createdAt: D1,
    links: [
      chainLink({ id: "l1", position: 1, transactionId: "t1", transaction: { id: "t1", propertyAddress: "9 Maple Drive, Bath BA2 4PG", status: "active", agencyId: "a1" }, progressPercent: 78, predictedExchangeDate: "2026-08-20T00:00:00.000Z", claimedBy: { id: "u2", name: "Tom Clarke", firmName: "Bath Estates" } }),
      chainLink({ id: "l2", position: 2, transactionId: MOCK_TX_ID, transaction: { id: MOCK_TX_ID, propertyAddress: MOCK_ADDR, status: "active", agencyId: "a1" }, progressPercent: 45, claimedByUserId: "me", stuckMilestoneLabel: "Searches", claimedBy: { id: "me", name: "You", firmName: "Akeman Residential" } }),
      chainLink({ id: "l3", position: 3, stubPropertyAddress: "Onward purchase — invite pending", stubAgencyName: "Hometown Homes", inviteStatus: "pending" }),
    ],
    detachedSegment: null,
  },
  notAParticipant: false,
  pendingNotifications: [],
  directional: {},
};

function snap(code: string, name: string, order: number, state: string) {
  return { code, name, orderIndex: order, state, completedAt: state === "complete" ? D1 : null, eventDate: null, summaryText: null };
}

const MOCK_ROUND_RESPONSE = {
  round: {
    id: "ar1", roundNumber: 1, status: "archived", archivedAt: D2, fallThroughReason: "Buyer withdrew — chain collapsed", createdAt: D1, purchasePrice: 38500000,
    purchaserSolicitorFirm: { id: "sf", name: "Cooper Legal" },
    purchaserSolicitorContact: { id: "sc", name: "James Cooper", phone: "+447700900222", email: "j.cooper@cooperlegal.co.uk" },
    brokerFirm: null, brokerContact: null,
    vendorMilestoneSnapshot: [snap("VM01", "Instruct solicitor", 1, "complete"), snap("VM02", "Draft contract issued", 2, "complete"), snap("VM03", "Searches requested", 3, "available")],
    chainSnapshot: null, chainNotifications: [],
  },
  buyerContacts: [{ id: "bc1", name: "Hannah Okafor", email: "hannah@email.com", phone: "+447700900333", roleType: "purchaser" }],
  pmCompletions: [
    { code: "PM01", name: "Mortgage applied for", orderIndex: 1, state: "complete", completedAt: D1, completedByName: "You", eventDate: null, summaryText: null, confirmedByPortal: false },
    { code: "PM02", name: "Survey booked", orderIndex: 2, state: "available", completedAt: null, completedByName: null, eventDate: null, summaryText: null, confirmedByPortal: false },
  ],
  comms: [{ id: "cm1", type: "outbound", method: "email", content: "Chased the buyer's solicitor for searches.", createdAt: D2, createdByName: "You", visibleToClient: false, isAutomated: false }],
  fileDocuments: [],
};

// The real modal previews the queued payload.html; these demo rows carry a
// minimal branded stand-in so the gallery iframe isn't blank.
const demoQueueHtml = (heading: string, body: string) =>
  `<div style="font-family:system-ui,-apple-system,sans-serif;max-width:600px;margin:0 auto;background:#fff"><div style="background:linear-gradient(135deg,#FF6F4E,#F04E2C);padding:28px 32px;color:#fff"><div style="font-size:22px;font-weight:700">${heading}</div></div><div style="padding:28px 32px;color:#2A2320;font-size:14px;line-height:1.6"><p>${body}</p><div style="margin-top:22px"><span style="display:inline-block;background:#F04E2C;color:#fff;padding:11px 22px;border-radius:10px;font-weight:700;font-size:13px">View your portal</span></div></div></div>`;
const MOCK_QUEUE_ITEMS: PendingQueueItem[] = [
  { id: "q1", recipientContactId: "c3", recipientName: "Emily Thornton", recipientRole: "vendor", recipientEmail: "emily@email.com", milestoneCode: "VM07", subject: "Your searches are back", bodyText: "Hi Emily, good news, the property searches have returned with no issues. The next step is…", html: demoQueueHtml("Your searches are back", "Good news, the property searches have returned with no issues. The next step is to review them with your solicitor."), portalUrl: "https://portal.thesalesprogressor.co.uk/portal/demo", scheduledFor: D1, editedAt: null, isExchangeCompletion: false },
  { id: "q2", recipientContactId: "c2", recipientName: "James Cooper", recipientRole: "purchaser", recipientEmail: "j.cooper@cooperlegal.co.uk", milestoneCode: "PM08", subject: "Mortgage offer received", bodyText: "Dear James, we're pleased to confirm the mortgage offer has come through…", html: demoQueueHtml("Mortgage offer received", "We're pleased to confirm the mortgage offer has come through. Your solicitor has a copy and will review the conditions."), portalUrl: "https://portal.thesalesprogressor.co.uk/portal/demo", scheduledFor: D2, editedAt: null, isExchangeCompletion: false },
];
const MOCK_TERMS: TermsSection[] = [
  { heading: "When you're charged", body: "We charge £59 per completed sale, taken only when the sale exchanges. Nothing before that." },
  { heading: "Your card", body: "Stored securely with Stripe. You can update or remove it at any time from settings." },
];

// ─── The gallery ────────────────────────────────────────────────────────────

const MOCK_ARCHIVED_ROUNDS = [
  { id: "ar1", roundNumber: 1 },
  { id: "ar2", roundNumber: 2 },
];

type OverlayKey =
  | "chase" | "recon" | "chain" | "node" | "archived" | "designLab"
  | "welcome" | "undo" | "mortgage" | "surveyNr" | "addFirm" | "addBroker"
  | "automationStop" | "dupAddr" | "navAway" | "celebrate"
  | "billingNeg" | "claim" | "changeFile" | "switchService" | "relist"
  | "whatsapp" | "confirmReview" | "trialExpired" | "trialBanner"
  | "globalSearch" | "submission" | "feedback";

export function OverlaysGallery() {
  const [dark, setDark] = useState(false);
  const [open, setOpen] = useState<OverlayKey | null>(null);
  const [nodeDir] = useState<"above" | "below">("below");
  const [solVal, setSolVal] = useState<SolicitorSelection | null>(null);
  const [brokerVal, setBrokerVal] = useState<BrokerSelection | null>(null);
  const { toast } = useAgentToast();

  // Drive light/dark exactly like the app. The unified system uses data-theme
  // ("light"/"dark") on <html>; some overlays still read the older data-night
  // on .agent-shell-root. Set both so every component flips correctly.
  useEffect(() => {
    const html = document.documentElement;
    const shell = document.querySelector<HTMLElement>(".agent-shell-root");
    const prev = html.dataset.theme;
    html.dataset.theme = dark ? "dark" : "light";
    if (shell) {
      if (dark) shell.setAttribute("data-night", "");
      else shell.removeAttribute("data-night");
    }
    return () => {
      if (prev) html.dataset.theme = prev;
      shell?.removeAttribute("data-night");
    };
  }, [dark]);

  // Feed the two data-fetching drawers (Chain, ArchivedRound) their content
  // locally — patch window.fetch for THIS page only, matched to the fixture id,
  // and restore it on unmount. Nothing is seeded; everything else passes through.
  useEffect(() => {
    const orig = window.fetch;
    window.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
      const json = (body: unknown) =>
        new Response(JSON.stringify(body), { status: 200, headers: { "Content-Type": "application/json" } });
      if (url.includes(`/api/chains?transactionId=${MOCK_TX_ID}`)) return json(MOCK_CHAIN_RESPONSE);
      // Activity feed is opt-in + default off, so the mock returns the off-state.
      if (url.includes("/api/chains/activity")) return json({ optedIn: false, events: [] });
      if (url.includes(`/api/transactions/${MOCK_TX_ID}/rounds/`)) return json(MOCK_ROUND_RESPONSE);
      return orig(input, init);
    }) as typeof window.fetch;
    return () => {
      window.fetch = orig;
    };
  }, []);

  const close = () => setOpen(null);

  return (
    <main style={{ minHeight: "100vh", padding: "0 0 120px" }}>
      {/* Sticky control bar */}
      <div style={{
        position: "sticky", top: 0, zIndex: 20, display: "flex", alignItems: "center", gap: 14, flexWrap: "wrap",
        padding: "14px 22px", background: "var(--agent-surface-glass, rgba(255,255,255,.6))",
        backdropFilter: "blur(14px)", borderBottom: "0.5px solid var(--agent-border, rgba(15,23,42,.08))",
      }}>
        <span style={{ fontSize: 15, fontWeight: 700, color: "var(--agent-text-primary)" }}>Overlay &amp; button gallery</span>
        <span style={{ fontSize: 12, color: "var(--agent-text-muted)" }}>Every real component, mock data</span>
        <div style={{ marginLeft: "auto", display: "flex", alignItems: "center", gap: 8 }}>
          <span style={{ fontSize: 12, fontWeight: 600, color: "var(--agent-text-muted)" }}>{dark ? "Dark" : "Light"}</span>
          <button
            type="button"
            role="switch"
            aria-checked={dark}
            aria-label="Toggle dark mode"
            onClick={() => setDark((v) => !v)}
            className="relative inline-flex flex-shrink-0 cursor-pointer rounded-full transition-colors"
            style={{ height: 26, width: 46, background: dark ? "var(--agent-coral, #FF6B4A)" : "rgba(15,23,42,0.20)" }}
          >
            <span className="inline-block rounded-full bg-white shadow transition-transform"
              style={{ height: 20, width: 20, marginTop: 3, transform: dark ? "translateX(23px)" : "translateX(3px)" }} />
          </button>
        </div>
      </div>

      <div style={{ maxWidth: 1040, margin: "0 auto", padding: "28px 22px", display: "flex", flexDirection: "column", gap: 36 }}>
        {/* DRAWERS */}
        <Section n={1} title="Drawers" sub="Right-anchored side panels">
          <Item label="Chase drawer" where="ChaseButton · RemindersSection" onOpen={() => setOpen("chase")} />
          <Item label="Reconciliation" where="Exchange / completion flow" onOpen={() => setOpen("recon")} />
          <Item label="Chain visualiser" where="ViewChainButton" onOpen={() => setOpen("chain")} />
          <Item label="Add chain node" where="Inside the chain drawer" onOpen={() => setOpen("node")} />
          <Item label="Archived rounds" where="File · after a relist" onOpen={() => setOpen("archived")} />
          <Item label="Design lab (glass picker)" where="Top bar · Ellis only" onOpen={() => setOpen("designLab")} />
          {/* Sample glass-tagged cards so the Design Lab has something to list. */}
          <div style={{ display: "flex", gap: 10, marginTop: 4, flexWrap: "wrap" }}>
            <span style={inlineLabel}>Design-lab targets:</span>
            {[["gl-sample-1", "File health card"], ["gl-sample-2", "Next milestone card"], ["gl-sample-3", "Reminders card"]].map(([id, label]) => (
              <div key={id} data-glass-id={id} data-glass-variant="v00" data-glass-label={label} className="glass-card" style={{ padding: "8px 14px", borderRadius: 10, fontSize: 12, color: "var(--agent-text-secondary)" }}>{label}</div>
            ))}
          </div>
        </Section>

        {/* MODALS */}
        <Section n={2} title="Modals" sub="Centred dialogs">
          <Item label="Undo milestone (cascade)" where="MilestoneRow · undo" onOpen={() => setOpen("undo")} />
          <Item label="Mortgage choice" where="Mortgage milestone" onOpen={() => setOpen("mortgage")} />
          <Item label="Survey N/R confirm" where="Survey milestone" onOpen={() => setOpen("surveyNr")} />
          <Item label="Add solicitor firm" where="SolicitorPicker" onOpen={() => setOpen("addFirm")} />
          <Item label="Add broker" where="BrokerPicker" onOpen={() => setOpen("addBroker")} />
          <Item label="Stop automation" where="AutomationControls" onOpen={() => setOpen("automationStop")} />
          <Item label="Duplicate address" where="New sale flow" onOpen={() => setOpen("dupAddr")} />
          <Item label="Unsaved changes" where="New sale form nav-away" onOpen={() => setOpen("navAway")} />
          <Item label="Welcome (first run)" where="First agent login" onOpen={() => setOpen("welcome")} />
          <Item label="Claim welcome" where="After claiming a file" onOpen={() => setOpen("claim")} />
          <Item label="Relist file" where="Withdrawn file · relist" onOpen={() => setOpen("relist")} />
          <Item label="Switch service type" where="Admin · self ⇄ outsourced" onOpen={() => setOpen("switchService")} />
          <Item label="WhatsApp group" where="Contacts · group helper" onOpen={() => setOpen("whatsapp")} />
          <Item label="Confirm-review queue" where="Queued client updates" onOpen={() => setOpen("confirmReview")} />
          <Item label="Change uploaded file" where="New sale · file swap" onOpen={() => setOpen("changeFile")} />
          <Item label="Negotiator billing block" where="Negotiator · billing" onOpen={() => setOpen("billingNeg")} />
          <Item label="Trial expired (paywall)" where="Trial over · card capture" onOpen={() => setOpen("trialExpired")} />
          <Item label="Trial banner + modal" where="Trial countdown banner" onOpen={() => setOpen("trialBanner")} />
        </Section>

        {/* TOASTS */}
        <Section n={3} title="Toasts" sub="Bottom-right transient notifications">
          <Item label="Success" where="e.g. 'Sale saved'" onOpen={() => toast.success("Sale saved", { description: "14 Birchwood Close is now active." })} />
          <Item label="Info" where="e.g. 'Chase queued'" onOpen={() => toast.info("Chase queued", { description: "Sarah Mitchell will be emailed at 9am." })} />
          <Item label="Warning" where="e.g. 'Overdue'" onOpen={() => toast.warning("File overdue", { description: "No activity for 11 days." })} />
          <Item label="Error + action" where="e.g. 'Failed — Undo'" onOpen={() => toast.error("Couldn't send chase", { action: { label: "Retry", onClick: () => toast.info("Retrying…") } })} />
          <Item label="Persistent (no auto-dismiss)" where="duration: 0" onOpen={() => toast.warning("Exchange blocked", { description: "Resolve outstanding enquiries first.", duration: 0 })} />
        </Section>

        {/* POPOVERS + PICKERS */}
        <Section n={4} title="Popovers & pickers" sub="Hover cards + portal dropdowns">
          <div style={{ display: "flex", alignItems: "center", gap: 14, flexWrap: "wrap" }}>
            <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
              <span style={inlineLabel}>Risk badge (hover / click)</span>
              <div style={{ display: "flex", gap: 10 }}>
                <RiskBadgeWithPopover raw={MOCK_HEALTH_LOW} />
                <RiskBadgeWithPopover raw={MOCK_HEALTH_HIGH} />
              </div>
            </div>
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: 4, marginTop: 4 }}>
            <span style={inlineLabel}>Missing-fee row popover</span>
            <MissingFeeRow id="mf-dev-001" propertyAddress={MOCK_ADDR} ownerLine="Sarah Mitchell" awaitingAssignment={false} txBasePath={`/agent/transactions/${MOCK_TX_ID}`} />
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 14, marginTop: 8, maxWidth: 620 }}>
            <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
              <span style={inlineLabel}>Solicitor picker</span>
              <SolicitorPicker label="Solicitor" value={solVal} onChange={setSolVal} />
            </div>
            <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
              <span style={inlineLabel}>Broker picker</span>
              <BrokerPicker label="Broker" value={brokerVal} onChange={setBrokerVal} preferredBroker={null} />
            </div>
          </div>
        </Section>

        {/* DROPDOWNS */}
        <Section n={5} title="Dropdown menus" sub="Portal / fixed-position menus">
          <div style={{ display: "flex", alignItems: "center", gap: 14, flexWrap: "wrap" }}>
            <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
              <span style={inlineLabel}>Status control</span>
              <StatusControl transactionId={MOCK_TX_ID} currentStatus="active" />
            </div>
            <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
              <span style={inlineLabel}>Changelog</span>
              <ChangelogDropdown />
            </div>
          </div>
        </Section>

        {/* FULL-SCREEN */}
        <Section n={6} title="Full-screen & floating" sub="Search, loading, celebration, feedback">
          <Item label="Global search (⌘K)" where="Top bar · always mounted" onOpen={() => setOpen("globalSearch")} />
          <Item label="Submission overlay" where="Submitting a new sale" onOpen={() => { setOpen("submission"); setTimeout(() => setOpen((k) => (k === "submission" ? null : k)), 3500); }} />
          <Item label="Exchange celebration" where="On exchange" onOpen={() => setOpen("celebrate")} />
          <Item label="Help & feedback" where="Professional navigation" onOpen={() => setOpen("feedback")} />
        </Section>

        {/* BANNERS */}
        <Section n={7} title="Inline banners" sub="AgentBanner — kinds info / warning / danger / success">
          <div style={{ display: "flex", flexDirection: "column", gap: 12, maxWidth: 720 }}>
            <AgentBanner kind="info" icon={<Info size={18} weight="fill" />} title="On hold" body="This file is paused. Automated chasing is off until you reactivate it." />
            <AgentBanner kind="success" icon={<CheckCircle size={18} weight="fill" />} title="Reminders ready" body="We've generated the reminder schedule for this file." />
            <AgentBanner kind="warning" icon={<Warning size={18} weight="fill" />} title="Fee not set" body="Add an agent fee so this sale counts toward your pipeline value." />
            <AgentBanner kind="danger" icon={<WarningOctagon size={18} weight="fill" />} title="Chain setup failed" body="We couldn't link the onward purchase. Try again or set it manually." />
          </div>
        </Section>

        {/* BUTTONS */}
        <Section n={8} title="Buttons" sub="Every style used across the app, with where each lives">
          <ButtonsShowcase />
        </Section>
      </div>

      {/* ─── Overlay mounts (real components, mock data) ─── */}
      {open === "chase" && <ChaseDrawer {...CHASE_PROPS} chaseCount={2} onClose={close} onSent={close} />}
      {open === "recon" && <ReconciliationDrawer isExchangeFlow outstanding={MOCK_RECON_ITEMS} initialEventDate={new Date().toISOString().split("T")[0]} onConfirm={close} onCancel={close} />}
      {open === "chain" && <ChainDrawer transactionId={MOCK_TX_ID} currentUserId={MOCK_USER_ID} onClose={close} onOpenAddNode={() => setOpen("node")} />}
      {open === "node" && <AddNodeDrawer direction={nodeDir} onClose={close} onSaved={close} />}
      {open === "archived" && <ArchivedRoundDrawer open transactionId={MOCK_TX_ID} archivedRounds={MOCK_ARCHIVED_ROUNDS} onClose={close} />}
      {open === "designLab" && <GlassPicksProvider initialPicks={{}}><DesignLabDrawer open onClose={close} /></GlassPicksProvider>}
      {open === "welcome" && <WelcomeModal />}
      {open === "undo" && <UndoMilestoneModal milestoneName="Searches requested" milestoneId="m-dev-001" undoData={MOCK_UNDO_CASCADE} isPending={false} onConfirm={close} onCancel={close} />}
      {open === "mortgage" && <MortgageModal buyerNames={["Jane Smith"]} onConfirm={close} onCancel={close} />}
      {open === "surveyNr" && <SurveyNrConfirmModal onConfirm={close} onCancel={close} />}
      {open === "addFirm" && <AddFirmModal prefillName="" onClose={close} onCreated={close} />}
      {open === "addBroker" && <AddBrokerModal prefillName="" onClose={close} onCreated={close} />}
      {open === "automationStop" && <AutomationStopModal onPick={close} onClose={close} isPending={false} />}
      {open === "dupAddr" && <DuplicateAddressModal address={MOCK_ADDR} duplicateId="dup-001" assignedTo={null} onClose={close} onForceCreate={close} />}
      {open === "navAway" && <NavAwayModal isSaving={false} onDiscard={close} onStay={close} onSave={async () => close()} />}
      {open === "claim" && <ClaimWelcomeModal address={MOCK_ADDR} originatorAgency="Bath Estates" />}
      {open === "relist" && <RelistFileModal open transactionId={MOCK_TX_ID} previousPurchasePrice={38500000} inChain={false} onClose={close} />}
      {open === "switchService" && <SwitchServiceTypeModal open transactionId={MOCK_TX_ID} current="self_managed" onClose={close} />}
      {open === "whatsapp" && <WhatsappGroupModal open onClose={close} transactionId={MOCK_TX_ID} address={MOCK_ADDR} contacts={MOCK_CONTACTS} sellerUrl={null} buyerUrl={null} />}
      {open === "confirmReview" && <ConfirmReviewModal open onClose={close} transactionId={MOCK_TX_ID} items={MOCK_QUEUE_ITEMS} loading={false} onChange={() => {}} />}
      {open === "changeFile" && <ChangeFileModal onConfirm={close} onCancel={close} />}
      {open === "billingNeg" && <BillingNegotiatorModal open onClose={close} />}
      {open === "trialExpired" && <TrialExpiredModal publishableKey="pk_test_placeholder" source="hub" onClose={close} termsAcknowledged={false} termsVersionId="tv1" termsVersionTag="v1" termsSections={MOCK_TERMS} />}
      {open === "trialBanner" && <TrialBannerWithModal publishableKey="pk_test_placeholder" termsAcknowledged={false} termsVersionId="tv1" termsVersionTag="v1" termsSections={MOCK_TERMS} />}
      {open === "celebrate" && <ExchangeCelebration address={MOCK_ADDR} onDismiss={close} />}
      {open === "feedback" && <HelpDrawer open mode="modal" width={520} title="Help & feedback" onClose={()=>setOpen(null)}><HelpPanel sample={[{id:"example",version:1,area:"Example",title:"How do I try this preview?",answer:"Use the search field or choose a topic.",steps:["Open a result to see the instructions.","Try the feedback buttons below."],retry:"This preview never submits a report.",keywords:["demo"],relevant:true}]}/></HelpDrawer>}
      <AgentGlobalSearch />
      <SubmissionOverlay isVisible={open === "submission"} />
    </main>
  );
}

// ─── Layout helpers ─────────────────────────────────────────────────────────

const inlineLabel: React.CSSProperties = {
  fontSize: 11, fontWeight: 700, letterSpacing: ".05em", textTransform: "uppercase", color: "var(--agent-text-muted)",
};

function Section({ n, title, sub, children }: { n: number; title: string; sub: string; children: React.ReactNode }) {
  return (
    <section style={{ border: "0.5px solid var(--agent-border, rgba(15,23,42,.08))", borderRadius: 16, overflow: "hidden", background: "var(--agent-surface-elevated, rgba(255,255,255,.5))" }}>
      <div style={{ display: "flex", alignItems: "center", gap: 12, padding: "16px 20px", borderBottom: "0.5px solid var(--agent-border, rgba(15,23,42,.08))" }}>
        <span style={{ width: 24, height: 24, borderRadius: "50%", background: "var(--agent-coral, #ff6b4a)", color: "#fff", fontSize: 12, fontWeight: 800, display: "flex", alignItems: "center", justifyContent: "center" }}>{n}</span>
        <span style={{ fontSize: 15, fontWeight: 700, color: "var(--agent-text-primary)" }}>{title}</span>
        <span style={{ fontSize: 12, color: "var(--agent-text-muted)", marginLeft: "auto" }}>{sub}</span>
      </div>
      <div style={{ padding: "18px 20px", display: "flex", flexDirection: "column", gap: 12 }}>{children}</div>
    </section>
  );
}

function Item({ label, where, onOpen }: { label: string; where: string; onOpen: () => void }) {
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
      <button type="button" onClick={onOpen} className="agent-btn agent-btn-sm agent-btn-primary" style={{ flexShrink: 0 }}>
        Show
      </button>
      <div style={{ display: "flex", flexDirection: "column", minWidth: 0 }}>
        <span style={{ fontSize: 13.5, fontWeight: 600, color: "var(--agent-text-primary)" }}>{label}</span>
        <span style={{ fontSize: 12, color: "var(--agent-text-muted)" }}>{where}</span>
      </div>
    </div>
  );
}

// ─── Buttons showcase ───────────────────────────────────────────────────────

function ButtonsShowcase() {
  const variants = ["primary", "secondary", "ghost", "danger"] as const;
  const sizes = ["xs", "sm", "md", "lg"] as const;
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 24 }}>
      <div>
        <p style={inlineLabel}>Button primitive — variant × size (components/ui/Button.tsx)</p>
        <p style={btnWhere}>Used in MilestoneRow, RemindersSection, AddManualTaskForm</p>
        <table style={{ borderCollapse: "separate", borderSpacing: "12px 12px" }}>
          <tbody>
            {variants.map((v) => (
              <tr key={v}>
                <td style={{ fontSize: 12, fontWeight: 700, color: "var(--agent-text-muted)", textTransform: "capitalize" }}>{v}</td>
                {sizes.map((s) => (
                  <td key={s}><Button variant={v} size={s}>{s}</Button></td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
        <div style={{ display: "flex", gap: 12, marginTop: 6, alignItems: "center", flexWrap: "wrap" }}>
          <Button variant="primary" loading>Loading</Button>
          <Button variant="primary" disabled>Disabled</Button>
          <Button variant="secondary" disabled>Disabled</Button>
        </div>
      </div>

      <div>
        <p style={inlineLabel}>Raw agent-btn classes (agent-system.css)</p>
        <p style={btnWhere}>The class system the primitive wraps — used across ~80 files</p>
        <div style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "center" }}>
          <RawBtn cls="agent-btn agent-btn-sm agent-btn-primary" label="primary" where="AddFirmModal, MortgageModal" />
          <RawBtn cls="agent-btn agent-btn-sm agent-btn-secondary" label="secondary" where="UndoMilestoneModal, NavAwayModal" />
          <RawBtn cls="agent-btn agent-btn-sm agent-btn-ghost" label="ghost" where="ChaseDrawer" />
          <RawBtn cls="agent-btn agent-btn-sm agent-btn-danger" label="danger" where="AccountDangerZone, SurveyNrConfirmModal" />
          <RawBtn cls="agent-btn agent-btn-sm agent-btn-ghost-bordered" label="ghost-bordered" where="SolicitorSection" />
          <RawBtn cls="agent-btn agent-btn-sm agent-btn-color-primary" label="color-primary" where="EmailPreviewModal, NewSaleFlow (!important escape hatch)" />
        </div>
        <div style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "center", marginTop: 10 }}>
          <span style={btnWhere}>Sizes:</span>
          <button className="agent-btn agent-btn-xs agent-btn-primary">xs</button>
          <button className="agent-btn agent-btn-sm agent-btn-primary">sm</button>
          <button className="agent-btn agent-btn-md agent-btn-primary">md</button>
          <button className="agent-btn agent-btn-lg agent-btn-primary">lg</button>
        </div>
      </div>

      <div>
        <p style={inlineLabel}>Link buttons &amp; icon buttons</p>
        <p style={btnWhere}>agent-link (EmailPreviewModal, TransactionNotes) · agent-icon-btn (dismiss)</p>
        <div style={{ display: "flex", gap: 16, flexWrap: "wrap", alignItems: "center" }}>
          <button className="agent-link">Edit</button>
          <button className="agent-link agent-link-primary">Generate summary</button>
          <button className="agent-link agent-link-muted">View all</button>
          <button className="agent-icon-btn agent-icon-btn-md" aria-label="Close">✕</button>
          <button className="agent-icon-btn agent-icon-btn-sm" aria-label="Close">✕</button>
        </div>
      </div>

      <div>
        <p style={inlineLabel}>Segment / toggle pills</p>
        <p style={btnWhere}>agent-segment-pill — tenure / purchase-type / mode pickers</p>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "flex-start" }}>
          <button className="agent-segment-pill on">Freehold</button>
          <button className="agent-segment-pill">Leasehold</button>
          <span style={{ width: 12 }} />
          <button className="agent-segment-pill agent-segment-pill-sm on">Mortgage</button>
          <button className="agent-segment-pill agent-segment-pill-sm">Cash</button>
          <span style={{ width: 12 }} />
          <button className="agent-segment-pill on" style={{ flexDirection: "column", alignItems: "flex-start" }}>
            Outsourced<span className="agent-segment-pill-note">We progress it for you</span>
          </button>
        </div>
      </div>

      <div>
        <p style={inlineLabel}>Toggle / switch buttons</p>
        <p style={btnWhere}>Sun/Moon theme toggle (ThemeModeToggle) · on/off switches (used on files + settings)</p>
        <div style={{ display: "flex", gap: 16, flexWrap: "wrap", alignItems: "center" }}>
          <ThemeModeToggle initialMode="light" />
          <span style={{ fontSize: 11, color: "var(--agent-text-muted)" }}>← real theme toggle · plus the switch at the top of this page and throughout the app</span>
        </div>
      </div>
    </div>
  );
}

const btnWhere: React.CSSProperties = { fontSize: 11.5, color: "var(--agent-text-muted)", margin: "2px 0 10px", fontStyle: "italic" };

function RawBtn({ cls, label, where }: { cls: string; label: string; where: string }) {
  return (
    <span style={{ display: "inline-flex", flexDirection: "column", gap: 4, alignItems: "flex-start" }}>
      <button className={cls}>{label}</button>
      <span style={{ fontSize: 10, color: "var(--agent-text-muted)" }}>{where}</span>
    </span>
  );
}
