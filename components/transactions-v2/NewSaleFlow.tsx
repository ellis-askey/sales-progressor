"use client";

import {loadWelcome} from "@/app/actions/welcome-journey";
import {isSetup, type WelcomeContext} from "@/lib/welcome/model";
import {useWelcomeFlow} from "@/components/welcome/WelcomeProvider";
import {FirstSaleReview} from "@/components/welcome/FirstSaleReview";
import { useState, useRef, useCallback, useEffect } from "react";
import type { CSSProperties } from "react";
import { useRouter } from "next/navigation";
import * as Sentry from "@sentry/nextjs";
import SegmentedControl from "@/components/arc/segmented-control/segmented-control";
import "@/components/arc/cookie-consent/scope.css";
import { MemoStatusBar } from "@/components/transactions-v2/hero/MemoStatusBar";
import { HeroCard } from "@/components/transactions-v2/HeroCard";
import { ResearchPanel } from "@/components/transactions-v2/ResearchPanel";
import { PropertyDossier } from "@/components/transactions-v2/PropertyDossier";
import { EarningsBuilder } from "@/components/transactions-v2/EarningsBuilder";
import type { MilestoneDefinitionSlim } from "@/components/transactions-v2/milestone-visibility";
import { usePropertyIntel } from "@/lib/hooks/usePropertyIntel";
import { useSolidMode } from "@/lib/hooks/useSolidMode";
import { DemoHeroCard } from "@/components/transactions-v2/DemoHeroCard";
import { SaleHeroEditable } from "@/components/transactions-v2/SaleHeroEditable";
import { ProgressorPicker, type ProgressorOption } from "@/components/transactions-v2/ProgressorPicker";
import { Stage2Sections } from "@/components/transactions-v2/form/Stage2Sections";
import { ChainBuildMap } from "@/components/chain/ChainBuildMap";
import { FormChainSection } from "@/components/transactions-v2/form/FormChainSection";
import type { StubFormData } from "@/components/chain/AddNodeDrawer";
import { RequiredPrompt } from "@/components/transactions-v2/form/RequiredPrompt";
import { InlineAlert } from "@/components/ui/InlineAlert";
import { Select } from "@/components/ui/Select";
import { Button } from "@/components/arc/button/button";
import "@/components/arc/cookie-consent/scope.css";
import { NotesSection } from "@/components/transactions-v2/form/NotesSection";
import { CollapsibleSection } from "@/components/transactions-v2/form/CollapsibleSection";
import { ChangeFileModal } from "@/components/transactions-v2/form/ChangeFileModal";
import { NavAwayModal } from "@/components/transactions-v2/NavAwayModal";
import { DuplicateAddressModal } from "@/components/transactions-v2/DuplicateAddressModal";
import { RelistCatchModal } from "@/components/transactions-v2/RelistCatchModal";
import { RelistFileModal } from "@/components/transaction/RelistFileModal";
import type { PurchaseType } from "@prisma/client";
import { SubmissionOverlay } from "@/components/transactions-v2/SubmissionOverlay";
import { DraftPanel } from "@/components/transactions-v2/DraftPanel";
import { autoFillSolicitor } from "@/components/transactions-v2/form/SolicitorSection";
import { defaultFormFields, isChainLikely, chainOpenReason } from "@/components/transactions-v2/form/types";
import type { InMemoryStub } from "@/components/transactions-v2/form/types";
import { NULL_MEMO_SOURCES } from "@/components/transactions-v2/types";
import type { ExtractedMemoData, FlowState, DraftEntry, MemoSources, ContactEntry } from "@/components/transactions-v2/types";
import type { FormFields } from "@/components/transactions-v2/form/types";
import { createTransactionAction, saveDraftAction, discardDraftAction } from "@/app/actions/transactions";
import { syncBusinessSubscriptionAction } from "@/app/actions/progression-clients";
import { AddCardGateModal, type CardGatePreview, type GateNotice } from "@/components/progression/AddCardGateModal";
import { mapPairwiseConflicts, type ContactConflict } from "@/lib/contacts/dedupe";
import { cleanPhone, formatPostcode, isValidUKPostcode } from "@/lib/utils/address";
import { titleCase, titleCaseKeepAcronyms } from "@/lib/utils";
import { looksLikeBusiness } from "@/lib/contacts/business";
import { useAgentToast } from "@/components/agent/AgentToaster";

const SLOW_THRESHOLD_MS = 15_000;

// Coral-preserving tokens for the File-worth / Sold-prices segmented control.
const WORTH_TAB_TOK = {
  ["--surface-muted"]: "rgba(15,23,42,0.05)",
  ["--border"]: "var(--agent-border-default, rgba(45,24,16,0.10))",
  ["--text-muted"]: "var(--agent-text-secondary)",
  ["--foreground"]: "var(--agent-text-primary)",
  ["--radius-control"]: "10px",
  ["--control-height-sm"]: "30px",
  ["--text-sm"]: "12px",
  ["--sc-selection-bg"]: "var(--agent-coral-deep, #FF6B4A)",
  ["--sc-selection-fg"]: "var(--agent-text-on-coral, #fff)",
  ["--sc-selection-border"]: "transparent",
  ["--shadow-resting"]: "0 2px 6px rgba(255,107,74,0.28)",
} as CSSProperties;

// Resolve a form contact into the shape we persist. A business (name looks
// like a company and the nudge wasn't dismissed) stores the person in `name`
// when we were given one, otherwise keeps the company in `name`; `companyName`
// is always the company. Individuals keep name and null company. Mirrors the
// add-contact split in components/contacts so both entry points agree.
function resolveBusinessSplit(c: ContactEntry): { name: string; companyName: string | null } {
  const typed = c.name.trim();
  const biz = looksLikeBusiness(typed) && !c.bizDismissed;
  const person = c.contactPerson?.trim();
  if (biz) return { name: person || typed, companyName: typed };
  return { name: typed, companyName: null };
}

// ── Memo source computation ────────────────────────────────────────────────────

function computeMemoSources(data: ExtractedMemoData, fields: FormFields): MemoSources {
  // Suppress "failed" hint once the user has filled the field themselves
  const fill = (extracted: boolean, hasValue: boolean) =>
    extracted ? "extracted" : hasValue ? null : "failed";
  return {
    streetAddress: fill(data.streetAddress != null, !!fields.streetAddress.trim()),
    city: fill(data.city != null, !!fields.city.trim()),
    postcode: fill(data.postcode != null, !!fields.postcode.trim()),
    purchasePricePence: fill(data.purchasePricePence != null, !!fields.purchasePricePence),
    tenure: fill(data.tenure != null, !!fields.tenure),
    purchaseType: "not_on_memos",
    vendors: fill(data.vendors.some((v) => v.name?.trim()), fields.vendors.some((v) => v.name.trim())),
    purchasers: fill(data.purchasers.some((p) => p.name?.trim()), fields.purchasers.some((p) => p.name.trim())),
    vendorSolicitor: fill(data.vendorSolicitor != null, !!fields.vendorSolicitor),
    purchaserSolicitor: fill(data.purchaserSolicitor != null, !!fields.purchaserSolicitor),
    agentFee: "not_on_memos",
  };
}

function populateFormFromExtraction(
  data: ExtractedMemoData,
  defaultProgressedBy: "agent" | "progressor" = "agent",
): FormFields {
  const fields = defaultFormFields(defaultProgressedBy);

  if (data.streetAddress) fields.streetAddress = titleCase(data.streetAddress);
  if (data.city) fields.city = titleCase(data.city);
  if (data.postcode) fields.postcode = formatPostcode(data.postcode);
  if (data.purchasePricePence) fields.purchasePricePence = data.purchasePricePence;
  if (data.tenure) fields.tenure = data.tenure;

  // A memo party is a business when the model flagged a companyName, OR the
  // plain name itself reads like a company (safety net for memos the model
  // didn't explicitly split). The company goes in the primary `name` field,
  // the named signatory (if any) in `contactPerson`.
  const toEntry = (p: { name: string; companyName?: string | null; phone?: string; email?: string }): ContactEntry => {
    const company = p.companyName?.trim() || (looksLikeBusiness(p.name ?? "") ? (p.name ?? "").trim() : "");
    const phone = cleanPhone(p.phone ?? "");
    const email = p.email ?? "";
    if (company) {
      // When the company was carried in companyName, p.name is the signatory;
      // when the name itself was the company, there's no separate person.
      const person = p.companyName?.trim() ? (p.name?.trim() ?? "") : "";
      return { name: titleCaseKeepAcronyms(company), contactPerson: person ? titleCase(person) : "", phone, email };
    }
    return { name: titleCase(p.name), phone, email };
  };

  if (data.vendors?.length) {
    const populated = data.vendors.filter((v) => v.name?.trim() || v.companyName?.trim());
    if (populated.length) fields.vendors = populated.map(toEntry);
  }

  if (data.purchasers?.length) {
    const populated = data.purchasers.filter((p) => p.name?.trim() || p.companyName?.trim());
    if (populated.length) fields.purchasers = populated.map(toEntry);
  }

  return fields;
}

function populateFormFromDraft(draft: DraftEntry): FormFields {
  const parts = draft.propertyAddress.split(", ");
  const streetAddress = parts[0] ?? "";
  const city = parts.length >= 3 ? parts.slice(1, -1).join(", ") : (parts[1] ?? "");
  const postcode = parts.length >= 3 ? (parts[parts.length - 1] ?? "") : "";

  // Restore the business split: a draft contact with a companyName shows the
  // company in the primary field, and the person we address (the stored name,
  // when it differs from the company) as the contact person.
  const draftToEntry = (c: { name: string; companyName?: string | null; phone: string | null; email: string | null }): ContactEntry => {
    const company = c.companyName?.trim();
    if (company) {
      const person = c.name.trim() && c.name.trim() !== company ? c.name.trim() : "";
      return { name: company, contactPerson: person, phone: c.phone ?? "", email: c.email ?? "" };
    }
    return { name: c.name, phone: c.phone ?? "", email: c.email ?? "" };
  };
  const vendors: ContactEntry[] = draft.vendors.length > 0
    ? draft.vendors.map(draftToEntry)
    : [{ name: "", phone: "", email: "" }];
  const purchasers: ContactEntry[] = draft.purchasers.length > 0
    ? draft.purchasers.map(draftToEntry)
    : [{ name: "", phone: "", email: "" }];

  const vendorSolicitor = draft.vendorSolicitor ?? null;
  const purchaserSolicitor = draft.purchaserSolicitor ?? null;
  const vendorIsReferral = !!(draft.referredFirmId && vendorSolicitor?.firmId === draft.referredFirmId);
  const purchaserIsReferral = !!(draft.referredFirmId && purchaserSolicitor?.firmId === draft.referredFirmId);
  const agentFeeType: "amount" | "percent" = draft.agentFeePercent != null ? "percent" : "amount";

  return {
    streetAddress,
    city,
    postcode,
    purchasePricePence: draft.purchasePrice,
    tenure: (draft.tenure === "freehold" || draft.tenure === "leasehold") ? draft.tenure : "",
    isShareOfFreehold: false,
    purchaseType: (draft.purchaseType === "mortgage" || draft.purchaseType === "cash_buyer" || draft.purchaseType === "cash_from_proceeds") ? draft.purchaseType : "",
    progressedBy: draft.progressedBy === "progressor" ? "progressor" : "agent",
    // The draft list doesn't carry the photo path; a re-loaded draft starts
    // without a hero photo (the row keeps it, but the client list doesn't).
    photoStoragePath: null,
    vendors,
    purchasers,
    vendorSolicitor,
    purchaserSolicitor,
    vendorIsReferral,
    purchaserIsReferral,
    agentFeeType,
    agentFeeAmount: agentFeeType === "amount" ? draft.agentFeeAmount : null,
    agentFeePercentStr: draft.agentFeePercent != null ? String(draft.agentFeePercent) : "",
    agentFeeVat: draft.agentFeeIsVatInclusive ? "inclusive" : "exclusive",
    referralFee: draft.referralFee,
    broker: draft.broker,
    brokerReferralFee: draft.brokerReferralFee,
    purchaserBrokerReferral: draft.purchaserBrokerReferral,
    onwardBroker: draft.onwardBroker,
    onwardBrokerReferralFee: draft.onwardBrokerReferralFee,
    onwardBrokerReferral: draft.onwardBrokerReferral,
    notes: draft.notes ?? "",
    chainStubs: draft.chainStubs as InMemoryStub[],
    chainExpanded: draft.chainStubs.length > 0,
    // Drafts don't carry an assigned owner — picker defaults to the
    // current director if rendered, otherwise the field stays empty
    // and the server falls back to the caller.
    assignToUserId: "",
    // In-house progression: the chosen progressor (assignedUserId). Empty = none.
    inHouseProgressorId: "",
  };
}

function buildDraftInput(fields: FormFields, mosData: ExtractedMemoData | null, draftId?: string) {
  const propertyAddress = [fields.streetAddress, fields.city, fields.postcode].map((s) => s.trim()).filter(Boolean).join(", ") || "Draft";
  const referredFirmId = fields.vendorIsReferral
    ? (fields.vendorSolicitor?.firmId ?? null)
    : fields.purchaserIsReferral
    ? (fields.purchaserSolicitor?.firmId ?? null)
    : null;
  return {
    draftId,
    propertyAddress,
    tenure: fields.tenure || null,
    purchaseType: fields.purchaseType || null,
    purchasePrice: fields.purchasePricePence,
    notes: fields.notes.trim() || null,
    agentFeeAmount: fields.agentFeeType === "amount" ? fields.agentFeeAmount : null,
    agentFeePercent: fields.agentFeeType === "percent" ? (parseFloat(fields.agentFeePercentStr) || null) : null,
    agentFeeIsVatInclusive: fields.agentFeeVat === "inclusive",
    vendors: fields.vendors.filter((v) => v.name.trim()).map((v) => ({ ...resolveBusinessSplit(v), phone: v.phone.trim() || null, email: v.email.trim() || null })),
    purchasers: fields.purchasers.filter((p) => p.name.trim()).map((p) => ({ ...resolveBusinessSplit(p), phone: p.phone.trim() || null, email: p.email.trim() || null })),
    vendorSolicitorFirmId: fields.vendorSolicitor?.firmId ?? null,
    vendorSolicitorContactId: fields.vendorSolicitor?.contactId ?? null,
    purchaserSolicitorFirmId: fields.purchaserSolicitor?.firmId ?? null,
    purchaserSolicitorContactId: fields.purchaserSolicitor?.contactId ?? null,
    referredFirmId,
    referralFee: referredFirmId ? fields.referralFee : null,
    brokerFirmId: fields.broker?.firmId ?? null,
    brokerContactId: fields.broker?.contactId ?? null,
    brokerReferralFee: fields.broker ? fields.brokerReferralFee : null,
    purchaserBrokerReferral: fields.broker ? fields.purchaserBrokerReferral : false,
    onwardBrokerFirmId: fields.onwardBroker?.firmId ?? null,
    onwardBrokerContactId: fields.onwardBroker?.contactId ?? null,
    onwardBrokerReferralFee: fields.onwardBroker ? fields.onwardBrokerReferralFee : null,
    onwardBrokerReferral: fields.onwardBroker ? fields.onwardBrokerReferral : false,
    mosStoragePath: mosData?.mosStoragePath ?? null,
    mosFileSize: mosData?.mosFileSize ?? null,
    mosMimeType: mosData?.mosMimeType ?? null,
    mosFilename: mosData?.mosFilename ?? null,
    progressedBy: fields.progressedBy,
    chainStubs: fields.chainStubs,
  };
}

// ── Submit button ─────────────────────────────────────────────────────────────

function SubmitButton({
  isSubmitting, isDisabled, buttonText, onClick,
}: {
  isSubmitting: boolean;
  isDisabled: boolean;
  buttonText: string;
  onClick: () => void;
}) {
  // Canonical arc Button, coral primary via the token override.
  return (
    <Button
      type="button"
      variant="primary"
      size="lg"
      loading={isSubmitting}
      disabled={isDisabled}
      onClick={onClick}
      style={{ ["--foreground" as string]: "#FF6B4A", ["--background" as string]: "#ffffff", flex: "2 1 220px", minWidth: 0 }}
    >
      {isSubmitting ? "Creating…" : buttonText}
    </Button>
  );
}

function OutsourcedHintCard({ text }: { text: string }) {
  // Canonical InlineAlert (bordered warning, not a washed card).
  return (
    <div style={{ marginBottom: 8 }}>
      <InlineAlert kind="warning">{text}</InlineAlert>
    </div>
  );
}

function SaveDraftButton({ isSaving, onClick }: { isSaving: boolean; onClick: () => void }) {
  // Canonical arc Button, secondary (white / outline), peer height to the primary.
  return (
    <Button
      type="button"
      variant="secondary"
      size="lg"
      loading={isSaving}
      onClick={onClick}
      style={{ flex: "1 1 150px", minWidth: 0 }}
    >
      {isSaving ? "Saving draft…" : "Save draft"}
    </Button>
  );
}

// ── Types ─────────────────────────────────────────────────────────────────────

type OutsourcedError = { field: "vendors" | "purchasers"; message: string } | null;

type Props = {
  recommendedFirms: { id: string; defaultReferralFeePence: number | null }[];
  preferredBroker: import("@/components/brokers/BrokerPicker").BrokerSelection | null;
  preferredBrokerDefaultFee: number | null;
  initialDrafts: DraftEntry[];
  allMilestoneDefinitions: MilestoneDefinitionSlim[];
  // Server-resolved: only true on the agent's very first sale AND only if
  // they've never clicked "I won't be using the portal" before. Once either
  // condition flips, the prompt is permanently hidden.
  showPortalPrompt: boolean;
  // Per-agency default for the "progressed by" toggle. Legacy progressor-
  // managed agencies start on "progressor" (send to us); everyone else
  // starts on "agent" (self-progress). Computed server-side by
  // deriveDefaultProgressedBy in lib/agency/default-progressed-by.ts.
  defaultProgressedBy: "agent" | "progressor";
  // Director-only assignment picker. When the viewer is a director, the
  // page pre-fetches every director/negotiator in the agency and passes
  // them in; the form renders an "Assign to" dropdown so the director
  // can hand the file to another agent on creation. Negotiators get
  // null and never see the picker.
  isDirector: boolean;
  currentUserId: string;
  assignableAgents: import("@/lib/services/agency-team").AssignableAgent[];
  // In-house progression (Boardwalk): when the agency has it enabled, the new-sale
  // flow shows two pickers — "Who agreed this sale?" (the client manager, agentUserId,
  // reusing assignToUserId) and "Who's progressing it?" (the progressor, assignedUserId,
  // from inHouseProgressors, optional). See docs/active/in-house-progression/00-spec.md.
  inHouseProgressionEnabled: boolean;
  inHouseProgressors: import("@/lib/services/agency-team").AssignableAgent[];
  showDemoHero: boolean;
  // Fee config for the earnings builder — the agency's outsourced-fee tier and
  // whether they're still inside the 14-day free-outsourcing trial.
  feeTier: string;
  legacyOutsourcedFeePence: number | null;
  withinTrial: boolean;
  // Progression-business create-for-client: when set, this sale is created for
  // the given client agency (owned by it, tagged to the actor's business, and
  // assigned to the actor). Hides the "self-progress / send to us" toggle — an
  // external business is always the progressor — and is validated server-side.
  clientAgencyId?: string;
  // Invited-agent routing: the progression business that set up this agency (name
  // for the "Send to us" label, per-client rate card for the earnings panel). Null
  // when the agency self-signed-up. "Send to us" then routes to them + prices off
  // the card (handled server-side in createTransactionAction).
  progressorName?: string | null;
  progressorFeeModel?: import("@/lib/progression/client-fees").ClientFeeModel | null;
  // Multi-progressor: every progression business this agency is a client of. When
  // 2+, "Send to us" shows a per-sale picker; the chosen one's name + fee drive
  // the hero/earnings, and its id is sent as progressionBusinessId. A 0/1-length
  // list leaves behaviour exactly as before (server resolves the single primary).
  progressors?: ProgressorOption[];
  // Outsourced-sunset master switch (server-resolved from OUTSOURCED_INTAKE_ENABLED).
  // False once TSP's own intake is gated off: the "Send to us" option is then hidden
  // for an agency whose only destination would be TSP. An agency with an external
  // progressor (progressors.length >= 1) keeps "Send to them" regardless. Defaults
  // true, so omitting it preserves today's behaviour exactly.
  outsourcingToTspAllowed?: boolean;
  // Progressor (owner or team member) creating a sale for one of their clients.
  // They pick which client agency the sale is for and who to assign it to, in the
  // flow. The file is always outsourced to their business (no self-progress toggle).
  isProgressorCreate?: boolean;
  clientAgencies?: Array<{ id: string; name: string; feeSet: boolean }>;
  businessMembers?: Array<{ id: string; name: string }>;
  // Billing gate for a progression business (computed server-side): needsCard opens
  // the add-a-card form (owner, no card); salesNotice opens a message instead
  // (teammate "ask your owner", or a paused/overdue plan). Only one is ever set.
  needsCard?: boolean;
  salesNotice?: GateNotice | null;
  publishableKey?: string;
  // Pro-rata preview for the add-a-card modal (null when no card is needed).
  cardGatePreview?: CardGatePreview | null;
};

// ── Component ─────────────────────────────────────────────────────────────────

export function NewSaleFlow({ recommendedFirms, preferredBroker, preferredBrokerDefaultFee, initialDrafts, allMilestoneDefinitions, showPortalPrompt, defaultProgressedBy, isDirector, currentUserId, assignableAgents, inHouseProgressionEnabled, inHouseProgressors, showDemoHero, feeTier, legacyOutsourcedFeePence, withinTrial, clientAgencyId, progressorName = null, progressorFeeModel = null, progressors = [], outsourcingToTspAllowed = true, isProgressorCreate = false, clientAgencies = [], businessMembers = [], needsCard = false, salesNotice = null, publishableKey = "", cardGatePreview = null }: Props) {
  const { toast } = useAgentToast();
  const router = useRouter();
  const welcome = useWelcomeFlow();
  const onboarding = !!welcome?.account && welcome.account.step !== "complete" && isSetup(welcome.account.kind);
  const presented=useRef(false);
  const inviteChain=useRef(false);
  const [reviewFirst,showReview]=useState<WelcomeContext|null>(null);
  const [checkingFirst,checkFirst]=useState(false);
  const [needsAgencyCard,showBilling]=useState(false);
  const manualAddress=useRef({postcode:"",streetAddress:""});


  // ── Flow state ────────────────────────────────────────────────────────────
  const [flowState, setFlowState] = useState<FlowState>("hero");
  const [stage, setStage] = useState<1 | 2>(1);
  const [isSlow, setIsSlow] = useState(false);
  const [extractedData, setExtractedData] = useState<ExtractedMemoData | null>(null);
  const [extractionError, setExtractionError] = useState<string | null>(null);

  // ── Form state ────────────────────────────────────────────────────────────
  const [formFields, setFormFields] = useState<FormFields>(() => ({
    ...defaultFormFields(defaultProgressedBy),
    // In-house progression: a progressor adding a sale is taking it on, so the
    // "Who's progressing it?" picker defaults to THEM (founder, 2026-11-10).
    // They can still pick a colleague or "Decide later". The server applies the
    // same default, so the data matches what the form shows.
    inHouseProgressorId:
      inHouseProgressionEnabled && inHouseProgressors.some((p) => p.id === currentUserId)
        ? currentUserId
        : "",
  }));
  const [manuallyEditedFields, setManuallyEditedFields] = useState<Set<string>>(new Set());

  // Progressor create: which client agency this sale is for. Pre-set when launched
  // from inside a client (clientAgencyId prop); otherwise chosen from the in-flow
  // dropdown. `effectiveClientAgencyId` is what the submit sends.
  const [selectedClientAgencyId, setSelectedClientAgencyId] = useState<string>(clientAgencyId ?? "");
  const effectiveClientAgencyId = clientAgencyId || selectedClientAgencyId;

  // Multi-progressor per-sale pick. Only relevant when the agency works with 2+
  // progressors AND the agent is sending to one ("Send to us"). No default — the
  // agent must choose (mirrors the server, which requires an explicit pick for a
  // 2+-progressor agency). For 0/1 progressors, progressorName/progressorFeeModel
  // (the primary) are used and nothing is sent — server behaviour is unchanged.
  const multiProgressor = progressors.length >= 2;
  const [progressorBusinessId, setProgressorBusinessId] = useState<string>("");
  const activeProgressor = multiProgressor ? progressors.find((p) => p.businessId === progressorBusinessId) ?? null : null;
  const effectiveProgressorName = multiProgressor ? (activeProgressor?.name ?? null) : progressorName;
  const effectiveProgressorFeeModel = multiProgressor ? (activeProgressor?.feeModel ?? null) : progressorFeeModel;

  // Billing gate: a progression business can't start a sale when it needs a card
  // (owner) or when billing needs attention (teammate / paused). The gate opens at
  // the FIRST action — the "Drop a memo" / "Fill in manually" buttons — before the
  // form. A submit-time check and the server backstops remain.
  //
  // billingSatisfied flips true the instant a card is saved inside the gate modal,
  // so the gate clears locally (before the server refresh lands) and we can resume
  // the exact action the user was mid-way through.
  const [billingSatisfied, setBillingSatisfied] = useState(false);
  const gated = (needsCard || !!salesNotice) && !billingSatisfied;
  const [cardOpen, setCardOpen] = useState(false);
  // What the user was trying to do when the gate opened, replayed once a card is
  // saved: re-run the memo drop (we keep the File), open the manual form, or submit.
  const [pendingResume, setPendingResume] = useState<
    { kind: "manual" } | { kind: "memo"; file: File } | { kind: "submit"; force: boolean } | null
  >(null);

  // ── Solicitor autofill tracking ───────────────────────────────────────────
  const [solFillingVendor, setSolFillingVendor] = useState(false);
  const [solFillingPurchaser, setSolFillingPurchaser] = useState(false);
  const [solHintVendor, setSolHintVendor] = useState<string | null>(null);
  const [solHintPurchaser, setSolHintPurchaser] = useState<string | null>(null);

  // ── Validation state ──────────────────────────────────────────────────────
  const [outsourcedError, setOutsourcedError] = useState<OutsourcedError>(null);

  // Clear outsourcedError as soon as the failing condition is resolved
  useEffect(() => {
    if (!outsourcedError) return;
    if (outsourcedError.field === "vendors") {
      const ok = formFields.vendors.some((v) => v.name.trim() && (v.phone.trim() || v.email.trim()));
      if (ok) setOutsourcedError(null);
    } else if (outsourcedError.field === "purchasers") {
      const ok = formFields.purchasers.some((p) => p.name.trim() && (p.phone.trim() || p.email.trim()));
      if (ok) setOutsourcedError(null);
    }
  }, [formFields.vendors, formFields.purchasers, outsourcedError]);

  // ── Submit state ──────────────────────────────────────────────────────────
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [duplicateInfo, setDuplicateInfo] = useState<{ id: string; assignedTo: string | null } | null>(null);
  // Relist catch (critique #296): when the matched file is reusable (on-hold or
  // fallen-through), offer to add the new buyer there instead of making a
  // duplicate. relistCatch holds the matched file; relistOpen swaps the catch
  // dialog for the pre-filled add-new-buyer modal.
  const [relistCatch, setRelistCatch] = useState<{ id: string; status: string | null; previousPurchasePrice: number | null; inChain: boolean; previousBuyerName: string | null; fileTenure: string | null; fileIsShareOfFreehold: boolean; fileVendorName: string | null; fileHasPhoto: boolean } | null>(null);
  const [relistOpen, setRelistOpen] = useState(false);

  // ── Draft state ───────────────────────────────────────────────────────────
  const firstSaleUpload = useRef<string | null>(null);
  const [currentDraftId, setCurrentDraftId] = useState<string | null>(null);
  const [drafts, setDrafts] = useState<DraftEntry[]>(initialDrafts);
  const [isSavingDraft, setIsSavingDraft] = useState(false);
  // JSON snapshot of the form as it was last persisted (draft save / auto-save).
  // The nav guard compares this to the live form so edits made AFTER a save are
  // still caught — otherwise, once a draft existed, later edits were lost
  // silently on navigate-away.
  const [savedSnapshot, setSavedSnapshot] = useState<string | null>(null);

  // ── UI state ──────────────────────────────────────────────────────────────
  const [showChangeFileModal, setShowChangeFileModal] = useState(false);
  const [showNavModal, setShowNavModal] = useState(false);
  const [pendingNavHref, setPendingNavHref] = useState<string | null>(null);

  // ── Property intel (right column) ─────────────────────────────────────────
  const intel = usePropertyIntel();
  const [fromMemo, setFromMemo] = useState(false);

  // ── Stage 1 summary bar expand/collapse ───────────────────────────────────
  const [stage1Expanded, setStage1Expanded] = useState(false);

  // ── Right column mode ─────────────────────────────────────────────────────
  const [rightColumnMode, setRightColumnMode] = useState<"earnings" | "research">("earnings");
  const isSolid = useSolidMode();

  // Right-column Notes: open by default on desktop, closed on smaller
  // breakpoints. Starts closed (SSR-safe) and opens on desktop after mount; the
  // key remounts CollapsibleSection so its default re-applies when the
  // breakpoint flips. 1200 matches the .new-sale-two-col split (agent-system
  // .css) — below it the right column stacks beneath the form, where an
  // auto-open Notes card would push the page even longer.
  const [notesOpenByDefault, setNotesOpenByDefault] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia("(min-width: 1200px)");
    const apply = () => setNotesOpenByDefault(mq.matches);
    apply();
    mq.addEventListener("change", apply);
    return () => mq.removeEventListener("change", apply);
  }, []);

  // ── Refs ──────────────────────────────────────────────────────────────────
  const abortRef = useRef<AbortController | null>(null);
  const slowTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  // Snapshot of form fields at extraction time — used for precise dirty tracking
  const extractedSnapshotRef = useRef<FormFields | null>(null);
  // Auto-scroll target when Stage 2 reveals in manual mode
  const stage2ContainerRef = useRef<HTMLDivElement>(null);

  // ── Derived ───────────────────────────────────────────────────────────────
  const memoSources: MemoSources = extractedData
    ? computeMemoSources(extractedData, formFields)
    : NULL_MEMO_SOURCES;

  const stage1Valid =
    formFields.streetAddress.trim().length >= 3 &&
    formFields.tenure !== "" &&
    formFields.purchaseType !== "";

  // Manual entry: once the core details are in (address + tenure + purchase
  // type), reveal the rest of the form automatically — it fades up. No button.
  useEffect(() => {
    if (flowState === "manual" && stage === 1 && stage1Valid) setStage(2);
  }, [flowState, stage, stage1Valid]);

  // A progression business creating their OWN sale is NOT an agency submitting a
  // file to us, so it shouldn't carry the strict "add-to-us" restraints (required
  // contacts, both solicitors fully set up). Treat it like a self-progress sale —
  // if they want to start with partial info, that's their call (critique #196).
  // Only a genuine agency->TSP outsource (progressedBy=progressor on an agency's
  // own new-sale page, isProgressorCreate=false) keeps the strict rules.
  const isOutsourced = formFields.progressedBy === "progressor" && !isProgressorCreate;

  // Form is considered dirty if the user has moved past the hero screen
  const formIsDirty = flowState !== "hero" && flowState !== "extracting";

  // There is unsaved data worth warning about if the form is live AND either no
  // draft has been saved yet, or the live form has diverged from the last saved
  // snapshot. This is what the navigate-away guards key off, so editing an
  // already-saved draft and leaving still prompts.
  const hasUnsavedData =
    formIsDirty &&
    (currentDraftId === null || savedSnapshot === null || JSON.stringify(formFields) !== savedSnapshot);

  // ── Precise dirty tracking via snapshot comparison ────────────────────────
  // Recomputes manuallyEditedFields whenever formFields change in extracted state.
  // "Type then untype" correctly removes the field from the dirty set.
  useEffect(() => {
    const snapshot = extractedSnapshotRef.current;
    if (!snapshot || flowState !== "extracted") return;
    const edited = new Set<string>();
    for (const key of Object.keys(snapshot) as (keyof FormFields)[]) {
      if (JSON.stringify(formFields[key]) !== JSON.stringify(snapshot[key])) {
        edited.add(key);
      }
    }
    setManuallyEditedFields(edited);
  }, [formFields, flowState]);

  // ── Auto-scroll when Stage 2 reveals in manual mode ──────────────────────
  useEffect(() => {
    if (stage !== 2 || flowState !== "manual") return;
    const timer = setTimeout(() => {
      stage2ContainerRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    }, 330);
    return () => clearTimeout(timer);
  }, [stage, flowState]);

  // ── Navigation guard — warn before tab close when form has unsaved data ──
  useEffect(() => {
    if (!hasUnsavedData) return;
    function handleBeforeUnload(e: BeforeUnloadEvent) {
      e.preventDefault();
      e.returnValue = "";
    }
    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => window.removeEventListener("beforeunload", handleBeforeUnload);
  }, [hasUnsavedData]);

  // ── In-app nav guard — intercept sidebar link clicks when form has unsaved data ──
  useEffect(() => {
    if (!hasUnsavedData) return;
    function clickHandler(e: MouseEvent) {
      const anchor = (e.target as Element).closest("a[href]") as HTMLAnchorElement | null;
      if (!anchor) return;
      const href = anchor.getAttribute("href");
      if (!href || !href.startsWith("/")) return;
      try {
        const url = new URL(href, window.location.origin);
        if (url.pathname === window.location.pathname) return;
      } catch { return; }
      e.preventDefault();
      e.stopPropagation();
      setPendingNavHref(href);
      setShowNavModal(true);
    }
    document.addEventListener("click", clickHandler, true);
    return () => document.removeEventListener("click", clickHandler, true);
  }, [hasUnsavedData]);

  // ── Nav-away modal handlers ───────────────────────────────────────────────

  function handleNavStay() {
    setShowNavModal(false);
    setPendingNavHref(null);
  }

  function handleNavDiscard() {
    setShowNavModal(false);
    if (pendingNavHref) router.push(pendingNavHref);
  }

  async function handleNavSaveDraft() {
    await saveDraft();
    setShowNavModal(false);
    if (pendingNavHref) router.push(pendingNavHref);
  }

  // ── Helpers ───────────────────────────────────────────────────────────────

  function clearTimers() {
    if (slowTimerRef.current) {
      clearTimeout(slowTimerRef.current);
      slowTimerRef.current = null;
    }
  }

  function resetToHero() {
    abortRef.current?.abort();
    clearTimers();
    setFlowState("hero");
    setStage(1);
    setIsSlow(false);
    setExtractedData(null);
    setExtractionError(null);
    setFormFields(defaultFormFields(defaultProgressedBy));
    setManuallyEditedFields(new Set());
    setSolFillingVendor(false);
    setSolFillingPurchaser(false);
    setSolHintVendor(null);
    setSolHintPurchaser(null);
    setOutsourcedError(null);
    setIsSubmitting(false);
    setDuplicateInfo(null);
    setCurrentDraftId(null);
    setSavedSnapshot(null);
    setIsSavingDraft(false);
    setShowChangeFileModal(false);
    extractedSnapshotRef.current = null;
    intel.clear();
    setFromMemo(false);
    setStage1Expanded(false);
    setRightColumnMode("earnings");
  }

  function updateFormFields(updates: Partial<FormFields>) {
    setFormFields((prev) => ({ ...prev, ...updates }));
  }

  // no-op — dirty tracking is handled by the useEffect above
  function markFieldEdited(_field: string) {}

  // ── Handlers ─────────────────────────────────────────────────────────────

  const handleFile = useCallback(async (file: File) => {
    // Card gate: a progression business with no card can't start a sale. Open the
    // add-a-card modal at this first action, before the form — and remember the
    // dropped file so we can resume extraction the moment a card is saved.
    if (gated) { setPendingResume({ kind: "memo", file }); setCardOpen(true); return; }
    abortRef.current?.abort();
    clearTimers();

    const controller = new AbortController();
    abortRef.current = controller;

    setFlowState("extracting");
    setStage(1);
    setIsSlow(false);
    setExtractionError(null);
    setExtractedData(null);
    setFormFields(defaultFormFields(defaultProgressedBy));
    setManuallyEditedFields(new Set());
    setSavedSnapshot(null);
    setSolFillingVendor(false);
    setSolFillingPurchaser(false);
    setSolHintVendor(null);
    setSolHintPurchaser(null);
    setOutsourcedError(null);
    extractedSnapshotRef.current = null;

    slowTimerRef.current = setTimeout(() => setIsSlow(true), SLOW_THRESHOLD_MS);

    const body = new FormData();
    body.append("file", file);

    try {
      const res = await fetch("/api/agent/memo-parse", {
        method: "POST",
        body,
        signal: controller.signal,
      });

      clearTimers();

      if (!res.ok) {
        // The route returns a plain, user-ready reason in `error` (wrong file
        // type, too large, couldn't read it, etc.). Surface that exact reason —
        // flagged userFacing so the catch shows it rather than the generic line.
        let reason = "";
        try {
          const body = await res.json();
          if (body && typeof body.error === "string") reason = body.error;
        } catch { /* non-JSON body — fall back to the generic reason below */ }
        const err = new Error(reason) as Error & { userFacing?: boolean };
        err.userFacing = reason.length > 0;
        throw err;
      }

      const data: ExtractedMemoData = await res.json();
      setExtractedData(data);

      const newFields = populateFormFromExtraction(data, defaultProgressedBy);
      extractedSnapshotRef.current = { ...newFields }; // snapshot before any user edits
      setFormFields(newFields);
      setManuallyEditedFields(new Set());

      setSolHintVendor(data.vendorSolicitor?.firm ?? null);
      setSolHintPurchaser(data.purchaserSolicitor?.firm ?? null);

      setFlowState("extracted");
      setRightColumnMode("earnings");
      setStage1Expanded(false);

      // Trigger property intel lookup from extracted address
      if (newFields.postcode.trim().length >= 5) {
        setFromMemo(true);
        intel.lookupImmediate({
          postcode: newFields.postcode,
          street: newFields.streetAddress || null,
          city: newFields.city || null,
        });
      }

      // Auto-save draft on MOS upload so the navigation guard doesn't fire
      const mosDraftInput = buildDraftInput(newFields, data, undefined);
      saveDraftAction(mosDraftInput).then((result) => {
        if (result.id === null) return; // internal account, no agency: silent skip (manual save shows the message)
        if (onboarding) firstSaleUpload.current = result.id;
        setCurrentDraftId(result.id);
        setSavedSnapshot(JSON.stringify(newFields));
        upsertDraftInList(result.id, mosDraftInput.propertyAddress, {
          tenure: newFields.tenure || null,
          purchaseType: newFields.purchaseType || null,
          purchasePrice: newFields.purchasePricePence,
          vendors: newFields.vendors.filter((v) => v.name.trim()).map((v) => ({ name: v.name.trim(), phone: v.phone.trim() || null, email: v.email.trim() || null })),
          purchasers: newFields.purchasers.filter((p) => p.name.trim()).map((p) => ({ name: p.name.trim(), phone: p.phone.trim() || null, email: p.email.trim() || null })),
          progressedBy: newFields.progressedBy,
          // vendorSolicitor / purchaserSolicitor are null here — autofill runs after this
        });
      }).catch(() => {});

      // Solicitor autofill — non-blocking, runs after state update
      if (data.vendorSolicitor?.firm) {
        setSolFillingVendor(true);
        autoFillSolicitor(
          titleCase(data.vendorSolicitor.firm),
          {
            name: data.vendorSolicitor.name ? titleCase(data.vendorSolicitor.name) : null,
            phone: data.vendorSolicitor.phone ?? null,
            email: data.vendorSolicitor.email?.toLowerCase() ?? null,
          },
          (v) => setFormFields((prev) => prev.vendorSolicitor !== null ? prev : { ...prev, vendorSolicitor: v }),
        ).then((result) => {
          setSolFillingVendor(false);
          if (result !== false) setSolHintVendor(null);
        });
      }

      if (data.purchaserSolicitor?.firm) {
        setSolFillingPurchaser(true);
        autoFillSolicitor(
          titleCase(data.purchaserSolicitor.firm),
          {
            name: data.purchaserSolicitor.name ? titleCase(data.purchaserSolicitor.name) : null,
            phone: data.purchaserSolicitor.phone ?? null,
            email: data.purchaserSolicitor.email?.toLowerCase() ?? null,
          },
          (v) => setFormFields((prev) => prev.purchaserSolicitor !== null ? prev : { ...prev, purchaserSolicitor: v }),
        ).then((result) => {
          setSolFillingPurchaser(false);
          if (result !== false) setSolHintPurchaser(null);
        });
      }

    } catch (err) {
      clearTimers();
      if ((err as { name?: string }).name === "AbortError") return;
      // A failed read returns to the drop screen (not a blank manual form) with
      // the reason shown next to the dropzone — re-drop a clearer copy or add
      // manually, their choice. resetToHero() clears extractionError, so re-set
      // it after. Prefer the route's specific, user-ready reason; fall back to a
      // connection-oriented line when the request never reached it (network, etc.).
      resetToHero();
      const e = err as { userFacing?: boolean; message?: string };
      setExtractionError(
        e.userFacing && e.message
          ? e.message
          : "We couldn't upload your memo. Please check your connection and try again, or enter the details manually.",
      );
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gated]);

  // Resume after the gate: once a card is saved (billingSatisfied) the gate is
  // clear, so replay whatever the user was doing when it opened — re-extract the
  // memo they dropped, open the manual form, or submit. Runs once, then clears.
  useEffect(() => {
    if (!billingSatisfied || !pendingResume) return;
    const resume = pendingResume;
    setPendingResume(null);
    if (resume.kind === "memo") handleFile(resume.file);
    else if (resume.kind === "manual") handleFillManually();
    else handleSubmit(resume.force);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [billingSatisfied, pendingResume]);

  // 3-D Secure card return: a verification-required card added in the gate modal
  // redirects out to the bank and back HERE (returnPath on the new-sale page), not
  // to billing. On return we start the subscription, clear the gate, and let them
  // get on with the sale — rather than stranding them on the billing page. Runs once.
  const cardReturnHandledRef = useRef(false);
  useEffect(() => {
    if (cardReturnHandledRef.current || typeof window === "undefined") return;
    if (!publishableKey) return; // only the progression collection context
    const params = new URLSearchParams(window.location.search);
    if (params.get("saved") !== "1") return;
    cardReturnHandledRef.current = true;
    const failed = params.get("redirect_status") === "failed";
    // Clean the query so a refresh doesn't re-trigger the handler.
    window.history.replaceState(null, "", window.location.pathname);
    if (failed) {
      toast.error("Your bank couldn't verify that card. Add a card to start your sale.");
      return;
    }
    (async () => {
      const r = await syncBusinessSubscriptionAction().catch(() => null);
      if (r && r.ok) {
        setBillingSatisfied(true);
        toast.success("Card added. You're all set to add your sale.");
        router.refresh();
      } else {
        toast.error("Your card saved, but we couldn't start your plan. Open billing to finish.");
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function handleCancel() {
    resetToHero();
  }

  function handleChangeFile() {
    if (manuallyEditedFields.size > 0) {
      setShowChangeFileModal(true);
    } else {
      resetToHero();
    }
  }

  // Defer consumption until after StrictMode's mount/unmount probe. Keep
  // the File in memory and send it once through the normal memo parser.
  useEffect(() => {
    if (!onboarding || !welcome || presented.current) return;
    const t = setTimeout(() => {
      const intent = welcome.take();
      if (!intent) return;
      presented.current = true;
      if (intent.kind === "memo") {
        void handleFile(intent.file);
      } else {
        manualAddress.current = { postcode: formatPostcode(intent.postcode), streetAddress: intent.street || "" };
        handleFillManually();
      }
    }, 0);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [onboarding, welcome]);
  function handleFillManually() {
    // Card gate: same as the memo drop — prompt for a card before the form, and
    // resume into the manual form once a card is saved.
    if (gated) { setPendingResume({ kind: "manual" }); setCardOpen(true); return; }
    setFlowState("manual");
    setStage(1);
    setExtractedData(null);
    setExtractionError(null);
    setFormFields({...defaultFormFields(defaultProgressedBy),...manualAddress.current});
    manualAddress.current={postcode:"",streetAddress:""};
    setManuallyEditedFields(new Set());
    setOutsourcedError(null);
    extractedSnapshotRef.current = null;
    intel.clear();
    setFromMemo(false);
    setStage1Expanded(false);
    setRightColumnMode("earnings");
    // The editable hero replaces the drop card at the top — bring it into view.
    if (typeof window !== "undefined") window.scrollTo({ top: 0, behavior: "smooth" });
  }

  // ── Draft helpers ─────────────────────────────────────────────────────────

  function upsertDraftInList(id: string, address: string, extra: Partial<DraftEntry> = {}) {
    setDrafts((prev) => {
      if (prev.some((d) => d.id === id)) {
        return prev.map((d) => (d.id === id ? { ...d, propertyAddress: address } : d));
      }
      return [{
        id, propertyAddress: address,
        tenure: extra.tenure ?? null,
        purchaseType: extra.purchaseType ?? null,
        purchasePrice: extra.purchasePrice ?? null,
        createdAt: new Date().toISOString(),
        notes: extra.notes ?? null,
        agentFeeAmount: extra.agentFeeAmount ?? null,
        agentFeePercent: extra.agentFeePercent ?? null,
        agentFeeIsVatInclusive: extra.agentFeeIsVatInclusive ?? null,
        vendors: extra.vendors ?? [],
        purchasers: extra.purchasers ?? [],
        vendorSolicitor: extra.vendorSolicitor ?? null,
        purchaserSolicitor: extra.purchaserSolicitor ?? null,
        referredFirmId: extra.referredFirmId ?? null,
        referralFee: extra.referralFee ?? null,
        broker: extra.broker ?? null,
        brokerReferralFee: extra.brokerReferralFee ?? null,
        purchaserBrokerReferral: extra.purchaserBrokerReferral ?? false,
        onwardBroker: extra.onwardBroker ?? null,
        onwardBrokerReferralFee: extra.onwardBrokerReferralFee ?? null,
        onwardBrokerReferral: extra.onwardBrokerReferral ?? false,
        mosStoragePath: extra.mosStoragePath ?? null,
        mosFileSize: extra.mosFileSize ?? null,
        mosMimeType: extra.mosMimeType ?? null,
        mosFilename: extra.mosFilename ?? null,
        progressedBy: extra.progressedBy ?? "agent",
        chainStubs: extra.chainStubs ?? [],
      }, ...prev];
    });
  }

  // Guarantee a draft exists (with an id) and return it — used by the editable
  // hero's photo picker, which needs a real transaction row to upload against
  // before the file is created. Reuses the same draft the "Save draft" button
  // makes, so there's never more than one.
  async function ensureDraft(): Promise<string | null> {
    if (currentDraftId) return currentDraftId;
    try {
      const input = buildDraftInput(formFields, extractedData, undefined);
      const result = await saveDraftAction(input);
      if (result.id) {
        setCurrentDraftId(result.id);
        setSavedSnapshot(JSON.stringify(formFields));
      }
      return result.id;
    } catch {
      return null;
    }
  }

  async function saveDraft() {
    setIsSavingDraft(true);
    try {
      const input = buildDraftInput(formFields, extractedData, currentDraftId ?? undefined);
      const result = await saveDraftAction(input);
      if (result.id === null) {
        // Internal-staff account with no agency: drafts can't be created
        // (sales always belong to a customer agency). Honest message
        // instead of the generic failure toast.
        toast.error("This account isn't linked to an agency, so drafts can't be saved here.");
        return;
      }
      setCurrentDraftId(result.id);
      setSavedSnapshot(JSON.stringify(formFields));
      upsertDraftInList(result.id, input.propertyAddress, {
        tenure: formFields.tenure || null,
        purchaseType: formFields.purchaseType || null,
        purchasePrice: formFields.purchasePricePence,
        notes: formFields.notes.trim() || null,
        agentFeeAmount: formFields.agentFeeType === "amount" ? formFields.agentFeeAmount : null,
        agentFeePercent: formFields.agentFeeType === "percent" ? (parseFloat(formFields.agentFeePercentStr) || null) : null,
        agentFeeIsVatInclusive: formFields.agentFeeVat === "inclusive",
        vendors: formFields.vendors.filter((v) => v.name.trim()).map((v) => ({ name: v.name.trim(), phone: v.phone.trim() || null, email: v.email.trim() || null })),
        purchasers: formFields.purchasers.filter((p) => p.name.trim()).map((p) => ({ name: p.name.trim(), phone: p.phone.trim() || null, email: p.email.trim() || null })),
        vendorSolicitor: formFields.vendorSolicitor,
        purchaserSolicitor: formFields.purchaserSolicitor,
        referredFirmId: input.referredFirmId ?? null,
        referralFee: formFields.referralFee,
        progressedBy: formFields.progressedBy,
        chainStubs: formFields.chainStubs as DraftEntry["chainStubs"],
      });
      toast.success("Draft saved");
    } catch {
      toast.error("Couldn't save draft. Try again.");
    } finally {
      setIsSavingDraft(false);
    }
  }

  function loadDraft(draft: DraftEntry) {
    const fields = populateFormFromDraft(draft);
    setFormFields(fields);
    setFlowState("manual");
    setStage(1);
    setCurrentDraftId(draft.id);
    // Baseline the saved snapshot to the loaded draft so leaving without any
    // edits doesn't prompt, but editing it and leaving does.
    setSavedSnapshot(JSON.stringify(fields));
    setManuallyEditedFields(new Set());
    setOutsourcedError(null);
    extractedSnapshotRef.current = null;
    // Auto-advance to Stage 2 if Stage 1 fields are already complete
    if (fields.streetAddress.trim().length >= 3 && fields.tenure !== "" && fields.purchaseType !== "") {
      setStage(2);
    }
  }

  async function deleteDraft(draftId: string) {
    try {
      await discardDraftAction(draftId);
      setDrafts((prev) => prev.filter((d) => d.id !== draftId));
      if (currentDraftId === draftId) setCurrentDraftId(null);
    } catch {
      toast.error("Couldn't remove draft. Try again.");
    }
  }

  async function handleSubmit(forceCreate = false, checked = false) {
    if (isSubmitting || checkingFirst) return;
    setOutsourcedError(null);

    // Billing gate backstop: open the modal instead of submitting, and resume the
    // submit once a card is saved. (The server also enforces this, but we surface
    // the billing step here, not an error.)
    if (gated) {
      setPendingResume({ kind: "submit", force: forceCreate });
      setCardOpen(true);
      return;
    }

    if (!formFields.tenure || !formFields.purchaseType) {
      setStage1Expanded(true);
      toast.error(
        !formFields.tenure && !formFields.purchaseType
          ? "Select tenure and purchase type to continue"
          : !formFields.tenure
          ? "Select tenure to continue"
          : "Select purchase type to continue",
      );
      return;
    }

    if (isOutsourced) {
      // Multi-progressor agency: a progressor must be chosen before sending.
      if (multiProgressor && !progressorBusinessId) {
        toast.error("Choose which progressor handles this sale.");
        return;
      }
      const hasValidVendor = formFields.vendors.some(
        (v) => v.name.trim() && (v.phone.trim() || v.email.trim()),
      );
      if (!hasValidVendor) {
        setOutsourcedError({ field: "vendors", message: "Add at least one seller with a name and a phone number or email" });
        return;
      }
      const hasValidPurchaser = formFields.purchasers.some(
        (p) => p.name.trim() && (p.phone.trim() || p.email.trim()),
      );
      if (!hasValidPurchaser) {
        setOutsourcedError({ field: "purchasers", message: "Add at least one buyer with a name and a phone number or email" });
        return;
      }
      // Founder decision 2026-09-18: outsourced files must carry BOTH
      // solicitors fully set up (firm + named case handler). The submit
      // button is disabled until then; this is the server-mirroring guard.
      const vendorSolOk = !!formFields.vendorSolicitor?.firmId && !!formFields.vendorSolicitor?.contactId;
      const purchaserSolOk = !!formFields.purchaserSolicitor?.firmId && !!formFields.purchaserSolicitor?.contactId;
      if (!vendorSolOk || !purchaserSolOk) return;
    }
    // Any file: a firm without its named case handler is never savable.
    if (
      (!!formFields.vendorSolicitor?.firmId && !formFields.vendorSolicitor?.contactId) ||
      (!!formFields.purchaserSolicitor?.firmId && !formFields.purchaserSolicitor?.contactId)
    ) {
      return;
    }

    if (onboarding && !checked && !forceCreate) {
      // Review the live settings, even when the user opened New sale directly
      // after saving an unfinished selection or returning from Settings.
      checkFirst(true);
      try {
        const current = await loadWelcome();
        if (!current || current.workspace !== welcome.account?.workspace ||
            current.userId !== welcome.account.userId || !isSetup(current.kind) || current.step === "complete") {
          toast.error("Your workspace has changed. Refresh before creating this sale.");
          return;
        }
        showReview(current);
      } catch {
        toast.error("We couldn’t check your email settings. Try again before adding the sale.");
      } finally {
        checkFirst(false);
      }
      return;
    }
    showBilling(false);
    setIsSubmitting(true);
    if (!forceCreate) setDuplicateInfo(null);

    const propertyAddress = [formFields.streetAddress, formFields.city, formFields.postcode]
      .map((s) => s.trim()).filter(Boolean).join(", ");

    const contacts = [
      ...formFields.vendors
        .filter((v) => v.name.trim())
        .map((v) => {
          const { name, companyName } = resolveBusinessSplit(v);
          return { name, companyName: companyName ?? undefined, phone: v.phone.trim() || undefined, email: v.email.trim() || undefined, roleType: "vendor" as const };
        }),
      ...formFields.purchasers
        .filter((p) => p.name.trim())
        .map((p) => {
          const { name, companyName } = resolveBusinessSplit(p);
          return { name, companyName: companyName ?? undefined, phone: p.phone.trim() || undefined, email: p.email.trim() || undefined, roleType: "purchaser" as const };
        }),
    ];

    const referredFirmId = formFields.vendorIsReferral
      ? (formFields.vendorSolicitor?.firmId ?? null)
      : formFields.purchaserIsReferral
      ? (formFields.purchaserSolicitor?.firmId ?? null)
      : null;

    try {
      const result = await createTransactionAction({
        propertyAddress,
        purchasePrice: formFields.purchasePricePence,
        tenure: (formFields.tenure as "freehold" | "leasehold") || null,
        isShareOfFreehold: formFields.tenure === "leasehold" ? formFields.isShareOfFreehold : false,
        purchaseType: (formFields.purchaseType as "mortgage" | "cash_buyer" | "cash_from_proceeds") || null,
        notes: formFields.notes.trim() || null,
        progressedBy: formFields.progressedBy,
        contacts,
        vendorSolicitorFirmId: formFields.vendorSolicitor?.firmId ?? null,
        vendorSolicitorContactId: formFields.vendorSolicitor?.contactId ?? null,
        purchaserSolicitorFirmId: formFields.purchaserSolicitor?.firmId ?? null,
        purchaserSolicitorContactId: formFields.purchaserSolicitor?.contactId ?? null,
        agentFeeAmount: formFields.agentFeeType === "amount" ? formFields.agentFeeAmount : null,
        agentFeePercent: formFields.agentFeeType === "percent" ? (parseFloat(formFields.agentFeePercentStr) || null) : null,
        agentFeeIsVatInclusive: formFields.agentFeeVat === "inclusive",
        referredFirmId,
        referralFee: referredFirmId ? formFields.referralFee : null,
        brokerFirmId: formFields.broker?.firmId ?? null,
        brokerContactId: formFields.broker?.contactId ?? null,
        brokerReferralFee: formFields.broker ? formFields.brokerReferralFee : null,
        purchaserBrokerReferral: formFields.purchaseType === "mortgage" ? formFields.purchaserBrokerReferral : false,
        // Seller's onward broker — only when they're buying onward (a chain sale above).
        onwardBrokerFirmId: formFields.onwardBroker?.firmId ?? null,
        onwardBrokerContactId: formFields.onwardBroker?.contactId ?? null,
        onwardBrokerReferralFee: formFields.onwardBroker ? formFields.onwardBrokerReferralFee : null,
        onwardBrokerReferral: formFields.onwardBroker ? formFields.onwardBrokerReferral : false,
        photoStoragePath: formFields.photoStoragePath,
        mosUploaded: flowState === "extracted",
        mosStoragePath: extractedData?.mosStoragePath,
        mosFileSize: extractedData?.mosFileSize,
        mosMimeType: extractedData?.mosMimeType,
        mosFilename: extractedData?.mosFilename,
        forceCreate,
        // Director-only — pass the picked owner; server ignores when
        // empty or when the caller isn't a director. Negotiators never
        // populate this field because the picker isn't rendered for them.
        assignToUserId: formFields.assignToUserId || undefined,
        // In-house progression: the chosen progressor (assignedUserId). Only sent
        // when the agency has the workflow enabled; server validates it's a pooled
        // in-house progressor. Empty = decide later (no progressor yet).
        inHouseProgressorId: inHouseProgressionEnabled ? (formFields.inHouseProgressorId || null) : undefined,
        // Progression-business create-for-client. Server validates it's one of
        // the actor's clients; ignored (undefined) on the normal agency flow.
        clientAgencyId: effectiveClientAgencyId || undefined,
        // Multi-progressor agency "Send to us": which progressor was chosen. Only
        // sent when the agency works with 2+; the server re-validates it's one of
        // their non-removed progressors. Undefined for 0/1 (server resolves the
        // single primary exactly as before).
        progressionBusinessId: (isOutsourced && multiProgressor) ? (progressorBusinessId || undefined) : undefined,
        chain: formFields.chainStubs.length > 0
          ? { stubs: formFields.chainStubs, sendInvites: !onboarding || inviteChain.current }
          : undefined,
      });

      // Expected failures come back as RETURNED results (thrown server-action
      // messages are redacted in production, which broke both of these paths).
      // A validation gate that rejected the sale returns its real, user-safe
      // reason here — show it instead of the generic "didn't save" toast.
      if ("error" in result) {
        setIsSubmitting(false);
        if ("needsAgencyCard" in result) showBilling(true);
        toast.error(result.error);
        return;
      }
      if ("duplicate" in result) {
        setIsSubmitting(false);
        if (result.duplicate === "address") {
          // Reusable on-hold / fallen-through file → the relist catch; a live
          // active file → the plain "already exists" notice.
          if (result.relistable) {
            setRelistCatch({
              id: result.duplicateId,
              status: result.status,
              previousPurchasePrice: result.previousPurchasePrice,
              inChain: result.inChain,
              previousBuyerName: result.previousBuyerName,
              fileTenure: result.fileTenure,
              fileIsShareOfFreehold: result.fileIsShareOfFreehold,
              fileVendorName: result.fileVendorName,
              fileHasPhoto: result.fileHasPhoto,
            });
          } else {
            setDuplicateInfo({ id: result.duplicateId, assignedTo: result.assignedTo });
          }
        } else {
          // Server caught a pairwise contact conflict the client-side live
          // check should have caught earlier — surface it as a toast so the
          // user knows why submit didn't progress, even if the inline pill
          // also re-renders.
          const field = result.kind === "phone" ? "phone number" : "email";
          toast.error(`Two contacts share the same ${field} (${result.withName}). Update one before submitting.`);
        }
        return;
      }

      if (onboarding && welcome) {
        // Retire only the temporary copy created by this upload, after the live file is safe.
        if (currentDraftId && firstSaleUpload.current === currentDraftId && flowState === "extracted") {
          await discardDraftAction(currentDraftId).catch(e => Sentry.captureException(e));
        }
        await welcome.created({
          id: result.id,
          address: propertyAddress,
          mos: !!result.mosAutoConfirmed,
          chainFailed: !!result.chainFailed,
        });
        return;
      }
      const qs = result.mosAutoConfirmed ? "?mosConfirmed=1" : "?newFile=1";
      const chainParam = result.chainFailed ? "&chainSetupFailed=1" : "";
      router.push(`/agent/transactions/${result.id}${qs}${chainParam}`);
    } catch (err) {
      // Genuine network / transport failure (the action itself now returns
      // its validation errors rather than throwing). Log it so even transport
      // failures are captured for us, then surface the generic toast.
      Sentry.captureException(err);
      setIsSubmitting(false);
      toast.error("The file didn't save. Try again or contact support.");
    }
  }

  function handleForceCreate() {
    setDuplicateInfo(null);
    handleSubmit(true);
  }

  // ── Outsourced submit readiness (live, re-computed every render) ──────────

  const vendorHasName = formFields.vendors.some((v) => v.name.trim());
  const hasValidVendor = formFields.vendors.some((v) => v.name.trim() && (v.phone.trim() || v.email.trim()));
  const purchaserHasName = formFields.purchasers.some((p) => p.name.trim());
  const hasValidPurchaser = formFields.purchasers.some((p) => p.name.trim() && (p.phone.trim() || p.email.trim()));
  const tenurePurchaseReady = !!formFields.tenure && !!formFields.purchaseType;
  // Solicitor rules (founder decision 2026-09-18):
  //   - outsourced: BOTH solicitors fully set up (firm + named case handler)
  //     before the file can be sent to the progressor team;
  //   - any file: a firm can never be saved without its case handler
  //     (no-solicitor-yet stays fine on self-managed).
  const solPairViolation = (sel: { firmId: string | null; contactId: string | null } | null) =>
    !!sel?.firmId && !sel?.contactId;
  const vendorSolComplete = !!formFields.vendorSolicitor?.firmId && !!formFields.vendorSolicitor?.contactId;
  const purchaserSolComplete = !!formFields.purchaserSolicitor?.firmId && !!formFields.purchaserSolicitor?.contactId;
  const solicitorRulesReady = isOutsourced
    ? vendorSolComplete && purchaserSolComplete
    : !solPairViolation(formFields.vendorSolicitor) && !solPairViolation(formFields.purchaserSolicitor);
  const outsourcedReady = !isOutsourced || (hasValidVendor && hasValidPurchaser && vendorSolComplete && purchaserSolComplete);

  const submitButtonText = (() => {
    if (!formFields.tenure && !formFields.purchaseType) return "Select tenure and purchase type";
    if (!formFields.tenure) return "Select tenure to continue";
    if (!formFields.purchaseType) return "Select purchase type to continue";
    if (isOutsourced) {
      if (!vendorHasName) return "Add a seller to continue";
      if (!hasValidVendor) return "Add a phone number or email for the seller";
      if (!purchaserHasName) return "Add a buyer to continue";
      if (!hasValidPurchaser) return "Add a phone number or email for the buyer";
      if (!formFields.vendorSolicitor?.firmId) return "Add the seller's solicitor to continue";
      if (!formFields.vendorSolicitor?.contactId) return "Add the seller's case handler to continue";
      if (!formFields.purchaserSolicitor?.firmId) return "Add the buyer's solicitor to continue";
      if (!formFields.purchaserSolicitor?.contactId) return "Add the buyer's case handler to continue";
    } else {
      if (solPairViolation(formFields.vendorSolicitor)) return "Add the seller's case handler to continue";
      if (solPairViolation(formFields.purchaserSolicitor)) return "Add the buyer's case handler to continue";
    }
    return "Create file";
  })();

  // Per-card phone/email-uniqueness conflicts across the contacts on the
  // file. Computed pairwise across the union of vendors + purchasers so
  // a vendor sharing a phone with a purchaser is caught too. Keyed by
  // role + the local card index. Cost is trivial (≤4 + ≤4 entries).
  const { vendorConflicts, purchaserConflicts, hasContactConflict } = (() => {
    const labelled = [
      ...formFields.vendors.map((c, i) => ({
        ...c,
        name: c.name.trim() || `Vendor ${i + 1}`,
        _role: "vendor" as const,
        _index: i,
      })),
      ...formFields.purchasers.map((c, i) => ({
        ...c,
        name: c.name.trim() || `Purchaser ${i + 1}`,
        _role: "purchaser" as const,
        _index: i,
      })),
    ];
    const conflicts = mapPairwiseConflicts(labelled);
    const vConflicts: Record<number, ContactConflict> = {};
    const pConflicts: Record<number, ContactConflict> = {};
    for (const [k, v] of Object.entries(conflicts)) {
      const offender = labelled[Number(k)];
      if (offender._role === "vendor") vConflicts[offender._index] = v;
      else pConflicts[offender._index] = v;
    }
    return {
      vendorConflicts: vConflicts,
      purchaserConflicts: pConflicts,
      hasContactConflict: Object.keys(conflicts).length > 0,
    };
  })();

  // A progressor must choose which client agency the sale is for before creating.
  const progressorAgencyMissing = isProgressorCreate && !effectiveClientAgencyId;
  // A sale can't be created for a client with no fee set — the fee shows on the
  // agent's own file, so it must never be empty/wrong (fees-accuracy fix).
  const selectedClient = clientAgencies.find((a) => a.id === effectiveClientAgencyId);
  // Read the fee from the SELECTED CLIENT's own saved rate (feeSet) — including the
  // pre-set path (opened from a client row / the client's Sales tab). The earlier
  // `clientAgencyId ? progressorFeeModel` branch broke a business OWNER: an owner has
  // no agency of their own, so progressorFeeModel (the invited-agency rate card) is
  // always null, which falsely read as "fee missing" even after they set one. Fall
  // back to progressorFeeModel only when the client isn't in our own book.
  const selectedClientFeeSet = selectedClient?.feeSet ?? (progressorFeeModel != null);
  const progressorFeeMissing = isProgressorCreate && !!effectiveClientAgencyId && !selectedClientFeeSet;
  // Multi-progressor agency sending to a progressor must pick which one first.
  const progressorPickMissing = multiProgressor && isOutsourced && !progressorBusinessId;
  // When a card is still needed, the button stays enabled so it can open the
  // add-a-card modal (handleSubmit intercepts before any create), regardless of the
  // other readiness checks.
  const isSubmitDisabled = gated
    ? false
    : isSubmitting || !tenurePurchaseReady || !outsourcedReady || !solicitorRulesReady || hasContactConflict || progressorAgencyMissing || progressorFeeMissing || progressorPickMissing;

  // ── Render ────────────────────────────────────────────────────────────────

  function handleFormLookup() {
    setFromMemo(false);
    intel.lookupImmediate({
      postcode: formFields.postcode,
      street: formFields.streetAddress || null,
      city: formFields.city || null,
    });
  }

  // Auto-look-up the sale's postcode as it's entered, so the "Sold prices" tab
  // is already populated when they switch to it. The memo path looks up in
  // handleFile (fromMemo), so this covers manual entry only.
  const lastLookedUpPostcode = useRef<string | null>(null);
  useEffect(() => {
    if (fromMemo) return;
    if (flowState !== "manual" && flowState !== "extracted") return;
    const pc = formFields.postcode.trim().toUpperCase();
    if (!pc || !isValidUKPostcode(pc) || lastLookedUpPostcode.current === pc) return;
    lastLookedUpPostcode.current = pc;
    intel.lookup({ postcode: pc, street: formFields.streetAddress || null, city: formFields.city || null });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fromMemo, formFields.postcode, formFields.streetAddress, formFields.city, flowState]);

  const stage1FieldProps = {
    streetAddress: formFields.streetAddress,
    city: formFields.city,
    postcode: formFields.postcode,
    tenure: formFields.tenure,
    isShareOfFreehold: formFields.isShareOfFreehold,
    purchaseType: formFields.purchaseType,
    progressedBy: formFields.progressedBy,
    onStreetAddressChange: (v: string) => updateFormFields({ streetAddress: v }),
    onCityChange: (v: string) => updateFormFields({ city: v }),
    onPostcodeChange: (v: string) => updateFormFields({ postcode: v }),
    onTenureChange: (v: "freehold" | "leasehold") => updateFormFields({ tenure: v }),
    onIsShareOfFreeholdChange: (v: boolean) => updateFormFields({ isShareOfFreehold: v }),
    onPurchaseTypeChange: (v: "mortgage" | "cash_buyer" | "cash_from_proceeds") => updateFormFields({ purchaseType: v }),
    onProgressedByChange: (v: "agent" | "progressor") => updateFormFields({ progressedBy: v }),
    onEdit: markFieldEdited,
    onLookup: handleFormLookup,
  } as const;

  // Chain — lifted out of Stage2Sections (2026-09-21) so it renders as a
  // full-width "builder + live map" card below the two columns. The auto-open
  // logic (open for chain-likely purchase types until the agent touches it) and
  // the stub handlers moved here with it.
  const chainTouchedRef = useRef(false);
  const chainReason = chainOpenReason(formFields.purchaseType);
  useEffect(() => {
    if (chainTouchedRef.current) return;
    if (formFields.chainStubs.length > 0) return;
    const shouldOpen = isChainLikely(formFields.purchaseType);
    if (shouldOpen !== formFields.chainExpanded) updateFormFields({ chainExpanded: shouldOpen });
    // Reacts to the purchase type only; other fields read fresh via closure.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [formFields.purchaseType]);
  const chainOriginatorAddress = [formFields.streetAddress, formFields.city, formFields.postcode].map((s) => s.trim()).filter(Boolean).join(", ");
  const chainSectionProps = {
    reviewInvitations: onboarding,
    stubs: formFields.chainStubs as InMemoryStub[],
    expanded: formFields.chainExpanded,
    autoOpenReason: chainReason,
    originatorAddress: chainOriginatorAddress,
    onExpand: () => { chainTouchedRef.current = true; updateFormFields({ chainExpanded: true }); },
    onCollapse: () => { chainTouchedRef.current = true; updateFormFields({ chainExpanded: false, chainStubs: [] }); },
    onAddStub: (stub: InMemoryStub) => updateFormFields({ chainStubs: [...formFields.chainStubs, stub] }),
    onEditStub: (id: string, data: StubFormData) => updateFormFields({ chainStubs: formFields.chainStubs.map((s) => (s.id === id ? { ...s, ...data } : s)) }),
    onRemoveStub: (id: string) => updateFormFields({ chainStubs: formFields.chainStubs.filter((s) => s.id !== id) }),
  };

  // Full-width chain card (collapsed prompt, or the shared builder(40%) + map(60%)
  // card when open) followed by the Create / Save-draft controls. Rendered below
  // the two-column grid so it can span the page width.
  const chainAndSubmit = (
    <>
      {/* Collapsed, the chain sits at the left-column width (in line with the
          solicitors / broker cards above it). Clicking "add the chain" grows the
          card out to the full page width — builder left, live map right. */}
      <div className={`chain-width-wrap${formFields.chainExpanded ? " is-expanded" : ""}`} style={{ marginTop: 20 }}>
        {formFields.chainExpanded ? (
          <div className="chain-shared-card">
            <div className="chain-build-half">
              <FormChainSection {...chainSectionProps} bare />
            </div>
            <div className="chain-map-half">
              <ChainBuildMap bare stubs={formFields.chainStubs as InMemoryStub[]} originatorAddress={chainOriginatorAddress} />
            </div>
          </div>
        ) : (
          <FormChainSection {...chainSectionProps} />
        )}
      </div>
      <div className="chain-submit-wrap" style={{ marginTop: 20 }}>
        {isProgressorCreate && (
          <div className="glass-card" style={{ padding: 14, marginBottom: 14, display: "flex", flexDirection: "column", gap: 12 }}>
            {/* Client — a select when chosen in-flow; a read-only row when the
                sale was launched from a specific client (clientAgencyId in the
                URL). Always shown so the card never renders empty and the agency
                stays visible. */}
            {!clientAgencyId ? (
              <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                <span style={{ fontSize: 12, fontWeight: 600, color: "var(--nv2-text-secondary)" }}>Which client is this sale for?</span>
                <Select
                  value={selectedClientAgencyId || null}
                  onChange={(v) => setSelectedClientAgencyId(v)}
                  placeholder="Select a client…"
                  options={clientAgencies.map((a) => ({ value: a.id, label: `${a.name}${a.feeSet ? "" : " · fee not set"}` }))}
                  height={40}
                  radius={8}
                />
              </div>
            ) : (
              <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                <span style={{ fontSize: 12, fontWeight: 600, color: "var(--nv2-text-secondary)" }}>Which client is this sale for?</span>
                <div style={{ display: "flex", alignItems: "center", padding: "10px 12px", borderRadius: 10, background: "var(--nv2-surface-raised)", border: "1px solid var(--nv2-border-medium)", fontSize: 13.5, fontWeight: 600, color: "var(--nv2-text-primary)" }}>
                  {selectedClient?.name ?? "This client"}
                </div>
              </div>
            )}
            {progressorFeeMissing && (
              <InlineAlert
                kind="warning"
                action={effectiveClientAgencyId ? <a href={`/agent/clients/${effectiveClientAgencyId}`} style={{ color: "inherit", textDecoration: "none" }}>Set fee →</a> : undefined}
              >
                Set a fee for {selectedClient?.name ?? "this client"} before you can add a sale for them.
              </InlineAlert>
            )}
            {/* Who's progressing it — a picker when the business has more than one
                member; otherwise a read-only row naming the sole progressor, so the
                card always shows who the file is assigned to. */}
            {businessMembers.length > 1 ? (
              <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                <span style={{ fontSize: 12, fontWeight: 600, color: "var(--nv2-text-secondary)" }}>Who&rsquo;s progressing it?</span>
                <Select
                  value={formFields.assignToUserId || currentUserId}
                  onChange={(v) => updateFormFields({ assignToUserId: v })}
                  options={businessMembers.map((m) => ({ value: m.id, label: m.name }))}
                  height={40}
                  radius={8}
                />
              </div>
            ) : (
              <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                <span style={{ fontSize: 12, fontWeight: 600, color: "var(--nv2-text-secondary)" }}>Who&rsquo;s progressing it?</span>
                <div style={{ display: "flex", alignItems: "center", padding: "10px 12px", borderRadius: 10, background: "var(--nv2-surface-raised)", border: "1px solid var(--nv2-border-medium)", fontSize: 13.5, fontWeight: 600, color: "var(--nv2-text-primary)" }}>
                  {businessMembers[0] ? businessMembers[0].name : "You"}
                </div>
              </div>
            )}
          </div>
        )}
        {inHouseProgressionEnabled && !isOutsourced ? (
          <div className="glass-card" style={{ padding: 14, marginBottom: 14, display: "flex", flexDirection: "column", gap: 12 }}>
            {assignableAgents.length > 1 && (
              <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                <span style={{ fontSize: 12, fontWeight: 600, color: "var(--nv2-text-secondary)" }}>Who agreed this sale?</span>
                <Select
                  value={formFields.assignToUserId || currentUserId}
                  onChange={(v) => updateFormFields({ assignToUserId: v })}
                  options={assignableAgents.map((a) => ({ value: a.id, label: a.id === currentUserId ? `${a.name} (you)` : a.name }))}
                  height={40}
                  radius={8}
                />
              </div>
            )}
            <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
              <span style={{ fontSize: 12, fontWeight: 600, color: "var(--nv2-text-secondary)" }}>Who&rsquo;s progressing it?</span>
              <Select
                value={formFields.inHouseProgressorId}
                onChange={(v) => updateFormFields({ inHouseProgressorId: v })}
                options={[{ value: "", label: "Decide later" }, ...inHouseProgressors.map((p) => ({ value: p.id, label: p.name }))]}
                height={40}
                radius={8}
              />
            </div>
          </div>
        ) : isDirector && !isOutsourced && assignableAgents.length > 1 ? (
          <div className="glass-card" style={{ padding: 14, marginBottom: 14, display: "flex", flexDirection: "column", gap: 6 }}>
            <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
              <span style={{ fontSize: 12, fontWeight: 600, color: "var(--nv2-text-secondary)" }}>Assign this file to</span>
              <Select
                value={formFields.assignToUserId || currentUserId}
                onChange={(v) => updateFormFields({ assignToUserId: v })}
                options={assignableAgents.map((a) => ({ value: a.id, label: a.id === currentUserId ? `${a.name} (you)` : a.name }))}
                height={40}
                radius={8}
              />
            </div>
          </div>
        ) : null}
        {isOutsourced && !outsourcedReady && !isSubmitting && (
          <OutsourcedHintCard text={submitButtonText} />
        )}
        {needsAgencyCard&&<div className="glass-card" style={{padding:16,marginBottom:14}} role="alert">
         {isDirector?<><p>Save this draft before opening Billing. You can finish it once you’ve added a card.</p><a style={{textDecoration:"underline"}} href="/agent/account/billing#payment-method">Open Billing</a></>:<p>Ask an agency director to add a payment card in Billing before you start this sale.</p>}
        </div>}
        {/* Action row — Submit (primary) + Save draft (secondary) share a row on
            wider screens and wrap to stacked full-width on narrow ones (flex-wrap
            + flex-basis; each grows to fill its line). */}
        <div style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "stretch" }}>
          <SubmitButton
            isSubmitting={isSubmitting || checkingFirst}
            isDisabled={isSubmitDisabled}
            buttonText={needsCard ? "Add a card to continue" : salesNotice ? "Set up billing to continue" : submitButtonText}
            onClick={() => handleSubmit()}
          />
          {/* Drafts are stored against a customer agency; a progression business owner
              has none of their own (a sale is for a CLIENT agency chosen in-flow), so
              saving one currently can't succeed. Rather than offer a control that
              errors, hide it for the progressor create flow. Full draft support for
              progression businesses (draft carries its client + scoped list/promote) is
              a tracked follow-up. */}
          {!isProgressorCreate && <SaveDraftButton isSaving={isSavingDraft} onClick={saveDraft} />}
        </div>
      </div>
    </>
  );

  const stage2SectionsProps = {
    fields: formFields,
    onChange: updateFormFields,
    onEdit: markFieldEdited,
    isFillingVendorSolicitor: solFillingVendor,
    isFillingPurchaserSolicitor: solFillingPurchaser,
    vendorSolicitorHint: solHintVendor,
    purchaserSolicitorHint: solHintPurchaser,
    recommendedFirms,
    preferredBroker,
    preferredBrokerDefaultFee,
    // The recommended-broker/referral opt-in is the agency's own referral, so
    // it only shows when an agency user is adding the sale — not a sales
    // progression company creating a file for a client agency.
    canSaveToPartners: !isProgressorCreate,
    showPortalPrompt,
    vendorConflicts,
    purchaserConflicts,
    // Outsourced banner wording: name the external progressor (picked/single) so
    // it never wrongly says "Our team" for an agency that works with one. For a
    // multi-progressor agency the banner is hidden (the picker above names who's
    // handling it; the seller/buyer ask is covered by the contact cards below).
    progressorName: effectiveProgressorName,
    hasExternalProgressor: progressors.length >= 1,
    multiProgressor,
  } as const;

  return (
    <div className="nv2-night new-sale-flow">
      {reviewFirst && onboarding && welcome?.account && (
        <FirstSaleReview
          sale={{
            address: [formFields.streetAddress, formFields.city, formFields.postcode].filter(Boolean).join(", "),
            price: formFields.purchasePricePence ?? null,
            seller: formFields.vendors.map(v => v.name).filter(Boolean).join(" & "),
            buyer: formFields.purchasers.map(p => p.name).filter(Boolean).join(" & "),
            mask: reviewFirst.liveMask,
            offer: reviewFirst.offer,
            chain: formFields.chainStubs.some(s => !s.linkTransactionId && !!s.stubAgentEmail),
            external: isOutsourced,
            organisation: isProgressorCreate,
          }}
          close={() => showReview(null)}
          onConfirm={invite => {
            inviteChain.current = invite;
            showReview(null);
            void handleSubmit(false, true);
          }}
        />
      )}

      {/* Add-a-card gate modal. Rendered at the ROOT so it shows in EVERY flow
          state — especially "hero", where the "Drop a memo" / "Fill in manually"
          buttons open it. (It portals to <body>, so placement here is just about
          being in the render tree.) */}
      {cardOpen && (
        <AddCardGateModal
          publishableKey={publishableKey}
          preview={cardGatePreview}
          notice={salesNotice}
          returnPath="/agent/transactions/new"
          onSaved={() => setBillingSatisfied(true)}
          onClose={() => { setCardOpen(false); router.refresh(); }}
        />
      )}

      {/* Full-width top hero. In the hero state it's the demo card; once the
          agent starts (memo or manual) that fades away and the live editable
          file hero takes its place, filling in as they work. */}
      {flowState === "hero" && showDemoHero && (
        <div style={{ marginBottom: 16 }}><DemoHeroCard /></div>
      )}
      {flowState !== "hero" && flowState !== "extracting" && (
        <div style={{ marginBottom: 16 }}>
          <SaleHeroEditable
            fields={formFields}
            onUpdate={updateFormFields}
            currentDraftId={currentDraftId}
            ensureDraft={ensureDraft}
            showMemoFooter={flowState === "extracted"}
            onChangeFile={handleChangeFile}
            canOutsource={!clientAgencyId && !isProgressorCreate && (outsourcingToTspAllowed || progressors.length >= 1)}
            progressorName={effectiveProgressorName}
            hasExternalProgressor={progressors.length >= 1}
          />
        </div>
      )}

      {/* ── Two-column layout — all states ─────────────────────────────────── */}
      <div className="new-sale-two-col">

        <div className="new-sale-form-col">

          {/* Self-progress guide line — sits on the right column's tab centre
              line. Nudges the next required field during stage 1, then fades to
              "Add what you have now" once the core details are set. */}
          {(flowState === "manual" || flowState === "extracted") && isOutsourced && multiProgressor && (
            <ProgressorPicker
              progressors={progressors}
              selectedId={progressorBusinessId}
              onSelect={setProgressorBusinessId}
              pricePence={formFields.purchasePricePence}
            />
          )}

          {(flowState === "manual" || flowState === "extracted") && !isOutsourced && (
            <div style={{ marginTop: 16 }}>
              <RequiredPrompt
                streetAddress={formFields.streetAddress}
                tenure={formFields.tenure}
                purchaseType={formFields.purchaseType}
              />
            </div>
          )}

          {/* State 1: Conversational hero card */}
          {flowState === "hero" && (
            <HeroCard
              drafts={drafts}
              onFile={handleFile}
              onFillManually={handleFillManually}
              onLoadDraft={loadDraft}
              onDeleteDraft={deleteDraft}
              parseError={extractionError}
            />
          )}

          {/* MOS status bar — only while reading; once read, the "needs
              attention" info lives in the hero footer instead. */}
          {flowState === "extracting" && (
            <MemoStatusBar
              status={flowState === "extracting" ? "reading" : "done"}
              isSlow={isSlow}
              extractedData={extractedData}
              formTenure={formFields.tenure}
              formPurchaseType={formFields.purchaseType}
              formStreetAddress={formFields.streetAddress}
              formCity={formFields.city}
              formPostcode={formFields.postcode}
              onCancel={handleCancel}
              onChangeFile={handleChangeFile}
              onFocusField={(key) => {
                if (["tenure", "purchaseType", "streetAddress", "city", "postcode", "purchasePrice"].includes(key)) {
                  setStage1Expanded(true);
                }
              }}
            />
          )}

          {/* State 2: Extracted — the editable hero is at the top; here we show
              the rest of the form. Gated on stage1Valid (address + tenure +
              purchase type) EXACTLY like the manual flow below: a memo that
              doesn't state the purchase type must not let the user save a
              purchaseType-less sale (that skips milestone init on the server and
              crashed the create). The extracted data is already in formFields,
              so it just sits behind the gate and appears the moment they pick a
              purchase type. The RequiredPrompt above guides them to it. */}
          {flowState === "extracted" && stage1Valid && (
            <>
              <Stage2Sections
                {...stage2SectionsProps}
                memoSources={memoSources}
                startDelay={1}
                isOutsourced={isOutsourced}
                vendorError={outsourcedError?.field === "vendors" ? outsourcedError.message : null}
                purchaserError={outsourcedError?.field === "purchasers" ? outsourcedError.message : null}
              />
            </>
          )}

          {/* State 3: Manual entry — the editable hero (top) collects the core
              details and its "Continue" reveals the rest of the form here. */}
          {flowState === "manual" && (
            <div>
              {stage === 2 && (
                <>
                  <div ref={stage2ContainerRef}>
                    <Stage2Sections
                      {...stage2SectionsProps}
                      memoSources={NULL_MEMO_SOURCES}
                      startDelay={0}
                      isOutsourced={isOutsourced}
                      vendorError={outsourcedError?.field === "vendors" ? outsourcedError.message : null}
                      purchaserError={outsourcedError?.field === "purchasers" ? outsourcedError.message : null}
                    />
                  </div>
                </>
              )}
            </div>
          )}

        </div>

        {/* Right column — file preview or property intel */}
        <div className="new-sale-right-col">
          {/* Tab strip — only shown when both modes are relevant. marginTop
              matches the left column's Stage2Sections so both columns' headers
              (this + the "Add what you have" line) start level; marginBottom
              matches the left column's gap so the cards below line up. */}
          {(flowState === "extracted" || flowState === "manual") && (
            // Canonical segmented control (arc) — same family as the top-bar
            // All/Mine and the commission toggles. fullWidth to fill the column.
            <div className="arc-scope" style={{ marginTop: 16, marginBottom: 12, ...WORTH_TAB_TOK }}>
              <SegmentedControl
                label="Right column"
                fullWidth
                options={[{ value: "earnings", label: "File worth" }, { value: "research", label: "Sold prices" }]}
                value={rightColumnMode}
                onValueChange={(v) => setRightColumnMode(v as "earnings" | "research")}
              />
            </div>
          )}

          <div key={rightColumnMode} style={{ animation: "right-col-fadein 220ms var(--agent-ease, cubic-bezier(0.16,1,0.3,1)) 0ms both" }}>
            {/* Before they start (hero / reading a memo) the right column is the
                Sold-prices research. Once started, the "File worth" tab shows the
                earnings builder; "Sold prices" stays a tab. */}
            {rightColumnMode === "earnings" && (flowState === "extracted" || flowState === "manual") ? (
              <EarningsBuilder
                fields={formFields}
                onUpdate={updateFormFields}
                feeTier={feeTier}
                legacyOutsourcedFeePence={legacyOutsourcedFeePence}
                withinTrial={withinTrial}
                allMilestoneDefinitions={allMilestoneDefinitions}
                progressorName={effectiveProgressorName}
                progressorFeeModel={effectiveProgressorFeeModel}
                hasExternalProgressor={progressors.length >= 1}
                outsourcingToTspAllowed={outsourcingToTspAllowed}
              />
            ) : intel.state === "success" && intel.data ? (
              <PropertyDossier
                data={intel.data}
                formTenure={formFields.tenure}
                onUseTenure={(v) => updateFormFields({ tenure: v })}
                onClear={() => { intel.clear(); setFromMemo(false); }}
                fromMemo={fromMemo}
              />
            ) : (
              <ResearchPanel
                onSearch={(postcode) => { setFromMemo(false); intel.lookup({ postcode }); }}
                onSearchImmediate={(postcode) => { setFromMemo(false); intel.lookupImmediate({ postcode }); }}
                state={intel.state}
                onRetry={intel.retry}
              />
            )}
          </div>

          {/* Notes — lives under the File worth / Sold prices tabs. Open by
              default on desktop, collapsed on smaller breakpoints. */}
          {(flowState === "extracted" || flowState === "manual") && (
            <div style={{ marginTop: 12 }}>
              <CollapsibleSection
                key={notesOpenByDefault ? "notes-open" : "notes-shut"}
                title="Notes"
                defaultOpen={notesOpenByDefault}
                glassId="new-sale-notes"
                glassLabel="New sale · Notes"
              >
                <NotesSection
                  notes={formFields.notes}
                  onNotesChange={(v) => updateFormFields({ notes: v })}
                />
              </CollapsibleSection>
            </div>
          )}
        </div>

      </div>

      {/* Full-width chain card (builder + live map) + Create / Save-draft
          controls, below the two columns — shown once the form is on screen. */}
      {((flowState === "extracted" && stage1Valid) || (flowState === "manual" && stage === 2)) && chainAndSubmit}

      {/* Change file confirmation modal */}
      {showChangeFileModal && (
        <ChangeFileModal
          onConfirm={resetToHero}
          onCancel={() => setShowChangeFileModal(false)}
        />
      )}

      {/* Nav-away modal — fires when user clicks a sidebar link with unsaved data */}
      {showNavModal && (
        <NavAwayModal
          isSaving={isSavingDraft}
          onDiscard={handleNavDiscard}
          onStay={handleNavStay}
          onSave={handleNavSaveDraft}
        />
      )}

      {/* Draft panel — hidden in hero state; HeroCard handles drafts inline there */}
      {flowState !== "hero" && (
        <DraftPanel
          drafts={drafts}
          currentDraftId={currentDraftId}
          onLoad={loadDraft}
          onDelete={deleteDraft}
        />
      )}

      {/* Submission loading overlay — shows for all creation paths */}
      <SubmissionOverlay isVisible={isSubmitting} />

      {/* Duplicate address modal */}
      {duplicateInfo && (
        <DuplicateAddressModal
          address={[formFields.streetAddress, formFields.city, formFields.postcode].map((s) => s.trim()).filter(Boolean).join(", ")}
          duplicateId={duplicateInfo.id}
          assignedTo={duplicateInfo.assignedTo}
          onClose={() => setDuplicateInfo(null)}
          onForceCreate={handleForceCreate}
        />
      )}

      {/* Relist catch (critique #296): matched an on-hold / fallen-through file
          that can take a new buyer. Offer to add the buyer there (pre-filled
          from what they just typed) instead of creating a duplicate file. */}
      {relistCatch && !relistOpen && (
        <RelistCatchModal
          open
          address={[formFields.streetAddress, formFields.city, formFields.postcode].map((s) => s.trim()).filter(Boolean).join(", ")}
          status={relistCatch.status}
          previousPurchasePrice={relistCatch.previousPurchasePrice}
          previousBuyerName={relistCatch.previousBuyerName}
          onAddNewBuyer={() => setRelistOpen(true)}
          onCreateSeparate={() => { setRelistCatch(null); handleSubmit(true); }}
          onClose={() => setRelistCatch(null)}
        />
      )}
      {relistCatch && relistOpen && (
        <RelistFileModal
          open
          transactionId={relistCatch.id}
          previousPurchasePrice={relistCatch.previousPurchasePrice}
          inChain={relistCatch.inChain}
          initialBuyerName={formFields.purchasers[0] ? (resolveBusinessSplit(formFields.purchasers[0]).name.trim() || undefined) : undefined}
          initialBuyerEmail={formFields.purchasers[0]?.email?.trim() || undefined}
          initialBuyerPhone={formFields.purchasers[0]?.phone?.trim() || undefined}
          initialPricePence={formFields.purchasePricePence}
          initialPurchaseType={(formFields.purchaseType || null) as PurchaseType | null}
          initialSolicitor={formFields.purchaserSolicitor}
          initialBroker={formFields.broker}
          catchUpdates={(() => {
            const cap = (s: string | null) => (s ? s[0].toUpperCase() + s.slice(1) : "");
            // Entered sellers for display (form order) + a sorted/lowercased key
            // for the conflict compare, so a different ORDER isn't read as a change.
            const enteredVendorNames = formFields.vendors.map((v) => resolveBusinessSplit(v).name).filter(Boolean);
            const entVendorName = enteredVendorNames.join(" and ");
            const entVendorKey = [...enteredVendorNames].sort((a, b) => a.localeCompare(b)).join(" and ").toLowerCase();
            const fileVendorKey = (relistCatch.fileVendorName ?? "").toLowerCase();
            // Fee: only carry it when the agent actually entered one — NEVER send
            // null, which would silently wipe the file's existing fee (audit 2026).
            const feeAmountEntered = formFields.agentFeeType === "amount" && formFields.agentFeeAmount != null;
            const feePercentVal = formFields.agentFeeType === "percent" ? (parseFloat(formFields.agentFeePercentStr) || null) : null;
            const hasFee = feeAmountEntered || feePercentVal != null;
            const enteredAbove = formFields.chainStubs.some((s) => s.direction === "above");
            return {
              apply: {
                agentFeeAmount: feeAmountEntered ? formFields.agentFeeAmount : undefined,
                agentFeePercent: feePercentVal != null ? feePercentVal : undefined,
                agentFeeIsVatInclusive: hasFee ? formFields.agentFeeVat === "inclusive" : undefined,
                note: formFields.notes.trim() || null,
                photoStoragePath: formFields.photoStoragePath,
                assignToUserId: formFields.assignToUserId || null,
                enteredTenure: (formFields.tenure as "freehold" | "leasehold") || null,
                enteredIsShareOfFreehold: formFields.tenure === "leasehold" ? formFields.isShareOfFreehold : false,
                enteredVendorContacts: formFields.vendors.filter((v) => v.name.trim()).map((v) => {
                  const { name, companyName } = resolveBusinessSplit(v);
                  return { name, companyName: companyName ?? undefined, phone: v.phone.trim() || undefined, email: v.email.trim() || undefined };
                }),
                // undefined (not null) when no seller solicitor entered → leave the file's.
                enteredVendorSolicitorFirmId: formFields.vendorSolicitor?.firmId,
                enteredVendorSolicitorContactId: formFields.vendorSolicitor?.contactId,
              },
              safeUpdates: [
                ...(hasFee ? [{ label: "Agent fee", value: "Updated" }] : []),
                ...(formFields.notes.trim() ? [{ label: "Your sale note", value: "Added to the file" }] : []),
                // Only claim "photo added" when the file actually has none (the
                // action skips an existing photo — audit 2026).
                ...(formFields.photoStoragePath && !relistCatch.fileHasPhoto ? [{ label: "Property photo", value: "Added" }] : []),
              ],
              conflicts: {
                ...(formFields.tenure && relistCatch.fileTenure && formFields.tenure !== relistCatch.fileTenure
                  ? { tenure: { file: cap(relistCatch.fileTenure), entered: cap(formFields.tenure) } }
                  : {}),
                ...(entVendorKey && fileVendorKey && entVendorKey !== fileVendorKey
                  ? { seller: { file: relistCatch.fileVendorName!, entered: entVendorName } }
                  : {}),
                // Surface a seller onward the agent entered in EITHER case: the file
                // already has a chain (keep vs set up fresh) OR the file isn't in a
                // chain yet (so it isn't silently dropped — audit 2026).
                ...(enteredAbove
                  ? { onward: {
                      file: relistCatch.inChain ? "Existing chain above" : "Not in a chain",
                      entered: "Seller onward entered",
                    } }
                  : {}),
              },
            };
          })()}
          onRelisted={() => { if (typeof window !== "undefined") window.location.href = `/agent/transactions/${relistCatch.id}`; }}
          onClose={() => { setRelistOpen(false); setRelistCatch(null); }}
        />
      )}

    </div>
  );
}

